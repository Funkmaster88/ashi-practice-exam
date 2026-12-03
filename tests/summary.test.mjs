import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarize } from '../js/summary.js';
import { fakeExam, key, wrong } from './helpers.mjs';

const qs = fakeExam();
const K = key(qs);
// Answers that get exactly `n` correct, misses spread from the back (hits part 10 first).
const withScore = (n) => qs.map((q, i) => (i < n ? q.answer : '-')).join('');
const attempt = (name, ts, answers) => ({ attemptId: name + ts, timestamp: ts, name, answers, score: 0, percent: 0, durationMin: 60 });

test('groups names case- and space-insensitively, oldest first, display name from latest', () => {
  const rows = summarize([
    attempt(' mike jones ', '2026-12-05T10:00:00Z', withScore(162)),
    attempt('Mike Jones', '2026-12-01T10:00:00Z', withScore(136)),
  ], qs);
  assert.equal(rows.length, 1);
  const r = rows[0];
  assert.equal(r.name, 'mike jones');
  assert.equal(r.count, 2);
  assert.equal(r.attempts[0].timestamp, '2026-12-01T10:00:00Z');
  assert.equal(r.trend, '68→81');
  assert.equal(r.latest, 81);
  assert.equal(r.best, 81);
  assert.equal(r.flagged, false);
});

test('single attempt under 75% is flagged with trend "-"', () => {
  const [r] = summarize([attempt('Al Smith', '2026-12-01T10:00:00Z', withScore(142))], qs);
  assert.equal(r.trend, '-');
  assert.equal(r.latest, 71);
  assert.equal(r.flagged, true);
});

test('best can be higher than latest', () => {
  const [r] = summarize([
    attempt('A', '2026-12-01T10:00:00Z', K),
    attempt('A', '2026-12-02T10:00:00Z', withScore(100)),
  ], qs);
  assert.equal(r.best, 100);
  assert.equal(r.latest, 50);
});

test('weakest section comes from the latest attempt, ties go to lower part', () => {
  const part2Wrong = qs.map((q) => (q.part === 2 ? wrong(q.answer) : q.answer)).join('');
  const part5Wrong = qs.map((q) => (q.part === 5 ? wrong(q.answer) : q.answer)).join('');
  const [r] = summarize([
    attempt('A', '2026-12-01T10:00:00Z', part2Wrong),
    attempt('A', '2026-12-02T10:00:00Z', part5Wrong),
  ], qs);
  assert.deepEqual(r.weakest, { title: 'Part 5', percent: 0 });
  const [all] = summarize([attempt('B', '2026-12-01T10:00:00Z', K)], qs);
  assert.deepEqual(all.weakest, { title: 'Part 1', percent: 100 });
});

test('rows sorted by name; names not on any roster still appear', () => {
  const rows = summarize([
    attempt('Zed', '2026-12-01T10:00:00Z', K),
    attempt('amy', '2026-12-01T10:00:00Z', K),
  ], qs);
  assert.deepEqual(rows.map((r) => r.name), ['amy', 'Zed']);
});

test('no attempts gives no rows', () => assert.deepEqual(summarize([], qs), []));

test('149/200 (rounds to 75%) is still flagged, matching the 150 target', () => {
  const [r] = summarize([attempt('A', '2026-12-01T10:00:00Z', withScore(149))], qs);
  assert.equal(r.flagged, true);
  const [ok] = summarize([attempt('B', '2026-12-01T10:00:00Z', withScore(150))], qs);
  assert.equal(ok.flagged, false);
});

test('an attempt whose answers no longer fit the exam is skipped, not fatal', () => {
  const rows = summarize([
    attempt('A', '2026-12-01T10:00:00Z', K),
    attempt('B', '2026-12-01T10:00:00Z', 'ABC'),
  ], qs);
  assert.deepEqual(rows.map((r) => r.name), ['A']);
});
