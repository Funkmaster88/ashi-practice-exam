import { test } from 'node:test';
import assert from 'node:assert/strict';
import { grade, TARGET } from '../js/scoring.js';
import { fakeExam, key, wrong } from './helpers.mjs';

const qs = fakeExam();

test('target is 75%', () => assert.equal(TARGET, 0.75));

test('all correct scores 200 and passes', () => {
  const r = grade(qs, key(qs));
  assert.equal(r.score, 200);
  assert.equal(r.total, 200);
  assert.equal(r.percent, 100);
  assert.equal(r.passed, true);
  assert.deepEqual(r.missed, []);
  assert.equal(r.sections.length, 10);
  assert.ok(r.sections.every((s) => !s.weak && s.percent === 100));
});

test('all blank scores 0 and lists every question as missed with yours=null', () => {
  const r = grade(qs, '-'.repeat(200));
  assert.equal(r.score, 0);
  assert.equal(r.missed.length, 200);
  assert.ok(r.missed.every((m) => m.yours === null));
  assert.deepEqual(r.missed[0], { number: 1, question: 'Q1?', choices: qs[0].choices, yours: null, correct: qs[0].answer, reason: 'R1' });
});

test('only part 1 right gives 20 and section breakdown', () => {
  const ans = qs.map((q) => (q.part === 1 ? q.answer : wrong(q.answer))).join('');
  const r = grade(qs, ans);
  assert.equal(r.score, 20);
  assert.equal(r.percent, 10);
  assert.deepEqual(r.sections[0], { part: 1, title: 'Part 1', correct: 20, total: 20, percent: 100, weak: false });
  assert.ok(r.sections.slice(1).every((s) => s.correct === 0 && s.percent === 0 && s.weak));
  assert.equal(r.missed[0].number, 21);
  assert.equal(r.missed[0].yours, wrong(qs[20].answer));
});

test('150 passes, 149 does not', () => {
  const firstN = (n) => qs.map((q, i) => (i < n ? q.answer : '-')).join('');
  assert.equal(grade(qs, firstN(150)).passed, true);
  assert.equal(grade(qs, firstN(149)).passed, false);
});

test('section at exactly 75% is not weak, 70% is', () => {
  const partN = (n) => qs.map((q) => (q.part === 1 && q.number > n ? '-' : q.answer)).join('');
  assert.equal(grade(qs, partN(15)).sections[0].weak, false);
  assert.equal(grade(qs, partN(14)).sections[0].weak, true);
});

test('wrong-length answers throws', () => {
  assert.throws(() => grade(qs, 'A'.repeat(199)));
});
