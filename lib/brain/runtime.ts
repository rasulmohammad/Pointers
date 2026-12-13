import type { EventResponse, Offer } from "../contract";
import { fakeMembers, fakeOffers, fakePartners, fakePlaces, fakeRules, fakeVisits } from "../fakes";
import { NUDGE_MIN_VALUE_CENTS } from "./assumptions";
import type { Deps } from "./handlers";
import { createSpectrumSender, MockSender, type SpectrumModule, type TextSender } from "./photon";
import { MemoryRepo, type BrainRepo } from "./repo";
import { createSqlRepo } from "./repo-sql";
import { templateBody } from "./wording";

type Env = Record<string, string | undefined>;

/** Same switch as the places function: fakes stay on unless FAKE_PLACES is "false". */
export const useFakeData = (env: Env = process.env) => env.FAKE_PLACES !== "false";
export const useFakePhoton = (env: Env = process.env) => env.FAKE_PHOTON !== "false";

let memoryRepo: MemoryRepo | null = null;
let mockSender: MockSender | null = null;

function fakeRepo(): BrainRepo {
  memoryRepo ??= new MemoryRepo({
    members: structuredClone(fakeMembers),
    places: fakePlaces,
    partners: fakePartners,
    rules: structuredClone(fakeRules),
    visits: structuredClone(fakeVisits),
    offers: structuredClone(fakeOffers),
  });
  return memoryRepo;
}

/**
 * Loads the Photon SDK. The SDK is a new dependency that the team has not approved yet.
 * The name sits in a variable so the build does not need the package today.
 * Once `spectrum-ts` is approved and installed, write the two imports out in full so that
 * Netlify bundles the package with the function.
 */
async function loadSdk(): Promise<SpectrumModule> {
  const core = "spectrum-ts";
  const provider = "spectrum-ts/providers/imessage";
  const [{ Spectrum, text }, { imessage }] = await Promise.all([import(core), import(provider)]);
  return { Spectrum, text, imessage } as SpectrumModule;
}

export function getSender(env: Env = process.env): TextSender {
  if (useFakePhoton(env)) {
    mockSender ??= new MockSender();
    return mockSender;
  }
  const projectId = env.PHOTON_PROJECT_ID;
  const projectSecret = env.PHOTON_SECRET_KEY;
  if (!projectId || !projectSecret) {
    // Fail on send, not on start. The event function then falls back to an in-app offer.
    return {
      async send() {
        throw new Error("PHOTON_PROJECT_ID and PHOTON_SECRET_KEY are not set");
      },
    };
  }
  return createSpectrumSender({ projectId, projectSecret, loadSdk });
}

export function buildDeps(env: Env = process.env): Deps {
  return {
    repo: useFakeData(env) ? fakeRepo() : createSqlRepo(),
    sender: getSender(env),
    now: () => new Date(),
    newId: (prefix) => `${prefix}-${crypto.randomUUID()}`,
    env,
  };
}

/** Event answer while FAKE_PLACES is on. It has the contract shape. The UI can build on it. */
export function fakeEventResponse(
  req: { member_id: string; place_id: string; kind: string; value_cents: number },
  now = new Date(),
): EventResponse {
  if (req.kind === "visited") return { nudged: false, reason: "visit_recorded", offer: null, message: null };
  if (req.value_cents < NUDGE_MIN_VALUE_CENTS) return { nudged: false, reason: "value_too_low", offer: null, message: null };
  const place = fakePlaces.find((p) => p.id === req.place_id) ?? fakePlaces[0]!;
  const rule = fakeRules[0]!;
  const offer: Offer = {
    id: `o-fake-${now.getTime()}`,
    rule_id: rule.id,
    member_id: req.member_id,
    sent_at: now.toISOString(),
    channel: "in_app",
    redeemed_at: null,
    spend_cents: null,
    simulated: true,
  };
  return {
    nudged: true,
    reason: "fake",
    offer,
    message: templateBody({ place, rule, valueCents: req.value_cents, endClock: rule.hours.close }),
  };
}
