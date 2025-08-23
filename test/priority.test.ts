import { expect } from "chai";
import { PowerQ } from "../src/PowerQ";

// tiny sleep util (or import from your helpers)
const sleep = (ms: number) => new Promise<void>((res) => setTimeout(res, ms));

describe("PowerQ - priority vs normal (non-preemptive)", () => {
  it("executes priority before waiting normals when added during a running normal", async () => {
    const order: string[] = [];
    const q = new PowerQ({ concurrency: 1 });

    // Queue two NORMAL tasks
    const n1 = q.add(async () => {
      order.push("normal-1");
      await sleep(30);
      return "n1";
    });
    const n2 = q.add(async () => {
      order.push("normal-2");
      return "n2";
    });

    // Yield to ensure n1 starts running
    await sleep(0);

    // Now add a PRIORITY task while n1 is running
    const p1 = q.add(
      async () => {
        order.push("priority-1");
        return "p1";
      },
      { priority: true },
    );

    await Promise.all([n1.result, p1.result, n2.result]);

    expect(order).to.deep.equal(["normal-1", "priority-1", "normal-2"]);
  });
});
