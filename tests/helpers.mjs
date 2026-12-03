// Fake exam with the real part sizes; correct answer cycles A-D.
export const PART_SIZES = [20, 20, 25, 20, 25, 25, 20, 15, 15, 15];

export function fakeExam() {
  const qs = [];
  PART_SIZES.forEach((size, i) => {
    for (let j = 0; j < size; j++) {
      const n = qs.length + 1;
      qs.push({
        part: i + 1, partTitle: `Part ${i + 1}`, number: n, question: `Q${n}?`,
        choices: { A: 'a', B: 'b', C: 'c', D: 'd' }, answer: 'ABCD'[n % 4], reason: `R${n}`,
      });
    }
  });
  return qs;
}

export const key = (qs) => qs.map((q) => q.answer).join('');
export const wrong = (letter) => (letter === 'A' ? 'B' : 'A');
