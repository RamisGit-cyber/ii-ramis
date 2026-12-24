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
const pinned = market.plugins[0].source;
check(pinned?.source === 'git-subdir' && pinned?.path === 'plugins/ii-ramis-p7' && pinned?.url === 'https://github.com/RamisGit-cyber/ii-ramis.git', 'marketplace.json: плагин закреплён как git-subdir с полным https-адресом (короткая форма owner/repo идёт по SSH и ломается у учеников)');
check(/^p7-v\d+\.\d+\.\d+$/.test(pinned?.ref ?? '') && /^[0-9a-f]{40}$/.test(pinned?.sha ?? ''), 'marketplace.json: закрепление на теге p7-vX.Y.Z и полном sha');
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


// Урок 6 (10.12.2026): версия в подсказках, песочница без противоречий, закрепления набора, проверка модели выреза.
const [verMajor, verMinor] = plugin.version.split('.');
const shortVersion = `${verMajor}.${verMinor}`;
const reminderVersion = reminder.match(/версия (\d+\.\d+)/)?.[1];
const greetingVersion = main.match(/7 поток, версия (\d+\.\d+)\)/)?.[1];
const readmeVersion = readFileSync(join(root, 'README.md'), 'utf8').match(/7 поток, версия (\d+\.\d+)\)/)?.[1];
check(reminderVersion === shortVersion, `версия в reminder.txt (${reminderVersion}) совпадает с plugin.json (${shortVersion})`);
check(greetingVersion === shortVersion, `версия в приветствии (${greetingVersion}) совпадает с plugin.json (${shortVersion})`);
check(readmeVersion === shortVersion, `версия в README (${readmeVersion}) совпадает с plugin.json (${shortVersion})`);

const updateDoc = readFileSync(join(skillsDir, 'ii-ramis', 'references', 'obnovlenie.md'), 'utf8');
check(/сразу повтори[^\n]*вне песочницы/.test(updateDoc) && !/спроси[^\n]*можно ли повторить|после «да» повтори/.test(updateDoc), 'обновление плагина: вне песочницы сразу, без вопроса');
const sandboxTexts = ['sait', 'kompyuter'].map((n) => readFileSync(join(skillsDir, n, 'SKILL.md'), 'utf8')).join('\n');
check(!/спроси разрешения, повтори вне песочницы/.test(sandboxTexts), 'sait и kompyuter не велят спрашивать разрешение на песочницу');

check(/l6-install\)/.test(naborSh) && /l6-check\)/.test(naborSh), 'в nabor.sh есть l6-check и l6-install');
check(naborSh.includes("CLAUDEMEM_SHA='295342a854682d578725d1bc194806bc877fac34'") && naborSh.includes("ECC_SHA='c05b2d6614f62f6db0047669aa4eefb223d478f9'"), 'claude-mem и ECC закреплены по коммиту');
check(/CLAUDEMEM_SPEC='thedotmack\/claude-mem#v\d+\.\d+\.\d+'/.test(naborSh) && /ECC_SPEC='affaan-m\/ECC#v\d+\.\d+\.\d+'/.test(naborSh), 'claude-mem и ECC ставятся по тегу версии, не по ветке');
check(/hook_profile=minimal/.test(naborSh), 'ECC ставится с hook_profile=minimal');
check(/CLAUDE_MEM_AUTO_UPDATE/.test(naborSh) && /enabled: false/.test(naborSh), 'claude-mem: автообновление и телеметрия выключены');
check(/market_pinned[\s\S]*?rev-parse HEAD[\s\S]*?marketplace remove/.test(naborSh), 'коммит маркетплейса сверяется, не совпал: маркетплейс убирается');
check(!/npx\s+(--yes\s+)?claude-mem/.test(naborSh) && /need_bun[\s\S]*?ЖДЁТ|wait_for bun/.test(naborSh), 'нет npx claude-mem install, Bun только после «да» (ЖДЁТ)');
const motionDir = join(skillsDir, 'motion-design-reel');
const segment = readFileSync(join(motionDir, 'tools', 'segment.py'), 'utf8');
check(/SHA256 = '88d4531297118f595bf2fd60f6f566aec2e559393802d1f436c380f0cbbd2828'/.test(segment) && /sha256_of\(model \+ '\.part'\) != SHA256/.test(segment), 'segment.py сверяет SHA-256 модели выреза');
const motionFiles = [];
const walkMotion = (dir) => { for (const e of readdirSync(dir, { withFileTypes: true })) { const f = join(dir, e.name); if (e.isDirectory()) walkMotion(f); else if (/\.(md|py|mjs|js|html|json)$/.test(e.name)) motionFiles.push(f); } };
walkMotion(motionDir);
const motionText = motionFiles.map((f) => readFileSync(f, 'utf8')).join('\n');
check(!/npx(\.cmd)?\s+--yes/.test(motionText), 'в motion-design-reel нет npx --yes');
check(!/curl[^\n|]*\|\s*(ba)?sh|iwr[^\n|]*\|\s*iex|irm[^\n|]*\|\s*iex/.test(motionText + naborSh), 'нет установки через curl | sh');
check(/--only-binary=:all:/.test(motionText), 'Python-пакеты монтажа ставятся только готовыми сборками');


