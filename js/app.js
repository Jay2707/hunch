import { readSource, checkText } from './check.js';
import { createCords } from './cords.js';
import { createRope, WORD, WORD_WIDTH, TICK } from './rope.js';
import { SAMPLES, KINDS } from './samples.js';
import { readFile } from './files.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.flat().filter(k => k != null && k !== '')); return n; };
const calm = matchMedia('(prefers-reduced-motion: reduce)'), wide = matchMedia('(min-width: 861px)');
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// ---------- what we are checking ----------

let docs = [], index = null, ai = '', claims = [], now = -1, took = 0, past = [];
const kept = new Set(), heard = new Map(); // heard: what the second reader said, by pair
const open = c => (c.verdict === 'clash' || c.verdict === 'missing') && !kept.has(c.text);
const problems = () => claims.map((c, i) => i).filter(i => open(claims[i]));

function run() {
  const ready = !!ai.trim() && !!index;
  $('check').classList.toggle('done', ready);
  if (ready) { const t = performance.now(); claims = checkText(ai, index, heard); took = performance.now() - t; askSecond(); } else claims = [];
  for (const [id, on] of [['ai', !ready], ['marked', ready], ['edit', ready], ['open', !ready], ['tools', ready], ['src', !docs.length], ['lines', !!docs.length]]) $(id).hidden = !on;
  if (!ready) now = -1;
}

const span = (text, marks, tag = 'mark') => {
  const out = []; let at = 0;
  for (const m of marks) if (m.end > m.start && m.start >= at) { out.push(text.slice(at, m.start), el(tag, {}, text.slice(m.start, m.end))); at = m.end; }
  return [...out, text.slice(at)];
};

function showText(fixed = -1) {
  const kids = []; let at = 0;
  claims.forEach((c, i) => {
    kids.push(ai.slice(at, c.start)); at = c.end;
    const bad = open(c), s = el('span', { className: `s ${bad || c.verdict === 'skip' ? c.verdict : 'ok'}${i === now ? ' now' : ''}${i === fixed ? ' fixed' : ''}` }, bad ? span(c.text, c.marks) : c.text);
    s.dataset.i = i;
    if (bad) { s.tabIndex = 0; s.setAttribute('role', 'button'); s.setAttribute('aria-label', `${c.verdict === 'clash' ? 'Does not match the source' : 'Not in the source'}: ${c.text}`); }
    kids.push(s);
  });
  $('marked').replaceChildren(...kids, ai.slice(at));
}

function showSource() {
  $('lines').replaceChildren(...docs.flatMap((d, k) => {
    const body = []; let at = 0;
    index.lines.forEach((l, i) => { if (l.doc !== k) return; const s = el('span', { className: 'l' }, l.text); s.dataset.l = i; body.push(d.text.slice(at, l.start), s); at = l.end; });
    const out = el('button', { type: 'button', className: 'btn quiet', textContent: 'Remove' });
    out.onclick = () => { docs.splice(k, 1); sourceChanged(); };
    out.setAttribute('aria-label', `Remove ${d.name}`);
    return [el('div', { className: 'file' }, el('span', { textContent: d.name }), out), el('div', { className: 'doc' }, ...body, d.text.slice(at))];
  }));
}

const line = i => $('lines').querySelector(`[data-l="${i}"]`);
const quote = c => { const l = index.lines[c.lines[0]]; return l && { text: l.text, from: docs[l.doc].name + (l.page ? `, page ${l.page}` : '') }; };

/** What to say about a sentence, in one line. */
function say(c) {
  const b = t => el('b', { textContent: t.replace(/['’]$/, '') }), s = t => el('s', { textContent: t.replace(/['’]$/, '') });
  const m = c.marks[0];
  if (c.verdict === 'ok' && c.worked.length) return ['The source does not give ', b(c.worked[0].said), ', but the sum is right: ', c.worked[0].how, '.'];
  if (!open(c)) return c.verdict === 'skip' ? ['There is nothing to check in this line.'] : c.verdict === 'ok' ? ['The source backs this.'] : ['You chose to leave this as it is.'];
  if (c.verdict === 'missing') return m ? ['The source never mentions ', b(m.said), '.'] : ['Nothing in the source says this.'];
  if (!m) return ['The source seems to say something else.'];
  if (m.how) return [m.how, ' is ', b(m.source), ', not ', s(m.said), '.'];
  if (m.why === 'not') return ['The source says ', b(m.source), ', the opposite of this.'];
  return ['The source says ', b(m.source), ', not ', s(m.said), '.', c.marks[1]?.source ? ` And ${c.marks[1].source}, not ${c.marks[1].said}.` : ''];
}

