import { describe, expect, it } from "vitest";
import { fakePlacesResponse } from "../../lib/fakes";
import { QUICK_PICKS, SPOTS, findSpot } from "./spots";

describe("findSpot", () => {
  it("finds each quick pick", () => {
    for (const name of QUICK_PICKS) expect(findSpot(name)?.name).toBe(name);
  });

  it("ignores case and Street or Avenue spelling", () => {
    expect(findSpot("bleecker street")?.name).toBe("Bleecker St");
    expect(findSpot("GANSEVOORT")?.name).toBe("Meatpacking District");
    expect(findSpot("9th Avenue")?.name).toBe("Chelsea Market");
  });

  it("finds a loaded place by name", () => {
    expect(findSpot("joe's noodles", fakePlacesResponse.places)?.name).toBe("Joe's Noodles (fake)");
  });

  it("returns null when nothing matches", () => {
    expect(findSpot("Times Square")).toBeNull();
    expect(findSpot("   ")).toBeNull();
  });

  it("keeps every spot inside Chelsea and the West Village", () => {
    for (const s of SPOTS) {
      expect(s.lat).toBeGreaterThan(40.728);
      expect(s.lat).toBeLessThan(40.75);
      expect(s.lng).toBeGreaterThan(-74.012);
      expect(s.lng).toBeLessThan(-73.995);
    }
  });
});
