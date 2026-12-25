// Drives the real page in a browser. Needs Playwright (`npm i -D playwright`), and is skipped without it.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const load = () => { for (const from of [import.meta.url, '/']) try { return createRequire(from)('playwright'); } catch { /* try the next place */ } };
const pw = load(), skip = pw ? false : 'Playwright is not installed';
const port = 4400 + Math.floor(Math.random() * 500), home = `http://localhost:${port}/`;
let server, browser, foreign = [], errors = [];

before(async () => {
  if (skip) return;
  server = spawn('node', ['serve.mjs'], { cwd: new URL('..', import.meta.url), env: { ...process.env, PORT: port } });
  await new Promise(ok => server.stdout.once('data', ok));
  browser = await pw.chromium.launch();
});
after(async () => { await browser?.close(); server?.kill(); });

async function open(options = {}, path = '') {
  const c = await browser.newContext({ viewport: { width: 1360, height: 860 }, permissions: ['clipboard-read', 'clipboard-write'], reducedMotion: 'reduce', ...options }), p = await c.newPage();
  p.on('request', r => { if (/^http/.test(r.url()) && !r.url().startsWith(home)) foreign.push(r.url()); });
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(home + path);
  return p;
}
const text = (p, id) => p.locator('#' + id).innerText();
const verdict = (p, want) => p.waitForFunction(w => document.getElementById('verdict').textContent === w, want, { timeout: 5000 });
const clip = p => p.evaluate(() => navigator.clipboard.readText());

test('example: find, fix, take out, undo, copy with sources', { skip }, async () => {
  const p = await open();
  await p.click('#demo');
  await verdict(p, '4 sentences don’t hold.');
  assert.match(await text(p, 'fix'), /The source says £18,500, not £15,800/);
  await p.getByRole('button', { name: 'Change to £18,500' }).click();
  await verdict(p, '3 sentences don’t hold.');
  await p.getByRole('button', { name: 'Undo' }).click();
  await verdict(p, '4 sentences don’t hold.');
  await p.click('#fix-all');
  await verdict(p, '1 sentence doesn’t hold.');
  assert.match(await text(p, 'fix'), /never mentions June/);
  await p.click('#copy');
  assert.match(await text(p, 'toast'), /1 sentence is still open/);
  await p.getByRole('button', { name: 'Take it out' }).click();
  await verdict(p, 'Every sentence holds.');
  await p.click('#cite');
  const out = await clip(p);
  assert.match(out, /£18,500, and anything above that needs Amara's approval\. \[\d\]/);
  assert.match(out, /\nSources\n\[1\] “.+” \(meeting-notes\.txt\)/);
  assert.doesNotMatch(out, /June|15,800|no source/);
});

test('paste both texts, edit one sentence, leave one', { skip }, async () => {
  const p = await open({}, '#check');
  await p.fill('#ai', 'The shop opens at 9 am. It sells 40 kinds of bread. Dogs are welcome inside.');
  await verdict(p, 'Now add the source.');
  await p.fill('#src', 'The shop opens at 9 am every day. It sells 14 kinds of bread. Dogs must wait outside.');
  await p.waitForFunction(() => /don|doesn/.test(document.getElementById('verdict').textContent));
  assert.match(await text(p, 'fix'), /14/);
  await p.getByRole('button', { name: 'Edit', exact: true }).click();
  await p.keyboard.press('Control+A');
  await p.keyboard.type('It sells 14 kinds of bread.');
  await p.keyboard.press('Enter');
  assert.match(await text(p, 'marked'), /It sells 14 kinds of bread\. Dogs/);
  await p.click('#reset');
  await verdict(p, 'Paste the text. Add the source.');
});

test('PDF pages, Word and text files', { skip }, async () => {
  const p = await open({}, '#check'), maker = await browser.newPage();
  await maker.setContent('<p>The deposit is £1,315 and it is due on 1 March.</p><p style="break-before:page">A lost key costs £18 to replace.</p>');
  const pdf = await maker.pdf();
  const choose = async (button, file) => { const [c] = await Promise.all([p.waitForEvent('filechooser'), p.click(button)]); await c.setFiles(file); };
  await choose('#open', { name: 'draft.txt', mimeType: 'text/plain', buffer: Buffer.from('The deposit is £1,315. A lost key costs £81.') });
  await verdict(p, 'Now add the source.');
  await choose('#add', { name: 'lease.pdf', mimeType: 'application/pdf', buffer: pdf });
  await verdict(p, '1 sentence doesn’t hold.');
  assert.match(await text(p, 'fix'), /£18, not £81[\s\S]*lease\.pdf, page 2/);
  await choose('#add', { name: 'more.txt', mimeType: 'text/plain', buffer: Buffer.from('The garden is shared.') });
  await p.waitForFunction(() => /more\.txt/.test(document.getElementById('lines').textContent));
  await choose('#add', { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71, 0, 0, 0, 1]) });
  await p.waitForFunction(() => /can’t read \.png/.test(document.getElementById('toast').textContent));
});

test('the second reader finds a clash of meaning that the instant check cannot', { skip, timeout: 60000 }, async () => {
  const p = await open({}, '#check');
  await p.fill('#ai', 'The museum in Oslo was delighted with the plan for the new hall.');
  await p.fill('#src', 'The museum in Oslo hated the plan for the new hall.');
  await verdict(p, 'Every sentence holds.');
  await p.click('#second');
  await p.waitForFunction(() => /Read 1 sentence/.test(document.getElementById('second-note').textContent), null, { timeout: 45000 });
  assert.match(await text(p, 'verdict'), /1 sentence doesn’t hold/);
  assert.match(await text(p, 'fix'), /seems to say something else/);
});

test('works with the keyboard and fits a small phone', { skip }, async () => {
  const p = await open({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
  await p.click('#demo');
  await verdict(p, '4 sentences don’t hold.');
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 360);
  const small = await p.evaluate(() => [...document.querySelectorAll('button, .btn, input, nav a')].filter(n => n.offsetParent && n.type !== 'checkbox' && n.getBoundingClientRect().height < 43.5).map(n => n.textContent));
  assert.deepEqual(small, []);
  await p.locator('#marked .s.missing').focus();
  await p.keyboard.press('Enter');
  assert.match(await text(p, 'fix'), /never mentions June/);
  assert.equal(await p.evaluate(() => document.activeElement.textContent), 'Take it out');
});

test('works offline after the first visit', { skip }, async () => {
  const p = await open();
  await p.evaluate(async () => { await navigator.serviceWorker.ready; for (let i = 0; i < 50 && !(await (await caches.open('hunch-4')).match('vendor/pdf.worker.js')); i++) await new Promise(r => setTimeout(r, 100)); });
  await p.context().setOffline(true);
  await p.reload();
  await p.click('#demo');
  await verdict(p, '4 sentences don’t hold.');
});

test('no errors, and nothing was asked of any other server', { skip }, () => {
  assert.deepEqual(errors, []);
  assert.deepEqual(foreign, []);
});
