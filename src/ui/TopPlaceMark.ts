// The map pin for the top place: the best points or perk near the member right now.
// A star, so it stands out from the small round pins of the other places.
// Leaflet needs an HTML string (L.divIcon), so the markup is built as a string.
// Styles: .ui-topmark in src/ui/ui.css.

/** Size of the star in px. The tap area stays a 44 px circle (MapView). */
export const TOP_PLACE_MARK_SIZE = 30;

/** A five-point star on a 24 x 24 grid. */
const STAR_PATH = "M12 2.6l2.85 5.95 6.55.8-4.83 4.5 1.25 6.5L12 17.15l-5.82 3.2 1.25-6.5L2.6 9.35l6.55-.8z";

/** @param closed grey star for a place that is closed now */
export function topPlaceMarkHtml(closed = false): string {
  return `<svg class="ui-topmark${closed ? " ui-topmark--closed" : ""}" viewBox="0 0 24 24" width="${TOP_PLACE_MARK_SIZE}" height="${TOP_PLACE_MARK_SIZE}" aria-hidden="true" focusable="false"><path d="${STAR_PATH}"/></svg>`;
}
