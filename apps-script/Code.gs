/**
 * ASHI Practice Exam backend. Paste into the Google Sheet's Extensions > Apps Script.
 * Sheet tabs: Questions, Roster, Meta, Attempts (Attempts is created on first save).
 * Script Properties: TEAM_CODE (inspectors), ADMIN_CODE (results page).
 */
const ATTEMPT_HEADER = ['Timestamp', 'Attempt ID', 'Name', 'Score', 'Percent', 'Duration (min)', 'Answers',
  'P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8', 'P9', 'P10', 'Started'];

function doGet(e) {
  return json_(handle_((e && e.parameter) || {}));
}

function doPost(e) {
  let body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'bad_json' });
  }
  return json_(handle_(body));
}

function handle_(p) {
  try {
    if (p.action === 'exam') {
      if (!codeOk_(p.code, 'TEAM_CODE')) return { ok: false, error: 'bad_code' };
      return { ok: true, roster: readRoster_(), questions: readQuestions_(), meta: readMeta_() };
    }
    if (p.action === 'results') {
      if (!codeOk_(p.code, 'ADMIN_CODE')) return { ok: false, error: 'bad_code' };
      return { ok: true, attempts: readAttempts_(), questions: readQuestions_(), meta: readMeta_() };
    }
    if (p.action === 'submit') return submit_(p);
    return { ok: false, error: 'unknown_action' };
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err) };
  }
}

// Fails closed: an unset property never matches.
function codeOk_(given, prop) {
  const want = PropertiesService.getScriptProperties().getProperty(prop);
  return !!want && String(given || '').trim() === String(want).trim();
}

function sheet_(name) {
  const s = SpreadsheetApp.getActive().getSheetByName(name);
  if (!s) throw new Error('Missing sheet tab: ' + name);
  return s;
}

function readRoster_() {
  return sheet_('Roster').getDataRange().getDisplayValues().slice(1)
    .map((r) => String(r[0]).trim()).filter(Boolean);
}

// Display values, so Sheets number/date formatting can't change the wording.
function readQuestions_() {
  const rows = sheet_('Questions').getDataRange().getDisplayValues();
  const h = rows[0].map((c) => String(c).trim());
  const col = (name) => h.indexOf(name);
  return rows.slice(1).filter((r) => String(r[col('number')]).trim()).map((r) => ({
    part: Number(r[col('part')]),
    partTitle: r[col('part_title')],
    number: Number(r[col('number')]),
    question: r[col('question')],
    choices: { A: r[col('A')], B: r[col('B')], C: r[col('C')], D: r[col('D')] },
    answer: String(r[col('answer')]).trim(),
    reason: r[col('reason')],
  }));
}

function readMeta_() {
  const lines = sheet_('Meta').getDataRange().getDisplayValues().map((r) => String(r[0]).trim()).filter(Boolean);
  return { title: lines[0] || '', intro: lines[1] || '', bullets: lines.slice(2) };
}

function readAttempts_() {
  const s = SpreadsheetApp.getActive().getSheetByName('Attempts');
  if (!s || s.getLastRow() < 2) return [];
  return s.getDataRange().getValues().slice(1).filter((r) => r[1]).map((r) => ({
    timestamp: r[0] instanceof Date ? r[0].toISOString() : String(r[0]),
    attemptId: String(r[1]),
    name: String(r[2]),
    score: Number(r[3]),
    percent: Number(r[4]),
    durationMin: Number(r[5]),
    answers: String(r[6]),
  }));
}

function submit_(b) {
  if (!codeOk_(b.code, 'TEAM_CODE')) return { ok: false, error: 'bad_code' };
  const name = readRoster_().find((n) => n.toLowerCase() === String(b.name || '').trim().toLowerCase());
  if (!name) return { ok: false, error: 'unknown_name' };
  const count = readQuestions_().length;
  if (typeof b.answers !== 'string' || !new RegExp('^[A-D-]{' + count + '}$').test(b.answers)) {
    return { ok: false, error: 'bad_answers' };
  }
  if (!b.attemptId) return { ok: false, error: 'missing_id' };

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.getActive();
    const s = ss.getSheetByName('Attempts') || ss.insertSheet('Attempts');
    if (s.getLastRow() === 0) s.appendRow(ATTEMPT_HEADER);
    const ids = s.getDataRange().getValues().map((r) => String(r[1]));
    if (ids.indexOf(String(b.attemptId)) !== -1) return { ok: true, duplicate: true };
    const parts = Array.from({ length: 10 }, (_, i) => {
      const sec = (b.sections || []).find((x) => Number(x.part) === i + 1);
      return sec ? Number(sec.correct) : '';
    });
    // Leading ' keeps Sheets from reading the answer string or name as a formula/number.
    s.appendRow([new Date(), String(b.attemptId), "'" + name, Number(b.score), Number(b.percent),
      Number(b.durationMin), "'" + b.answers].concat(parts, [String(b.startedAt || '')]));
    return { ok: true, duplicate: false };
  } finally {
    lock.releaseLock();
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
