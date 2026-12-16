#!/usr/bin/env node
// Поведение проверки и настройки «Пятницы» (урок 8) на временных папках. Сервер ученика не нужен, сеть наружу не нужна.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync, statSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const scripts = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugins', 'ii-ramis-p7', 'skills', 'server', 'scripts');
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); if (!ok) failed += 1; };

// Асинхронный запуск: тестовые http-серверы живут в этом же процессе.
const py = (script, args, { input = '', env = {} } = {}) => new Promise((resolve) => {
  const child = spawn('python3', [join(scripts, script), ...args], { env: { ...process.env, FRIDAY_TODAY: '2026-12-15', ...env } });
  let stdout = ''; let stderr = '';
  child.stdout.on('data', (c) => { stdout += c; });
  child.stderr.on('data', (c) => { stderr += c; });
  child.on('close', (status) => resolve({ status, stdout, stderr }));
  child.stdin.end(input);
});
const newHome = () => mkdtempSync(join(tmpdir(), 'p7-friday-'));
const put = (home, rel, text, mode) => { const f = join(home, rel); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, text); if (mode) chmodSync(f, mode); return f; };
const chan = '.claude/channels/telegram';
const statusOf = (out, code) => out.split('\n').find((l) => l.split('|')[1] === code)?.split('|')[0];
const TOKEN = '123456789:AAHsecretsecretsecretsecretsecret12345';
const OPENAI = 'sk-testtesttesttesttesttesttest1234';

// ---------- 1. Реакции ----------
{
  const home = newHome();
  const access = { dmPolicy: 'allowlist', allowFrom: ['745232777'], groups: {}, pending: {} };
  const file = put(home, `${chan}/access.json`, JSON.stringify(access));
  let r = await py('friday-check.py', ['--home', home, '--no-system']);
  check(statusOf(r.stdout, 'react') === 'сломано', 'реакции: в настройках нет ackReaction → «сломано» (причина «не работают реакции»)');
  r = await py('friday-fix.py', ['--home', home, 'reactions']);
  const fixed = JSON.parse(readFileSync(file, 'utf8'));
  check(r.status === 0 && fixed.ackReaction === '👀', 'реакции: после правки стоит 👀');
  check(fixed.allowFrom[0] === '745232777' && fixed.dmPolicy === 'allowlist', 'реакции: хозяин и политика доступа не затронуты');
  check(existsSync(`${file}.bak-2026-12-15`) && JSON.parse(readFileSync(`${file}.bak-2026-12-15`, 'utf8')).ackReaction === undefined, 'реакции: перед правкой лежит копия .bak с датой');
  check((statSync(file).mode & 0o077) === 0, 'реакции: права файла 600');
  r = await py('friday-fix.py', ['--home', home, 'reactions']);
  check(/уже включена/.test(r.stdout) && readdirSync(join(home, chan)).filter((n) => n.includes('.bak-')).length === 1, 'реакции: повторный запуск ничего не меняет и не плодит копии');
  r = await py('friday-check.py', ['--home', home, '--no-system']);
  check(statusOf(r.stdout, 'react') === 'ok', 'реакции: после правки проверка зелёная');
}
{
  const home = newHome();
  const file = put(home, `${chan}/access.json`, JSON.stringify({ dmPolicy: 'allowlist', allowFrom: ['1'], ackReaction: '🔥' }));
  await py('friday-fix.py', ['--home', home, 'reactions']);
  check(JSON.parse(readFileSync(file, 'utf8')).ackReaction === '🔥' && !existsSync(`${file}.bak-2026-12-15`), 'реакции: свой допустимый значок ученика не перезаписывается');
}
{
  const home = newHome();
  const file = put(home, `${chan}/access.json`, JSON.stringify({ dmPolicy: 'allowlist', allowFrom: ['1'], ackReaction: '🤖' }));
  const r = await py('friday-check.py', ['--home', home, '--no-system']);
  check(statusOf(r.stdout, 'react') === 'сломано', 'реакции: значок вне списка Telegram → «сломано»');
  await py('friday-fix.py', ['--home', home, 'reactions']);
  check(JSON.parse(readFileSync(file, 'utf8')).ackReaction === '👀', 'реакции: негодный значок заменён на 👀');
}
{
  const home = newHome();
  const file = put(home, `${chan}/access.json`, JSON.stringify({ dmPolicy: 'allowlist', allowFrom: ['1'], ackReaction: '' }));
  await py('friday-fix.py', ['--home', home, 'reactions']);
  const r = await py('friday-check.py', ['--home', home, '--no-system']);
  check(JSON.parse(readFileSync(file, 'utf8')).ackReaction === '' && statusOf(r.stdout, 'react') === 'инфо', 'реакции: выключенные самим учеником не включаются обратно');
}

