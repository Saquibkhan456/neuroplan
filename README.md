# NeuroPlan v1.1

Say what's on your mind. NeuroPlan sorts it into **habits, chores, to-dos, appointments and parked ideas**, then shows you **one thing at a time**.

- **Habits**: a tiny 2-minute version, tied to something you already do (Atomic Habits, Tiny Habits). Missing a day is fine; the next day only asks for the tiny version.
- **Chores**: repeat by themselves. A bar empties as they come due. "1 load is enough" counts.
- **To-dos**: broken into small steps; you see only the next one. Skipped 3 times → "make it smaller".
- **Appointments**: one tap to add to your phone calendar.
- **Parked**: ideas and worries, saved and kept out of your day.
- 3 things done = a good day.

## Talking
Tap the mic and just talk: it starts listening straight away and your words appear as you speak. Tap again (or Done) to stop. Long silences pause it. Works in Chrome, Edge and Safari; in browsers without speech support (e.g. Firefox) you type instead.

## Privacy and safety
- Everything is stored only in this browser on your phone.
- Talking uses your browser's built-in speech recognition. In Chrome (Android and desktop) the audio is sent to Google to turn it into text; Safari uses Apple's. Only the text is kept, on your phone. If you'd rather not, just type.
- The AI is **off** by default. Turn it on in Settings with your own Claude API key. The key stays on the phone and is never in backups or in this repo.
- The page may only talk to itself and `api.anthropic.com` (Content-Security-Policy).
- Models: Sonnet sorts brain dumps; Haiku makes stuck steps smaller.
