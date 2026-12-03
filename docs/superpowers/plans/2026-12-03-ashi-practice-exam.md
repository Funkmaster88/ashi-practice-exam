# ASHI Practice Exam Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An iPad-friendly web version of the 200-question ASHI practice exam that scores each attempt, shows the misses, and saves every attempt to a private Google Sheet with an admin dashboard.

**Architecture:** A static app shell on GitHub Pages (public repo, no exam content). A Google Apps Script web app bound to a Google Sheet (tabs: Questions, Roster, Attempts) serves the questions and roster behind a team code, stores attempts, and returns results behind an admin passcode. Grading and dashboard math are pure JS modules shared by both pages and unit-tested with `node --test`.

**Tech Stack:** Plain HTML, CSS, and ES modules (no framework, no build, no npm deps); Node 22 built-in test runner for tests; Python 3 + `pdftotext` for the one-time parser; Google Apps Script.

**Spec:** `docs/superpowers/specs/2026-12-03-ashi-practice-exam-design.md`

## Global Constraints

- Question text, choices, part headings, title, and instructions must match the PDF word for word.
- No exam content in the repo: `.gitignore` covers `*.pdf`, `questions.csv`, and `tools/out/`.
- Target is 150 / 200 (75%). A section is flagged weak under 75%.
- Blank answers are stored as `-` in a 200-character answer string and count as wrong.
- Render all question and name text with `textContent`, never `innerHTML`.
- Team code and admin passcode live only in Apps Script Script Properties (`TEAM_CODE`, `ADMIN_CODE`).
- POSTs to Apps Script use `Content-Type: text/plain` (avoids CORS preflight).
- Must work in iPad Safari and as an add-to-home-screen app. Tap targets are at least 44px.

## Review Focus

1. **Double save:** a Retry after a save that actually succeeded, or a double tap, must not create a second row. Each attempt carries `attemptId`, and Apps Script skips an id it already has (Task 4 test step).
2. **Sheets mangling imported text:** CSV import can turn choices like "5-10" into dates or strip leading zeros. Apps Script reads with `getDisplayValues()`, the README import step says to turn off "Convert text to numbers, dates", and Task 4 verifies that the live Questions response matches `questions.csv` exactly.
3. **Shared iPad / name switch:** saved progress belongs to one name. Picking a different name on the same device must not load someone else's answers (Task 5 test: `loadProgress` returns null for another name).
4. **Offline or failed submit:** the attempt stays pending in localStorage and is retried on the next app open. The end screen still shows (Task 5).
5. **Team code changed later:** a cached code that the server now rejects clears itself and asks again instead of looping on an error (Task 5).

---

### Task 1: Repo skeleton and PDF parser

**Files:**
- Create: `.gitignore`, `tools/parse_exam.py`, `tools/test_parse_exam.py`

**Interfaces:**
- Produces: `tools/out/questions.csv` with header
  `part,part_title,number,question,A,B,C,D,answer,reason`, 200 rows in order, UTF-8, quoted with Python `csv`.
  Also `tools/out/meta.json`: `{"title": str, "instructions": [str, ...]}` copied from the PDF's first page (lines under "Instructions").
- `parse(text: str) -> tuple[list[dict], dict]` (rows, meta), with `main(pdf_path)` running `pdftotext -layout` and writing both files.

