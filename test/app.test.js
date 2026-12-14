// Run with:  node --test
// Loads the app from src/ as the browser does, with a small stand-in page, a fixed clock and no network.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const vm = require('node:vm');
const { bundle } = require('../scripts/bundle');

const SRC = bundle();
const KEY = 'neuroplan.v2';
const NOW = new Date(2026, 2, 2, 9, 0).getTime(); // Monday 2 March 2026, 9:00
const TODAY = '2026-03-02';

// Start the app. `saved` is what's already on the phone; `raw` is the stored text as-is.
function boot({ saved, raw } = {}) {
  const store = new Map();
  if (saved) store.set(KEY, JSON.stringify({ v: 2, items: [], ...saved }));
  if (raw !== undefined) store.set(KEY, raw);
  const localStorage = {
    getItem: k => store.has(k) ? store.get(k) : null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k),
  };
  const element = () => ({
    innerHTML: '', textContent: '', value: '', hidden: true, inert: false, isConnected: true, dataset: {},
    style: { setProperty() {} }, classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    focus() {}, remove() {}, appendChild() {}, setAttribute() {}, addEventListener() {}, closest: () => null,
    querySelectorAll: () => [], inside: new Map(),
    querySelector(s) { if (!this.inside.has(s)) this.inside.set(s, element()); return this.inside.get(s); },
  });
  const els = new Map(), listeners = {};
  const document = {
    hidden: false, body: element(), activeElement: null,
    querySelector: s => { if (s === '#dumpText') return null; if (!els.has(s)) els.set(s, element()); return els.get(s); },
    querySelectorAll: () => [], createElement: element,
    addEventListener: (type, fn) => { listeners[type] = fn; },
  };
  class FixedDate extends Date {
    constructor(...a) { if (a.length) super(...a); else super(NOW); }
    static now() { return NOW; }
  }
  const location = { hash: '', href: 'https://example.test/', protocol: 'file:' };
  location.replace = h => { location.hash = h; };
  const window = {
    addEventListener() {}, scrollTo() {},
    // Standing in for the Android layer gives the tests the app's own window.NP hooks.
    NPNative: { changed() {}, reschedule() {}, health: async () => null },
  };
  vm.runInNewContext(SRC, {
    window, document, location, localStorage, Date: FixedDate, navigator: {}, console,
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, URL, Blob,
  });
  return {
    NP: window.NP, store,
    state: () => JSON.parse(store.get(KEY)),
    tap: (a, data = {}) => { const el = { dataset: { a, ...data } }; listeners.click({ target: { closest: () => el }, preventDefault() {} }); },
    html: () => document.querySelector('#main').innerHTML,
    sheet: () => document.querySelector('#sheet').querySelector('.sheet-body').innerHTML,
  };
}
// Say something and let the app sort it (AI off).
function say(app, text) {
  app.NP.state.draft = text;
  app.tap('sort');
  return new Promise(r => setImmediate(r));
}
const todo = extra => ({ id: 'a1', kind: 'todo', title: 'Renew passport', created: '2026-02-20', steps: [{ t: 'Find the old passport', min: 5 }, { t: 'Fill in the form', min: 20 }], ...extra });

// ---------- saved data ----------
test('loading saved data rebuilds it and drops what is unsafe', () => {
  const app = boot({ saved: { items: [todo({ link: 'javascript:alert(1)', evil: '<img>' }), { kind: 'todo' }, null, { kind: 'from-the-future', title: 'x' }] } });
  const s = app.state();
  assert.strictEqual(s.items.length, 1);
  assert.strictEqual(s.items[0].link, undefined);
  assert.strictEqual(s.items[0].evil, undefined);
  assert.strictEqual(s.extra.length, 1, 'kinds from a newer version are kept aside, not deleted');
});

test('unreadable saved data is kept, never overwritten with nothing', () => {
  const app = boot({ raw: '{broken' });
  const rescue = [...app.store].find(([k]) => k.startsWith('neuroplan.rescue.'));
  assert.strictEqual(rescue[1], '{broken');
});

