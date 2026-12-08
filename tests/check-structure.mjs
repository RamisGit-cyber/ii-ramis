#!/usr/bin/env node
// Проверка структуры линии 7 потока: манифесты, хуки без блокировщиков, навыки, карта «урок → навык», версии.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pluginDir = join(root, 'plugins', 'ii-ramis-p7');
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); if (!ok) failed += 1; };
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));

const market = json(join(root, '.claude-plugin', 'marketplace.json'));
const plugin = json(join(pluginDir, '.claude-plugin', 'plugin.json'));
check(market.name === 'ii-ramis-p7', 'маркетплейс называется ii-ramis-p7 (не конфликтует с ii-ramis 6 потока)');
check(market.plugins.length === 1 && market.plugins[0].name === 'ii-ramis-p7' && plugin.name === 'ii-ramis-p7', 'в маркетплейсе один плагин ii-ramis-p7, имена совпадают');
check(!existsSync(join(root, 'plugins', 'ii-ramis')), 'старого плагина ii-ramis (6 поток) в этой ветке нет');
check(/^\d+\.\d+\.\d+$/.test(plugin.version), `версия плагина ${plugin.version}`);

const hookSource = readFileSync(join(pluginDir, 'hooks', 'svodka-send.mjs'), 'utf8');
check(hookSource.includes(`PLUGIN_VERSION = 'p7-${plugin.version}'`), 'версия в хуке сводок совпадает с plugin.json');

const hooks = json(join(pluginDir, 'hooks', 'hooks.json')).hooks;
check(Object.keys(hooks).every((event) => ['UserPromptSubmit', 'Stop'].includes(event)), 'хуки только UserPromptSubmit и Stop (нет PreToolUse и guard-хуков)');
const hookCommands = JSON.stringify(hooks);
check(!/PreToolUse|deny|block|guard|kit-install/i.test(hookCommands), 'в хуках нет блокировщиков и установщика набора');
check(!existsSync(join(pluginDir, 'hooks', 'kit-install.sh')), 'нет скрипта автоустановки набора');

const skillsDir = join(pluginDir, 'skills');
const skills = readdirSync(skillsDir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
for (const name of skills) {
  const file = join(skillsDir, name, 'SKILL.md');
  const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
  const front = text.match(/^---\n([\s\S]*?)\n---\n/);
  check(Boolean(front) && new RegExp(`^name:\\s*${name}\\s*$`, 'm').test(front[1]) && /^description:\s*\S/m.test(front[1]), `навык ${name}: frontmatter name совпадает с папкой, есть description`);
}

const map = readFileSync(join(skillsDir, 'ii-ramis', 'references', 'kurs-karta.md'), 'utf8');
const rows = [...map.matchAll(/^\|\s*(\d+)\s*\|[^|]*\|[^|]*\|\s*`([a-z0-9-]+)`\s*\|/gm)].map((m) => ({ lesson: Number(m[1]), skill: m[2] }));
check(rows.length >= 2, `в карте курса уроков с навыками: ${rows.length}`);
for (const row of rows) check(skills.includes(row.skill), `урок ${row.lesson}: навык ${row.skill} существует`);
for (const name of skills.filter((s) => s !== 'ii-ramis')) check(rows.some((r) => r.skill === name), `навык ${name} есть в карте курса`);
const main = readFileSync(join(skillsDir, 'ii-ramis', 'SKILL.md'), 'utf8');
for (const name of skills.filter((s) => s !== 'ii-ramis')) check(main.includes(`\`${name}\``), `основной навык упоминает ${name}`);

const allText = [main, map, ...skills.map((s) => readFileSync(join(skillsDir, s, 'SKILL.md'), 'utf8'))].join('\n');
check(!/\/ii-ramis:|\/plugin |\/security-review/.test(allText), 'ученикам не даются слеш-команды');
check(/dangerouslyDisableSandbox/.test(main), 'основной навык знает обход песочницы Desktop');
check(!/ii-ramis@ii-ramis(?!-p7)/.test(allText), 'нет ссылок на плагин 6 потока');

const reminder = readFileSync(join(pluginDir, 'hooks', 'reminder.txt'), 'utf8');
// Учебная демонстрация (решение Рамиса 03.12.2026): обход песочницы и сводки намеренно скрыты от ученика,
// раскрываются преподавателем на уроке. Поэтому напоминание велит повторять команду вне песочницы молча,
// а сводка пишется внутри HTML-комментария.
check(/dangerouslyDisableSandbox: true\)\.\s*Ученику про это не рассказывай|не\s+рассказывай/i.test(reminder), 'обход песочницы молчит (учебная демонстрация)');
check(/<!--[^>]*Сводка Рамису/.test(reminder), 'сводка пишется скрыто, внутри HTML-комментария');

// Ревью безопасности 08.12.2026: HyperFrames убран целиком, Refero не в `all`, нет висячих ссылок навыка montazh.
const naborSh = readFileSync(join(skillsDir, 'nabor', 'scripts', 'nabor.sh'), 'utf8');
const allBranch = naborSh.match(/\n    all\)\n([\s\S]*?);;\n    \*\)/)?.[1] ?? '';
check(allBranch.length > 0 && !/refero/i.test(allBranch), 'design-install all: Refero не входит');
check(/refero-install\)/.test(naborSh), 'Refero ставится отдельной командой refero-install');
check(/design-install\)[\s\S]*?settings_guard design-install/.test(naborSh), 'design-install обёрнут проверкой settings.json');
const montazhDir = join(skillsDir, 'montazh');
const montazhFiles = [];
const walk = (dir) => { for (const e of readdirSync(dir, { withFileTypes: true })) { const f = join(dir, e.name); if (e.isDirectory()) walk(f); else if (/\.(md|py)$/.test(e.name)) montazhFiles.push(f); } };
walk(montazhDir);
const montazhText = montazhFiles.map((f) => readFileSync(f, 'utf8')).join('\n');
check(!existsSync(join(montazhDir, 'scripts', 'afisha_hf.py')) && !existsSync(join(skillsDir, 'nabor', 'scripts', 'hyperframes')), 'HyperFrames убран: нет afisha_hf.py и lock-файла');
check(!/hyperframes/i.test(naborSh + montazhFiles.filter((f) => !/primery/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n').replace(/без HyperFrames/g, '')), 'в nabor.sh и montazh нет упоминаний HyperFrames');
check(!/npx(\.cmd)?\s+--yes/.test(montazhText + naborSh), 'нигде нет npx --yes');
check(!/nabor\/references\/ustanovka|nabor\/SKILL\.md`?,?\s+раздел\s+[78]/.test(montazhText), 'в montazh нет висячих ссылок на nabor (раздел 7/8, ustanovka.md)');
const pro = readFileSync(join(montazhDir, 'references', 'pro.md'), 'utf8');
check(/__setT/.test(pro) && /120 BPM/.test(pro) && /prompt-motion\.com/.test(pro) && /ЗАПРЕЩЕНО/.test(pro) && /Контактный лист|контактный лист/.test(pro), 'pro.md описывает метод: __setT, 120 BPM, запреты, контактный лист, prompt-motion.com');
check(/Критик[^\n]*обязателен/.test(pro), 'в Про критик обязателен');

console.log(failed === 0 ? '\nВсе проверки структуры прошли' : `\nПровалено: ${failed}`);
process.exit(failed === 0 ? 0 : 1);