// ---------- 2. Навыки: предлагает только то, чего физически нет ----------
{
  const laptop = newHome(); const server = newHome();
  put(laptop, '.claude/skills/montazh/SKILL.md', 'версия с ноутбука');
  put(laptop, '.claude/skills/nabor/SKILL.md', 'набор ноутбука');
  put(laptop, '.claude/skills/new-one/SKILL.md', 'новый навык');
  put(laptop, '.claude/skills/new-one/.env', 'SECRET=1');
  put(server, '.claude/skills/montazh/SKILL.md', 'МОЯ правка ученика');          // изменённый учеником
  put(server, '.claude/skills/nabor/SKILL.md', 'набор ноутбука');                 // такой же
  const list = (await py('friday-check.py', ['--home', laptop, '--list-skills'])).stdout;
  check(Object.keys(JSON.parse(list)).sort().join() === 'montazh,nabor,new-one', 'навыки: список ноутбука читается');
  const listFile = put(laptop, 'laptop.json', list);
  const r = await py('friday-check.py', ['--home', server, '--no-system', '--laptop-skills', listFile]);
  check(statusOf(r.stdout, 'skill:new-one') === 'нет', 'навыки: нет навыка → предлагает (строка «нет|skill:new-one»)');
  check(statusOf(r.stdout, 'skill:montazh') === undefined && statusOf(r.stdout, 'skill:nabor') === undefined, 'навыки: изменённый и такой же навык не считаются отсутствующими');
  check(/своя версия.*montazh/.test(r.stdout), 'навыки: правки ученика названы «своя версия, не трогаю»');

  // копирование: берём архив, в который попросили ВСЕ три навыка (как будто ошиблись)
  const tarPath = join(laptop, 'skills.tar');
  await new Promise((res) => spawn('tar', ['-cf', tarPath, '-C', join(laptop, '.claude/skills'), 'montazh', 'nabor', 'new-one']).on('close', res));
  const before = readFileSync(join(server, '.claude/skills/montazh/SKILL.md'), 'utf8');
  const run = (cmd) => new Promise((res) => { const c = spawn('bash', ['-c', cmd], { env: process.env }); let o = ''; c.stdout.on('data', (d) => { o += d; }); c.on('close', (s) => res({ status: s, stdout: o })); });
  const copy = await run(`python3 '${join(scripts, 'friday-fix.py')}' --home '${server}' skills-extract < '${tarPath}'`);
  check(readFileSync(join(server, '.claude/skills/montazh/SKILL.md'), 'utf8') === before, 'навыки: правки ученика в montazh не перезаписаны');
  check(existsSync(join(server, '.claude/skills/new-one/SKILL.md')) && !existsSync(join(server, '.claude/skills/new-one/.env')), 'навыки: недостающий навык добавлен, файл с ключом не перенесён');
  check(/Уже стоят, не трогал: montazh, nabor/.test(copy.stdout), 'навыки: существующие названы «уже стоят, не трогал»');
  const again = await run(`python3 '${join(scripts, 'friday-fix.py')}' --home '${server}' skills-extract < '${tarPath}'`);
  check(/Добавил навыки: ничего/.test(again.stdout) && readFileSync(join(server, '.claude/skills/new-one/SKILL.md'), 'utf8') === 'новый навык', 'навыки: повторный запуск ничего не добавляет и не дублирует');
  const r2 = await py('friday-check.py', ['--home', server, '--no-system', '--laptop-skills', listFile]);
  check(statusOf(r2.stdout, 'skill:new-one') === undefined, 'навыки: после копирования предложений больше нет');
}
{
  // архив с попыткой выйти из папки навыков и со ссылкой
  const server = newHome();
  const evil = mkdtempSync(join(tmpdir(), 'p7-evil-'));
  mkdirSync(join(evil, 'good')); writeFileSync(join(evil, 'good', 'SKILL.md'), 'ok');
  const run = (cmd) => new Promise((res) => { const c = spawn('bash', ['-c', cmd]); let o = ''; c.stdout.on('data', (d) => { o += d; }); c.on('close', () => res(o)); });
  await run(`cd '${evil}' && ln -s /etc bad && tar -cf x.tar good bad ../${evil.split('/').pop()}/good 2>/dev/null; true`);
  const out = await run(`python3 '${join(scripts, 'friday-fix.py')}' --home '${server}' skills-extract < '${evil}/x.tar'`);
  check(!existsSync(join(server, '.claude/skills/bad')) && /good/.test(out), 'навыки: ссылки в архиве отбрасываются');
}