function showFix() {
  const box = $('fix'), c = claims[now], left = problems();
  box.hidden = !claims.length || !c;
  if (box.hidden) return box.replaceChildren();
  const btn = (text, does, look = 'plain') => { const b = el('button', { type: 'button', className: 'btn ' + look, textContent: text }); b.onclick = does; return b; };
  const q = quote(c), bad = open(c), byHand = bad && !c.fix && c.verdict === 'clash', at = left.indexOf(now);
  const step = d => { const p = problems(); if (p.length) pick(p[(at < 0 ? (d > 0 ? 0 : p.length - 1) : at + d + p.length) % p.length]); };
  const arrow = (t, d, label) => { const b = btn(t, () => step(d), 'quiet'); b.setAttribute('aria-label', label); return b; };
  box.replaceChildren(
    el('p', { className: 'say' }, ...say(c)),
    q && !(c.verdict === 'missing' && bad) ? el('blockquote', {}, `“${q.text}” `, el('cite', { textContent: q.from })) : q ? el('blockquote', {}, `Closest line: “${q.text}” `, el('cite', { textContent: q.from })) : '',
    el('div', { className: 'acts' },
      bad && c.fix ? btn(c.marks.length === 1 && c.marks[0].source.length < 22 && !c.marks[0].swap ? `Change to ${c.marks[0].source.replace(/['’]$/, '')}` : 'Use the source’s version', () => replace(now, c.fix), '') : '',
      bad && !c.fix && !byHand ? btn('Take it out', () => replace(now, ''), '') : '',
      c.verdict !== 'skip' ? btn('Edit', () => editOne(now), byHand ? '' : 'plain') : '',
      byHand ? btn('Take it out', () => replace(now, '')) : '',
      bad ? btn('Leave it', () => { kept.add(c.text); next(now); }) : '',
      left.length ? el('span', { className: 'nav' }, arrow('←', -1, 'Previous problem'), at >= 0 ? `${at + 1} of ${left.length}` : plural(left.length, 'problem', 'problems'), arrow('→', 1, 'Next problem')) : ''));
}

function showVerdict() {
  const n = problems().length, clash = claims.filter(c => c.verdict === 'clash' && open(c)).length, all = claims.filter(c => c.verdict !== 'skip').length, fixes = claims.filter(c => open(c) && c.fix).length;
  const head = claims.length ? (!all ? 'There is nothing here to check.' : n ? `${plural(n, 'sentence doesn’t', 'sentences don’t')} hold.` : 'Every sentence holds.')
    : ai.trim() ? 'Now add the source.' : docs.length ? 'Now paste what the AI wrote.' : 'Paste the text. Add the source.';
  if ($('verdict').textContent !== head) $('verdict').textContent = head;
  $('tally').replaceChildren(...(claims.length && all ? [`Checked ${plural(all, 'sentence', 'sentences')} in ${Math.max(1, Math.round(took))} ms. `, el('i', { textContent: `${all - n} backed` }), clash ? ', ' : '', clash ? el('i', { className: 'clash', textContent: `${clash} don’t match` }) : '', n - clash ? ', ' : '', n - clash ? el('i', { className: 'missing', textContent: `${n - clash} not in the source` }) : '', '.', n ? '' : ' Give it one last read all the same.'] : []));
  $('fix-all').hidden = fixes < 2; $('fix-all').textContent = `Fix ${fixes} from the source`;
  $('undo').hidden = !past.length;
  document.title = claims.length && n ? `${n} to fix, Hunch` : 'Hunch: check what AI wrote before you send it';
}

/** Redraw everything after a change. */
function render(fixed) { showText(fixed); showFix(); showVerdict(); tie(); }

