import { getExam, submitAttempt } from './api.js';
import { createStore } from './store.js';
import { grade } from './scoring.js';
import { renderReport } from './report.js';
import { flushPending } from './pending.js';

const store = createStore();
const $ = (id) => document.getElementById(id);
let exam = null; // { roster, questions, meta }
let progress = null; // { name, attemptId, startedAt, answers }
let parts = []; // [{ part, title, start, end }]
let partIndex = 0;
let timer = null;

function show(id) {
  document.querySelectorAll('.screen').forEach((s) => { s.hidden = s.id !== id; });
  window.scrollTo(0, 0);
}

// ---- team code and loading ----

async function boot() {
  const code = store.loadCode();
  if (!code) return show('screen-code');
  let res = null;
  try {
    res = await getExam(code);
  } catch { /* offline: handled below */ }
  if (res && res.error === 'bad_code') {
    store.clearCode();
    return showCode('That team code no longer works. Enter the current one.');
  }
  if (res && res.ok) {
    useExam(res);
    return retryPending();
  }
  const cached = store.loadExam();
  if (cached) return useExam(cached); // offline or a Google hiccup: keep going with the copy on this device
  showCode('Could not reach the server. Check your connection and try again.');
}

function showCode(msg = '') {
  $('code-error').textContent = msg;
  show('screen-code');
}

$('code-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const code = $('code-input').value.trim();
  const btn = e.submitter || $('code-form').querySelector('button');
  btn.disabled = true;
  $('code-error').textContent = '';
  try {
    const res = await getExam(code);
    if (!res.ok) return showCode(res.error === 'bad_code' ? "That team code didn't work. Check it and try again." : res.error);
    store.saveCode(code);
    useExam(res);
    retryPending();
  } catch {
    showCode('Could not reach the server. Check your connection and try again.');
  } finally {
    btn.disabled = false;
  }
});

function useExam(res) {
  exam = { roster: res.roster, questions: res.questions, meta: res.meta };
  store.saveExam(exam);
  parts = [];
  exam.questions.forEach((q, i) => {
    const last = parts[parts.length - 1];
    if (last && last.part === q.part) last.end = i + 1;
    else parts.push({ part: q.part, title: q.partTitle, start: i, end: i + 1 });
  });
  $('exam-title').textContent = exam.meta.title || 'ASHI Practice Exam';
  $('exam-intro').textContent = exam.meta.intro || '';
  $('exam-bullets').replaceChildren(...(exam.meta.bullets || []).map((b) => {
    const li = document.createElement('li');
    li.textContent = b;
    return li;
  }));
  const sel = $('name-select');
  sel.replaceChildren(new Option('Choose your name', ''), ...exam.roster.map((n) => new Option(n, n)));
  $('part-select').replaceChildren(...parts.map((p, i) => new Option(`${p.part}. ${p.title}`, i)));
  updateStart();
  show('screen-start');
}

// ---- start / resume ----

function updateStart() {
  const name = $('name-select').value;
  const saved = name && store.loadProgress(name);
  $('btn-start').disabled = !name;
  $('btn-start').textContent = saved ? `Resume (${answeredCount(saved.answers)} of ${exam.questions.length} answered)` : 'Start the exam';
  $('btn-restart').hidden = !saved;
  $('start-note').textContent = saved ? `Started ${new Date(saved.startedAt).toLocaleString()}.` : '';
}

$('name-select').addEventListener('change', updateStart);
$('btn-start').addEventListener('click', () => begin(store.loadProgress($('name-select').value)));
$('btn-restart').addEventListener('click', () => {
  if (window.confirm('Start over? This erases the answers saved for this name on this iPad.')) begin(null);
});

function begin(saved) {
  const name = $('name-select').value;
  progress = saved || { name, attemptId: crypto.randomUUID(), startedAt: new Date().toISOString(), answers: '-'.repeat(exam.questions.length) };
  store.saveProgress(progress);
  $('bar-name').textContent = name;
  const firstBlank = progress.answers.indexOf('-');
  goToPart(firstBlank === -1 ? 0 : parts.findIndex((p) => firstBlank < p.end));
  clearInterval(timer);
  timer = setInterval(updateBar, 30000);
  show('screen-test');
}

// ---- taking the test ----

const answeredCount = (a) => a.replace(/-/g, '').length;
const minutesSince = (iso) => Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000));

function updateBar() {
  const m = minutesSince(progress.startedAt);
  $('bar-count').textContent = `${answeredCount(progress.answers)} / ${exam.questions.length} answered`;
  $('bar-time').textContent = `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} of 4:00`;
}

