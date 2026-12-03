"""One-time: turn the exam PDF into CSVs for the Google Sheet.

Usage: python3 tools/parse_exam.py "ASHI Inspector Practice Exam — 200 Questions.pdf"
Writes tools/out/questions.csv and tools/out/meta.csv (never committed).
"""
import csv, os, re, subprocess, sys

COLUMNS = ["part", "part_title", "number", "question", "A", "B", "C", "D", "answer", "reason"]


def _clean(s):
    return re.sub(r"\s+", " ", s).strip()


def _lines(text):
    out = []
    for line in text.replace("\f", "\n").split("\n"):
        if re.fullmatch(r"\s*Page \d+ of \d+\s*", line):
            continue
        out.append(line.rstrip())
    return out


def _parse_meta(lines):
    title = _clean(" ".join(lines[:2]))
    i = next(n for n, l in enumerate(lines) if l.strip() == "Instructions") + 1
    intro, bullets = [], []
    for l in lines[i:]:
        if l.startswith("Part "):
            break
        if not l.strip():
            continue
        if re.match(r"\s+[A-Z][A-Za-z ]+: ", l):
            bullets.append(l)
        elif bullets and l.startswith(" "):
            bullets[-1] += " " + l
        else:
            intro.append(l)
    return {"title": title, "intro": _clean(" ".join(intro)), "bullets": [_clean(b) for b in bullets]}


def _parse_questions(lines):
    rows, part, title, cur, field, pending_head = [], 0, "", None, None, None
    for l in lines:
        if pending_head is not None:  # heading wrapped onto a second line
            l, pending_head = pending_head + " " + l.strip(), None
        m = re.match(r"Part (\d+): (.*)", l)
        if m:
            if "(Q" in m.group(2) and not m.group(2).rstrip().endswith(")"):
                pending_head = l
                continue
            part, title = int(m.group(1)), _clean(m.group(2).split(" (Q")[0])
            continue
        if not part or not l.strip():
            continue
        m = re.match(r"(\d{1,3})\. (.*)", l)
        if m and int(m.group(1)) == len(rows) + 1:
            cur = {"part": part, "part_title": title, "number": int(m.group(1)), "question": m.group(2)}
            rows.append(cur)
            field = "question"
            continue
        m = re.match(r"\s+([A-D])\. (.*)", l)
        if m and cur is not None:
            field = m.group(1)
            cur[field] = m.group(2)
            continue
        if cur is not None:
            cur[field] += " " + l.strip()
    for r in rows:
        for k in ("question", "A", "B", "C", "D"):
            r[k] = _clean(r.get(k, ""))
    return rows


def _parse_key(lines):
    key, last = {}, None
    for l in lines:
        m = re.match(r"\s*(\d{1,3})\s+([A-D])\s{2,}(.*)", l)
        if m:
            last = int(m.group(1))
            key[last] = [m.group(2), m.group(3)]
        elif last and re.match(r"\s{10,}\S", l):
            key[last][1] += " " + l.strip()
        elif l.strip():
            last = None
    return {n: (a, _clean(r)) for n, (a, r) in key.items()}


def parse(text):
    lines = _lines(text)
    split = lines.index("Answer Key")
    rows = _parse_questions(lines[:split])
    key = _parse_key(lines[split:])
    for r in rows:
        r["answer"], r["reason"] = key.get(r["number"], ("", ""))
    return rows, _parse_meta(lines)


def main(pdf_path):
    text = subprocess.run(["pdftotext", "-layout", pdf_path, "-"], capture_output=True, text=True, check=True).stdout
    rows, meta = parse(text)
    assert len(rows) == 200 and all(r["answer"] in "ABCD" and r["answer"] for r in rows), "parse incomplete"
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out")
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, "questions.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=COLUMNS)
        w.writeheader()
        w.writerows(rows)
    with open(os.path.join(out, "meta.csv"), "w", newline="", encoding="utf-8") as f:
        csv.writer(f).writerows([[meta["title"]], [meta["intro"]]] + [[b] for b in meta["bullets"]])
    print(f"Wrote {len(rows)} questions to {out}")


if __name__ == "__main__":
    main(sys.argv[1])
