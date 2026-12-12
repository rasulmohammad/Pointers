// Plain-language labels for merchant screens.

import type { OfferType, TargetGroup } from "../../lib/contract";

export const GROUP_LABEL: Record<TargetGroup, string> = {
  lapsed_regular: "Lapsed regulars",
  new_neighbor: "New neighbors",
  nearby_slow_hour: "Nearby in your slow hours",
  near_milestone: "Close to a reward milestone",
};

export const OFFER_TYPE_LABEL: Record<OfferType, string> = {
  free_item: "Free item",
  bonus_points: "Bonus Bilt points",
  discount: "Discount",
};

/** What the offer value field asks for, by offer type. */
export const OFFER_VALUE_LABEL: Record<OfferType, { label: string; placeholder: string }> = {
  free_item: { label: "Which item?", placeholder: "Free dessert" },
  bonus_points: { label: "How many points?", placeholder: "500" },
  discount: { label: "Percent off", placeholder: "10" },
};

/** One line that a merchant reads, for example "500 bonus points" or "10% off". */
export function offerText(type: OfferType, value: string): string {
  switch (type) {
    case "free_item":
      return value;
    case "bonus_points":
      return `${value} bonus points`;
    case "discount":
      return `${value}% off`;
  }
}

/** "14:00" -> "2pm", "09:30" -> "9:30am". */
export function clockLabel(clock: string): string {
  const [h, m] = clock.split(":").map(Number);
  const suffix = h < 12 ? "am" : "pm";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${hour12}${suffix}` : `${hour12}:${String(m).padStart(2, "0")}${suffix}`;
}
