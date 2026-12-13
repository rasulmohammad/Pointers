import { describe, expect, it } from "vitest";
import { TEXT_FOOTER } from "../brain/wording";
import { blastText, offerLabel } from "./message";

describe("blastText", () => {
  it("says the offer, the place, the hours and Bilt, with the STOP footer", () => {
    const text = blastText({
      placeName: "RH Guesthouse",
      offerLabel: offerLabel("bonus_points", "400"),
      open: "15:00",
      close: "18:00",
    });
    expect(text).toBe(
      "Bilt bonus at RH Guesthouse: 400 bonus points if you come in today from 3 PM to 6 PM. Courtesy of Bilt." +
        TEXT_FOOTER,
    );
  });

  it("words each offer type", () => {
    expect(offerLabel("bonus_points", "400")).toBe("400 bonus points");
    expect(offerLabel("free_item", "Free Dessert")).toBe("a free dessert");
    expect(offerLabel("free_item", "glass of champagne")).toBe("a free glass of champagne");
    expect(offerLabel("discount", "20")).toBe("20% off");
  });

  it("shows minutes when the hours have them", () => {
    const text = blastText({ placeName: "X", offerLabel: "20% off", open: "14:30", close: "17:45" });
    expect(text).toContain("from 2:30 PM to 5:45 PM");
  });
});