function pick(i, quiet) {
  now = i;
  for (const s of $('marked').querySelectorAll('.s')) s.classList.toggle('now', +s.dataset.i === i);
  showFix();
  const c = claims[i], s = $('marked').querySelector(`[data-i="${i}"]`);
  for (const l of $('lines').querySelectorAll('.now')) { l.classList.remove('now'); l.textContent = index.lines[l.dataset.l].text; }
  c?.lines.forEach((k, n) => {
    const l = line(k); if (!l) return;
    if (n === 0 || c.verdict === 'ok') l.classList.add('now');
    const t = index.lines[k].text, at = n === 0 && open(c) ? c.marks.filter(m => m.source).map(m => t.indexOf(m.source)) : [];
    l.replaceChildren(...span(t, at.map((a, j) => ({ start: a, end: a < 0 ? -1 : a + c.marks.filter(m => m.source)[j].source.length })).sort((x, y) => x.start - y.start)));
    if (n === 0) scrollInto($('lines'), l);
  });
  if (!quiet && s) scrollInto($('marked'), s);
  cords.pluck(i); tie();
}
function scrollInto(box, n) {
  const a = box.getBoundingClientRect(), b = n.getBoundingClientRect();
  if (box.scrollHeight > box.clientHeight + 4) { if (b.top < a.top + 20 || b.bottom > a.bottom - 20) box.scrollBy({ top: b.top - a.top - a.height / 3, behavior: calm.matches ? 'auto' : 'smooth' }); }
  else if (!wide.matches && box === $('marked') && (b.top < 80 || b.bottom > innerHeight - 260)) scrollBy({ top: b.top - innerHeight * 0.25, behavior: calm.matches ? 'auto' : 'smooth' });
}
/** Go to the first problem after sentence i, or say we are done. */
function next(i, fixed) { const p = problems(); now = p.length ? p.find(k => k >= i) ?? p[0] : -1; render(fixed); if (now >= 0) pick(now); else showDone(); }
const showDone = () => { for (const l of $('lines').querySelectorAll('.now')) { l.classList.remove('now'); l.textContent = index.lines[l.dataset.l].text; } $('copy').focus({ preventScroll: true }); };

const remember = () => { past.push(ai); if (past.length > 100) past.shift(); };
function replace(i, text) {
  const c = claims[i];
  remember();
  let a = c.start, b = c.end;
  if (!text) { while (/[ \t]/.test(ai[b] || '')) b++; if (!ai[b] || ai[b] === '\n') while (/[ \t]/.test(ai[a - 1] || '')) a--; }
  ai = ai.slice(0, a) + text + ai.slice(b);
  run(); next(text ? i + 1 : i, text ? i : -1);
}
function editOne(i) {
  const s = $('marked').querySelector(`[data-i="${i}"]`), was = claims[i].text;
  s.textContent = was; s.contentEditable = 'plaintext-only'; if (s.contentEditable !== 'plaintext-only') s.contentEditable = 'true';
  s.focus(); getSelection().selectAllChildren(s); getSelection().collapseToEnd();
  let done = false;
  const end = save => { if (done) return; done = true; const t = s.textContent.replace(/\s+/g, ' ').trim(); s.removeAttribute('contenteditable'); if (save && t !== was) replace(i, t); else render(); };
  s.onblur = () => end(true);
  s.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); end(true); } if (e.key === 'Escape') end(false); };
}

function check(first) {
  run();
  if (claims.length && first) now = problems()[0] ?? -1;
  if (now >= claims.length) now = -1;
  render(); if (now >= 0) pick(now, true);
}
function sourceChanged() {
  index = docs.length ? readSource(docs) : null;
  run(); showSource(); check(true);
  if (docs.length && !ai.trim()) $('ai').focus({ preventScroll: true });
}

// ---------- the second reader ----------

