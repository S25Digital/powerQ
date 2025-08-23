import { expect } from "chai";
import { PowerQ } from "../src/PowerQ";
import { sleep } from "./_helpers";

describe("PowerQ - custom queue selector", () => {
  it("prefers aged normal tasks when selector chooses 'normal'", async () => {
    const order: string[] = [];
    const q = new PowerQ({
      concurrency: 1,
      queueSelector: (pQ, nQ) => {
        if (nQ.length && Date.now() - nQ[0].addedAt > 20) return "normal";
        return "priority";
      },
    });

    const n1 = q.add(async () => {
      order.push("n1");
      return "n1";
    });
    await sleep(30);
    const p1 = q.add(
      async () => {
        order.push("p1");
        return "p1";
      },
      { priority: true },
    );

    await Promise.all([n1.result, p1.result]);
    expect(order[0]).to.eq("n1");
  });
});
