// Live tab: sales right now, the stock room and the agent's alerts.
// All numbers are simulated. Groups, tickets and totals only: never a member.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { OfferRule, RulesRequest } from "../../lib/contract";
import { Badge, Button, Card, EstimatedBadge } from "../ui/components";
import { formatUsd } from "../ui/format";
import { runAgent, type AgentAlert } from "./agent";
import { aiAgentStatus, askAgent } from "./agent-client";
import { agentRecording } from "./agent-recording";
import { situationFor } from "./agent-situation";
import { AutopilotPanel, type AgentMode } from "./AutopilotPanel";
import {
  boostRule,
  hourContext,
  limitsForTraffic,
  playRange,
  runAutopilot,
  type AiMove,
  type AutopilotLimits,
} from "./autopilot";
import { clockLabel, GROUP_LABEL, offerText } from "./labels";
import { fakeInventory, makeTicket, ticketsBefore, todayVisits, type Ticket } from "./live-data";
import type { HourTraffic } from "./traffic";

export interface LiveScreenProps {
  merchantId: string;
  traffic: HourTraffic[];
  rules: OfferRule[];
  /** Saves the agent's rule as it is. Resolves when saved, rejects with a message. */
  onApprove: (alert: AgentAlert) => Promise<void>;
  /** Opens the rule form with the agent's rule, so the merchant can change it first. */
  onEdit: (alert: AgentAlert) => void;
  onPause: (ruleIds: string[]) => void;
  /** True right after sign-in: open with the agent's first check. */
  startChecking?: boolean;
  merchantName?: string;
  /** The boost the autopilot runs now, as a rule for the Today list. Null when none runs. */
  onAutopilotRule?: (rule: RulesRequest | null) => void;
  /** "Play the afternoon" started (true) or ended (false). The console sends its text blast only during Play. */
  onPlayingChange?: (playing: boolean) => void;
}

/** While the autopilot is on, it starts these boosts itself, so the manual ideas for them are hidden. */
const AUTOPILOT_KINDS = new Set(["move_stock", "boost_points"]);
/** Shortest time each hour stays on screen during Play. A live AI answer can make it longer. */
const PLAY_STEP_MS = 2400;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Moves = Record<number, AiMove | undefined>;
const NO_MOVES: Moves = {};

/** The current hour in New York, kept inside opening hours so the demo has data. */
function nyHourNow(open: number, close: number, slowStart: number): number {
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" }).format(new Date()));
  // Closed now: start at 3pm, a slow hour, so the demo opens with the agent at work.
  return h > open && h < close ? h : slowStart;
}

const hourLabel = (h: number) => clockLabel(`${String(h).padStart(2, "0")}:00`);
const minuteLabel = (m: number) =>
  clockLabel(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);

const TONE_BADGE = { action: "info", warning: "warning", info: "neutral" } as const;
const TONE_LABEL = { action: "Agent idea", warning: "Heads up", info: "Note" } as const;

