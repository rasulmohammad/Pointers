// Merchant console: Live (sales, stock and the agent), Today, Suggestions (with the offer rule form) and Results.
// Merchant screens show groups and totals only. Never a member name, address, phone or location.

import { useCallback, useState } from "react";
import type { OfferRule, RulesRequest, Suggestion } from "../../lib/contract";
import { Badge, SimulatedBadge } from "../ui/components";
import type { AgentAlert } from "./agent";
import { makeBoostBlaster, postRule, type SaveRule } from "./api";
import { fakeMerchantData, type MerchantData } from "./data";
import { clockLabel, GROUP_LABEL, offerText } from "./labels";
import { LiveScreen } from "./LiveScreen";
import { ResultsScreen } from "./ResultsScreen";
import { draftFromSuggestion, isAlreadyActive, type RuleDraft } from "./rule-draft";
import { RuleForm } from "./RuleForm";
import { SuggestionsScreen } from "./SuggestionsScreen";
import { TodayScreen } from "./TodayScreen";
import { longestSlowWindow } from "./traffic";
import "../styles/tokens.css";
import "./merchant.css";

type Tab = "live" | "today" | "suggestions" | "results";
const TABS: { id: Tab; label: string }[] = [
  { id: "live", label: "Live" },
  { id: "today", label: "Today" },
  { id: "suggestions", label: "Suggestions" },
  { id: "results", label: "Results" },
];

export interface MerchantConsoleProps {
  data?: MerchantData;
  saveRule?: SaveRule;
  onSignOut?: () => void;
  /** True right after sign-in: greet the merchant and show the agent's first check. */
  welcome?: boolean;
}

// One text blast when a boost starts while Play runs. Never on page load or a tab change.
// A module value, so React strict mode and a new console after sign-in do not reset it.
const blastOnBoost = makeBoostBlaster();

const keyOf = (s: Suggestion) => `${s.target_group}-${s.offer_type}-${s.offer_value}`;

