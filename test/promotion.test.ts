import { expect } from "chai";
import { PowerQ } from "../src/PowerQ";

describe("PowerQ - promotion/demotion", () => {
  it("promotes a queued normal task to priority", async () => {
    const order: string[] = [];
    const q = new PowerQ({ concurrency: 1 });

    const n1 = q.add(async () => {
      order.push("n1");
      return "n1";
    });
    const n2 = q.add(async () => {
      order.push("n2");
      return "n2";
    });
    const p1 = q.add(
      async () => {
        order.push("p1");
        return "p1";
      },
      { priority: true },
    );

    // Promote n2 (still queued) to priority. It should run after p1.
    const ok = q.promoteToPriority(n2.id);
    expect(ok).to.eq(true);

    await Promise.all([n1.result, n2.result, p1.result]);

    // Non-preemptive: n1 must be first
    expect(order[0]).to.eq("n1");
    // Priority eats the next slot: p1 before promoted n2
    expect(order[1]).to.eq("p1");
    expect(order[2]).to.eq("n2");
  });

  it("demotes a queued priority task back to normal", async () => {
    const order: string[] = [];
    const q = new PowerQ({ concurrency: 1 });

    const p1 = q.add(
      async () => {
        order.push("p1");
        return "p1";
      },
      { priority: true },
    );
    const p2 = q.add(
      async () => {
        order.push("p2");
        return "p2";
      },
      { priority: true },
    );
    const n1 = q.add(async () => {
      order.push("n1");
      return "n1";
    });

    const ok = q.demoteToNormal(p2.id);
    expect(ok).to.eq(true);

    await Promise.all([p1.result, p2.result, n1.result]);
    expect(order[0]).to.eq("p1");
    // n1 should occur before demoted p2
    expect(order.indexOf("n1")).to.be.lessThan(order.indexOf("p2"));
  });
});
