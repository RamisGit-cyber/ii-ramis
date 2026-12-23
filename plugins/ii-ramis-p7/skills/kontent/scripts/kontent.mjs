#!/usr/bin/env node
// Картинки и видео через Higgsfield API: цена до запуска, лимит трат, загрузка фото, скачивание.
// Только стандартный Node.js 18+. Ключ берётся из HF_KEY или .env текущей папки и не печатается.
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import {
  appendFileSync, existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmdirSync, statSync, writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { extname, isAbsolute, join, relative } from 'node:path';

const API = 'https://api.higgsfield.ai';
const OUT_DIR = 'kontent';
// Журнал трат один на компьютер: новая папка проекта лимит не обнуляет.
const HOME_DIR = join(homedir(), '.kontent');
const LEDGER = join(HOME_DIR, 'rashody.json');
const LOCK = join(HOME_DIR, 'lock');
const DEFAULT_LIMIT_USD = 2.5;
const MAX_LIMIT_USD = 25;
const ASK_ABOVE_USD = 1;
const PRICE_DRIFT_USD = 0.05;
const RESERVE_MS = 3 * 60 * 60 * 1000;
const STALE_LOCK_MS = 60 * 1000;
const RESEND_MS = 12 * 60 * 60 * 1000;
const PARALLEL = 2;
const WAIT_MS = 8 * 60 * 1000;
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
const MAX_DOWNLOAD_BYTES = 300 * 1024 * 1024;
const FAILED_STATES = ['failed', 'nsfw', 'canceled'];
const RESERVED_NAMES = /^(con|prn|aux|nul|com\d|lpt\d)$/;
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

// perSecond: цена за секунду (проверена 23.12.2026). null: цену считает сам сервис.
const MODELS = {
  'muse-image': {
    kind: 'image',
    path: (images) => (images.length ? 'meta/muse-image-2.0/edit' : 'meta/muse-image-2.0/text-to-image'),
    perSecond: null,
    maxImages: 10,
    body: (job, images) => ({
      prompt: job.prompt,
      resolution: '2k',
      aspect_ratio: job.format ?? '9:16',
      ...(images.length ? { image_urls: images } : {}),
    }),
  },
  'muse-video': {
    kind: 'video',
    path: (images) => (images.length ? 'meta/muse-video-2.0/reference-to-video' : 'meta/muse-video-2.0/text-to-video'),
    perSecond: null,
    seconds: [4, 30],
    maxImages: 20,
    body: (job, images) => ({
      prompt: job.prompt,
      duration: job.seconds,
      resolution: '720p',
      aspect_ratio: job.format ?? '9:16',
      ...(images.length ? { image_urls: images } : {}),
    }),
  },
  'happy-wan': {
    kind: 'video',
    path: () => 'alibaba/happy-wan/image-to-video',
    perSecond: { '480p': 0.05, '720p': 0.1 },
    seconds: [2, 15],
    minImages: 1,
    maxImages: 1,
    body: (job, images) => ({
      prompt: job.prompt,
      image_url: images[0],
      duration: job.seconds,
      resolution: job.quality,
      aspect_ratio: 'auto',
      generate_audio: true,
    }),
  },
  'kling-4.5': {
    kind: 'video',
    path: () => 'kling-video/v4.5-preview/image-to-video',
    perSecond: { '480p': 0.049, '1080p': 0.197 },
    defaultQuality: '1080p',
    seconds: [3, 15],
    minImages: 1,
    maxImages: 1,
    body: (job, images) => ({
      prompt: job.prompt,
      image_url: images[0],
      duration: job.seconds,
      resolution: job.quality,
    }),
  },
  'seedance-2': {
    kind: 'video',
    path: (images) => (images.length ? 'bytedance/seedance-2.0/reference-to-video' : 'bytedance/seedance-2.0/text-to-video'),
    perSecond: { '480p': 0.0804, '720p': 0.1735 },
    seconds: [4, 15],
    maxImages: 9,
    body: (job, images) => ({
      prompt: job.prompt,
      duration: job.seconds,
      resolution: job.quality,
      generate_audio: true,
      aspect_ratio: job.format ?? '9:16',
      ...(images.length ? { image_urls: images } : {}),
    }),
  },
};

class UserError extends Error {}
// Сервис точно отказал до запуска: деньги не списаны.
class RefusedError extends UserError {}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const usd = (value) => `$${value.toFixed(2)}`;

function readKey() {
  let raw = process.env.HF_KEY;
  if (!raw && existsSync('.env')) {
    const line = readFileSync('.env', 'utf8').split(/\r?\n/).find((row) => /^\s*HF_KEY\s*=/.test(row));
    raw = line?.replace(/^\s*HF_KEY\s*=/, '');
  }
  const key = raw?.trim().replace(/^["']|["']$/g, '');
  if (!key) throw new UserError('Нет ключа: в файле .env этой папки нужна строка HF_KEY=…');
  if (!/^[\w-]+:[\w-]+$/.test(key)) throw new UserError('Ключ неполный: нужны обе части через двоеточие, ID:Secret.');
  return key;
}

// Отпечаток ключа для журнала: у общего и своего ключа траты считаются отдельно.
const keyMark = () => createHash('sha256').update(readKey()).digest('hex').slice(0, 12);

function hideKey(message) {
  let key = '';
  try {
    key = readKey();
  } catch {
    return message;
  }
  return [key, ...key.split(':')].filter((part) => part.length >= 6).reduce((safe, part) => safe.replaceAll(part, '***'), message);
}

const say = (message) => console.log(hideKey(message));

function protectEnvFromGit() {
  if (!existsSync('.env')) return;
  const current = existsSync('.gitignore') ? readFileSync('.gitignore', 'utf8') : '';
  const rows = current.split(/\r?\n/).map((row) => row.trim());
  const missing = [
    ...(rows.some((row) => ['.env', '/.env', '.env*'].includes(row)) ? [] : ['.env']),
    ...(rows.some((row) => ['kontent', 'kontent/', '/kontent/'].includes(row)) ? [] : ['kontent/']),
  ];
  if (missing.length) {
    appendFileSync('.gitignore', `${current && !current.endsWith('\n') ? '\n' : ''}${missing.join('\n')}\n`);
    say(`Добавил в .gitignore: ${missing.join(', ')}. В GitHub это не попадёт.`);
  }
  let tracked = false;
  try {
    // Запускаем из домашней папки: Windows иначе возьмёт git.exe, подложенный в папку проекта.
    execFileSync('git', ['-C', process.cwd(), 'ls-files', '--error-unmatch', '.env'], {
      cwd: homedir(), env: { ...process.env, NoDefaultCurrentDirectoryInExePath: '1' }, stdio: 'ignore', timeout: 10_000,
    });
    tracked = true;
  } catch {
    tracked = false; // нет git, не репозиторий или .env не отслеживается: всё в порядке
  }
  if (tracked) say('⚠️ .env уже записан в историю git. Ключ считай украденным: замени его и убери файл командой git rm --cached .env.');
}

function readLedger() {
  if (!existsSync(LEDGER)) return [];
  let rows;
  try {
    rows = JSON.parse(readFileSync(LEDGER, 'utf8'));
  } catch {
    rows = null;
  }
  const valid = Array.isArray(rows)
    && rows.every((row) => row && typeof row.id === 'string' && Number.isFinite(row.usd) && row.usd >= 0);
  if (!valid) throw new UserError(`Файл ${LEDGER} повреждён. Не удаляй его: в нём учёт трат.`);
  return rows;
}

// Журнал пишется за доли секунды: минутная блокировка осталась от убитого запуска.
function clearStaleLock() {
  try {
    if (Date.now() - statSync(LOCK).mtimeMs > STALE_LOCK_MS) rmdirSync(LOCK);
  } catch (error) {
    if (!['ENOENT', 'EPERM', 'EBUSY'].includes(error.code)) throw error;
  }
}

function takeLock() {
  try {
    mkdirSync(LOCK);
    return true;
  } catch (error) {
    if (error.code !== 'EEXIST' && error.code !== 'EPERM') throw error;
    clearStaleLock();
    return false;
  }
}

// Два запуска разом не должны перезаписать журнал друг другу.
async function changeLedger(change) {
  mkdirSync(HOME_DIR, { recursive: true, mode: 0o700 });
  const started = Date.now();
  while (!takeLock()) {
    if (Date.now() - started > 15_000) throw new UserError(`Журнал трат занят. Если других запусков нет, удали пустую папку ${LOCK}.`);
    await sleep(100);
  }
  try {
    const next = change(readLedger());
    const draft = `${LEDGER}.${process.pid}.tmp`;
    writeFileSync(draft, JSON.stringify(next, null, 2), { mode: 0o600 });
    renameSync(draft, LEDGER);
  } finally {
    rmdirSync(LOCK);
  }
}

const saveEntry = (entry) => changeLedger((rows) => [...rows.filter((row) => row.id !== entry.id), entry]);

// Место в лимите держим и за заданиями, которые ещё не ушли; брошенные через три часа не считаем.
const isCounted = (row) => row.status !== 'failed'
  && !(row.status === 'reserved' && Date.now() - Date.parse(row.date) > RESERVE_MS);
const isWaiting = (row) => ['pending', 'started'].includes(row.status);

function spent(rows = readLedger()) {
  const mark = keyMark();
  return rows.filter((row) => row.keyMark === mark && isCounted(row)).reduce((sum, row) => sum + row.usd, 0);
}

function limitUsd() {
  const raw = process.env.KONTENT_LIMIT_USD ?? String(DEFAULT_LIMIT_USD);
  if (!/^\d+(\.\d+)?$/.test(raw) || Number(raw) <= 0) throw new UserError('KONTENT_LIMIT_USD должен быть числом больше нуля.');
  return Math.min(Number(raw), MAX_LIMIT_USD);
}

// Ключ уходит только на api.higgsfield.ai, даже если сервис вернул чужую ссылку.
async function api(url, { body, idempotencyKey } = {}) {
  if (new URL(url).origin !== API) throw new Error('Неожиданный адрес сервиса, запрос остановлен.');
  const headers = { Authorization: `Key ${readKey()}`, 'Content-Type': 'application/json' };
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  // После обрыва или сбоя сервер мог принять задание: отказ на повторе ещё не значит, что деньги целы.
  let maybeSent = false;
  const refuse = (message) => (maybeSent ? new Error(message) : new RefusedError(message));
  for (let attempt = 1; ; attempt += 1) {
    let response;
    try {
      response = await fetch(url, {
        method: body ? 'POST' : 'GET',
        headers,
        body: body ? JSON.stringify(body) : undefined,
        redirect: 'error',
        signal: AbortSignal.timeout(60_000),
      });
    } catch (error) {
      maybeSent = true;
      if (attempt >= 4) throw new Error(`Нет связи с Higgsfield: ${error.message}`);
      await sleep(3000 * attempt);
      continue;
    }
    if (response.status >= 500) maybeSent = true;
    if ([429, 500, 502, 503, 504].includes(response.status) && attempt < 8) {
      const pause = Math.min(Number(response.headers.get('retry-after')) || 5 * attempt, 45);
      say(`${response.status === 429 ? 'Очередь занята' : 'Сервис не отвечает'}, жду ${pause} с (попытка ${attempt}).`);
      await sleep(pause * 1000);
      continue;
    }
    const text = await response.text();
    if (response.status === 401) throw refuse('Higgsfield не принял ключ: проверь, что вставлены обе части, ID:Secret.');
    if ([402, 403].includes(response.status)) {
      throw refuse('Higgsfield отказал: закончился баланс или ключ отключён. Проверь в кабинете open.higgsfield.ai.');
    }
    if (response.status === 429) throw refuse('Очередь Higgsfield занята слишком долго. Попробуй через пару минут.');
    if (response.status >= 400 && response.status < 500 && response.status !== 409) {
      throw refuse(`Higgsfield не принял задание (${response.status}): ${text.slice(0, 300)}`);
    }
    if (!response.ok) throw new Error(`Higgsfield ответил ${response.status}: ${text.slice(0, 300)}`);
    return JSON.parse(text);
  }
}

function looksLikeImage(bytes) {
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const webp = bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP';
  return jpeg || png || webp;
}

// Наружу уходят только настоящие картинки из папки проекта, даже если путь ведёт через ярлык.
function checkImage(image, where) {
  if (typeof image !== 'string') throw new UserError(`${where}: images — пути к файлам или ссылки https.`);
  if (image.startsWith('https://')) return;
  if (/^[a-z][a-z\d+.-]+:\/\//i.test(image)) throw new UserError(`${where}: ссылка ${image} не подходит, нужна https.`);
  if (!MIME[extname(image).toLowerCase()]) throw new UserError(`${where}: картинка ${image} должна быть jpg, png или webp.`);
  if (!existsSync(image)) throw new UserError(`${where}: не нашёл файл ${image}.`);
  const inside = relative(realpathSync(process.cwd()), realpathSync(image));
  if (inside.startsWith('..') || isAbsolute(inside)) {
    throw new UserError(`${where}: файл ${image} лежит вне папки проекта. Скопируй его в папку проекта.`);
  }
  if (statSync(image).size > MAX_UPLOAD_BYTES) throw new UserError(`${where}: файл ${image} больше 20 МБ, уменьши его.`);
  if (!looksLikeImage(readFileSync(image))) throw new UserError(`${where}: файл ${image} не картинка, хотя так назван.`);
}

function checkJob(job, index) {
  const where = `Задание ${index + 1}`;
  if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(job?.name ?? '') || RESERVED_NAMES.test(job.name)) {
    throw new UserError(`${where}: name латиницей, через дефис, например med-rolik.`);
  }
  const model = Object.hasOwn(MODELS, job.model) ? MODELS[job.model] : null;
  if (!model) throw new UserError(`${where}: модель ${job.model} не из списка (${Object.keys(MODELS).join(', ')}).`);
  if (typeof job.prompt !== 'string' || !job.prompt.trim()) throw new UserError(`${where}: пустой prompt.`);
  const images = job.images ?? [];
  if (!Array.isArray(images)) throw new UserError(`${where}: images должен быть списком.`);
  if (images.length < (model.minImages ?? 0)) throw new UserError(`${where}: для ${job.model} нужна картинка в images.`);
  if (images.length > model.maxImages) throw new UserError(`${where}: слишком много картинок (максимум ${model.maxImages}).`);
  const checked = { ...job, images, seconds: job.seconds ?? 5, quality: job.quality ?? model.defaultQuality ?? '720p' };
  if (checked.format !== undefined && !/^\d{1,2}:\d{1,2}$/.test(checked.format)) throw new UserError(`${where}: format вида 9:16.`);
  if (model.kind === 'video') {
    const [min, max] = model.seconds;
    if (!Number.isInteger(checked.seconds) || checked.seconds < min || checked.seconds > max) {
      throw new UserError(`${where}: длина ${min}–${max} секунд, целым числом.`);
    }
    if (model.perSecond && !Object.hasOwn(model.perSecond, checked.quality)) {
      throw new UserError(`${where}: quality ${Object.keys(model.perSecond).join(' или ')}.`);
    }
  }
  for (const image of images) checkImage(image, where);
  return checked;
}

function readJobs(file) {
  if (!file || !existsSync(file)) throw new UserError('Укажи файл с заданиями, например zadanie.json.');
  let list;
  try {
    list = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    throw new UserError(`Файл ${file} не читается как JSON: проверь кавычки и запятые.`);
  }
  const jobs = (Array.isArray(list) ? list : [list]).map(checkJob);
  if (!jobs.length) throw new UserError('В файле нет заданий.');
  if (new Set(jobs.map((job) => job.name)).size !== jobs.length) throw new UserError('Имена заданий повторяются.');
  return jobs;
}

async function priceOf(job) {
  const model = MODELS[job.model];
  if (model.perSecond) return model.perSecond[job.quality] * job.seconds;
  const sample = job.images.map(() => 'https://example.com/a.jpg');
  const answer = await api(`${API}/estimate/${model.path(sample)}`, { body: model.body(job, sample) });
  const price = Number(answer.usd);
  if (!Number.isFinite(price) || price <= 0) throw new Error('Сервис не назвал цену, без цены не запускаю.');
  return price;
}

async function priceList(jobs) {
  const priced = [];
  for (const job of jobs) priced.push({ ...job, usd: await priceOf(job) });
  for (const job of priced) {
    const size = MODELS[job.model].kind === 'video' ? `, ${job.seconds} с` : '';
    say(`${job.name}: ${job.model}${size} — ${usd(job.usd)}`);
  }
  const total = priced.reduce((sum, job) => sum + job.usd, 0);
  say(`Всего ${usd(total)}. Уже потрачено ${usd(spent())} из ${usd(limitUsd())}.`);
  return { priced, total };
}

async function upload(image) {
  if (image.startsWith('https://')) return image;
  const type = MIME[extname(image).toLowerCase()];
  const slot = await api(`${API}/files/generate-upload-url`, { body: { content_type: type } });
  if (!slot.upload_url?.startsWith('https://')) throw new Error('Сервис не дал адрес для загрузки фото.');
  const response = await fetch(slot.upload_url, {
    method: 'PUT',
    headers: slot.upload_headers ?? { 'Content-Type': type },
    body: readFileSync(image),
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) throw new Error(`Фото ${image} не загрузилось (${response.status}).`);
  if (!slot.public_url?.startsWith('https://')) throw new Error('Сервис не дал ссылку на загруженное фото.');
  return slot.public_url;
}

function writeNew(dir, name, extension, bytes) {
  const folder = join(dir, OUT_DIR);
  mkdirSync(folder, { recursive: true });
  for (let number = 1; ; number += 1) {
    const path = join(folder, `${name}${number === 1 ? '' : `-${number}`}${extension}`);
    try {
      writeFileSync(path, bytes, { flag: 'wx' });
      return path;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
}

async function readLimited(response) {
  const parts = [];
  let size = 0;
  for await (const part of response.body) {
    size += part.length;
    if (size > MAX_DOWNLOAD_BYTES) throw new Error('Файл больше 300 МБ, скачивание остановлено.');
    parts.push(part);
  }
  return Buffer.concat(parts);
}

async function download(url, entry) {
  if (!url?.startsWith('https://')) throw new Error('Сервис не вернул ссылку на файл.');
  const response = await fetch(url, { signal: AbortSignal.timeout(180_000) });
  if (!response.ok) throw new Error(`Файл не скачался (${response.status}).`);
  const type = response.headers.get('content-type') ?? '';
  if (!type.startsWith(`${entry.kind}/`) && !type.includes('octet-stream')) throw new Error(`Вместо файла пришло «${type}».`);
  const extension = entry.kind === 'video' ? '.mp4' : type.includes('png') ? '.png' : type.includes('webp') ? '.webp' : '.jpg';
  return writeNew(entry.dir, entry.name, extension, await readLimited(response));
}

async function finish(entry) {
  const started = Date.now();
  while (Date.now() - started < WAIT_MS) {
    const state = await api(entry.statusUrl);
    if (state.status === 'completed') {
      const url = entry.kind === 'video' ? state.video?.url : state.images?.[0]?.url;
      const file = await download(url, entry);
      await saveEntry({ ...entry, status: 'done', file, url });
      say(`✅ ${entry.name}: ${file}`);
      return true;
    }
    if (FAILED_STATES.includes(state.status)) {
      await saveEntry({ ...entry, status: 'failed', reason: state.status });
      const why = state.status === 'nsfw' ? 'не пропустил фильтр сервиса, перепиши промпт или смени фото' : `сбой сервиса (${state.status})`;
      say(`❌ ${entry.name}: ${why}. Деньги за сбой сервис возвращает.`);
      return false;
    }
    await sleep(5000);
  }
  say(`⏳ ${entry.name}: ещё делается. Забрать позже: команда dokachat, заново не запускай.`);
  return false;
}

// Повтор идёт с тем же ключом запроса и тем же телом: сервис узнаёт его и второй раз не списывает.
async function send(entry) {
  const answer = await api(`${API}/${entry.path}`, { body: entry.body, idempotencyKey: entry.id });
  if (typeof answer.request_id !== 'string' || !String(answer.status_url).startsWith(`${API}/`)) throw new Error('Сервис ответил непонятно.');
  const next = { ...entry, status: 'started', requestId: answer.request_id, statusUrl: answer.status_url };
  await saveEntry(next);
  return next;
}

async function carryOn(entry) {
  let current = entry;
  try {
    if (current.status === 'pending') current = await send(current);
    return await finish(current);
  } catch (error) {
    if (current.status === 'pending' && error instanceof RefusedError) {
      await saveEntry({ ...current, status: 'failed', reason: 'refused' });
      say(`❌ ${current.name}: ${error.message} Деньги не списаны.`);
    } else {
      say(`❌ ${current.name}: ${error.message} Деньги, возможно, списаны: запусти dokachat, заново не запускай.`);
    }
    return false;
  }
}

async function runJob(entry) {
  const { job, ...row } = entry;
  const model = MODELS[job.model];
  let ready;
  try {
    const images = [];
    for (const image of job.images) images.push(await upload(image));
    ready = { ...row, status: 'pending', path: model.path(images), body: model.body(job, images) };
    await saveEntry(ready);
  } catch (error) {
    await saveEntry({ ...row, status: 'failed', reason: 'not sent' });
    say(`❌ ${job.name}: ${error.message} Деньги не списаны.`);
    return false;
  }
  return carryOn(ready);
}

// Проверка лимита и запись места в нём идут под одной блокировкой.
async function reserve(priced, total) {
  const mark = keyMark();
  const dir = realpathSync(process.cwd());
  const entries = priced.map((job) => ({
    id: randomUUID(), keyMark: mark, dir, name: job.name, model: job.model, kind: MODELS[job.model].kind, usd: job.usd,
    status: 'reserved', prompt: job.prompt, date: new Date().toISOString(), job,
  }));
  await changeLedger((rows) => {
    const names = new Set(priced.map((job) => job.name));
    const twin = rows.find((row) => row.dir === dir && isWaiting(row) && names.has(row.name));
    if (twin) throw new UserError(`${twin.name} уже запущен и не закончен. Забери его командой dokachat, второй запуск — вторая оплата.`);
    if (spent(rows) + total > limitUsd()) throw new UserError('Это больше твоего лимита. Сократи задания или длину роликов.');
    return [...rows, ...entries.map(({ job, ...row }) => row)];
  });
  return entries;
}

async function runAll(items, worker) {
  const queue = [...items];
  const results = [];
  await Promise.all(Array.from({ length: Math.min(PARALLEL, queue.length) }, async () => {
    while (queue.length) results.push(await worker(queue.shift()));
  }));
  return results.every(Boolean);
}

const commands = {
  async proverka() {
    readKey();
    await api(`${API}/estimate/meta/muse-video-2.0/text-to-video`, {
      body: { prompt: 'test', duration: 5, resolution: '720p', aspect_ratio: '9:16' },
    });
    say(`✅ Ключ работает. Потрачено здесь ${usd(spent())} из ${usd(limitUsd())}. Проверка бесплатная.`);
    return true;
  },
  async cena(file) {
    await priceList(readJobs(file));
    return true;
  },
  async sdelat(file, flag) {
    const { priced, total } = await priceList(readJobs(file));
    if (spent() + total > limitUsd()) throw new UserError('Это больше твоего лимита. Сократи задания или длину роликов.');
    if (total > ASK_ABOVE_USD) {
      const agreed = Number(/^--da=(\d+(?:\.\d+)?)$/.exec(flag ?? '')?.[1] ?? NaN);
      if (!Number.isFinite(agreed)) {
        throw new UserError(`Дороже ${usd(ASK_ABOVE_USD)}: назови ученику цену и после «да» запусти с --da=${total.toFixed(2)}.`);
      }
      if (Math.abs(agreed - total) > PRICE_DRIFT_USD) {
        throw new UserError(`Ученик согласился на ${usd(agreed)}, а выходит ${usd(total)}. Назови новую цену и спроси ещё раз.`);
      }
    }
    return runAll(await reserve(priced, total), runJob);
  },
  async dokachat(flag) {
    const mark = keyMark();
    if (flag?.startsWith('--zabyt=')) {
      const row = readLedger().find((item) => item.keyMark === mark && item.status === 'pending' && item.name === flag.slice(8));
      if (!row) throw new UserError('Нет зависшего задания с таким именем.');
      await saveEntry({ ...row, status: 'failed', reason: 'forgotten' });
      say(`Забыл ${row.name}: в тратах его больше нет.`);
      return true;
    }
    const waiting = readLedger().filter((row) => row.keyMark === mark && isWaiting(row));
    if (!waiting.length) say('Незавершённых нет.');
    const isStale = (row) => row.status === 'pending' && Date.now() - Date.parse(row.date) > RESEND_MS;
    for (const row of waiting.filter(isStale)) {
      say(`⚠️ ${row.name}: запрос старый, повторять опасно. Посмотри в кабинете open.higgsfield.ai, списались ли ${usd(row.usd)}. Не списались: dokachat --zabyt=${row.name}`);
    }
    return runAll(waiting.filter((row) => !isStale(row)), carryOn);
  },
  async rashody() {
    const mark = keyMark();
    for (const row of readLedger().filter((item) => item.keyMark === mark)) {
      say(`${row.status} ${row.name} ${row.model} ${usd(row.usd)} ${row.file ?? ''}`);
    }
    say(`Потрачено ${usd(spent())} из ${usd(limitUsd())}.`);
    return true;
  },
};

const [command, ...args] = process.argv.slice(2);
try {
  if (!Object.hasOwn(commands, command ?? '')) throw new UserError(`Команды: ${Object.keys(commands).join(', ')}.`);
  if (Number(process.versions.node.split('.')[0]) < 18) throw new UserError('Нужен Node.js 18 или новее: обнови его с nodejs.org.');
  protectEnvFromGit();
  process.exitCode = (await commands[command](...args)) ? 0 : 1;
} catch (error) {
  console.error(hideKey(error instanceof UserError ? error.message : `Не получилось: ${error.message}`));
  process.exitCode = 1;
}