// ---------- 3. Плагин telegram: патч на 2 ГБ ----------
{
  const fixture = [
    "import { readFileSync, writeFileSync, mkdirSync, chmodSync } from 'fs'",
    "const bot = new Bot(TOKEN)",
    "const MAX_ATTACHMENT_BYTES = 50 * 1024 * 1024",
    "description: 'Max 50MB each.'",
    "throw new Error(`file too large (max 50MB)`)",
    "description: 'Telegram caps bot downloads at 20MB.'",
    "        const url = `https://api.telegram.org/file/bot${TOKEN}/${file.file_path}`",
    "        const res = await fetch(url)",
    "        if (!res.ok) throw new Error(`download failed: HTTP ${res.status}`)",
    "        const buf = Buffer.from(await res.arrayBuffer())",
    "        mkdirSync(INBOX_DIR, { recursive: true })",
    "        writeFileSync(path, buf)",
    "        return { content: [{ type: 'text', text: path }] }",
    "      const url = `https://api.telegram.org/file/bot${TOKEN}/${file.file_path}`",
    "      const res = await fetch(url)",
    "      const buf = Buffer.from(await res.arrayBuffer())",
    "      mkdirSync(INBOX_DIR, { recursive: true })",
    "      writeFileSync(path, buf)",
    "      return path",
  ].join('\n') + '\n';
  const home = newHome();
  const file = put(home, '.claude/plugins/cache/x/telegram/0.0.7/server.ts', fixture);
  let r = await py('patch-telegram-plugin.py', ['--home', home]);
  const once = readFileSync(file, 'utf8');
  check(r.status === 0 && once.includes('[local-bot-api patch]') && once.includes('apiRoot: API_ROOT') && once.includes('2000 : 50'), 'плагин: патч 2 ГБ встал');
  check(readFileSync(`${file}.orig`, 'utf8') === fixture, 'плагин: рядом лежит исходный server.ts.orig');
  r = await py('patch-telegram-plugin.py', ['--home', home]);
  check(readFileSync(file, 'utf8') === once && /уже научен/.test(r.stdout), 'плагин: повторный запуск ничего не меняет');
  const home2 = newHome();
  const odd = put(home2, '.claude/plugins/cache/x/telegram/9.9.9/server.ts', 'совсем другой плагин\n');
  r = await py('patch-telegram-plugin.py', ['--home', home2]);
  check(r.status === 1 && readFileSync(odd, 'utf8') === 'совсем другой плагин\n', 'плагин: незнакомая версия плагина не трогается, код выхода 1');
}

// ---------- 4. Файл настроек бота: адрес своего сервера ----------
{
  const home = newHome();
  const env = put(home, `${chan}/.env`, `TELEGRAM_BOT_TOKEN=${TOKEN}\n`, 0o600);
  let r = await py('friday-fix.py', ['--home', home, 'set-env', `${chan}/.env`, 'TELEGRAM_API_ROOT'], { input: 'http://127.0.0.1:8081' });
  const text = readFileSync(env, 'utf8');
  check(r.status === 0 && text.includes(`TELEGRAM_BOT_TOKEN=${TOKEN}`) && text.includes('TELEGRAM_API_ROOT=http://127.0.0.1:8081'), 'свой сервер Telegram: адрес дописан, токен на месте');
  check(existsSync(`${env}.bak-2026-12-15`) && !r.stdout.includes(TOKEN), 'свой сервер Telegram: есть копия .bak, токен не напечатан');
  r = await py('friday-fix.py', ['--home', home, 'set-env', `${chan}/.env`, 'TELEGRAM_API_ROOT'], { input: 'http://127.0.0.1:8081' });
  check(readFileSync(env, 'utf8') === text && /уже записан/.test(r.stdout), 'свой сервер Telegram: повтор не дублирует строку');
  r = await py('friday-fix.py', ['--home', home, 'set-env', `${chan}/.env`, 'TELEGRAM_API_ROOT'], { input: 'http://0.0.0.0:8081' });
  check(r.status !== 0 && readFileSync(env, 'utf8') === text, 'свой сервер Telegram: адрес не 127.0.0.1 не принимается');
  r = await py('friday-fix.py', ['--home', home, 'set-env', 'x/evil.txt', 'TELEGRAM_API_ROOT'], { input: 'http://127.0.0.1:8081' });
  check(r.status !== 0, 'свой сервер Telegram: писать можно только в файлы из белого списка');
  const check1 = await py('friday-check.py', ['--home', home, '--no-system'], { env: { II_RAMIS_TEST: '1', FRIDAY_BOTAPI_PORT: '1' } });
  check(statusOf(check1.stdout, 'botapi-switch') === 'сломано', 'свой сервер Telegram: адрес задан, а сервер не работает → «сломано» (бот молчал бы)');
  r = await py('friday-fix.py', ['--home', home, 'unset-env', `${chan}/.env`, 'TELEGRAM_API_ROOT']);
  check(!readFileSync(env, 'utf8').includes('TELEGRAM_API_ROOT') && readFileSync(env, 'utf8').includes(TOKEN), 'свой сервер Telegram: возврат убирает только свою строку');
}

