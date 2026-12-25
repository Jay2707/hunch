// Turns a file into text, on this device. PDF pages are remembered so a quote can say which page it is on.

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** Pull the text out of a .docx: a zip whose word/document.xml holds the words. */
export async function docxText(buffer) {
  const v = new DataView(buffer), bytes = new Uint8Array(buffer);
  let e = buffer.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('This does not look like a Word .docx file.');
  let p = v.getUint32(e + 16, true);
  for (let n = v.getUint16(e + 10, true); n--;) {
    const nameLen = v.getUint16(p + 28, true);
    if (new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen)) === 'word/document.xml') {
      const local = v.getUint32(p + 42, true), start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      const packed = new Blob([bytes.subarray(start, start + v.getUint32(p + 20, true))]);
      const xml = v.getUint16(p + 10, true) === 0 ? await packed.text() : await new Response(packed.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
      return xml.replace(/<w:tab\/>|<\/w:tc>/g, '\t').replace(/<w:br[^>]*>/g, '\n').replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '')
        .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (m, d, h, n) => d || h ? String.fromCodePoint(d ? +d : parseInt(h, 16)) : ENTITIES[n] ?? m)
        .replace(/\n[ \t]*\t/g, '\t');
    }
    p += 46 + nameLen + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  throw new Error('This Word file has no readable text.');
}

/** A sentence that was wrapped over two lines becomes one line again. The length stays the same, so page positions still fit. */
export function unwrap(text) {
  const lines = text.split('\n'), long = lines.map(l => l.trim().length).filter(n => n > 20).sort((a, b) => a - b), full = long[Math.floor(long.length * 0.8)] || 0;
  if (full < 45) return text;
  return lines.reduce((out, l, i) => out + (i ? (wraps(lines[i - 1], l, full) ? ' ' : '\n') : '') + l, '');
}
const wraps = (a, b, full) => a.trim().length > full * 0.72 && a.trim().length < full * 1.6 && !/[.!?:]["”’)]?\s*$/.test(a) && b.trim() !== '' && !/^\s*(?:[-*•–#|]|\d+[.)]\s)/.test(b);

async function pdfText(buffer, onPage) {
  const pdf = await import('../vendor/pdf.js');
  pdf.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdf.worker.js', import.meta.url).href;
  const task = pdf.getDocument({ data: buffer });
  const pages = [];
  let text = '';
  try {
    const doc = await task.promise;
    for (let n = 1; n <= doc.numPages; n++) {
      pages.push(text.length);
      let y = null, page = '';
      for (const it of (await (await doc.getPage(n)).getTextContent()).items) {
        // A jump bigger than a line and a half is a new paragraph.
        if (y !== null && it.str && y - it.transform[5] > 1.6 * (it.height || 12)) page += '\n';
        page += it.str + (it.hasEOL ? '\n' : '');
        if (it.str) y = it.transform[5];
      }
      text += unwrap(page) + '\n\n';
      onPage?.(n, doc.numPages);
    }
  } finally { task.destroy(); }
  return { text, pages };
}

/** File -> { name, text, pages? } */
export async function readFile(file, onPage) {
  const ext = file.name.toLowerCase().split('.').pop();
  let text, pages;
  if (ext === 'pdf') ({ text, pages } = await pdfText(await file.arrayBuffer(), onPage));
  else if (ext === 'docx') text = await docxText(await file.arrayBuffer());
  else if (ext === 'html' || ext === 'htm') {
    const d = new DOMParser().parseFromString(await file.text(), 'text/html');
    d.querySelectorAll('script,style,noscript').forEach(n => n.remove());
    text = d.body.innerText ?? d.body.textContent;
  } else {
    text = await file.text();
    if (text.slice(0, 4000).includes('\0')) throw new Error(`Hunch can’t read .${ext} files. Use a PDF, a Word file (.docx) or plain text.`);
    text = unwrap(text.replace(/\r\n?/g, '\n'));
  }
  if (!text.trim()) throw new Error(ext === 'pdf' ? 'There is no text in this PDF. It is probably a scan, so there are only pictures of words.' : 'There is no text in this file.');
  return { name: file.name, text, pages };
}
