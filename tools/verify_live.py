"""After deploying: check the live Apps Script serves exactly what the PDF parser produced.

Usage: python3 tools/verify_live.py "<web app /exec URL>" <TEAM_CODE>
Needs tools/out/questions.csv (run parse_exam.py first).
"""
import csv, json, os, sys, urllib.parse, urllib.request

url, code = sys.argv[1], sys.argv[2]
live = json.load(urllib.request.urlopen(url + "?" + urllib.parse.urlencode({"action": "exam", "code": code})))
assert live.get("ok"), f"Server said: {live}"
rows = list(csv.DictReader(open(os.path.join(os.path.dirname(__file__), "out", "questions.csv"), encoding="utf-8")))
assert len(live["questions"]) == len(rows) == 200, (len(live["questions"]), len(rows))
bad = 0
for q, r in zip(live["questions"], rows):
    want = {"part": int(r["part"]), "partTitle": r["part_title"], "number": int(r["number"]), "question": r["question"],
            "choices": {k: r[k] for k in "ABCD"}, "answer": r["answer"], "reason": r["reason"]}
    if q != want:
        bad += 1
        print(f"Q{r['number']} differs:\n  sheet: {q}\n  pdf:   {want}")
print(f"{200 - bad}/200 questions match. Roster: {live['roster']}")
sys.exit(1 if bad else 0)
