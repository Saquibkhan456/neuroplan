# Blueprint audit (14 Dec 2026, against v1.16, commit 027ee0d)

No code was changed for the audit. Since then, step 1 of the plan (step ids and history) is done,
so items 1 and 2 under "Coupling and debt" are solved.

## 1. What exists

Plain ES modules, no framework, no build. Data in `localStorage` (7 daily backups).
Android is a Capacitor wrapper (notifications, speech, widgets, share).
AI is optional and calls the Claude API straight from the app with the person's own key.
Layers and rules: [ARCHITECTURE.md](ARCHITECTURE.md).

Works today: capture by talking or typing, sorting (offline or AI), pacing toward deadlines,
one-thing Today, low day, "Not now" reasons, timer, time estimates, reminders, calendar file.

## 2. Features mapped to the proposed centres

| Centre | Exists now | Where | Missing |
|---|---|---|---|
| Context | tasks, work hours, low day, where you are | `understanding/`, `domain/` | calendar reading, screen time, one context object |
| Behaviour & strategy | "What's in the way?" and its gentle options | `ui/actions/postpone.js`, `app/smaller.js` | a module of its own; it lives in the UI |
| Planning | deadlines, pacing, today's pick, "why" | `planning/` | real free time from a calendar |
| Action | timer, reminders, "I have some time" | `action/`, `app/`, `platform/` | permission model for outside callers |
| Learning | real durations | `learning/estimates.js` | history; patterns |
| Orchestrator | workflows | `app/` | nothing new needed yet |

## 3. Coupling and debt, worst first

1. **No history.** Only the last "Not now" reason per step is kept. Learning and strategy cannot
   learn from what was overwritten.
2. **Steps have no id.** They are found by position, so history or an outside caller cannot point
   at one reliably.
3. **Global state.** 40 modules import the store directly, so the engines cannot run on data handed
   to them (needed for MCP).
4. **Planning writes.** `roadmap()` sets today's goals, `countToday()` resets the counter,
   `tickWaits()` saves.
5. **`ui` and `app` import each other.** There is no single entry point for "do this".
6. **Strategy logic is inside tap handlers.**
7. `localStorage` is small (about 5 MB) and backups are full copies. Fine now; a history log
   must be capped.
8. AI is tied to one provider in `understanding/ai-client.js` and the key check in
   `domain/schema.js`. Cost is tracked; latency is not.

## 4. Module boundaries and interfaces

Keep the current layers. Add three things, as plain functions with JSDoc types:

- `services/`: the only way to read or change anything.
  `capture(text)`, `today(now)`, `complete(taskId, stepId)`, `postpone(taskId, reason)`,
  `reschedule(taskId, date)`, `recordFeedback(...)`. The UI and MCP both call these.
- `context/`: `getContext(state, now)` returns `{ now, freeMinutes, lowDay, commitments, facts }`.
  Each fact is `{ type, value, source: 'observed' | 'inferred' | 'confirmed', at }`.
- `strategy/`: `suggest(step, context, history)` returns `[{ id, label, why }]`.
  Plain rules first; AI only if the rules have nothing.

New data: an id on each step, and a capped `events` list
`{ at, type: 'done' | 'notnow' | 'started', taskId, stepId, reason?, minutes? }`.

## 5. Directory structure

```
src/
  core/ domain/ storage/          as now
  understanding/ planning/        as now
  action/ learning/               as now
  context/  strategy/             new
  services/                       new, grows out of app/
  app/ ui/ platform/              as now, thinner
mcp/                              later, separate package, never shipped to the phone
```

No `CLAUDE.md` or `PRODUCT_VISION.md` yet. When wanted: a short `CLAUDE.md` with pointers.

## 6. MCP

**The blueprint's catch:** your data lives only on the phone. Claude cannot reach it there.

| Option | How | Cost | Limits |
|---|---|---|---|
| A. On your PC (recommended first) | small Node server reads an exported backup, reuses the engines | free, no server, no accounts | PC only (Claude desktop / Code); data as fresh as the last export |
| B. Hosted | sync to a server, remote MCP over HTTPS | hosting, accounts, login, privacy duty | works in Claude on the phone; no longer purely local-first |

Start A read-only (resources: today, context, preferences; tools: analyse, suggest plan).
Writes come later, as a proposal file you approve inside the app. Never send the API key.

## 7. Migration plan

| # | Step | Size | Risk |
|---|---|---|---|
| 1 | Step ids and event history, with a safe data upgrade | small | touches saved data: test old data first |
| 2 | Engines take `state` and `now`; planning stops writing | medium | roadmap behaviour: tests first |
| 3 | `services/` as the single entry point | medium | low |
| 4 | `strategy/` moved out of the UI | small | low |
| 5 | `context/` model | small | low |
| 6 | MCP option A, read-only | medium | first outside dependency (MCP SDK) |
| 7 | Android calendar, then screen time (both opt-in) | medium each | sensitive permissions |
| 8 | Learning from history | ongoing | do not nag |

The separate orchestrator can wait: `services/` does that job until there is a real need.
