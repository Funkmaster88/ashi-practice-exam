import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../js/store.js';
import { flushPending } from '../js/pending.js';

const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

test('pending saved with an old team code is resent with the current code', async () => {
  const s = createStore(mem());
  s.saveCode('new');
  s.addPending({ attemptId: 'a', code: 'old' });
  const sent = [];
  const r = await flushPending(s, async (b) => { sent.push(b.code); return b.code === 'new' ? { ok: true } : { ok: false, error: 'bad_code' }; });
  assert.deepEqual(sent, ['new']);
  assert.deepEqual(r, { saved: 1, stuck: [] });
  assert.deepEqual(s.listPending(), []);
});

test('network failure keeps the attempt pending and is not reported as stuck', async () => {
  const s = createStore(mem());
  s.saveCode('c');
  s.addPending({ attemptId: 'a' });
  const r = await flushPending(s, async () => { throw new Error('offline'); });
  assert.deepEqual(r, { saved: 0, stuck: [] });
  assert.equal(s.listPending().length, 1);
});

test('server rejection keeps the attempt and reports it with the reason', async () => {
  const s = createStore(mem());
  s.saveCode('c');
  s.addPending({ attemptId: 'a', name: 'Gone Person' });
  const r = await flushPending(s, async () => ({ ok: false, error: 'unknown_name' }));
  assert.deepEqual(r, { saved: 0, stuck: [{ name: 'Gone Person', error: 'unknown_name' }] });
  assert.equal(s.listPending().length, 1);
});