let reader = null, job = 0, wants = false;
const note = text => { $('second-note').textContent = text; };
const pairKey = p => p.join('\n');
/** Send it every sentence it has not read yet. Its answers are kept, so an edit only costs the edited sentence. */
function askSecond() {
  if (!wants) return;
  const todo = claims.filter(c => c.pair && !heard.has(pairKey(c.pair))).map(c => c.pair);
  if (!todo.length) { if (claims.length) note(`Read all ${claims.filter(c => c.pair).length} sentences on your device.`); return; }
  if (!reader) {
    reader = new Worker(new URL('reader.js', import.meta.url), { type: 'module' });
    reader.onerror = () => stopSecond('It could not start in this browser. The instant check still works.');
    reader.onmessage = ({ data: d }) => {
      if (d.error) return stopSecond(d.error);
      if (d.loading !== undefined) return note(d.loading < 1 ? `Loading, ${Math.round(d.loading * 100)}%` : 'Almost ready');
      const p = reader.jobs.get(d.job)[d.i]; heard.set(pairKey(p), d.out);
      if (d.job !== job) return;
      note(`Reading sentence ${d.i + 1} of ${d.of}`);
      if (d.i + 1 === d.of) { const had = now, before = problems().length; claims = checkText(ai, index, heard); now = had >= 0 && open(claims[had]) ? had : problems()[0] ?? -1; render(); if (now >= 0) pick(now, true); const by = problems().length - before; note(`Read ${plural(d.of, 'sentence', 'sentences')} on your device. ${by > 0 ? `Found ${by} more to look at.` : by < 0 ? `Cleared ${-by}.` : 'It agrees with the instant check.'}`); }
    };
    reader.jobs = new Map();
  }
  reader.jobs.set(++job, todo); reader.postMessage({ job, pairs: todo });
}
function stopSecond(why) { reader?.terminate(); reader = null; wants = $('second').checked = false; note(why); }
$('second').onchange = () => { wants = $('second').checked; if (wants) { note(index && ai.trim() ? 'Loading' : 'On. It reads along as soon as both texts are in.'); askSecond(); } else { note('Off. Only the instant check is used.'); heard.clear(); if (claims.length) check(true); } };

// ---------- cords between the two texts ----------

const cords = createCords($('cords'));
let shown = '';
function tie() {
  if (!wide.matches || !claims.length) { cords.set([]); shown = ''; return; }
  const box = $('panes').getBoundingClientRect(), left = $('marked').getBoundingClientRect(), right = $('lines').getBoundingClientRect();
  cords.size(box.width, box.height, Math.min(devicePixelRatio, 2));
  const fresh = shown !== docs.map(d => d.name).join(); shown = docs.map(d => d.name).join();
  const x1 = $('said').getBoundingClientRect().right - box.left, x2 = $('source').getBoundingClientRect().left - box.left, items = [];
  for (const s of $('marked').querySelectorAll('.s')) {
    const i = +s.dataset.i, c = claims[i];
    if (c.verdict === 'skip') continue;
    const r = s.getClientRects()[0], y = r.top + r.height / 2;
    if (y < left.top - 4 || y > left.bottom + 4) continue;
    const kind = open(c) ? c.verdict : 'ok', l = c.lines.length && !(kind === 'missing') ? line(c.lines[0]) : null, lr = l?.getClientRects()[0];
    const ly = lr && lr.top + lr.height / 2, off = lr && (ly < right.top || ly > right.bottom);
    items.push({ id: i, kind: kind === 'ok' && !lr ? 'missing' : kind, now: i === now, from: [x1, y - box.top], to: lr ? [x2, Math.min(right.bottom - 12, Math.max(right.top + 12, ly)) - box.top] : null, wait: fresh && !calm.matches ? 120 + items.length * 90 : 0, ...(off && i !== now ? { fade: 0.12 } : {}) });
  }
  // Two sentences on one line of text share a height: move their rings apart.
  items.sort((a, b) => a.from[1] - b.from[1]).forEach((it, k) => { if (k && it.from[1] < items[k - 1].from[1] + 15) it.from[1] = items[k - 1].from[1] + 15; });
  cords.set(items);
}

// ---------- the big rope ----------

const rope = (() => { try { return createRope($('rope-back'), $('rope-front')); } catch { return null; } })();
let head = 0, long = 0, heads = [], raf = 0, began = 0, mouse = [0, 0, 0, 0];
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

