# PowerQ

Effortless, prioritized async scheduling for JavaScript and TypeScript.

---

## Features

- **Priority task queue** with binary or dynamic task promotion/demotion
- **Configurable concurrency** (run many tasks in parallel)
- **Customizable queue selection logic**
- **Cancel queued or running tasks**
- **Works everywhere:** Node.js, React, React Native
- **Zero dependencies**, ultra-lightweight

---

## Installation

```bash
npm install powerq
```

---

## Usage

```ts
import { PowerQ } from "powerq"; // or relative path if local

const scheduler = new PowerQ({ concurrency: 3 });

// Add a normal (default) task
const handle1 = scheduler.add(() => fetch("/api/slow-job"));

// Add a priority task
const handle2 = scheduler.add(() => fetch("/api/vip-job"), { priority: true });

// Await the result (does NOT block JS thread)
handle1.result.then(console.log).catch(console.error);

// Promote/demote as needed
scheduler.promoteToPriority(handle1.id);
scheduler.demoteToNormal(handle2.id);

// Cancel if needed
handle2.cancel();

// Change concurrency at runtime
scheduler.setConcurrency(5);

// Custom queue selection: favor "aged" normal tasks if they've waited >5s
scheduler.setQueueSelector((priorityQ, normalQ) => {
  if (normalQ.length && Date.now() - normalQ[0].addedAt > 5000) return "normal";
  return "priority";
});
```

---

## API

### `new PowerQ(options?)`

- `concurrency` (number): Max concurrent tasks (default: 1)
- `queueSelector` (function): Custom selection logic for which queue to draw from

### `.add(taskFn, options?)`
Add a task (default: normal queue). Returns a handle with:
- `id`: string
- `result`: Promise of result/error
- `cancel()`: Cancels this task

### `.promoteToPriority(taskId)`
Move a normal task to the priority queue

### `.demoteToNormal(taskId)`
Move a priority task back to the normal queue

### `.cancel(taskId)`
Cancel a queued or running task

### `.setConcurrency(number)`
Change the maximum number of concurrent tasks

### `.setQueueSelector(fn)`
Change the queue selection strategy at runtime

---

## License

MIT

---

**PowerQ** – Take control of your async world.
