// Keeps the layers in docs/ARCHITECTURE.md true. A failure here means a module
// is reaching somewhere it shouldn't.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..'), SRC = path.join(ROOT, 'src');
const files = (function walk(d) {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []);
})(SRC);
const name = f => path.relative(SRC, f).replace(/\\/g, '/');
const layerOf = f => name(f).includes('/') ? name(f).split('/')[0] : 'main';
const read = f => fs.readFileSync(f, 'utf8');
const importsOf = f => [...read(f).matchAll(/^import (?:\{[^}]*\} from )?'([^']+)';/gm)].map(m => path.resolve(path.dirname(f), m[1]));

// Who each layer may import from. Everything may also import from itself.
const ENGINE = ['core', 'domain', 'storage'];
const ALLOWED = {
  core: [],
  platform: ['core'],
  domain: ['core'],
  storage: ['core', 'domain'],
  learning: [...ENGINE],
  planning: [...ENGINE, 'learning'],
  understanding: [...ENGINE, 'planning'],
  strategy: [...ENGINE, 'learning'],
  context: ['core', 'domain'], // pure: the data is handed to it
  action: [...ENGINE, 'learning', 'planning'],
  ui: [...ENGINE, 'learning', 'planning', 'understanding', 'strategy', 'context', 'action', 'platform', 'app'],
  app: [...ENGINE, 'learning', 'planning', 'understanding', 'strategy', 'context', 'action', 'platform', 'ui'],
  main: ['storage', 'platform', 'ui', 'app', 'action'],
};
const SCREENLESS = ['core', 'domain', 'storage', 'learning', 'planning', 'understanding', 'strategy', 'context', 'action'];

test('each layer only imports from the layers it is allowed to', () => {
  const bad = [];
  for (const f of files) for (const to of importsOf(f)) {
    const a = layerOf(f), b = layerOf(to);
    if (a !== b && !ALLOWED[a].includes(b)) bad.push(`${name(f)} -> ${name(to)}`);
  }
  assert.deepStrictEqual(bad, []);
});

test('the engines never touch the screen', () => {
  const bad = files.filter(f => SCREENLESS.includes(layerOf(f)) && /\bdocument\.|\$\(|innerHTML|\balert\(|\bconfirm\(/.test(read(f))).map(name);
  assert.deepStrictEqual(bad, []);
});

test('only the AI client talks to the network', () => {
  const bad = files.filter(f => /\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon/.test(read(f))).map(name);
  assert.deepStrictEqual(bad, ['understanding/ai-client.js']);
});

test('no module grows too big', () => {
  const bad = files.filter(f => read(f).split('\n').length > 160).map(name);
  assert.deepStrictEqual(bad, []);
});

test('the offline cache lists every file the app needs', () => {
  const sw = read(path.join(ROOT, 'sw.js'));
  const missing = files.map(f => `./src/${name(f)}`).filter(p => !sw.includes(`'${p}'`));
  assert.deepStrictEqual(missing, []);
});

// A forgotten import only fails when that exact button is tapped, so check them all here.
test('every module imports what it uses, and never assigns to an import', async () => {
  const { refs } = await import('../scripts/lex.mjs');
  const owner = new Map();
  for (const f of files) {
    for (const m of read(f).matchAll(/^export (?:async )?(?:function|const|let) ([\w$]+)/gm)) owner.set(m[1], f);
    for (const m of read(f).matchAll(/^export \{([^}]*)\}/gm)) m[1].split(',').forEach(n => owner.set(n.trim(), f));
  }
  const bad = [];
  for (const f of files) {
    if (name(f).startsWith('platform/android/')) continue; // classic scripts, no imports
    const imported = new Set([...read(f).matchAll(/^import \{([^}]*)\}/gm)].flatMap(m => m[1].split(',').map(x => x.trim())));
    const body = read(f).replace(/^import .*$/gm, '');
    // a local variable may reuse a name: skip anything this file declares itself
    const local = n => new RegExp(`(\\b(const|let|var|function)\\s+|\\b(const|let)\\b[^\\n;]*,\\s*)${n.replace('$', '\\$')}\\b`).test(body);
    for (const r of refs(body)) {
      if (!owner.has(r.name) || owner.get(r.name) === f || local(r.name)) continue;
      if (!imported.has(r.name)) bad.push(`${name(f)}: ${r.name} not imported`);
      else if (r.write) bad.push(`${name(f)}: assigns to imported ${r.name}`);
    }
  }
  assert.deepStrictEqual([...new Set(bad)], []);
});
