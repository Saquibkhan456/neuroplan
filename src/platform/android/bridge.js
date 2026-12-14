// Android only: back button, sharing, reminder health, incoming shares, widgets and the timer.
// Publishes window.NPNative, which is how the app knows it is running on Android.
(() => {
  'use strict';
  const Cap = window.Capacitor;
  if (!Cap?.isNativePlatform?.()) return;
  const P = Cap.Plugins, LN = P.LocalNotifications, APP = P.App;
  const NP = () => window.NP; // set by the app (src/app/android-hooks.js) once it has started
  const { changed, reschedule, turnOn, test } = window.NPAndroid;

  // ---------- backups: hand the file to Android's share menu (Drive, Files, email…) ----------
  async function shareFile(name, text) {
    const FS = P.Filesystem, SH = P.Share;
    const r = await FS.writeFile({ path: name, data: text, directory: 'CACHE', encoding: 'utf8' });
    await SH.share({ title: 'NeuroPlan backup', files: [r.uri], dialogTitle: 'Save your backup' });
  }

  // ---------- back button and coming back to the app ----------
  APP?.addListener('backButton', () => {
    const np = NP();
    if (np?.back()) return;
    if (location.hash && !/^#?(today)?$/.test(location.hash)) history.back();
    else APP.minimizeApp();
  });
  APP?.addListener('resume', () => changed());

  // ---------- phase 2: nudge health + incoming (UX chat) ----------
  const NH = P.NudgeHealth, IN = P.Incoming;
  // Can nudges reach the person? { notifications, exact, battery, brand, sdk }, or null on an older build.
  const health = async () => { if (!NH) return null; const h = await NH.check(); const p = await LN.checkPermissions().catch(() => null); return { ...h, notifications: h.notifications && p?.display !== 'denied' }; };
  // Opens the right settings screen for one switch: notes | exact | battery | brand.
  const fix = w => NH?.[{ notes: 'openNotifications', exact: 'openExact', battery: 'openBattery', brand: 'openBrand' }[w]]?.().catch(() => {});
  // Shared text, the quick tile and widgets open the app with a job; the app (src/) does it.
  async function incoming() {
    if (IN) { const r = await IN.take().catch(() => null); if (r?.item) NP()?.incoming?.(r.item); }
    if (H) {
      const { ticks } = await H.drain().catch(() => ({})); if (ticks?.length) NP()?.homeTicks?.(ticks);
      const p = await H.pending().catch(() => null); if (p?.a) NP()?.incoming?.({ action: p.a, id: p.id, i: p.i });
    }
  }
  IN?.addListener('incoming', it => NP()?.incoming?.(it));
  APP?.addListener('resume', () => incoming());

  // ---------- home screen: widgets, quick tile, timer notification (Java side: UI chat, plugin NPHome) ----------
  const H = P.NPHome;
  H?.addListener('action', o => NP()?.incoming?.({ action: o.a, id: o.id, i: o.i })); // talk | start | done | pause | open | chip
  let homeT = null;
  const home = () => { if (!H) return; clearTimeout(homeT); homeT = setTimeout(() => { const d = NP()?.homeData?.(); if (d) H.update(d).catch(() => {}); }, 300); };
  const focusTimer = p => { if (!H) return; (p ? H.timerStart(p) : H.timerStop()).catch(() => {}); };

  window.NPNative = { changed, reschedule, turnOn, test, shareFile, health, fix, incoming, home, timer: focusTimer };
})();
