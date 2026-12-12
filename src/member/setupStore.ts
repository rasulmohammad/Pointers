// Keeps the member's setup choices on the phone (localStorage).
// The phone number is not stored here. Only card ids and opt-ins.

import type { SetupOptIns, SetupResult } from "../ui/setup-logic";

const KEY = "pointers.member.setup.v1";

export interface StoredSetup {
  cardIds: string[];
  optIns: SetupOptIns;
}

export function loadSetup(storage: Pick<Storage, "getItem"> = localStorage): StoredSetup | null {
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSetup;
    if (!Array.isArray(parsed.cardIds) || typeof parsed.optIns !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveSetup(result: SetupResult, storage: Pick<Storage, "setItem"> = localStorage): StoredSetup {
  const stored: StoredSetup = { cardIds: result.cardIds, optIns: result.optIns };
  storage.setItem(KEY, JSON.stringify(stored));
  return stored;
}

export function clearSetup(storage: Pick<Storage, "removeItem"> = localStorage): void {
  storage.removeItem(KEY);
}
