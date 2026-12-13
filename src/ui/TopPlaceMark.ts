// The map pin for the top place: the best points or perk near the member right now.
// A red pin with a white center, so it stands out from the small round pins of the other places.
// Only an open place can be the top place, so the pin has no closed style.
// The tip of the pin is on the place: anchor the icon at its bottom center.
// Leaflet needs an HTML string (L.divIcon), so the markup is built as a string.
// Styles: .ui-topmark in src/ui/ui.css.

/** Pin width and height in px. */
export const TOP_PLACE_MARK_WIDTH = 28;
export const TOP_PLACE_MARK_HEIGHT = 38;

/** A teardrop pin on a 28 x 38 grid: a round head and a point at the bottom center. */
const PIN_PATH = "M14 36.5C14 36.5 2.5 23.2 2.5 14a11.5 11.5 0 0 1 23 0c0 9.2-11.5 22.5-11.5 22.5z";

export function topPlaceMarkHtml(): string {
  return `<svg class="ui-topmark" viewBox="0 0 ${TOP_PLACE_MARK_WIDTH} ${TOP_PLACE_MARK_HEIGHT}" width="${TOP_PLACE_MARK_WIDTH}" height="${TOP_PLACE_MARK_HEIGHT}" aria-hidden="true" focusable="false"><path class="ui-topmark__body" d="${PIN_PATH}"/><circle class="ui-topmark__dot" cx="14" cy="14" r="4.5"/></svg>`;
}
