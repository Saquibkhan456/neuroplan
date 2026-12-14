// NeuroPlan Android layer. Does nothing in a normal browser.
// In the Android app (Capacitor) it adds:
//  - real notifications for today's planned things, with Start / Done / In 30 min buttons
//  - automatic re-planning whenever something changes or the app is opened
//  - talking through Android's own speech recognizer (the app's web view has none)
//  - the back button, and saving backups through the share menu
// It must load before app.js (app.js looks for SpeechRecognition when it starts).
(() => {
  'use strict';
  const Cap = window.Capacitor;
  if (!Cap?.isNativePlatform?.()) return;
  const P = Cap.Plugins, LN = P.LocalNotifications, SPEECH = P.SpeechRecognition, APP = P.App;
  const NP = () => window.NP; // set by app.js once it has started
  const wait = ms => new Promise(r => setTimeout(r, ms));

  // ---------- talking: a small stand-in for the browser's SpeechRecognition ----------
  // Android listens for one stretch of speech at a time; app.js already restarts it after each pause.
  class NativeSR {
    constructor() { this.lang = 'en-GB'; this.continuous = true; this.interimResults = true; this.onresult = this.onerror = this.onend = null; this._h = []; this._ended = false; }
    async start() {
      try {
        let perm = await SPEECH.checkPermissions();
        if (perm.speechRecognition !== 'granted') perm = await SPEECH.requestPermissions();
        if (perm.speechRecognition !== 'granted') { this.onerror?.({ error: 'not-allowed' }); return this._end(); }
        const { available } = await SPEECH.available();
        if (!available) { this.onerror?.({ error: 'service-not-allowed' }); return this._end(); }
        this._h.push(await SPEECH.addListener('partialResults', d => {
          const t = (d.matches || [])[0]; if (!t || this._ended) return;
          const res = [{ 0: { transcript: t }, isFinal: false, length: 1 }];
          this.onresult?.({ results: res });
        }));
        await SPEECH.start({ language: this.lang, partialResults: true, popup: false, maxResults: 1 });
        // The plugin doesn't always say when it stops (e.g. after silence), so check.
        await wait(600);
        while (!this._ended) {
          const { listening } = await SPEECH.isListening().catch(() => ({ listening: false }));
          if (!listening) break;
          await wait(400);
        }
        await wait(700); // the last words arrive just after it stops
      } catch (e) {
        if (/permission/i.test(String(e?.message || e))) this.onerror?.({ error: 'not-allowed' });
      }
      this._end();
    }
    stop() { SPEECH.stop().catch(() => {}); }
    abort() { this.stop(); }
    _end() {
      if (this._ended) return; this._ended = true;
      this._h.forEach(h => h.remove?.()); this._h = [];
      this.onend?.();
    }
  }
  if (SPEECH) window.SpeechRecognition = NativeSR;

  // ---------- notifications ----------
  const CHANNEL = 'nudges', LATER_KEY = 'neuroplan.later';
  let ready = null, timer = null;
  function setup() {
    if (ready) return ready;
    ready = (async () => {
      await LN.createChannel({ id: CHANNEL, name: 'Nudges', description: 'Your planned small things, one at a time', importance: 4, vibration: true, visibility: 1 }).catch(() => {});
      await LN.registerActionTypes({ types: [{ id: 'nudge', actions: [
        { id: 'start', title: 'Start' }, { id: 'done', title: 'Done' }, { id: 'later', title: 'In 30 min' }] }] }).catch(() => {});
      LN.addListener('localNotificationActionPerformed', a => handleAction(a));
    })();
    return ready;
  }
  const laters = () => { try { return (JSON.parse(localStorage.getItem(LATER_KEY)) || []).filter(l => l && l.at > Date.now() && typeof l.title === 'string'); } catch { return []; } };
  const at = (k, hm) => { const [y, m, d] = k.split('-').map(Number), [h, mi] = hm.split(':').map(Number); return new Date(y, m - 1, d, h, mi); };
  const bodyOf = desc => desc.split('\n').filter(l => !/https?:/.test(l)).join('\n');
  const niceT = hm => { let [h, m] = hm.split(':').map(Number); const ap = h < 12 ? 'am' : 'pm'; h = h % 12 || 12; return m ? `${h}:${String(m).padStart(2, '0')} ${ap}` : `${h} ${ap}`; };

  // Everything that should buzz in the next week, worked out fresh from the current plan.
  function buildList() {
    const np = NP(), s = np.state, out = [], now = Date.now();
    const k0 = np.today(), snoozed = new Set(laters().map(l => l.extra?.id).filter(Boolean)); // "In 30 min" replaces the planned nudge
    // Only today and tomorrow. If the app isn't opened, nothing new gets planned: no morning after morning of
    // pings while someone is avoiding it. Opening the app (even after weeks) plans the next two days again.
    for (let d = 0; d < 2; d++) {
      const k = np.addDays(k0, d);
      { // one morning summary; only things YOU gave a time buzz on their own
        const { plan } = np.planDay(k);
        plan.forEach(p => {
          if (!p.fixed) return; // planned-for-you slots stay quiet in Today: no buzz, never a repeat
          const when = at(k, np.toHM(p.at)); if (when <= now || snoozed.has(p.id)) return;
          const { title, desc } = np.eventText(p);
          out.push({ at: when, title, body: bodyOf(desc), extra: { id: p.id, kind: p.kind }, actions: true });
        });
        const first = plan.find(p => at(k, np.toHM(p.at)) > now);
        const morning = at(k, s.day.start);
        if (plan.length && morning > now) out.push({ at: morning, title: 'Good morning',
          body: `${plan.length} small thing${plan.length === 1 ? '' : 's'} today. First: ${(first || plan[0]).title} at ${niceT(np.toHM((first || plan[0]).at))}.`, extra: {} });
      }
    }
    // Appointments: an hour before (all-day ones at the start of the day).
    for (const e of s.items) if (e.kind === 'event' && e.date && e.date >= k0) {
      const when = e.time ? new Date(at(e.date, e.time).getTime() - 3600e3) : at(e.date, s.day.start);
      if (when > now && when - now < 8 * 864e5) out.push({ at: when, title: e.time ? `In an hour: ${e.title}` : `Today: ${e.title}`, body: e.time ? `At ${niceT(e.time)}.` : '', extra: { id: e.id, kind: 'event' } });
    }
    for (const l of laters()) if (!l.extra?.id || (np.openKey && np.openKey(l.extra.id) === l.open)) out.push({ at: new Date(l.at), title: l.title, body: l.body, extra: l.extra || {}, actions: true });
    return out.sort((a, b) => a.at - b.at).slice(0, 80);
  }
  async function reschedule() {
    const np = NP(); if (!np) return;
    await setup();
    const pend = await LN.getPending().catch(() => ({ notifications: [] }));
    if (pend.notifications?.length) await LN.cancel({ notifications: pend.notifications.map(n => ({ id: n.id })) }).catch(() => {});
    if (!np.state.nudges) return;
    const perm = await LN.checkPermissions().catch(() => ({ display: 'denied' }));
    if (perm.display !== 'granted') return;
    const list = buildList();
    if (!list.length) return;
    await LN.schedule({ notifications: list.map((n, i) => ({
      id: 1000 + i, title: n.title, body: n.body, largeBody: n.body, channelId: CHANNEL, extra: n.extra,
      actionTypeId: n.actions ? 'nudge' : undefined, autoCancel: true,
      schedule: { at: n.at, allowWhileIdle: true } })) }).catch(e => console.warn('schedule failed', e));
  }
  // Re-plan a moment after the last change, so a burst of taps only re-plans once.
  const changed = () => { clearTimeout(timer); timer = setTimeout(reschedule, 1500); window.NPNative?.home?.(); };

  async function handleAction(a) {
    const np = NP(), ex = a.notification?.extra || {};
    if (!np) return;
    if (a.actionId === 'later') {
      const l = laters(); l.push({ at: Date.now() + 30 * 60e3, title: a.notification.title, body: a.notification.body, extra: ex, open: ex.id && np.openKey ? np.openKey(ex.id) : undefined });
      localStorage.setItem(LATER_KEY, JSON.stringify(l)); changed();
      np.toast('Okay. I’ll nudge you again in 30 minutes.');
      APP.minimizeApp?.().catch(() => {});
      return;
    }
    np.go('today');
    if (!ex.id) return;
    if (a.actionId === 'done') np.doneById(ex.id);
    else if (a.actionId === 'start') np.startById(ex.id);
    else np.showById(ex.id); // tapped the nudge itself
  }

  // Ask once, when the person turns nudges on. Returns true if allowed.
  async function turnOn() {
    await setup();
    let p = await LN.checkPermissions();
    if (p.display !== 'granted') p = await LN.requestPermissions();
    return p.display === 'granted';
  }
  async function test() {
    await setup();
    await LN.schedule({ notifications: [{ id: 999, title: '5 min · This is what a nudge looks like', body: 'Just 5 minutes. You can stop after.', channelId: CHANNEL,
      actionTypeId: 'nudge', extra: {}, schedule: { at: new Date(Date.now() + 10e3), allowWhileIdle: true } }] });
  }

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
  // Shared text, the quick tile and widgets open the app with a job; app.js does it.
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