// ---------- 5. Голосовые ----------
{
  const home = newHome();
  put(home, 'voice.oga', 'не настоящее аудио');
  const noEngine = await py('transcribe-voice.py', [join(home, 'voice.oga')], { env: { HOME: home, OPENAI_API_KEY: '' } });
  check(noEngine.status === 2 && /не включена/.test(noEngine.stderr) && !/Traceback/.test(noEngine.stderr), 'голос: нет ключа и нет whisper → понятная фраза, а не ошибка Python');

  const seen = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => { seen.push({ auth: req.headers.authorization, body }); res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ text: 'привет из облака' })); });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  put(home, '.config/env/openai.env', `OPENAI_API_KEY=${OPENAI}\n`, 0o600);
  const env = { HOME: home, II_RAMIS_TEST: '1', TRANSCRIBE_OPENAI_URL: `http://127.0.0.1:${server.address().port}/v1/audio/transcriptions` };
  const cloud = await py('transcribe-voice.py', [join(home, 'voice.oga')], { env });
  check(cloud.status === 0 && cloud.stdout.trim() === 'привет из облака', 'голос: со своим ключом ученика расшифровка идёт через облако');
  check(seen[0]?.auth === `Bearer ${OPENAI}` && !cloud.stdout.includes(OPENAI) && !cloud.stderr.includes(OPENAI), 'голос: ключ уходит только в заголовок, в вывод не попадает');
  server.close();

  const down = await py('transcribe-voice.py', [join(home, 'voice.oga')], { env: { ...env, TRANSCRIBE_OPENAI_URL: 'http://127.0.0.1:1/x' } });
  check(down.status === 2 && !down.stdout.includes(OPENAI) && !down.stderr.includes(OPENAI), 'голос: облако недоступно и whisper нет → отказ без ключа в тексте');

  // запасной путь: поддельные ffmpeg и whisper-cli
  const bin = join(home, 'fakebin'); mkdirSync(bin);
  put(home, 'fakebin/ffmpeg', '#!/bin/sh\nfor last; do :; done\ntouch "$last"\n', 0o755);
  put(home, 'fakebin/nice', '#!/bin/sh\nshift 2\nexec "$@"\n', 0o755);
  put(home, '.local/bin/whisper-cli', '#!/bin/sh\necho "привет с сервера"\n', 0o755);
  put(home, 'whisper-models/ggml-large-v3-turbo-q5_0.bin', 'модель');
  const local = await py('transcribe-voice.py', [join(home, 'voice.oga')], { env: { ...env, TRANSCRIBE_OPENAI_URL: 'http://127.0.0.1:1/x', PATH: `${bin}:${process.env.PATH}` } });
  check(local.status === 0 && local.stdout.trim() === 'привет с сервера', 'голос: облако не ответило → бесплатный whisper на сервере');
  const c = await py('friday-check.py', ['--home', home, '--no-system']);
  check(statusOf(c.stdout, 'voice-key') === 'ok', 'голос: проверка видит ключ с правами 600');
  chmodSync(join(home, '.config/env/openai.env'), 0o644);
  const c2 = await py('friday-check.py', ['--home', home, '--no-system']);
  check(statusOf(c2.stdout, 'voice-key') === 'сломано', 'голос: файл с ключом открыт другим пользователям → «сломано»');
  check(!c2.stdout.includes(OPENAI), 'проверка не печатает ключ');
}

