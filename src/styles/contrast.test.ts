import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const css = readFileSync(fileURLToPath(new URL("./tokens.css", import.meta.url)), "utf8");

function token(name: string): string {
  const match = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!match) throw new Error(`Token --${name} is missing or is not a 6-digit hex color`);
  return match[1];
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// [foreground, background, minimum ratio]
const pairs: [string, string, number][] = [
  ["color-text", "color-bg", 7],
  ["color-text", "color-surface", 7],
  ["color-text", "color-surface-pressed", 7],
  ["color-primary-text", "color-primary", 7],
  ["color-value", "color-bg", 7],
  ["color-value", "color-surface", 7],
  ["color-value", "color-value-bg", 7],
  ["color-success", "color-success-bg", 7],
  ["color-warning", "color-warning-bg", 7],
  ["color-error", "color-error-bg", 7],
  ["color-error", "color-bg", 7],
  ["color-info", "color-info-bg", 7],
  ["color-text-muted", "color-bg", 4.5],
  ["color-text-muted", "color-surface", 4.5],
  // Borders, focus rings and fills: WCAG 3:1 for non-text parts.
  ["color-border", "color-bg", 3],
  ["color-accent", "color-bg", 3],
  ["color-focus", "color-bg", 3],
];

describe("token contrast", () => {
  it.each(pairs)("%s on %s is at least %d:1", (fg, bg, min) => {
    expect(contrast(token(fg), token(bg))).toBeGreaterThanOrEqual(min);
  });
});