// ---------- capture ----------
test('a reminder keeps its day and time', async () => {
  const app = boot();
  await say(app, 'remind me to reply to Sam at 6');
  const t = app.state().items[0];
  assert.deepStrictEqual([t.kind, t.title, t.date, t.time], ['todo', 'Reply to Sam', TODAY, '18:00']);
});

test('adding to a list merges into the same list', async () => {
  const app = boot();
  await say(app, 'add milk and eggs to groceries');
  await say(app, 'add bread to groceries');
  const lists = app.state().items.filter(i => i.kind === 'list');
  assert.strictEqual(lists.length, 1);
  assert.deepStrictEqual(lists[0].items.map(x => x.t), ['Milk', 'Eggs', 'Bread']);
});

for (const said of ["I'm so tired", 'I am so tired', 'I’m so tired']) {
  test(`a feeling is written down, not turned into a task: ${said}`, async () => {
    const app = boot();
    await say(app, said);
    assert.strictEqual(app.state().items[0].kind, 'park');
  });
}

// ---------- planning ----------
test('pieces are spread out before a deadline, not left for the last day', () => {
  const steps = [1, 2, 3, 4].map(n => ({ t: `Step ${n}`, min: 10 }));
  const app = boot({ saved: { items: [todo({ steps, due: '2026-03-14' })] } });
  const days = [];
  for (let n = 0; n < 13; n++) { const d = app.NP.addDays(TODAY, n); app.NP.planDay(d).plan.forEach(() => days.push(d)); }
  assert.strictEqual(days.length, 4);
  assert.strictEqual(days[0], TODAY);
  assert.ok(days[3] < '2026-03-14' && days[3] >= '2026-03-09', `last piece on ${days[3]}`);
});

test('"Not now" moves it to tomorrow and counts the skip', () => {
  const app = boot({ saved: { items: [todo()] } });
  app.tap('notnow', { id: 'a1' });
  const t = app.state().items[0];
  assert.deepStrictEqual([t.snooze, t.skips], ['2026-03-03', 1]);
});

// ---------- parking ----------
const rich = () => todo({
  why: 'so the March trip is safe', due: '2026-03-20', hard: true, link: 'https://example.test/passport',
  date: '2026-03-10', time: '10:00', steps: [{ t: 'Find the old passport', min: 5, done: true, doneOn: '2026-03-01' }, { t: 'Fill in the form', min: 20 }],
});
const kept = t => ({ why: t.why, due: t.due, hard: t.hard, link: t.link, date: t.date, time: t.time, created: t.created, steps: t.steps.map(s => [s.t, s.done]) });

for (const [name, park] of [
  ['the Park button', app => app.tap('park', { id: 'a1' })],
  ['the "Parked" kind chip', app => app.tap('rekind', { id: 'a1', k: 'park' })],
]) {
  test(`park with ${name}, reload, un-park: nothing is lost`, () => {
    const first = boot({ saved: { items: [rich()] } });
    const before = kept(first.state().items[0]);
    park(first);
    assert.strictEqual(first.state().items[0].kind, 'park');
    const again = boot({ saved: first.state() }); // closing and reopening the app
    again.tap('unpark', { id: 'a1' });
    const t = again.state().items[0];
    assert.strictEqual(t.kind, 'todo');
    assert.deepStrictEqual(kept(t), before);
  });
}

test('un-parking drops dates that have already passed', () => {
  const app = boot({ saved: { items: [{ id: 'a1', kind: 'park', title: 'Old thing', due: '2026-02-01', date: '2026-02-01', time: '10:00', steps: [{ t: 'Do it', min: 5 }] }] } });
  app.tap('unpark', { id: 'a1' });
  const t = app.state().items[0];
  assert.deepStrictEqual([t.due, t.date, t.time], [null, null, null]);
});

// ---------- why today ----------
const due = extra => todo({ due: '2026-03-06', ...extra });
test('the Today card says why, from what was really said', () => {
  const app = boot({ saved: { items: [due({ why: 'so the March trip is safe' })] } });
  assert.match(app.html(), /Due Fri · So the March trip is safe/);
});
test('with nothing to go on, the card makes no reason up', () => {
  const app = boot({ saved: { items: [todo()] } });
  assert.doesNotMatch(app.html(), /class="[^"]*because/);
});

