// Pure logic for the setup screen. Kept apart from the component so it is easy to test.

export interface SetupOptIns {
  /** Live location while the app is open. */
  location: boolean;
  /** Personalized offers from merchants. */
  offers: boolean;
  /** Text-message nudges through Photon. */
  texts: boolean;
}

export interface SetupResult {
  cardIds: string[];
  optIns: SetupOptIns;
  /** E.164 format, for example "+12125550123". Only present when texts are on. */
  phone?: string;
}

export interface SetupState {
  cardIds: string[];
  optIns: SetupOptIns;
  phoneInput: string;
}

export const initialSetupState: SetupState = {
  cardIds: [],
  optIns: { location: false, offers: false, texts: false },
  phoneInput: "",
};

/**
 * US numbers only for the demo. Accepts "212 555 0123", "(212) 555-0123", "+1 212-555-0123".
 * Returns E.164 ("+12125550123") or null.
 */
export function normalizeUsPhone(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return null;
}

export type SetupCheck = { ok: true; result: SetupResult } | { ok: false; phoneError: string };

export function checkSetup(state: SetupState): SetupCheck {
  const { cardIds, optIns, phoneInput } = state;
  if (!optIns.texts) return { ok: true, result: { cardIds, optIns } };

  if (phoneInput.trim() === "") {
    return { ok: false, phoneError: "Add a phone number to get texts, or turn text messages off." };
  }
  const phone = normalizeUsPhone(phoneInput);
  if (!phone) {
    return { ok: false, phoneError: "Enter a 10-digit US phone number, for example 212 555 0123." };
  }
  return { ok: true, result: { cardIds, optIns, phone } };
}

export function toggleCard(cardIds: string[], id: string): string[] {
  return cardIds.includes(id) ? cardIds.filter((c) => c !== id) : [...cardIds, id];
}
