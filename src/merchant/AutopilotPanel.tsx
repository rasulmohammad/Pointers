// Autopilot panel: limits, what the agent is doing now, its activity log and the texts it sent.
// Presentational. Texts are simulated: nothing goes to a real phone.

import type { ReactNode } from "react";
import { Badge, Button, Card, SimulatedBadge, Toggle } from "../ui/components";
import { formatUsd } from "../ui/format";
import type { AutopilotDay, AutopilotLimits, LogKind } from "./autopilot";
import { clockLabel } from "./labels";

export interface AutopilotPanelProps {
  on: boolean;
  onToggle: (on: boolean) => void;
  limits: AutopilotLimits;
  onLimits: (limits: AutopilotLimits) => void;
  /** Null while off. */
  day: AutopilotDay | null;
  /** The hour the owner replied UNDO, or null. */
  undone: boolean;
  onUndo: () => void;
  playing: boolean;
  onPlay: () => void;
  /** Hours the restaurant is open, for the hour pickers. */
  hours: number[];
}

const hourLabel = (h: number) => clockLabel(`${String(Math.min(23, h)).padStart(2, "0")}:00`);

const KIND: Record<LogKind, { label: string; tone: "info" | "success" | "warning" | "neutral" }> = {
  start: { label: "Started", tone: "info" },
  raise: { label: "Raised", tone: "warning" },
  hold: { label: "Kept", tone: "neutral" },
  stop: { label: "Stopped", tone: "success" },
  lesson: { label: "Learned", tone: "neutral" },
};

const BUDGETS = [2000, 4000, 6000, 10000];
const POINTS = [200, 400, 600];

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="m-limit">
      <span className="m-limit__label">{label}</span>
      {children}
    </label>
  );
}

export function AutopilotPanel({ on, onToggle, limits, onLimits, day, undone, onUndo, playing, onPlay, hours }: AutopilotPanelProps) {
  const set = <K extends keyof AutopilotLimits>(k: K, v: AutopilotLimits[K]) => onLimits({ ...limits, [k]: v });
  const memberTexts = day?.messages.filter((m) => m.audience === "members") ?? [];
  const ownerTexts = day?.messages.filter((m) => m.audience === "owner") ?? [];

  return (
    <Card as="section" className="m-panel m-autopilot" aria-labelledby="m-autopilot-title">
      <div className="m-autopilot__head">
        <h2 className="m-h2" id="m-autopilot-title">
          Autopilot
        </h2>
        <Toggle
          label={on ? "On" : "Off"}
          description="The agent starts, raises and stops reward boosts by itself, inside your limits."
          checked={on}
          onChange={onToggle}
        />
      </div>

      <div className="m-limits" aria-label="Autopilot limits">
        <Field label="Daily budget">
          <select value={limits.budgetCents} onChange={(e) => set("budgetCents", Number(e.target.value))}>
            {BUDGETS.map((b) => (
              <option key={b} value={b}>
                {formatUsd(b)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Most points">
          <select value={limits.maxPoints} onChange={(e) => set("maxPoints", Number(e.target.value))}>
            {POINTS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </Field>
        <Field label="From">
          <select value={limits.open} onChange={(e) => set("open", Number(e.target.value))}>
            {hours.filter((h) => h < limits.close).map((h) => (
              <option key={h} value={h}>
                {hourLabel(h)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Until">
          <select value={limits.close} onChange={(e) => set("close", Number(e.target.value))}>
            {[...hours, Math.max(...hours) + 1].filter((h) => h > limits.open).map((h) => (
              <option key={h} value={h}>
                {hourLabel(h)}
              </option>
            ))}
          </select>
        </Field>
        <label className="m-limit m-limit--check">
          <input type="checkbox" checked={limits.allowFreeItems} onChange={(e) => set("allowFreeItems", e.target.checked)} />
          <span>Give away stock that spoils tonight</span>
        </label>
      </div>

      {on && day && (
        <>
          <div className="m-autopilot__status" role="status">
            <div>
              {undone ? (
                <strong>Stopped for today. You replied UNDO.</strong>
              ) : day.active ? (
                <strong>
                  Running now: {day.active.offer.label} until {hourLabel(limits.close)}
                </strong>
              ) : (
                <strong>Watching. No boost running.</strong>
              )}
              <div className="m-muted">
                Spent {formatUsd(day.spentCents)} of {formatUsd(limits.budgetCents)} today · about {day.extraVisits} extra
                visits
              </div>
            </div>
            <div className="m-actions">
              <Button onClick={onPlay} disabled={playing}>
                {playing ? "Playing…" : "Play the afternoon"}
              </Button>
              {day.active && !undone && (
                <Button variant="ghost" onClick={onUndo}>
                  Undo for today
                </Button>
              )}
            </div>
          </div>

          <div className="m-split">
            <div>
              <h3 className="m-h3 m-autopilot__sub">Activity</h3>
              {day.log.length === 0 ? (
                <p className="m-muted">Nothing yet. The agent acts when an hour in your limits turns slow.</p>
              ) : (
                <ol className="m-log">
                  {day.log
                    .map((l, i) => ({ ...l, key: `${l.hour}-${l.kind}-${i}` }))
                    .reverse()
                    .map((l) => (
                    <li key={l.key} className="m-log__row">
                      <span className="m-log__time m-muted">{hourLabel(l.hour)}</span>
                      <Badge tone={KIND[l.kind].tone}>{KIND[l.kind].label}</Badge>
                      <span>{l.text}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <div>
              <h3 className="m-h3 m-autopilot__sub">
                Texts sent <SimulatedBadge />
              </h3>
              {day.messages.length === 0 ? (
                <p className="m-muted">No texts yet.</p>
              ) : (
                <div className="m-texts">
                  <div>
                    <p className="m-texts__to">To members nearby · {memberTexts[0]?.recipients ?? 0} people, no names</p>
                    {[...memberTexts].reverse().map((m) => (
                      <p key={m.id} className="m-bubble">
                        <span className="m-bubble__time">{hourLabel(m.hour)}</span>
                        {m.text}
                      </p>
                    ))}
                  </div>
                  <div>
                    <p className="m-texts__to">To you, the owner</p>
                    {[...ownerTexts].reverse().map((m) => (
                      <p key={m.id} className="m-bubble m-bubble--owner">
                        <span className="m-bubble__time">{hourLabel(m.hour)}</span>
                        {m.text}
                      </p>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </Card>
  );
}
