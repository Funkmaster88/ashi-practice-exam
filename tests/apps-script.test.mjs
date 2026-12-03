// Runs apps-script/Code.gs against an in-memory fake of the Google services it uses.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const CODE = fs.readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8');
const HEAD = ['part', 'part_title', 'number', 'question', 'A', 'B', 'C', 'D', 'answer', 'reason'];

function fakeSheet(rows) {
  return {
    rows,
    getDataRange: () => ({ getValues: () => rows.map((r) => [...r]), getDisplayValues: () => rows.map((r) => r.map((v) => (v instanceof Date ? v.toString() : String(v)))) }),
    getLastRow: () => rows.length,
    appendRow: (r) => rows.push(r.map((v) => (typeof v === 'string' && v.startsWith("'") ? v.slice(1) : v))),
  };
}

let sheets, ctx;
function load(props = { TEAM_CODE: 'team1', ADMIN_CODE: 'boss' }) {
  const q = (n) => [String(Math.ceil(n / 100)), n <= 100 ? 'One' : 'Two', String(n), `Q${n}?`, '5-10', 'b', 'c', 'd', 'A', `why ${n}`];
  sheets = {
    Questions: fakeSheet([HEAD, ...Array.from({ length: 200 }, (_, i) => q(i + 1))]),
    Roster: fakeSheet([['Name'], ['John Funk'], ['  Mike Jones '], ['']]),
    Meta: fakeSheet([['ASHI Exam'], ['Intro text'], ['Time: allow 4 hours.']]),
    Attempts: fakeSheet([]),
  };
  ctx = {
    SpreadsheetApp: { getActive: () => ({ getSheetByName: (n) => sheets[n] || null, insertSheet: (n) => (sheets[n] = fakeSheet([])) }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ setMimeType() { return this; }, text: s }) },
  };
  vm.createContext(ctx);
  vm.runInContext(CODE, ctx);
}
const get = (p) => JSON.parse(ctx.doGet({ parameter: p }).text);
const post = (b) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(b) } }).text);
const body = (over = {}) => ({
  action: 'submit', code: 'team1', attemptId: 'id-1', name: 'John Funk', startedAt: '2026-12-03T15:00:00.000Z',
  submittedAt: '2026-12-03T17:00:00.000Z', durationMin: 120, answers: 'A'.repeat(199) + '-', score: 199, percent: 100,
  sections: [{ part: 1, correct: 100 }, { part: 2, correct: 99 }], ...over,
});

beforeEach(() => load());

test('exam with wrong code is refused', () => {
  assert.deepEqual(get({ action: 'exam', code: 'nope' }), { ok: false, error: 'bad_code' });
});

test('exam returns roster, questions as Question objects, and meta', () => {
  const r = get({ action: 'exam', code: 'team1' });
  assert.equal(r.ok, true);
  assert.deepEqual(r.roster, ['John Funk', 'Mike Jones']);
  assert.equal(r.questions.length, 200);
  assert.deepEqual(r.questions[0], { part: 1, partTitle: 'One', number: 1, question: 'Q1?', choices: { A: '5-10', B: 'b', C: 'c', D: 'd' }, answer: 'A', reason: 'why 1' });
  assert.deepEqual(r.meta, { title: 'ASHI Exam', intro: 'Intro text', bullets: ['Time: allow 4 hours.'] });
});

test('codes not set in Script Properties refuse everything', () => {
  load({});
  assert.equal(get({ action: 'exam', code: '' }).ok, false);
  assert.equal(get({ action: 'results', code: '' }).ok, false);
});

test('submit appends one row; same attemptId again is a duplicate and writes nothing', () => {
  assert.deepEqual(post(body()), { ok: true, duplicate: false });
  assert.deepEqual(post(body()), { ok: true, duplicate: true });
  const rows = sheets.Attempts.rows;
  assert.equal(rows.length, 2); // header + 1
  assert.deepEqual(Array.from(rows[0].slice(0, 7)), ['Timestamp', 'Attempt ID', 'Name', 'Score', 'Percent', 'Duration (min)', 'Answers']);
  assert.equal(rows[1][1], 'id-1');
  assert.equal(rows[1][6], 'A'.repeat(199) + '-');
  assert.deepEqual(Array.from(rows[1].slice(7, 9)), [100, 99]);
});

test('submit validation: team code, roster name, answer string', () => {
  assert.equal(post(body({ code: 'boss' })).error, 'bad_code');
  assert.equal(post(body({ name: 'Stranger' })).error, 'unknown_name');
  assert.equal(post(body({ answers: 'A'.repeat(199) })).error, 'bad_answers');
  assert.equal(post(body({ answers: 'E'.repeat(200) })).error, 'bad_answers');
  assert.equal(sheets.Attempts.rows.length, 0);
});

test('submit matches roster names ignoring case and spaces, stores roster spelling', () => {
  assert.equal(post(body({ name: 'mike jones' })).ok, true);
  assert.equal(sheets.Attempts.rows[1][2], 'Mike Jones');
});

test('results need the admin code and return attempts', () => {
  post(body());
  assert.equal(get({ action: 'results', code: 'team1' }).error, 'bad_code');
  const r = get({ action: 'results', code: 'boss' });
  assert.equal(r.ok, true);
  assert.equal(r.questions.length, 200);
  assert.equal(r.attempts.length, 1);
  const a = r.attempts[0];
  assert.equal(a.attemptId, 'id-1');
  assert.equal(a.name, 'John Funk');
  assert.equal(a.answers, 'A'.repeat(199) + '-');
  assert.equal(a.durationMin, 120);
  assert.ok(!Number.isNaN(Date.parse(a.timestamp)));
});

test('bad JSON body and unknown action return errors, not exceptions', () => {
  assert.equal(JSON.parse(ctx.doPost({ postData: { contents: '{nope' } }).text).ok, false);
  assert.equal(get({ action: 'nuke' }).error, 'unknown_action');
});
