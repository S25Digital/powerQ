import { expect } from "chai";
import { PowerQ } from "../src/PowerQ";
import { sleep } from "./_helpers";

describe("PowerQ - basics", () => {
  it("resolves added tasks and returns results", async () => {
    const q = new PowerQ({ concurrency: 1 });
    const h1 = q.add(async () => {
      await sleep(20);
      return 1;
    });
    const h2 = q.add(async () => {
      await sleep(5);
      return 2;
    });
    expect(await h1.result).to.eq(1);
    expect(await h2.result).to.eq(2);
  });
});
