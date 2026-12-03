// Admin dashboard rows: one per inspector, built from saved attempts.
import { grade } from './scoring.js';

export function summarize(attempts, questions) {
  const groups = new Map();
  // shortcut: rows that no longer fit the exam (hand-edited, or questions changed) are left out; admin.js reports the count.
  for (const a of attempts.filter((x) => fits(x, questions))) {
    const k = String(a.name).trim().toLowerCase();
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push({ ...a, result: grade(questions, a.answers) });
  }
  const rows = [...groups.values()].map((list) => {
    list.sort((x, y) => new Date(x.timestamp) - new Date(y.timestamp));
    const pcts = list.map((a) => a.result.percent);
    const last = list[list.length - 1];
    const weak = last.result.sections.reduce((lo, s) => (s.percent < lo.percent ? s : lo));
    return {
      name: String(last.name).trim(),
      attempts: list,
      count: list.length,
      latest: pcts[pcts.length - 1],
      best: Math.max(...pcts),
      trend: list.length > 1 ? pcts.join('→') : '-',
      weakest: { title: weak.title, percent: weak.percent },
      flagged: !last.result.passed,
    };
  });
  return rows.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

export const fits = (a, questions) => typeof a.answers === 'string' && a.answers.length === questions.length;
