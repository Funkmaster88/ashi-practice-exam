# ASHI Practice Exam Web App: Design

Date: 2026-12-03. Owner: John (Pillar to Post, Alliance Team).

## Intent

Turn the 200-question "ASHI Inspector Practice Exam" PDF (in this folder) into a web test that
inspectors take on their iPads before they sit for the real ASHI/NHIE exam. It is a training tool:
John uses the results to see how well each inspector has been studying. Stakes are low, and
cheating is not a concern.

## Users

- About 20 inspectors who take the test, mostly on iPad Safari, often as a home-screen app.
- John (admin), who reviews everyone's results privately.

## Goals

1. Reproduce the PDF as faithfully as possible: same title, instructions text, 10 parts with the same
   headings, the same 200 questions in the same order, the same wording, and the same A to D choices.
2. The inspector enters their name, takes the test, and submits.
3. The end screen shows (John's chosen "option 2"):
   - the score as X / 200 and a percent, with pass/miss against the 75% (150) target
   - a per-section breakdown (correct/total and percent for each of the 10 parts), flagging weak sections
   - only the questions they missed, each with their answer, the correct answer, and the key's one-line reason
4. Every attempt is saved to a backend that inspectors cannot read.
5. A password-protected admin dashboard (layout below).

## Non-goals

- Individual accounts or passwords for test takers. The roster name is the identity.
- Anti-cheat or question shuffling (John said cheating isn't an issue). Once an inspector is in,
  the questions and key are in their browser, and that's fine.
- A UI for editing questions. Questions come from the PDF once.
- Enforced time limits or auto-submit.
- Email or Slack notifications.

## Anti-goals (failure even if it "works")

- An inspector loses answers partway through a long (up to 4 hour) test because of a closed tab, a
  dead battery, or a reload.
- A finished attempt is lost because the save to the backend failed silently.
- Question or answer wording differs from the PDF.
- One inspector can see another inspector's results.
- The exam content (questions, answers, reasons) is readable by the public. It stays in-house.

## Decided

- Retakes are allowed without limit. Each attempt is saved as its own record with a timestamp.
- Progress autosaves on the device (localStorage) as each answer is picked, and resumes on reload.
- Elapsed time shows on screen against the PDF's "allow 4 hours". It is never enforced, and the
  duration is saved with the attempt.
- Unanswered questions are allowed at submit time but count as wrong. Before submitting, show how
  many are unanswered and let the inspector jump to them.
- Admin dashboard, as John approved:

      Name           Attempts  Latest   Best   Trend      Weakest section
      John Smith        3       81%     81%   68→74→81   Electrical 68%
      Mike Jones        1       71% ⚠   71%   -          Roofing 55%

  Latest scores under 75% are flagged. Clicking a name shows each attempt (date, score, duration,
  section breakdown, and the missed questions, same format as the end screen).
- The admin page requires a passcode, checked by the backend (stored in Apps Script Script
  Properties, never in the repo). Without the passcode, the backend returns no results.

- **Names come from a pick list of full names**, not free typing, so one person never splits into
  several on the dashboard. The list lives in a "Roster" tab of the Sheet. John adds or removes
  people there, with no code change.
- **Exam content stays in-house.** The GitHub repo holds only the app shell (HTML, CSS, JS). The
  questions live in a "Questions" tab of the Sheet (one row per question) and are served by Apps
  Script only to someone who enters the shared team code. The team code is stored in Script
  Properties. The PDF and any generated question files are never committed (.gitignore).
- Start screen: pick your name, enter the team code (remembered on the device after the first
  correct entry), and start or resume.

## Approaches considered

1. **GitHub Pages + Google Sheet + Apps Script (chosen).** This matches John's existing Radon Log app
   (repo Funkmaster88/Radon-Log). It's free, John already knows the deploy flow, it works as an iPad
   home-screen app, and the raw data sits in a Sheet he can open. The cost is 1 to 2 second saves
   and a one-time script deploy.
2. GitHub Pages + Supabase or Firebase. It's faster, but it's a new account and tool, and the data
   isn't in a Sheet. No payoff at 20 users.
3. Apps Script HtmlService only. It has an ugly URL and banner, is weaker as a home-screen app, and
   differs from John's other projects.

## How it's built

- **Repo:** a new public GitHub repo under Funkmaster88 (app shell only), served by GitHub Pages. Static HTML, CSS, and JS
  with no build step and no framework.
- **Question data:** a one-time local script parses the PDF text into a CSV (part number, part
  title, question number, text, choices A to D, correct letter, reason) that John imports into the
  "Questions" tab. The app fetches it from Apps Script after the team code check and caches it on the
  device for resume. Verified: the text extracts
  cleanly with `pdftotext -layout`. It has 200 questions, 800 choices, and 200 key rows. Strip
  form-feed characters and "Page N of 47" lines. The PDF has no images (checked with `pdfimages -list`),
  so no question depends on a figure. The parser asserts the counts (200 questions,
  4 choices each, 200 key rows, numbering 1 to 200 with no gaps) and fails loudly otherwise.
- **Grading:** in the browser, against the fetched questions. The key reaches only team members' devices.
- **Saving:** on submit, POST to the Apps Script web app with a `text/plain` body to avoid CORS
  preflight. The body holds name, start and end timestamps, duration, the 200-character answer string
  (blank as "-"), the score, and per-section scores. Apps Script appends one row to an "Attempts" tab:
  Timestamp | Name | Score | Percent | Duration (min) | Answers | one column per part (10).
  The attempt stays in localStorage until the backend confirms the save. On failure, show a clear
  error with a Retry button and never discard it. Show the end screen right after grading, and show
  save status on it.
- **Admin:** `admin.html` asks for the passcode and GETs results from Apps Script. It groups attempts
  by name (trimmed, case-insensitive) and recomputes misses from the answer string plus the questions (the admin passcode also unlocks them).
- **Tests:** the parser's count assertions, plus a small self-check of the scoring and section math
  against a known answer string (all correct gives 200, all blank gives 0, one part right gives that part's count).

## Builder's calls (made during review)

- Weak section flag: under 75% for that part.
- Elapsed time survives a reload. It's stored with the start time, so it counts wall time while the test is open.
- An unsaved attempt in localStorage is retried automatically the next time the app opens.

## Left to the builder

- Visual design. It should read like the PDF (clean, document-like) and be comfortable on iPad.
- Question layout and navigation (for example one part per screen with a part jump menu and progress
  count, or one long scroll). It must keep the PDF's part headings and order.
- Exact Apps Script code, Sheet setup steps, and a short README for John's one-time deploy.
