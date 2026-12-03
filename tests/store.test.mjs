import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../js/store.js';

function fakeStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

test('progress belongs to one name; another name gets null', () => {
  const s = createStore(fakeStorage());
  const p = { name: 'John Funk', attemptId: 'x', startedAt: '2026-12-03T15:00:00Z', answers: 'A' + '-'.repeat(199) };
  s.saveProgress(p);
  assert.deepEqual(s.loadProgress('John Funk'), p);
  assert.equal(s.loadProgress('Mike Jones'), null);
  s.clearProgress('John Funk');
  assert.equal(s.loadProgress('John Funk'), null);
});

test('pending attempts dedupe by attemptId and remove only the one asked', () => {
  const s = createStore(fakeStorage());
  s.addPending({ attemptId: 'a', score: 1 });
  s.addPending({ attemptId: 'a', score: 1 });
  s.addPending({ attemptId: 'b', score: 2 });
  assert.deepEqual(s.listPending().map((p) => p.attemptId), ['a', 'b']);
  s.removePending('a');
  assert.deepEqual(s.listPending().map((p) => p.attemptId), ['b']);
});

test('code and exam cache round-trip and clear', () => {
  const s = createStore(fakeStorage());
  assert.equal(s.loadCode(), null);
  s.saveCode('team1');
  assert.equal(s.loadCode(), 'team1');
  s.clearCode();
  assert.equal(s.loadCode(), null);
  s.saveExam({ roster: ['A'], questions: [], meta: {} });
  assert.deepEqual(s.loadExam(), { roster: ['A'], questions: [], meta: {} });
});

test('corrupt stored JSON reads as empty instead of crashing', () => {
  const st = fakeStorage();
  const s = createStore(st);
  st.setItem('ashi.pending', '{oops');
  st.setItem('ashi.progress:A', 'nope');
  assert.deepEqual(s.listPending(), []);
  assert.equal(s.loadProgress('A'), null);
});

test('storage that throws (private mode) does not crash reads or writes', () => {
  const boom = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } };
  const s = createStore(boom);
  assert.equal(s.loadCode(), null);
  assert.doesNotThrow(() => s.saveProgress({ name: 'A' }));
  assert.deepEqual(s.listPending(), []);
});

test('shared iPad: one person starting does not wipe another person\'s progress', () => {
  const s = createStore(fakeStorage());
  s.saveProgress({ name: 'John Funk', answers: 'A' });
  s.saveProgress({ name: 'Mike Jones', answers: 'B' });
  assert.equal(s.loadProgress('John Funk').answers, 'A');
  s.clearProgress('Mike Jones');
  assert.equal(s.loadProgress('John Funk').answers, 'A');
});
