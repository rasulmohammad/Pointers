// Turns any Bilt tool output (unknown JSON) into a simple render model.
// Pure functions. Nothing here throws.

export type RowRole = "title" | "amount" | "date" | "extra";

export interface Column {
  key: string;
  label: string;
  role: RowRole;
}

export interface Field {
  key: string;
  label: string;
  value: string;
}

export interface Cell {
  role: RowRole;
  label: string;
  value: string;
}

export type RenderModel =
  | { kind: "empty" }
  | { kind: "text"; text: string }
  | { kind: "list"; items: string[]; more: number }
  | { kind: "table"; columns: Column[]; rows: Cell[][]; total: number; more: number; extra: Field[] }
  | { kind: "fields"; fields: Field[]; nested: { key: string; label: string; data: unknown }[] };

/** Most rows shown in one table. */
export const MAX_ROWS = 25;

const WRAPPER_KEYS = ["items", "transactions", "results", "data", "records", "list"];
const TITLE_KEYS = ["name", "title", "merchant", "merchant_name", "description", "restaurant", "venue", "property"];
const AMOUNT_KEYS = ["amount_cents", "amount", "balance", "total", "points", "value"];
const DATE_KEYS = ["date", "posted_at", "created_at", "start_time", "timestamp", "due_date"];
const VERBS = ["get", "list", "fetch", "search", "find", "read", "show"];

type Scalar = string | number | boolean | null;

function isScalar(v: unknown): v is Scalar {
  return v === null || typeof v === "string" || typeof v === "number" || typeof v === "boolean";
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function words(name: string): string[] {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[\s_\-.]+/)
    .filter(Boolean)
    .map((w) => w.toLowerCase());
}

