import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { encrypt } from "./crypto";
import { MemoryBiltRepo } from "./repo";
import { syncMember } from "./server";

// A Bilt MCP that has one tool, get_loyalty_user.
const mcpFetch = (async (_url: string, init: RequestInit) => {
  const body = JSON.parse(String(init.body)) as { id?: number; method: string };
  if (body.id === undefined) return new Response(null, { status: 202 });
  const result =
    body.method === "tools/list"
      ? { tools: [{ name: "get_loyalty_user", inputSchema: { properties: {} } }] }
      : body.method === "tools/call"
        ? { content: [{ type: "text", text: '{"points":5}' }] }
        : {};
  return Response.json({ jsonrpc: "2.0", id: body.id, result });
}) as unknown as typeof fetch;

describe("syncMember for a real Bilt member", () => {
  it("keeps saved tools that this sync did not call", async () => {
    const key = randomBytes(32).toString("base64");
    const repo = new MemoryBiltRepo();
    const id = "web_bilt_abc";
    await repo.upsertMember(id);
    await repo.upsertAccount({
      member_id: id,
      bilt_sub: "abc",
      email: null,
      name: null,
      access_token_enc: encrypt("access", key),
      refresh_token_enc: null,
      access_expires_at: Date.now() + 600_000,
      refresh_expires_at: null,
    });
    const old = { tool: "get_airline_credits", section: "travel" as const, ok: true, data: [1], error: null, fetched_at: "2026-12-12T10:00:00.000Z" };
    await repo.replaceSnapshots(id, [old], old.fetched_at);

    await syncMember(id, repo, { BILT_TOKEN_KEY: key }, mcpFetch);

    const tools = (await repo.getSnapshots(id)).map((s) => s.tool);
    expect(tools).toEqual(["get_airline_credits", "get_loyalty_user"]);
  });
});
