import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEMO_MEMBER_ID, MemoryBiltRepo } from "./repo";
import type { ToolSnapshot } from "./types";

const account = (over: Partial<Parameters<MemoryBiltRepo["upsertAccount"]>[0]> = {}) => ({
  member_id: "bilt_1",
  bilt_sub: "sub-1",
  email: "a@example.com",
  name: "Ann",
  access_token_enc: "enc-a",
  refresh_token_enc: "enc-r",
  access_expires_at: 1_000,
  refresh_expires_at: 2_000,
  ...over,
});

const snap = (tool: string, section: ToolSnapshot["section"], ok = true, data: unknown = { tool }): ToolSnapshot => ({
  tool,
  section,
  ok,
  data: ok ? data : null,
  error: ok ? null : "failed",
  fetched_at: "2026-12-12T10:00:00.000Z",
});

describe("MemoryBiltRepo", () => {
  it("upsertMember is idempotent and keeps saved phone and opt-in", async () => {
    const repo = new MemoryBiltRepo();
    await repo.upsertMember("bilt_1");
    repo.members.get("bilt_1")!.phone = "+15555550100";
    repo.members.get("bilt_1")!.opted_in_texts = true;
    await repo.upsertMember("bilt_1");
    expect(repo.members.size).toBe(1);
    expect(repo.members.get("bilt_1")).toMatchObject({ phone: "+15555550100", opted_in_texts: true, simulated: false });
  });

  it("marks the demo member as simulated", async () => {
    const repo = new MemoryBiltRepo();
    await repo.upsertMember(DEMO_MEMBER_ID);
    expect(repo.members.get(DEMO_MEMBER_ID)!.simulated).toBe(true);
    // A row saved first by /api/member with simulated=false becomes simulated.
    repo.members.get(DEMO_MEMBER_ID)!.simulated = false;
    await repo.upsertMember(DEMO_MEMBER_ID);
    expect(repo.members.get(DEMO_MEMBER_ID)!.simulated).toBe(true);
  });

  it("rejects writes for a missing member and a bilt_sub that another member has", async () => {
    const repo = new MemoryBiltRepo();
    await expect(repo.upsertAccount(account())).rejects.toThrow();
    await expect(repo.createSession("bilt_1", 1_000)).rejects.toThrow();
    await expect(repo.replaceSnapshots("bilt_1", [], "2026-12-12T10:00:00.000Z")).rejects.toThrow();
    await repo.upsertMember("bilt_1");
    await repo.upsertMember("bilt_2");
    await repo.upsertAccount(account());
    await expect(repo.upsertAccount(account({ member_id: "bilt_2" }))).rejects.toThrow();
  });

  it("upsertAccount updates tokens on the second call", async () => {
    const repo = new MemoryBiltRepo();
    await repo.upsertMember("bilt_1");
    await repo.upsertAccount(account());
    await repo.upsertAccount(account({ access_token_enc: "enc-a2", refresh_token_enc: null, refresh_expires_at: null }));
    const got = await repo.getAccount("bilt_1");
    expect(got).toMatchObject({
      bilt_sub: "sub-1",
      access_token_enc: "enc-a2",
      refresh_token_enc: null,
      access_expires_at: 1_000,
      refresh_expires_at: null,
      last_synced_at: null,
    });
    expect(await repo.getAccount("nobody")).toBeNull();
  });

  it("sessions expire and can be deleted", async () => {
    const repo = new MemoryBiltRepo();
    await repo.upsertMember("bilt_1");
    const id = await repo.createSession("bilt_1", 60_000);
    expect(id).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await repo.getSessionMember(id)).toBe("bilt_1");
    expect(await repo.getSessionMember(id, Date.now() + 61_000)).toBeNull();
    expect(await repo.getSessionMember("unknown")).toBeNull();
    await repo.deleteSession(id);
    expect(await repo.getSessionMember(id)).toBeNull();
  });

  it("replaceSnapshots removes old rows and sets last_synced_at", async () => {
    const repo = new MemoryBiltRepo();
    await repo.upsertMember("bilt_1");
    await repo.upsertAccount(account());
    await repo.replaceSnapshots("bilt_1", [snap("get_points", "points"), snap("get_card", "card")], "2026-12-12T10:00:00.000Z");
    await repo.replaceSnapshots("bilt_1", [snap("get_rent", "housing")], "2026-12-12T11:00:00.000Z");
    expect((await repo.getSnapshots("bilt_1")).map((s) => s.tool)).toEqual(["get_rent"]);
    expect((await repo.getAccount("bilt_1"))!.last_synced_at).toBe("2026-12-12T11:00:00.000Z");
  });

  it("builds the account view in section order with only non-empty sections", async () => {
    const repo = new MemoryBiltRepo();
    await repo.upsertMember("bilt_1");
    await repo.upsertAccount(account());
    await repo.replaceSnapshots(
      "bilt_1",
      [snap("list_offers", "offers"), snap("get_points", "points"), snap("get_dining", "dining", false)],
      "2026-12-12T10:05:00.000Z",
    );
    const view = await repo.getAccountView("bilt_1");
    expect(view).toMatchObject({ member_id: "bilt_1", name: "Ann", email: "a@example.com", simulated: false });
    expect(view!.synced_at).toBe("2026-12-12T10:05:00.000Z");
    expect(view!.sections.map((s) => [s.id, s.title])).toEqual([
      ["points", "Points and status"],
      ["dining", "Dining"],
      ["offers", "Offers and perks"],
    ]);
    expect(await repo.getAccountView("nobody")).toBeNull();
  });

  it("demo member view has the demo name and falls back to the newest fetched_at", async () => {
    const repo = new MemoryBiltRepo();
    await repo.upsertMember(DEMO_MEMBER_ID);
    await repo.replaceSnapshots(
      DEMO_MEMBER_ID,
      [snap("get_points", "points"), { ...snap("get_card", "card"), fetched_at: "2026-12-12T12:00:00.000Z" }],
      "2026-12-12T13:00:00.000Z",
    );
    const view = await repo.getAccountView(DEMO_MEMBER_ID);
    expect(view).toMatchObject({ name: "Demo member", email: null, simulated: true });
    // No bilt_account row, so no last_synced_at.
    expect(view!.synced_at).toBe("2026-12-12T12:00:00.000Z");
  });

  it("agent context has only ok snapshots", async () => {
    const repo = new MemoryBiltRepo();
    await repo.upsertMember("bilt_1");
    await repo.upsertAccount(account());
    await repo.replaceSnapshots(
      "bilt_1",
      [snap("get_points", "points", true, { balance: 5 }), snap("get_card", "card", false)],
      "2026-12-12T10:00:00.000Z",
    );
    const ctx = await repo.getAgentContext("bilt_1");
    expect(ctx).toEqual({
      member: { id: "bilt_1", name: "Ann", simulated: false },
      synced_at: "2026-12-12T10:00:00.000Z",
      data: { get_points: { balance: 5 } },
    });
    expect(await repo.getAgentContext("nobody")).toBeNull();
  });
});

describe("migration 0007", () => {
  const sql = readFileSync(new URL("../../netlify/database/migrations/0007_bilt_accounts.sql", import.meta.url), "utf8");

  it("creates the three tables that reference member(id)", () => {
    for (const t of ["bilt_account", "bilt_session", "bilt_snapshot"]) {
      expect(sql).toContain(`create table if not exists ${t} (`);
    }
    expect(sql.match(/references member \(id\)/g)).toHaveLength(3);
  });
});
