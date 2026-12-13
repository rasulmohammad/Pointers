// Registers the inbound webhook with Photon, once, after the site is deployed.
// Photon shows the signing secret one time. Put it in Netlify as PHOTON_WEBHOOK_SECRET. Never commit it.
// Run: node --env-file=.env scripts/photon-register-webhook.ts https://<site>.netlify.app/api/photon/webhook

const url = process.argv[2];
const projectId = process.env.PHOTON_PROJECT_ID;
const projectSecret = process.env.PHOTON_SECRET_KEY;
if (!url || !url.startsWith("https://")) {
  console.error("Usage: node --env-file=.env scripts/photon-register-webhook.ts https://<site>.netlify.app/api/photon/webhook");
  process.exit(1);
}
if (!projectId || !projectSecret) {
  console.error("Set PHOTON_PROJECT_ID and PHOTON_SECRET_KEY in .env first.");
  process.exit(1);
}

const auth = Buffer.from(`${projectId}:${projectSecret}`).toString("base64");
const res = await fetch(`https://spectrum.photon.codes/projects/${projectId}/webhooks/`, {
  method: "POST",
  headers: { authorization: `Basic ${auth}`, "content-type": "application/json" },
  body: JSON.stringify({ webhookUrl: url }),
});
const json = (await res.json().catch(() => null)) as { succeed?: boolean; data?: { id?: string; signingSecret?: string } } | null;
if (!res.ok || !json?.succeed) {
  console.error(`Photon answered ${res.status}.`, JSON.stringify(json));
  process.exit(1);
}
console.log(`Webhook ${json.data?.id} registered for ${url}`);
console.log("Signing secret (shown once). Set it in Netlify as PHOTON_WEBHOOK_SECRET:");
console.log(json.data?.signingSecret);