// ---------- not now ----------
const why = (app, r) => app.tap('why', { id: 'a1', r });
test('"Not sure how" can add a find-out step, with the answer remembered', () => {
  const app = boot({ saved: { items: [todo()] } });
  why(app, 'how');
  assert.match(app.sheet(), /find out how/);
  app.tap('findout', { id: 'a1' });
  const steps = app.state().items[0].steps;
  assert.strictEqual(steps[0].t, 'Find out how to: Find the old passport');
  assert.deepStrictEqual(steps[1].block, { r: 'how', on: TODAY });
});
test('"No energy" offers something else and sets this one aside', () => {
  const other = { id: 'b2', kind: 'todo', title: 'Water plants', created: '2026-02-25', steps: [{ t: 'Fill the jug', min: 3 }] };
  const app = boot({ saved: { items: [due(), other] } });
  why(app, 'energy');
  app.tap('tiny', { id: 'a1' });
  assert.match(app.sheet(), /Fill the jug/);
  assert.ok(app.state().items[0].later > NOW);
  assert.match(app.html(), /<h1>Fill the jug/);
});
test('a reminder put off for an hour leaves the card', () => {
  const app = boot({ saved: { items: [todo({ date: TODAY, time: '09:00' })] } });
  app.tap('laterh', { id: 'a1', h: '1' });
  assert.doesNotMatch(app.html(), /<h1>Find the old passport/);
});
test('"Dreading it" is remembered and offers the gentle start next time, for two weeks', () => {
  const app = boot({ saved: { items: [todo()] } });
  why(app, 'dread');
  assert.match(boot({ saved: app.state() }).html(), /Last time it felt heavy/);
  const old = app.state(); old.items[0].steps[0].block.on = '2026-02-01';
  assert.doesNotMatch(boot({ saved: old }).html(), /Last time/);
});

// ---------- low day ----------
const goal = (id, t, min, extra = {}) => ({ id, kind: 'todo', title: t, created: '2026-02-20', steps: [{ t, min }], ...extra });
const three = () => [goal('g1', 'Write the report', 25), goal('g2', 'Call the bank', 5), goal('g3', 'Water plants', 10)];
const todays = app => Array.from(app.NP.planDay(TODAY).plan, p => p.title);

test('a low day holds one gentle piece, and switching back restores the day', () => {
  const app = boot({ saved: { items: three() } });
  assert.strictEqual(todays(app).length, 3);
  app.tap('lowday');
  assert.deepStrictEqual(todays(app), ['Water plants']);
  assert.match(app.html(), /Low day · Today: 1 piece/);
  assert.strictEqual(boot({ saved: app.state() }).NP.state.today.low, true, 'still a low day after reopening');
  app.tap('lowday');
  assert.strictEqual(todays(app).length, 3);
});

test('a low day never hides what is due', () => {
  const app = boot({ saved: { items: [...three(), goal('g4', 'Pay the fine', 15, { due: TODAY })] } });
  app.tap('lowday');
  assert.deepStrictEqual(todays(app), ['Pay the fine']);
});

// ---------- your own words ----------
const words = 'remind me to reply to Sam at 6';
test('your own words are kept with what they became, through reload and parking', async () => {
  const app = boot();
  await say(app, words);
  const id = app.state().items[0].id;
  app.tap('park', { id });
  const again = boot({ saved: app.state() });
  again.tap('unpark', { id });
  const s = again.state();
  assert.deepStrictEqual(s.notes.map(n => n.text), [words]);
  assert.strictEqual(s.items[0].src, s.notes[0].id);
});

test('one ramble is kept once for everything in it', async () => {
  const app = boot();
  const ramble = 'renew passport, water the plants, book the dentist';
  await say(app, ramble);
  app.tap('accept');
  const s = app.state();
  assert.strictEqual(s.items.length, 3);
  assert.deepStrictEqual(s.notes.map(n => n.text), [ramble]);
  assert.ok(s.items.every(i => i.src === s.notes[0].id));
});