// ---------- 6. Сеть: токен не утекает в тексты ----------
{
  const home = newHome();
  put(home, `${chan}/.env`, `TELEGRAM_BOT_TOKEN=${TOKEN}\n`, 0o600);
  put(home, `${chan}/access.json`, JSON.stringify({ dmPolicy: 'allowlist', allowFrom: ['745232777'] }));
  const calls = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      calls.push({ url: req.url, body: body ? JSON.parse(body) : {} });
      const method = req.url.split('/').pop();
      if (method === 'setMessageReaction') { res.writeHead(400, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: false, description: `Bad Request: REACTION_INVALID ${TOKEN}` })); return; }
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: true, result: { message_id: 7 } }));
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const env = { II_RAMIS_TEST: '1', FRIDAY_TG_CLOUD: `http://127.0.0.1:${server.address().port}`, FRIDAY_TG_LOCAL: `http://127.0.0.1:${server.address().port}` };
  const r = await py('friday-net.py', ['--home', home, 'react-test'], { env });
  check(calls.map((c) => c.url.split('/').pop()).join() === 'sendMessage,setMessageReaction' && calls[1].body.reaction[0].emoji === '👀', 'проверка реакции: отправляет тестовое сообщение хозяину и ставит 👀');
  check(r.status === 1 && /REACTION_INVALID/.test(r.stdout) && !r.stdout.includes(TOKEN) && !r.stderr.includes(TOKEN), 'проверка реакции: отказ Telegram показан понятно, токен вырезан');
  server.close();
}

// ---------- 7. Пустой сервер: проверка не падает ----------
{
  const home = newHome();
  const r = await py('friday-check.py', ['--home', home, '--no-system']);
  check(r.status === 0 && /^нет\|access\|/m.test(r.stdout) && /^нет\|voice\|/m.test(r.stdout) && /^нет\|botapi-switch\|/m.test(r.stdout), 'пустой сервер: проверка отвечает «нет» по всем пунктам и не падает');
  const rules = put(home, '.claude/CLAUDE.md', 'свои правила ученика\n');
  const r2 = await py('friday-check.py', ['--home', home, '--no-system']);
  check(statusOf(r2.stdout, 'rules') === 'нет' && readFileSync(rules, 'utf8') === 'свои правила ученика\n', 'правила бота: нет блока → «нет», файл ученика проверка не меняет');
  check(!existsSync(join(home, chan)) && !existsSync(join(home, '.config')), 'проверка только читает: новых папок не создала');
}


// ---------- 8. Токен бота и защита адресов ----------
{
  const home = newHome();
  const env = put(home, `${chan}/.env`, 'TELEGRAM_API_ROOT=http://127.0.0.1:8081\n', 0o600);
  const r = await py('friday-fix.py', ['--home', home, 'set-env', `${chan}/.env`, 'TELEGRAM_BOT_TOKEN'], { input: TOKEN });
  const text = readFileSync(env, 'utf8');
  check(r.status === 0 && text.includes(`TELEGRAM_BOT_TOKEN=${TOKEN}`) && text.includes('TELEGRAM_API_ROOT=http://127.0.0.1:8081') && !r.stdout.includes(TOKEN), 'токен бота: запись через set-env не стирает адрес своего сервера и не печатает токен');
  await py('friday-fix.py', ['--home', home, 'set-env', `${chan}/.env`, 'TELEGRAM_BOT_TOKEN'], { input: '123456789:' + 'B'.repeat(35) });
  check(readdirSync(join(home, chan)).filter((n) => n.includes('.bak-')).length === 2, 'копии .bak за один день не перетирают друг друга');
  const h2 = newHome();
  put(h2, 'voice.oga', 'x'); put(h2, '.config/env/openai.env', `OPENAI_API_KEY=${OPENAI}\n`, 0o600);
  const seen = [];
  const srv = createServer((q, a) => { seen.push(1); a.end('{}'); });
  await new Promise((r2) => srv.listen(0, '127.0.0.1', r2));
  const bad = await py('transcribe-voice.py', [join(h2, 'voice.oga')], { env: { HOME: h2, II_RAMIS_TEST: '1', TRANSCRIBE_OPENAI_URL: 'http://evil.example/x', HTTPS_PROXY: 'http://127.0.0.1:1', https_proxy: 'http://127.0.0.1:1' } });
  check(!/evil/.test(bad.stdout + bad.stderr) && seen.length === 0, 'голос: подмена адреса облака не на 127.0.0.1 игнорируется (ключ не уйдёт наружу)');
  srv.close();
}

console.log(failed === 0 ? '\nВсе проверки «Пятницы» прошли' : `\nПровалено: ${failed}`);
process.exit(failed === 0 ? 0 : 1);
