// Android only: real notifications for today's planned things, re-planned when something changes.
// Hands its functions to bridge.js through window.NPAndroid.
(() => {
  'use strict';
  const Cap = window.Capacitor;
  if (!Cap?.isNativePlatform?.()) return;
  const P = Cap.Plugins, LN = P.LocalNotifications, APP = P.App;
  const NP = () => window.NP; // set by the app (src/app/android-hooks.js) once it has started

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

  window.NPAndroid = { changed, reschedule, turnOn, test };
})();
