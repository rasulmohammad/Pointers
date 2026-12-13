import type { ErrorResponse } from "../../lib/contract";
import { buildDeps } from "../../lib/brain/runtime";
import { createBiltCheckout, type BiltCheckout } from "../../lib/checkout/bilt";
import { handleOrder } from "../../lib/checkout/order";

// /api/order. The order-ahead page: GET ?offer=ID for the menu, POST { action: "pay" | "confirm" }.
// Payment runs on Bilt Checkout staging. Needs BILT_CHECKOUT_CLIENT_ID and BILT_CHECKOUT_CLIENT_SECRET.
const noBilt: BiltCheckout = {
  async createSession() {
    throw new Error("BILT_CHECKOUT_CLIENT_ID and BILT_CHECKOUT_CLIENT_SECRET are not set");
  },
  async getSession() {
    throw new Error("BILT_CHECKOUT_CLIENT_ID and BILT_CHECKOUT_CLIENT_SECRET are not set");
  },
};

export default async (req: Request): Promise<Response> => {
  const url = new URL(req.url);
  let input: Record<string, unknown>;
  if (req.method === "GET") {
    input = { offer: url.searchParams.get("offer") };
  } else if (req.method === "POST") {
    try {
      input = (await req.json()) as Record<string, unknown>;
      if (typeof input !== "object" || input === null) throw new Error("not an object");
    } catch {
      return Response.json({ error: "body must be a JSON object" } satisfies ErrorResponse, { status: 400 });
    }
  } else {
    return Response.json({ error: "use GET or POST" } satisfies ErrorResponse, { status: 405 });
  }

  const id = process.env.BILT_CHECKOUT_CLIENT_ID;
  const secret = process.env.BILT_CHECKOUT_CLIENT_SECRET;
  const bilt = id && secret ? createBiltCheckout({ clientId: id, clientSecret: secret }) : noBilt;
  const { repo, now } = buildDeps();
  try {
    const result = await handleOrder({ repo, bilt, now, origin: url.origin }, req.method, input);
    return Response.json(result.body, { status: result.status, headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("order: error", err instanceof Error ? err.message : err);
    return Response.json({ error: "Payment is not available right now. Try again." } satisfies ErrorResponse, { status: 503 });
  }
};

export const config = { path: "/api/order" };
