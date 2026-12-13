// Answers of the live Bilt functions (/api/bilt/nearby, /api/bilt/availability, /api/bilt/book).
// Types only, so the member app can import them. Shapes come from real Bilt MCP answers (Dec 12, 2026).

/** One restaurant from Bilt omnisearch, with only the fields the app uses. */
export interface LiveMerchant {
  merchant_catalog_id: string;
  name: string;
  address: { street: string | null } | null;
  /** Miles from the search point. Null in fake mode. */
  distance_miles: number | null;
  /** Omnisearch does not send it. A points rate in `offers` means a partner. */
  is_dining_partner?: boolean;
  /** Only "EARN_POINTS" offers, for example { value: "3X", value_type: "EARN_POINTS" }. */
  offers: { value: string | null; value_type: string | null }[];
}

/** GET /api/bilt/nearby?lat&lng */
export interface NearbyAnswer {
  merchants: LiveMerchant[];
  /** ISO time. */
  fetched_at: string;
  /** True when the answer is fixture data (demo account or FAKE_BILT). */
  simulated: boolean;
}

export interface Slot {
  /** "10:00 PM" */
  time: string;
  /** "2026-12-12" */
  date: string;
  /** "22:00:00" */
  rawTime: string;
  /** "open_table", "resy" or "sevenrooms". */
  platform: string;
  typeId: string | null;
  /** True when make_reservation can book it (booking_method "api"). False: the member books on the platform site. */
  bookable: boolean;
  bookingUrl: string | null;
}

/** GET /api/bilt/availability?catalogId&party&from&to */
export interface AvailabilityAnswer {
  hasAvailability: boolean;
  /** "OpenTable", "Resy" and so on. */
  platform: string | null;
  slots: Slot[];
  bookingUrl: string | null;
  simulated: boolean;
}

/** POST /api/bilt/book body. The app sends confirm: true only from the confirm screen. */
export interface BookRequest {
  catalogId: string;
  platform: string;
  partySize: number;
  /** "2026-12-12" */
  date: string;
  /** "22:00:00" */
  time: string;
  typeId: string | null;
  confirm: true;
}

export interface BookAnswer {
  success: boolean;
  /** Bilt error code, for example "SLOT_UNAVAILABLE". Null on success. */
  errorCode: string | null;
  message: string | null;
  /** True when nothing was booked, because this is the demo account or FAKE_BILT. */
  simulated: boolean;
}

/** Most people in one booking from the app. */
export const MAX_PARTY_SIZE = 8;
/** Bilt allows an availability window of 12 hours or less. */
export const MAX_AVAILABILITY_HOURS = 12;
