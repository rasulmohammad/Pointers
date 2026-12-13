import { describe, expect, it } from "vitest";
import { fixtureSnapshots } from "../../../lib/bilt/fixtures";
import type { AccountView, ToolSnapshot } from "../../../lib/bilt/types";
import type { PlaceWithRewards } from "../../../lib/contract";
import { biltStatus, reservationNames, tasteFromReservations } from "./status";
import { SEARCH_AGAIN_METRES, SEARCH_AGAIN_MS, RETRY_AFTER_FAIL_MS, searchDue } from "./useBiltNearby";

function view(items: ToolSnapshot[], simulated = false): AccountView {
  return { member_id: "m", name: null, email: null, simulated, synced_at: null, sections: [{ id: "points", title: "Points", items }] };
}
const snap = (tool: string, data: unknown): ToolSnapshot => ({ tool, section: "points", ok: true, data, error: null, fetched_at: "" });

describe("biltStatus", () => {
  it("reads the real get_loyalty_user answer", () => {
    const v = view([
      snap("get_loyalty_user", {
        success: true,
        data: { currentTierName: "Silver", nextTierName: "Gold", tierPoints: 30_000, nextTierPointThreshold: 50_000, availablePoints: 41_000 },
      }),
    ]);
    expect(biltStatus(v)).toEqual({ tier: "Silver", points: 41_000, nextTier: "Gold", pointsToNextTier: 20_000, simulated: false });
  });

  it("reads the demo fixtures", () => {
    const v = view(fixtureSnapshots(new Date("2026-12-12T12:00:00Z")), true);
    const s = biltStatus(v);
    expect(s?.tier).toBe("Silver");
    expect(s?.points).toBe(48_215);
    expect(s?.pointsToNextTier).toBe(11_600);
    expect(s?.simulated).toBe(true);
  });

  it("is null without a session or without points data", () => {
    expect(biltStatus(null)).toBeNull();
    expect(biltStatus(view([]))).toBeNull();
  });
});

function place(id: string, name: string, cuisine: string): PlaceWithRewards {
  return { id, name, address: "", lat: 0, lng: 0, cuisine, hours: null, health_grade: null, source: "t", partner: null, specials: [] };
}

describe("taste profile", () => {
  const places = [place("a", "CAPPONE'S SALUMERIA", "Italian"), place("b", "LA DEVOZIONE", "Italian"), place("c", "SUSHIRO", "Japanese")];

  it("reads restaurant names from real reservations", () => {
    const v = view([
      snap("get_latest_reservations", {
        success: true,
        data: { reservations: [{ reservation_details: { restaurant_name: "Cappone's" } }, { reservation_details: {} }] },
      }),
    ]);
    expect(reservationNames(v)).toEqual(["Cappone's"]);
  });

  it("gives the most booked cuisine an affinity of 1", () => {
    const p = tasteFromReservations(["Cappone's", "La Devozione", "Sushiro"], places);
    expect(p).toEqual({ source: "bilt-mcp", cuisineAffinity: { Italian: 1, Japanese: 0.5 } });
  });

  it("is null when no reservation matches a place", () => {
    expect(tasteFromReservations(["Demo Trattoria"], places)).toBeNull();
    expect(tasteFromReservations([], places)).toBeNull();
  });
});

describe("searchDue", () => {
  const here = { lat: 40.737, lng: -74.004 };

  it("searches first, then after time or distance", () => {
    expect(searchDue(here, 0, null)).toBe(true);
    const last = { point: here, at: 0, ok: true };
    expect(searchDue(here, SEARCH_AGAIN_MS - 1, last)).toBe(false);
    expect(searchDue(here, SEARCH_AGAIN_MS, last)).toBe(true);
    // About 0.002 degrees of latitude is about 220 m.
    expect(SEARCH_AGAIN_METRES).toBeLessThan(220);
    expect(searchDue({ lat: 40.739, lng: -74.004 }, 1000, last)).toBe(true);
  });

  it("waits after a failed search, also when the member moves", () => {
    const failed = { point: here, at: 0, ok: false };
    expect(searchDue({ lat: 40.739, lng: -74.004 }, 1000, failed)).toBe(false);
    expect(searchDue(here, RETRY_AFTER_FAIL_MS, failed)).toBe(true);
  });
});
