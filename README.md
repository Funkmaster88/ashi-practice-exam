# ASHI Practice Exam

Web version of the 200-question ASHI practice exam for the team. Inspectors pick their name, take the
test on their iPad, and see their score, section breakdown and missed questions. Every attempt is saved
to a private Google Sheet, and the admin page shows everyone's results.

The exam questions are **not** in this repo. They live in the Google Sheet and are only sent to someone
who enters the team code.

## One-time setup

1. **Get the question files.** `questions.csv` and `meta.csv` are already made, in the `Sheet import`
   folder next to this one (outside the repo on purpose, so they never get uploaded). To remake them:
   put the PDF in this folder and run
   `python3 tools/parse_exam.py "ASHI Inspector Practice Exam — 200 Questions.pdf"` (writes `tools/out/`).
2. **Create a Google Sheet** (for example "ASHI Practice Exam") with four tabs named exactly
   `Questions`, `Roster`, `Meta` and `Attempts`.
3. **Import the questions.** Click the `Questions` tab, then File > Import > Upload `questions.csv` >
   Import location "Replace current sheet". **Uncheck "Convert text to numbers, dates, and formulas"**
   so answers like "5-10" don't turn into dates.
4. **Import the instructions.** Do the same with `meta.csv` into the `Meta` tab (same unchecked box).
5. **Fill the roster.** In `Roster`, put `Name` in A1 and one full name per row below it.
   To add or remove an inspector later, just edit this list. Old results stay on the admin page.
6. **Leave `Attempts` empty.** The script fills in the header on the first save.
7. **Add the script.** Extensions > Apps Script. Replace everything in `Code.gs` with
   `apps-script/Code.gs` from this repo. Save.
8. **Set the codes.** In Apps Script: Project Settings (gear) > Script Properties > Add:
   - `TEAM_CODE`: the code inspectors type once on their iPad
   - `ADMIN_CODE`: your password for the results page (make it different)
9. **Deploy.** Deploy > New deployment > type "Web app". Execute as: **Me**. Who has access: **Anyone**.
   Click Deploy, allow the permissions, and copy the Web app URL (ends in `/exec`).
10. **Point the app at it.** Paste that URL into `js/config.js` and push to GitHub.
11. **Check it.** Run `python3 tools/verify_live.py "<the /exec URL>" <TEAM_CODE>`.
    It should say `200/200 questions match`.

When you change `Code.gs` later: Deploy > Manage deployments > pencil icon > Version "New version" >
Deploy. That keeps the same URL. A brand-new deployment gets a new URL.

## Using it

- **Exam:** `https://funkmaster88.github.io/ashi-practice-exam/` (the GitHub Pages address once it's on).
  On the iPad, open it in Safari, tap Share > Add to Home Screen. Enter the team code once; the iPad
  remembers it.
- **Results (you only):** the same address plus `admin.html`. Enter your `ADMIN_CODE`. Tap a name to
  see each attempt and what they missed.
- **Add or remove an inspector:** edit the `Roster` tab. No code change needed.
- **Change a code:** Apps Script > Project Settings > Script Properties. Changing `TEAM_CODE` makes
  every iPad ask for the new code on its next open. No redeploy needed.
- **Raw data:** every attempt is a row in the `Attempts` tab (score, minutes taken, and correct count per part).
- **If an inspector finishes with no signal:** their results stay on the iPad and save the next time
  they open the exam online.

## Developing

- Tests: `npm test` (no installs needed, Node 22) and `python3 tools/test_parse_exam.py`.
- Run locally with a fake backend: `node tools/dev_server.mjs`, then open http://localhost:8000
  (team code `team`, admin code `admin`). Needs `tools/out/` from step 1.
