// Sends the saved copy of your real Bilt data from the local database to the deployed site, or deletes it there.
//   NETLIFY_DB_URL=postgres://... npm run bilt:vault -- push https://<site>.netlify.app
//   npm run bilt:vault -- delete https://<site>.netlify.app
// Needs DEMO_VAULT_SECRET in .env, with the same value as on the deployed site.
// It writes no file and prints only counts.
import { getDatabase } from "@netlify/database";
import { FAKE_MEMBER_ID } from "../lib/bilt/repo";
import { createSqlBiltRepo } from "../lib/bilt/repo-sql";
import { readSecret } from "../lib/bilt/vault";

const [action, site] = process.argv.slice(2);
if ((action !== "push" && action !== "delete") || !/^(https:\/\/|http:\/\/localhost[:/])/.test(site ?? "")) {
  console.error("Use: npm run bilt:vault -- push|delete https://<site>.netlify.app");
  process.exit(1);
}
const secret = readSecret("DEMO_VAULT_SECRET");
if (!secret) {
  console.error("Set DEMO_VAULT_SECRET (8 characters or more) in .env.");
  process.exit(1);
}
const url = new URL("/api/vault/import", site).toString();
const headers = { authorization: `Bearer ${secret}`, "content-type": "application/json" };

if (action === "delete") {
  const res = await fetch(url, { method: "DELETE", headers });
  console.log(res.ok ? "Deleted the saved copy, the phone and all vault sessions." : `Failed: HTTP ${res.status}`);
  process.exit(res.ok ? 0 : 1);
}

// The real Bilt member with the most saved tools.
const { sql } = getDatabase();
const rows = await sql<{ member_id: string }>`
  select member_id from bilt_snapshot
  where member_id like 'web_bilt_%' and member_id <> ${FAKE_MEMBER_ID}
  group by member_id order by count(*) desc limit 1`;
const memberId = rows[0]?.member_id;
if (!memberId) {
  console.error("No saved Bilt data in the local database. Run npm run bilt:capture first.");
  process.exit(1);
}
const snapshots = await createSqlBiltRepo().getSnapshots(memberId);
const res = await fetch(url, { method: "POST", headers, body: JSON.stringify({ snapshots }) });
const answer = (await res.json().catch(() => ({}))) as { saved?: number; error?: string };
console.log(res.ok ? `Sent ${answer.saved} tools to ${site}.` : `Failed: HTTP ${res.status} ${answer.error ?? ""}`);
process.exit(res.ok ? 0 : 1);
