import { describe, expect, it } from "vitest";
import order from "../functions/order";

describe("order function", () => {
  it("answers 404 for an unknown offer", async () => {
    const res = await order(new Request("http://localhost/api/order?offer=nope"));
    expect(res.status).toBe(404);
  });
  it("refuses a body that is not JSON and other methods", async () => {
    expect((await order(new Request("http://localhost/api/order", { method: "POST", body: "x" }))).status).toBe(400);
    expect((await order(new Request("http://localhost/api/order", { method: "PUT" }))).status).toBe(405);
  });
});
