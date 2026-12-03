// Everything the exam keeps on the device. Storage errors (private mode, full) never crash the app.
export function createStore(storage = globalThis.localStorage) {
  const read = (k) => {
    try {
      const v = storage.getItem(k);
      return v === null ? null : JSON.parse(v);
    } catch {
      return null;
    }
  };
  const write = (k, v) => {
    try {
      storage.setItem(k, JSON.stringify(v));
    } catch { /* nothing else we can do; the attempt still shows on screen */ }
  };
  const remove = (k) => {
    try {
      storage.removeItem(k);
    } catch { /* ignore */ }
  };

  return {
    saveCode: (code) => write('ashi.code', code),
    loadCode: () => read('ashi.code'),
    clearCode: () => remove('ashi.code'),
    saveExam: (exam) => write('ashi.exam', exam),
    loadExam: () => read('ashi.exam'),
    // One slot per name, so people sharing an iPad don't overwrite each other.
    saveProgress: (p) => write('ashi.progress:' + p.name, p),
    loadProgress: (name) => {
      const p = read('ashi.progress:' + name);
      return p && typeof p === 'object' && p.name === name ? p : null;
    },
    clearProgress: (name) => remove('ashi.progress:' + name),
    listPending: () => {
      const l = read('ashi.pending');
      return Array.isArray(l) ? l : [];
    },
    addPending(body) {
      const l = this.listPending().filter((p) => p.attemptId !== body.attemptId);
      write('ashi.pending', [...l, body]);
    },
    removePending(id) {
      write('ashi.pending', this.listPending().filter((p) => p.attemptId !== id));
    },
  };
}
