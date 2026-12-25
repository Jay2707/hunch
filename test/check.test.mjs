import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { checkText, readSource, sentences } from '../js/check.js';
import { facts, same } from '../js/facts.js';
import { docxText, unwrap } from '../js/files.js';
import { layout, tokenizer } from '../js/reader.js';
import { KINDS, SAMPLES } from '../js/samples.js';

const against = (ai, source, heard) => checkText(ai, readSource([{ name: 'source', text: source }]), heard);
const one = (ai, source, heard) => against(ai, source, heard)[0];

test('the examples: every planted mistake is found, and nothing else', () => {
  const want = {
    notes: ['£15,800', 'offer', '30 days', 'June'],
    letter: ['43%', 'five', 'fluent', '2024'],
    lease: ['30 days', 'deducted', 'two years', 'one month'],
    sales: ['12%', '£973,700', 'rose', 'included', '20 November', ''],
  };
  for (const s of SAMPLES) {
    const source = s.source ?? fs.readFileSync(new URL('../' + s.file, import.meta.url), 'utf8');
    const bad = against(s.ai, source).filter(c => c.verdict === 'clash' || c.verdict === 'missing');
    assert.deepEqual(bad.map(c => (c.marks[0]?.said || '').replace(/['’]s?$/, '')), want[s.id], s.id);
  }
});

test('the kinds shown on the page are really caught', () => {
  for (const k of KINDS) assert.match(one(k.ai, k.source).verdict, /clash|missing/, k.label);
});

test('a fix puts the source’s version in and then holds', () => {
  const source = 'The budget is £18,500. We will not offer weekend support. Either side may end it with 60 days’ notice.';
  for (const ai of ['The budget is £15,800.', 'We will offer weekend support.', 'Either side may end it with 30 days’ notice.']) {
    const c = one(ai, source);
    assert.equal(c.verdict, 'clash', ai);
    assert.equal(one(c.fix, source).verdict, 'ok', c.fix);
  }
});

test('the same thing in other words is not a mistake', () => {
  for (const [ai, source] of [
    ['The budget is £1.2 million.', 'The budget for the year is £1,200,000.'],
    ['You have two weeks to reply.', 'You must reply within 14 days. You have until then.'],
    ['None were taken to hospital.', 'No one was taken to hospital, she said.'],
    ['The office opens on 3 March 2026.', 'The office opens on 03/03/2026.'],
    ['Smoking is not allowed indoors.', 'Smoking is forbidden indoors.'],
  ]) assert.equal(one(ai, source).verdict, 'ok', ai);
});

test('amounts, dates and lengths of time are compared by value', () => {
  const eq = (a, b) => same(facts(a)[0], facts(b)[0]);
  assert.ok(eq('£1.2m', '£1,200,000'));
  assert.ok(eq('12 March 2025', '12/03/2025'));
  assert.ok(eq('two weeks', '14 days'));
  assert.ok(!eq('£18,500', '£15,800'));
  assert.ok(!eq('$20', '£20'));
});

test('sums: a right one passes, a wrong one gets the right answer', () => {
  const source = 'Region, Revenue\nNorth, £412,000\nSouth, £365,500\nOnline, £598,200\nTotal, £1,375,700\n\nThe average order was £1,150, compared with £1,090 in the second quarter.';
  for (const ai of ['Together, online and the South made £963,700.', 'Online made up about 43% of total revenue.', 'The average order rose by £60 on the second quarter.', 'Online made £232,700 more than the South.']) {
    const c = one(ai, source);
    assert.equal(c.verdict, 'ok', ai);
    assert.equal(c.worked.length, 1, ai);
  }
  assert.equal(one('Together, online and the South made £973,700.', source).fix, 'Together, online and the South made £963,700.');
  assert.equal(one('The average order rose by £80 on the second quarter.', source).fix, 'The average order rose by £60 on the second quarter.');
  assert.notEqual(one('Online made up 53% of total revenue.', source).verdict, 'ok');
});

test('headings and small talk are left alone, bullets are not', () => {
  const source = 'The deposit is £1,315. The tenancy runs for twelve months from 1 March. In the third quarter rent stays the same.';
  const seen = against('## 🏠 Lease at a glance\n\n**Key terms**\n\n- **Deposit:** £1,315\n- Free parking for two cars\n\nIn Q3 the rent stays the same.\n\nWould you like me to go through any clause?', source);
  assert.deepEqual(seen.map(c => c.verdict), ['skip', 'skip', 'ok', 'missing', 'ok', 'skip']);
});

test('the right name in the wrong role', () => {
  const c = one('Mrs Kulkarni is the treasurer.', 'Mr Deshpande is the treasurer and Mrs Kulkarni is the secretary.');
  assert.equal(c.verdict, 'clash');
  assert.equal(c.marks[0].source, 'Deshpande');
  assert.equal(one('Mrs Kulkarni is the secretary.', 'Mr Deshpande is the treasurer and Mrs Kulkarni is the secretary.').verdict, 'ok');
});

test('the wrong person: a task that belongs to someone else', () => {
  const notes = 'Present: Lena, Marcus, Priyanka Rao, Owen. Marcus will send the revised quote to the client by Friday. Priyanka is writing the test plan. According to Reuters, the company will cut 300 jobs. Acme makes chairs in Leeds.';
  assert.equal(one('Priyanka will send the revised quote to the client by Friday.', notes).fix, 'Marcus will send the revised quote to the client by Friday.');
  assert.equal(one('Marcus is writing the test plan.', notes).fix, 'Priyanka is writing the test plan.');
  for (const ai of ['Ms Rao is writing the test plan.', 'Acme will cut 300 jobs.', 'The revised quote will be sent by Marcus.']) assert.equal(one(ai, notes).verdict, 'ok', ai);
});

test('a letter that promises more than the CV', () => {
  const cv = 'Works with one designer and two freelance writers.\nSkills: basic Google Analytics, Swedish (native), Spanish (beginner)';
  const c = one('I speak Swedish and fluent Spanish, and I am an expert in Google Analytics.', cv);
  assert.deepEqual(c.marks.map(m => [m.said, m.source]), [['fluent', 'beginner'], ['expert', 'basic']]);
  assert.equal(c.fix, null);
  assert.deepEqual(one('I manage a team of five designers.', cv).marks.map(m => [m.said, m.source]), [['five', 'one']]);
  assert.deepEqual(against('Dear Ms Holt,\n\nI work with two freelance writers.\n\nThank you for your time.\n\nKind regards,\nMaya Lindqvist', cv).map(c => c.verdict), ['skip', 'ok', 'skip', 'skip', 'skip']);
});

test('sentences are not cut at Dr., No. or decimals', () => {
  assert.equal(sentences('Dr. Shah paid 4.5% on No. 5. It closed.').length, 2);
});

test('the second reader can clear a false "not" and raise a clash of meaning', () => {
  const source = 'The museum turned the offer down.', ai = 'The museum welcomed the offer.';
  const { pair } = one(ai, source), heard = new Map([[pair.join('\n'), [4, -3, -2]]]);
  const c = one(ai, source, heard);
  assert.equal(c.verdict, 'clash');
  assert.equal(c.fix, null);
  const no = one('Smoking is allowed on the balcony.', 'Smoking is not allowed on the balcony.');
  assert.equal(no.verdict, 'clash');
  assert.equal(one('Smoking is allowed on the balcony.', 'Smoking is not allowed on the balcony.', new Map([[no.pair.join('\n'), [-3, 5, -2]]])).verdict, 'ok');
});

test('text is split into the pieces the model knows', () => {
  const ids = tokenizer(fs.readFileSync(new URL('../model/vocab.txt', import.meta.url), 'utf8'));
  const want = JSON.parse(fs.readFileSync(new URL('./tokens.json', import.meta.url), 'utf8')); // made with the reference tokenizer
  for (const [text, list] of want) assert.deepEqual(ids(text), list, text);
  const p = layout(ids, 'a b', 'c');
  assert.equal(p.ids.length, p.type.length);
  assert.deepEqual(p.type, [0, 0, 0, 0, 1, 1]);
  assert.ok(layout(ids, 'word '.repeat(900), 'c').ids.length <= 253);
});

test('Word files and wrapped lines', async () => {
  // The smallest possible .docx: one stored file, one directory entry, one end record.
  const name = Buffer.from('word/document.xml'), xml = Buffer.from('<w:p><w:t>Rent &amp; deposit</w:t></w:p><w:p><w:t>£1,140</w:t></w:p>'), local = Buffer.alloc(30), dir = Buffer.alloc(46), end = Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50); local.writeUInt16LE(name.length, 26);
  dir.writeUInt32LE(0x02014b50); dir.writeUInt32LE(xml.length, 20); dir.writeUInt16LE(name.length, 28);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(1, 10); end.writeUInt32LE(30 + name.length + xml.length, 16);
  const file = new Uint8Array(Buffer.concat([local, name, xml, dir, name, end]));
  assert.equal(await docxText(file.buffer), 'Rent & deposit\n£1,140\n');
  await assert.rejects(docxText(new Uint8Array(40).buffer), /Word/);
  const long = 'The tenant pays the landlord a deposit before moving in, and the\nlandlord places it in a scheme that the government approved in\n2007. It is returned at the end.\n\n- one\n- two';
  assert.match(unwrap(long), /and the landlord places/);
  assert.match(unwrap(long), /\n\n- one\n- two$/);
  assert.equal(unwrap(long).length, long.length);
});

test('which way a percentage went, ranges, how often, and US dates', () => {
  const sales = 'The company earned ₹1,250 crore, up 12.5% on the year, while costs fell 4%.';
  assert.deepEqual(one('Revenue fell by 12.5%.', sales).marks.map(m => [m.said, m.source]), [['fell', 'up']]);
  for (const ai of ['Earnings rose by 12.5%.', 'Costs dropped 4%.', 'The company earned ₹12.5 billion.']) assert.equal(one(ai, sales).verdict, 'ok', ai);
  const pills = 'Take 5 mg twice a day for 8-10 weeks. The trial was signed off on 03/14/2025.';
  assert.equal(one('Take 5 mg three times a day.', pills).fix, 'Take 5 mg twice a day.');
  for (const ai of ['Take 5 mg twice daily.', 'Take 5 mg for 8 to 10 weeks.', 'The trial was signed off on March 14, 2025.']) assert.equal(one(ai, pills).verdict, 'ok', ai);
  assert.equal(one('Take 5 mg for 8 to 12 weeks.', pills).verdict, 'clash');
});

test('per month or per year, reference numbers, "more A than B", started or stopped, whose task', () => {
  const src = 'Invoice INV-2041. The salary is £34,500 per year. The effect was larger for first-year students than for final-year students. Students who slept badly scored 9 points lower. He stopped smoking in 2019. The backend was merged by Arjun. Fatima owns the payment API. You get 25 days off plus bank holidays.';
  const swaps = { 'The salary is £34,500 per month.': ['£34,500 per month', '£34,500 per year'], 'The effect was larger for final-year students than for first-year students.': ['for first-year students', 'for final-year students'], 'Students who slept badly scored 9 points higher.': ['higher', 'lower'], 'He started smoking in 2019.': ['started', 'stopped'], 'Arjun owns the payment API.': ['Arjun', 'Fatima'], 'You get 25 days off including bank holidays.': ['including', 'plus'] };
  for (const [ai, want] of Object.entries(swaps)) assert.deepEqual(one(ai, src).marks.map(m => [m.said, m.source]), [want], ai);
  assert.equal(one('Invoice INV-2014 covers the salary.', src).verdict, 'missing');
  for (const ai of ['The salary is £2,875 a month.', 'He quit smoking in 2019.', 'Students who slept badly scored 9 points lower.', 'Fatima owns the payment API.']) assert.equal(one(ai, src).verdict, 'ok', ai);
});
