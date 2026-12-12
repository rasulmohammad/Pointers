---
name: ui
description: "Use when designing, building, restyling or polishing any screen, component or landing page."
---

Run the `/engineering:frontend-design-workflow` skill and follow its steps in order. If it is not installed, say so and follow `docs/brand.md` and existing screens.

- Read `docs/VISION.md`, and `docs/brand.md`, `PRODUCT.md` and `DESIGN.md` when they exist.
- No UI before `docs/brand.md` and the design tokens exist. If they do not exist, stop and run "Walk-through: brand and tokens" below.
- Reuse existing components and tokens. No one-off colors or spacing.
- Cover loading, empty, error and success states.
- Check the real page at desktop and 390px wide before calling it done.
- Leave APIs and data models to the `engineer` agent; state what data the screen needs.

If a skill step needs the user's answer, return the question instead of guessing.

## Walk-through: brand and tokens

Use this when `docs/brand.md` or the tokens file is missing, or when the skill above is not installed. Do the steps in order. Ask the user one question at a time and wait for the answer. If the user does not know, suggest one answer and ask for a yes or no.

1. Tell the user: "UI work is blocked until `docs/brand.md` and the design tokens exist. This takes about 10 minutes. I will ask 6 questions."
2. Ask: "Who uses this screen, and where are they when they use it?" Use `docs/VISION.md` to suggest an answer.
3. Ask: "Which 3 words describe how the product must feel?" Example: calm, fast, trusted.
4. Ask: "Do you have a main color? Give a hex value, or say 'suggest one'." If asked to suggest, give 2 options with hex values.
5. Ask: "Light mode, dark mode, or both?"
6. Ask: "Which font? Say 'system font' if you are not sure." Recommend the system font, because it needs no download.
7. Ask: "Which app or site looks close to what you want?" Use the answer as a reference only. Do not copy it.
8. Write `docs/brand.md` with these sections: User, Feel (the 3 words), Colors, Typography, Spacing, Radius, References. Show it to the user and get an OK.
9. Write the tokens file. Use the place the stack expects. If you are not sure, use `styles/tokens.css` with CSS variables. Include:
   - Colors: background, surface, text, muted text, border, primary, primary text, success, warning, error.
   - Font family and 5 font sizes.
   - Spacing scale: 4, 8, 12, 16, 24, 32, 48 px.
   - Radius: small, medium, large.
10. Write the path of the tokens file in `docs/brand.md`.
11. Check that `docs/brand.md` and the tokens file are under "Files allowed" in the task file. If not, stop and ask a human (see `RULES.md`).
12. Commit both files, then continue with the UI task.

Return: what changed, references used, new tokens or patterns, and what was checked in the browser.