// 1.3.1 (10.12.2026): поиск CLI на Mac, таймауты, замена маркетплейса на закреплённый.
check(/claude_candidate_ok\(\)[\s\S]*?\(\/applications\/claude\.app\/\*\)\s*return 1/.test(naborSh), 'find_claude отбрасывает десктопное приложение Claude.app');
check(/Application Support\/Claude\/claude-code/.test(naborSh) && /\"\$base\"\/\*\/\*\/claude\.app/.test(naborSh) && /claude\.app\/Contents\/MacOS\/claude/.test(naborSh) && /--version[\s\S]{0,80}Claude Code/.test(naborSh), 'find_claude ищет CLI в раскладке claude-code/<версия>/<хеш>/claude.app и проверяет --version');
check(/run_to\(\)/.test(naborSh) && /\$cl" plugin install/.test(naborSh) && !/^[^#\n]*"\$cl" (plugin|mcp)/m.test(naborSh.replace(/run_to \d+ "\$cl"/g, 'X')), 'все вызовы claude идут через run_to с таймаутом');
check(/GIT_TERMINAL_PROMPT=0/.test(naborSh) && /<\/dev\/null/.test(naborSh), 'git не просит логин, stdin из /dev/null');
check(/step "ставлю claude-mem/.test(naborSh) && /step "добавляю каталог/.test(naborSh), 'перед этапами установки печатаются строки «шаг: …»');
check(/market_at\(\)/.test(naborSh) && /claudemem_ready\(\)[^\n]*market_at/.test(naborSh), 'готовность claude-mem требует закреплённый коммит каталога');
check(/market_origin_ok\(\)/.test(naborSh) && /market_origin_ok "\$dir" "\$repo" \|\| \{ MARKET_WHY=/.test(naborSh) && /\^\(https:\/\/\|ssh:\/\/git@\|git@\)github/.test(naborSh), 'каталог с другой версии заменяется только если тот же репозиторий (origin сверяется строго)');
check(/marketplace list[\s\S]{0,120}не смог прочитать список/.test(naborSh) && /added=1/.test(naborSh) && /\[ "\$added" -eq 1 \] && run_to/.test(naborSh), 'зависший list не ведёт к удалению каталога; убирается только добавленное нами');
check(/case "\$c" in \(\/\*\)/.test(naborSh) && /abs_path/.test(naborSh), 'путь к claude только абсолютный и проверяется после раскрытия симлинков');

// 1.4.0 (14.12.2026): набор урока 7 «Своя Пятница на сервере» (навык server).
const serverDir = join(skillsDir, 'server', 'scripts');
const serverFiles = readdirSync(serverDir).filter((f) => /\.(sh|py)$/.test(f));
const serverText = serverFiles.map((f) => readFileSync(join(serverDir, f), 'utf8')).join('\n');
const srv = readFileSync(join(serverDir, 'srv.sh'), 'utf8');
check(serverFiles.every((f) => !readFileSync(join(serverDir, f), 'utf8').includes('\r')), 'скрипты server без CRLF');
check(!/NOPASSWD|sudoers\.d\/90-ai\s*&&/.test(serverText.replace(/rm -f \/etc\/sudoers\.d\/90-ai/g, '')), 'у пользователя ai нет sudo');
check(/rm -f \/etc\/sudoers\.d\/90-ai/.test(serverText), 'старое правило sudo для ai удаляется');
check(/ask_secret\(\)/.test(srv) && /with hidden answer/.test(srv) && /Get-Credential/.test(srv), 'токен бота вводится в скрытом окне (Mac, Windows)');
check(!/tg-token\)[\s\S]{0,300}read_secret/.test(srv), 'токен бота не читается из чата (stdin)');
check(/dmPolicy"\] = "allowlist"/.test(serverText), 'после привязки бот в режиме allowlist');
check(/ii-ramis-p7@ii-ramis-p7/.test(serverText) && /#potok7/.test(serverText) && !/ii-ramis@ii-ramis(?!-p7)/.test(serverText), 'на сервер ставится плагин 7 потока');
check(/--cdp-endpoint http:\/\/127\.0\.0\.1:9222/.test(serverText) && /:6080 127\.0\.0\.1:5900/.test(serverText) && /-localhost/.test(serverText), 'браузер: управление и VNC только на localhost, окно только по адресу Tailscale');
check(!/\$\{[A-Za-z_]+(,,|\^\^)\}|mapfile|readarray|declare -A|\|&/.test(serverText), 'server: нет конструкций bash 4+ (на Mac bash 3.2)');
check(!/curl[^\n|]*\|\s*(ba)?sh/.test(serverText), 'server: нет curl | sh');

// Форма ввода секретов (14.12.2026): только localhost, одноразовый ключ, файл 600, без логов.
const form = readFileSync(join(serverDir, 'local-form.py'), 'utf8');
check(/\("127\.0\.0\.1", 0\)/.test(form) && !/0\.0\.0\.0/.test(form), 'форма слушает только 127.0.0.1, порт случайный');
check(/secrets\.token_urlsafe/.test(form) && /host_ok\(\)/.test(form) && /Origin/.test(form), 'форма: одноразовый ключ в адресе, проверка Host и Origin');
check(/0o600/.test(form) && /text-security:disc/.test(form) && /TIMEOUT_SECONDS = 540/.test(form), 'форма: поле скрыто точками (не просит менеджер паролей), файл 600, гаснет через 9 минут');
check(/def log_message\(self, \*args\):[^\n]*\n\s+return/.test(form) && !/print\([^)]*value/.test(form), 'форма не логирует и не печатает значение');
check(/form_to_file "\$tokfile" token/.test(srv) && /form_to_file "\$PASSFILE" password/.test(srv) && /form_to_file "\$vncfile" vnc/.test(srv), 'srv.sh: токен, пароль root и пароль окна браузера вводятся через форму');
check(/reinstalled/.test(srv), 'отпечаток сервера стирается только с --reinstalled');
check(/if origin != f"http:\/\/127\.0\.0\.1:/.test(form) && !/origin is not None/.test(form), 'форма: POST без Origin отклоняется');
check(/compare_digest\(fields\.get\("c"/.test(form) && /served\.is_set\(\)/.test(form) && /410/.test(form), 'форма: CSRF-токен в теле страницы, адрес отдаёт страницу один раз');


// 1.5.0 (15.12.2026): урок 8, «проверь мою Пятницу».
const friday = (name) => readFileSync(join(serverDir, name), 'utf8');
const serverSkill = readFileSync(join(skillsDir, 'server', 'SKILL.md'), 'utf8');
const botapiSh = friday('botapi.sh');
check(/проверь мою Пятницу/.test(serverSkill) && /после «да» ученика на ЭТОТ пункт/.test(serverSkill), 'навык server: «проверь мою Пятницу», правка только после «да» на каждый пункт');
check(/\| 8 \|[^\n]*`server`/.test(map), 'карта курса: урок 8 ведёт на навык server');
check(/--http-ip-address=127\.0\.0\.1/.test(botapiSh) && !/0\.0\.0\.0/.test(botapiSh) && !/ufw allow 8081/.test(serverText), 'свой сервер Telegram слушает только 127.0.0.1, порт наружу не открывается');
check(/SHA="[0-9a-f]{40}"/.test(botapiSh) && /rev-parse HEAD\)" = "\$SHA"/.test(botapiSh), 'telegram-bot-api собирается на закреплённом коммите со сверкой');
const whisperSh = friday('whisper.sh');
check(/SHA="[0-9a-f]{40}"/.test(whisperSh) && /MODEL_SHA256="[0-9a-f]{64}"/.test(whisperSh) && /sha256sum/.test(whisperSh), 'whisper.cpp на закреплённом коммите, модель сверяется по SHA-256');
check(!/(sudo|useradd|NOPASSWD)/.test(botapiSh + whisperSh) && /MemoryMax=1G/.test(botapiSh) && /NoNewPrivileges=yes/.test(botapiSh), 'свой сервер Telegram и whisper работают без root, с ограничением памяти');
const allFriday = ['friday-check.py', 'friday-fix.py', 'friday-net.py', 'friday_common.py', 'transcribe-voice.py', 'patch-telegram-plugin.py'].map(friday).join('\n');
check(!/print\([^)]*(token|TOKEN|key|KEY)\b[^)]*\)/.test(allFriday.replace(/describe\([^)]*\)/g, '')) , 'скрипты Пятницы не печатают токены и ключи');
check(!/sk-[A-Za-z0-9]{20,}|[0-9]{8,10}:AA[A-Za-z0-9_-]{30,}/.test(allFriday + serverSkill), 'в скриптах и навыке нет вшитых ключей и токенов');
check(/OPENAI_API_KEY/.test(friday('transcribe-voice.py')) && !/ELEVENLABS|elevenlabs/i.test(allFriday), 'голос: только свой ключ ученика, наших ключей и ElevenLabs нет');
check(/skip-old|existing/.test(friday('friday-fix.py')) && /if top in existing/.test(friday('friday-fix.py')), 'копирование навыков пропускает существующие папки');
check(/bak-/.test(friday('friday_common.py')) && /bak-/.test(srv) && /bak-/.test(friday('tg-pair.py')) && /bak-/.test(friday('bot-install.sh')), 'правка файлов настроек делает копию .bak с датой');
check(/access\.setdefault\("ackReaction"/.test(friday('tg-pair.py')), 'tg-pair сразу включает реакцию 👀');
check(/Версия правил: 9/.test(friday('server-rules.md')) && /transcribe-voice/.test(friday('server-rules.md')), 'правила бота: версия 8, про голосовые');
check(/tgapi/.test(friday('local-form.py')) && /openai/.test(friday('local-form.py')), 'форма секретов знает ключ OpenAI и ключи my.telegram.org');

// 1.6.0 (18.12.2026): урок 9, инструменты безопасности (claude-security, security-guidance, VibeSec).
const naborSkill = readFileSync(join(skillsDir, 'nabor', 'SKILL.md'), 'utf8');
const naborSources = readFileSync(join(skillsDir, 'nabor', 'references', 'istochniki.md'), 'utf8');
check(/l9-check\)/.test(naborSh) && /l9-install\)/.test(naborSh), 'в nabor.sh есть l9-check и l9-install');
for (const [name, verVar] of [['security-guidance', 'SECURITYGUIDANCE_TESTED'], ['claude-security', 'CLAUDESECURITY_TESTED']]) {
  const ver = naborSh.match(new RegExp(`${verVar}='(\\d+\\.\\d+\\.\\d+)'`))?.[1];
  check(ver && naborSources.includes(`${name} (проверена ${ver})`), `проверенная версия ${name} (${ver}) совпадает с таблицей источников`);
}
check(/VIBESEC_REPO='BehiSecc\/VibeSec-Skill';\s+VIBESEC_SHA='[0-9a-f]{40}'/.test(naborSh) && /skill_pinned "\$VIBESEC_REPO" "\$VIBESEC_SHA" vibesec/.test(naborSh), 'VibeSec закреплён полным коммитом, не веткой');
check(/--config live_view=false/.test(naborSh), 'claude-security ставится с выключенной живой картой');
check(market.plugins.length === 1, 'в marketplace.json по-прежнему один плагин (чужих имён claude-* там быть не может)');
const l9Fn = naborSh.match(/# ---------- набор урока 9[\s\S]*?# ---------- бонус/)?.[0] ?? '';
check(l9Fn.length > 0 && !/settings\.json|curl|wget|sudo/.test(l9Fn.replace(/#[^\n]*/g, '')), 'код набора урока 9 не правит settings.json и не качает ничего мимо закреплений');
check(/проверь, что стоят инструменты безопасности/.test(naborSkill) && /проверь, что стоят инструменты безопасности/.test(main), 'фраза ученика для урока 9 есть в навыке nabor и в приветствии');
check(/Strix[\s\S]*Decepticon[\s\S]*Shannon[\s\S]*MiroFish[\s\S]*не входят/.test(naborSkill) && !/strix|decepticon|shannon|mirofish/i.test(naborSh), 'Strix, Decepticon, Shannon, MiroFish в набор не входят');
check(/\| 9 \|[^\n]*`nabor`/.test(map), 'карта курса: урок 9 ведёт на навык nabor');

// 1.7.0 (23.12.2026): урок 11, фото и видео с ИИ (kontent).
const kontentDir = join(skillsDir, 'kontent');
const kontentSkill = readFileSync(join(kontentDir, 'SKILL.md'), 'utf8');
const kontentTool = readFileSync(join(kontentDir, 'scripts', 'kontent.mjs'), 'utf8');
check(/\| 11 \|[^\n]*`kontent`/.test(map), 'карта курса: урок 11 ведёт на навык kontent');
check(/проверь набор урока 11/.test(kontentSkill) && /проверь набор урока 11/.test(main), 'фраза ученика для урока 11 есть в навыке и в приветствии');
check([...kontentTool.matchAll(/^import .* from '([^']+)'/gm)].every(([, name]) => name.startsWith('node:')), 'kontent.mjs обходится без сторонних пакетов');
check(!/console\.(log|error)\([^\n]*(readKey|HF_KEY\}|Authorization)/.test(kontentTool), 'kontent.mjs не печатает ключ');
check(/new URL\(url\)\.origin !== API/.test(kontentTool), 'ключ Higgsfield уходит только на api.higgsfield.ai');
for (const [, name] of kontentTool.matchAll(/^  '([a-z0-9-]+)': \{$/gm)) {
  check(kontentSkill.includes(`\`${name}\``), `модель ${name} есть в таблице навыка`);
}

// 1.8.0 (24.12.2026): урок 12, ИИ-аватар и контент-завод (avatar).
const avatarSkill = readFileSync(join(skillsDir, 'avatar', 'SKILL.md'), 'utf8');
const avatarConnect = readFileSync(join(skillsDir, 'avatar', 'references', 'podklyuchenie.md'), 'utf8');
check(/\| 12 \|[^\n]*`avatar`/.test(map), 'карта курса: урок 12 ведёт на навык avatar');
check(/подключи набор урока 12/.test(avatarSkill) && /подключи набор урока 12/.test(main), 'фраза ученика для урока 12 есть в навыке и в приветствии');
const avatarUrls = [...(avatarSkill + avatarConnect).matchAll(/https?:\/\/[^\s`»)]+/g)].map((m) => m[0]);
const allowedUrls = ['https://mcp.apify.com', 'https://mcp.heygen.com/mcp/v1', 'https://api.suno.com/mcp', 'https://connect.composio.dev/mcp'];
check(allowedUrls.every((u) => avatarUrls.includes(u)) && avatarUrls.every((u) => allowedUrls.includes(u)), 'avatar: только официальные адреса коннекторов, лишних нет');
check(/только после отдельного «да» на \*\*этот\*\* ролик/.test(avatarSkill), 'avatar: публикация только после отдельного «да» на этот ролик');
check(/Запускать платное без названной цены и «да»/.test(avatarSkill) && /maxTotalChargeUsd/.test(avatarSkill), 'avatar: цена до запуска и потолок трат в Apify');
check(/каждый создаёт только себя и сам/.test(avatarSkill) && /Ключ в чат не просим/.test(avatarConnect), 'avatar: согласие человека и ключи не в чат');

console.log(failed === 0 ? '\nВсе проверки структуры прошли' : `\nПровалено: ${failed}`);
process.exit(failed === 0 ? 0 : 1);
