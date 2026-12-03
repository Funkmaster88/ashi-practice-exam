// Grading shared by the exam page and the admin page.
export const TARGET = 0.75;

// answers: one char per question, A-D or '-' for blank.
export function grade(questions, answers) {
  if (typeof answers !== 'string' || answers.length !== questions.length) {
    throw new Error(`Expected ${questions.length} answers, got ${answers?.length}`);
  }
  const sections = [];
  const missed = [];
  let score = 0;
  questions.forEach((q, i) => {
    let s = sections[sections.length - 1];
    if (!s || s.part !== q.part) sections.push((s = { part: q.part, title: q.partTitle, correct: 0, total: 0 }));
    s.total++;
    const yours = answers[i] === '-' ? null : answers[i];
    if (yours === q.answer) {
      score++;
      s.correct++;
    } else {
      missed.push({ number: q.number, question: q.question, choices: q.choices, yours, correct: q.answer, reason: q.reason });
    }
  });
  for (const s of sections) {
    s.percent = Math.round((s.correct / s.total) * 100);
    s.weak = s.correct / s.total < TARGET;
  }
  const total = questions.length;
  return { score, total, percent: Math.round((score / total) * 100), passed: score >= Math.ceil(total * TARGET), sections, missed };
}