- [ ] **Step 1: `git init`, add `.gitignore`** with `*.pdf`, `questions.csv`, `tools/out/`, `__pycache__/`. Commit.
- [ ] **Step 2: Write `test_parse_exam.py`** (stdlib `unittest`; skips with a clear message if the PDF isn't present). Asserts:
  - `len(rows) == 200`, numbers are exactly `1..200` in order
  - each row has non-empty `question`, `A`, `B`, `C`, `D`, `reason`; `answer in "ABCD"`
  - parts: 10 distinct, with counts `[20,20,25,20,25,25,20,15,15,15]` for parts 1 to 10
  - spot checks of specific questions (as built: replaced by a fingerprint of the whole parsed exam, so no exam text is committed)
  - part 10 title `"Fireplaces, Chimneys & Fuel-Burning Appliances"` (heading wraps across two lines in the PDF)
  - no field contains `"Page "` + digit + `" of 47"` or a form feed `\f`
  - wrapped lines are joined with one space
- [ ] **Step 3: Run** `python3 tools/test_parse_exam.py`. Expected: FAIL (no `parse`).
- [ ] **Step 4: Implement `parse`.** Strip `\f` and `Page N of 47` lines first. Split at the line `Answer Key`. Question numbers start a line as `N. `. Choices are indented `A. ` to `D. `. Key rows are `N  LETTER  reason` with reason continuation lines indented under the reason column. Part headings in the questions half look like `Part N: Title (Qa–b)` and may wrap.
- [ ] **Step 5: Run the test.** Expected: PASS. Then run `python3 tools/parse_exam.py "ASHI Inspector Practice Exam — 200 Questions.pdf"` and spot-check 3 random rows against the PDF by eye.
- [ ] **Step 6: Commit** `.gitignore` and `tools/` (not `tools/out/`).

### Task 2: Grading module

**Files:**
- Create: `js/scoring.js`, `tests/scoring.test.mjs`

**Interfaces:**
- Question object (used everywhere): `{part:number, partTitle:string, number:number, question:string, choices:{A,B,C,D}, answer:"A"|"B"|"C"|"D", reason:string}`
- `export const TARGET = 0.75`
- `export function grade(questions, answers) -> { score, total, percent, passed, sections, missed }`
  - `answers`: string of length `questions.length`, each char `A`-`D` or `-`
  - `percent`: integer, `Math.round(score / total * 100)`
  - `passed`: `score >= Math.ceil(total * TARGET)` (150 for 200)
  - `sections`: `[{part, title, correct, total, percent, weak}]` in part order, `weak = correct/total < TARGET`
  - `missed`: `[{number, question, choices, yours: letter|null, correct, reason}]` in question order (`yours` is null for blank)

- [ ] **Step 1: Write tests** with a small fixture (2 parts, 4 questions), plus one test that builds 200 fake questions in the real part sizes:
  - all correct → `score 200, percent 100, passed true, missed []`, every section `weak false`
  - all `-` → `score 0`, `missed.length 200`, every `yours === null`
  - only part 1 right (20/200) → `score 20`, section 1 `percent 100`, others `0` and `weak true`
  - 150 correct → `passed true`; 149 → `passed false`
  - section at exactly 75% (15/20) → `weak false`; 14/20 → `weak true`
  - `answers` with the wrong length → throws
- [ ] **Step 2: Run** `node --test tests/`. Expected: FAIL.
- [ ] **Step 3: Implement `grade`.**
- [ ] **Step 4: Run** `node --test tests/`. Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 3: Dashboard summary module

**Files:**
- Create: `js/summary.js`, `tests/summary.test.mjs`

**Interfaces:**
- Consumes: `grade` from Task 2.
- Attempt record (as returned by Apps Script): `{attemptId, timestamp: ISO string, name, score, percent, durationMin, answers}`
- `export function summarize(attempts, questions) -> rows`, where row = `{name, attempts: Attempt[] (oldest first), count, latest, best, trend: string, weakest: {title, percent}, flagged: boolean}`
  - group key: `name.trim().toLowerCase()`; display name = the most recent attempt's trimmed name
  - `latest`/`best` are percents; `trend` = percents oldest→newest joined with `→`, or `-` when count is 1; `flagged = latest < 75`
  - `weakest` = the lowest-percent section of the **latest** attempt (ties → lower part number)
  - rows sorted by name A to Z

- [ ] **Step 1: Write tests:** two attempts for "Mike Jones" and " mike jones " group into one row with count 2. Trend `"68→81"`, best `81`, latest `81`, flagged false. A single 71% attempt gives trend `"-"` and flagged true. A name not in any roster still appears (removed inspectors keep their history). Weakest comes from the latest attempt, not the worst ever.
- [ ] **Step 2: Run** `node --test tests/`. Expected: new tests FAIL.
- [ ] **Step 3: Implement `summarize`.**
- [ ] **Step 4: Run** `node --test tests/`. Expected: PASS.
- [ ] **Step 5: Commit.**

### Task 4: Apps Script backend and Sheet setup

**Files:**
- Create: `apps-script/Code.gs`, `README.md` (setup section)

**Interfaces (the only contract the front end uses):**
- `GET ?action=exam&code=TEAM` → `{ok:true, roster:[name...], questions:[Question...], meta:{title, instructions}}` or `{ok:false, error:"bad_code"}`
- `GET ?action=results&code=ADMIN` → `{ok:true, attempts:[Attempt...], questions:[...], meta}` or `{ok:false, error:"bad_code"}`
- `POST` body (text/plain JSON) `{action:"submit", code:TEAM, attemptId, name, startedAt, submittedAt, durationMin, answers, score, percent, sections:[{part, correct}]}` → `{ok:true, duplicate:boolean}` or `{ok:false, error}`
- Sheet tabs: `Questions` (same columns as `questions.csv`), `Roster` (column A `Name`, header row), `Meta` (A1 title, A2.. instruction lines), `Attempts` with header `Timestamp | Attempt ID | Name | Score | Percent | Duration (min) | Answers | P1 … P10 | Started`
- Every response is `ContentService` JSON. Any thrown error becomes `{ok:false, error:message}`.

- [ ] **Step 1: Write `Code.gs`:** `doGet(e)`, `doPost(e)`, `readQuestions_()` (uses `getDisplayValues()`), `appendAttempt_(body)`. Validate on submit: code matches, `name` is in Roster, `answers` matches `/^[A-D-]{200}$/`, and `attemptId` not already in the Attempts column B (if it is, return `{ok:true, duplicate:true}` without writing). Wrap the check-and-append in `LockService.getScriptLock()` so two simultaneous submits can't both pass the duplicate check.
- [ ] **Step 2: Write the README setup section** for John, numbered: create the Sheet; import `tools/out/questions.csv` into `Questions` with "Convert text to numbers, dates and formulas" **unchecked**; fill `Roster` and `Meta`; Extensions → Apps Script, paste `Code.gs`; Project Settings → Script Properties `TEAM_CODE`, `ADMIN_CODE`; Deploy → Web app, Execute as Me, Who has access: Anyone; copy the `/exec` URL into `js/config.js`. Include "when you edit Code.gs, use Manage deployments → Edit → New version so the URL stays the same."
- [ ] **Step 3: Verify (needs John's deploy):** with the URL, run `curl -sL "$URL?action=exam&code=WRONG"` → `{"ok":false,"error":"bad_code"}`. Run `curl -sL "$URL?action=exam&code=$TEAM" > live.json`, then a short Python check that every live question field equals `questions.csv` exactly (all 200 rows).
- [ ] **Step 4: Verify submit:** POST the same body with the same `attemptId` twice. Expected: the first gives `duplicate:false`, the second gives `duplicate:true`, and the Attempts tab has one new row. Then a body with `answers` of length 199 → `ok:false`. Delete the test row afterwards.
- [ ] **Step 5: Commit** `apps-script/` and `README.md`.

### Task 5: Exam page

**Files:**
- Create: `index.html`, `css/style.css`, `js/config.js` (`export const API_URL = "..."`), `js/api.js`, `js/store.js`, `js/exam.js`, `manifest.webmanifest`, `tests/store.test.mjs`

**Interfaces:**
- `js/api.js`: `getExam(code)`, `getResults(code)`, `submitAttempt(body)`. Each returns the parsed JSON and throws on a network or non-JSON failure.
- `js/store.js` (takes a `storage` arg, defaulting to `localStorage`, so it's testable with a Map-backed fake):
  - `saveCode(code)`, `loadCode()`, `clearCode()`
  - `saveExam(exam)`, `loadExam()` (cached questions/roster/meta for resume)
  - `saveProgress({name, attemptId, startedAt, answers})`, `loadProgress(name)` → the progress if `name` matches, else `null`, `clearProgress()`
  - `addPending(body)`, `listPending()`, `removePending(attemptId)`
- Flow: the start screen shows the title and the PDF instructions verbatim (from `meta`). If no code is cached, ask for the team code (`bad_code` → message "That team code didn't work"; a cached code rejected later → `clearCode()` and ask again). Then the name dropdown from `roster`, and Start or Resume (Resume only when `loadProgress(name)` exists). A new attempt gets `attemptId = crypto.randomUUID()`.
- Test screen: one part per screen with its PDF heading, questions numbered as in the PDF, choices as large radio rows. Sticky header with answered count `N / 200`, elapsed time `h:mm` from `startedAt` against "4:00", and a part jump menu. Save progress on every pick.
- Submit: confirm dialog (in-page, not `window.confirm`) listing the unanswered count with links to each. Then `grade()`, show the end screen immediately, `addPending(body)`, `submitAttempt`, and on `ok` → `removePending` + `clearProgress`, status "Saved ✓". On failure → status "Not saved yet" plus a Retry button. On every app load, quietly retry everything in `listPending()`.
- End screen (spec option 2): `Name: score / 200 (percent%)`, a ✅ or ❌ line vs the 75% target, the section table with weak rows marked "⚠ study this", then missed questions, each with question text, "Your answer: X. text" (or "Not answered"), "Correct: Y. text", and "Why: reason". A "Start over" button.

- [ ] **Step 1: Write `tests/store.test.mjs`:** `loadProgress("Mike")` after `saveProgress({name:"John"…})` → `null`. Progress round-trips for the same name. `addPending` twice with the same `attemptId` keeps one. `removePending` removes only that id.
- [ ] **Step 2: Run** `node --test tests/`. Expected: FAIL. **Step 3:** implement `store.js`. **Step 4:** run. Expected: PASS.
- [ ] **Step 5: Build `index.html`, `exam.js`, `api.js`, `style.css`, and the manifest** per the flow above.
- [ ] **Step 6: Browser check** (serve with `python3 -m http.server`, iPad-sized viewport about 820×1180): enter a wrong code, then the right one. Answer 3 questions, reload, Resume shows them. Switch name: Resume is not offered. Submit with blanks: the dialog shows 197 unanswered. The end screen shows the sections and misses. With network blocked, the status shows "Not saved yet". Unblock and reload: the pending attempt saves, and the Sheet has exactly one row.
- [ ] **Step 7: Commit.**

### Task 6: Admin page

**Files:**
- Create: `admin.html`, `js/admin.js`

**Interfaces:**
- Consumes: `getResults(code)` (Task 5 `api.js`), `summarize` (Task 3), `grade` (Task 2). The admin passcode is kept in `sessionStorage` only, not localStorage.
- The table matches the spec: `Name | Attempts | Latest | Best | Trend | Weakest section`, latest under 75% marked ⚠. Clicking a row expands that person's attempts, newest first: date and time, score, duration, section table, and missed questions (same rendering as the end screen; factor that renderer into `js/report.js` and use it from both pages).

- [ ] **Step 1: Move the end-screen rendering into `js/report.js`** (`renderReport(container, gradeResult, name)`). Make `exam.js` use it, and re-run the Task 5 end-screen browser check.
- [ ] **Step 2: Build `admin.html` and `admin.js`.**
- [ ] **Step 3: Browser check:** a wrong passcode shows an error and no data. With the right one, the test rows from Task 5 appear grouped by name, the trend shows after two attempts by one person, and expanding a row shows the correct misses.
- [ ] **Step 4: Commit.**

### Task 7: Publish and hand-off

**Files:**
- Modify: `README.md` (add "Using it" section: exam URL, admin URL, how to add an inspector, how to change codes)

- [ ] **Step 1:** Run `git status` and confirm no `.pdf`, `questions.csv`, or `tools/out` is tracked: `git ls-files | grep -Ei 'pdf|questions.csv|tools/out'` prints nothing.
- [ ] **Step 2:** Create the public repo `Funkmaster88/ashi-practice-exam`, push, and enable Pages from `main` / root (John does this or approves the push).
- [ ] **Step 3:** On John's iPad: open the Pages URL, add it to the home screen, and run one full attempt end to end. Confirm the row lands in the Sheet and on the admin page.
- [ ] **Step 4:** Run `node --test tests/` and `python3 tools/test_parse_exam.py` one last time. Expected: all PASS. Commit the README.
