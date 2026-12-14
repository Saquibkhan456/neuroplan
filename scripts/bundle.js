// Joins src/ into one script, in the order the browser would run the modules, so tests can
// start the whole app synchronously inside a stand-in page. Names are unique across modules.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const SRC = path.join(__dirname, '..', 'src');
const IMPORT = /^import (?:\{[^}]*\} from )?'([^']+)';\r?\n/gm;

function bundle(entry = path.join(SRC, 'main.js')) {
  const seen = new Set(), parts = [];
  (function visit(file) {
    if (seen.has(file)) return;
    seen.add(file);
    const code = fs.readFileSync(file, 'utf8');
    for (const m of code.matchAll(IMPORT)) visit(path.resolve(path.dirname(file), m[1]));
    parts.push(code.replace(IMPORT, '').replace(/^export \{[^}]*\};?/gm, '').replace(/^export /gm, ''));
  })(entry);
  return `(() => {\n'use strict';\n${parts.join('\n')}\n})();`;
}
module.exports = { bundle, SRC };
