# Brand and design tokens

Owner: Nikita (UI). Approved on Sat Dec 12, 2026.

Tokens file: `src/styles/tokens.css`. Change this document and the tokens file together.

## User

- **Member:** a Bilt member who walks outdoors in Chelsea or the West Village. The member holds the phone in one hand, often in bright light.
- **Merchant:** a restaurant owner or manager. The merchant uses a desktop for a 2-minute check between rushes.

## Feel

Clear, calm, trusted.

- **Clear:** show one answer first. Show details on tap.
- **Calm:** no fake urgency, no countdowns, one emoji at most.
- **Trusted:** show "Estimated" and "Simulated" labels. Never hide where a number comes from.

## Look

Clean and minimal, close to the visual language of the Bilt member app. Use the style only. Do not copy Bilt icons, photos or text.

One exception: the Bilt brick mark is the member's "you are here" marker on the map (`src/ui/LocationMark.tsx`). Nikita approved this on Dec 12, 2026. A Bilt rep has not confirmed logo use yet. If Bilt says no, switch to `variant="dot"`. Do not use the mark anywhere else.

- White page. Large white cards with a soft shadow and no border.
- Primary action: a black pill. Secondary action: a light grey pill.
- Bronze on cream for Bilt points.
- Member screens show Bilt points, not dollars. The place card shows the Bilt multiplier stored for the place (`bilt_points_rate`): "3x Bilt points". Card rewards, perks and offers show apart, because Bilt does not pay them in points. Merchant screens keep dollars.
- Tabs: grey labels, the active tab is black with a short bar under it.
- Trust labels ("Estimated", "Simulated") are calm grey pills.
- Title weight 600 with slightly tight spacing. No uppercase.

## Rules

- Use tokens only. Do not use one-off colors, sizes or spacing.
- Light mode only. Light mode is easier to read in sunlight.
- Each tap target is 48 px or larger (`--tap-min`).
- Text and important icons have a contrast ratio of 7:1 or more (WCAG AAA). Muted text has 4.5:1 or more. Borders, focus rings and fills have 3:1 or more.
- `src/styles/contrast.test.ts` checks the contrast rules. It runs in `npm run check`.
- Member body text is 17 px (`--font-size-md`) or larger. Use 14 px only for badges and captions.
- If the user asks for reduced motion, the motion tokens become 0 ms.

## Colors

| Token | Value | Use |
| --- | --- | --- |
| `--color-bg` | `#ffffff` | Page background |
| `--color-surface` | `#f4f4f2` | Secondary buttons, list rows, muted cards, state boxes |
| `--color-surface-pressed` | `#e9e9e6` | Pressed state of a surface |
| `--color-text` | `#111111` | Main text (18.9:1 on bg) |
| `--color-text-muted` | `#555555` | Secondary text (7.5:1 on bg, 6.8:1 on surface) |
| `--color-border` | `#6b6b6b` | Input and control borders (5.3:1) |
| `--color-divider` | `#e6e6e3` | Lines between rows, sheet handle. Decoration only |
| `--color-map-water` | `#cfe2ee` | Light blue for water on the map. Decoration only, never behind text |
| `--color-map-park` | `#dcebd3` | Light green for parks and grass on the map. Decoration only, never behind text |
| `--color-map-top` | `#d9363e` | Red for the top-place pin on the map (`src/ui/TopPlaceMark.ts`). Not in use now: all places are same-size circles (`SHOW_TOP_PIN` in `src/member/MapView.tsx`). Decoration only, never for text |
| `--color-primary` | `#111111` | Primary button fill |
| `--color-primary-text` | `#ffffff` | Text on a primary button |
| `--color-accent` | `#8c6a2f` | Bronze for fills: map pins, slow-hour bars. Not for text (5.0:1) |
| `--color-focus` | `#111111` | Keyboard focus ring |
| `--color-value` | `#6a4b12` | Bronze text for Bilt points (7.9:1 on bg, 7.2:1 on value-bg) |
| `--color-value-bg` | `#faf3e3` | Cream behind a value pill or an offer |
| `--color-success` | `#075c38` | Success text, for example "Rule saved" |
| `--color-success-bg` | `#eaf6ef` | Success message background |
| `--color-warning` | `#6b4100` | "Estimated" badge text, low GPS confidence |
| `--color-warning-bg` | `#fff4dc` | Warning badge and message background |
| `--color-error` | `#a1001e` | Error text, "Offer used up" |
| `--color-error-bg` | `#fdecee` | Error message background |
| `--color-info` | `#1a3f99` | "Simulated" badge text |
| `--color-info-bg` | `#e6edfb` | "Simulated" badge background |

## Typography

System font stack. It needs no download.

| Token | Value | Use |
| --- | --- | --- |
| `--font-family` | `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif` | All text |
| `--font-size-sm` | `14px` | Badges, captions |
| `--font-size-md` | `17px` | Body text, buttons |
| `--font-size-lg` | `20px` | Place names, card titles |
| `--font-size-xl` | `26px` | Screen titles, points on a place card |
| `--font-size-xxl` | `32px` | Large numbers on the merchant Results screen |
| `--font-weight-regular` | `400` | Body text |
| `--font-weight-semibold` | `500` | Buttons, labels |
| `--font-weight-bold` | `600` | Titles, points |
| `--line-height-tight` | `1.2` | Titles and numbers |
| `--line-height-body` | `1.45` | Body text |
| `--letter-spacing-title` | `-0.01em` | Titles, for a tighter look |

## Spacing

| Token | Value |
| --- | --- |
| `--space-1` | `4px` |
| `--space-2` | `8px` |
| `--space-3` | `12px` |
| `--space-4` | `16px` |
| `--space-5` | `24px` |
| `--space-6` | `32px` |
| `--space-7` | `48px` |

## Radius

| Token | Value | Use |
| --- | --- | --- |
| `--radius-sm` | `10px` | Small shapes, chart bars |
| `--radius-md` | `20px` | List rows, offer boxes, form fields |
| `--radius-lg` | `32px` | Cards, state boxes, bottom sheets, the nudge pop-up |
| `--radius-pill` | `999px` | All buttons, badges, chips, toggles, value pills |

## Size

| Token | Value | Use |
| --- | --- | --- |
| `--tap-min` | `48px` | Minimum height and width of each tap target |
| `--focus-ring` | `3px solid var(--color-focus)` | Outline for `:focus-visible` |
| `--content-max` | `480px` | Maximum width of the member app column |
| `--host-badge-space` | `64px` | Bottom space on fixed sheets, so the Netlify badge does not cover a button. `0px` if the badge goes |

## Shadow and motion

| Token | Value | Use |
| --- | --- | --- |
| `--shadow-sheet` | `0 -8px 32px rgb(0 0 0 / 0.12)` | Bottom sheet, nudge pop-up |
| `--shadow-card` | `0 1px 2px rgb(0 0 0 / 0.04), 0 8px 28px rgb(0 0 0 / 0.08)` | All cards. Cards have no border |
| `--motion-fast` | `150ms` (0 ms with reduced motion) | Button press, toggle |
| `--motion-base` | `250ms` (0 ms with reduced motion) | List re-order, sheet open |
| `--ease-out` | `cubic-bezier(0.2, 0.8, 0.2, 1)` | All motion |

## References

Layout reference only. Do not copy.

- Bilt member app (screenshots from Nikita, Dec 12): cards, pills, tabs and bronze points.
- Apple Maps place sheets: map on top, one sheet with details.
