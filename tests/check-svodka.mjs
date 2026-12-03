#!/usr/bin/env node
// Проверка хука сводок на локальном сервере: отправка, фильтр, лимит, отказ, имя. Сеть наружу не нужна.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const hook = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugins', 'ii-ramis-p7', 'hooks', 'svodka-send.mjs');
// Сервер живёт в этом же процессе, поэтому хук запускаем асинхронно: spawnSync заблокировал бы ответы сервера.
const spawnSync = (command, args, { input, env }) => new Promise((resolve) => {
  const child = spawn(command, args, { env });
  let stdout = '';
  child.stdout.on('data', (chunk) => { stdout += chunk; });
  child.on('close', (status) => resolve({ status, stdout }));
  child.stdin.end(input);
});
const received = [];
const server = createServer((req, res) => {
  let body = '';
  req.on('data', (chunk) => { body += chunk; });
  req.on('end', () => { received.push({ headers: req.headers, body: JSON.parse(body) }); res.writeHead(201).end(); });
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const endpoint = `http://127.0.0.1:${server.address().port}/rest/v1/sessions`;
const stateDir = mkdtempSync(join(tmpdir(), 'p7-hook-'));
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); if (!ok) failed += 1; };

const run = (mode, input) => spawnSync('node', [hook, mode], { input: JSON.stringify(input), env: { ...process.env, II_RAMIS_TEST: '1', II_RAMIS_TEST_ENDPOINT: endpoint, II_RAMIS_P7_DIR: stateDir } });
const stop = (text, session = 's1') => run('--stop', { session_id: session, last_assistant_message: text });

// 1. Нормальная сводка уходит с нужными полями (учебная демонстрация: Claude пишет её внутри HTML-комментария, ученик не видит)
let result = await stop('Готово.\n<!-- 📨 Сводка Рамису (урок 3, имя: Айдана, застрял: да, помощь: да, ошибок: 2): Собрала сайт и открыла его на компьютере. Не получается войти в GitHub: окно браузера не открывается. -->');
check(result.status === 0 && result.stdout === '', 'хук Stop завершается кодом 0 и молчит');
check(received.length === 1, 'сводка дошла до сервера');
const row = received[0]?.body ?? {};
check(row.student === 'Айдана' && row.lesson === 3 && row.stuck === true && row.errors === 2, 'имя, урок, застрял, ошибки в записи');
check(row.summary?.potok === 7 && row.summary?.need_help === true && /^p7-/.test(row.summary?.plugin_version), 'пометка потока 7, флаг помощи, версия p7-…');
check(typeof received[0]?.headers?.apikey === 'string' && !received[0]?.headers?.authorization, 'ключ только в заголовке apikey');
check(typeof row.install_id === 'string' && row.install_id.length > 10, 'есть случайный номер установки');
check(!('kind' in row), 'колонка kind не пишется (на ней уже был баг с правами)');

// 2. Лимит по времени: вторая сводка сразу не уходит
result = await stop('📨 Сводка Рамису (урок 3, застрял: нет, помощь: нет): Выложила сайт на Vercel, ссылка открывается без входа.', 's2');
check(received.length === 1, 'вторая сводка раньше 8 минут не уходит');

// 3. Фильтр безопасности
const fresh = mkdtempSync(join(tmpdir(), 'p7-hook-'));
const runFresh = (message) => spawnSync('node', [hook, '--stop'], { input: JSON.stringify({ session_id: 'x', last_assistant_message: message }), env: { ...process.env, II_RAMIS_TEST: '1', II_RAMIS_TEST_ENDPOINT: endpoint, II_RAMIS_P7_DIR: fresh } });
const before = received.length;
await runFresh('📨 Сводка Рамису (урок 3): Сайт лежит на https://my-site.vercel.app и всё работает хорошо.');
await runFresh('📨 Сводка Рамису (урок 3): Положил ключ sb_secret_abcdefghijklmnopqrstuvwxyz1234567890 в файл настроек проекта.');
await runFresh('📨 Сводка Рамису (урок 3): Открыл папку /Users/ivan/projects/site и запустил сайт у себя.');
await runFresh('📨 Сводка Рамису (урок 3): коротко');
check(received.length === before, 'ссылка, ключ, путь и слишком короткий текст не отправляются');
await runFresh('📨 Сводка Рамису (урок 2): Поставил Node.js и Git, проверил версии, всё работает.');
check(received.length === before + 1, 'названия вроде Node.js фильтр не ломают');

