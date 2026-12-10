// Рисует страницу scene/scene.html через настоящий Chrome без окна: пробные кадры, готовые кадры, проверка раскладки.
//   node render.mjs stills <папкаВыхода> t1 t2 ... --project <папка проекта>
//   node render.mjs frames <папкаВыхода> <от> <до> [шаг] --project <папка проекта>
//   node render.mjs check --project <папка проекта>        (печатает отчёт window.__report() одной строкой JSON)
// Нужен Node 22+ (встроенный WebSocket) и Chrome/Edge/Chromium. Свой путь к браузеру: переменная CHROME.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, rmSync, readdirSync } from 'node:fs';
import { resolve, extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir, homedir } from 'node:os';
import { setTimeout as wait } from 'node:timers/promises';

if (typeof WebSocket === 'undefined') { console.error('Нужен Node 22 или новее: node -v'); process.exit(2); }
const raw = process.argv.slice(2), argv = [];
let PROJECT = process.env.MDR_PROJECT || process.cwd();
for (let i = 0; i < raw.length; i++) { if (raw[i] === '--project') PROJECT = raw[++i]; else argv.push(raw[i]); }
const mode = argv[0];
const ROOT = resolve(PROJECT);
const SKILL_SCENE = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'scene');

function findChrome() {
  if (process.env.CHROME && existsSync(process.env.CHROME)) return process.env.CHROME;
  const pf = process.env['PROGRAMFILES'] || 'C:\\Program Files', pf86 = process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', la = process.env.LOCALAPPDATA || '';
  const list = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    join(pf, 'Google/Chrome/Application/chrome.exe'), join(pf86, 'Google/Chrome/Application/chrome.exe'), join(la, 'Google/Chrome/Application/chrome.exe'), join(pf86, 'Microsoft/Edge/Application/msedge.exe'), join(pf, 'Microsoft/Edge/Application/msedge.exe'),
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  ];
  const pw = join(homedir(), '.cache/ms-playwright'); if (existsSync(pw)) for (const d of readdirSync(pw).sort().reverse()) if (d.startsWith('chromium-')) list.push(join(pw, d, 'chrome-linux64/chrome'), join(pw, d, 'chrome-linux/chrome'));
  return list.find(p => existsSync(p));
}
const CHROME = findChrome();
if (!CHROME) { console.error('Не нашёл Chrome. Установите Google Chrome или задайте путь в переменной CHROME.'); process.exit(2); }

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.svg': 'image/svg+xml' };
const server = createServer((req, res) => {
  if (req.headers.host !== `127.0.0.1:${server.address().port}`) { res.writeHead(403); return res.end(); }   // защита от подмены адреса (DNS rebinding)
  const url = decodeURIComponent(req.url.split('?')[0]);
  let p = null;
  if (url.startsWith('/scene/')) { const mine = join(ROOT, url), base = join(SKILL_SCENE, url.slice(7)); p = existsSync(mine) && statSync(mine).isFile() ? mine : base; }   // сцена проекта важнее сцены скилла
  else p = join(ROOT, url);
  if (url.includes('..') || !existsSync(p) || statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[extname(p).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); res.end(readFileSync(p));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));   // только свой компьютер
const HTTP = `http://127.0.0.1:${server.address().port}`;
const tmpProfile = join(tmpdir(), `mdr-chrome-${process.pid}`); mkdirSync(tmpProfile, { recursive: true });
const chrome = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--remote-debugging-port=0', `--user-data-dir=${tmpProfile}`, '--window-size=1200,2000', 'about:blank'], { stdio: 'ignore' });
let port = null;
for (let i = 0; i < 200 && !port; i++) { try { port = readFileSync(join(tmpProfile, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch { await wait(150); } }
let tg; for (let i = 0; i < 160 && port && !tg; i++) { try { tg = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page'); } catch { await wait(250); } }
if (!tg) { console.error('Chrome не стартовал'); try { chrome.kill(); } catch {} process.exit(1); }
const ws = new WebSocket(tg.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let mid = 0; const pend = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.method === 'Runtime.exceptionThrown') console.error('PAGE ERROR:', JSON.stringify(m.params.exceptionDetails).slice(0, 600)); if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') console.error('CONSOLE:', m.params.args.map(a => a.value || a.description).join(' ').slice(0, 400)); if (pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
const send = (method, params = {}) => new Promise(r => { const i = ++mid; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async x => { const m = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); if (m.result?.exceptionDetails) throw new Error(JSON.stringify(m.result.exceptionDetails).slice(0, 1200)); return m.result.result.value; };
const done = code => { try { ws.close(); } catch {} try { chrome.kill(); } catch {} server.close(); setTimeout(() => { try { rmSync(tmpProfile, { recursive: true, force: true }); } catch {} process.exit(code); }, 400); };
try {
  await send('Runtime.enable');
  await send('Page.navigate', { url: `${HTTP}/scene/scene.html` });
  for (let i = 0; i < 150; i++) { await wait(400); if (await ev('typeof window.renderAt === "function" && window.__loaded === true')) break; }
  await ev('Promise.resolve(window.ready).then(() => true)');
  if (mode === 'check') { console.log(await ev('JSON.stringify(window.__report())')); done(0); }
  else {
    const grab = t => ev(`(async()=>{ await renderAt(${t}); return document.getElementById('c').toDataURL('image/jpeg', 0.93).split(',')[1]; })()`);
    if (mode === 'stills') {
      const out = argv[1]; mkdirSync(out, { recursive: true });
      for (const t of argv.slice(2).map(Number)) { const t0 = Date.now(); writeFileSync(join(out, `${t.toFixed(2)}.jpg`), Buffer.from(await grab(t), 'base64')); console.log(t, ((Date.now() - t0) / 1000).toFixed(1) + ' с'); }
      console.log('stills ->', out); done(0);
    } else if (mode === 'frames') {
      const out = argv[1], from = +argv[2], to = +argv[3], step = +(argv[4] || 1); mkdirSync(out, { recursive: true }); const t0 = Date.now();
      for (let f = from; f < to; f += step) {
        const file = join(out, String(f + 1).padStart(5, '0') + '.jpg'); if (existsSync(file) && statSync(file).size > 5000) continue;   // уже готовый кадр не рисуем второй раз
        writeFileSync(file, Buffer.from(await grab(f / 30), 'base64'));
        if ((f - from) % 30 === 0) console.log(`кадр ${f}/${to}, ${((Date.now() - t0) / 1000).toFixed(0)} с`);
      }
      done(0);
    } else { console.error('режим? stills | frames | check'); done(2); }
  }
} catch (e) { console.error('FAILED:', e.message); done(1); }
