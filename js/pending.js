// Resend finished attempts that haven't reached the server yet.
// Uses the current team code, so a code change never strands an attempt.
export async function flushPending(store, submit) {
  let saved = 0;
  const stuck = [];
  for (const body of store.listPending()) {
    let res;
    try {
      res = await submit({ ...body, code: store.loadCode() });
    } catch {
      continue; // offline: try again next time
    }
    if (res && res.ok) {
      store.removePending(body.attemptId);
      saved++;
    } else {
      stuck.push({ name: body.name, error: res ? res.error : 'no_reply' });
    }
  }
  return { saved, stuck };
}
