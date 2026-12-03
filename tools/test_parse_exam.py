"""Checks the PDF parser against known facts from the exam. Run: python3 tools/test_parse_exam.py"""
import glob, hashlib, os, subprocess, sys, unittest

sys.path.insert(0, os.path.dirname(__file__))
from parse_exam import COLUMNS, parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PDFS = glob.glob(os.path.join(ROOT, "*.pdf"))


@unittest.skipUnless(PDFS, "Exam PDF not in repo root (it is never committed); skipping parser tests")
class ParseExam(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        text = subprocess.run(["pdftotext", "-layout", PDFS[0], "-"], capture_output=True, text=True, check=True).stdout
        cls.rows, cls.meta = parse(text)

    def test_200_questions_in_order(self):
        self.assertEqual([r["number"] for r in self.rows], list(range(1, 201)))

    def test_every_field_present(self):
        for r in self.rows:
            for f in ("question", "A", "B", "C", "D", "reason", "part_title"):
                self.assertTrue(r[f].strip(), f"Q{r['number']} empty {f}")
            self.assertIn(r["answer"], "ABCD")

    def test_part_sizes(self):
        sizes = [sum(1 for r in self.rows if r["part"] == p) for p in range(1, 11)]
        self.assertEqual(sizes, [20, 20, 25, 20, 25, 25, 20, 15, 15, 15])

    # Exam text is never committed, so content checks use fingerprints of the output
    # that was checked by eye against the PDF on 2026-12-03.
    def test_whole_exam_fingerprint(self):
        flat = "|".join("|".join(str(r[k]) for k in COLUMNS) for r in self.rows)
        self.assertEqual(hashlib.sha256(flat.encode()).hexdigest()[:16], "19ac642639aa5cb3")

    def test_part_titles(self):
        titles = [next(r["part_title"] for r in self.rows if r["part"] == p) for p in range(1, 11)]
        self.assertEqual(titles[0], "Professional Practice, ASHI SoP & Code of Ethics")
        self.assertEqual(titles[9], "Fireplaces, Chimneys & Fuel-Burning Appliances")  # wraps across two lines in the PDF

    def test_no_page_junk(self):
        for r in self.rows:
            for v in r.values():
                s = str(v)
                self.assertNotRegex(s, r"Page \d+ of 47")
                self.assertNotIn("\f", s)
                self.assertNotIn("  ", s, f"Q{r['number']} has double space")

    def test_meta(self):
        self.assertEqual(self.meta["title"], "ASHI Inspector Practice Exam — 200 Questions")
        self.assertEqual(len(self.meta["bullets"]), 5)
        flat = "|".join([self.meta["title"], self.meta["intro"]] + self.meta["bullets"])
        self.assertEqual(hashlib.sha256(flat.encode()).hexdigest()[:16], "d6102be8d29dae16")


if __name__ == "__main__":
    unittest.main()
