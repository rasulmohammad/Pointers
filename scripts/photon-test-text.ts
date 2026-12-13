// Sends one real test text through Photon, to check the keys and the allowed numbers.
// Needs the `spectrum-ts` package (ask the team first: plans/bek-brain.md) and PHOTON_PROJECT_ID, PHOTON_SECRET_KEY in .env.
// Run: node --env-file=.env scripts/photon-test-text.ts +12125550123 "optional message"

import { createSpectrumSender, normalizePhone, type SpectrumModule } from "../lib/brain/photon.ts";

const [rawPhone, ...rest] = process.argv.slice(2);
const phone = rawPhone ? normalizePhone(rawPhone) : null;
if (!phone) {
  console.error('Usage: node --env-file=.env scripts/photon-test-text.ts +12125550123 "optional message"');
  process.exit(1);
}
const projectId = process.env.PHOTON_PROJECT_ID;
const projectSecret = process.env.PHOTON_SECRET_KEY;
if (!projectId || !projectSecret) {
  console.error("Set PHOTON_PROJECT_ID and PHOTON_SECRET_KEY in .env first.");
  process.exit(1);
}

const sender = createSpectrumSender({
  projectId,
  projectSecret,
  loadSdk: async () => {
    const [{ Spectrum, text }, { imessage }] = await Promise.all([
      import("spectrum-ts"),
      import("spectrum-ts/providers/imessage"),
    ]);
    return { Spectrum, text, imessage } as unknown as SpectrumModule;
  },
});

const body = rest.join(" ") || "Test from the Pointers team. If you can read this, Photon texts work. Reply YES to test replies.";
try {
  await sender.send(phone, body);
  console.log(`Sent to ${phone.slice(0, -4).replace(/\d/g, "*")}${phone.slice(-4)}.`);
  process.exit(0);
} catch (err) {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(`Send failed: ${msg}`);
  if (/not allowed/i.test(msg)) {
    console.error("Photon only texts numbers that are added as users on the project. Ask the project owner to add this number.");
  }
  process.exit(1);
}
