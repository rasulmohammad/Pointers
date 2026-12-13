// Order ahead: the page behind the link in the YES text. No sign-in: the offer id in the link is the key.
// The member picks items from a sample menu and pays on Bilt Checkout (staging, test cards only).

import { useEffect, useMemo, useState } from "react";
import { expectedPoints, type OrderConfirmResponse, type OrderMenuResponse, type OrderPayResponse } from "../../lib/checkout/order";
import { Badge, Button, Card } from "../ui/components";
import { formatRate, formatUsd } from "../ui/format";
import { formatPoints } from "../ui/points";
import { StateBox } from "../ui/states";
import "./order.css";

type Phase =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "menu"; menu: OrderMenuResponse }
  | { kind: "paid"; menu: OrderMenuResponse; totalCents?: number };

async function call<T>(init?: RequestInit, qs = ""): Promise<T> {
  const res = await fetch(`/api/order${qs}`, init);
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(body.error ?? `Request failed with status ${res.status}`);
  return body;
}
const post = <T,>(body: unknown) =>
  call<T>({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export function OrderPage() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const offer = params.get("offer") ?? "";
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const [qty, setQty] = useState<Record<string, number>>({});
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const menu = await call<OrderMenuResponse>(undefined, `?offer=${encodeURIComponent(offer)}`);
        // Back from Bilt: Bilt adds sessionId to our success link. The server checks the payment with Bilt.
        const sessionId = params.get("sessionId");
        if (params.get("paid") === "1" && sessionId) {
          const c = await post<OrderConfirmResponse>({ action: "confirm", offer, sessionId });
          if (!live) return;
          if (c.paid) return setPhase({ kind: "paid", menu, totalCents: c.totalCents });
          setPayError("We could not confirm the payment yet. Refresh in a moment.");
        }
        if (!live) return;
        setPhase(menu.paid ? { kind: "paid", menu } : { kind: "menu", menu });
      } catch (err) {
        if (live) setPhase({ kind: "error", message: err instanceof Error ? err.message : "Something went wrong." });
      }
    })();
    return () => {
      live = false;
    };
  }, [offer, params]);

  if (phase.kind === "loading") {
    return (
      <main className="order">
        <StateBox title="Loading the menu…" />
      </main>
    );
  }
  if (phase.kind === "error") {
    return (
      <main className="order">
        <StateBox tone="error" role="alert" title="This order link does not work">
          <p className="ui-state__body">{phase.message}</p>
        </StateBox>
      </main>
    );
  }

  const { menu } = phase;
  if (phase.kind === "paid") {
    return (
      <main className="order">
        <p className="order__eyebrow">Order ahead</p>
        <h1 className="order__title">{menu.placeName}</h1>
        <StateBox title="Paid with Bilt. Your order is in.">
          <p className="ui-state__body">
            {phase.totalCents !== undefined ? `Total ${formatUsd(phase.totalCents)}. ` : ""}
            {phase.totalCents !== undefined && menu.pointsRate
              ? `About ${formatPoints(expectedPoints(phase.totalCents, menu.pointsRate))} Bilt points on the way. `
              : ""}
            Show this page at the counter. {menu.address}
          </p>
        </StateBox>
      </main>
    );
  }

  const lines = menu.items.filter((i) => (qty[i.id] ?? 0) > 0);
  const total = lines.reduce((s, i) => s + i.priceCents * qty[i.id]!, 0);
  const change = (id: string, d: number) =>
    setQty((q) => ({ ...q, [id]: Math.max(0, Math.min(10, (q[id] ?? 0) + d)) }));

  const pay = async () => {
    setPaying(true);
    setPayError(null);
    try {
      const r = await post<OrderPayResponse>({
        action: "pay",
        offer,
        items: lines.map((i) => ({ id: i.id, quantity: qty[i.id] })),
      });
      window.location.assign(r.payUrl);
    } catch (err) {
      setPayError(err instanceof Error ? err.message : "Payment is not available right now.");
      setPaying(false);
    }
  };

  return (
    <main className="order">
      <p className="order__eyebrow">Order ahead</p>
      <h1 className="order__title">{menu.placeName}</h1>
      <p className="order__address">{menu.address}</p>
      <div className="order__note">
        {menu.realMenu ? (
          <Badge tone="info" title="Items and prices from the restaurant's own menu.">
            Restaurant menu
          </Badge>
        ) : (
          <Badge tone="info" title="We wrote these items and prices for the demo. They are not the restaurant's menu.">
            Sample menu
          </Badge>
        )}
        <Badge tone="warning" title="Bilt Checkout staging. Use a test card. No real money moves.">
          Test payment
        </Badge>
      </div>

      <ul className="order__list">
        {menu.items.map((item) => {
          const n = qty[item.id] ?? 0;
          return (
            <Card as="li" key={item.id} className="order__item">
              <div>
                <p className="order__name">{item.name}</p>
                <p className="order__price">{formatUsd(item.priceCents)}</p>
              </div>
              <div className="order__qty">
                <Button variant="secondary" aria-label={`Remove one ${item.name}`} disabled={n === 0} onClick={() => change(item.id, -1)}>
                  −
                </Button>
                <span aria-live="polite">{n}</span>
                <Button variant="secondary" aria-label={`Add one ${item.name}`} disabled={n >= 10} onClick={() => change(item.id, 1)}>
                  +
                </Button>
              </div>
            </Card>
          );
        })}
      </ul>

      {menu.pointsRate ? (
        <Card className="order__rewards">
          <div>
            <p className="order__name">Expected rewards</p>
            <p className="order__price">
              {formatRate(menu.pointsRate)} Bilt points on {total > 0 ? formatUsd(total) : "your order"}
            </p>
          </div>
          <p className="order__points" aria-live="polite">
            {formatPoints(expectedPoints(total, menu.pointsRate))} pts
          </p>
        </Card>
      ) : null}

      {payError && (
        <StateBox tone="error" role="alert" title="Payment did not start">
          <p className="ui-state__body">{payError}</p>
        </StateBox>
      )}

      <div className="order__bar">
        <Button block disabled={total === 0 || paying} onClick={pay}>
          {paying ? "Opening Bilt…" : total === 0 ? "Pick an item" : `Pay ${formatUsd(total)} with Bilt`}
        </Button>
      </div>
    </main>
  );
}
