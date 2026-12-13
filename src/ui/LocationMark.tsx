// The member's own position on the map: the brand mark on a white badge with a black ring, with a soft pulse.
// Colors are inverted from the brand mark (black frame, white bricks), so it stands out from the dark pins.
// Approved by Nikita on Dec 12, 2026. A Bilt rep has not confirmed logo use yet (docs/brand.md).
// variant "dot" is a neutral fallback if the logo must go.
//
// Leaflet needs an HTML string (L.divIcon), so the markup is built as a string.
// The React component renders the same string, so the gallery shows exactly what the map shows.

/** Size of the badge in px. The pulse ring draws outside it. */
export const LOCATION_MARK_SIZE = 36;

export type LocationMarkVariant = "brand" | "dot";

/** The brick mark: a frame in the badge text color with bricks in the badge color, on a 24 x 24 grid. */
const BRAND_SVG = `<svg class="ui-locmark__svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
<rect x="2" y="2" width="20" height="20" fill="currentColor"/>
<g style="fill: var(--color-bg)">
<rect x="4.4" y="4.4" width="3" height="3.73"/><rect x="9.4" y="4.4" width="10.2" height="3.73"/>
<rect x="4.4" y="10.13" width="9" height="3.73"/><rect x="15.4" y="10.13" width="4.2" height="3.73"/>
<rect x="4.4" y="15.87" width="5" height="3.73"/><rect x="11.4" y="15.87" width="8.2" height="3.73"/>
</g></svg>`;

export function locationMarkHtml(variant: LocationMarkVariant = "brand"): string {
  const inner = variant === "brand" ? BRAND_SVG : "";
  return `<span class="ui-locmark ui-locmark--${variant}" role="img" aria-label="You are here"><span class="ui-locmark__pulse"></span><span class="ui-locmark__badge">${inner}</span></span>`;
}

export function LocationMark({ variant = "brand" }: { variant?: LocationMarkVariant }) {
  return (
    <span
      className="ui-locmark-icon"
      style={{ width: LOCATION_MARK_SIZE, height: LOCATION_MARK_SIZE }}
      dangerouslySetInnerHTML={{ __html: locationMarkHtml(variant) }}
    />
  );
}
