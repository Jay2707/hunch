// Finds the hard facts in a sentence (amounts, dates, times, lengths of time, plain numbers) and says when two are the same.
// "£1.2m" is 1,200,000. "Two weeks" is 14 days. "March 5th" is 5 March.

const MONTHS = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const month = s => ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(s.slice(0, 3).toLowerCase()) + 1;
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const BIG = { hundred: 100, dozen: 12, k: 1e3, thousand: 1e3, lakh: 1e5, lakhs: 1e5, m: 1e6, mn: 1e6, million: 1e6, crore: 1e7, crores: 1e7, bn: 1e9, b: 1e9, billion: 1e9, tn: 1e12, trillion: 1e12 };
const SMALL = [...ONES.slice(1), ...TENS].sort((a, b) => b.length - a.length).join('|');
// "twenty-five", "two hundred and fifty", "three million"
const SPELLED = `(?:${SMALL})(?:[\\s-]+(?:(?:and\\s+)?(?:${SMALL})|hundred|thousand|million|billion|lakhs?|crores?|dozen))*`;
const DIGITS = String.raw`\d{1,3}(?:,\d{2,3})+(?:\.\d+)?|\d+(?:\.\d+)?`;
const UNITS = { second: ['min', 1 / 60], sec: ['min', 1 / 60], minute: ['min', 1], min: ['min', 1], hour: ['min', 60], hr: ['min', 60], day: ['min', 1440], night: ['min', 1440], week: ['min', 10080], fortnight: ['min', 20160], month: ['mon', 1], year: ['mon', 12], yr: ['mon', 12] };
const CASH = { '£': '£', gbp: '£', pound: '£', '$': '$', usd: '$', dollar: '$', '€': '€', eur: '€', euro: '€', '₹': '₹', rs: '₹', 'rs.': '₹', inr: '₹', rupee: '₹', '¥': '¥', yen: '¥' };

