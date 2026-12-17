/// <reference types="vite/client" />
// The signed-in member and their live rewards choices.
// Sign-in is Sign in with Bilt: the server keeps the session in an httpOnly cookie (GET /api/me).
// Live rewards choices (location, phone) stay on this device, keyed by the member id.
// The phone and the text opt-in also go to the server through POST /api/member.

/** Texts and the phone number work only in local dev. The public site never asks for a number. */
export const TEXTS_AVAILABLE: boolean = import.meta.env.DEV;

export type LocationChoice = "unasked" | "allowed" | "declined";

export interface LiveRewardsState {
  location: LocationChoice;
  /** E.164, for example "+12125550123". null = not opted in. */
  phone: string | null;
  /** true after the member answered the phone screen (either way). */
  phoneAsked: boolean;
}

export interface Account {
  memberId: string;
  name: string;
  liveRewards: LiveRewardsState;
}

const KEY_PREFIX = "pointers.member.live.v1.";
const INITIAL: LiveRewardsState = { location: "unasked", phone: null, phoneAsked: false };

let signedInMemberId: string | null = null;

export function isLiveRewardsOn(s: LiveRewardsState, textsAvailable = TEXTS_AVAILABLE): boolean {
  return s.location === "allowed" && (!textsAvailable || s.phone !== null);
}

// Use the given storage, or localStorage. Returns null when there is no storage (for example in Node).
function pick(storage?: Storage): Storage | null {
  if (storage) return storage;
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function loadLiveRewards(memberId: string, storage?: Storage, textsAvailable = TEXTS_AVAILABLE): LiveRewardsState {
  try {
    const raw = pick(storage)?.getItem(KEY_PREFIX + memberId);
    if (!raw) return { ...INITIAL };
    const saved = { ...INITIAL, ...(JSON.parse(raw) as Partial<LiveRewardsState>) };
    return textsAvailable ? saved : { ...saved, phone: null };
  } catch {
    return { ...INITIAL };
  }
}

/** If the save fails, the app still uses the new state for this visit. */
export function saveLiveRewards(memberId: string, state: LiveRewardsState, storage?: Storage): void {
  try {
    pick(storage)?.setItem(KEY_PREFIX + memberId, JSON.stringify(state));
  } catch {
    // Nothing to do.
  }
}

/** MemberApp calls this after GET /api/me. Nudges read it. */
export function setCurrentMemberId(memberId: string | null): void {
  signedInMemberId = memberId;
}

/** Member id of the signed-in member, or null. */
export function currentMemberId(): string | null {
  return signedInMemberId;
}
