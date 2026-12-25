// How good is Hunch? `npm run score` measures it and writes data/score.json, which the page shows.
// It downloads RAGTruth (MIT licence): real AI summaries whose mistakes were marked by people. From the test half of it:
//   - sentences marked as fine are checked as they are (every one that gets flagged is a false alarm),
//   - known mistakes are planted in them, one at a time,
//   - sentences people marked as wrong are checked as they are.
// The engine was tuned on the other half only. Takes about four minutes on four cores. `npm run score 50` is a quick look at 50 sentences of each kind, and writes nothing.
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { judge, measure, premise, readSource, sentences, terms } from '../js/check.js';
import { facts } from '../js/facts.js';
import { layout, tokenizer } from '../js/reader.js';

const here = p => new URL(p, import.meta.url);

if (!isMainThread) {
  const ort = await import('../vendor/ort.js');
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = { mjs: here('../vendor/ort-wasm.js').href };
  ort.env.wasm.wasmBinary = fs.readFileSync(here('../vendor/ort.wasm'));
  const model = gunzipSync(Buffer.concat([1, 2].map(n => fs.readFileSync(here(`../model/reader-${n}.bin`)))));
  const run = await ort.InferenceSession.create(new Uint8Array(model), { executionProviders: ['wasm'] });
  const ids = tokenizer(fs.readFileSync(here('../model/vocab.txt'), 'utf8')), big = a => new ort.Tensor('int64', BigInt64Array.from(a, BigInt), [1, a.length]);
  for (const [i, [source, sentence]] of workerData.pairs) {
    const p = layout(ids, source, sentence);
    const { logits } = await run.run({ input_ids: big(p.ids), token_type_ids: big(p.type), attention_mask: big(p.ids.map(() => 1)) });
    parentPort.postMessage([i, [...logits.data]]);
  }
  process.exit(0);
}

async function lines(name) {
  const file = here(`./data/${name}`);
  if (!fs.existsSync(file)) {
    console.log(`Downloading ${name}`);
    const r = await fetch(`https://raw.githubusercontent.com/ParticleMedia/RAGTruth/main/dataset/${name}`);
    if (!r.ok) throw new Error(`Could not download ${name}: ${r.status}`);
    fs.mkdirSync(here('./data/'), { recursive: true });
    fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  }
  return fs.readFileSync(file, 'utf8').trim().split('\n').map(l => JSON.parse(l));
}

