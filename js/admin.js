import { getResults } from './api.js';
import { summarize, fits } from './summary.js';
import { renderReport } from './report.js';

const $ = (id) => document.getElementById(id);
const td = (text, cls) => {
  const c = document.createElement('td');
  c.textContent = text;
  if (cls) c.className = cls;
  return c;
};
const KEY = 'ashi.admin'; // sessionStorage only: forgotten when the tab closes

async function load(code) {
  $('login-error').textContent = '';
  let res;
  try {
    res = await getResults(code);
  } catch {
    $('login-error').textContent = 'Could not reach the server. Check your connection and try again.';
    return;
  }
  if (!res.ok) {
    sessionStorage.removeItem(KEY);
    $('screen-results').hidden = true;
    $('screen-login').hidden = false;
    $('login-error').textContent = res.error === 'bad_code' ? "That passcode didn't work." : res.error;
    return;
  }
  sessionStorage.setItem(KEY, code);
  render(summarize(res.attempts, res.questions));
  const bad = res.attempts.filter((a) => !fits(a, res.questions)).length;
  if (bad) $('results-note').textContent += ` ${bad} row${bad === 1 ? '' : 's'} in the Attempts tab could not be read (wrong answer length) and ${bad === 1 ? 'is' : 'are'} left out.`;
  $('screen-login').hidden = true;
  $('screen-results').hidden = false;
}

function render(rows) {
  const total = rows.reduce((n, r) => n + r.count, 0);
  $('results-note').textContent = rows.length
    ? `${rows.length} inspector${rows.length === 1 ? '' : 's'}, ${total} attempt${total === 1 ? '' : 's'}. Tap a name for details.`
    : 'No attempts yet. Results show up here after someone submits the exam.';
  const body = $('dash-body');
  body.replaceChildren();
  for (const r of rows) {
    const tr = document.createElement('tr');
    const nameCell = document.createElement('td');
    const btn = document.createElement('button');
    btn.className = 'link';
    btn.textContent = r.name;
    btn.setAttribute('aria-expanded', 'false');
    nameCell.append(btn);
    tr.append(nameCell, td(String(r.count), 'num'), td(`${r.latest}%${r.flagged ? ' ⚠' : ''}`, r.flagged ? 'num low' : 'num'),
      td(`${r.best}%`, 'num'), td(r.trend), td(`${r.weakest.title} ${r.weakest.percent}%`));
    const detail = document.createElement('tr');
    detail.className = 'detail';
    detail.hidden = true;
    const cell = document.createElement('td');
    cell.colSpan = 6;
    detail.append(cell);
    btn.addEventListener('click', () => {
      detail.hidden = !detail.hidden;
      btn.setAttribute('aria-expanded', String(!detail.hidden));
      if (!detail.hidden && !cell.childElementCount) fillDetail(cell, r);
    });
    body.append(tr, detail);
  }
}

function fillDetail(cell, row) {
  for (const a of [...row.attempts].reverse()) {
    const d = document.createElement('details');
    const s = document.createElement('summary');
    const h = Math.floor(a.durationMin / 60);
    s.textContent = `${new Date(a.timestamp).toLocaleString()}: ${a.result.score}/${a.result.total} (${a.result.percent}%), ${h}h ${String(a.durationMin % 60).padStart(2, '0')}m`;
    const box = document.createElement('div');
    d.append(s, box);
    d.addEventListener('toggle', () => { if (d.open && !box.childElementCount) renderReport(box, a.result, row.name); }, { once: false });
    cell.append(d);
  }
}

$('login-form').addEventListener('submit', (e) => {
  e.preventDefault();
  load($('admin-code').value.trim());
});
$('btn-refresh').addEventListener('click', () => load(sessionStorage.getItem(KEY) || ''));

const saved = sessionStorage.getItem(KEY);
if (saved) load(saved);
