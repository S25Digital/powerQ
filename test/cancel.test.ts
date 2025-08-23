import { expect } from "chai";
import { PowerQ } from "../src/PowerQ";
import { sleep } from "./_helpers";

describe("PowerQ - cancellation", () => {
  it("cancels a queued task", async () => {
    const q = new PowerQ({ concurrency: 1 });
    const h1 = q.add(async () => {
      await sleep(50);
      return "a";
    });
    const h2 = q.add(async () => "b");
    const canceled = q.cancel(h2.id);
    expect(canceled).to.eq(true);
    await expect(h2.result).to.be.rejected;
    await h1.result;
  });

  it("cancels a running task that respects AbortSignal", async () => {
    const q = new PowerQ({ concurrency: 1 });
    const h1 = q.add(async (signal) => {
      for (let i = 0; i < 10; i++) {
        if ((signal as any).aborted) throw new Error("aborted");
        await sleep(10);
      }
      return "done";
    });
    setTimeout(() => q.cancel(h1.id), 30);
    await expect(h1.result).to.be.rejected;
  });
});
