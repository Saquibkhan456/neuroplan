// Tiny JavaScript scanner used by the architecture tests: which names a file uses or assigns,
// ignoring strings, comments and regular expressions.
export function scan(src) {
  const ids = []; const stack = []; let i = 0, last = '';
  const n = src.length;
  const depth = () => stack.length;
  const commas = []; // depth-0 commas
  const comments = [];
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { const a = i; while (i < n && src[i] !== '\n') i++; comments.push([a, i]); continue; }
    if (c === '/' && d === '*') { const a = i; i = src.indexOf('*/', i + 2) + 2; comments.push([a, i]); continue; }
    if (c === '"' || c === "'") { i++; while (i < n && src[i] !== c) { if (src[i] === '\\') i++; i++; } i++; last = 'v'; continue; }
    if (c === '`' || (c === '}' && stack[stack.length - 1] === '${')) {
      if (c === '}') stack.pop();
      i++;
      while (i < n) {
        if (src[i] === '\\') { i += 2; continue; }
        if (src[i] === '`') { i++; last = 'v'; break; }
        if (src[i] === '$' && src[i + 1] === '{') { stack.push('${'); i += 2; last = '('; break; }
        i++;
      }
      continue;
    }
    if (c === '/' && !/^(v|\)|\]|id)$/.test(last)) { i++; let cls = false; while (i < n && (cls || src[i] !== '/')) { if (src[i] === '\\') i++; else if (src[i] === '[') cls = true; else if (src[i] === ']') cls = false; i++; } i++; while (/[a-z]/.test(src[i] || '')) i++; last = 'v'; continue; }
    if (/[A-Za-z_$]/.test(c)) {
      let j = i; while (j < n && /[\w$]/.test(src[j])) j++;
      const name = src.slice(i, j);
      ids.push({ name, pos: i, end: j, depth: depth() });
      last = /^(return|typeof|case|of|in|delete|void|else|do|await|yield|new|throw)$/.test(name) ? 'kw' : 'id';
      i = j; continue;
    }
    if (/\d/.test(c)) { while (/[\w.]/.test(src[i] || '')) i++; last = 'v'; continue; }
    if (c === '{' || c === '(' || c === '[') stack.push(c);
    else if (c === '}' || c === ')' || c === ']') stack.pop();
    else if (c === ',' && !stack.length) commas.push(i);
    if (!/\s/.test(c)) last = c;
    i++;
  }
  return { ids, commas, comments, open: stack.length };
}
// identifier occurrences that read or write a binding (not a property name or object key)
export function refs(src) {
  const { ids, comments } = scan(src), out = [];
  for (const [a, b] of comments) src = src.slice(0, a) + src.slice(a, b).replace(/[^\n]/g, ' ') + src.slice(b);
  for (const t of ids) {
    let a = t.pos - 1; while (a >= 0 && /\s/.test(src[a])) a--;
    if (src[a] === '.' && src[a - 1] !== '.') continue;
    let b = t.end; while (/\s/.test(src[b] || '')) b++;
    if (src[b] === ':' && (src[a] === '{' || src[a] === ',')) continue;
    const nx = src.slice(b, b + 3), pv = src.slice(Math.max(0, a - 1), a + 1);
    const write = /^(=(?![=>])|\+=|-=|\*=|\+\+|--|\|\|=|&&=|\?\?=)/.test(nx) || pv === '++' || pv === '--';
    const decl = /(^|[^\w$.])(const|let|var)\s$/.test(src.slice(Math.max(0, t.pos - 7), t.pos));
    out.push({ name: t.name, write: write && !decl });
  }
  return out;
}
