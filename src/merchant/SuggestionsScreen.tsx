import type { Suggestion } from "../../lib/contract";
import { Button, Card, EstimatedBadge } from "../ui/components";
import { formatUsd } from "../ui/format";
import { GROUP_LABEL, offerText } from "./labels";

export interface SuggestionsScreenProps {
  suggestions: Suggestion[];
  onApprove: (s: Suggestion) => void;
  onEdit: (s: Suggestion) => void;
  onSkip: (s: Suggestion) => void;
}

export function SuggestionsScreen({ suggestions, onApprove, onEdit, onSkip }: SuggestionsScreenProps) {
  if (suggestions.length === 0) {
    return (
      <Card as="section" className="m-panel">
        <h2 className="m-h2">No suggestions right now</h2>
        <p className="m-muted">We check again as new visits come in. Your active offers keep running.</p>
      </Card>
    );
  }

  return (
    <div className="m-screen">
      <p className="m-intro">
        Each card is a group of members, never a single person. Approve once, and matching offers go out on their
        own, within your hours and daily limit.
      </p>
      <ul className="m-cards">
        {suggestions.map((s) => {
          const net = s.expected_return_cents - s.expected_cost_cents;
          return (
            <li key={`${s.target_group}-${s.offer_type}-${s.offer_value}`}>
              <Card as="article" className="m-suggestion">
                <div className="m-suggestion__head">
                  <h3 className="m-h3">{GROUP_LABEL[s.target_group]}</h3>
                  <span className="m-muted">{s.group_size} members</span>
                </div>
                <p className="m-suggestion__reason">{s.reason}</p>
                <p className="m-suggestion__offer">
                  <span className="m-muted">Offer</span> <strong>{offerText(s.offer_type, s.offer_value)}</strong>
                </p>
                <dl className="m-numbers">
                  <div>
                    <dt>Expected cost</dt>
                    <dd>{formatUsd(s.expected_cost_cents)}</dd>
                  </div>
                  <div>
                    <dt>Expected return</dt>
                    <dd className="m-numbers__value">{formatUsd(s.expected_return_cents)}</dd>
                  </div>
                  <div>
                    <dt>Net</dt>
                    <dd className={net >= 0 ? "m-numbers__value" : "m-numbers__loss"}>
                      {net >= 0 ? "+" : "-"}
                      {formatUsd(Math.abs(net))}
                    </dd>
                  </div>
                </dl>
                {s.is_estimate && (
                  <p className="m-suggestion__note">
                    <EstimatedBadge /> <span className="m-muted">Based on simple per-group assumptions.</span>
                  </p>
                )}
                <div className="m-actions">
                  <Button onClick={() => onApprove(s)}>Approve</Button>
                  <Button variant="secondary" onClick={() => onEdit(s)}>
                    Edit
                  </Button>
                  <Button variant="ghost" onClick={() => onSkip(s)}>
                    Skip
                  </Button>
                </div>
              </Card>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
