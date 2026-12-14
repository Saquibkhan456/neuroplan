// Start the app.
import './app/events.js';
import './app/android-hooks.js';
import { checkAway } from './action/recovery.js';
import { checkHealth } from './app/nudges.js';
import { VERSION, VER_KEY, WHATS_NEW } from './app/version.js';
import { NATIVE } from './platform/env.js';
import { loadProblem } from './storage/store.js';
import { route } from './ui/router.js';
import { toast } from './ui/toast.js';

if (NATIVE) { window.NPNative.reschedule(); checkHealth(); window.NPNative.incoming?.(); }

if (!NATIVE && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

checkAway();

route();

// After an update: one or two plain lines on what changed, once. Never on a fresh install.
{ const was = localStorage.getItem(VER_KEY); localStorage.setItem(VER_KEY, VERSION);
  if (was && was !== VERSION && WHATS_NEW && !loadProblem) setTimeout(() => toast(`New in v${VERSION}: ${WHATS_NEW}`), 900); }

if (loadProblem) setTimeout(() => toast(loadProblem === 'restored'
  ? 'Your saved things couldn’t be read, so I brought back the newest daily backup. Nothing was deleted.'
  : 'Your saved things couldn’t be read. A copy is kept safe on this phone; nothing was deleted.'), 600);