let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = a => a[Math.floor(rnd() * a.length)];
const AUX = /\b(is|are|was|were|has|have|had|will|can|could|would|should|did|does)\b(?! not|n't)/, NOTS = /\b(is|are|was|were|has|have|had|will|can|could|would|should|did|does) not\b/;

const sources = new Map((await lines('source_info.jsonl')).map(d => [d.source_id, d])), rows = [], ready = new Map();
let last = null;
for (const r of await lines('response.jsonl')) {
  const s = sources.get(r.source_id);
  if (s.task_type !== 'Summary' || r.split !== 'test' || r.quality !== 'good') continue;
  if (!ready.has(r.source_id)) ready.set(r.source_id, readSource([{ name: 's', text: s.source_info }]));
  const src = ready.get(r.source_id), known = new Set(facts(s.source_info).map(f => f.v ?? f.y));
  const names = [...new Set(terms(s.source_info).filter(t => t.name && t.raw.length > 3 && !/^[A-Z]+$/.test(t.raw)).map(t => t.raw))];
  const add = (kind, text) => { const m = measure(text, src); if (m?.evidence.length) rows.push({ kind, text, m, src }); };
  const all = sentences(r.response);
  if (last && last[0] !== r.source_id && last[1].length) add('Sentences about something else', pick(last[1]));
  last = [r.source_id, all.map(c => c.text)];
  for (const { start, end, text } of all) {
    const marks = r.labels.filter(b => b.start < end && b.end > start);
    if (marks.length) { add(marks.some(b => /Baseless/.test(b.label_type)) ? 'Real: an AI made it up' : 'Real: an AI got it wrong', text); continue; }
    add('fine', text);
    const f = pick(facts(text).filter(f => !f.weak && f.kind !== 'code')), num = f && /\d[\d,.]*\d|\d/.exec(f.text);
    if (num) {
      const x = +num[0].replace(/,/g, '');
      let y = 0;
      for (let k = 0; k < 40 && (!y || y === x || known.has(y)); k++) y = Math.max(1, Math.round(x * (rnd() < 0.5 ? 0.5 + rnd() * 0.4 : 1.1 + rnd())) + k);
      if (y && y !== x && !known.has(y) && (f.kind !== 'date' || f.y === 0 || x < 32)) add('Changed numbers, amounts and dates', text.slice(0, f.start) + f.text.replace(num[0], String(f.kind === 'date' && x < 32 ? Math.min(y, 28) : y)) + text.slice(f.end));
    }
    const at = pick(terms(text).filter(t => t.name && t.raw.length > 3)), other = at && pick(names.filter(n => !text.includes(n))), put = w => text.slice(0, at.start) + w + text.slice(at.start + at.raw.length);
    if (other) { add('Two real names swapped', put(other)); add('Names from nowhere', put(pick(['Harrington', 'Okafor', 'Lindqvist', 'Moreau', 'Tanaka', 'Delgado']))); }
    const no = NOTS.exec(text), yes = AUX.exec(text);
    if (no) add('A “not” added or lost', text.slice(0, no.index) + no[1] + text.slice(no.index + no[0].length));
    else if (yes) add('A “not” added or lost', text.slice(0, yes.index + yes[0].length) + ' not' + text.slice(yes.index + yes[0].length));
  }
}

// The same number of sentences of each kind, picked at random.
const cap = +process.argv[2] || 500, count = {};
const picked = rows.map(r => [rnd(), r]).sort((a, b) => a[0] - b[0]).map(r => r[1]).filter(r => (count[r.kind] = (count[r.kind] || 0) + 1) <= (r.kind === 'fine' ? 2 * cap : cap));
const cores = Math.max(1, Math.min(8, availableParallelism())), jobs = Array.from({ length: cores }, () => []);
picked.forEach((r, i) => jobs[i % cores].push([i, [premise(r.m, r.src), r.text]]));
let done = 0;
await Promise.all(jobs.map(pairs => new Promise((ok, no) => {
  const w = new Worker(here('./score.mjs'), { workerData: { pairs } });
  w.on('message', ([i, out]) => { picked[i].out = out; if (++done % 500 === 0) console.log(`Read ${done} of ${picked.length}`); });
  w.on('error', no); w.on('exit', ok);
})));

const tally = {};
for (const { kind, text, m, src, out } of picked) {
  const t = tally[kind] ??= [0, 0, 0], bad = o => /clash|missing/.test(judge(text, m, src, o).verdict);
  t[0]++; t[1] += bad(); t[2] += bad(out);
}
// Rounded against Hunch: 499 of 500 is 99%, not 100%.
const pc = (t, k, round = Math.floor) => round(100 * t[k] / t[0]), ORDER = ['Names from nowhere', 'Changed numbers, amounts and dates', 'Sentences about something else', 'A “not” added or lost', 'Two real names swapped', 'Real: an AI made it up', 'Real: an AI got it wrong'];
const score = { all: picked.length, alarm: [pc(tally.fine, 1, Math.ceil), pc(tally.fine, 2, Math.ceil)], rows: ORDER.map(k => [k, pc(tally[k], 1), pc(tally[k], 2)]) };
console.log(`\n${'Caught'.padEnd(38)}instant  with the second reader`);
for (const [k, a, b] of score.rows) console.log(k.padEnd(38), String(a).padStart(4) + '%', String(b).padStart(8) + '%', `  (${tally[k][0]} sentences)`);
console.log('False alarms'.padEnd(38), String(score.alarm[0]).padStart(4) + '%', String(score.alarm[1]).padStart(8) + '%', `  (${tally.fine[0]} sentences)`);
if (!process.argv[2]) fs.writeFileSync(here('../data/score.json'), JSON.stringify(score) + '\n');
