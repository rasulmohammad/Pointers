// One real AI afternoon, saved by scripts/record-agent-run.ts. Do not edit by hand.
// Play uses it when the server has no AI agent (no key or no network), labelled as a recording.

import type { AgentMove, AutopilotLimits } from "./autopilot";

export interface AgentRecording {
  recorded_at: string;
  model: string;
  restaurant: string;
  limits: AutopilotLimits;
  /** The AI agent's move for each hour it was asked. */
  moves: Record<number, AgentMove>;
}

export const agentRecording: AgentRecording | null = {
  "recorded_at": "2026-12-13T07:22:41.048Z",
  "model": "gemini-3.5-flash-lite",
  "restaurant": "Cookshop",
  "limits": {
    "budgetCents": 6000,
    "maxPoints": 600,
    "open": 16,
    "close": 22,
    "allowFreeItems": true
  },
  "moves": {
    "15": {
      "reason": "Visits are normal (40 vs 40), waiting.",
      "ownerText": "Visits are normal at 40 per hour, so we are waiting. Budget left is $60.",
      "action": "wait"
    },
    "16": {
      "offer": 2,
      "audience": [
        "lapsed_regular"
      ],
      "ownerText": "Started Free burrata starter for lapsed regulars to clear expiring stock during a slow hour. Reply UNDO to stop.",
      "reason": "Slow hour at 4pm (usual 25), starting Free burrata starter to clear spoiling stock.",
      "action": "start",
      "memberText": "Come in for a Free burrata starter today until 10pm."
    },
    "17": {
      "action": "hold",
      "reason": "Last hour visits were 19 vs usual 25 (-24% gap), continuing to hold Free burrata starter for lapsed regulars to clear spoiling stock.",
      "ownerText": "Holding the free burrata starter for lapsed regulars through 5pm; last hour visits were 19 vs usual 25, and it clears spoiling stock. Reply UNDO to stop."
    },
    "18": {
      "ownerText": "Held Free burrata starter for lapsed regulars as visits remained slow at 15 vs 24 usual (-37% gap), clearing spoiling stock. Reply UNDO to stop.",
      "reason": "Visits at 15 vs 24 usual (-37% gap); holding Free burrata starter.",
      "action": "hold"
    },
    "19": {
      "reason": "Visits at 15 vs 23 usual (-35% gap); holding Free burrata starter.",
      "ownerText": "Held Free burrata starter for lapsed regulars as visits remain slow at 15 vs 23 usual (-35% gap), continuing to clear spoiling stock. Reply UNDO to stop.",
      "action": "hold"
    },
    "20": {
      "reason": "Last hour visits were 16 vs usual 23 (-30% gap); holding Free burrata starter.",
      "action": "hold",
      "ownerText": "Held Free burrata starter for lapsed regulars as visits were 16 vs 23 usual (-30% gap), continuing to clear spoiling stock within the $14.4 budget left. Reply UNDO to stop."
    }
  }
};
