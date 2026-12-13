// Live Bilt MCP calls for the member app: restaurants near the member, open tables, and one booking.
// Unlike the sync, these run on request with inputs. Only bookTable() calls a write tool, and only
// after the member confirms in the app. Nothing here logs tokens, positions or member data.

import { McpClient } from "./mcp";
import {
  MAX_AVAILABILITY_HOURS,
  MAX_PARTY_SIZE,
  type AvailabilityAnswer,
  type BookAnswer,
  type BookRequest,
  type LiveMerchant,
  type NearbyAnswer,
  type Slot,
} from "./live-types";

/** Results from one omnisearch. */
export const NEARBY_PAGE_SIZE = 20;
/** Positions are rounded to 4 decimals (about 11 m) before they go to Bilt. */
const POSITION_DECIMALS = 4;

/** Bilt's error for a declined or failed live call. */
export class LiveCallError extends Error {
  constructor(
    message: string,
    readonly code: string | null = null,
  ) {
    super(message);
    this.name = "LiveCallError";
  }
}

const round = (n: number) => Number(n.toFixed(POSITION_DECIMALS));

function asObject(x: unknown): Record<string, unknown> {
  return x && typeof x === "object" ? (x as Record<string, unknown>) : {};
}
const str = (x: unknown): string | null => (typeof x === "string" ? x : null);

/** Keeps only the fields the app uses. Drops descriptions, phone, ranking reasons and model guidance. */
export function toLiveMerchant(raw: unknown): LiveMerchant | null {
  const m = asObject(raw);
  const id = str(m.merchant_catalog_id);
  const name = str(m.name);
  if (!id || !name) return null;
  const offers = Array.isArray(m.offers) ? m.offers.map(asObject) : [];
  return {
    merchant_catalog_id: id,
    name,
    address: { street: str(asObject(m.address).street) },
    distance_miles: typeof m.distance_miles === "number" ? m.distance_miles : null,
    ...(typeof m.is_dining_partner === "boolean" ? { is_dining_partner: m.is_dining_partner } : {}),
    offers: offers
      .filter((o) => o.value_type === "EARN_POINTS")
      .map((o) => ({ value: str(o.value), value_type: "EARN_POINTS" })),
  };
}

/** The tool data, or a LiveCallError with Bilt's code. */
async function call(client: McpClient, tool: string, args: Record<string, unknown>): Promise<Record<string, unknown>> {
  const r = await client.callTool(tool, args);
  if (!r.ok) {
    const code = /\[([A-Z_]+)\]/.exec(r.error ?? "")?.[1] ?? null;
    throw new LiveCallError(`${tool} failed`, code);
  }
  return asObject(r.data);
}

/** Restaurants that earn Bilt points near a position, closest first. */
export async function searchNearby(client: McpClient, lat: number, lng: number, now = new Date()): Promise<NearbyAnswer> {
  const data = await call(client, "omnisearch", {
    query: "restaurants that earn Bilt points",
    categories: ["DINING"],
    latitude: round(lat),
    longitude: round(lng),
    page_size: NEARBY_PAGE_SIZE,
  });
  const merchants = (Array.isArray(asObject(data.data).merchants) ? (asObject(data.data).merchants as unknown[]) : [])
    .map(toLiveMerchant)
    .filter((m): m is LiveMerchant => m !== null);
  return { merchants, fetched_at: now.toISOString(), simulated: false };
}

/** Turns Bilt's availability data into slots. A slot is bookable when its platform books by "api". */
export function toAvailability(raw: unknown): AvailabilityAnswer {
  const d = asObject(raw);
  const methods = asObject(d.platform_info);
  const slots: Slot[] = (Array.isArray(d.available_reservations) ? d.available_reservations : []).map((s) => {
    const o = asObject(s);
    const platform = str(o.platform) ?? "";
    return {
      time: str(o.time) ?? "",
      date: str(o.raw_date) ?? "",
      rawTime: str(o.raw_time) ?? "",
      platform,
      typeId: str(o.type_id),
      bookable: asObject(methods[platform]).booking_method === "api" && !o.booking_url,
      bookingUrl: str(o.booking_url),
    };
  });
  return {
    hasAvailability: d.has_availability === true && slots.length > 0,
    platform: str(d.reservation_platform),
    slots,
    bookingUrl: str(d.booking_url),
    simulated: false,
  };
}

export interface AvailabilityQuery {
  catalogId: string;
  partySize: number;
  /** Local New York time, "YYYY-MM-DDTHH:MM:SS". */
  from: string;
  to: string;
}

const LOCAL_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;