const DATES = [
  [/\b(\d{4})-(\d\d)-(\d\d)\b/g, m => ({ y: +m[1], m: +m[2], d: +m[3] })],
  [/\b(\d{1,2})[/.](\d{1,2})[/.](\d{4}|\d\d)\b/g, m => { const us = +m[2] > 12; return { d: +m[us ? 2 : 1], m: +m[us ? 1 : 2], y: +m[3] < 100 ? 2000 + +m[3] : +m[3], loose: true }; }], // 03/14/2025 can only be 14 March
  [new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTHS})\\b\\.?(?:,?\\s+(\\d{4})\\b)?`, 'gi'), m => ({ d: +m[1], m: month(m[2]), y: +m[3] || 0 })],
  [new RegExp(`\\b(${MONTHS})\\b\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?!:)(?:,?\\s+(\\d{4})\\b)?`, 'gi'), m => ({ d: +m[2], m: month(m[1]), y: +m[3] || 0 })],
  [new RegExp(`\\b(${MONTHS})\\b\\.?,?\\s+((?:19|20)\\d\\d)\\b`, 'gi'), m => ({ d: 0, m: month(m[1]), y: +m[2] })],
];
const WEEKDAY = /\b(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\b/g;
const MONTH = /\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\b/g;
const CLOCK = /\b(\d{1,2})(?:[:.](\d\d))?\s*([ap])\.?m\b\.?|\b([01]?\d|2[0-3]):([0-5]\d)\b|\b(noon|midday|midnight)\b/gi;
const PHONE = /(?<![\w.])\+?\(?\d[\d\s().-]{7,}\d(?!\w)/g;
const REF = /\b(?:section|clause|article|chapter|page|figure|table|appendix|schedule|paragraph|item|step|no\.|number|#)\s*(\d+(?:\.\d+)*(?:\([a-z\d]+\))?)/gi;
const NUMBER = new RegExp(`(£|\\$|€|₹|¥|\\b(?:rs\\.?|inr|usd|gbp|eur)\\s?)?\\s?(?:(?<![\\w.,]|(?<!(?<!\\d{3})\\d)-)(${DIGITS})|\\b(${SPELLED})\\b)(?:\\s?-?(k|mn|m|bn|b|tn|hundred|thousand|million|billion|trillion|lakhs?|crores?|dozen)\\b)?(\\s?%|\\s?per\\s?cent\\b)?`, 'gi');

const OFTEN = new RegExp(`\\b(?:(once|twice|thrice)|(${DIGITS}|${SPELLED})\\s+times)\\s+(?:(?:a|an|per|each|every)\\s+)?(hour|day|dai|week|month|year|annual)(?:ly)?\\b`, 'gi');

const PER = /^(?:\s+interest)?(?:\s*\/\s*|\s+(?:per|an?|each|every)\s+)(hour|day|night|week|month|year|annum)\b|^\s+(hour|dai|week|month|year|annual)ly\b/i;
const A_YEAR = { year: 1, month: 12, week: 52 };
// "INV-2041", "room B204"
const TAG = /\b(?:[A-Z]{1,5}[-/]?|[A-Z]{2,5} )\d{3,}(?:[-/]\d+)*\b/g;

const FIRSTS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
const ORDINAL = new RegExp(`\\b(?:(\\d+)(?:st|nd|rd|th)|${FIRSTS.join('|')})\\b`, 'gi');

const spelled = s => {
  let total = 0, part = 0;
  for (const w of s.toLowerCase().split(/[\s-]+/)) {
    if (w === 'and') continue;
    const one = ONES.indexOf(w), ten = TENS.indexOf(w);
    if (one >= 0) part += one;
    else if (ten >= 0) part += 20 + ten * 10;
    else if (w === 'hundred' || w === 'dozen') part = (part || 1) * BIG[w];
    else { total += (part || 1) * BIG[w]; part = 0; }
  }
  return total + part;
};

/** All facts in a text: [{ kind, start, end, text, ... }], in order, never overlapping. */
export function facts(text) {
  const out = [], free = (a, b) => !out.some(f => a < f.end && b > f.start);
  const add = (kind, start, raw, more) => {
    const lead = raw.length - raw.trimStart().length, t = raw.trim().replace(/(?<!\b[ap]\.?m)[.,]$/i, '');
    if (t && free(start + lead, start + lead + t.length)) out.push({ kind, start: start + lead, end: start + lead + t.length, text: t, ...more });
  };
  for (const [re, get] of DATES) for (const m of text.matchAll(re)) {
    const v = get(m);
    if (v.m <= 12 && v.d <= 31) add('date', m.index, m[0], v);
  }
  for (const m of text.matchAll(WEEKDAY)) add('day', m.index, m[0], { v: m[1].slice(0, 2) });
  for (const m of text.matchAll(MONTH)) if (m.index) add('date', m.index, m[0], { d: 0, m: month(m[0]), y: 0 });
  for (const m of text.matchAll(CLOCK)) {
    const v = m[6] ? (/night/i.test(m[6]) ? 0 : 720) : m[3] ? (+m[1] % 12 + (/p/i.test(m[3]) ? 12 : 0)) * 60 + +(m[2] || 0) : +m[4] * 60 + +m[5];
    add('time', m.index, m[0], { v });
  }
  for (const m of text.matchAll(/\bQ([1-4])\b/g)) add('ordinal', m.index, m[0], { v: +m[1], weak: true }); // "Q3", "the third quarter"
  for (const m of text.matchAll(PHONE)) if (m[0].replace(/\D/g, '').length >= 9) add('code', m.index, m[0], { v: m[0].replace(/\D/g, '') });
  for (const m of text.matchAll(TAG)) if (!CASH[m[0].match(/^[A-Z]+/)[0].toLowerCase()]) add('code', m.index, m[0], { v: m[0].replace(/[-/ ]/g, '').toLowerCase() });
  for (const m of text.matchAll(REF)) add('code', m.index + m[0].length - m[1].length, m[1], { v: m[1].toLowerCase() });
  // "Twice a day" and "three times daily".
  for (const m of text.matchAll(OFTEN)) add('often', m.index, m[0], { v: m[1] ? ['once', 'twice', 'thrice'].indexOf(m[1].toLowerCase()) + 1 : +m[2] || spelled(m[2]), dim: m[3].toLowerCase().replace('dai', 'day').replace('annual', 'year'), weak: true });
  for (const m of text.matchAll(NUMBER)) {
    const after = text.slice(m.index + m[0].length), before = text.slice(0, m.index);
    let v = m[2] ? +m[2].replace(/,/g, '') : spelled(m[3]);
    if (m[4]) v *= BIG[m[4].toLowerCase()];
    v = +v.toPrecision(12);
    const cash = m[1] ? CASH[m[1].trim().toLowerCase()] : CASH[/^\s?(pound|dollar|euro|rupee|yen|usd|gbp|eur|inr)s?\b/i.exec(after)?.[1].toLowerCase()];
    // "£34,500 a year" and "2% per month" are about the time as well.
    const p = PER.exec(after), per = (p?.[1] || p?.[2])?.toLowerCase().replace('dai', 'day').replace(/^ann.*/, 'year'), whole = m[0] + (p?.[0] || '');
    if (cash) { add('money', m.index, whole, { v, cash, per }); continue; }
    if (m[5]) { add('percent', m.index, whole, { v, per }); continue; }
    if (/^\s?percentage points?\b/i.test(after)) { add('percent', m.index, m[0], { v }); continue; }
    // "30 calendar days", "a two-week trial"
    const u = /^[\s-]*(?:(?:calendar|working|business|full|consecutive|more|additional|extra)\s+)?([a-z]+?)s?(?:['’]s?(?=\s|$))?(?![a-z])/i.exec(after);
    const unit = u && UNITS[u[1].toLowerCase()];
    if (unit) { add('span', m.index, m[0] + u[0], { v: +(v * unit[1]).toPrecision(12), dim: unit[0], n: m[0].trim() }); continue; }
    // "one" is a number in "one designer", not in "one of them" or "at one point".
    if (/^one$/i.test(m[3]) && !m[4] && !/^\s+(?!(?:another|that|which|where|when|thing|side|hand|reason|point|time|more|with|from|person|than|most|last|final|other|such)\b)[a-z]{4,}/.test(after)) continue;
    // Not a figure: "COVID-19", "Q3", list markers.
    if (m[2] && /[A-Za-z]-$/.test(before)) continue;
    if (m[2] && /^\s*$/.test(before.split('\n').pop()) && /^[.)]\s/.test(after)) continue;
    if (m[2] && v >= 1500 && v <= 2099 && /^\d{4}$/.test(m[2])) { add('date', m.index, m[0], { d: 0, m: 0, y: v }); continue; }
    add('count', m.index, m[0], { v, weak: !!m[3] && v <= 12 });
  }
  for (const m of text.matchAll(ORDINAL)) add('ordinal', m.index, m[0], { v: +m[1] || FIRSTS.indexOf(m[0].toLowerCase()) + 1, dim: UNITS[/^\s+([a-z]+)/.exec(text.slice(m.index + m[0].length))?.[1]]?.[0], weak: true });
  return out.sort((a, b) => a.start - b.start);
}

const ABOUT = /\b(about|around|roughly|approximately|approx\.?|nearly|almost|some|over|more than|close to|just under|just over|up to)\s*(?:[£$€₹¥]\s?)?$/i;
/** Does `text` hedge the fact it holds, as in "about 40 people"? */
export const hedged = (text, f) => ABOUT.test(text.slice(0, f.start));

/** Do two facts say the same thing? `loose` lets "about 1.2 million" stand for 1,234,567. */
export function same(a, b, loose) {
  if (a.kind === 'date' && b.kind === 'date') {
    const fits = (d, m) => (!a.d || !d || a.d === d) && (!a.m || !m || a.m === m);
    if (a.y && a.y !== b.y) return false; // a year the source never gave is an addition
    if (a.d && !b.d || a.m && !b.m) return false;
    return fits(b.d, b.m) || !!(a.loose || b.loose) && fits(b.m, b.d);
  }
  if (a.per && b.per && a.per !== b.per) return a.cash === b.cash && A_YEAR[a.per] && Math.abs(a.v * A_YEAR[a.per] - b.v * A_YEAR[b.per]) <= 0.01 * b.v * A_YEAR[b.per]; // "£2,875 a month" is £34,500 a year
  const near = (x, y) => x === y || !!loose && Math.abs(x - y) <= 0.06 * Math.max(Math.abs(x), Math.abs(y));
  if (a.kind === 'span' && b.kind === 'span') return a.dim === b.dim && near(a.v, b.v);
  if (a.kind === 'money' && b.kind === 'money') return a.cash === b.cash && near(a.v, b.v);
  if (a.kind === 'code' || b.kind === 'code') return String(a.v) === String(b.v);
  if (a.kind === 'day' || b.kind === 'day') return a.v === b.v;
  if (a.kind === 'often' && b.kind === 'often') return a.dim === b.dim && a.v === b.v;
  if (a.kind === b.kind) return near(a.v, b.v);
  if (b.kind === 'ordinal' && a.kind === 'span') return a.dim === b.dim && (+a.n === b.v || ONES.indexOf(a.n?.toLowerCase()) === b.v); // "four years", "in its fourth year"
  // "1,200" in a table can back "£1,200" in a sentence.
  const plain = f => (f.kind === 'count' || f.kind === 'date' && !f.d && !f.m) ? (f.v ?? f.y) : null; // a bare year counts as a plain number
  if (plain(a) !== null || plain(b) !== null) {
    if (a.kind === 'time' || b.kind === 'time') return false;
    if (a.kind === 'date' && a.m || b.kind === 'date' && b.m) return false;
    const val = f => f.kind === 'span' ? +(f.n?.replace(/,/g, '')) || f.v : f.v ?? f.y;
    return near(val(a), val(b));
  }
  return false;
}
