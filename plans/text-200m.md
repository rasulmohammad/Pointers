# Task: text at 200 m from the closest partner

Owner: Rasul. Status: approved by Rasul in chat, Sun Dec 13, about 2:50 a.m.

## Goal

Test Photon texts from indoors. The "best match" is the closest Bilt partner for now, until the preference leaderboard is ready.

## Files allowed

- `src/member/nudges.ts`
- `src/member/useNudges.ts`
- `src/member/nudges.test.ts`
- `plans/text-200m.md`

## Decisions

- Text radius changes from 60 m to 200 m. It is permanent for now.
- The wait stays at 1 minute.
- Sticky target: the first closest partner stays the target while it is within 200 m. GPS drift between two partners at almost the same distance does not reset the timer.
- The visit rule (25 m, 2 minutes) does not change.
- Each partner gets one text in each walk. A new walk (live start or replay) clears this.

## Test on your end

1. After deploy, open https://pointerss.netlify.app on your phone at the Bilt office. Sign in, allow location, and turn texts on.
2. Open Demo mode. The text check line shows a partner name and counts to 60 s.
3. A text arrives for that partner. RH Guesthouse (about 148 m) or Serafina (about 161 m) is expected.
4. If no text arrives, read the server reply in the Demo mode panel. Then check the Netlify `event` function logs.
