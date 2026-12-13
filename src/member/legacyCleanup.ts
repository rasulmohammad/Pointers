// Deletes the old email accounts and session that src/member/authStore.ts kept in localStorage.
// Sign-in is now through Bilt or the demo account, so these keys must not stay on the device.

const LEGACY_KEYS = ["pointers.member.accounts.v1", "pointers.member.session.v1"];

/** Removes the old keys. Returns true if one or more existed. Never throws. */
export function legacyCleanup(storage?: Storage): boolean {
  let found = false;
  try {
    const store = storage ?? globalThis.localStorage;
    if (!store) return false;
    for (const key of LEGACY_KEYS) {
      if (store.getItem(key) !== null) found = true;
      store.removeItem(key);
    }
  } catch {
    // Storage can be blocked (private mode, no permission). Nothing to clean then.
  }
  return found;
}
