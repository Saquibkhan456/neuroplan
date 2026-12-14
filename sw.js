// Offline support. Only ever talks to this app's own files; nothing else.
const CACHE = 'neuroplan-v1.19';
const FILES = ['./', './index.html', './styles.css', './manifest.webmanifest',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
  './src/action/complete.js',
  './src/domain/history.js',
  './src/learning/history.js',
  './src/learning/helped.js',
  './src/context/context.js',
  './src/ui/context-line.js',
  './src/strategy/help.js',
  './src/strategy/steps.js',
  './src/ui/help-button.js',
  './src/action/recovery.js',
  './src/action/time-suggestions.js',
  './src/app/android-hooks.js',
  './src/app/calendar.js',
  './src/app/capture.js',
  './src/app/complete.js',
  './src/app/events.js',
  './src/app/nudges.js',
  './src/app/smaller.js',
  './src/app/version.js',
  './src/app/voice.js',
  './src/core/dates.js',
  './src/core/text.js',
  './src/domain/factory.js',
  './src/domain/kinds.js',
  './src/domain/rules.js',
  './src/domain/schema.js',
  './src/learning/estimates.js',
  './src/learning/focus-record.js',
  './src/main.js',
  './src/planning/day.js',
  './src/planning/explain.js',
  './src/planning/roadmap.js',
  './src/planning/today.js',
  './src/planning/when-back.js',
  './src/platform/android/bridge.js',
  './src/platform/android/notifications.js',
  './src/platform/android/speech.js',
  './src/platform/env.js',
  './src/platform/files.js',
  './src/app/nudge-health.js',
  './src/storage/items.js',
  './src/storage/store.js',
  './src/ui/actions/capture.js',
  './src/ui/actions/data.js',
  './src/ui/actions/estimates.js',
  './src/ui/actions/focus.js',
  './src/ui/actions/index.js',
  './src/ui/actions/inputs.js',
  './src/ui/actions/items.js',
  './src/ui/actions/navigation.js',
  './src/ui/actions/postpone.js',
  './src/ui/actions/quick.js',
  './src/ui/actions/recovery.js',
  './src/ui/actions/reminders.js',
  './src/ui/actions/script.js',
  './src/ui/dom.js',
  './src/ui/modal.js',
  './src/ui/router.js',
  './src/ui/screens/capture.js',
  './src/ui/screens/lists.js',
  './src/ui/screens/overview.js',
  './src/ui/screens/path.js',
  './src/ui/screens/settings.js',
  './src/ui/screens/today.js',
  './src/ui/screens/week.js',
  './src/ui/screens/welcome.js',
  './src/ui/sheet.js',
  './src/ui/sheets/done-card.js',
  './src/ui/sheets/edit.js',
  './src/ui/sheets/estimate.js',
  './src/ui/sheets/focus.js',
  './src/ui/sheets/nudges.js',
  './src/ui/sheets/quick.js',
  './src/ui/sheets/reminders.js',
  './src/ui/sheets/script.js',
  './src/ui/toast.js',
  './src/understanding/ai-client.js',
  './src/understanding/ai-smaller.js',
  './src/understanding/ai-sort.js',
  './src/understanding/offline-sort.js',
  './src/understanding/quick-parse.js',
  './src/understanding/speech-text.js',
  './src/understanding/when.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Network first (so updates arrive), but give up after 3 seconds on a bad signal and use the saved copy.
// Only good responses are saved, and the app page is only used as a fallback for page loads.
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  const net = fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  });
  const slow = new Promise((_, reject) => setTimeout(reject, 3000));
  e.respondWith(Promise.race([net, slow]).catch(async () => {
    const hit = await caches.match(req, { ignoreSearch: true });
    if (hit) return hit;
    if (req.mode === 'navigate') { const page = await caches.match('./index.html'); if (page) return page; }
    return net; // nothing saved: keep waiting for the network
  }));
});
