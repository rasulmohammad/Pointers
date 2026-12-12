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
| `--color-surface` | `#f4f4f1` | Cards, sheets, input fields |
| `--color-surface-pressed` | `#e9e9e4` | Pressed state of a surface |
| `--color-text` | `#111111` | Main text (18.9:1 on bg) |
| `--color-text-muted` | `#555555` | Secondary text (7.5:1 on bg, 6.8:1 on surface) |
| `--color-border` | `#6b6b6b` | Input and control borders (5.3:1) |
| `--color-divider` | `#d6d6d1` | Lines between list rows. Decoration only |
| `--color-primary` | `#111111` | Primary button fill |
| `--color-primary-text` | `#ffffff` | Text on a primary button |
| `--color-accent` | `#0b7a4b` | Brand green for fills, map pins, toggles and chart bars. Not for text (5.4:1) |
| `--color-focus` | `#0b7a4b` | Keyboard focus ring |
| `--color-value` | `#075c38` | Dollar value and points text (8.1:1 on bg) |
| `--color-value-bg` | `#eaf6ef` | Background behind a value or offer |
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
| `--font-size-xl` | `24px` | Screen titles, dollar value on a place card |
| `--font-size-xxl` | `32px` | Large numbers on the merchant Results screen |
| `--font-weight-regular` | `400` | Body text |
| `--font-weight-semibold` | `600` | Buttons, labels |
| `--font-weight-bold` | `700` | Titles, dollar values |
| `--line-height-tight` | `1.2` | Titles and numbers |
| `--line-height-body` | `1.45` | Body text |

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
| `--radius-sm` | `6px` | Badges, inputs |
| `--radius-md` | `12px` | Cards, buttons |
| `--radius-lg` | `20px` | Bottom sheets, the nudge pop-up |
| `--radius-pill` | `999px` | Toggles, chips |

## Size

| Token | Value | Use |
| --- | --- | --- |
| `--tap-min` | `48px` | Minimum height and width of each tap target |
| `--focus-ring` | `3px solid var(--color-focus)` | Outline for `:focus-visible` |
| `--content-max` | `480px` | Maximum width of the member app column |

## Shadow and motion

| Token | Value | Use |
| --- | --- | --- |
| `--shadow-sheet` | `0 -4px 24px rgb(0 0 0 / 0.18)` | Bottom sheet, nudge pop-up |
| `--shadow-card` | `0 1px 3px rgb(0 0 0 / 0.12)` | Cards on the merchant console |
| `--motion-fast` | `150ms` (0 ms with reduced motion) | Button press, toggle |
| `--motion-base` | `250ms` (0 ms with reduced motion) | List re-order, sheet open |
| `--ease-out` | `cubic-bezier(0.2, 0.8, 0.2, 1)` | All motion |

## References

Layout reference only. Do not copy.

- Apple Maps place sheets: map on top, one sheet with details.
- Citymapper lists: large rows, one clear number in each row.
