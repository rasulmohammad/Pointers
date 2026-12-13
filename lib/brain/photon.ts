// Sending texts through Photon (Spectrum, Stable 1.0).
// Photon has no HTTP send endpoint. Sending needs the `spectrum-ts` SDK.
// Source: photon.codes/docs/webhooks/quickstart, step 5.
// This file never imports the SDK. The SDK module is passed in, so the code builds and
// tests without it. The one line that loads the SDK goes in lib/brain/photon-real.ts
// once the team approves the `spectrum-ts` dependency (plans/bek-brain.md).

export interface TextSender {
  /** Send one text to a phone number in E.164 form, like +12125550123. Throws on failure. */
  send(phone: string, text: string): Promise<void>;
}

/** "(212) 555-0123", "212-555-0123", "1 212 555 0123" and "+12125550123" all become "+12125550123". */
export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/[^\d]/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  if (raw.trim().startsWith("+") && digits.length >= 8 && digits.length <= 15) return `+${digits}`;
  return null;
}

/** For FAKE_PHOTON and tests. Sends nothing. Keeps the texts it was asked to send. */
export class MockSender implements TextSender {
  sent: { phone: string; text: string }[] = [];
  /** Set to make every send fail. */
  failWith: Error | null = null;
  async send(phone: string, text: string) {
    if (this.failWith) throw this.failWith;
    this.sent.push({ phone, text });
    console.log(`photon (fake): would text ${phone.slice(0, -4).replace(/\d/g, "*")}${phone.slice(-4)}: ${text}`);
  }
}

/** The part of the `spectrum-ts` module that this code uses. */
export interface SpectrumModule {
  Spectrum(options: { projectId: string; projectSecret: string; providers: unknown[] }): Promise<unknown>;
  text(body: string): unknown;
  imessage: {
    config(): unknown;
    (app: unknown): {
      user(phone: string): Promise<unknown>;
      space(user: unknown): Promise<{ send(content: unknown): Promise<unknown> }>;
    };
  };
}

/** The real sender. Keeps one SDK connection for as long as the function instance lives. */
export function createSpectrumSender(args: {
  projectId: string;
  projectSecret: string;
  loadSdk: () => Promise<SpectrumModule>;
}): TextSender {
  let app: Promise<{ sdk: SpectrumModule; app: unknown }> | null = null;
  const connect = () => {
    app ??= args.loadSdk().then(async (sdk) => ({
      sdk,
      app: await sdk.Spectrum({
        projectId: args.projectId,
        projectSecret: args.projectSecret,
        providers: [sdk.imessage.config()],
      }),
    }));
    // A failed connect must not stay cached.
    app.catch(() => {
      app = null;
    });
    return app;
  };
  return {
    async send(phone, body) {
      const { sdk, app: spectrum } = await connect();
      const im = sdk.imessage(spectrum);
      const user = await im.user(phone);
      const space = await im.space(user);
      await space.send(sdk.text(body));
    },
  };
}