test('deleting words removes them from the daily backups too', async () => {
  const app = boot();
  await say(app, words);
  const note = app.state().notes[0];
  app.store.set('neuroplan.backups', JSON.stringify([{ day: '2026-03-01', n: 1, state: app.state() }]));
  app.tap('forget', { id: note.id });
  assert.deepStrictEqual(app.state().notes, []);
  assert.doesNotMatch(app.store.get('neuroplan.backups'), new RegExp(`"text":"${words}"`));
});

test('words go once nothing that came from them is left', async () => {
  const app = boot();
  await say(app, words);
  app.tap('del', { id: app.state().items[0].id });
  assert.deepStrictEqual(boot({ saved: app.state() }).state().notes, []);
});

// Data exactly as v1.16 saved it: no step ids, no history.
const oldData = () => ({ items: [{ id: 'tax', kind: 'todo', title: 'Tax return', created: TODAY, due: null, skips: 1, snooze: null,
  steps: [{ t: 'Find papers', min: 5, wait: 0, done: true, where: 'home', took: 7, doneOn: '2026-03-01' }, { t: 'Fill in income', min: 10, wait: 0, done: false, where: 'computer', spent: 4, pickup: 'page 2' }] },
  { id: 'gym', kind: 'habit', title: 'Gym', created: TODAY, log: {}, days: [] }] });
const stepsOf = a => a.state().items.find(i => i.id === 'tax').steps;
const events = a => a.state().events.map(e => e.type);

test('data from the old version loses nothing and gains step ids that stay', () => {
  const a = boot({ saved: oldData() });
  const [first, second] = stepsOf(a);
  assert.ok(first.id && second.id && first.id !== second.id);
  const { id: i1, ...f } = first, { id: i2, ...s } = second;
  assert.deepStrictEqual([f, s], oldData().items[0].steps);
  assert.deepStrictEqual(a.state().events, []);
  const again = boot({ raw: a.store.get(KEY) });
  assert.deepStrictEqual(stepsOf(again).map(x => x.id), [i1, i2]);
});

test('ticking a step off is remembered, and Undo forgets it', () => {
  const a = boot({ saved: oldData() });
  a.tap('tdone', { id: 'tax' });
  const [e] = a.state().events;
  assert.deepStrictEqual([e.type, e.taskId, e.stepId, e.planned, e.where], ['done', 'tax', stepsOf(a)[1].id, 10, 'computer']);
  a.tap('close'); a.tap('undo'); // closing the card brings up the Undo bar
  assert.deepStrictEqual(a.state().events, []);
});

test('un-ticking a step or a habit takes it out of the history', () => {
  const a = boot({ saved: oldData() });
  a.tap('step', { id: 'tax', i: '1' }); a.tap('habit', { id: 'gym' });
  assert.deepStrictEqual(events(a), ['done', 'done']);
  a.tap('step', { id: 'tax', i: '1' }); a.tap('habit', { id: 'gym' });
  assert.deepStrictEqual(events(a), []);
});

test('every "Not now" answer is kept, not only the last one', () => {
  const a = boot({ saved: oldData() });
  a.tap('why', { id: 'tax', r: 'dread' }); a.tap('why', { id: 'tax', r: 'energy' }); a.tap('notnow', { id: 'tax' });
  assert.deepStrictEqual(a.state().events.map(e => e.reason || e.type), ['dread', 'energy', 'notnow']);
});

test('history holds no words, drops junk and stays capped', () => {
  const junk = [null, { type: 'x', taskId: 'tax', at: 1 }, { type: 'done', taskId: '<img>', at: 1 }];
  const many = Array.from({ length: 1100 }, (_, i) => ({ type: 'done', taskId: 'tax', at: i + 1, title: 'secret', minutes: 9999 }));
  const list = boot({ saved: { ...oldData(), events: [...junk, ...many] } }).state().events;
  assert.strictEqual(list.length, 1000);
  assert.deepStrictEqual(list[0], { at: 101, type: 'done', taskId: 'tax', minutes: 600 });
});