export function MerchantConsole({ data = fakeMerchantData, saveRule = postRule, onSignOut, welcome = false }: MerchantConsoleProps) {
  const [tab, setTab] = useState<Tab>("live");
  const [rules, setRules] = useState<OfferRule[]>(data.rules);
  const [handled, setHandled] = useState<Set<string>>(new Set());
  // The boost the autopilot runs now. It shows in Today with the merchant's own rules.
  const [autoRule, setAutoRule] = useState<OfferRule | null>(null);
  // The demo ID is a placeholder. The text blast reply gives the real one.
  const [merchantId, setMerchantId] = useState(data.merchant.id);
  const merchantName = data.merchant.name;
  const onAutopilotRule = useCallback(
    (r: RulesRequest | null) => {
      setAutoRule(r ? { ...r, id: "autopilot", status: "active", created_at: new Date().toISOString() } : null);
      // When a boost starts during Play: text the past customers from the last 7 days. Counts only.
      const sending = blastOnBoost(merchantName, r);
      if (!sending) return;
      setNotice("Texting past customers from the last 7 days.");
      void sending.then((out) => {
        setNotice(out.notice);
        if (out.merchantId) setMerchantId(out.merchantId);
      });
    },
    [merchantName],
  );
  const [form, setForm] = useState<{ suggestion: Suggestion; draft: RuleDraft; mode: "approve" | "edit" } | null>(null);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(() =>
    welcome ? `Welcome back, ${data.merchant.name}.` : null,
  );

  const open = (s: Suggestion, mode: "approve" | "edit") => {
    setForm({ suggestion: s, draft: draftFromSuggestion(s, longestSlowWindow(data.traffic)), mode });
    setServerError(null);
    setNotice(null);
  };

  const save = async (rule: RulesRequest) => {
    if (!form) return;
    setSaving(true);
    setServerError(null);
    try {
      const saved = await saveRule(rule);
      setRules((r) => [...r, saved]);
      setHandled((h) => new Set(h).add(keyOf(form.suggestion)));
      setNotice(`Rule saved: ${offerText(saved.offer_type, saved.offer_value)} for ${GROUP_LABEL[saved.target_group].toLowerCase()}.`);
      setForm(null);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Not saved. Try again.");
    } finally {
      setSaving(false);
    }
  };

  // The agent's rule, saved as it is. Throws so the Live screen can show the error on the card.
  const approveAlert = async (a: AgentAlert) => {
    if (!a.proposal) return;
    const saved = await saveRule(a.proposal.rule);
    setRules((r) => [...r, saved]);
    setNotice(
      `Started: ${offerText(saved.offer_type, saved.offer_value)} for ${GROUP_LABEL[saved.target_group].toLowerCase()}, ` +
        `${clockLabel(saved.hours.open)} to ${clockLabel(saved.hours.close)}. Members nearby see it now.`,
    );
  };

  const editAlert = (a: AgentAlert) => {
    if (!a.proposal) return;
    const r = a.proposal.rule;
    const suggestion: Suggestion = {
      target_group: r.target_group,
      group_size: 0,
      reason: a.title,
      offer_type: r.offer_type,
      offer_value: r.offer_value,
      expected_cost_cents: a.proposal.expected_cost_cents,
      expected_return_cents: a.proposal.expected_return_cents,
      is_estimate: true,
    };
    const draft = draftFromSuggestion(suggestion, r.hours);
    setForm({
      suggestion,
      draft: { ...draft, cost_usd: (r.offer_cost_cents / 100).toFixed(2), daily_limit: String(r.daily_limit) },
      mode: "edit",
    });
    setServerError(null);
    setNotice(null);
  };

  // Pause is kept in this browser only. There is no pause endpoint yet.
  const pause = (ids: string[]) => {
    setRules((list) => list.map((r) => (ids.includes(r.id) ? { ...r, status: "paused" } : r)));
    setNotice(`Paused ${ids.length === 1 ? "1 offer" : `${ids.length} offers`} while you are busy.`);
  };

  const skip = (s: Suggestion) => {
    setHandled((h) => new Set(h).add(keyOf(s)));
    setNotice(`Skipped: ${GROUP_LABEL[s.target_group].toLowerCase()}.`);
  };

  // Hide skipped and saved suggestions, and any that repeat an offer that is already active.
  const pending = data.suggestions.filter((s) => !handled.has(keyOf(s)) && !isAlreadyActive(s, rules));

  return (
    <div className="m-app">
      <div className="m-topbar">
        <div className="m-brand">
          <span className="m-brand__mark" aria-hidden="true" />
          <span className="m-brand__name">Pointers for Business</span>
        </div>
        {onSignOut && (
          <button type="button" className="m-pill" onClick={onSignOut}>
            Sign out
          </button>
        )}
      </div>
      <header className="m-header">
        <div>
          <p className="m-eyebrow">Merchant console</p>
          <h1 className="m-h1">{data.merchant.name}</h1>
          {data.traffic_source && (
            <p className="m-source">
              <strong>{data.traffic_source.label}.</strong> {data.traffic_source.detail}
            </p>
          )}
        </div>
        {data.simulated && (
          <div className="m-header__badge">
            <SimulatedBadge />
            <span className="m-muted m-header__note">All numbers are demo data.</span>
          </div>
        )}
      </header>

      <nav className="m-tabs" aria-label="Merchant console">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className="m-tab"
            aria-current={tab === t.id ? "page" : undefined}
            onClick={() => {
              setTab(t.id);
              setForm(null);
            }}
          >
            {t.label}
            {t.id === "suggestions" && pending.length > 0 && <Badge>{pending.length}</Badge>}
          </button>
        ))}
      </nav>

      {notice && (
        <p className="m-notice" role="status">
          {notice}
        </p>
      )}

      <main className="m-main">
        {tab === "live" &&
          (form ? (
            <RuleForm
              key={keyOf(form.suggestion) + form.mode}
              merchantId={merchantId}
              initial={form.draft}
              mode={form.mode}
              saving={saving}
              serverError={serverError}
              onSave={save}
              onCancel={() => setForm(null)}
            />
          ) : (
            <LiveScreen
              merchantId={merchantId}
              traffic={data.traffic}
              rules={rules}
              onApprove={approveAlert}
              onEdit={editAlert}
              onPause={pause}
              startChecking={welcome}
              merchantName={data.merchant.name}
              onAutopilotRule={onAutopilotRule}
              onPlayingChange={blastOnBoost.setPlaying}
            />
          ))}
        {tab === "today" && (
          <TodayScreen traffic={data.traffic} rules={autoRule ? [...rules, autoRule] : rules} onSeeSuggestions={() => setTab("suggestions")} />
        )}
        {tab === "suggestions" &&
          (form ? (
            <RuleForm
              key={keyOf(form.suggestion) + form.mode}
              merchantId={merchantId}
              initial={form.draft}
              mode={form.mode}
              saving={saving}
              serverError={serverError}
              onSave={save}
              onCancel={() => setForm(null)}
            />
          ) : (
            <SuggestionsScreen
              suggestions={pending}
              onApprove={(s) => open(s, "approve")}
              onEdit={(s) => open(s, "edit")}
              onSkip={skip}
            />
          ))}
        {tab === "results" && <ResultsScreen rows={data.results} rules={rules} />}
      </main>

      <footer className="m-footer m-muted">
        You see groups and totals only. Bilt never shows you who a member is or where they are.
      </footer>
    </div>
  );
}