function goToPart(i, focusNumber) {
  partIndex = i;
  const p = parts[i];
  $('part-select').value = i;
  $('part-heading').textContent = `Part ${p.part}: ${p.title}`;
  const list = $('questions');
  list.replaceChildren();
  for (let qi = p.start; qi < p.end; qi++) list.append(questionEl(exam.questions[qi], qi));
  $('btn-prev').hidden = i === 0;
  $('btn-next').textContent = i === parts.length - 1 ? 'Review and submit' : 'Next part';
  updateBar();
  const target = focusNumber && document.getElementById(`q${focusNumber}`);
  if (target) target.scrollIntoView({ block: 'start' });
  else window.scrollTo(0, 0);
}

function questionEl(q, qi) {
  const li = document.createElement('li');
  li.id = `q${q.number}`;
  li.value = q.number;
  const fs = document.createElement('fieldset');
  const legend = document.createElement('legend');
  legend.textContent = `${q.number}. ${q.question}`;
  fs.append(legend);
  for (const letter of ['A', 'B', 'C', 'D']) {
    const label = document.createElement('label');
    label.className = 'choice';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = `q${q.number}`;
    input.value = letter;
    input.checked = progress.answers[qi] === letter;
    input.addEventListener('change', () => pick(qi, letter));
    const bubble = document.createElement('span');
    bubble.className = 'bubble';
    bubble.textContent = letter;
    bubble.setAttribute('aria-hidden', 'true');
    const text = document.createElement('span');
    text.textContent = q.choices[letter];
    label.append(input, bubble, text);
    fs.append(label);
  }
  li.append(fs);
  return li;
}

function pick(qi, letter) {
  progress.answers = progress.answers.slice(0, qi) + letter + progress.answers.slice(qi + 1);
  store.saveProgress(progress);
  updateBar();
}

$('part-select').addEventListener('change', (e) => goToPart(Number(e.target.value)));
$('btn-prev').addEventListener('click', () => goToPart(partIndex - 1));
$('btn-next').addEventListener('click', () => (partIndex === parts.length - 1 ? openSubmit() : goToPart(partIndex + 1)));

// ---- submit ----

function openSubmit() {
  const blanks = [...progress.answers].map((a, i) => (a === '-' ? exam.questions[i].number : null)).filter(Boolean);
  $('unanswered-text').textContent = blanks.length
    ? `${blanks.length} question${blanks.length === 1 ? ' is' : 's are'} unanswered and will count as wrong. Tap a number to go to it.`
    : 'All questions are answered.';
  $('unanswered-list').replaceChildren(...blanks.map((n) => {
    const b = document.createElement('button');
    b.value = `go:${n}`;
    b.textContent = n;
    return b;
  }));
  $('submit-dialog').returnValue = ''; // a close without a choice must not repeat the last one
  $('submit-dialog').showModal();
}

$('submit-dialog').addEventListener('close', () => {
  const v = $('submit-dialog').returnValue;
  if (v === 'submit') return finish();
  if (v.startsWith('go:')) {
    const n = Number(v.slice(3));
    goToPart(parts.findIndex((p) => exam.questions.slice(p.start, p.end).some((q) => q.number === n)), n);
  }
});

function finish() {
  clearInterval(timer);
  const result = grade(exam.questions, progress.answers);
  const body = {
    action: 'submit', code: store.loadCode(), attemptId: progress.attemptId, name: progress.name,
    startedAt: progress.startedAt, submittedAt: new Date().toISOString(), durationMin: minutesSince(progress.startedAt),
    answers: progress.answers, score: result.score, percent: result.percent,
    sections: result.sections.map((s) => ({ part: s.part, correct: s.correct })),
  };
  store.addPending(body); // kept until the server confirms, so a failed save is never lost
  store.clearProgress(progress.name);
  renderReport($('report'), result, progress.name);
  show('screen-result');
  save(body);
}

async function save(body) {
  $('save-status').textContent = 'Saving your results…';
  $('save-status').className = 'save';
  $('btn-retry').hidden = true;
  try {
    const res = await submitAttempt({ ...body, code: store.loadCode() });
    if (!res.ok) throw new Error(res.error);
    store.removePending(body.attemptId);
    $('save-status').textContent = 'Results saved.';
    $('save-status').className = 'save ok';
  } catch {
    $('save-status').textContent = 'Not saved yet. Your results are kept on this iPad and will save automatically next time you open the exam, or tap Retry.';
    $('save-status').className = 'save bad';
    $('btn-retry').hidden = false;
    $('btn-retry').onclick = () => save(body);
  }
}

async function retryPending() {
  const { stuck } = await flushPending(store, submitAttempt);
  $('pending-note').textContent = stuck.length
    ? `${stuck.length} finished exam${stuck.length === 1 ? '' : 's'} on this iPad could not be saved (${stuck.map((s) => `${s.name}: ${s.error}`).join('; ')}). Tell John before clearing this iPad's data.`
    : '';
}

$('btn-again').addEventListener('click', () => {
  $('name-select').value = progress ? progress.name : '';
  updateStart();
  show('screen-start');
});

boot();
