// Compares what an AI wrote with the source it should rest on, sentence by sentence.
// Plain code: nothing is sent anywhere, and the same text always gets the same answer.
import { facts, same, hedged } from './facts.js';
import { FAST, CLOSE } from './model.js';

// ---------- words ----------

const STOP = new Set(`a about after all also am an and any are as at be because been before being both but by can could did do does doing down during each few for from further get gets got had has have having he her here hers him his how i if in into is it its itself just like many may me might more most much must my need no nor not never none nobody nothing without neither cannot now of off on once one only single or other our out over own please same shall she should so some such than that the their them then there these they this those through to too under until up us very was we were what when where which while who whom why will with would you your yours mr mrs ms miss dr prof sir
according additionally furthermore however moreover overall therefore thus including state states stated mention mentions mentioned note notes noted text document source article passage report summary provided context based information given per via within around yet ever still already currently`.split(/\s+/));

const WORDS = new Intl.Segmenter('en', { granularity: 'word' });
const SENTENCES = new Intl.Segmenter('en', { granularity: 'sentence' });

/** Fold simple endings together, so "deductions" finds "deducted". */
export function stem(w) {
  w = w.toLowerCase().normalize('NFKD').replace(/\p{Mn}/gu, '').replace(/’/g, "'").replace(/'s?$/, '');
  const was = w;
  if (w.length > 5) w = w.replace(/(ations?|ions?|ments?|ings?|ness)$/, '');
  if (w === was && w.length > 4) w = /ee[ds]$/.test(w) ? w.slice(0, -1) : w.replace(/ies$|ied$/, 'y').replace(/([^s])es$|ed$|ly$/, '$1');
  if (w === was && w.length > 3) w = w.replace(/([^su])s$/, '$1');
  if (w.length > 3) w = w.replace(/([^e])e$/, '$1').replace(/([^aeiouls])\1$/, '$1');
  return w;
}

// Words people and AIs swap freely. One line, one meaning.
const ALIKE = new Map(`begin start commence|end finish terminate expire conclude|buy purchase acquire|firm company business organisation organization|staff employee worker personnel|help assist support aid|need require necessary|show demonstrate reveal indicate|use utilise utilize|ask request|obtain receive get|big large major|small minor little|car vehicle automobile|children kid child|doctor physician|kill murder slay|lawyer attorney solicitor|movie film|house home|about approximately roughly|allow permit let|forbid prohibit ban|quick fast rapid|sum amount total|tell inform notify|pay payment paid salary wage|die dead death|police officer cop|fix repair|rent rental|purpose aim goal objective|happen occur|choose select pick|send submit|keep retain maintain|also too|usa us american america|uk british britain|percent per cent`
  .split('|').flatMap(l => { const [head, ...rest] = l.split(' '); return rest.map(w => [stem(w), stem(head)]); }));

/** The words that carry meaning: [{ raw, start, stem, name }]. `name` marks a capital that is not just the start of a sentence. */
export function terms(text) {
  const out = [];
  let first = true;
  for (const { segment: raw, index, isWordLike } of WORDS.segment(text)) {
    if (!isWordLike) { if (/[.!?:“"\n•]/.test(raw)) first = true; continue; }
    const low = raw.toLowerCase();
    if (!STOP.has(low) && !/^\d/.test(raw)) {
      const s = stem(raw);
      out.push({ raw, start: index, stem: ALIKE.get(s) ?? s, name: !first && /^\p{Lu}/u.test(raw) || /^\p{Lu}[\p{Lu}\d]+$/u.test(raw) });
    }
    first = false;
  }
  return out;
}

const SHORT = /(?:\b(?:mr|mrs|ms|dr|prof|st|sr|jr|vs|no|nos|inc|ltd|co|corp|dept|est|approx|e\.g|i\.e|etc|fig|sec|art|al|gen|col|sen|rep|gov|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)|\b[A-Z](?:\.[A-Z])*)\.\s*$/i;

/** Cut a text into sentences, keeping "Dr. Shah" and "No. 5" in one piece: [{ start, end, text }]. */
export function sentences(text) {
  const out = [];
  let from = null;
  for (const { segment, index } of SENTENCES.segment(text)) {
    from ??= index;
    const upTo = index + segment.length, rest = text.slice(upTo, upTo + 1);
    if (SHORT.test(segment.trimEnd()) && rest && !/\n/.test(segment.slice(-1)) && !/^(etc|co|inc|ltd|corp)\.$/i.test(segment.trim().split(/\s/).pop())) continue;
    const t = text.slice(from, upTo), lead = t.length - t.trimStart().length;
    if (t.trim()) out.push({ start: from + lead, end: from + lead + t.trim().length, text: t.trim() });
    from = null;
  }
  if (from !== null && text.slice(from).trim()) { const t = text.slice(from), lead = t.length - t.trimStart().length; out.push({ start: from + lead, end: from + lead + t.trim().length, text: t.trim() }); }
  return out;
}

// ---------- meaning ----------

const NOT = /\b(?:no one|not a single|not(?! (?:only|just|merely|simply|least)\b)|no|never|none|nobody|nothing(?! but)|cannot|without|neither|nor|refus\w+|den(?:y|ies|ied)|fail(?:s|ed)?\s+to|unable|prohibited|forbidden|banned)\b|n['’]t\b/gi;
const NOT_ = new RegExp(NOT.source, 'i');
const MUST = /\b(?:must|shall|required?|requires|has to|have to|had to|mandatory|obliged|compulsory|needs? to)\b/i;
const MAY = /\b(?:may|can|could|might|optional(?:ly)?|allowed to|permitted to|at (?:its|their|his|her) discretion)\b/i;
const EVERY = /\b(?:all|every|always|entire(?:ly)?|completely|only|guaranteed?|any)\b/i;
const OPPOSITE = `increas* rose risen ris* grew grow* climb* gain*|decreas* fell fall* declin* drop* shr[aiu]nk* reduc* cut
more above exceed* higher greater longer larger|less fewer below lower shorter smaller
minimum least|maximum most
includ* cover*|exclud* except
allow* permit* welcome|forbid* prohibit* ban* disallow*
accept* approv* agree* grant*|reject* declin* den[iy]* refus* disagree*
win* won victor*|lose* lost defeat*
buy* bought purchas*|sell* sold
open* start* begin* began|clos* end* finish* stop* quit*
profit* surplus|loss* deficit*
pass* succeed* success*|fail*
true correct|false incorrect
arriv*|depart* leav* left
borrow*|lend* lent
email* e-mail*|phone* telephone*
hire* hired recruit*|fire* fired laid dismiss*
alive surviv* rescued|dead die* died kill*
safe|dangerous unsafe
guilty convict*|innocent acquit*`.split('\n').map(l => l.split('|').map(side => new RegExp(`\\b(?:${side.trim().replace(/\*/g, '\\w*').split(/\s+/).join('|')})\\b`, 'gi')));

// "Spanish (beginner)" on the CV, "fluent Spanish" in the letter.
const LEVEL = [/\b(?:basic|beginners?|elementary|novice|limited)\b/gi, /\b(?:fluent|experts?|expertise|advanced|proficient|extensive)\b/gi];

const SMALL = ['up|down', 'over|under', 'before|after', 'first|last', 'including|plus'].map(l => l.split('|').map(w => new RegExp(`\\b${w}\\b`, 'gi')));

const UP = /\b(?:up|rose|risen|ris(?:e|es|ing)|increas\w*|grew|grow\w*|gain\w*|climb\w*|jump\w*|higher|more)\b/gi, DOWN = /\b(?:down|fell|fall\w*|decreas\w*|declin\w*|drop\w*|lower|shr[aiu]nk\w*|reduc\w*|less|fewer)\b/gi;
/** Which way did this figure go? The nearest word that says so, in the same part of the sentence. */
function way(text, f) {
  const all = [[1, UP], [-1, DOWN]].flatMap(([dir, re]) => [...text.matchAll(re)].map(m => ({ dir, start: m.index, end: m.index + m[0].length, said: m[0] })));
  const far = w => w.end <= f.start ? f.start - w.end : w.start - f.end, gap = w => w.end <= f.start ? text.slice(w.end, f.start) : text.slice(f.end, w.start);
  // "9 points higher": for a plain figure or an amount, and for "more" and "less", only the words right behind it count.
  return all.filter(w => (f.kind === 'percent' && !/^(?:more|less|fewer)$/i.test(w.said) || /^\s+(?:\w+\s+)?$/.test(text.slice(f.end, w.start)))).filter(w => far(w) >= 0 && far(w) < 32 && !/[,;:.](?!\d)|\b(?:and|but|while)\b/.test(gap(w)) && !NOT_.test(text.slice(Math.max(0, w.start - 20), w.start))).sort((a, b) => far(a) - far(b))[0];
}

/** For every word that carries meaning: is there a "not" just before it? Map of stem -> [{ no, start, end }]. */
function polarity(text) {
  const out = new Map(), nots = [...text.matchAll(NOT)].map(m => ({ at: m.index, end: m.index + m[0].length }));
  let prev = 0;
  for (const t of terms(text)) {
    // A "not" reaches the next word that means something: "will not go up", "no notice".
    const no = nots.find(n => n.at >= prev - 1 && n.end <= t.start + t.raw.length && t.start - n.end < 30 && !/[.;:]/.test(text.slice(n.end, t.start)));
    if (!out.has(t.stem)) out.set(t.stem, []);
    out.get(t.stem).push({ no, start: t.start, end: t.start + t.raw.length, name: t.name });
    prev = t.start + t.raw.length;
  }
  return out;
}

/** Where a sentence and its line in the source say opposite things: [{ why, start, end, said, source }]. Offsets are inside the sentence. */
function flips(said, src, agrees) {
  const out = [], find = (re, t) => [...t.matchAll(re)];
  // Small words count only when the very next thing is the same: "up 9%" against "down 9%", "before the launch" against "after the launch".
  const after = m => /^\W*(?:the |a |an |its |their |his |her )?(\S+)/i.exec(m.input.slice(m.index + m[0].length))?.[1].toLowerCase().replace(/[.,;:]+$/, '');
  for (const [a, b] of SMALL) for (const [x, y] of [[a, b], [b, a]]) {
    const m = find(x, said)[0], o = m && find(y, src).find(q => after(q) && after(q) === after(m));
    if (o && !find(y, said).length) out.push({ why: 'opposite', start: m.index, end: m.index + m[0].length, said: m[0], source: o[0] });
  }
  const mine = polarity(said), theirs = polarity(src);
  const beside = (t, at) => new Set(terms(t.slice(Math.max(0, at - 50), at + 60)).map(w => w.stem));
  // Said another way, but still said: "none were moved" and "no one was moved".
  const denied = (t, at) => [...t.matchAll(NOT)].some(n => Math.abs(n.index - at) < 90);
  const turnedRound = (t, at) => [...t.matchAll(NOT)].some(n => n.index < at && at - n.index < 26);
  const near = (t, at, u, bt) => { const x = beside(t, at); return [...beside(u, bt)].filter(w => x.has(w)).length; };
  for (const [a, b] of OPPOSITE) for (const [x, y] of [[a, b], [b, a]]) {
    const m = find(x, said), o = find(y, src);
    // "not allowed" and "forbidden" agree: one of the two is turned round already.
    if (m.length && o.length && turnedRound(said, m[0].index) !== turnedRound(src, o[0].index)) continue;
    if (m.length && o.length && !find(y, said).length && !find(x, src).length && (near(said, m[0].index, src, o[0].index) > 1 || after(m[0]) === after(o[0]) && terms(after(m[0]) || '').length)) out.push({ why: 'opposite', start: m[0].index, end: m[0].index + m[0][0].length, said: m[0][0], source: o[0][0] });
  }
  // "Fell by 12.5%" against "up 12.5%".
  for (const f of facts(said)) if (/percent|money|count/.test(f.kind) && !f.weak && !out.length) {
    const m = way(said, f), theirs = m && facts(src).filter(g => g.kind === f.kind && same(f, g)).map(g => way(src, g)).filter(Boolean);
    if (theirs?.length && theirs.every(o => o.dir !== m.dir)) out.push({ why: 'opposite', start: m.start, end: m.end, said: m.said, source: theirs[0].said, byHand: true });
  }
  // "More for Leeds than for York" against "more for York than for Leeds".
  const sides = t => { const m = /^(.*?\b(more|less|fewer|better|worse|\w{2,}er))\b(.*?)\bthan\b([^.;]*)/is.exec(t); return m && { how: m[2].toLowerCase(), left: new Set(terms(m[1] + m[3]).map(w => w.stem)), right: terms(m[4]).slice(0, 4), text: m[4].trim(), start: m[0].length - m[4].trimStart().length }; };
  const p = sides(said), q = sides(src);
  if (p && q && p.how === q.how) {
    const a = p.right.filter(w => !q.right.some(o => o.stem === w.stem)), b = q.right.filter(w => !p.right.some(o => o.stem === w.stem));
    if (a.length && b.length && a.every(w => q.left.has(w.stem)) && b.every(w => p.left.has(w.stem))) out.push({ why: 'opposite', start: p.start, end: p.start + p.text.length, said: p.text, source: q.text, byHand: true });
  }
  // A level goes with the word after it ("fluent Spanish"), or before it when it closes ("Spanish (beginner)").
  const about = (t, m) => { const from = m.index + m[0].length, next = terms(t.slice(from, from + 40))[0]; return (next && !/[.,;:)\n]/.test(t.slice(from, from + next.start)) ? next : terms(t.slice(Math.max(0, m.index - 40), m.index)).pop())?.stem; };
  for (const [x, y] of [LEVEL, [...LEVEL].reverse()]) for (const m of find(x, said)) {
    const w = about(said, m), o = w && find(y, src).find(q => about(src, q) === w);
    if (o) out.push({ why: 'opposite', start: m.index, end: m.index + m[0].length, said: m[0], source: o[0], byHand: true });
  }
  if (out.length) return out; // "not allowed" against "forbidden" is not a clash
  const must = MUST.exec(said), may = MAY.exec(said), next = (t, m) => terms(t.slice(m.index + m[0].length, m.index + m[0].length + 40))[0]?.stem;
  const theirMust = MUST.exec(src), theirMay = MAY.exec(src);
  if (must && !theirMust && theirMay && next(said, must) === next(src, theirMay)) out.push({ why: 'must', start: must.index, end: must.index + must[0].length, said: must[0], source: theirMay[0] });
  else if (may && !theirMay && theirMust && next(said, may) === next(src, theirMust)) out.push({ why: 'may', start: may.index, end: may.index + may[0].length, said: may[0], source: theirMust[0] });
  for (const [w, m] of mine) {
    const o = theirs.get(w);
    if (!o || m.length > 1 || o.length > 1 || m[0].name || o[0].name || !m[0].no === !o[0].no || near(said, m[0].start, src, o[0].start) < 2 || agrees?.(w, !!m[0].no) || (m[0].no ? denied(src, o[0].start) : denied(said, m[0].start))) continue;
    const n = m[0].no, from = n ? said.slice(0, n.at).match(/\w*$/)[0].length : 0, cut = [n ? n.at - (/^n['’]t/i.test(said.slice(n.at)) ? from : 0) : m[0].start, m[0].end];
    const said_ = said.slice(...cut), plain = said_.replace(/\bwon['’]t\b/i, 'will').replace(/\bcan(?:not|['’]t)\b/i, 'can').replace(/n['’]t\b/i, '').replace(/\b(?:not|never|no|without)\s+/i, '');
    out.push({ why: 'not', start: cut[0], end: cut[1], said: said_, source: src.slice(o[0].no ? o[0].no.at : o[0].start, o[0].end).replace(/^n['’]t/, 'not'), swap: n ? plain : undefined });
    break;
  }
  return out;
}

// ---------- the source ----------

/** Get documents ready to be searched: [{ name, text, pages? }] in, an index out. */
export function readSource(docs) {
  const lines = [], where = new Map();
  docs.forEach((doc, d) => {
    for (const s of sentences(doc.text)) {
      const ts = terms(s.text), at = lines.length;
      const page = doc.pages ? doc.pages.findLastIndex(p => p <= s.start) + 1 : 0;
      lines.push({ ...s, doc: d, page, stems: new Set(ts.map(t => t.stem)), order: ts.map(t => t.stem), facts: facts(s.text) });
      for (const t of lines[at].stems) where.has(t) ? where.get(t).push(at) : where.set(t, [at]);
    }
  });
  const idf = t => Math.log(1 + (lines.length + 0.5) / ((where.get(t)?.length || 0) + 0.5));
  const named = new Set(docs.flatMap(d => terms(d.text).filter(t => t.name).map(t => t.stem)));
  const words = new Map(); // spelling -> stem, for capitalised words only
  for (const d of docs) for (const t of terms(d.text)) if (/^\p{Lu}/u.test(t.raw)) words.set(t.raw.toLowerCase(), t.stem);
  const all = docs.map(d => d.text).join('\n');
  const kin = ({ raw }) => {
    const w = raw.toLowerCase().replace(/['’]s?$/, '');
    if (/^[A-Z]{2,6}$/.test(raw)) {
      const m = new RegExp('\\b' + [...raw].map(c => c + "[\\w'’]+").join('\\W+(?:(?:of|the|and|for|in)\\W+)*') + '\\b').exec(all);
      if (m) return terms(m[0])[0]?.stem;
    }
    for (const [o, s] of words) { let i = 0; while (i < w.length && w[i] === o[i]) i++; if (i >= 4 && i >= 0.55 * Math.max(w.length, o.length) && Math.abs(w.length - o.length) <= 4 && i >= Math.min(w.length, o.length) - 1) return s; }
  };
  return { docs, lines, where, idf, kin, named };
}

// ---------- sums ----------

const SUM = /\b(?:total\w*|together|combined|altogether|sum|both|in all|plus|between them)\b/i;
const GAP = /\b(?:by|more|less|fewer|difference|gap|higher|lower|extra|left|leav\w+|remain\w*|balance|surplus|profit|still|free|spare|available|sav\w+|cheaper)\b/i;
const PART = /\b(?:of|share|account\w*|represent\w*|proportion)\b/i;
const MOVE = /\b(?:up|down|rose|ris\w+|fell|fall\w*|gr[eo]w\w*|increas\w*|decreas\w*|drop\w*|jump\w*|more|less|higher|lower)\b/i;
const BY = /\bby\s+(?:(?:about|around|roughly|nearly|almost|just|only)\s+)?$/i;
const pair = (a, b) => a.kind === b.kind && a.cash === b.cash && (a.kind === 'money' || a.kind === 'count');

/** Did the AI work this figure out from two in the source? Then say how: "£598,200 + £365,500". */
function workedOut(f, text, pool) {
  const is = (a, v) => same(f, { ...a, v: +v.toPrecision(12) }, hedged(text, f)), off = 0.5 * 10 ** -(/\.(\d+)/.exec(f.text)?.[1].length || 0) + 1e-9;
  for (const [i, a] of pool.entries()) for (const b of pool.slice(i + 1)) {
    if (!pair(a, b)) continue;
    const [lo, hi] = a.v < b.v ? [a, b] : [b, a];
    if (pair(f, a)) {
      if (SUM.test(text) && is(a, a.v + b.v)) return `${a.text} + ${b.text}`;
      if (GAP.test(text) && is(a, hi.v - lo.v)) return `${hi.text} − ${lo.text}`;
    } else if (f.kind === 'percent' && lo.v > 0) {
      if (PART.test(text) && Math.abs(lo.v / hi.v * 100 - f.v) <= off) return `${lo.text} of ${hi.text}`;
      if (MOVE.test(text) && [lo.v, hi.v].some(from => Math.abs((hi.v - lo.v) / from * 100 - f.v) <= off)) return `${lo.text} against ${hi.text}`;
    }
  }
}
/** The right answer to a sum the AI got wrong, when it is plain which two figures it is about: { how, source }. */
function rightSum(f, text, lines, uniq) {
  if (f.kind !== 'money' && f.kind !== 'count') return;
  const own = lines.map(l => l.facts.filter(g => pair(f, g))), show = (a, v) => (a.cash || '') + v.toLocaleString(/\d,\d\d,\d{3}/.test(a.text) ? 'en-IN' : 'en', { maximumFractionDigits: 2 });
  if (BY.test(text.slice(0, f.start)) && own[0]?.length === 2) { const [hi, lo] = [...own[0]].sort((a, b) => b.v - a.v); return { how: `${hi.text} − ${lo.text}`, source: show(hi, hi.v - lo.v) }; }
  // Two lines with one figure each, and the sentence names something from both: "Online and the South together".
  const only = (l, o) => uniq.some(t => l.stems.has(t.stem) && !o.stems.has(t.stem));
  if (SUM.test(text) && own[0]?.length === 1 && own[1]?.length === 1 && only(lines[0], lines[1]) && only(lines[1], lines[0])) { const [a, b] = [own[0][0], own[1][0]]; return { how: `${a.text} + ${b.text}`, source: show(a, a.v + b.v) }; }
}

const close = (a, b) => { // one or two letters apart: "Shaw" for "Shah"
  if (Math.abs(a.length - b.length) > 2 || a.length < 4) return false;
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) for (let j = 1, up = d[0]++, k; j <= b.length; j++) { k = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, up + (a[i - 1] !== b[j - 1])); up = k; }
  return d[b.length] <= (a.length > 6 ? 2 : 1);
};

/** Names that took another name's place in a line of the source: [{ why, start, end, said, source }]. */
function wrongName(text, ts, line, src) {
  const isName = t => t.name || src.named.has(t.stem) && /^\p{Lu}/u.test(t.raw); // also at the start of a sentence
  const their = terms(line.text).filter(t => !line.facts.some(f => t.start < f.end && t.start + t.raw.length > f.start)), end = t => t.start + t.raw.length;
  // Neighbouring names count as one: "Priyanka Rao".
  const groups = (list, whole, other) => { const out = []; list.forEach((t, i) => { if (!isName(t) || other.some(o => o.stem === t.stem)) return; const g = out.at(-1); if (g?.to === i - 1 && /^[\s-]+$/.test(whole.slice(end(list[i - 1]), t.start))) g.to = i; else out.push({ from: i, to: i }); }); return out.map(g => ({ ...g, all: list.slice(g.from, g.to + 1), text: whole.slice(list[g.from].start, end(list[g.to])), prev: list[g.from - 1]?.stem, next: list[g.to + 1]?.stem })); };
  const opens = t => /^\s*(\p{Lu}[\p{L}-]+) ([a-z]+)/u.exec(t), a = opens(text), b = opens(line.text);
  if (their[0] && a && b && a[2] === b[2] && their[0].raw === b[1]) their[0] = { ...their[0], name: true }; // "Fatima owns it": the first word may be a name too
  const theirs = groups(their, line.text, ts).filter(o => !/^\s*[(–—-]/.test(line.text.slice(end(o.all.at(-1))))); // not the place a news story was filed from
  return groups(ts, text, their).flatMap(g => {
    const rest = ts.filter((_, i) => i < g.from || i > g.to), told = rest.filter(t => line.stems.has(t.stem)).length;
    if (told < 2 || told < rest.length * 0.75) return [];
    const o = theirs.find(o => g.next ? o.next === g.next : o.prev === g.prev);
    // "Ms Rao" for "Priyanka", when the source has "Priyanka Rao", is the same person. So is "the Fed" for "the Federal Reserve".
    const one = o && g.all.some(a => o.all.some(b => { const [x, y] = [a.raw, b.raw].map(w => w.replace(/['’]s?$/, '')); return x.startsWith(y) || y.startsWith(x) || src.docs.some(d => d.text.includes(`${x} ${y}`) || d.text.includes(`${y} ${x}`)); }));
    return o && !one ? [{ why: 'name', start: ts[g.from].start, end: end(ts[g.to]), said: g.text, source: o.text }] : [];
  });
}

// Lines an AI adds around its answer. There is nothing in them to check.
const PREAMBLE = /^(?:(?:sure|certainly|of course|absolutely|okay|ok)\b[^.]{0,80}[!.:,]?\s*)?(?:here(?:'s|’s| is| are)\b.{0,120}(?:summar\w+|overview|breakdown|answer|list|points|draft|version|email|response|words)\b.{0,60}:?|(?:in )?(?:summary|conclusion|short)\W*|(?:let me know|i hope|feel free|please let me|(?:just )?(?:a )?quick (?:update|note|recap|summary|overview|question))\b.*|(?:dear|hi|hello|hey)\b.{0,40},?|(?:kind |best |warm )?regards\W*|(?:sure|certainly|of course)\W*)$/i;

// The polite ends of a letter. A short line after one is the sender's name.
const CLOSING = /^(?:(?:with )?(?:kind(?:est)?|best|warm(?:est)?|many)?\s*(?:regards|wishes|thanks)|best|cheers|yours(?: (?:sincerely|faithfully|truly))?|sincerely)\W*$/i;
const POLITE = /^(?:thank(?:s| you)\b.*|(?:i|we) (?:look|am looking|are looking) forward\b.*|(?:i|we) (?:would|['’]d) (?:welcome|love|be (?:glad|happy))\b.*|if you have any (?:other |more |further )?(?:questions|queries)\b.*)$/i;

// What an AI says to you, not about the source: "Would you like me to go through any clause?"
const TALK = /^(?:would you like|do you want|want me to|sha?ll i|should i|if you(?:['’]d| would) like|i can (?:also|turn|make|help|put|write|draft|go)|i(?:['’]ve| have) (?:summari|kept|written|put|included))|\b(?:you|me)\b.*\?$/i;
// "## Key terms", "**Next steps**", "Key terms", "What this means for you:". A heading claims nothing, so it is not flagged unless it brings a figure or a name of its own.
const HEADING = /^(?:#{1,6}\s.*|(?:\*\*|__).{1,80}(?:\*\*|__):?|(?![-*•|]|\d+[.)])\S+(?:\s+\S+){0,2}(?<![.!?;,])|(?![-*•|]|\d+[.)])\S+(?:\s+\S+){0,8}:)$/u;

/** Everything measured about one sentence. Kept apart from the verdict so it can be tested against marked examples. */
export function measure(text, src) {
  if (PREAMBLE.test(text) || TALK.test(text) || POLITE.test(text) && !facts(text).length) return null;
  const fs = facts(text), ts = terms(text).filter(t => !fs.some(f => t.start < f.end && t.start + t.raw.length > f.start));
  // "Indonesian" is backed by "Indonesia", and "ICRC" by the words it stands for.
  for (const t of ts) if (t.name && !src.where.has(t.stem)) t.stem = src.kin(t) ?? t.stem;
  const uniq = [...new Map(ts.map(t => [t.stem, t])).values()];
  if (uniq.length + fs.length < 2 || !uniq.length) return null;
  const mass = uniq.reduce((s, t) => s + src.idf(t.stem), 0) || 1;
  // Pick up to three lines that together say the most of it.
  const evidence = [], had = new Set(), backed = new Set();
  let first = 0;
  for (let round = 0; round < 3; round++) {
    const score = new Map();
    for (const t of uniq) if (!had.has(t.stem)) for (const l of src.where.get(t.stem) || []) score.set(l, (score.get(l) || 0) + src.idf(t.stem));
    let best = -1, top = 0;
    const rank = (l, s) => { if (s > top) { top = s; best = l; } };
    for (const [l, s] of score) {
      const near = evidence.length ? Math.max(0, 1 - Math.abs(l - evidence[0]) / 4) * 0.1 * mass : 0;
      rank(l, s + near + 1.5 * fs.filter((f, i) => !backed.has(i) && src.lines[l].facts.some(g => same(f, g, hedged(text, f)))).length);
    }
    if (best < 0 || round && top < 0.16 * mass) break;
    evidence.push(best);
    for (const t of uniq) if (src.lines[best].stems.has(t.stem)) had.add(t.stem);
    fs.forEach((f, i) => { if (src.lines[best].facts.some(g => same(f, g, hedged(text, f)))) backed.add(i); });
    if (!round) first = uniq.reduce((s, t) => s + (had.has(t.stem) ? src.idf(t.stem) : 0), 0) / mass;
  }
  const lines = evidence.map(l => src.lines[l]);
  const cover = uniq.reduce((s, t) => s + (had.has(t.stem) ? src.idf(t.stem) : 0), 0) / mass;
  const unknown = uniq.filter(t => !src.where.has(t.stem)), names = unknown.filter(t => t.name && !/^(?:\p{Lu}{2,6}s?|[JS]r|[QYM]o[QYM]|FY\d+)$/u.test(t.raw)); // "UN" for "United Nations" is no invention
  // Facts: backed here, contradicted here, backed somewhere else, or nowhere.
  const loose = fs.map((f, i) => [f, i]).filter(([, i]) => !backed.has(i)).map(([f]) => f);
  const used = new Set(fs.filter((_, i) => backed.has(i)).flatMap(f => lines.flatMap(l => l.facts.filter(g => same(f, g, hedged(text, f))))));
  const wrong = [], absent = [], worked = [], pool = lines.flatMap(l => l.facts).filter(f => f.v !== 1);
  // A figure said close by is good evidence too: bring that line in.
  const nearby = f => {
    const k = src.lines.map((_, k) => k).filter(k => Math.abs(k - evidence[0]) <= 3 && src.lines[k].facts.some(g => same(f, g, hedged(text, f))))[0];
    if (k >= 0 && !evidence.includes(k)) evidence.push(k);
    return k >= 0;
  };
  for (const f of loose) {
    const how = workedOut(f, text, pool), sum = !how && !nearby(f) && rightSum(f, text, lines, uniq);
    if (how) { worked.push({ said: f.text, how }); continue; }
    if (sum) { wrong.push({ why: 'sum', start: f.start, end: f.end, said: f.text, ...sum, line: evidence[0] }); continue; }
    const around = new Set(terms(text.slice(Math.max(0, f.start - 45), f.end + 45)).map(t => t.stem));
    const next = (t, g) => terms(t.slice(g.end, g.end + 24))[0]?.stem;
    const days = q => q.v * (q.dim === 'mon' ? 43200 : 1), like = g => g.kind === f.kind && (f.kind !== 'span' || Math.max(days(f), days(g)) <= 13 * Math.min(days(f), days(g)));
    const rivals = f.kind === 'code' || f.kind === 'money' && BY.test(text.slice(0, f.start)) ? [] : lines.flatMap((l, k) => l.facts.filter(g => !used.has(g) && like(g)).map(g => ({
      g, l, s: terms(l.text.slice(Math.max(0, g.start - 45), g.end + 45)).filter(t => around.has(t.stem)).length + (f.kind !== 'count' ? 1 : next(text, f) && next(text, f) === next(l.text, g) ? src.where.get(next(l.text, g))?.length === 1 ? 1.5 : 1 : -1) - k * 0.5 }))).sort((a, b) => b.s - a.s);
    if (rivals[0]?.s >= 2) { used.add(rivals[0].g); wrong.push({ why: f.kind, start: f.start, end: f.end, said: f.text, source: rivals[0].g.text, line: src.lines.indexOf(rivals[0].l), byHand: f.kind === 'count' && (f.v === 1) !== (rivals[0].g.v === 1) }); }
    else if (!nearby(f) && !f.weak) absent.push({ why: f.kind, start: f.start, end: f.end, said: f.text, elsewhere: src.lines.findIndex(l => l.facts.some(g => same(f, g, hedged(text, f)))) });
  }
  for (const t of names) {
    const twin = lines.flatMap((l, k) => terms(l.text).filter(o => o.name && !uniq.some(u => u.stem === o.stem) && close(o.raw.toLowerCase(), t.raw.toLowerCase())).map(o => ({ o, k })))[0];
    if (twin) wrong.push({ why: 'name', start: t.start, end: t.start + t.raw.length, said: t.raw, source: twin.o.raw, line: evidence[twin.k] });
  }
  // "Priyanka will send the quote", when the source says "Marcus will send the quote": all the rest is in one line, and another name stands in the same place.
  if (lines[0]) wrong.push(...wrongName(text, ts, lines[0], src).filter(w => !names.some(n => n.start === w.start)).map(w => ({ ...w, line: evidence[0] })));
  // "Mrs Kulkarni is the treasurer", when the source says "Mr Deshpande is the treasurer and Mrs Kulkarni is the secretary".
  const who = wrong.some(w => w.why === 'name') ? [] : uniq.filter(t => t.name), what = uniq.filter(t => !t.name);
  if (who.length === 1 && what.length && what.length < 4 && lines[0]?.stems.has(who[0].stem)) {
    const parts = lines[0].text.split(/[,;]|\b(?:and|while|whereas|but)\b/).map(terms), all = parts.filter(p => what.every(w => p.some(t => t.stem === w.stem)));
    const other = all.length === 1 && !all[0].some(t => t.stem === who[0].stem) && all[0].filter(t => t.name);
    if (other?.length === 1 && parts.some(p => p !== all[0] && p.some(t => t.stem === who[0].stem) && p.some(t => !t.name))) wrong.push({ why: 'name', start: who[0].start, end: who[0].start + who[0].raw.length, said: who[0].raw, source: other[0].raw, line: evidence[0] });
  }
  // Pairs of neighbouring words that also sit close together in the source: "Andrew Getty's net worth".
  let pairs = 0, kept = 0;
  for (let i = 1; i < ts.length; i++) {
    const [a, b] = [ts[i - 1].stem, ts[i].stem];
    if (a === b) continue;
    pairs++;
    if (lines.some(l => { const p = l.order.indexOf(a), q = l.order.indexOf(b); return p >= 0 && q >= 0 && l.order.some((x, i) => x === a && l.order.slice(Math.max(0, i - 4), i + 5).includes(b)); })) kept++;
  }
  const poles = lines.map(l => polarity(l.text));
  const agrees = (w, no) => poles.some((p, i) => p.get(w)?.some(o => !!o.no === no) && lines[i].order.filter(t => uniq.some(u => u.stem === t)).length > 2);
  const turned = [];
  for (const l of lines) turned.push(...flips(text, l.text, agrees).filter(f => !turned.length || f.byHand).map(f => ({ ...f, line: src.lines.indexOf(l) })));
  // Names: find the line this rests on without the name's help, then see whether the name is really around there.
  const plain = new Map();
  for (const t of uniq) if (!t.name) for (const l of src.where.get(t.stem) || []) plain.set(l, (plain.get(l) || 0) + src.idf(t.stem));
  const spot = [...plain].sort((a, b) => b[1] - a[1])[0]?.[0] ?? evidence[0] ?? 0;
  const zone = src.lines.slice(Math.max(0, spot - 1), spot + 2), here = new Set(zone.flatMap(l => l.order));
  const own = uniq.filter(t => t.name), stray = own.filter(t => src.where.has(t.stem) && !here.has(t.stem));
  const others = src.lines[spot] ? terms(src.lines[spot].text).filter(t => t.name && !uniq.some(u => u.stem === t.stem)) : [];
  // "Pay: £27,500 to £31,000": every figure is there, and there is little else to doubt.
  const solid = uniq.length < 2 && fs.some(f => !f.weak) && !loose.length;
  return {
    solid, evidence, wrong, absent, worked, turned, unknown, names, cover, uniq, had,
    x: [1 - cover, 1 - first, unknown.reduce((s, t) => s + src.idf(t.stem), 0) / mass, Math.min(3, unknown.length) / 3, Math.min(2, names.length) / 2, Math.min(2, wrong.length) / 2, Math.min(2, absent.length) / 2,
      Math.min(2, absent.filter(a => a.elsewhere < 0).length) / 2, 1 - (pairs ? kept / pairs : 1), own.length ? stray.length / own.length : 0, +(stray.length > 0 && others.length > 0),
      +turned.some(t => t.why === 'opposite'), +turned.some(t => t.why === 'must' || t.why === 'may'), +turned.some(t => t.why === 'not'), +(EVERY.test(text) && !lines.some(l => EVERY.test(l.text))), Math.min(1, uniq.length / 14), evidence.length / 3, +(cover < 0.3), +(cover < 0.5),
      +(NOT_.test(text) && !lines.some(l => NOT_.test(l.text))), +(!NOT_.test(text) && !!lines[0] && NOT_.test(lines[0].text))],
  };
}

// Below this share of its key words, a sentence counts as not found.
const THIN = 0.15;

const score = (model, x) => 1 / (1 + Math.exp(-model.weights.reduce((s, w, i) => s + w * x[i], model.bias)));
/** The three numbers the second reader gives, as chances that add up to 1: [clash, backed, neither]. */
const chances = out => { const e = out.map(v => Math.exp(v - Math.max(...out))), all = e[0] + e[1] + e[2]; return e.map(v => v / all); };
/** What the second reader adds to the measurements. */
export const closer = (x, out) => { const [c, b] = chances(out); return [...x, c, b, out[0] - out[1], out[2] - out[1], c * (1 - x[0]), b * (1 - x[0])]; };

/** The part of the source a sentence rests on, as one piece of text for the second reader. */
export function premise(m, src) {
  const b = m.evidence[0], before = b > 0 && src.lines[b - 1].doc === src.lines[b].doc ? [b - 1] : [];
  return [...new Set([...before, ...m.evidence])].sort((p, q) => p - q).map(i => src.lines[i].text.replace(/\s+/g, ' ')).join(' ');
}

/**
 * The verdict on one measured sentence. `out` is what the second reader said about it, if it was asked.
 * marks point at the words that cause the verdict; fix is the sentence with the source's version put in.
 */
export function judge(text, m, src, out, cut = out ? CLOSE.cut : FAST.cut) {
  const [against, backed, neither] = out ? chances(out) : [];
  const clash = [...m.wrong, ...backed > 0.6 ? [] : m.turned].sort((a, b) => a.start - b.start).filter((c, i, all) => !i || c.start >= all[i - 1].end);
  const odd = [...m.absent.filter(a => a.elsewhere < 0), ...m.names.map(n => ({ why: 'name', start: n.start, end: n.start + n.raw.length, said: n.raw }))]
    .filter(a => !clash.some(c => a.start < c.end && a.end > c.start)).sort((a, b) => a.start - b.start);
  const d = out ? score(CLOSE, closer(m.x, out)) : score(FAST, m.x), unsure = !m.solid && (d > cut || !out && m.cover < THIN);
  const verdict = clash.length || !odd.length && unsure && against > neither && against > backed ? 'clash' : odd.length || unsure ? 'missing' : 'ok';
  const lines = clash.length ? [...new Set([...clash.map(c => c.line).filter(l => l >= 0), m.evidence[0]])] : verdict !== 'missing' || m.cover > 0.35 ? m.evidence : [];
  const fix = clash.length && !clash.some(c => c.byHand) ? clash.reduceRight((t, c) => t.slice(0, c.start) + (c.swap ?? c.source) + t.slice(c.end), text) : null;
  return { verdict: verdict === 'missing' && HEADING.test(text) && odd.every(a => a.why === 'count') ? 'skip' : verdict, marks: [...clash, ...odd], lines, fix, worked: m.worked, doubt: d };
}

/**
 * Check a whole text against the source.
 * verdict: 'ok' (the source says it), 'clash' (the source says something else), 'missing' (the source does not say it), 'skip' (nothing to check).
 * `heard` holds what the second reader said, by pair().
 */
export function checkText(text, src, heard) {
  let signed = false;
  return sentences(text).map(s => {
    const over = signed && s.text.split(/\s+/).length < 7;
    signed ||= CLOSING.test(s.text);
    const m = src.lines.length && !signed && !over ? measure(s.text, src) : null;
    if (!m) return { ...s, verdict: 'skip', marks: [], lines: [], fix: null, doubt: 0 };
    const pair = m.evidence.length ? [premise(m, src), s.text] : null;
    return { ...s, pair, ...judge(s.text, m, src, pair && heard?.get(pair.join('\n'))) };
  });
}
