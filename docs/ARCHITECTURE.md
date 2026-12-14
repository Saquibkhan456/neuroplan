# NeuroPlan architecture

Plain JavaScript modules, no build step. The browser loads `src/main.js`, which pulls in the rest.

## The picture

```mermaid
flowchart TB
    person([Person]) <--> ui
    android([Android phone]) <--> bridge["platform/android<br/>notifications, speech, widgets"]

    ui["ui<br/>screens, sheets, taps"]
    app["app<br/>runs one task from start to end"]

    bridge <--> app
    ui <--> app

    subgraph engines["The engines: no screen code"]
        direction LR
        S["strategy<br/>what would unstick them?"]
        C["context<br/>how is their day now?"]
        U["understanding<br/>what did they mean?"]
        P["planning<br/>what happens, and when?"]
        A["action<br/>what can they do now?"]
        L["learning<br/>what actually happened?"]
    end

    app --> engines
    ui --> engines

    engines --> storage["storage<br/>load, save, backups"]
    storage --> domain["domain<br/>what a thing is, and its rules"]
    domain --> core["core<br/>dates and text"]

    U -.-> ai([Claude API, optional])
```

## How the engines inform each other

```mermaid
flowchart LR
    U[Understanding] --> P[Planning] --> A[Action] --> L[Learning]
    L -- real durations, reasons for Not now --> P
    P -- today's load --> A
    U -.-> P
```

## The layers

| Folder | Its one job | May import |
|---|---|---|
| `core` | Dates, times, small text helpers | nothing |
| `domain` | Kinds of things, item rules, validating data | core |
| `storage` | The one copy of the data, backups | core, domain |
| `learning` | Real durations, running-timer record | core, domain, storage |
| `planning` | Spreading deadlines, today's pick, "why" | the above, learning |
| `context` | One picture of the day now; pure, data is handed in | core, domain |
| `strategy` | What to offer when stuck, learning from history | core, domain, storage, learning |
| `understanding` | Words to items: offline rules and AI | core, domain, storage, planning |
| `action` | Ticking off, "I have some time", coming back | core, domain, storage, learning, planning |
| `platform` | Android scripts, files, where we are running | core |
| `app` | Workflows: capture, complete, reminders, voice | everything below, ui |
| `ui` | Screens, sheets, toasts, tap handlers | everything below, app |

## Rules (checked by `node --test`)

- A layer imports only what the table allows.
- The engines, `domain`, `storage` and `core` never touch the page.
- Only `understanding/ai-client.js` talks to the network.
- A module stays under 160 lines.
- Every new file is listed in `sw.js`, or the app breaks offline.
- Every module imports what it uses and never assigns to an import (use the owner's `setX`).

## A request, end to end

"Call the bank tomorrow":

1. `ui/actions/capture` receives the tap.
2. `app/capture` asks `understanding` for items.
3. `storage/items` saves them.
4. `planning` decides the day; `app/capture` shows the receipt through `ui/toast`.

## History

`state.events` records what actually happened: `done`, `started`, `notnow`, `reason`, with the task
and step ids, minutes and the planned time. No words are stored. It is capped at 1000, left out of
the daily backups, included in the backup file, and nothing is sent anywhere. Every step has an `id`.
Write it only through `learning/history.js`.

## Strategy

`strategy/help.js` holds the kinds of help for each "What's in the way?" answer. A tap on one is
recorded as `tried`. If that task is started or finished within 48 hours, it counts for that help.
After 2 such times it is offered first, marked "helped before". No AI is involved.

## Context

`getContext(data, now)` returns today's appointments, the next one, the usable minutes before it,
low day and rest, plus facts marked `confirmed` (the person set it) or `assumed` (a default).
Today and "I have some time" use it. It reads only what is saved: no calendar or screen time yet.

## Adding something

- A new rule about a task: `domain/rules.js`.
- A new scheduling rule: `planning/`, with a test.
- A new screen: `ui/screens/`, then add it to `ui/router.js`.
- A new button: an entry in `ui/actions/`.
- A new file: also add it to `sw.js`.

## Honest limits

- `ui` and `app` import each other: a workflow ends by showing something.
- The engines read the saved data directly from `storage/store.js`; it is not passed in.
- `planning/today.countToday` also resets the day's counter, so planning is not purely read-only.
- `planning/when-back` and `understanding/quick-parse` sit where their main job is, though they touch a neighbour.
- `styles.css` is still one file.
