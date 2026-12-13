// Bilt Checkout (staging) client. Hosted payment: our server opens a session,
// the member pays on Bilt's page, then our server reads the session to confirm.
// Spec: https://developers.bilt.com/docs/specs/checkout-sdk.yml
// Never log the client secret or the launch code.

export interface CheckoutLineItem {
  skuId: string;
  title: string;
  quantity: number;
  unitPriceCents: number;
}

export interface CreateSessionInput {
  customerId: string;
  orderId: string;
  items: CheckoutLineItem[];
  successUrl: string;
  cancelUrl: string;
}

export interface SessionState {
  status: string;
  orderId: string;
  subtotalCents: number;
}

export interface BiltCheckout {
  /** Returns the URL of Bilt's hosted payment page. */
  createSession(input: CreateSessionInput): Promise<{ sessionId: string; payUrl: string }>;
  getSession(sessionId: string): Promise<SessionState | null>;
}

export const BILT_STAGING = {
  tokenUrl: "https://staging.biltrewards.com/realms/enterprise-partner/protocol/openid-connect/token",
  apiBase: "https://staging.partnerapi.biltrewards.com",
  pageBase: "https://staging.biltrewards.com/checkout",
};

type Fetch = typeof fetch;

export function createBiltCheckout(opts: { clientId: string; clientSecret: string; fetch?: Fetch }): BiltCheckout {
  const doFetch = opts.fetch ?? fetch;
  let cached: { token: string; expiresAt: number } | null = null;

  async function token(): Promise<string> {
    if (cached && cached.expiresAt > Date.now() + 30_000) return cached.token;
    const res = await doFetch(BILT_STAGING.tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: opts.clientId,
        client_secret: opts.clientSecret,
      }),
    });
    if (!res.ok) throw new Error(`Bilt token request failed with status ${res.status}`);
    const body = (await res.json()) as { access_token: string; expires_in?: number };
    cached = { token: body.access_token, expiresAt: Date.now() + (body.expires_in ?? 300) * 1000 };
    return cached.token;
  }

  return {
    async createSession(input) {
      const res = await doFetch(`${BILT_STAGING.apiBase}/partner/checkout/v1/checkout-sessions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${await token()}`,
          "Idempotency-Key": crypto.randomUUID(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          integratorCustomerId: input.customerId,
          orderId: input.orderId,
          lineItems: input.items.map((i) => ({
            integratorSkuId: i.skuId,
            title: i.title,
            lineItemType: "PRODUCT",
            quantity: i.quantity,
            unitPriceCents: i.unitPriceCents,
            amountCents: i.unitPriceCents * i.quantity,
            currency: "USD",
          })),
          redirectOverrides: { paymentSuccess: input.successUrl, sessionCancel: input.cancelUrl },
        }),
      });
      if (!res.ok) {
        const detail = (await res.text()).slice(0, 300);
        throw new Error(`Bilt session request failed with status ${res.status}: ${detail}`);
      }
      const { data } = (await res.json()) as { data: { sessionId: string; launchCode: string } };
      return {
        sessionId: data.sessionId,
        payUrl: `${BILT_STAGING.pageBase}/${encodeURIComponent(data.sessionId)}#launchCode=${encodeURIComponent(data.launchCode)}`,
      };
    },

    async getSession(sessionId) {
      const res = await doFetch(
        `${BILT_STAGING.apiBase}/partner/checkout/v1/checkout-sessions/${encodeURIComponent(sessionId)}`,
        { headers: { Authorization: `Bearer ${await token()}` } },
      );
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`Bilt session read failed with status ${res.status}`);
      const { data } = (await res.json()) as {
        data: { status: string; orderId: string; amounts?: { subtotalCents?: number } };
      };
      return { status: data.status, orderId: data.orderId, subtotalCents: data.amounts?.subtotalCents ?? 0 };
    },
  };
}
