// Score, section breakdown and missed questions. Used by the end screen and the admin page.
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

export function renderReport(container, result, name) {
  container.replaceChildren();
  container.append(el('h2', 'score', `${name}: ${result.score} / ${result.total} (${result.percent}%)`));
  container.append(el('p', result.passed ? 'verdict pass' : 'verdict miss', result.passed
    ? `Target met. The goal is 75% (${Math.ceil(result.total * 0.75)} correct).`
    : `Below the 75% target (${Math.ceil(result.total * 0.75)} correct). Keep studying the flagged sections.`));

  const table = el('table', 'sections');
  const head = table.createTHead().insertRow();
  ['Section', 'Correct', 'Score', ''].forEach((h) => head.append(el('th', null, h)));
  const body = table.createTBody();
  for (const s of result.sections) {
    const r = body.insertRow();
    if (s.weak) r.className = 'weak';
    r.append(el('td', null, `${s.part}. ${s.title}`), el('td', 'num', `${s.correct}/${s.total}`),
      el('td', 'num', `${s.percent}%`), el('td', 'flag', s.weak ? 'Study this' : ''));
  }
  container.append(el('h3', null, 'By section'), table);

  container.append(el('h3', null, `Missed questions (${result.missed.length})`));
  if (!result.missed.length) {
    container.append(el('p', null, 'No misses. Every answer was correct.'));
    return;
  }
  const list = el('ol', 'missed');
  for (const m of result.missed) {
    const li = el('li');
    li.append(el('p', 'q', `${m.number}. ${m.question}`));
    li.append(el('p', 'yours', m.yours ? `Your answer: ${m.yours}. ${m.choices[m.yours]}` : 'Your answer: not answered'));
    li.append(el('p', 'correct', `Correct: ${m.correct}. ${m.choices[m.correct]}`));
    li.append(el('p', 'why', `Why: ${m.reason}`));
    list.append(li);
  }
  container.append(list);
}