export function LiveScreen({ merchantId, traffic, rules, onApprove, onEdit, onPause, startChecking = false, merchantName = "Your restaurant", onAutopilotRule, onPlayingChange }: LiveScreenProps) {
  const open = Math.min(...traffic.map((t) => t.hour));
  const close = Math.max(...traffic.map((t) => t.hour)) + 1;
  const fitted = useMemo(() => limitsForTraffic(traffic), [traffic]);
  const [now, setNow] = useState(() => nyHourNow(open, close, Math.max(open + 1, fitted.open)));
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<{ id: string; text: string } | null>(null);
  const [extra, setExtra] = useState<Ticket[]>([]);
  const [thinking, setThinking] = useState(startChecking);
  const [autopilot, setAutopilot] = useState(true);
  const [limits, setLimits] = useState<AutopilotLimits>(fitted);
  const [undoHour, setUndoHour] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const { from: playFrom, to: playTo } = playRange(traffic, limits);
  // The AI agent. "ai": Gemini decides each hour (live, or the recording), and the rules check it.
  const [decider, setDecider] = useState<"ai" | "rules">("ai");
  const [server, setServer] = useState<{ ai: boolean; model: string } | null | undefined>(undefined);
  const [liveMoves, setLiveMoves] = useState<Moves>({});
  const [asking, setAsking] = useState<number | null>(null);
  // Google refused the key: the live agent cannot work today, so use the recording (or the rules).
  const [keyRefused, setKeyRefused] = useState(false);
  const playToken = useRef(0);

  useEffect(() => {
    let alive = true;
    void aiAgentStatus().then((s) => alive && setServer(s));
    return () => {
      alive = false;
    };
  }, []);

  const recording = agentRecording && agentRecording.restaurant === merchantName ? agentRecording : null;
  const mode: AgentMode =
    decider === "rules" ? "rules" : server === undefined ? "checking" : server?.ai && !keyRefused ? "live" : recording ? "recorded" : "off";
  const recordedMoves = useMemo<Moves>(() => {
    const out: Moves = {};
    for (const [h, m] of Object.entries(recording?.moves ?? {})) out[Number(h)] = { ...m, by: "recorded-ai" };
    return out;
  }, [recording]);
  const aiMoves: Moves = mode === "live" ? liveMoves : mode === "recorded" ? recordedMoves : NO_MOVES;

  // New limits or a new decider: earlier live answers no longer fit.
  useEffect(() => setLiveMoves({}), [limits, decider]);

  // Moving the clock back to before UNDO starts the day over.
  useEffect(() => {
    if (undoHour !== null && now < undoHour) setUndoHour(null);
  }, [now, undoHour]);

  const day = useMemo(
    () => (autopilot ? runAutopilot({ merchantName, traffic, inventory: fakeInventory, limits, now, undoHour, aiMoves }) : null),
    [autopilot, merchantName, traffic, limits, now, undoHour, aiMoves],
  );
  const boosts = day?.boosts ?? {};

  // Tell the console which boost runs now, so the Today tab lists it with the other offers.
  const activeKey = day?.active ? `${day.active.offer.offer_value}-${day.active.startedHour}-${limits.close}` : "";
  useEffect(() => {
    onAutopilotRule?.(day?.active ? boostRule(merchantId, day.active, limits) : null);
    // activeKey covers the boost and its hours, so the rule is sent only when it changes.
  }, [activeKey, merchantId, onAutopilotRule]);

  // Tell the console when Play starts and ends. Leaving the screen ends Play.
  useEffect(() => {
    onPlayingChange?.(playing);
  }, [playing, onPlayingChange]);
  useEffect(() => () => onPlayingChange?.(false), [onPlayingChange]);

  // Play the afternoon: one hour at a time. With the live AI agent, each hour waits for Gemini's move.
  const stopPlay = useCallback(() => {
    playToken.current++;
    setPlaying(false);
    setAsking(null);
  }, []);
  useEffect(() => stopPlay, [stopPlay]);

  const play = async () => {
    const token = ++playToken.current;
    setUndoHour(null);
    setPlaying(true);
    const moves: Moves = {};
    setLiveMoves(moves);
    let live = mode === "live";
    for (let h = playFrom; h <= playTo; h++) {
      const started = Date.now();
      if (live) {
        const ctx = hourContext({ merchantName, traffic, inventory: fakeInventory, limits, now: h, aiMoves: moves });
        // After a budget stop no reward can start, so there is nothing to ask.
        if (ctx && !ctx.budgetDone) {
          setAsking(h);
          const answer = await askAgent(situationFor(ctx));
          if (token !== playToken.current) return;
          if ("error" in answer && answer.error === "Gemini key was refused") {
            // No point asking again. The screen switches to the recording, or the rules.
            live = false;
            setKeyRefused(true);
          }
          moves[h] = "move" in answer ? { ...answer.move, by: "ai" } : { action: "wait", by: "ai", error: answer.error.slice(0, 80) };
          setLiveMoves({ ...moves });
          setAsking(null);
        }
      }
      setNow(h);
      await sleep(Math.max(0, PLAY_STEP_MS - (Date.now() - started)));
      if (token !== playToken.current) return;
    }
    setPlaying(false);
  };

  // The first check after sign-in.
  useEffect(() => {
    if (!startChecking) return;
    const t = setTimeout(() => setThinking(false), 1400);
    return () => clearTimeout(t);
  }, [startChecking]);

  const report = useMemo(
    () => runAgent({ merchantId, traffic, now, inventory: fakeInventory, rules, boosts }),
    [merchantId, traffic, now, rules, boosts],
  );
  const alerts = report.alerts.filter((a) => !dismissed.has(a.id) && !(autopilot && AUTOPILOT_KINDS.has(a.kind)));
  const boosting = Boolean(day?.active) || rules.some((r) => r.status === "active" && r.hours.open <= `${String(now).padStart(2, "0")}:00` && `${String(now).padStart(2, "0")}:00` < r.hours.close);

  // A short "checking" state each time the clock moves, so the agent's work is visible.
  const shownHour = useRef(now);
  useEffect(() => {
    if (shownHour.current === now) return;
    shownHour.current = now;
    setThinking(true);
    setExtra([]);
    const t = setTimeout(() => setThinking(false), 700);
    return () => clearTimeout(t);
  }, [now]);

  // New checks arrive while the screen is open. More of them use an offer while a boost runs.
  useEffect(() => {
    const rand = Math.random;
    const id = setInterval(() => {
      setExtra((list) => {
        const last = list[0]?.minute ?? now * 60;
        const minute = Math.min(now * 60 + 59, last + 2 + Math.floor(rand() * 6));
        return [makeTicket(rand, minute, `live-${Date.now()}`, boosting ? 0.5 : 0), ...list].slice(0, 6);
      });
    }, 6000);
    return () => clearInterval(id);
  }, [now, boosting]);

  const feed = [...extra, ...ticketsBefore(traffic, now, 8, boosts)].slice(0, 8);
  const liveSales = extra.reduce((a, t) => a + t.total_cents, 0);
  const p = report.pace;
  const salesGap = p.usualSalesCents > 0 ? (p.salesCents + liveSales - p.usualSalesCents) / p.usualSalesCents : 0;
  const today = todayVisits(traffic, now, boosts);
  const peak = Math.max(1, ...traffic.map((t) => t.expected_visits));

  const approve = async (a: AgentAlert) => {
    setBusyId(a.id);
    setError(null);
    try {
      await onApprove(a);
      setDismissed((d) => new Set(d).add(a.id));
    } catch (err) {
      setError({ id: a.id, text: err instanceof Error ? err.message : "Not saved. Try again." });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="m-screen">
      <Card as="section" className="m-panel m-clock">
        <div className="m-clock__row">
          <label className="m-clock__label" htmlFor="m-clock">
            Simulate time
          </label>
          <input
            id="m-clock"
            type="range"
            min={open}
            max={close - 1}
            step={1}
            value={now}
            onChange={(e) => {
              // A manual move takes the clock back from Play.
              stopPlay();
              setNow(Number(e.target.value));
            }}
          />
          <strong className="m-clock__now">{hourLabel(now)}</strong>
        </div>
        <p className="m-clock__summary" role="status">
          {thinking ? "Agent is checking sales, tables and stock…" : report.summary}
        </p>
      </Card>

      <div className="m-kpis">
        <Card className="m-kpi">
          <span className="m-kpi__label">Sales so far</span>
          <strong className="m-kpi__value">{formatUsd(p.salesCents + liveSales)}</strong>
          <span className={salesGap < 0 ? "m-kpi__down" : "m-kpi__up"}>
            {salesGap < 0 ? "▼" : "▲"} {Math.round(Math.abs(salesGap) * 100)}% vs a usual {hourLabel(now)}
          </span>
        </Card>
        <Card className="m-kpi">
          <span className="m-kpi__label">Visits so far</span>
          <strong className="m-kpi__value">{p.visitsSoFar + extra.length}</strong>
          <span className="m-muted">usually {p.usualVisitsSoFar}</span>
        </Card>
        <Card className="m-kpi">
          <span className="m-kpi__label">Tables in use</span>
          <strong className="m-kpi__value">{Math.round(p.tablesInUse * 100)}%</strong>
          <span className="m-muted">in the last hour</span>
        </Card>
        <Card className="m-kpi">
          <span className="m-kpi__label">Waste risk tonight</span>
          <strong className="m-kpi__value">{formatUsd(report.stock.reduce((a, s) => a + s.wasteRiskCents, 0))}</strong>
          <span className="m-muted">stock that spoils at close</span>
        </Card>
      </div>

      <AutopilotPanel
        on={autopilot}
        onToggle={setAutopilot}
        limits={limits}
        onLimits={(l: AutopilotLimits) => {
          // New limits make earlier AI answers stale, so a running Play stops.
          stopPlay();
          setLimits(l);
        }}
        day={day}
        undone={undoHour !== null}
        onUndo={() => {
          // The owner said stop: Play ends too, so Gemini is not asked again today.
          stopPlay();
          setUndoHour(now);
        }}
        playing={playing}
        onPlay={() => void play()}
        mode={mode}
        decider={decider}
        onDecider={(d: "ai" | "rules") => {
          stopPlay();
          setDecider(d);
        }}
        model={server?.model ?? ""}
        recordedAt={recording?.recorded_at ?? null}
        keyRefused={keyRefused}
        asking={asking}
        hours={traffic.map((t) => t.hour)}
      />

      <section className="m-agent" aria-labelledby="m-agent-title">
        <div className="m-panel__head">
          <h2 className="m-h2" id="m-agent-title">
            Agent
          </h2>
          <span className="m-muted">
            Checked {report.stock.length} items and {traffic.length} hours · {alerts.length}{" "}
            {alerts.length === 1 ? "idea" : "ideas"}
          </span>
        </div>
        {!thinking && alerts.length === 0 && (
          <Card className="m-alert">
            <p className="m-alert__title">All good. The agent will tell you when an hour turns slow or stock piles up.</p>
          </Card>
        )}
        {!thinking &&
          alerts.map((a) => (
            <Card as="article" key={a.id} className={`m-alert m-alert--${a.tone}`}>
              <div className="m-alert__head">
                <Badge tone={TONE_BADGE[a.tone]}>{TONE_LABEL[a.tone]}</Badge>
                {a.proposal && <EstimatedBadge />}
              </div>
              <h3 className="m-alert__title">{a.title}</h3>
              <ul className="m-alert__facts">
                {a.facts.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              {a.proposal && (
                <>
                  <p className="m-alert__offer">
                    <strong>{offerText(a.proposal.rule.offer_type, a.proposal.rule.offer_value)}</strong>
                    <span className="m-muted">
                      {` for ${GROUP_LABEL[a.proposal.rule.target_group].toLowerCase()}, ${clockLabel(a.proposal.rule.hours.open)} to ${clockLabel(a.proposal.rule.hours.close)}, up to ${a.proposal.rule.daily_limit} today`}
                    </span>
                  </p>
                  <dl className="m-numbers">
                    <div>
                      <dt>Expected visits</dt>
                      <dd>+{a.proposal.expected_visits}</dd>
                    </div>
                    <div>
                      <dt>Expected cost</dt>
                      <dd>{formatUsd(a.proposal.expected_cost_cents)}</dd>
                    </div>
                    <div>
                      <dt>Expected return</dt>
                      <dd className="m-numbers__value">{formatUsd(a.proposal.expected_return_cents)}</dd>
                    </div>
                  </dl>
                </>
              )}
              {error?.id === a.id && (
                <p className="m-alert__error" role="alert">
                  {error.text}
                </p>
              )}
              <div className="m-actions">
                {a.proposal && (
                  <>
                    <Button onClick={() => void approve(a)} disabled={busyId !== null}>
                      {busyId === a.id ? "Starting…" : "Yes, start it"}
                    </Button>
                    <Button variant="secondary" onClick={() => onEdit(a)} disabled={busyId !== null}>
                      Change first
                    </Button>
                  </>
                )}
                {a.pause_rule_ids && (
                  <Button
                    onClick={() => {
                      onPause(a.pause_rule_ids ?? []);
                      setDismissed((d) => new Set(d).add(a.id));
                    }}
                  >
                    Pause for now
                  </Button>
                )}
                <Button variant="ghost" onClick={() => setDismissed((d) => new Set(d).add(a.id))}>
                  {a.tone === "info" ? "Got it" : "Not now"}
                </Button>
              </div>
            </Card>
          ))}
      </section>

      <div className="m-split">
        <Card as="section" className="m-panel">
          <div className="m-panel__head">
            <h2 className="m-h2">Today vs usual</h2>
          </div>
          <ol className="m-chart m-chart--pair" aria-label="Visits today and usual, by hour">
            {traffic.map((t, i) => {
              const done = t.hour < now;
              return (
                <li key={t.hour} className={`m-chart__col${t.hour === now ? " m-chart__col--now" : ""}`}>
                  <span className="m-chart__track" aria-hidden="true">
                    <span className="m-chart__bar m-chart__bar--usual" style={{ height: `${(t.expected_visits / peak) * 100}%` }} />
                    {done && (
                      <span className="m-chart__bar m-chart__bar--today" style={{ height: `${(today[i].expected_visits / peak) * 100}%` }} />
                    )}
                  </span>
                  <span className="m-chart__hour">{hourLabel(t.hour)}</span>
                  <span className="m-sr">
                    {`${hourLabel(t.hour)}: usually ${t.expected_visits} visits${done ? `, today ${today[i].expected_visits}` : ""}`}
                  </span>
                </li>
              );
            })}
          </ol>
          <p className="m-legend">
            <span className="m-legend__swatch m-legend__swatch--today" aria-hidden="true" /> Today{" "}
            <span className="m-legend__swatch m-legend__swatch--usual" aria-hidden="true" /> Usual for this day
          </p>
        </Card>

        <Card as="section" className="m-panel">
          <div className="m-panel__head">
            <h2 className="m-h2">Latest checks</h2>
            <span className="m-live" aria-hidden="true">
              Live
            </span>
          </div>
          <ul className="m-feed" aria-live="polite">
            {feed.map((t) => (
              <li key={t.id} className="m-feed__row">
                <span className="m-muted m-feed__time">{minuteLabel(t.minute)}</span>
                <span>
                  {t.covers} {t.covers === 1 ? "guest" : "guests"}
                </span>
                <span className="m-feed__tags">
                  {t.offer && <Badge tone="success">Pointers offer</Badge>}
                  {t.bilt && !t.offer && <Badge>Bilt card</Badge>}
                </span>
                <strong className="m-feed__amount">{formatUsd(t.total_cents)}</strong>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card as="section" className="m-panel">
        <div className="m-panel__head">
          <h2 className="m-h2">Stock</h2>
          <span className="m-muted">At the usual pace until close</span>
        </div>
        <table className="m-table">
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col">On hand</th>
              <th scope="col">Need until close</th>
              <th scope="col">Spoils in</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {report.stock.map((s) => (
              <tr key={s.item.id}>
                <th scope="row">{s.item.name}</th>
                <td>
                  {s.onHand} {s.item.unit}
                  <span className="m-stockbar" aria-hidden="true">
                    <span
                      className={`m-stockbar__fill m-stockbar__fill--${s.status}`}
                      style={{ width: `${Math.min(100, (s.onHand / Math.max(1, s.item.start_on_hand)) * 100)}%` }}
                    />
                  </span>
                </td>
                <td>{s.needRestOfDay}</td>
                <td>{s.item.use_by_days <= 1 ? "Tonight" : `${s.item.use_by_days} days`}</td>
                <td>
                  {s.status === "high" && <Badge tone="warning">Too much</Badge>}
                  {s.status === "ok" && <Badge tone="success">On track</Badge>}
                  {s.status === "low" && <Badge tone="error">Runs out</Badge>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