function layRope() {
  if (!rope) return;
  const place = n => { const r = n.getBoundingClientRect(); return { x: r.left, y: r.top + scrollY, w: r.width, h: r.height, r: r.right, b: r.bottom + scrollY }; };
  const W = document.documentElement.clientWidth, big = wide.matches, w = place($('word')), k = w.w / WORD_WIDTH, y0 = w.b, kz = k * 1.05, rad = Math.max(5, k * 9.6);
  const word = WORD.map(([x, y, z]) => [w.x + x * k, y0 + y * k, z * kz]);
  const check = place($('check')), tool = place($('panes')), list = place($('kinds')), h2 = place($('catches-h')), good = place($('proof-h')), priv = place($('private')), t = place($('tick')), gap = big ? list.x * 0.46 : rad * 0.5;
  const kt = Math.min(t.w / 330, t.h / 330), tick = TICK.map(([x, y, z]) => [t.x + x * kt, t.b + y * kt, z * kt]);
  const under = -40, R = big ? Math.min(W * 0.075, h2.h * 0.62) : W * 0.1, cx = W - (big ? list.x : 0) - R * 1.5, cy = big ? h2.y + h2.h * 0.55 : h2.y - 60;
  const loop = Array.from({ length: 9 }, (_, i) => { const a = -Math.PI / 2 + i / 7 * Math.PI * 2; return [cx + Math.cos(a) * R, cy + Math.sin(a) * R, i * 4]; });
  const points = [
    [-90, y0 - 26 * k, 0], [Math.min(-20, w.x - 220 * k), y0 - 4 * k, 0], ...(w.x > 120 ? [[w.x * 0.45, y0 + 8 * k, 0], [w.x - 34 * k, y0 - 4 * k, 0]] : []), ...word,
    [Math.max(w.x + (WORD_WIDTH + 60) * k, W - 60 * k), y0 - 26 * k, 0], [W + rad * 3, y0 - 6 * k, 0], [W + rad * 8, y0 + 120, 0], [W + rad * 4, check.y - 60, 0],
    // over the tool and out of the way of the work
    [W * 0.8, check.y + (big ? 26 : 6), 0], [W * 0.5, check.y + (big ? 44 : 24), 0], [W * 0.2, check.y + (big ? 30 : 10), 0], [-rad * 4, check.y + 90, 0], [-rad * 8, tool.y + tool.h / 2, 0], [-rad * 5, tool.b + 60, 0],
    [W * 0.18, tool.b + 150, 0], [W * 0.5, tool.b + 130, 0], ...loop,
    // down the right edge, across, down the left edge
    [W - gap, list.y + 40, 0], [W - gap, list.y + list.h * 0.5, 0], [W - gap, list.b - 80, 0], [W * 0.82, list.b + 70, 0], [W * 0.5, list.b + 84, 0], [W * 0.16, list.b + 96, 0], [gap, good.y - 60, 0], [gap, good.y + 200, 0], [gap, (good.y + priv.y) / 2, 0],
    [gap, priv.y - 80, 0], [W * 0.08, priv.y + 60, under], [W * 0.1, priv.y + priv.h * 0.5, under], [W * 0.05, priv.b - 90, under], [-rad * 5, priv.b + 40, 0], [-rad * 7, t.b - 200 * kt, 0],
    [W * 0.03, t.b - 40 * kt, 0], ...(big ? [[W * 0.24, t.b - 34 * kt, 0], [t.x - 120 * kt, t.b - 86 * kt, 0]] : []), ...tick,
  ];
  rope.setPath(points, rad);
  long = rope.line.find(p => p[0] > W + rad * 2)?.[3] ?? rope.length * 0.3;
  // For every height on the page: how far along the rope is by then.
  let top = -1e9; heads = [];
  for (const p of rope.line) if (p[3] >= long && p[1] > top) { top = p[1]; heads.push([top, p[3]]); }
  rope.resize(W, innerHeight, Math.min(devicePixelRatio, 1.75));
  if (calm.matches) head = goal();
  wake();
}
/** How far the rope's end should be for the current scroll position. */
function goal() {
  const y = scrollY + innerHeight * 0.74, room = document.documentElement.scrollHeight - innerHeight;
  if (scrollY > room - 4) return rope.length;
  if (scrollY < 4) return long;
  let a = 0, b = heads.length - 1;
  while (a < b) { const m = (a + b) >> 1; heads[m][0] < y ? a = m + 1 : b = m; }
  return Math.max(long, heads[a]?.[1] ?? long);
}
function frame(t) {
  raf = 0;
  began ||= t;
  const intro = calm.matches ? 1 : Math.min(1, (t - began) / 2100), ease = intro < 0.5 ? 4 * intro ** 3 : 1 - (-2 * intro + 2) ** 3 / 2, want = goal();
  if (intro < 1 && scrollY < 40) head = long * ease; else head += (want - head) * (calm.matches ? 1 : 0.09);
  mouse[2] += ((mouse[3] || 0) - mouse[2]) * 0.14;
  rope.wave[1] += 15; rope.wave[2] *= 0.955;
  rope.ends = [Math.max(0, head - long), head]; rope.scroll = scrollY; rope.mouse = [mouse[0], mouse[1] + scrollY, mouse[2]];
  rope.draw();
  if (intro < 1 || Math.abs(want - head) > 0.4 || Math.abs(mouse[2] - (mouse[3] || 0)) > 0.1 || rope.wave[2] > 0.3) wake();
}
const wake = () => { if (rope && !raf && !document.hidden) raf = requestAnimationFrame(frame); };

