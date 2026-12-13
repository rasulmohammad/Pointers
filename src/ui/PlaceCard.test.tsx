import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PlaceCard, type PlaceCardData } from "./components";

const place = (over: Partial<PlaceCardData> = {}): PlaceCardData => ({
  id: "p1",
  name: "Test place",
  cuisine: "Italian",
  openNow: true,
  distanceM: 160,
  valueCents: 900,
  biltPointsRate: 3,
  perk: null,
  bestCard: null,
  offer: null,
  confirmed: true,
  simulated: false,
  ...over,
});

describe("PlaceCard value badge", () => {
  it("shows the Bilt multiplier, not a points count", () => {
    const html = renderToStaticMarkup(<PlaceCard place={place()} compact />);
    expect(html).toContain(">3x</span>");
    expect(html).not.toContain("+");
  });
  it("shows a rate with a fraction with one decimal", () => {
    expect(renderToStaticMarkup(<PlaceCard place={place({ biltPointsRate: 1.5 })} compact />)).toContain(">1.5x</span>");
  });
  it("shows No rewards when the place is not a partner", () => {
    expect(renderToStaticMarkup(<PlaceCard place={place({ biltPointsRate: null })} compact />)).toContain("No rewards");
  });
});
