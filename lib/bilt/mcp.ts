// A small client for the Bilt Member MCP (Streamable HTTP, JSON-RPC 2.0, Bearer token).
// It never logs the token or member data.
import { selectTools } from "./select-tools";
import { BILT } from "./types";
import type { McpTool, ToolSnapshot } from "./types";

const PROTOCOL_VERSION = "2025-06-18";
const MAX_TOOL_PAGES = 5;
const MAX_ERROR_LENGTH = 200;
const RATE_LIMITED = "[RATE_LIMITED]";

/** Bilt refused the access token (HTTP 401). The member must sign in again. */
export class McpAuthError extends Error {
  constructor(message = "Bilt MCP refused the access token") {
    super(message);
    this.name = "McpAuthError";
  }
}

export interface ToolCallResult {
  ok: boolean;
  data: unknown;
  error: string | null;
}

interface RpcError {
  code?: number;
  message?: string;
}

interface RpcAnswer {
  id?: number | string | null;
  result?: unknown;
  error?: RpcError;
}

function short(text: string): string {
  return text.length > MAX_ERROR_LENGTH ? `${text.slice(0, MAX_ERROR_LENGTH - 3)}...` : text;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

// Finds the JSON-RPC answer with this id in a Server-Sent Events body.
function answerFromSse(body: string, id: number): RpcAnswer | null {
  for (const event of body.split(/\r?\n\r?\n/)) {
    const data = event
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).replace(/^ /, ""))
      .join("\n");
    if (!data) continue;
    const parsed = parseJson(data);
    if (parsed && typeof parsed === "object" && (parsed as RpcAnswer).id === id) return parsed as RpcAnswer;
  }
  return null;
}

export class McpClient {
  private sessionId: string | null = null;
  private initialized = false;
  private nextId = 1;

  constructor(
    private readonly accessToken: string,
    private readonly fetchFn: typeof fetch = fetch,
    private readonly url: string = BILT.mcpUrl,
  ) {}

  private headers(): Record<string, string> {
    const h: Record<string, string> = {
      Authorization: `Bearer ${this.accessToken}`,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    if (this.sessionId) h["Mcp-Session-Id"] = this.sessionId;
    if (this.initialized) h["MCP-Protocol-Version"] = PROTOCOL_VERSION;
    return h;
  }

  private async post(body: object): Promise<Response> {
    const res = await this.fetchFn(this.url, { method: "POST", headers: this.headers(), body: JSON.stringify(body) });
    if (res.status === 401) throw new McpAuthError();
    if (!res.ok) {
      // Keep the rate limit code so a sync can stop early.
      const tag = res.status === 429 ? `${RATE_LIMITED} ` : "";
      throw new Error(`${tag}Bilt MCP answered HTTP ${res.status}`);
    }
    return res;
  }

  // Sends one JSON-RPC request and returns the answer with the same id.
  private async request(method: string, params?: object): Promise<RpcAnswer> {
    const id = this.nextId++;
    const res = await this.post({ jsonrpc: "2.0", id, method, ...(params ? { params } : {}) });
    const session = res.headers.get("mcp-session-id");
    if (session) this.sessionId = session;
    const text = await res.text();
    const type = res.headers.get("content-type") ?? "";
    const answer = type.includes("text/event-stream") ? answerFromSse(text, id) : (parseJson(text) as RpcAnswer);
    if (!answer || typeof answer !== "object") throw new Error(`No answer from Bilt MCP for ${method}`);
    return answer;
  }

  /** Opens a session. Call it once before the other methods. */
  async initialize(): Promise<void> {
    const answer = await this.request("initialize", {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: "pointers", version: "0.1" },
    });
    if (answer.error) throw new Error(`Bilt MCP initialize failed: ${short(answer.error.message ?? "unknown error")}`);
    this.initialized = true;
    await this.post({ jsonrpc: "2.0", method: "notifications/initialized" });
  }

  /** All tools, following `nextCursor` for at most 5 pages. */
  async listTools(): Promise<McpTool[]> {
    const tools: McpTool[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < MAX_TOOL_PAGES; page++) {
      const answer = await this.request("tools/list", cursor ? { cursor } : undefined);
      if (answer.error) throw new Error(`Bilt MCP tools/list failed: ${short(answer.error.message ?? "unknown error")}`);
      const result = (answer.result ?? {}) as { tools?: McpTool[]; nextCursor?: string };
      tools.push(...(result.tools ?? []));
      cursor = result.nextCursor;
      if (!cursor) break;
    }
    return tools;
  }

  /** Calls one tool. Only an expired token (McpAuthError) throws. */
  async callTool(name: string, args: Record<string, unknown> = {}): Promise<ToolCallResult> {
    let answer: RpcAnswer;
    try {
      answer = await this.request("tools/call", { name, arguments: args });
    } catch (err) {
      if (err instanceof McpAuthError) throw err;
      return { ok: false, data: null, error: short(err instanceof Error ? err.message : String(err)) };
    }
    if (answer.error) return { ok: false, data: null, error: short(answer.error.message ?? "JSON-RPC error") };

    const result = (answer.result ?? {}) as {
      content?: { type?: string; text?: string }[];
      structuredContent?: unknown;
      isError?: boolean;
    };
    const text = (result.content ?? [])
      .filter((c) => c.type === "text" && typeof c.text === "string")
      .map((c) => c.text)
      .join("\n");
    if (result.isError) return { ok: false, data: null, error: short(text || "Tool error") };

    const data = result.structuredContent ?? parseJson(text);
    // Bilt declines some requests with { success: false, error_code }.
    if (data && typeof data === "object" && (data as { success?: unknown }).success === false) {
      const d = data as { error_code?: unknown; message?: unknown; details?: unknown };
      // Some codes mean "part of the data". Keep that part and the code as a note.
      if (typeof d.error_code === "string" && PARTIAL_CODES.includes(d.error_code) && d.details !== undefined) {
        return { ok: true, data: d.details, error: `[${d.error_code}]` };
      }
      const code = typeof d.error_code === "string" ? `[${d.error_code}]` : "[DECLINED]";
      const message = typeof d.message === "string" ? ` ${d.message}` : "";
      return { ok: false, data, error: short(`${code}${message}`) };
    }
    return { ok: true, data, error: null };
  }
}

/** Bilt codes that come with usable data. Seen on get_bilt_card_transactions (Dec 12, 2026). */
const PARTIAL_CODES = ["INCOMPLETE_TRANSACTION_COVERAGE"];

/**
 * Reads the member's account: opens a session, lists the tools, then calls each selected tool with {}.
 * Calls run one after another. After a rate limit the rest are skipped.
 * One failed tool never throws. McpAuthError does.
 */
export async function syncAccount(
  accessToken: string,
  fetchFn: typeof fetch = fetch,
  now: () => Date = () => new Date(),
): Promise<ToolSnapshot[]> {
  const client = new McpClient(accessToken, fetchFn);
  await client.initialize();
  const selected = selectTools(await client.listTools());

  const snapshots: ToolSnapshot[] = [];
  let rateLimited = false;
  for (const { tool, section } of selected) {
    if (rateLimited) {
      snapshots.push({ tool: tool.name, section, ok: false, data: null, error: "skipped: rate limited", fetched_at: now().toISOString() });
      continue;
    }
    const r = await client.callTool(tool.name, {});
    snapshots.push({ tool: tool.name, section, ok: r.ok, data: r.data, error: r.error, fetched_at: now().toISOString() });
    if (r.error?.includes(RATE_LIMITED)) rateLimited = true;
  }
  return snapshots;
}