function theme() {
  const c = getComputedStyle(document.documentElement), v = n => c.getPropertyValue(n).trim(), dark = c.colorScheme.includes('dark');
  cords.paint({ ink: v('--ink'), paper: v('--paper'), base: dark ? '#4a62ff' : '#2a45f5', deep: dark ? '#1a2a9c' : '#101f96', fleck: '#ff5a1f', light: '#f4f6ff', shade: dark ? 'rgb(0 0 0 / .5)' : 'rgb(10 16 50 / .16)' }, calm.matches);
  if (rope) { rope.colors = { base: hex(dark ? '#4059ff' : '#2039f2'), fleck: hex('#ff5a1f'), light: hex('#f4f6ff') }; rope.night = +dark; wake(); }
}

// ---------- the rest of the page ----------

for (const k of KINDS) {
  const c = checkText(k.ai, readSource([{ name: '', text: k.source }]))[0], src = c.marks.filter(m => m.source).map(m => ({ start: k.source.lastIndexOf(m.source), end: k.source.lastIndexOf(m.source) + m.source.length }));
  $('kinds').append(el('li', { className: c.verdict }, el('b', { textContent: k.label }), el('div', {}, el('p', {}, el('small', { textContent: 'AI' }), span(k.ai, c.marks.length ? c.marks : [{ start: 0, end: k.ai.length }])), el('p', {}, el('small', { textContent: 'Source' }), c.verdict === 'missing' ? 'Never says so.' : span(k.source, src, 'em'), c.marks[0]?.how ? [' That makes ', el('em', { textContent: c.marks[0].source }), '.'] : ''))));
}

fetch('data/score.json').then(r => r.json()).then(s => {
  $('n-all').textContent = s.all.toLocaleString('en'); $('n-alarm').textContent = `${s.alarm[0]} in 100, or ${s.alarm[1]} in 100 with the second reader`;
  for (const [label, n, m] of s.rows) { const bar = el('div', { className: 'cord' }, el('i'), el('i', { hidden: m <= n })); bar.style.setProperty('--n', n); bar.style.setProperty('--m', m); $('bars').append(el('div', {}, el('dt', { textContent: label }), bar, el('dd', { textContent: `${Math.max(n, m)}%` }, m !== n ? el('small', { textContent: m > n ? `from ${n}%` : `${m}% with both` }) : ''))); }
}).catch(() => { $('proof').hidden = true; });
new IntersectionObserver((e, o) => { if (e.some(x => x.isIntersecting)) { $('bars').classList.add('in'); o.disconnect(); } }, { threshold: 0.3 }).observe($('bars'));

