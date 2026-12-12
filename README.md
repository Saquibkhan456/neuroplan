# NeuroPlan v0.5

A calm planner for neurodivergent brains. It breaks big things into small steps and finds time for them in your week.

- **Local first.** No account. Data is saved only in your phone's browser storage. Works fully offline unless you switch on the optional AI helper.
- **No build step.** Plain HTML, CSS and JavaScript files.

## Security (v0.5.1)
- A Content-Security-Policy lets the app load only its own files and connect only to itself and `https://api.anthropic.com`. Even if someone slipped bad code into a task title, it could not send your key anywhere else.
- The API key is stored only in this browser on this phone, in a password field, never in backups, never in the code on GitHub.
- Protect the GitHub account that hosts the app with two-factor authentication: whoever can change the app's code could change this protection too.

## New in v0.5 (after the first review)
- **Calmer Today:** one next step with a big Start button, Done and Not now, plus a small "Your day" strip with the next 3 things. No morning question.
- **Lighter day** button (any time): fewer, easier things; the single most urgent task stays.
- **Not now escalates:** 1st time: pick another time. 2nd time: "What's in the way?" (too tired, not enough time, don't know how to start, dreading it, need something first, something came up). 3rd time onwards: change the task instead of the time (help me start, make it smaller, need something first, waiting on someone, let it go, park).
- **Starter kits:** a first step, what to have ready, a short script for calls, questions to ask, and when it's fine to stop. Made on the phone without AI; better with the AI helper on.
- **AI capture (only when the AI helper is on):** Haiku 5.5 sorts what you type into tasks, project steps, fixed events, conditional reminders, waiting items and notes. Clear items go straight in; guesses are marked "please check"; unclear items go to the inbox with one question; fixed events and deadline changes wait for your yes. Every AI change is listed in Library → What the AI did, with Undo. Without the AI, captures go to the inbox as before.
- **Conditional reminders:** "Has the bank replied?" is asked on the right day; "No" adds the follow-up task.
- **Hard and flexible time:** mark busy time as Flexible (for example the gym). It is used only when a deadline would otherwise be missed.
- **Two places:** Today and Library (projects, tasks, to sort, coming up, waiting, notes, AI log). Settings sit in Library.

## New in v0.4 (phone MVP)
- **Morning check-in:** "How's your energy today?" Good / Okay / Low. Okay plans a slightly lighter day (one task fewer, about 70% of the usual focus time). Low plans only small, easy steps.
- **Morning briefing:** after the check-in, a short card shows what's planned, the first task, busy and protected time, things to check on, and your inbox count. It hides itself at noon.
- **"I have a few minutes":** pick 5, 10, 15, 30 or 60 minutes and get up to 5 ready-to-start steps that fit.
- **"Something came up":** say how much time you lost (30 min, 1 hour, 2 hours, or the rest of today). The plan moves around it and nothing is lost. You can undo it.
- **Add to calendar:** save a calendar file (.ics) for one step or for today's whole plan. Open it with Samsung Calendar, which reminds you 5 minutes before (a Galaxy Watch shows these reminders too). There is also an optional "Open in Google Calendar" link. Steps in your calendar are fixed (📌), so NeuroPlan stops moving them.
- **Errands** ("Out and about") are only planned between 8:30 and 20:00, when shops are open.

## What's in v0.1–v0.3
- **Zero setup:** open it and type one thing ("renew my passport").
- **You build your own steps:** one at a time with a gentle question for each, or write several at once. Reorder, edit and remove steps. If you're stuck, "Questions that help" gives thinking prompts (no ready-made answers). Unfinished lists are saved automatically.
- **Smart planner (plain code):** fits steps into your free time. It respects energy (hard tasks go in your focus hours), meals and rest, buffers between tasks, daily limits, office hours for phone calls (max one call a day), waiting periods and deadlines. It rebuilds itself whenever something changes, so nothing is ever "overdue".
- **Today screen:** one big "Now" card with a 2-minute starter step.
- **"I can't do this right now":** make it smaller, do the minimum version, something easier, later, tomorrow, or park it.
- **Focus timer:** visual countdown, vibration, keeps the screen awake.
- **Learns your real timings:** after a few timed tasks it corrects for underestimating.
- **Inbox / brain dump**, a "consciously not doing" list, low-energy-day mode, "just one thing" mode, wrap-up-the-day, wins, gentle/direct/playful tone, undo on everything.
- **Calendar import:** load a `.ics` file exported from Google Calendar (handled entirely on the phone).
- Backup and restore to a file.

## Try it on a computer
```
cd neuroplan
python3 -m http.server 8000
```
Open http://localhost:8000 in a browser.

## Put it on your Samsung phone
The app needs to be served over **https** for Android to install it as an app. The free and simple option is **GitHub Pages**:
1. Create a free GitHub account and a new **public** repository (free GitHub Pages needs public). That is fine: it only holds the app’s code. Your tasks never leave your phone.
2. Upload the contents of this folder.
3. Settings → Pages → Deploy from branch → `main` / root.
4. Open the address it gives you in **Chrome** or **Samsung Internet** on your phone.
5. Menu (⋮) → **Add to Home screen / Install app**.

It then opens full-screen like a normal app and works offline.

## Calendar import
Google Calendar on a computer → Settings → Import & export → Export. Unzip it and send the `.ics` file to your phone. Then in NeuroPlan go to Plan → Import calendar file.
Limits in v0.1: all-day events are skipped, only weekly/daily repeating events are understood, and times are read as your phone's time zone.

## Known limits
- The app itself can only remind you while it is open. For real reminders, add steps to your calendar ("Add to my calendar" or "Put today's plan in my calendar"). Notifications from the app itself come with the native Android version.
- If the plan changes after you put something in your calendar (for example "Something came up"), NeuroPlan tells you, but you have to move or delete the event in your calendar yourself.
- Data lives in this browser on this phone. Use **More → Save a backup** now and then.

## Optional AI helper (off by default)
More → AI helper → switch on, and paste your own Claude API key (console.anthropic.com → API keys).
Then the Inbox gets **✨ Make plans with AI** and **✨ Sort my whole inbox with AI**.

- The AI (Claude Sonnet 5.5) turns your brain dump into **draft** projects with steps, single tasks, and notes.
- Nothing is added until you review it: **Looks good, add it**, **Change the steps** (opens it in the builder), or **Put back in inbox**.
- Only the brain-dump text you send leaves the phone. Your tasks, calendar and history are never sent.
- Your key is stored only on this phone and is left out of backups. Set a monthly spend limit in the Claude Console.
- Rough cost: about 2–4 cents per brain dump. The app shows an estimate of what you've used.
- Note: the key lives in the browser on your phone. Fine for personal use; a version for other people would need a small server so keys aren't on devices.
