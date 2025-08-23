export type TaskExecutor<T = any> =
  | (() => T | Promise<T>)
  | ((signal: AbortSignal) => T | Promise<T>)
  | Promise<T>
  | T;

export interface AddTaskOptions {
  priority?: boolean;
}

export interface SchedulerOptions {
  concurrency?: number;
  queueSelector?: (
    priorityQ: ReadonlyArray<TaskRecord<any>>,
    normalQ: ReadonlyArray<TaskRecord<any>>,
  ) => "priority" | "normal";
}

export interface TaskHandle<T = any> {
  id: string;
  result: Promise<T>;
  cancel(): void;
}

type Settle<T> = {
  resolve: (value: T | PromiseLike<T>) => void;
  reject: (reason?: any) => void;
};

interface TaskRecord<T = any> extends Settle<T> {
  id: string;
  exec: TaskExecutor<T>;
  priority: boolean;
  addedAt: number;
  canceled: boolean;
  controller: AbortController;
  state: "queued" | "running" | "completed";
}

function genId(): string {
  return Math.random().toString(36).slice(2) + "-" + Date.now().toString(36);
}

function isPromiseLike<T = unknown>(v: any): v is PromiseLike<T> {
  return !!v && typeof v.then === "function";
}

function makeAbortController(): AbortController {
  if (typeof AbortController !== "undefined") {
    return new AbortController();
  }

  const listeners: Array<() => void> = [];
  const signal: any = {
    aborted: false,
    addEventListener: (type: string, cb: () => void) => {
      if (type === "abort") listeners.push(cb);
    },
    removeEventListener: (type: string, cb: () => void) => {
      if (type === "abort") {
        const i = listeners.indexOf(cb);
        if (i >= 0) listeners.splice(i, 1);
      }
    },
    onabort: null as null | (() => void),
  };
  return {
    abort: () => {
      if (!signal.aborted) {
        signal.aborted = true;
        if (typeof signal.onabort === "function") signal.onabort();
        listeners.forEach((fn) => {
          try {
            fn();
          } catch {}
        });
      }
    },
    get signal() {
      return signal as AbortSignal;
    },
  } as any as AbortController;
}

function callWithOptionalSignal<T>(
  exec: TaskExecutor<T>,
  signal: AbortSignal,
): T | Promise<T> {
  if (typeof exec === "function") {
    const fn = exec as Function;
    if (fn.length >= 1) {
      return (fn as (signal: AbortSignal) => T | Promise<T>)(signal);
    }
    return (fn as () => T | Promise<T>)();
  }
  return exec as T;
}

export class PowerQ {
  private priorityQ: TaskRecord[] = [];
  private normalQ: TaskRecord[] = [];
  private runningCount = 0;
  private concurrency: number;
  private queueSelector?: SchedulerOptions["queueSelector"];
  private tasks: Map<string, TaskRecord> = new Map();

  constructor(options?: SchedulerOptions) {
    this.concurrency = Math.max(1, options?.concurrency ?? 1);
    this.queueSelector = options?.queueSelector;
  }

  /** Add a task (default goes to normal queue unless options.priority=true). */
  public add<T>(
    exec: TaskExecutor<T>,
    options?: AddTaskOptions,
  ): TaskHandle<T> {
    const id = genId();
    const controller = makeAbortController();

    let resolve!: (v: T | PromiseLike<T>) => void;
    let reject!: (r?: any) => void;
    const result = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });

    const rec: TaskRecord<T> = {
      id,
      exec,
      priority: !!options?.priority,
      addedAt: Date.now(),
      canceled: false,
      controller,
      resolve,
      reject,
      state: "queued",
    };

    if (rec.priority) this.priorityQ.push(rec);
    else this.normalQ.push(rec);

    this.tasks.set(id, rec);
    this._drain();

    return {
      id,
      result,
      cancel: () => {
        this.cancel(id);
      },
    };
  }

  /** Promote a queued normal task to the priority queue. */
  public promoteToPriority(taskId: string): boolean {
    const idx = this.normalQ.findIndex((t) => t.id === taskId);
    if (idx >= 0) {
      const [t] = this.normalQ.splice(idx, 1);
      t.priority = true;
      this.priorityQ.push(t);
      return true;
    }
    return false;
  }

  /** Demote a queued priority task back to normal queue. */
  public demoteToNormal(taskId: string): boolean {
    const idx = this.priorityQ.findIndex((t) => t.id === taskId);
    if (idx >= 0) {
      const [t] = this.priorityQ.splice(idx, 1);
      t.priority = false;
      this.normalQ.push(t);
      return true;
    }
    return false;
  }

  /** Cancel a queued or running task. */
  public cancel(taskId: string): boolean {
    const t = this.tasks.get(taskId);
    if (!t || t.state === "completed" || t.canceled) return false;

    if (t.state === "queued") {
      // Remove from whichever queue it's on
      if (t.priority)
        this.priorityQ = this.priorityQ.filter((x) => x.id !== t.id);
      else this.normalQ = this.normalQ.filter((x) => x.id !== t.id);
    }

    t.canceled = true;
    try {
      t.controller.abort();
    } catch {}

    // Reject the task's result promise (safe even if already settled)
    try {
      t.reject(new Error("Task canceled"));
    } catch {}
    this.tasks.delete(taskId);

    // Try to fill the slot if any
    this._drain();
    return true;
  }

  /** Change max concurrency at runtime. */
  public setConcurrency(n: number) {
    this.concurrency = Math.max(1, n | 0);
    this._drain();
  }

  /** Replace queue selection strategy at runtime. */
  public setQueueSelector(fn: SchedulerOptions["queueSelector"]) {
    this.queueSelector = fn;
    this._drain();
  }

  private _pick(): TaskRecord | undefined {
    if (this.queueSelector) {
      const which = this.queueSelector(this.priorityQ, this.normalQ);
      if (which === "priority" && this.priorityQ.length)
        return this.priorityQ.shift();
      if (which === "normal" && this.normalQ.length)
        return this.normalQ.shift();
      // fall through to default
    }
    if (this.priorityQ.length) return this.priorityQ.shift();
    if (this.normalQ.length) return this.normalQ.shift();
    return undefined;
  }

  private _drain() {
    while (this.runningCount < this.concurrency) {
      const next = this._pick();
      if (!next) break;
      if (next.canceled) continue;

      this.runningCount++;
      next.state = "running";

      Promise.resolve()
        .then(() => {
          if (next.canceled) throw new Error("Task canceled");
          const out = callWithOptionalSignal(next.exec, next.controller.signal);
          return out;
        })
        .then((val) => {
          if (!next.canceled) next.resolve(val as any);
        })
        .catch((err) => {
          if (!next.canceled) next.reject(err);
        })
        .finally(() => {
          this.runningCount--;
          next.state = "completed";
          this.tasks.delete(next.id);
          this._drain();
        });
    }
  }
}

export default PowerQ;