// Counts every request the page makes that is not to its own address.
const calls = new PerformanceObserver(l => { $('calls').textContent = +$('calls').textContent + l.getEntries().filter(e => !/^(?:blob|data):/.test(e.name) && new URL(e.name, location.href).origin !== location.origin).length; });
calls.observe({ type: 'resource', buffered: true });

let toastTimer;
function toast(text) { const t = $('toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 4200); }

/** Read files into the source, or one file into the AI's side. */
async function addFiles(files, side = 'source') {
  for (const f of side === 'said' ? files.slice(0, 1) : files) {
    if (f.size > 60e6) { toast(`${f.name} is over 60 MB, which is too much for one go.`); continue; }
    try { toast(`Reading ${f.name}`); const d = await readFile(f, (n, all) => all > 8 && toast(`Reading ${f.name}, page ${n} of ${all}`)); $('toast').classList.remove('on'); if (side === 'said') { ai = $('ai').value = d.text.trim(); check(true); } else { docs.push(d); sourceChanged(); } } catch (e) { toast(e.message || `Hunch could not read ${f.name}.`); }
  }
}

async function useSample(s) {
  try { s.source ??= await (await fetch(s.file)).text(); } catch { return toast('That example could not be loaded.'); }
  past = []; kept.clear(); docs = [{ name: s.name, text: s.source }]; ai = s.ai; $('ai').value = ai; shown = '';
  sourceChanged();
  $('check').scrollIntoView();
}
for (const s of SAMPLES) { const b = el('button', { type: 'button', textContent: s.label }); b.onclick = () => useSample(s); $('examples').append(b); }
$('demo').onclick = () => useSample(SAMPLES[0]);

let typing;
$('ai').oninput = e => { ai = $('ai').value; clearTimeout(typing); if (index) typing = setTimeout(() => check(true), e.inputType === 'insertFromPaste' ? 0 : 900); else { showVerdict(); if (e.inputType === 'insertFromPaste' && ai.trim()) $('src').focus({ preventScroll: wide.matches }); } };
$('src').oninput = e => { clearTimeout(typing); typing = setTimeout(() => { const t = $('src').value; if (!t.trim()) return; docs = [{ name: 'Pasted text', text: t }]; $('src').value = ''; sourceChanged(); }, e.inputType === 'insertFromPaste' ? 0 : 1600); };
$('edit').onclick = () => { remember(); $('ai').value = ai; $('marked').hidden = $('fix').hidden = $('edit').hidden = true; $('ai').hidden = false; $('ai').focus(); cords.set([]); $('ai').onblur = () => { $('ai').onblur = null; check(true); }; };
let side;
$('add').onclick = () => { side = 'source'; $('file').click(); };
$('open').onclick = () => { side = 'said'; $('file').click(); };
$('file').onchange = () => { addFiles([...$('file').files], side); $('file').value = ''; };
$('fix-all').onclick = () => { remember(); const n = claims.filter(c => open(c) && c.fix).length; for (const c of claims.toReversed()) if (open(c) && c.fix) ai = ai.slice(0, c.start) + c.fix + ai.slice(c.end); run(); next(0); toast(`${plural(n, 'sentence', 'sentences')} now ${n === 1 ? 'follows' : 'follow'} the source.`); };
$('undo').onclick = () => { ai = past.pop(); kept.clear(); check(true); };
$('reset').onclick = () => { ai = ''; docs = []; past = []; kept.clear(); $('ai').value = $('src').value = ''; shown = ''; sourceChanged(); $('ai').focus({ preventScroll: true }); };

async function copy(text, done) { try { await navigator.clipboard.writeText(text); toast(done); } catch { toast('Your browser blocked copying. Select the text and copy it by hand.'); } }
const warn = () => { const n = problems().length; return n ? ` ${plural(n, 'sentence is', 'sentences are')} still open.` : ''; };
$('copy').onclick = () => copy(ai, 'Copied.' + warn());
$('cite').onclick = () => {
  const list = []; let out = '', at = 0;
  for (const c of claims) {
    out += ai.slice(at, c.end); at = c.end;
    if (c.verdict !== 'ok') { if (open(c)) out += ' [no source]'; continue; }
    const q = quote(c), key = `“${q.text}” (${q.from})`; let n = list.indexOf(key) + 1; if (!n) n = list.push(key);
    out += ` [${n}]`;
  }
  copy(out + ai.slice(at) + '\n\nSources\n' + list.map((q, i) => `[${i + 1}] ${q}`).join('\n'), 'Copied, with a quote from the source for every backed sentence.' + warn());
};

$('marked').onclick = e => { const s = e.target.closest('.s'); if (s && !s.isContentEditable && claims[s.dataset.i].verdict !== 'skip') pick(+s.dataset.i, true); };
$('marked').onkeydown = e => { const s = e.target.closest('.s'); if (s && !s.isContentEditable && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick(+s.dataset.i, true); $('fix').querySelector('.acts .btn')?.focus(); } };
for (const id of ['marked', 'lines']) $(id).addEventListener('scroll', tie, { passive: true });

// Drop a file anywhere, or paste without clicking into a box first. A dropped file is a source, unless it lands on the AI's side.
let depth = 0;
const over = id => { for (const p of ['said', 'source']) $(p).classList.toggle('over', p === id); }, sideOf = e => e.target.closest?.('#said') ? 'said' : 'source';
addEventListener('dragenter', e => { e.preventDefault(); if (e.dataTransfer?.types.includes('Files') && !depth++) $('check').scrollIntoView(); });
addEventListener('dragleave', () => { if (depth && !--depth) over(); });
addEventListener('dragover', e => { e.preventDefault(); if (depth) over(sideOf(e)); });
addEventListener('drop', e => { e.preventDefault(); depth = 0; over(); if (e.dataTransfer.files.length) addFiles([...e.dataTransfer.files], sideOf(e)); });
addEventListener('paste', e => {
  if (e.target.closest?.('textarea, [contenteditable]')) { if (e.target === $('src') && e.clipboardData.files.length) { e.preventDefault(); addFiles([...e.clipboardData.files]); } return; }
  const t = e.clipboardData.getData('text/plain');
  if (e.clipboardData.files.length) addFiles([...e.clipboardData.files]);
  else if (t.trim()) { if (!ai.trim()) { ai = $('ai').value = t; check(true); } else if (!docs.length) { docs = [{ name: 'Pasted text', text: t }]; sourceChanged(); } else return; $('check').scrollIntoView(); }
});

for (const a of document.querySelectorAll('a[href="#check"]')) a.addEventListener('click', () => setTimeout(() => (ai ? $('verdict') : $('ai')).focus({ preventScroll: true }), 0));

let lastY = 0;
addEventListener('scroll', () => { const h = document.querySelector('header').classList; if (Math.abs(scrollY - lastY) > 3) h.toggle('away', scrollY > lastY && scrollY > 200); h.toggle('stuck', scrollY > 40); lastY = scrollY; wake(); }, { passive: true });
addEventListener('pointermove', e => { if (!rope || e.pointerType !== 'mouse' || calm.matches) return; mouse[0] = e.clientX; mouse[1] = e.clientY; mouse[3] = rope.nearest(e.clientX, e.clientY + scrollY).d < 90 ? 22 : 0; if (mouse[3] || mouse[2] > 0.1) wake(); }, { passive: true });
addEventListener('pointerdown', e => { if (!rope || calm.matches) return; const n = rope.nearest(e.clientX, e.clientY + scrollY); if (n.d < 60) { rope.wave = [n.s, 0, 17, 0]; wake(); } }, { passive: true });
let sizing; const relay = () => { clearTimeout(sizing); sizing = setTimeout(() => { layRope(); tie(); }, 60); };
new ResizeObserver(relay).observe(document.querySelector('main'));
addEventListener('resize', relay);
document.addEventListener('visibilitychange', wake);
for (const q of [matchMedia('(prefers-color-scheme: dark)'), calm]) q.addEventListener('change', theme);
new MutationObserver(theme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

if (!rope) document.documentElement.classList.add('no-rope');
theme(); run(); showVerdict();
document.fonts.ready.then(() => { layRope(); if (location.hash === '#check') $('check').scrollIntoView(); });
if ('serviceWorker' in navigator && isSecureContext && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
