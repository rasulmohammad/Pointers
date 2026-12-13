// Merchant console: Today, Suggestions (with the offer rule form) and Results.
// Merchant screens show groups and totals only. Never a member name, address, phone or location.

import { useState } from "react";
import type { OfferRule, RulesRequest, Suggestion } from "../../lib/contract";
import { Badge, SimulatedBadge } from "../ui/components";
import { postRule, type SaveRule } from "./api";
import { fakeMerchantData, type MerchantData } from "./data";
import { GROUP_LABEL, offerText } from "./labels";
import { ResultsScreen } from "./ResultsScreen";
import { draftFromSuggestion, isAlreadyActive, type RuleDraft } from "./rule-draft";
import { RuleForm } from "./RuleForm";
import { SuggestionsScreen } from "./SuggestionsScreen";
import { TodayScreen } from "./TodayScreen";
import { longestSlowWindow } from "./traffic";
import "../styles/tokens.css";
import "./merchant.css";

type Tab = "today" | "suggestions" | "results";
const TABS: { id: Tab; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "suggestions", label: "Suggestions" },
  { id: "results", label: "Results" },
];

export interface MerchantConsoleProps {
  data?: MerchantData;
  saveRule?: SaveRule;
}

const keyOf = (s: Suggestion) => `${s.target_group}-${s.offer_type}-${s.offer_value}`;

export function MerchantConsole({ data = fakeMerchantData, saveRule = postRule }: MerchantConsoleProps) {
  const [tab, setTab] = useState<Tab>("today");
  const [rules, setRules] = useState<OfferRule[]>(data.rules);
  const [handled, setHandled] = useState<Set<string>>(new Set());
  const [form, setForm] = useState<{ suggestion: Suggestion; draft: RuleDraft; mode: "approve" | "edit" } | null>(null);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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

  const skip = (s: Suggestion) => {
    setHandled((h) => new Set(h).add(keyOf(s)));
    setNotice(`Skipped: ${GROUP_LABEL[s.target_group].toLowerCase()}.`);
  };

  // Hide skipped and saved suggestions, and any that repeat an offer that is already active.
  const pending = data.suggestions.filter((s) => !handled.has(keyOf(s)) && !isAlreadyActive(s, rules));

  return (
    <div className="m-app">
      <header className="m-header">
        <div>
          <p className="m-eyebrow">Merchant console</p>
          <h1 className="m-h1">{data.merchant.name}</h1>
        </div>
        {data.simulated && (
          <div className="m-header__badge">
            <SimulatedBadge />
            <span className="m-muted">All numbers are demo data.</span>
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
        {tab === "today" && (
          <TodayScreen traffic={data.traffic} rules={rules} onSeeSuggestions={() => setTab("suggestions")} />
        )}
        {tab === "suggestions" &&
          (form ? (
            <RuleForm
              key={keyOf(form.suggestion) + form.mode}
              merchantId={data.merchant.id}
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
