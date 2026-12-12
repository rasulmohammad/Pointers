import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { OfferType, RulesRequest, TargetGroup } from "../../lib/contract";
import { Button, Card } from "../ui/components";
import { GROUP_LABEL, OFFER_TYPE_LABEL, OFFER_VALUE_LABEL } from "./labels";
import { draftToRequest, type RuleDraft } from "./rule-draft";

export interface RuleFormProps {
  merchantId: string;
  initial: RuleDraft;
  /** "approve": the merchant tapped Approve. "edit": the merchant wants to change the offer first. */
  mode: "approve" | "edit";
  saving: boolean;
  /** An error from the server, shown above the buttons. */
  serverError: string | null;
  onSave: (rule: RulesRequest) => void;
  onCancel: () => void;
}

export function RuleForm({ merchantId, initial, mode, saving, serverError, onSave, onCancel }: RuleFormProps) {
  const [draft, setDraft] = useState<RuleDraft>(initial);
  const [error, setError] = useState<{ field: keyof RuleDraft; text: string } | null>(null);
  const ids = { group: useId(), type: useId(), value: useId(), cost: useId(), open: useId(), close: useId(), limit: useId(), err: useId() };
  const firstField = useRef<HTMLInputElement>(null);
  const costField = useRef<HTMLInputElement>(null);

  // Approve: the offer is set, so the merchant only needs the cost. Edit: start at the offer.
  useEffect(() => {
    (mode === "approve" ? costField : firstField).current?.focus();
  }, [mode]);

  const set = <K extends keyof RuleDraft>(key: K, value: RuleDraft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const check = draftToRequest(merchantId, draft);
    if (!check.ok) {
      setError({ field: check.field, text: check.error });
      const fieldId: Partial<Record<keyof RuleDraft, string>> = {
        offer_value: ids.value,
        cost_usd: ids.cost,
        close: ids.close,
        daily_limit: ids.limit,
      };
      document.getElementById(fieldId[check.field] ?? ids.value)?.focus();
      return;
    }
    setError(null);
    onSave(check.rule);
  };

  const invalid = (field: keyof RuleDraft) =>
    error?.field === field ? { "aria-invalid": true as const, "aria-describedby": ids.err } : {};
  const valueLabel = OFFER_VALUE_LABEL[draft.offer_type];

  return (
    <Card as="section" className="m-panel m-form-panel">
      <h2 className="m-h2">{mode === "approve" ? "Approve this offer" : "Edit the offer"}</h2>
      <p className="m-muted">You approve once. Matching offers then go out on their own, within these limits.</p>
      <form className="m-form" onSubmit={submit} noValidate>
        <div className="m-field">
          <label htmlFor={ids.group}>Who</label>
          <select
            id={ids.group}
            value={draft.target_group}
            onChange={(e) => set("target_group", e.target.value as TargetGroup)}
          >
            {(Object.keys(GROUP_LABEL) as TargetGroup[]).map((g) => (
              <option key={g} value={g}>
                {GROUP_LABEL[g]}
              </option>
            ))}
          </select>
        </div>

        <div className="m-field-row">
          <div className="m-field">
            <label htmlFor={ids.type}>Offer type</label>
            <select
              id={ids.type}
              value={draft.offer_type}
              onChange={(e) => set("offer_type", e.target.value as OfferType)}
            >
              {(Object.keys(OFFER_TYPE_LABEL) as OfferType[]).map((t) => (
                <option key={t} value={t}>
                  {OFFER_TYPE_LABEL[t]}
                </option>
              ))}
            </select>
          </div>
          <div className="m-field">
            <label htmlFor={ids.value}>{valueLabel.label}</label>
            <input
              id={ids.value}
              ref={firstField}
              value={draft.offer_value}
              placeholder={valueLabel.placeholder}
              inputMode={draft.offer_type === "free_item" ? "text" : "numeric"}
              onChange={(e) => set("offer_value", e.target.value)}
              {...invalid("offer_value")}
            />
          </div>
        </div>

        <div className="m-field">
          <label htmlFor={ids.cost}>Your cost for each one redeemed</label>
          <span id={`${ids.cost}-hint`} className="m-hint">
            In dollars, for example 2.50 for a dessert that costs you $2.50 to make.
          </span>
          <div className="m-money">
            <span aria-hidden="true">$</span>
            <input
              id={ids.cost}
              ref={costField}
              value={draft.cost_usd}
              inputMode="decimal"
              aria-describedby={`${ids.cost}-hint`}
              onChange={(e) => set("cost_usd", e.target.value)}
              {...invalid("cost_usd")}
            />
          </div>
        </div>

        <div className="m-field-row">
          <div className="m-field">
            <label htmlFor={ids.open}>From</label>
            <input id={ids.open} type="time" step={900} value={draft.open} onChange={(e) => set("open", e.target.value)} />
          </div>
          <div className="m-field">
            <label htmlFor={ids.close}>Until</label>
            <input
              id={ids.close}
              type="time"
              step={900}
              value={draft.close}
              onChange={(e) => set("close", e.target.value)}
              {...invalid("close")}
            />
          </div>
          <div className="m-field">
            <label htmlFor={ids.limit}>Most per day</label>
            <input
              id={ids.limit}
              value={draft.daily_limit}
              inputMode="numeric"
              onChange={(e) => set("daily_limit", e.target.value)}
              {...invalid("daily_limit")}
            />
          </div>
        </div>

        {(error || serverError) && (
          <p id={ids.err} className="m-error" role="alert">
            {error?.text ?? serverError}
          </p>
        )}

        <div className="m-actions">
          <Button type="submit" disabled={saving}>
            {saving ? "Saving…" : "Save rule"}
          </Button>
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
        </div>
      </form>
    </Card>
  );
}
