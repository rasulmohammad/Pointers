import { describe, expect, it } from "vitest";
import { McpAuthError, McpClient, syncAccount } from "./mcp";

interface Sent {
  headers: Record<string, string>;
  body: { id?: number; method: string; params?: { cursor?: string; name?: string; arguments?: unknown } };
}

type Reply = { status?: number; json?: unknown; sse?: unknown; headers?: Record<string, string> };

// A fake fetch. `handle` builds the answer for each JSON-RPC message.
function fakeFetch(handle: (body: Sent["body"]) => Reply) {
  const sent: Sent[] = [];
  const fn = (async (_url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string) as Sent["body"];
    sent.push({ headers: init.headers as Record<string, string>, body });
    const r = handle(body);
    const headers = new Headers(r.headers);
    if (r.sse !== undefined) {
      headers.set("content-type", "text/event-stream");
      const text = `event: message\ndata: {"jsonrpc":"2.0","method":"notifications/progress"}\n\nevent: message\ndata: ${JSON.stringify(r.sse)}\n\n`;
      return new Response(text, { status: r.status ?? 200, headers });
    }
    if (r.json === undefined) return new Response(null, { status: r.status ?? 202, headers });
    headers.set("content-type", "application/json");
    return new Response(JSON.stringify(r.json), { status: r.status ?? 200, headers });
  }) as unknown as typeof fetch;
  return { fn, sent };
}

const ok = (id: number | undefined, result: unknown) => ({ jsonrpc: "2.0", id, result });
const text = (t: string, isError = false) => ({ content: [{ type: "text", text: t }], isError });

describe("McpClient", () => {
  it("initializes, keeps the session id and sends the initialized notice", async () => {
    const { fn, sent } = fakeFetch((b) => {
      if (b.method === "initialize") return { json: ok(b.id, { protocolVersion: "2025-06-18" }), headers: { "Mcp-Session-Id": "s-1" } };
      if (b.method === "notifications/initialized") return {};
      return { json: ok(b.id, { tools: [] }) };
    });
    const c = new McpClient("tok", fn, "https://mcp.test/mcp");
    await c.initialize();
    await c.listTools();

    expect(sent.map((s) => s.body.method)).toEqual(["initialize", "notifications/initialized", "tools/list"]);
    expect(sent[0].headers.Authorization).toBe("Bearer tok");
    expect(sent[0].headers.Accept).toBe("application/json, text/event-stream");
    expect(sent[0].headers["Mcp-Session-Id"]).toBeUndefined();
    expect(sent[1].headers["Mcp-Session-Id"]).toBe("s-1");
    expect(sent[2].headers["Mcp-Session-Id"]).toBe("s-1");
    expect(sent[1].body.id).toBeUndefined();
  });

  it("follows nextCursor pages, at most 5", async () => {
    const { fn, sent } = fakeFetch((b) => {
      const page = Number(b.params?.cursor ?? 0);
      return { json: ok(b.id, { tools: [{ name: `tool_${page}` }], nextCursor: String(page + 1) }) };
    });
    const tools = await new McpClient("tok", fn).listTools();
    expect(tools.map((t) => t.name)).toEqual(["tool_0", "tool_1", "tool_2", "tool_3", "tool_4"]);
    expect(sent.map((s) => s.body.params?.cursor)).toEqual([undefined, "1", "2", "3", "4"]);
  });

  it("reads an SSE answer and parses JSON text", async () => {
    const { fn } = fakeFetch((b) => ({ sse: ok(b.id, text('{"points":100}')) }));
    expect(await new McpClient("tok", fn).callTool("get_points_balance")).toEqual({ ok: true, data: { points: 100 }, error: null });
  });

  it("keeps plain text and prefers structuredContent", async () => {
    const { fn } = fakeFetch((b) =>
      b.params?.name === "a"
        ? { json: ok(b.id, { content: [{ type: "text", text: "line 1" }, { type: "image" }, { type: "text", text: "line 2" }] }) }
        : { json: ok(b.id, { content: [{ type: "text", text: "x" }], structuredContent: { tier: "Gold" } }) },
    );
    const c = new McpClient("tok", fn);
    expect((await c.callTool("a")).data).toBe("line 1\nline 2");
    expect((await c.callTool("b")).data).toEqual({ tier: "Gold" });
  });

  it("maps isError, JSON-RPC errors and declined requests to ok false", async () => {
    const { fn } = fakeFetch((b) => {
      if (b.params?.name === "tool_error") return { json: ok(b.id, text(`[ACCESS_NOT_ENABLED] ${"x".repeat(300)}`, true)) };
      if (b.params?.name === "declined") return { json: ok(b.id, text('{"success":false,"error_code":"NOT_ELIGIBLE"}')) };
      return { json: { jsonrpc: "2.0", id: b.id, error: { code: -32602, message: "Unknown tool" } } };
    });
    const c = new McpClient("tok", fn);
    const e1 = await c.callTool("tool_error");
    expect(e1.ok).toBe(false);
    expect(e1.error?.startsWith("[ACCESS_NOT_ENABLED]")).toBe(true);
    expect(e1.error!.length).toBeLessThanOrEqual(200);
    expect(await c.callTool("rpc_error")).toEqual({ ok: false, data: null, error: "Unknown tool" });
    const e3 = await c.callTool("declined");
    expect(e3.ok).toBe(false);
    expect(e3.error).toBe("[NOT_ELIGIBLE]");
  });

  it("keeps the data of a partial answer (INCOMPLETE_TRANSACTION_COVERAGE)", async () => {
    const partial = { success: false, error_code: "INCOMPLETE_TRANSACTION_COVERAGE", details: { settled: [{ id: 1 }], pending: [] } };
    const { fn } = fakeFetch((b) => ({ json: ok(b.id, text(JSON.stringify(partial))) }));
    const r = await new McpClient("tok", fn).callTool("get_bilt_card_transactions");
    expect(r).toEqual({ ok: true, data: partial.details, error: "[INCOMPLETE_TRANSACTION_COVERAGE]" });
  });

  it("throws McpAuthError on HTTP 401", async () => {
    const { fn } = fakeFetch(() => ({ status: 401, json: { error: "invalid_token" } }));
    const c = new McpClient("tok", fn);
    await expect(c.initialize()).rejects.toBeInstanceOf(McpAuthError);
    await expect(c.callTool("get_member_perks")).rejects.toBeInstanceOf(McpAuthError);
  });
});

