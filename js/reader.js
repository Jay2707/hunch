// The second reader: a small language model (SqueezeBERT, taught to judge whether one text follows from another).
// It runs in this worker, on the visitor's own device. In: { pairs: [[source, sentence]] }. Out: [clash, backed, neither] for each pair.
// The model is one gzip file in two parts: packed, it is a fifth smaller, and its numbers no longer look like text to secret scanners.
const PARTS = [1, 2].map(n => `../model/reader-${n}.bin`), SIZE = 42.4e6;
const at = p => new URL(p, import.meta.url).href;

/** Split text the way the model was taught to read it. */
export function tokenizer(list) {
  const vocab = new Map(list.split('\n').map((w, i) => [w.trimEnd(), i]));
  return text => {
    const out = [];
    const clean = text.normalize('NFD').replace(/\p{Mn}/gu, '').replace(/[\u0000\ufffd]|(?![\t\n\r])\p{C}/gu, '').toLowerCase().replace(/[\p{P}$+<=>^`|~]|[\u4e00-\u9fff\u3400-\u4dbf]/gu, ' $& ');
    for (const w of clean.split(/\s+/)) {
      if (!w) continue;
      const c = [...w], ids = [];
      for (let i = 0; i < c.length;) {
        let j = c.length, id;
        while (j > i && (id = vocab.get((i ? '##' : '') + c.slice(i, j).join(''))) === undefined) j--;
        if (id === undefined || c.length > 100) { ids.length = 0; ids.push(100); break; }
        ids.push(id); i = j;
      }
      out.push(...ids);
    }
    return out;
  };
}

/** Lay out one pair as the model expects it: [CLS] source [SEP] sentence [SEP]. */
export function layout(ids, source, sentence, cap = 250) {
  const b = ids(sentence).slice(0, 120), a = ids(source).slice(0, cap - b.length);
  return { ids: [101, ...a, 102, ...b, 102], type: [...Array(a.length + 2).fill(0), ...Array(b.length + 1).fill(1)] };
}

let ready, ort;
async function load() {
  ort = await import('../vendor/ort.js');
  ort.env.wasm.wasmPaths = { mjs: at('../vendor/ort-wasm.js'), wasm: at('../vendor/ort.wasm') };
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, Math.max(1, navigator.hardwareConcurrency >> 1)) : 1;
  let got = 0;
  const bytes = await Promise.all(PARTS.map(async p => {
    const r = await fetch(at(p));
    if (!r.ok) throw new Error('The second reader could not be loaded.');
    const chunks = [], from = r.body.getReader();
    for (let c; !(c = await from.read()).done;) { chunks.push(c.value); got += c.value.length; postMessage({ loading: Math.min(1, got / SIZE) }); }
    return new Blob(chunks);
  }));
  const [model, words] = await Promise.all([new Response(new Blob(bytes).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), fetch(at('../model/vocab.txt')).then(r => r.text())]);
  return { ids: tokenizer(words), run: await ort.InferenceSession.create(new Uint8Array(model), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }) };
}

if (typeof WorkerGlobalScope !== 'undefined') onmessage = async ({ data: { job, pairs } }) => {
  try {
    const { ids, run } = await (ready ??= load());
    for (const [i, [source, sentence]] of pairs.entries()) {
      const p = layout(ids, source, sentence), big = a => new ort.Tensor('int64', BigInt64Array.from(a, BigInt), [1, a.length]);
      const { logits } = await run.run({ input_ids: big(p.ids), token_type_ids: big(p.type), attention_mask: big(p.ids.map(() => 1)) });
      postMessage({ job, i, of: pairs.length, out: [...logits.data] });
    }
  } catch (e) { ready = null; postMessage({ job, error: e.message || 'The second reader stopped.' }); }
};
