// All calls are POSTs with a text/plain body: no CORS preflight, and codes stay out of URLs.
import { API_URL } from './config.js';

async function call(body) {
  const res = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('The server sent an unexpected reply.');
  }
}

export const getExam = (code) => call({ action: 'exam', code });
export const getResults = (code) => call({ action: 'results', code });
export const submitAttempt = (body) => call(body);