describe("syncAccount", () => {
  const tools = [
    { name: "get_member_perks" },
    { name: "get_points_balance" },
    { name: "get_card_transactions" },
    { name: "get_trips" },
    { name: "make_reservation" },
  ];
  const now = () => new Date("2026-12-12T15:00:00Z");

  it("calls selected tools in order, keeps going after a failure, and stops on a rate limit", async () => {
    const { fn, sent } = fakeFetch((b) => {
      if (b.method === "notifications/initialized") return {};
      if (b.method === "initialize") return { json: ok(b.id, {}) };
      if (b.method === "tools/list") return { json: ok(b.id, { tools }) };
      if (b.params?.name === "get_points_balance") return { json: ok(b.id, text("[ACCESS_NOT_ENABLED] no", true)) };
      if (b.params?.name === "get_card_transactions") return { json: ok(b.id, text("[]")) };
      return { json: ok(b.id, text("[RATE_LIMITED] slow down", true)) };
    });
    const snaps = await syncAccount("tok", fn, now);

    expect(snaps.map((s) => [s.tool, s.section, s.ok])).toEqual([
      ["get_points_balance", "points", false],
      ["get_card_transactions", "card", true],
      ["get_trips", "travel", false],
      ["get_member_perks", "offers", false],
    ]);
    expect(snaps[3].error).toBe("skipped: rate limited");
    expect(snaps.every((s) => s.fetched_at === "2026-12-12T15:00:00.000Z")).toBe(true);
    const called = sent.filter((s) => s.body.method === "tools/call").map((s) => s.body.params?.name);
    expect(called).toEqual(["get_points_balance", "get_card_transactions", "get_trips"]);
    expect(sent.find((s) => s.body.method === "tools/call")?.body.params?.arguments).toEqual({});
  });

  it("re-throws McpAuthError", async () => {
    const { fn } = fakeFetch((b) => {
      if (b.method === "tools/call") return { status: 401 };
      if (b.method === "notifications/initialized") return {};
      return { json: ok(b.id, b.method === "tools/list" ? { tools } : {}) };
    });
    await expect(syncAccount("tok", fn, now)).rejects.toBeInstanceOf(McpAuthError);
  });
});
