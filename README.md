# NeuroPlan

Say what's on your mind. NeuroPlan sorts it into **habits, chores, to-dos, appointments and parked ideas**, then shows you **one thing at a time**.

- **Habits**: a tiny 2-minute version, tied to something you already do (Atomic Habits, Tiny Habits). Missing a day is fine; the next day only asks for the tiny version.
- **Chores**: repeat by themselves. A bar empties as they come due. "1 load is enough" counts.
- **To-dos**: broken into small steps; you see only the next one. Skipped 3 times → "make it smaller".
- **Appointments**: one tap to add to your phone calendar.
- **Parked**: ideas and worries, saved and kept out of your day.
- 3 things done = a good day.

## Nudges (reminders)
Tap **Remind me today**. NeuroPlan gives today's things a time in your free gaps and adds them to your phone calendar, with an alarm at each one: the next step of your top 3 to-dos, habits due today and up to 2 chores. Your work hours, appointments and habits with a fixed time are kept free.
- The first time, it asks once when you're awake and when you work.
- The first time, it also adds a daily reminder at the start of your day ("set today's reminders") so the routine keeps itself going.
- Slot rules: calls only 9:00–17:00 and one a day; errands 8:30–20:00; after 20:00 only short, easy things; at most 3 hours of to-do work; 10 minutes between things. On work days your lunch break can hold one quick call or email.
- Each calendar reminder reads like a calm coach: "5 min · Find your old passport", with "Just 5 minutes. You can stop after.", why it matters, and a link back to the app.
- Reminders already in your calendar don't move if your plans change. Tap "Add again" only if things changed a lot.
- A website can't buzz your phone by itself while it's closed; the phone calendar does it for now. A native Android app with real notifications is planned.

## Android app (v1.4)
The same app, packaged for Android with real notifications (the scripts in `src/platform/android/` do nothing in a normal browser).
- **Nudges**: turn them on once. Each planned thing buzzes at its time with **Start**, **Done** and **In 30 min**. The plan updates by itself whenever something changes or you open the app, covering today and tomorrow, plus a gentle "Good morning" for the rest of the week and a reminder an hour before appointments.
- **Talking** uses Android's own speech recognizer.
- **Backups** go through the share menu (Drive, Files, email).
- The Android project lives outside this repo (Capacitor 9). Its data is separate from the website's: move it with Save a backup file → Load a backup file.

## Quick things (v1.5)
Say one short thing and it's saved straight away, with one line saying where it went (and Undo). No review screen.
- "Add milk and eggs to groceries", "grocery list: rice, tomatoes", "we're out of bin bags" → the **Groceries list** (Plans → Lists). Tick things off in the shop. "I have some time → Out" offers your lists.
- "Remind me to reply to Sam at 6", "remind me to take the bins out in 20 minutes" → a **reminder at that exact time** (a nudge in the Android app, a calendar alarm on the website). It also shows on Today.
- "Remind me to call the bank tomorrow" → saved for tomorrow and planned into a free slot.
- "Reply to my friend" → a 5-minute quick win for the next gap.
- A longer ramble with several things still goes to "Does this look right?".

## Built for hard days (v1.6)
- **Second nudge.** Missed a nudge? One gentle "Still a good time?" comes 20 minutes later, then it stays quiet. Doing it, or tapping In 30 min, cancels it. (On the website, each calendar event gets a second alarm.)
- **Fresh start.** "Rough day? Fresh start" at the bottom of Today moves everything to tomorrow and stops nudges for today. Undo, or "Actually, I'm back", brings it all back.
- **Talk and done.** Tap the mic, say one short thing, stop. It saves by itself a moment later (with Undo). Tap the mic during "Saving…" to keep talking. Longer rambles still wait for you to tap Done.
- **Energy.** "I have some time" asks if your energy is okay or low. Low only offers tiny, no-call things, or "just look at it" for 2 minutes.

## Low day
"⋯" → **Low day? Make today smaller**. Today holds one piece, the gentlest one; the rest moves along. A deadline that can't wait still shows. It resets the next day.

## I have some time
Got a gap? Tap **I have some time**, pick 5, 15 or 30 minutes (and at work / at home / out). NeuroPlan picks **one** thing that fits: a step with a deadline coming, one you've put off, a chore's "enough" version, any step that fits, a habit's tiny version, or just the first few minutes of something bigger. You can ask for something else twice at most. Start runs a timer; when you're done and time is left, it offers another small one or a breather.

## Talking
Tap the mic and just talk: it starts listening straight away and your words appear as you speak. Tap again (or Done) to stop. Long silences pause it. Works in Chrome, Edge and Safari; in browsers without speech support (e.g. Firefox) you type instead.

## Code layout
```
index.html, styles.css, sw.js, manifest.webmanifest, icons/
src/            the app, one folder per layer (see docs/ARCHITECTURE.md)
test/           node --test
scripts/        local preview server and test helpers
docs/           architecture and diagrams
```
Run it locally with `python scripts/serve.py`, then open http://127.0.0.1:8765. Opening `index.html` straight from disk no longer works, because browsers don't load modules that way.

## Tests
`node --test` (Node 20 or newer, nothing to install). Covers saved data, capture, deadline spreading, "Not now" and parking.

## Privacy and safety
- Everything is stored only in this browser on your phone.
- The words you used to add something are kept with it ("What you said"). Delete them there, or all at once in Settings → Privacy.
- Talking uses your browser's built-in speech recognition. In Chrome (Android and desktop) the audio is sent to Google to turn it into text; Safari uses Apple's. Only the text is kept, on your phone. If you'd rather not, just type.
- The AI is **off** by default. Turn it on in Settings with your own Claude API key. The key stays on the phone and is never in backups or in this repo.
- The page may only talk to itself and `api.anthropic.com` (Content-Security-Policy).
- Models: Sonnet sorts brain dumps; Haiku makes stuck steps smaller.
