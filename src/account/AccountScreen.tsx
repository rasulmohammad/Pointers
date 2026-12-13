// Account page: the member's own Bilt data, one dropdown for each section.
// Presentational only: props in, callbacks out. Styles: src/account/account.css.

import { useEffect, useState } from "react";
import type { AccountView, AgentContext, ToolSnapshot } from "../../lib/bilt/types";
import { Badge, Button } from "../ui/components";
import { describe, syncedLabel, toLabel } from "./format";
import "./account.css";

export interface AccountScreenProps {
  view: AccountView;
  context: AgentContext | null;
  onRefresh: () => void;
  refreshing: boolean;
  refreshError?: string | null;
  onBack: () => void;
  onLogOut: () => void;
}

/** Deeper data than this shows as raw JSON. */
const MAX_DEPTH = 4;

function DataView({ data, depth = 0 }: { data: unknown; depth?: number }) {
  const model = describe(data);
  switch (model.kind) {
    case "empty":
      return <p className="account__muted">Nothing here.</p>;
    case "text":
      return <pre className="account__pre">{model.text}</pre>;
    case "list":
      return (
        <ul className="account__list">
          {model.items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
          {model.more > 0 && <li className="account__muted">{model.more} more</li>}
        </ul>
      );
    case "table":
      return (
        <div className="account__table">
          {model.extra.length > 0 && <FieldList fields={model.extra} />}
          <ul className="account__rows">
            {model.rows.map((cells, i) => {
              const title = cells.find((c) => c.role === "title");
              const amount = cells.find((c) => c.role === "amount");
              const rest = cells.filter((c) => c.role === "date" || c.role === "extra").filter((c) => c.value);
              return (
                <li key={i} className="account__row">
                  <div className="account__row-main">
                    <span className="account__row-title">{title?.value || "Untitled"}</span>
                    {amount?.value && <span className="account__row-amount">{amount.value}</span>}
                  </div>
                  {rest.length > 0 && (
                    <div className="account__row-sub">
                      {rest.map((c, j) => (
                        <span key={j}>{c.role === "date" ? c.value : `${c.label}: ${c.value}`}</span>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {model.more > 0 && <p className="account__muted">{model.more} more</p>}
        </div>
      );
    case "fields":
      return (
        <div className="account__fields">
          {model.fields.length > 0 && <FieldList fields={model.fields} />}
          {model.nested.map((n) => (
            <details key={n.key} className="account__nested">
              <summary className="account__summary account__summary--small">{n.label}</summary>
              <div className="account__body">
                {depth + 1 >= MAX_DEPTH ? (
                  <pre className="account__pre">{safeJson(n.data)}</pre>
                ) : (
                  <DataView data={n.data} depth={depth + 1} />
                )}
              </div>
            </details>
          ))}
        </div>
      );
  }
}

function FieldList({ fields }: { fields: { key: string; label: string; value: string }[] }) {
  return (
    <dl className="account__dl">
      {fields.map((f) => (
        <div key={f.key} className="account__dl-row">
          <dt>{f.label}</dt>
          <dd>{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function safeJson(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2) ?? "";
  } catch {
    return "This data could not be shown.";
  }
}

function ToolItem({ item }: { item: ToolSnapshot }) {
  return (
    <details className="account__tool">
      <summary className="account__summary account__summary--small">
        <span className="account__summary-title">{toLabel(item.tool)}</span>
        {!item.ok && <span className="account__muted">Could not load</span>}
      </summary>
      <div className="account__body">
        {item.ok ? <DataView data={item.data} /> : <p className="account__muted">{item.error || "Bilt did not answer."}</p>}
      </div>
    </details>
  );
}

function CopyButton({ text }: { text: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const copy = async () => {
    try {
      if (!navigator.clipboard) throw new Error("No clipboard");
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
  };
  return (
    <>
      <Button variant="secondary" className="account__pill" onClick={copy}>
        Copy
      </Button>
      <span className="account__muted" role="status">
        {state === "copied" ? "Copied." : state === "failed" ? "Could not copy. Select the text and copy it." : ""}
      </span>
    </>
  );
}

export function AccountScreen({ view, context, onRefresh, refreshing, refreshError, onBack, onLogOut }: AccountScreenProps) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const contextJson = context ? safeJson(context) : "";

  return (
    <div className="account">
      <button type="button" className="account__back" aria-label="Back" onClick={onBack}>
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      <header className="account__header">
        <h1 className="account__title">Your Bilt account</h1>
        {(view.name || view.email) && <p className="account__name">{view.name || view.email}</p>}
        <div className="account__meta">
          <span className="account__muted">{syncedLabel(view.synced_at, now)}</span>
          {view.simulated && (
            <Badge tone="info" title="Demo data. Not a real Bilt member.">
              Simulated data
            </Badge>
          )}
        </div>
        <div className="account__actions">
          <Button variant="secondary" className="account__pill" onClick={onRefresh} disabled={refreshing}>
            {refreshing ? "Refreshing" : "Refresh"}
          </Button>
          <Button variant="ghost" className="account__pill" onClick={onLogOut}>
            Log out
          </Button>
        </div>
        {refreshError && (
          <p className="account__error" role="alert">
            {refreshError}
          </p>
        )}
      </header>

      <div className="account__sections">
        {view.sections.map((s) => (
          <details key={s.id} className="account__section">
            <summary className="account__summary">
              <span className="account__summary-title">{s.title}</span>
              <span className="account__count">{s.items.length}</span>
            </summary>
            <div className="account__body">
              {s.items.length === 0 ? (
                <p className="account__muted">Nothing here.</p>
              ) : (
                s.items.map((item) => <ToolItem key={item.tool} item={item} />)
              )}
            </div>
          </details>
        ))}

        <details className="account__section">
          <summary className="account__summary">
            <span className="account__summary-title">Data for an agent</span>
          </summary>
          <div className="account__body">
            <p className="account__muted">An AI agent can read this summary of your account.</p>
            {context ? (
              <>
                <div className="account__copy">
                  <CopyButton text={contextJson} />
                </div>
                <pre className="account__pre">{contextJson}</pre>
              </>
            ) : (
              <p className="account__muted">Not loaded yet.</p>
            )}
          </div>
        </details>
      </div>
    </div>
  );
}
