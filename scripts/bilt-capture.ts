// Calls every read tool of the Bilt MCP for the signed-in member and saves all results in the database.
// Use: sign in with Bilt on the local app, then run
//   NETLIFY_DB_URL=postgres://... npm run bilt:capture
// It never calls the write tools. After a rate limit it waits 61 s and tries the same tool again.
// It prints only tool names and counts, never member data or tokens.
import { getDatabase } from "@netlify/database";
import { McpClient } from "../lib/bilt/mcp";
import { createSqlBiltRepo } from "../lib/bilt/repo-sql";
import { sectionFor } from "../lib/bilt/select-tools";
import { freshAccessToken } from "../lib/bilt/server";
import { WRITE_TOOLS, type ToolSnapshot } from "../lib/bilt/types";

const GAP_MS = 1_100; // About 55 calls a minute. The limit is 60.
const WAIT_MS = 61_000;
const MAX_TRIES = 5;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const { sql } = getDatabase();
const rows = await sql<{ member_id: string }>`
  select a.member_id from bilt_account a
  where exists (select 1 from bilt_session s where s.member_id = a.member_id and s.expires_at > now())
  order by a.updated_at desc limit 1`;
const memberId = rows[0]?.member_id;
if (!memberId) {
  console.error("No signed-in Bilt member. Sign in with Bilt on http://localhost:45454 first.");
  process.exit(1);
}

const repo = createSqlBiltRepo();
let client = new McpClient(await freshAccessToken(memberId, repo));
await client.initialize();
const all = await client.listTools();
const write = new Set<string>(WRITE_TOOLS);
const read = all.filter((t) => !write.has(t.name));
const needArgs = read.filter((t) => (t.inputSchema?.required ?? []).length > 0);
console.log(`${all.length} tools: ${read.length} read, ${all.length - read.length} write (never called).`);

const snaps: ToolSnapshot[] = [];
for (const [i, tool] of read.entries()) {
  let result = await client.callTool(tool.name, {});
  for (let t = 1; t < MAX_TRIES && result.error?.includes("RATE_LIMITED"); t++) {
    console.log(`  rate limited at ${tool.name}. Waiting 61 s.`);
    await sleep(WAIT_MS);
    // The access token lives 15 minutes. Get a fresh one (and a new MCP session) after each wait.
    client = new McpClient(await freshAccessToken(memberId, repo));
    await client.initialize();
    result = await client.callTool(tool.name, {});
  }
  snaps.push({
    tool: tool.name,
    section: sectionFor(tool.name, tool.description),
    ok: result.ok,
    data: result.data,
    error: result.error,
    fetched_at: new Date().toISOString(),
  });
  console.log(`${String(i + 1).padStart(3)}/${read.length} ${result.ok ? "ok    " : "failed"} ${tool.name}${result.ok ? "" : `: ${result.error?.slice(0, 80)}`}`);
  await sleep(GAP_MS);
}

// Keep saved rows of tools that are not in this run, then save everything in one statement.
const kept = (await repo.getSnapshots(memberId)).filter((old) => !snaps.some((s) => s.tool === old.tool));
await repo.replaceSnapshots(memberId, [...kept, ...snaps], new Date().toISOString());

const ok = snaps.filter((s) => s.ok).length;
console.log(`Saved ${snaps.length} tools for the member: ${ok} ok, ${snaps.length - ok} failed.`);
if (needArgs.length) console.log(`These tools need inputs and were called with none: ${needArgs.map((t) => t.name).join(", ")}`);
process.exit(0);
