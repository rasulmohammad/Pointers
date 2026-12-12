import { useId, useMemo, useState } from "react";
import type { OfferRule, ResultRow } from "../../lib/contract";
import { Card } from "../ui/components";
import { formatUsd } from "../ui/format";
import { GROUP_LABEL, offerText } from "./labels";

export interface ResultsScreenProps {
  rows: ResultRow[];
  rules: OfferRule[];
}

const ALL = "all";

function dayLabel(day: string): string {
  // Noon avoids a time zone shift to the day before.
  return new Date(`${day}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

export function ResultsScreen({ rows, rules }: ResultsScreenProps) {
  const [ruleId, setRuleId] = useState(ALL);
  const [day, setDay] = useState(ALL);
  const ruleSelect = useId();
  const daySelect = useId();

  const ruleName = (id: string) => {
    const r = rules.find((x) => x.id === id);
    return r ? `${offerText(r.offer_type, r.offer_value)} · ${GROUP_LABEL[r.target_group]}` : id;
  };
  const days = useMemo(() => [...new Set(rows.map((r) => r.day))].sort().reverse(), [rows]);
  const ruleIds = useMemo(() => [...new Set(rows.map((r) => r.rule_id))], [rows]);

  const shown = rows.filter((r) => (ruleId === ALL || r.rule_id === ruleId) && (day === ALL || r.day === day));
  const total = shown.reduce(
    (t, r) => ({
      sent: t.sent + r.sent,
      redeemed: t.redeemed + r.redeemed,
      spend: t.spend + r.spend_cents,
      cost: t.cost + r.cost_cents,
    }),
    { sent: 0, redeemed: 0, spend: 0, cost: 0 },
  );
  const rate = total.sent > 0 ? Math.round((total.redeemed / total.sent) * 100) : 0;

  return (
    <div className="m-screen">
      <div className="m-filters">
        <div className="m-field">
          <label htmlFor={ruleSelect}>Offer</label>
          <select id={ruleSelect} value={ruleId} onChange={(e) => setRuleId(e.target.value)}>
            <option value={ALL}>All offers</option>
            {ruleIds.map((id) => (
              <option key={id} value={id}>
                {ruleName(id)}
              </option>
            ))}
          </select>
        </div>
        <div className="m-field">
          <label htmlFor={daySelect}>Day</label>
          <select id={daySelect} value={day} onChange={(e) => setDay(e.target.value)}>
            <option value={ALL}>All days</option>
            {days.map((d) => (
              <option key={d} value={d}>
                {dayLabel(d)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <dl className="m-stats" aria-live="polite">
        <Card className="m-stat">
          <dt>Offers sent</dt>
          <dd>{total.sent}</dd>
        </Card>
        <Card className="m-stat">
          <dt>Redeemed</dt>
          <dd>
            {total.redeemed} <span className="m-stat__sub">{rate}%</span>
          </dd>
        </Card>
        <Card className="m-stat">
          <dt>Estimated spend</dt>
          <dd className="m-numbers__value">{formatUsd(total.spend)}</dd>
        </Card>
        <Card className="m-stat">
          <dt>Your cost</dt>
          <dd>{formatUsd(total.cost)}</dd>
        </Card>
      </dl>

      <Card as="section" className="m-panel">
        <h2 className="m-h2">By day</h2>
        {shown.length === 0 ? (
          <p className="m-muted">No offers went out for this filter yet.</p>
        ) : (
          <div className="m-table-wrap">
            <table className="m-table">
              <thead>
                <tr>
                  <th scope="col">Day</th>
                  <th scope="col">Offer</th>
                  <th scope="col" className="m-num">Sent</th>
                  <th scope="col" className="m-num">Redeemed</th>
                  <th scope="col" className="m-num">Spend</th>
                  <th scope="col" className="m-num">Cost</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={`${r.rule_id}-${r.day}`}>
                    <td>{dayLabel(r.day)}</td>
                    <td>{ruleName(r.rule_id)}</td>
                    <td className="m-num">{r.sent}</td>
                    <td className="m-num">{r.redeemed}</td>
                    <td className="m-num">{formatUsd(r.spend_cents)}</td>
                    <td className="m-num">{formatUsd(r.cost_cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