function sentence(parts: string[]): string {
  const text = parts.join(" ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "get_card_transactions" -> "Card transactions". */
export function toLabel(toolName: string): string {
  const parts = words(String(toolName ?? ""));
  if (parts.length === 0) return "Unknown";
  if (parts.length > 1 && VERBS.includes(parts[0])) parts.shift();
  return sentence(parts);
}

/** Label for a data key. "amount_cents" -> "Amount". */
export function keyLabel(key: string): string {
  const parts = words(key);
  if (parts.length > 1 && parts[parts.length - 1] === "cents") parts.pop();
  return parts.length === 0 ? "Value" : sentence(parts);
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const DATE_TIME = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/;

/** "2026-12-12" -> "Dec 12, 2026". Returns null when the value is not a date. */
export function formatDate(value: unknown): string | null {
  let ms: number;
  let timeZone: string | undefined;
  if (typeof value === "string" && DATE_ONLY.test(value)) {
    ms = Date.parse(`${value}T00:00:00Z`);
    timeZone = "UTC";
  } else if (typeof value === "string" && DATE_TIME.test(value)) {
    ms = Date.parse(value);
  } else if (typeof value === "number" && value > 1e9) {
    // Seconds or milliseconds since 1970.
    ms = value < 1e12 ? value * 1000 : value;
  } else {
    return null;
  }
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone });
}

function dollars(n: number): string {
  const text = Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${n < 0 ? "-" : ""}$${text}`;
}

/** One scalar as display text, with the key as a hint for money and dates. */
export function formatValue(key: string, value: unknown): string {
  const k = key.toLowerCase();
  if (value === null || value === undefined) return "None";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return String(value);
    if (k.endsWith("_cents")) return dollars(value / 100);
    if (/amount|balance|total|price/.test(k)) return dollars(value);
    if (DATE_KEYS.includes(k) || /(_at|_date|_time)$/.test(k)) return formatDate(value) ?? String(value);
    return value.toLocaleString("en-US");
  }
  if (typeof value === "string") return formatDate(value) ?? value;
  return safeJson(value);
}

function safeJson(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2) ?? String(value);
  } catch {
    return String(value);
  }
}

function pickKey(keys: string[], wanted: string[], used: Set<string>): string | undefined {
  return wanted.find((w) => keys.includes(w) && !used.has(w));
}

function isIdKey(k: string): boolean {
  return k === "id" || /_id$|Id$/.test(k);
}

function tableModel(rows: Record<string, unknown>[], extra: Field[]): RenderModel {
  const sample = rows.slice(0, MAX_ROWS);
  // Keys whose values are scalars in the sample, in first-seen order.
  const keys: string[] = [];
  for (const row of sample) {
    for (const [k, v] of Object.entries(row)) {
      if (!keys.includes(k) && isScalar(v) && v !== null) keys.push(k);
    }
  }
  for (const row of sample) {
    for (const [k, v] of Object.entries(row)) {
      if (keys.includes(k) && !isScalar(v)) keys.splice(keys.indexOf(k), 1);
    }
  }
  if (keys.length === 0) return { kind: "text", text: safeJson(rows.slice(0, MAX_ROWS)) };

  const used = new Set<string>();
  const columns: Column[] = [];
  const add = (key: string | undefined, role: RowRole) => {
    if (!key) return;
    used.add(key);
    columns.push({ key, label: keyLabel(key), role });
  };
  add(pickKey(keys, TITLE_KEYS, used), "title");
  add(pickKey(keys, AMOUNT_KEYS, used), "amount");
  add(pickKey(keys, DATE_KEYS, used), "date");

  const isShort = (k: string) => sample.every((r) => String(r[k] ?? "").length <= 32);
  const rest = keys.filter((k) => !used.has(k));
  const ordered = [...rest.filter((k) => !isIdKey(k) && isShort(k)), ...rest.filter((k) => isIdKey(k) || !isShort(k))];
  // One extra column. Two when one of them must become the title. Four when no known key matched.
  const hasTitle = columns.some((c) => c.role === "title");
  const extras = columns.length === 0 ? 4 : hasTitle ? 1 : 2;
  for (const k of ordered.slice(0, Math.min(extras, 4 - columns.length))) add(k, "extra");
  // The first column becomes the title when no title-like key exists.
  if (!columns.some((c) => c.role === "title")) {
    const first = columns.find((c) => c.role === "extra") ?? columns[0];
    first.role = "title";
    columns.sort((a, b) => (a.role === "title" ? -1 : b.role === "title" ? 1 : 0));
  }

  return {
    kind: "table",
    columns,
    rows: sample.map((row) =>
      columns.map((c) => ({ role: c.role, label: c.label, value: row[c.key] == null ? "" : formatValue(c.key, row[c.key]) })),
    ),
    total: rows.length,
    more: Math.max(0, rows.length - MAX_ROWS),
    extra,
  };
}

function isObjectArray(v: unknown): v is Record<string, unknown>[] {
  return Array.isArray(v) && v.length > 0 && v.every(isPlainObject);
}

function describeArray(arr: unknown[], extra: Field[]): RenderModel {
  if (arr.length === 0) return { kind: "empty" };
  if (isObjectArray(arr)) return tableModel(arr, extra);
  if (arr.every(isScalar)) {
    return {
      kind: "list",
      items: arr.slice(0, MAX_ROWS).map((v) => formatValue("", v)),
      more: Math.max(0, arr.length - MAX_ROWS),
    };
  }
  return { kind: "text", text: safeJson(arr) };
}

function describeInner(data: unknown): RenderModel {
  if (data === null || data === undefined) return { kind: "empty" };
  if (typeof data === "string") return data.trim() === "" ? { kind: "empty" } : { kind: "text", text: data };
  if (typeof data === "number" || typeof data === "boolean") return { kind: "text", text: formatValue("", data) };
  if (Array.isArray(data)) return describeArray(data, []);
  if (!isPlainObject(data)) return { kind: "text", text: String(data) };

  const entries = Object.entries(data);
  if (entries.length === 0) return { kind: "empty" };

  // An object with one main array: show the array as rows and the scalars above it.
  const arrayKeys = entries.filter(([, v]) => isObjectArray(v)).map(([k]) => k);
  // When several arrays exist and only one has rows (for example "settled" and an empty "pending"), use it.
  const filled = arrayKeys.filter((k) => (data[k] as unknown[]).length > 0);
  const mainKey =
    WRAPPER_KEYS.find((k) => arrayKeys.includes(k)) ??
    (arrayKeys.length === 1 ? arrayKeys[0] : filled.length === 1 ? filled[0] : undefined);
  const fields: Field[] = entries
    .filter(([, v]) => isScalar(v))
    .map(([k, v]) => ({ key: k, label: keyLabel(k), value: formatValue(k, v) }));
  if (mainKey) {
    // Empty arrays next to the main array do not count.
    const others = entries.filter(([k, v]) => k !== mainKey && !isScalar(v) && !(Array.isArray(v) && v.length === 0));
    if (others.length === 0) return describeArray(data[mainKey] as unknown[], fields);
  }

  return {
    kind: "fields",
    fields,
    nested: entries.filter(([, v]) => !isScalar(v)).map(([k, v]) => ({ key: k, label: keyLabel(k), data: v })),
  };
}

/** Render model for any tool output. Never throws. */
export function describe(data: unknown): RenderModel {
  try {
    return describeInner(data);
  } catch {
    return { kind: "text", text: "This data could not be shown." };
  }
}

/** "Synced 5 min ago". `now` is epoch milliseconds. */
export function syncedLabel(syncedAt: string | null, now: number): string {
  const ms = syncedAt ? Date.parse(syncedAt) : NaN;
  if (!Number.isFinite(ms)) return "Not synced yet";
  const min = Math.floor((now - ms) / 60000);
  if (min < 1) return "Synced just now";
  if (min < 60) return `Synced ${min} min ago`;
  if (min < 24 * 60) return `Synced ${Math.floor(min / 60)} h ago`;
  return `Synced ${formatDate(new Date(ms).toISOString()) ?? ""}`.trim();
}
