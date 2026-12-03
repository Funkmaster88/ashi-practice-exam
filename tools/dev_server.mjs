// Local test server: serves the app and answers API calls by running apps-script/Code.gs
// against an in-memory sheet built from tools/out/*.csv. Not deployed anywhere.
// Usage: node tools/dev_server.mjs   then open http://localhost:8000  (team code: team, admin: admin)
// Toggle a simulated outage: /api/offline?on=1 (no reply) or /api/fail?on=1 (server error reply).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const csv = (f) => {
  // shortcut: minimal CSV reader for the files parse_exam.py writes (quoted fields, no embedded newlines)
  return fs.readFileSync(path.join(root, 'tools/out', f), 'utf8').trim().split('\n').map((line) => {
    const out = []; let cur = ''; let q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
      else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
    }
    out.push(cur.replace(/\r$/, ''));
    return out;
  });
};
const sheet = (rows) => ({
  rows,
  getDataRange: () => ({ getValues: () => rows.map((r) => [...r]), getDisplayValues: () => rows.map((r) => r.map(String)) }),
  getLastRow: () => rows.length,
  appendRow: (r) => rows.push(r.map((v) => (typeof v === 'string' && v.startsWith("'") ? v.slice(1) : v))),
});
const sheets = {
  Questions: sheet(csv('questions.csv')),
  Meta: sheet(csv('meta.csv')),
  Roster: sheet([['Name'], ['John Funk'], ['Mike Jones'], ['Sam Lee']]),
};
const ctx = {
  SpreadsheetApp: { getActive: () => ({ getSheetByName: (n) => sheets[n] || null, insertSheet: (n) => (sheets[n] = sheet([])) }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => ({ TEAM_CODE: 'team', ADMIN_CODE: 'admin' })[k] }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ setMimeType() { return this; }, text: s }) },
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'apps-script/Code.gs'), 'utf8'), ctx);

let offline = false;
let failing = false; // simulates a Google-side error reply
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api/offline') { offline = url.searchParams.get('on') === '1'; return res.end(`offline=${offline}`); }
  if (url.pathname === '/api/fail') { failing = url.searchParams.get('on') === '1'; return res.end(`failing=${failing}`); }
  if (url.pathname === '/api') {
    if (offline) { req.socket.destroy(); return; }
    if (failing) { res.setHeader('Content-Type', 'application/json'); return res.end('{"ok":false,"error":"Service timed out: Spreadsheets"}'); }
    let body = ''; req.on('data', (d) => (body += d));
    return req.on('end', () => { res.setHeader('Content-Type', 'application/json'); res.end(ctx.doPost({ postData: { contents: body } }).text); });
  }
  if (url.pathname === '/js/config.js') { res.setHeader('Content-Type', 'text/javascript'); return res.end("export const API_URL = '/api';"); }
  if (url.pathname === '/api/attempts') return res.end(JSON.stringify(sheets.Attempts ? sheets.Attempts.rows : []));
  const file = path.join(root, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.statusCode = 404; return res.end('not found'); }
  res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
}).listen(8000, () => console.log('http://localhost:8000  (team code: team, admin code: admin)'));