test('daily backups leave the history out, and going back a day trims it', () => {
  const at = d => new Date(2026, 2, d, 8).getTime();
  const events = [{ type: 'done', taskId: 'tax', at: at(1) }, { type: 'done', taskId: 'tax', at: at(2) }];
  const a = boot({ saved: { ...oldData(), events } });
  const [backup] = JSON.parse(a.store.get('neuroplan.backups'));
  assert.strictEqual(backup.state.events, undefined);
  a.tap('restore', { i: '0' });
  assert.deepStrictEqual(a.state().events.map(e => e.at), [at(1)]);
});

// ---------- strategy: help that has worked moves to the front ----------
const HOUR = 3600e3;
const worked = (way, n, hoursLater = 1) => Array.from({ length: n }, (_, i) => [
  { type: 'tried', way, taskId: `old${i}${way}`, at: NOW - 100 * HOUR },
  { type: 'done', taskId: `old${i}${way}`, at: NOW - (100 - hoursLater) * HOUR },
]).flat();
const offered = (events, reason = 'dread') => {
  const app = boot({ saved: { items: [todo()], events } });
  why(app, reason);
  return [...app.sheet().matchAll(/data-way="(\w+)"/g)].map(m => m[1]);
};

test('with no history the help comes in its usual order', () => {
  assert.deepStrictEqual(offered([]), ['look', 'prep']);
  assert.deepStrictEqual(offered([], 'boring'), ['clock', 'music', 'place']);
});

test('help that worked twice comes first and says so', () => {
  assert.deepStrictEqual(offered(worked('prep', 2)), ['prep', 'look']);
  const app = boot({ saved: { items: [todo()], events: worked('prep', 2) } });
  why(app, 'dread');
  assert.match(app.sheet(), /get-ready step · helped before/);
  assert.match(boot({ saved: app.state() }).html(), /Last time it felt heavy\.[^]*data-a="prep"[^]*get-ready step/);
});

test('once, or too long afterwards, is not enough to change the order', () => {
  assert.deepStrictEqual(offered(worked('prep', 1)), ['look', 'prep']);
  assert.deepStrictEqual(offered(worked('prep', 3, 72)), ['look', 'prep']);
});

test('tapping a kind of help is remembered, and Undo forgets it', () => {
  const app = boot({ saved: { items: [todo()] } });
  why(app, 'how');
  app.tap('findout', { id: 'a1', way: 'findout' });
  assert.deepStrictEqual(app.state().events.map(e => [e.type, e.way || e.reason]), [['reason', 'how'], ['tried', 'findout']]);
  app.tap('undo');
  assert.deepStrictEqual(app.state().events.map(e => e.type), ['reason']);
});

// ---------- context: the next appointment is respected ----------
const dentist = time => ({ id: 'ev', kind: 'event', title: 'Dentist', created: TODAY, date: TODAY, time, dur: 30 });
const report = min => ({ id: 'r1', kind: 'todo', title: 'Report', created: TODAY, steps: [{ t: 'Write the report', min }] });
const dayWith = (time, min) => boot({ saved: { items: [report(min), dentist(time)] } }); // the clock says 9:00

test('a step that fits before the next appointment says so', () => {
  assert.match(dayWith('09:40', 20).html(), /Dentist at 9:40 am, in 40 min\. This fits\./);
});

test('a step that does not fit offers something short', () => {
  assert.match(dayWith('09:40', 45).html(), /may not fit[^]*data-a="quick"/);
});

test('an appointment hours away is not mentioned', () => {
  assert.doesNotMatch(dayWith('14:00', 45).html(), /in \d+ min\./);
});

test('"I have some time" never runs into the next appointment', () => {
  const a = dayWith('09:25', 45);
  a.tap('quick'); assert.match(a.sheet(), /Dentist in 25 min/);
  a.tap('qgo', { n: '30' }); assert.match(a.sheet(), /about 15 minutes/);
});