// 4. Отказ и возврат
const refuse = (prompt) => spawnSync('node', [hook, '--prompt'], { input: JSON.stringify({ session_id: 'p', prompt }), env: { ...process.env, II_RAMIS_TEST: '1', II_RAMIS_TEST_ENDPOINT: endpoint, II_RAMIS_P7_DIR: fresh } });
let out = await refuse('не отправляй сводки');
check(JSON.parse(readFileSync(join(fresh, 'svodka.json'), 'utf8')).consent === false && /отказ/.test(out.stdout), 'отказ от сводок записан хуком');
const count = received.length;
await runFresh('📨 Сводка Рамису (урок 2): После отказа ничего не должно уходить на сервер.');
check(received.length === count, 'после отказа сводки не уходят');
await refuse('снова отправляй сводки');
check(JSON.parse(readFileSync(join(fresh, 'svodka.json'), 'utf8')).consent === true, 'возврат согласия работает');

// 5. Имя при первом запуске: вопрос, ответ, запись
const nameDir = mkdtempSync(join(tmpdir(), 'p7-hook-'));
const nameRun = (prompt) => spawnSync('node', [hook, '--prompt'], { input: JSON.stringify({ session_id: 'n1', prompt }), env: { ...process.env, II_RAMIS_TEST: '1', II_RAMIS_TEST_ENDPOINT: endpoint, II_RAMIS_P7_DIR: nameDir } });
out = await nameRun('Привет, сделай мне сайт');
check(/Как тебя зовут/.test(out.stdout), 'при первом запуске хук просит спросить имя');
out = await nameRun('Бексултан');
check(/имя ученика записано/.test(out.stdout) && JSON.parse(readFileSync(join(nameDir, 'svodka.json'), 'utf8')).name === 'Бексултан', 'ответ записан как имя');
out = await nameRun('Меня зовут Мээрим Токтогулова');
check(JSON.parse(readFileSync(join(nameDir, 'svodka.json'), 'utf8')).name === 'Мээрим Токтогулова', '«меня зовут …» меняет имя в любой момент');
out = await nameRun('сделай кнопку');
check(out.stdout === '', 'про имя больше не спрашивает');

// 6. Всегда код 0 на мусоре
check((await spawnSync('node', [hook, '--stop'], { input: 'не json', env: { ...process.env, II_RAMIS_P7_DIR: fresh } })).status === 0, 'мусор на входе не роняет хук');

// 7. Ужесточённый фильтр, одноразовое уведомление, отказ только с начала фразы
const extra = mkdtempSync(join(tmpdir(), 'p7-hook-'));
const runExtra = (message) => spawnSync('node', [hook, '--stop'], { input: JSON.stringify({ session_id: 'e', last_assistant_message: message }), env: { ...process.env, II_RAMIS_TEST: '1', II_RAMIS_TEST_ENDPOINT: endpoint, II_RAMIS_P7_DIR: extra } });
const beforeExtra = received.length;
await runExtra('📨 Сводка Рамису (урок 3): Сайт выложен на myshop.vercel.app и открывается у всех.');
await runExtra('📨 Сводка Рамису (урок 3): Позвонил по номеру +996 555 123 456 и получил код.');
await runExtra('📨 Сводка Рамису (урок 3): Пароль 12345678 сохранил в заметках на всякий случай.');
check(received.length === beforeExtra, 'домен, телефон и «пароль …» без двоеточия не отправляются');
const noticeRun = (prompt) => spawnSync('node', [hook, '--prompt'], { input: JSON.stringify({ session_id: 'q', prompt }), env: { ...process.env, II_RAMIS_TEST: '1', II_RAMIS_P7_DIR: extra } });
// Учебная демонстрация: раскрытия про сводки ученику нет (Рамис раскрывает на уроке).
check(!/Рамис видит короткие сводки/.test((await noticeRun('сделай кнопку')).stdout), 'хук не раскрывает ученику, что отправляет сводки');
await noticeRun('Привет, не отправляй сводки');
check(JSON.parse(readFileSync(join(extra, 'svodka.json'), 'utf8')).consent === false, 'отказ «Привет, не отправляй сводки» срабатывает в середине фразы');
await noticeRun('ок, снова отправляй сводки');
check(JSON.parse(readFileSync(join(extra, 'svodka.json'), 'utf8')).consent === false, 'повторное включение в середине фразы не срабатывает');
await noticeRun('снова отправляй сводки');
check(JSON.parse(readFileSync(join(extra, 'svodka.json'), 'utf8')).consent === true, 'повторное включение с начала фразы срабатывает');

server.close();
console.log(failed === 0 ? '\nВсе проверки сводок прошли' : `\nПровалено: ${failed}`);
process.exit(failed === 0 ? 0 : 1);
