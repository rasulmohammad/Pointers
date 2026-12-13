# PLAN

Status: draft task split, not yet agreed at standup.
Source of truth for scope, screens and data: `docs/DESIGN.md`.

## Owners

| Person | Area | Items |
| --- | --- | --- |
| Rasul | Setup, data, shared contract | Setup and Netlify deploy. API keys. `lib/contract.ts` with fake data. `db/schema.sql`. NYC restaurant import. Partners and cards data. The places and rules functions. |
| Nikita | All UI | Brand tokens in `docs/brand.md`. Shared components (buttons, place card, pop-up, badges, toggles). Setup screen. Full merchant console (Today, Suggestions, Offer rule, Results). Start with fake data. |
| Bek | Predict and decide | Photon texts. Simulated members and visits. Suggestions and results functions. The event function that decides when to nudge. YES and STOP replies. AI Gateway wording. String scraping. |
| Diana | Member app | Live location on the phone. Ranking. List and map that re-sort while walking. Pop-up. Demo replay mode. Error states. Wires in Nikita's components. |

After the contract and schema are done, Rasul helps with merges or takes the String scraping if Bek is overloaded.

## Order of work

Everyone builds on `lib/contract.ts` and `db/schema.sql`. Rasul does these first.

| Item | Owner | Target (New York time, Sat) |
| --- | --- | --- |
| Netlify deploy over HTTPS | Rasul | 4:45 p.m. |
| `lib/contract.ts` and `db/schema.sql` | Rasul | 5:15 p.m. |
| First Photon test text | Bek | 6:00 p.m. |
| Live location working on a phone | Diana | 6:00 p.m. |
| Everything connected with fake data | All | 7:00 p.m. |
| Walk filmed while places are open | All | 9:00 p.m. |

Later gates are in `SCOPE.md`: feature freeze Sun 1 a.m. and no code after Sun 4 a.m.

## Notes

- Photon texts are a must have. They are the biggest risk. Bek starts with them.
- Nobody owns the Devpost text, the video edit or the filming yet. Assign these at standup.
