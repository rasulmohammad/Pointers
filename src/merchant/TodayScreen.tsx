import type { OfferRule } from "../../lib/contract";
import { Badge, Card } from "../ui/components";
import { clockLabel, GROUP_LABEL, offerText } from "./labels";
import { longestSlowWindow, slowHours, type HourTraffic } from "./traffic";

export interface TodayScreenProps {
  traffic: HourTraffic[];
  rules: OfferRule[];
  onSeeSuggestions: () => void;
}

const hourLabel = (h: number) => clockLabel(`${String(h).padStart(2, "0")}:00`);

export function TodayScreen({ traffic, rules, onSeeSuggestions }: TodayScreenProps) {
  const slow = slowHours(traffic);
  const slowWindow = longestSlowWindow(traffic);
  const peak = Math.max(1, ...traffic.map((t) => t.expected_visits));
  const active = rules.filter((r) => r.status === "active");

  return (
    <div className="m-screen">
      <Card as="section" className="m-panel">
        <div className="m-panel__head">
          <h2 className="m-h2">Today&apos;s forecast</h2>
          {slowWindow && (
            <p className="m-callout">
              Slowest stretch: <strong>{`${clockLabel(slowWindow.open)} to ${clockLabel(slowWindow.close)}`}</strong>.{" "}
              <button type="button" className="m-link" onClick={onSeeSuggestions}>
                See who to invite
              </button>
            </p>
          )}
        </div>
        <ol className="m-chart" aria-label="Expected visits by hour">
          {traffic.map((t) => {
            const isSlow = slow.has(t.hour);
            return (
              <li key={t.hour} className={`m-chart__col${isSlow ? " m-chart__col--slow" : ""}`}>
                <span className="m-chart__num">{t.expected_visits}</span>
                <span className="m-chart__track" aria-hidden="true">
                  <span className="m-chart__bar" style={{ height: `${(t.expected_visits / peak) * 100}%` }} />
                </span>
                <span className="m-chart__hour">{hourLabel(t.hour)}</span>
                <span className="m-sr">
                  {`${hourLabel(t.hour)}: ${t.expected_visits} expected visits${isSlow ? ", slow hour" : ""}`}
                </span>
              </li>
            );
          })}
        </ol>
        <p className="m-legend">
          <span className="m-legend__swatch m-legend__swatch--slow" aria-hidden="true" /> Slow hour: under half of
          your busiest hour
        </p>
      </Card>

      <Card as="section" className="m-panel">
        <h2 className="m-h2">Active offers</h2>
        {active.length === 0 ? (
          <p className="m-muted">No active offers. Approve a suggestion to start one.</p>
        ) : (
          <ul className="m-list">
            {active.map((r) => (
              <li key={r.id} className="m-list__row">
                <div>
                  <strong>{offerText(r.offer_type, r.offer_value)}</strong>
                  <span className="m-muted"> for {GROUP_LABEL[r.target_group].toLowerCase()}</span>
                </div>
                <div className="m-muted">
                  {`${clockLabel(r.hours.open)} to ${clockLabel(r.hours.close)} · up to ${r.daily_limit} a day`}
                </div>
                <Badge tone="success">Active</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
