import { describe, expect, it } from "vitest";
import { buildMapStyle, DEFAULT_MAP_COLORS, MAP_TILES_URL } from "./mapStyle";

describe("buildMapStyle", () => {
  const style = buildMapStyle();

  it("uses only the keyless OpenFreeMap source", () => {
    expect(Object.keys(style.sources)).toEqual(["openmaptiles"]);
    expect(style.sources.openmaptiles).toMatchObject({ type: "vector", url: MAP_TILES_URL });
    expect(JSON.stringify(style)).not.toMatch(/key=|api_key|access_token/i);
  });

  it("draws no icons, so our pins are the only marks", () => {
    expect(style.sprite).toBeUndefined();
    for (const layer of style.layers) {
      expect(JSON.stringify(layer)).not.toContain("icon-image");
    }
  });

  it("takes its colors from the input", () => {
    const custom = buildMapStyle({ ...DEFAULT_MAP_COLORS, land: "#123456" });
    expect(custom.layers[0]).toMatchObject({ type: "background", paint: { "background-color": "#123456" } });
  });

  it("has unique layer ids", () => {
    const ids = style.layers.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
