// Demo member accounts. DEMO ONLY: accounts live on this device, in localStorage.
// There is no server login. Anyone with this phone can read the stored data.
// We never store the plain password. We store a SHA-256 hash with a random salt.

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
  email: string;
  liveRewards: LiveRewardsState;
}

type Result = { ok: true; account: Account } | { ok: false; error: string };

interface StoredAccount extends Account {
  salt: string;
  passwordHash: string;
}

/** All accounts on this device, keyed by the normalized email. */
type AccountMap = Record<string, StoredAccount>;

const ACCOUNTS_KEY = "pointers.member.accounts.v1";
const SESSION_KEY = "pointers.member.session.v1";

const DUPLICATE_ERROR = "An account with this email already exists. Log in instead.";
const LOGIN_ERROR = "Email or password is wrong.";
const SAVE_ERROR = "Could not save your account on this device.";

export function isLiveRewardsOn(s: LiveRewardsState): boolean {
  return s.location === "allowed" && s.phone !== null;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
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

function readAccounts(store: Storage | null): AccountMap {
  try {
    const raw = store?.getItem(ACCOUNTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as AccountMap;
  } catch {
    return {};
  }
}

/** Returns false when the write fails (no storage, storage full, private mode). */
function writeAccounts(store: Storage | null, accounts: AccountMap): boolean {
  try {
    if (!store) return false;
    store.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
    return true;
  } catch {
    return false;
  }
}

function writeSession(store: Storage | null, emailKey: string): void {
  try {
    store?.setItem(SESSION_KEY, emailKey);
  } catch {
    // The account is still saved. The member must log in again next time.
  }
}

// Remove the salt and hash before we give the account to the app.
function toAccount(s: StoredAccount): Account {
  return { memberId: s.memberId, name: s.name, email: s.email, liveRewards: { ...s.liveRewards } };
}

function toHex(bytes: ArrayBuffer | Uint8Array): string {
  return Array.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  return toHex(await crypto.subtle.digest("SHA-256", data));
}

export async function registerAccount(
  i: { name: string; email: string; password: string },
  storage?: Storage,
): Promise<Result> {
  const name = i.name.trim();
  const emailKey = normalizeEmail(i.email);
  if (!name) return { ok: false, error: "Type your name." };
  if (!emailKey.includes("@")) return { ok: false, error: "Type a valid email." };
  if (!i.password) return { ok: false, error: "Type a password." };

  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const passwordHash = await hashPassword(i.password, salt);

  // Read after the await, so two sign-ups at the same time cannot overwrite each other.
  const store = pick(storage);
  const accounts = readAccounts(store);
  if (accounts[emailKey]) return { ok: false, error: DUPLICATE_ERROR };

  const stored: StoredAccount = {
    memberId: `web_${crypto.randomUUID()}`,
    name,
    email: emailKey,
    liveRewards: { location: "unasked", phone: null, phoneAsked: false },
    salt,
    passwordHash,
  };
  if (!writeAccounts(store, { ...accounts, [emailKey]: stored })) return { ok: false, error: SAVE_ERROR };

  // A new account is logged in at once.
  writeSession(store, emailKey);
  return { ok: true, account: toAccount(stored) };
}

export async function logIn(email: string, password: string, storage?: Storage): Promise<Result> {
  const store = pick(storage);
  const emailKey = normalizeEmail(email);
  const stored = readAccounts(store)[emailKey];
  if (!stored) return { ok: false, error: LOGIN_ERROR };
  if ((await hashPassword(password, stored.salt)) !== stored.passwordHash) {
    return { ok: false, error: LOGIN_ERROR };
  }
  writeSession(store, emailKey);
  return { ok: true, account: toAccount(stored) };
}

/** The logged-in account, or null. */
export function loadSession(storage?: Storage): Account | null {
  const store = pick(storage);
  try {
    const emailKey = store?.getItem(SESSION_KEY);
    if (!emailKey) return null;
    const stored = readAccounts(store)[emailKey];
    return stored ? toAccount(stored) : null;
  } catch {
    return null;
  }
}

/**
 * Changes the live rewards choices of one account and saves them.
 * Throws if no account has this email.
 */
export function updateLiveRewards(email: string, patch: Partial<LiveRewardsState>, storage?: Storage): Account {
  const store = pick(storage);
  const emailKey = normalizeEmail(email);
  const accounts = readAccounts(store);
  const stored = accounts[emailKey];
  if (!stored) throw new Error(`No account for ${emailKey} on this device.`);

  const next: StoredAccount = { ...stored, liveRewards: { ...stored.liveRewards, ...patch } };
  // If the save fails, the app still gets the new state for this visit.
  writeAccounts(store, { ...accounts, [emailKey]: next });
  return toAccount(next);
}

export function logOut(storage?: Storage): void {
  try {
    pick(storage)?.removeItem(SESSION_KEY);
  } catch {
    // Nothing to do. The session stays.
  }
}

/** Member id of the logged-in account, or null. */
export function currentMemberId(storage?: Storage): string | null {
  return loadSession(storage)?.memberId ?? null;
}