/** Checks an availability query. Returns an error message, or null when it is good. */
export function checkAvailabilityQuery(q: AvailabilityQuery): string | null {
  if (!q.catalogId) return "catalogId is required";
  if (!Number.isInteger(q.partySize) || q.partySize < 1 || q.partySize > MAX_PARTY_SIZE) return `party must be 1 to ${MAX_PARTY_SIZE}`;
  if (!LOCAL_TIME.test(q.from) || !LOCAL_TIME.test(q.to)) return "from and to must be YYYY-MM-DDTHH:MM:SS";
  const hours = (Date.parse(`${q.to}Z`) - Date.parse(`${q.from}Z`)) / 3_600_000;
  if (!(hours > 0) || hours > MAX_AVAILABILITY_HOURS) return `the window must be more than 0 and at most ${MAX_AVAILABILITY_HOURS} hours`;
  return null;
}

export async function getAvailability(client: McpClient, q: AvailabilityQuery): Promise<AvailabilityAnswer> {
  const data = await call(client, "get_reservation_availability", {
    merchant_catalog_id: q.catalogId,
    start_time: q.from,
    end_time: q.to,
    party_size: q.partySize,
  });
  return toAvailability(data.data);
}

const BOOKABLE_PLATFORMS = ["open_table", "sevenrooms"];

/** Checks a booking request. Returns an error message, or null when it is good. */
export function checkBookRequest(b: Partial<BookRequest>): string | null {
  if (b.confirm !== true) return "the member must confirm the booking";
  if (!b.catalogId) return "catalogId is required";
  if (!b.platform || !BOOKABLE_PLATFORMS.includes(b.platform)) return "this platform cannot be booked in the app";
  if (!Number.isInteger(b.partySize) || b.partySize! < 1 || b.partySize! > MAX_PARTY_SIZE) return `partySize must be 1 to ${MAX_PARTY_SIZE}`;
  if (!b.date || !/^\d{4}-\d{2}-\d{2}$/.test(b.date)) return "date must be YYYY-MM-DD";
  if (!b.time || !/^\d{2}:\d{2}(:\d{2})?$/.test(b.time)) return "time must be HH:MM:SS";
  return null;
}

/**
 * Books one table with make_reservation. This changes the member's real account.
 * Call it only after checkBookRequest() and the member's confirm.
 */
export async function bookTable(client: McpClient, b: BookRequest): Promise<BookAnswer> {
  const r = await client.callTool("make_reservation", {
    platform: b.platform,
    party_size: b.partySize,
    reservation_date: b.date,
    reservation_time: b.time,
    merchant_catalog_id: b.catalogId,
    ...(b.typeId ? { type_id: b.typeId } : {}),
  });
  if (r.ok) return { success: true, errorCode: null, message: null, simulated: false };
  const code = /\[([A-Z_]+)\]/.exec(r.error ?? "")?.[1] ?? null;
  const message = str(asObject(r.data).message);
  return { success: false, errorCode: code, message, simulated: false };
}

// ---------- New York local time ----------

/** "YYYY-MM-DDTHH:MM:SS" in New York time. */
export function newYorkLocal(d: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}:${get("second")}`;
}

// ---------- Fixtures (demo account and FAKE_BILT) ----------

function fakeMerchant(id: string, name: string, street: string, rate: string): LiveMerchant {
  return { merchant_catalog_id: id, name, address: { street }, distance_miles: null, offers: [{ value: rate, value_type: "EARN_POINTS" }] };
}

/** Real Bilt partner names and rates from Dec 12, 2026, plus two fake places so the fake place list also changes. */
export function fakeNearby(now = new Date()): NearbyAnswer {
  return {
    merchants: [
      fakeMerchant("fake-st-tropez", "St Tropez West Village", "304 W 4th St", "3X"),
      fakeMerchant("fake-cappones", "Cappone's", "11 Abingdon Sq", "3X"),
      fakeMerchant("fake-stafili", "Stafili Wine Cafe", "796 Greenwich St", "3X"),
      fakeMerchant("fake-la-devozione", "La Devozione", "428 W 16th St", "3X"),
      fakeMerchant("fake-serafina", "Serafina Meatpacking", "7 9th Ave", "1X"),
      fakeMerchant("fake-rubys", "Ruby's Kitchen", "75 9th Ave", "3X"),
      fakeMerchant("fake-perry", "Perry Coffee", "45 Perry St", "2X"),
    ],
    fetched_at: now.toISOString(),
    simulated: true,
  };
}

/** Three bookable slots, 30 minutes apart, from the next half hour on. */
export function fakeAvailability(now = new Date()): AvailabilityAnswer {
  const start = new Date(Math.ceil(now.getTime() / 1_800_000) * 1_800_000);
  const slots: Slot[] = [0, 1, 2].map((i) => {
    const local = newYorkLocal(new Date(start.getTime() + i * 1_800_000));
    const [date, rawTime] = local.split("T");
    const [h, m] = rawTime.split(":").map(Number);
    const time = `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
    return { time, date, rawTime, platform: "open_table", typeId: "1", bookable: true, bookingUrl: null };
  });
  return { hasAvailability: true, platform: "OpenTable", slots, bookingUrl: null, simulated: true };
}

export function fakeBooking(): BookAnswer {
  return { success: true, errorCode: null, message: "Demo booking. No table was booked.", simulated: true };
}
