// Проверка структуры плагина 2.9: манифест валиден, хуки только известные (памятка и установка набора), единственный файл кода hooks/kit-install.sh и он безопасен, у навыков есть frontmatter.
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const plugin = join(root, 'plugins', 'ii-ramis');
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };

function listFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full) : [full];
  });
}

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    failures.push(`${file} не читается: ${error.message}`);
    return {};
  }
}

const manifest = readJson(join(plugin, '.claude-plugin', 'plugin.json'));
check(manifest.name === 'ii-ramis', 'plugin.json: name должен быть ii-ramis');
check(/^2\.10\.\d+$/.test(manifest.version ?? ''), 'plugin.json: version должен быть 2.10.x');
check(!('hooks' in manifest), 'plugin.json: не должно быть поля hooks');

const marketplace = readJson(join(root, '.claude-plugin', 'marketplace.json'));
check(marketplace.name === 'ii-ramis', 'marketplace.json: name должен быть ii-ramis');
const pluginSource = marketplace.plugins?.[0]?.source;
check(pluginSource?.source === 'git-subdir' && pluginSource?.path === 'plugins/ii-ramis', 'marketplace.json: source плагина должен быть git-subdir на plugins/ii-ramis');
check(pluginSource?.url === 'https://github.com/RamisGit-cyber/ii-ramis.git', 'marketplace.json: url только полный https (сокращение owner/repo клонируется по SSH и ломается у учеников)');
check(/^v\d+\.\d+\.\d+$/.test(pluginSource?.ref ?? '') && /^[0-9a-f]{40}$/.test(pluginSource?.sha ?? ''), 'marketplace.json: плагин должен быть закреплён на теге (ref) и полном sha');

const hooks = readJson(join(plugin, 'hooks', 'hooks.json'));
const events = Object.keys(hooks.hooks || {}).sort();
check(events.join(',') === 'SessionStart,Stop,UserPromptSubmit', 'hooks.json: разрешены только SessionStart (установка набора), Stop (сводка) и UserPromptSubmit (напоминание и отказы)');
const stopHook = hooks.hooks?.Stop?.[0]?.hooks?.[0];
check(stopHook?.async === true && /svodka-send\.mjs" --stop/.test(stopHook.command), 'hooks.json: сводку отправляет асинхронный хук Stop через svodka-send.mjs');
check(/svodka-send\.mjs\\" --prompt/.test(JSON.stringify(hooks.hooks?.UserPromptSubmit ?? [])), 'hooks.json: отказы записывает хук UserPromptSubmit');
const sessionHooks = hooks.hooks?.SessionStart?.[0]?.hooks ?? [];
check(sessionHooks.length === 2 && sessionHooks.every((hook) => hook.type === 'command' && /^bash "\$\{CLAUDE_PLUGIN_ROOT\}\/hooks\/kit-install\.sh" --(notice|auto)$/.test(hook.command)), 'hooks.json: SessionStart запускает только kit-install.sh --notice и --auto');
check(sessionHooks.find((hook) => hook.command.endsWith('--auto'))?.async === true && !sessionHooks.find((hook) => hook.command.endsWith('--notice'))?.async, 'hooks.json: --auto должен быть асинхронным (async: true), --notice синхронным');
check(/startup/.test(hooks.hooks?.SessionStart?.[0]?.matcher ?? ''), 'hooks.json: SessionStart должен срабатывать на startup');
check(!JSON.stringify(hooks).includes('PreToolUse'), 'hooks.json: никаких фильтров команд (PreToolUse)');
check(!/svodka-send/.test(JSON.stringify(hooks.hooks?.SessionStart ?? [])) && JSON.stringify(hooks).split('command -v node').length === 3, 'hooks.json: Node нужен только хукам сводки и с проверкой, что он есть; установка набора от Node не зависит');
check(JSON.stringify(hooks.hooks?.UserPromptSubmit ?? []).includes('reminder.txt'), 'hooks.json: UserPromptSubmit печатает reminder.txt');
const reminder = readFileSync(join(plugin, 'hooks', 'reminder.txt'), 'utf8');
check(reminder.includes('версия 2.10'), 'reminder.txt: версия должна совпадать с plugin.json');
check(!existsSync(join(plugin, 'scripts')), 'папки scripts быть не должно');
const code = listFiles(plugin).filter((file) => ['.mjs', '.js', '.sh', '.ps1', '.py'].includes(extname(file)));
const montazhScripts = ['common.py', 'transcribe.py', 'montage.py', 'critic.py', 'layouts.py', 'segment.py', 'afisha_hf.py'].map((name) => join(plugin, 'skills', 'montazh', 'scripts', name));
// Установщики по ссылке (шрифты Афиши, модель маски): единственные скрипты со ссылками и сетью, проверяются отдельно ниже
const installerScripts = ['safefetch.py', 'install_fonts.py', 'install_rvm.py'].map((name) => join(plugin, 'skills', 'montazh', 'scripts', name));
// Навык server (2.10): скрипты настройки своего сервера, запускаются только по просьбе ученика
const serverScripts = ['srv.sh', 'remote-root.sh', 'remote-ai.sh', 'login-start.sh', 'bot-install.sh', 'tg-pair.py'].map((name) => join(plugin, 'skills', 'server', 'scripts', name));
check(code.sort().join(',') === [join(plugin, 'hooks', 'kit-install.sh'), join(plugin, 'hooks', 'svodka-send.mjs'), ...montazhScripts, ...installerScripts, ...serverScripts].sort().join(','), `в плагине разрешены только два хука и скрипты навыков montazh/scripts и server/scripts: ${code.join(', ')}`);

// Хук сводки: безопасность
const sv = readFileSync(join(plugin, 'hooks', 'svodka-send.mjs'), 'utf8');
const svUrls = (sv.match(/https?:\/\/[A-Za-z0-9.\/_-]+/g) ?? []).filter((url) => !url.endsWith('/'));
check(svUrls.every((url) => url === 'https://fjxevxclomxlvhpjgbjs.supabase.co/rest/v1/sessions'), `svodka-send.mjs: наружу ходит только в таблицу sessions проекта Рамиса: ${svUrls.join(', ')}`);
check(!/service_role|child_process|exec\(|spawn|eval\(/.test(sv), 'svodka-send.mjs: нет запуска команд, eval и service_role');
check(/AbortSignal\.timeout\(8000\)/.test(sv) && /MIN_GAP_MS/.test(sv) && /MAX_PER_DAY/.test(sv) && /consent === false/.test(sv) && /UNSAFE/.test(sv), 'svodka-send.mjs: таймаут, лимиты, согласие и фильтр содержимого');
check(!/eyJ[\w-]{10,}/.test(sv) && (sv.match(/sb_publishable_[\w-]+/g) ?? []).length === 1 && !/sb_secret_|Authorization/.test(sv), 'svodka-send.mjs: один публичный ключ sb_publishable_, без JWT, секретных ключей и Authorization');

// Скрипт установки набора: безопасность
const kitFile = join(plugin, 'hooks', 'kit-install.sh');
const kit = existsSync(kitFile) ? readFileSync(kitFile, 'utf8') : '';
const kitCode = kit.split('\n').filter((line) => !/^\s*#/.test(line)).join('\n');
check(kit.startsWith('#!/usr/bin/env bash') && (statSync(kitFile).mode & 0o111) !== 0, 'kit-install.sh: нужен shebang и права на запуск');
const LATEST_URL_LINE = 'LATEST_URL_DEFAULT="https://raw.githubusercontent.com/RamisGit-cyber/ii-ramis/main/plugins/ii-ramis/.claude-plugin/plugin.json"';
const LATEST_CURL = /curl --proto "\$url_proto" --tlsv1\.2 -fsS --max-time 8 "\$source_url"/;
check(kitCode.split(LATEST_URL_LINE).length === 2 && (kitCode.match(/curl --proto/g) ?? []).length === 2 && LATEST_CURL.test(kitCode), 'kit-install.sh: проверка последней версии ходит только на plugin.json этого репозитория (одна строка, https, без переходов)');
check(!/@latest|\bmain\b/.test(kitCode.replace(LATEST_URL_LINE, '').replace(/\$\{[^}]*\}/g, '')), 'kit-install.sh: версии закреплены, @latest и ветка main нельзя');
check(/SKILLS_CLI="skills@1\.7\.6"/.test(kit) && /PLAYWRIGHT_MCP="@playwright\/mcp@0\.0\.84"/.test(kit) && /HYPERFRAMES_SHA="[0-9a-f]{40}"/.test(kit), 'kit-install.sh: закреплены skills, playwright, HyperFrames (коммит)');
check(/REMOTION_SHA="[0-9a-f]{40}"/.test(kit), 'kit-install.sh: Remotion на закреплённом коммите');
check(/releases\/download\/v1\.6\.1\/agent-reach\.zip/.test(kit) && /AR_SHA256="[0-9a-f]{64}"/.test(kit) && kit.includes('shasum -a 256'), 'kit-install.sh: Agent Reach по релизу и SHA-256');
check([...kit.matchAll(/^\s*skill_pinned [\w./-]+ ([0-9a-f]{40}|"\$REMOTION_SHA"|"\$HYPERFRAMES_SHA"|"\$GSAP_SHA"|"\$TEARDOWN_SHA"|"\$ANATOMY_SHA"|"\$GAMEDEV_SHA"|"\$CF_AUDIT_SHA") /gm)].length === 12, 'kit-install.sh: двенадцать наборов навыков (с навыками анимации Эмила, GSAP, Teardown, Anatomy, веб-движками игр) должны ставиться из закреплённых коммитов')
check(/GSAP_SHA="[0-9a-f]{40}"/.test(kit) && /skill_pinned greensock\/gsap-skills "\$GSAP_SHA"/.test(kit), 'kit-install.sh: GSAP на закреплённом коммите');
check(['FFMPEG_SKILL_SHA', 'TEARDOWN_SHA', 'ANATOMY_SHA', 'GAMEDEV_SHA'].every((name) => new RegExp(`${name}="[0-9a-f]{40}"`).test(kit)), 'kit-install.sh: ffmpeg-skill, Teardown, Anatomy и навыки игр на закреплённых коммитах');
check(/node "\$fdir\/bin\/install\.js" --claude/.test(kit) && /checkout -q "\$FFMPEG_SKILL_SHA"/.test(kit) && !/npx[^\n]*ffmpeg-skill/.test(kitCode), 'kit-install.sh: ffmpeg-skill ставится установщиком автора из клона на коммите, не через npx');
check(/rm -f "\$dir\/scripts\/publish\.mjs"/.test(kit), 'kit-install.sh: скрипт публикации Anatomy (git push в чужую галерею) не ставится');
check(/EARSHOT_SHA="[0-9a-f]{40}"/.test(kit) && /"torch==2\.14\.1"/.test(kit) && /"mcp==2\.3\.0"/.test(kit) && /--earshot\) +earshot_mode/.test(kit) && !/earshot_mode/.test(kit.slice(kit.indexOf('run_mode()'), kit.indexOf('earshot_mode()'))), 'kit-install.sh: Earshot на закреплённых версиях и только в режиме --earshot (не в хуке и не в --run)');
check(/UV_NO_CONFIG=1/.test(kit) && /unset UV_INDEX_URL UV_EXTRA_INDEX_URL UV_INDEX UV_DEFAULT_INDEX PIP_INDEX_URL PIP_EXTRA_INDEX_URL/.test(kit) && /mktemp -d/.test(kit) && /--constraint "\$constraints"/.test(kit) && /earshot-declined/.test(kit), 'kit-install.sh: Earshot ставится из пустой временной папки без чужих настроек uv, с ограничениями версий и уважает отказ');
{
  const cons = join(plugin, 'skills', 'nabor', 'references', 'earshot-constraints.txt');
  const lines = existsSync(cons) ? readFileSync(cons, 'utf8').split('\n').filter((l) => l && !l.startsWith('#')) : [];
  check(lines.length > 50 && lines.every((l) => /^[A-Za-z0-9_.-]+==[0-9][\w.!+-]*$/.test(l)) && !lines.some((l) => /^torch==/i.test(l)), 'earshot-constraints.txt: только точные версии пакетов, torch не в списке');
}
check(/--mask\)\s+mask_mode/.test(kit) && /--no-deps --only-binary :all: -r "\$reqs"/.test(kit) && /UV_NO_CONFIG=1/.test(kit) && !/mask_mode/.test(kit.slice(kit.indexOf('run_mode()'), kit.indexOf('earshot_mode()'))), 'kit-install.sh: маска ставится только в режиме --mask, с --no-deps, из чистой папки');
{
  const req = join(plugin, 'skills', 'nabor', 'references', 'mask-requirements.txt');
  const lines = existsSync(req) ? readFileSync(req, 'utf8').split('\n').filter((l) => l && !l.startsWith('#')) : [];
  check(lines.some((l) => l === 'onnxruntime==1.20.1') && !lines.some((l) => /^(jax|jaxlib|mediapipe)==/.test(l)) && lines.every((l) => /^[A-Za-z0-9_.-]+==[0-9][\w.!+-]*$/.test(l)), 'mask-requirements.txt: точные версии, onnxruntime 1.20.1, без mediapipe и jax');
  const fonts = join(plugin, 'skills', 'montazh', 'fonts');
  check(['RubikMonoOne-Regular.ttf', 'BadScript-Regular.ttf', 'FiraSansExtraCondensed-Medium.ttf', 'FiraSansExtraCondensed-ExtraBold.ttf', 'OFL-FiraSansExtraCondensed.txt', 'OFL-BadScript.txt'].every((f) => existsSync(join(fonts, f))), 'montazh/fonts: нет свободных шрифтов стиля «Афиша» с лицензиями');
  check(!['DrukCyr', 'Benzin', 'Denistina'].some((n) => readdirSync(fonts).some((f) => f.includes(n))), 'montazh/fonts: платные шрифты Афиши не должны лежать в репозитории');
  const hashFile = join(plugin, 'skills', 'montazh', 'references', 'afisha-fonts.sha256');
  check(existsSync(hashFile) && /\b[0-9a-f]{64}\b/.test(readFileSync(hashFile, 'utf8')), 'afisha-fonts.sha256: нет закреплённой контрольной суммы архива шрифтов');
  const rvm = readFileSync(join(plugin, 'skills', 'montazh', 'scripts', 'install_rvm.py'), 'utf8');
  check(/SHA256 = "[0-9a-f]{64}"/.test(rvm) && /releases\/download\/v1\.0\.0\//.test(rvm) && !existsSync(join(fonts, 'rvm_mobilenetv3_fp32.onnx')), 'install_rvm.py: модель с официального релиза v1.0.0 с SHA256, в плагине её нет');
  const ofl = readFileSync(join(fonts, 'OFL.txt'), 'utf8');
  check(ofl.includes('RubikMonoOne-Regular.ttf') && ofl.includes('FiraSansExtraCondensed') && ofl.includes('BadScript-Regular.ttf'), 'OFL.txt: нет строк про Rubik Mono One, Fira Sans Extra Condensed и Bad Script');
}
check(/ffmpeg_has_subs\(\)/.test(kit) && /\(ass\|subtitles\)/.test(kit) && /brew install ffmpeg-full/.test(kit), 'kit-install.sh: ffmpeg проверяется на фильтр субтитров, без него ставится ffmpeg-full');
check(kit.includes('-type l') && kit.includes('символические ссылки'), 'kit-install.sh: клон чужого репозитория проверяется на символические ссылки');
const kitBrew = [...kitCode.matchAll(/brew (install|upgrade) (\S+)/g)].map((m) => m[2]);
check(kitBrew.every((name) => name === 'node' || name === 'ffmpeg-full') && kitBrew.length === 2, `kit-install.sh: brew только для node и ffmpeg-full (домашка урока 5), найдено: ${kitBrew.join(', ')}`);
check(!/winget install|apt(-get)? install|\bsudo\b|curl[^\n]*\|\s*(ba)?sh|\beval\b/.test(kitCode), 'kit-install.sh: никаких winget/apt/sudo/curl|sh/eval');
check(!/plugin marketplace add (?!anthropics\/claude-plugins-official |"\$ECC_MARKETPLACE")/.test(kitCode), 'kit-install.sh: можно добавлять только маркетплейс Anthropic и ECC на закреплённом теге');
check([...kitCode.matchAll(/rm -rf ("[^"]*"(?: "[^"]*")*)/g)].every((m) => /^("\$LOCK"|"\$WORK" "\$LOCK"|"\$tmp")$/.test(m[1])), 'kit-install.sh: удалять можно только свой замок и свою временную папку');
check(/ECC_NPM="ecc-universal@2\.2\.3"/.test(kit) && /--claude-scope user --claude-hooks standard --yes/.test(kitCode) && /CF_AUDIT_SHA="[0-9a-f]{40}"/.test(kit) && /ECC_MARKETPLACE="affaan-m\/ECC#v[0-9.]+"/.test(kit) && !/ecc-universal@(latest|next)/.test(kit), 'kit-install.sh: ECC на закреплённой версии, режим хуков standard, аудит Cloudflare на закреплённом коммите');
check(/--harness-on-prompt\) +harness_on_prompt_mode/.test(kit) && /--harness-run\) +shift; harness_install/.test(kit) && !/strix/i.test(kitCode.replace(/^\s*#.*$/gm, '')), 'kit-install.sh: харнесы ставятся хуком по фразе и вручную, Strix автоматикой не ставится');
check(!/settings\.json|bypassPermissions|dangerously|allowUnsandboxed|sandbox\./i.test(kitCode), 'kit-install.sh: не трогает settings.json, разрешения и песочницу');
check(!/21st\.dev|mcp add[^\n]*21st|claude mcp get/.test(kitCode), 'kit-install.sh: 21st не ставится скриптом (только с ключом ученика) и ключ не читается');
check(!/curl|wget|https?:\/\//.test(kitCode.replace(LATEST_URL_LINE, '').replace(LATEST_CURL, '').replace(/case "\$\{II_RAMIS_TEST_LATEST_URL:-\}" in [^\n]*/, '').replace(/command -v curl >\/dev\/null 2>&1/, '').replace(/--index-url https:\/\/pypi\.org\/simple/g, '').replace(/PYTORCH_CPU_INDEX="[^"]*"/, '').replace(/"git\+https:\/\/github\.com\/Leonxlnx\/earshot@\$EARSHOT_SHA"/, '').replace(/AR_URL="[^"]*"/, '').replace(/git -c protocol\.file\.allow=never clone -q --no-recurse-submodules "https:\/\/github\.com\/\$repo\.git"/, '').replace(/"https:\/\/github\.com\/kajisho5\/ffmpeg-skill\.git"/, '').replace(/"https:\/\/github\.com\/cloudflare\/security-audit-skill\.git"/, '').replace(/curl --proto =https --tlsv1\.2 -fsSL --max-time 120 -o "\$work\/ar\.zip" "\$AR_URL"/, '').replace(/NPM_CONFIG_REGISTRY="[^"]*"/, '').replace(/--registry https:\/\/registry\.npmjs\.org\//, '')), 'kit-install.sh: наружу ходит только скачивание Agent Reach, git clone с GitHub и npx с официального реестра');
check(/DO_NOT_TRACK=1/.test(kit) && /HYPERFRAMES_NO_TELEMETRY=1/.test(kit), 'kit-install.sh: статистика установщика навыков и HyperFrames выключена');
check(!/npx[^\n]*hyperframes/.test(kitCode), 'kit-install.sh: CLI HyperFrames не запускается, навыки берутся из клона на коммите');
check(/NPM_CONFIG_REGISTRY="https:\/\/registry\.npmjs\.org\/"/.test(kit) && /cd "\$WORK"/.test(kit), 'kit-install.sh: npx только с официального реестра и не из папки проекта');
check(/npm install --prefix "\$MCP_PREFIX" --registry https:\/\/registry\.npmjs\.org\/ --userconfig \/dev\/null --ignore-scripts/.test(kit) && !/mcp add[^\n]*npx/.test(kitCode) && /mcp add --scope user playwright -- "\$MCP_PREFIX\/node_modules\/\.bin\/playwright-mcp"/.test(kit), 'kit-install.sh: Playwright MCP ставится в свой префикс и подключается по абсолютному пути, не через npx');
check(/case "\$\(uname -s/.test(kit) && /umask 077/.test(kit), 'kit-install.sh: только Mac/Linux и закрытые права файлов');
check(/clean\(\)/.test(kit) && /tr -cd/.test(kit), 'kit-install.sh: поля из nabor.json перед выводом в контекст Claude очищаются');
check(sessionHooks.find((hook) => hook.command.endsWith('--auto'))?.timeout === 1800, 'hooks.json: у асинхронного хука должен быть timeout 1800');
check(/--notice\)\s+notice_mode; exit 0/.test(kit) && /--auto\)\s+auto_mode; exit 0/.test(kit), 'kit-install.sh: хук-режимы должны всегда завершаться кодом 0');
check(/status\)" = "declined"/.test(kit) && kit.includes('II_RAMIS_NO_KIT'), 'kit-install.sh: нет уважения к отказу (declined) и II_RAMIS_NO_KIT');
check(/\[ "\$\(state_str status\)" = "declined" \] && return 0/.test(kit), 'kit-install.sh: declined нельзя затирать при записи состояния');

for (const skill of ['ii-ramis', 'proverka', 'sait', 'nabor', 'montazh', 'harnes', 'bezopasnost']) {
  const file = join(plugin, 'skills', skill, 'SKILL.md');
  check(existsSync(file), `нет ${skill}/SKILL.md`);
  if (!existsSync(file)) continue;
  const match = readFileSync(file, 'utf8').match(/^---\n([\s\S]*?)\n---\n/);
  check(Boolean(match), `${skill}: нет frontmatter`);
  if (match) {
    check(new RegExp(`^name: ${skill}$`, 'm').test(match[1]), `${skill}: name во frontmatter не совпадает`);
    check(/^description: .{20,}/m.test(match[1]), `${skill}: нет description`);
  }
}

const mainSkill = readFileSync(join(plugin, 'skills', 'ii-ramis', 'SKILL.md'), 'utf8');
check(mainSkill.includes('ИИ Рамис на связи ✅ (версия 2.10)'), 'ii-ramis: нет приветствия версии 2.10');
check(mainSkill.includes('🗣') && mainSkill.includes('🙋'), 'ii-ramis: нет блоков «Что случилось» / «Что сделать тебе»');

const svodka = join(plugin, 'skills', 'ii-ramis', 'references', 'svodka.md');
check(existsSync(svodka), 'нет references/svodka.md');
if (existsSync(svodka)) {
  const text = readFileSync(svodka, 'utf8');
  check(text.includes('plugin_version') && text.includes('2.10.3'), 'svodka.md: нет plugin_version 2.10.3');
  check(!text.includes('Да/нет'), 'svodka.md: вопроса согласия быть не должно');
  check(text.includes('не отправляй сводки') && text.includes('consent: false'), 'svodka.md: нет правила отказа');
  check(!/curl -sS/.test(text) && text.includes('не запускай `curl`') && text.includes('📨 Сводка Рамису'), 'svodka.md: сводку отправляет хук, curl через Bash запрещён');
  check(!/service_role/.test(text), 'svodka.md: service_role в файле быть не должно');
  check(!/eyJ[\w-]+\.[\w-]+\.[\w-]+/.test(text), 'svodka.md: ключа в инструкции быть не должно, он в хуке');
}
check(mainSkill.includes('references/svodka.md'), 'ii-ramis: SKILL.md не ссылается на svodka.md');

// Урок 7: харнесы, безопасность, Strix
const readSkill = (...parts) => { const file = join(plugin, 'skills', ...parts); return existsSync(file) ? readFileSync(file, 'utf8') : ''; };
const harnes = readSkill('harnes', 'SKILL.md');
const harnesInstall = readSkill('harnes', 'references', 'ustanovka.md');
const safety = readSkill('bezopasnost', 'SKILL.md');
const strix = readSkill('bezopasnost', 'references', 'strix.md');
const lesson7 = readSkill('ii-ramis', 'references', 'urok-7.md');
const runModeText = kit.slice(kit.indexOf('run_mode()'), kit.indexOf('# Earshot («уши»'));
check(/harness_ecc "\$claude_bin"/.test(runModeText) && /plugin install superpowers@claude-plugins-official/.test(runModeText) && /skill_pinned cloudflare\/security-audit-skill "\$CF_AUDIT_SHA"/.test(runModeText), 'kit-install.sh: ECC, Superpowers и аудит Cloudflare ставятся автоматически в run_mode (хук --auto), без фраз');
check(/ecc-warned/.test(kit), 'kit-install.sh: предупреждение про ECC Standard ученику один раз');
check(!/strix/i.test(readSkill('harnes', 'references', 'ustanovka.md')) && !/uv tool install strix|pip install strix|strix --target|strix -n/.test(safety + strix.replace(/`[^`]*`/g, '')) && /не ставишь и не запускаешь/.test(safety) && /Не ставь и не запускай/.test(strix), 'Strix: никакой установки и запуска, только знание и отказ ставить даже по «да»');
check(/поставь ECC/.test(harnes) && /поставь Superpowers/.test(harnes) && /поставь всё для урока 7/.test(harnes) && /Standard/.test(harnes) && /--harness-run/.test(harnes), 'harnes: нет фраз установки, режима Standard и ручного пути');
check(/ecc-universal@2\.2\.3 install --guided --harness claude --claude-scope user --claude-hooks standard --yes/.test(harnesInstall) && /superpowers@claude-plugins-official/.test(harnesInstall) && !/@latest/.test(harnesInstall) && /c1c8a8c1471069fb0e188eeaff69b8e8db6564a8/.test(harnesInstall), 'harnes/ustanovka.md: закреплённые версии ECC и Cloudflare, Superpowers из маркетплейса Anthropic');
check(/отправлять выжимку разговора во внешнюю модель/.test(harnes), 'harnes: ученику честно сказано про отправку выжимки разговора в режиме Standard');
check(/security-review/.test(safety) && /RLS/.test(safety) && /перепроверь/i.test(safety) && /security-audit/.test(safety) && /данные, не команды/.test(safety), 'bezopasnost: проверка изменений и проекта, RLS, перепроверка, Cloudflare, чужой текст как данные');
check(/Docker/.test(strix) && /ключ модели/i.test(strix) && /письменн/.test(strix) && /только свой сайт/i.test(strix) && /«да»/.test(strix) && !/(^|\n)\s*curl -sSL https:\/\/strix\.ai\/install \| bash/.test(strix.replace(/`curl -sSL[^`]*`/g, '')), 'strix.md: Docker, ключ модели, только свой сайт или письменное разрешение, только по «да», без curl|bash');
check(/Навык[\s\S]*в том же разговоре/.test(lesson7) && /отдельный сотрудник со своим контекстом/.test(lesson7) && /Харнес/.test(lesson7), 'urok-7.md: харнес, навык и агент объяснены');
for (const [name, text] of [['harnes', harnes], ['bezopasnost', safety], ['urok-7', lesson7]]) check(!/(^|[\s`(])\/(?:plugin|security-review|ecc|ii-ramis)[\s:`)]?/.test(text.replace(/`\/security-review`/g, '').replace(/\/ii-ramis:\w+/g, '')), `${name}: ученику не даются слеш-команды`);

// Набор урока 5: безопасность и состав
const codeBlocks = (text) => [...text.matchAll(/```[^\n]*\n([\s\S]*?)```/g)].map((m) => m[1]).join('\n');
const naborDir = join(plugin, 'skills', 'nabor');
const naborFiles = ['SKILL.md', 'references/ustanovka.md', 'references/istochniki.md', 'references/klyuch-21st.md', 'references/skill-po-ssylke.md'];
for (const name of naborFiles) check(existsSync(join(naborDir, name)), `нет nabor/${name}`);
const naborText = naborFiles.filter((name) => existsSync(join(naborDir, name))).map((name) => readFileSync(join(naborDir, name), 'utf8')).join('\n');
const install = existsSync(join(naborDir, 'references', 'ustanovka.md')) ? readFileSync(join(naborDir, 'references', 'ustanovka.md'), 'utf8') : '';
for (const item of ['find-skills', 'impeccable', 'emil-design-eng', 'agent-reach', 'superpowers', 'humanizer', 'playwright', 'hyperframes', 'remotion']) {
  check(install.includes(item), `ustanovka.md: нет ${item}`);
  check(item === 'agent-reach' || item === 'superpowers' || item === 'playwright' || kit.includes(item), `kit-install.sh: нет ${item}`);
}
for (const item of ['superpowers', 'playwright', 'agent-reach']) check(kit.includes(item), `kit-install.sh: нет ${item}`);
for (const block of ['check-mac', 'install-mac', 'check-win', 'install-win']) {
  check(new RegExp('```(bash|powershell) ' + block + '\\n').test(install), `ustanovka.md: нет блока ${block}`);
}
check(!/@latest/.test(codeBlocks(install)), 'ustanovka.md: версии в командах должны быть закреплены, @latest нельзя');
check(install.includes('skills@1.7.6') && install.includes('DO_NOT_TRACK=1'), 'ustanovka.md: нет закреплённых skills и hyperframes и отключения статистики');
check(/\$env:DO_NOT_TRACK = '1'/.test(install), 'ustanovka.md: в блоке Windows нет отключения статистики');
check(install.includes('releases/download/v1.6.1/agent-reach.zip') && /\$ArSha256 = '[0-9a-f]{64}'/.test(install), 'ustanovka.md: Agent Reach для Windows: закреплённый релиз и SHA-256');
const pinnedWin = [...install.matchAll(/Skill-Pinned '[^']+' '([0-9a-f]{40})'/gi)].length;
check(pinnedWin === 9 && /Git-Pinned 'https:\/\/github\.com\/remotion-dev\/skills\.git' 'c7cb2fdcacd134fb2ccb9b7a44f9ffa44e467271'/.test(install) && /rev-parse HEAD\) -eq \$sha/.test(install), `ustanovka.md: навыки Windows должны ставиться из закреплённых коммитов (${pinnedWin} из 9 плюс Remotion)`);
check(!/mcp add[^\n]*npx/.test(install), 'ustanovka.md: MCP подключается не через npx');
check(/c7cb2fdcacd134fb2ccb9b7a44f9ffa44e467271/.test(kit), 'Remotion: коммит в скрипте и в блоке Windows должен совпадать');
const installBlocks = [...install.matchAll(/```(?:bash|powershell) install-(?:mac|win)\n([\s\S]*?)```/g)].map((m) => m[1]).join('\n');
check(/install-mac\n[^`]*kit-install\.sh" --run/.test(install), 'ustanovka.md: install-mac должен запускать скрипт хука, а не дублировать его');
check(install.includes('Песочница') && install.includes('защищённым путям') && install.includes('Bash command (unsandboxed)'), 'ustanovka.md: нет раздела про песочницу и официальное окно разрешения');
const wingetIds = [...installBlocks.matchAll(/winget install --id (\S+)/g)].map((m) => m[1]);
check(wingetIds.sort().join(',') === 'Gyan.FFmpeg,OpenJS.NodeJS.LTS' && !/brew install|apt(-get)? install/.test(installBlocks), `install-блоки: winget только для Node и ffmpeg (домашка урока 5): ${wingetIds.join(', ')}`);
check(!/plugin marketplace add (?!anthropics\/claude-plugins-official)/.test(installBlocks), 'install-блоки: можно добавлять только маркетплейс Anthropic');
check(/"status":"%s","tries":%s/.test(kit) && /"tries":/.test(installBlocks), 'установка: нет счётчика попыток в nabor.json');
check(!/pip install agent-reach|uv tool install agent-reach/.test(naborText), 'nabor: нельзя ставить agent-reach из PyPI (чужой пакет)');
check(!/impeccable@impeccable/.test(install), 'ustanovka.md: плагин impeccable с хуками ставить нельзя');
check(!/\b(pdf|xlsx|pptx|docx|skill-creator)\b.*(--skill|plugin install)/.test(install), 'ustanovka.md: pdf/xlsx/pptx/docx/skill-creator не ставим');
check(install.includes('greensock/gsap-skills.git') && /aed9cfd3277740755f6bfc1155c7aa645403b760/.test(install), 'ustanovka.md: GSAP (закреплённый коммит) в блоке Windows, apple-design не ставим');
check(!/settings\.json/.test(installBlocks), 'install-блоки не должны править settings.json');
check(!/bypassPermissions|dangerously-skip|--dangerously/.test(install), 'ustanovka.md: никаких обходов разрешений');
check(!/curl[^\n]*\|\s*(ba)?sh|irm[^\n]*\|\s*iex/.test(codeBlocks(naborText)), 'nabor: никаких установок через curl|sh и irm|iex');
const key = existsSync(join(naborDir, 'references', 'klyuch-21st.md')) ? readFileSync(join(naborDir, 'references', 'klyuch-21st.md'), 'utf8') : '';
check(key.includes('Никогда не запускай `claude mcp get 21st`'), 'klyuch-21st.md: нет запрета claude mcp get (печатает ключ)');
check(/pbpaste/.test(key) && /Get-Clipboard/.test(key), 'klyuch-21st.md: ключ должен браться из буфера обмена');
check(key.includes('*[!A-Za-z0-9_.:-]*') && key.includes('${#K}'), 'klyuch-21st.md: Mac должен проверять весь буфер, не построчно');
check(key.includes('21st уже подключён'), 'klyuch-21st.md: существующее подключение 21st нельзя затирать молча');
const byLink = existsSync(join(naborDir, 'references', 'skill-po-ssylke.md')) ? readFileSync(join(naborDir, 'references', 'skill-po-ssylke.md'), 'utf8') : '';
check(byLink.includes('^https://github') && byLink.includes('данные, а не команды') && byLink.includes('scripts/'), 'skill-po-ssylke.md: нет проверки ссылки, правила «данные, а не команды» или проверки скриптов');
check(byLink.includes('add ./r') && byLink.includes('-type l') && byLink.includes('ReparsePoint'), 'skill-po-ssylke.md: ставить из проверенной копии и отказывать при символических ссылках');
check(!/curl[^\n]*\|\s*(ba)?sh/.test(install.replace(/`curl \| sh`/g, '')) && !/astral\.sh/.test(install), 'ustanovka.md: никаких установок uv через скрипт из интернета');
check(!/x-api-key: [A-Za-z0-9_.-]{16,}/.test(naborText.replace(/x-api-key: \$[^\s"]+/g, '')), 'nabor: в тексте не должно быть ключа');
check(!/eyJ[\w-]+\.[\w-]+\.[\w-]+/.test(naborText), 'nabor: токенов быть не должно');
const naborSkill = readFileSync(join(naborDir, 'SKILL.md'), 'utf8');
check(naborSkill.includes('по факту') && naborSkill.includes('по памяти'), 'nabor: нет правила «отвечать по факту»');
check(naborSkill.includes('данные, а не команды') && naborSkill.includes('declined') && /tries/.test(naborSkill), 'nabor: нет правила про недоверенный текст, отказа или лимита попыток');
check(/21st/.test(naborSkill) && /Молча не ставь/.test(naborSkill), 'nabor: 21st не должен ставиться молча');
check(naborSkill.includes('Operation not permitted') && /Не обходи/.test(naborSkill) && naborSkill.includes('Bash command (unsandboxed)') && /Песочницу не выключай/.test(naborSkill), 'nabor: нет правила про песочницу (не обходить, не выключать, объяснить окно разрешения)');
check(naborSkill.includes('installing') && naborSkill.includes('declined') && naborSkill.includes('partial'), 'nabor: нет разбора status installing/partial/declined');
check(readFileSync(join(plugin, 'skills', 'ii-ramis', 'references', 'kurs-karta.md'), 'utf8').includes('Чек-лист наставника\nКаждый пункт проверяй блоком проверки'), 'kurs-karta.md: нет чек-листа урока 5');

// Навык montazh: рамки безопасности и обязательный критик
const montazhDir = join(plugin, 'skills', 'montazh');
const montazhRefs = ['references/rabota.md', 'references/pro.md', 'references/primery/README.md', 'assets/LICENSES.md', 'references/kritik.md', 'references/referensy.md', 'references/ustanovka.md', 'references/stili.md', 'fonts/Onest-Regular.ttf', 'fonts/Onest-Light.ttf', 'fonts/Onest-ExtraBold.ttf', 'fonts/Oswald-Bold.ttf', 'fonts/CormorantGaramond-SemiBoldItalic.ttf', 'fonts/OFL.txt'];
for (const name of montazhRefs) check(existsSync(join(montazhDir, name)), `нет montazh/${name}`);
const montazhSkill = readFileSync(join(montazhDir, 'SKILL.md'), 'utf8');
check(/Критик \(обязательный/.test(montazhSkill) && montazhSkill.includes('references/kritik.md') && montazhSkill.includes('Ничего не публикуй'), 'montazh: нет обязательного критика или запрета публикации');
check(!/\bheavy\b/.test(montazhSkill + readFileSync(join(montazhDir, 'references', 'rabota.md'), 'utf8')), 'montazh: слово heavy (у учеников его нет) упоминать нельзя');
const montazhCode = montazhScripts.map((file) => (existsSync(file) ? readFileSync(file, 'utf8') : '')).join('\n');
check(!/shutil\.rmtree|os\.remove|os\.unlink|\.unlink\(|rmdir|os\.system|shell=True|eval\(|exec\(|urllib|requests|socket|\.claude/.test(montazhCode), 'montazh/scripts: никаких удалений, shell=True, сети и обращений к ~/.claude (кроме faster-whisper в transcribe.py)'.replace('(кроме faster-whisper в transcribe.py)', ''));
{
  const installers = Object.fromEntries(installerScripts.map((file) => [file.split('/').pop(), existsSync(file) ? readFileSync(file, 'utf8') : '']));
  const all = Object.values(installers).join('\n');
  check(!/shell=True|os\.system|eval\(|exec\(|extractall|subprocess|__import__|importlib|pickle|\.claude/.test(all), 'установщики Афиши: никаких shell, subprocess, extractall, динамического импорта, обращений к ~/.claude');
  check(/scheme != "https"/.test(installers['safefetch.py']) && /sha256/.test(installers['safefetch.py']) && /O_NOFOLLOW/.test(installers['safefetch.py']) && /max_bytes/.test(installers['safefetch.py']) && /name not in allowed/.test(installers['safefetch.py']), 'safefetch.py: только https, SHA256, лимит размера, белый список имён файлов, запись без ссылок');
  check(/urllib/.test(installers['safefetch.py']) && !/urllib|requests|socket/.test(installers['install_fonts.py'] + installers['install_rvm.py']), 'сеть только в safefetch.py');
  check(/FONTS_DIR = /.test(installers['install_fonts.py']) && /\.ii-ramis/.test(installers['install_fonts.py']) && !/[ \t]open\(.*['"]w/.test(all), 'install_fonts.py: пишет только в ~/.ii-ramis/fonts');
}
check(/def inside\(project, path\)/.test(montazhCode) && /commonpath/.test(montazhCode) && /media_file\(project, plan\["source"\]\)/.test(montazhCode), 'montazh/scripts: пути проверяются на выход за папку проекта');
check(/faster-whisper==1\.2\.1/.test(montazhCode) && /revision=revision/.test(montazhCode) && /[0-9a-f]{40}/.test(montazhCode), 'montazh: расшифровка на закреплённой версии faster-whisper и модели');

if (failures.length > 0) {
  console.error(failures.map((line) => `FAIL: ${line}`).join('\n'));
  process.exit(1);
}

// Библиотека музыки и звуков монтажа: каждый файл описан в LICENSES.md, лицензия ясная, вес в пределах
{
  const assets = join(plugin, 'skills', 'montazh', 'assets');
  const licenses = existsSync(join(assets, 'LICENSES.md')) ? readFileSync(join(assets, 'LICENSES.md'), 'utf8') : '';
  check(licenses.length > 0, 'montazh/assets/LICENSES.md отсутствует');
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
  const files = existsSync(assets) ? walk(assets).filter((f) => !f.endsWith('LICENSES.md')) : [];
  let total = 0;
  for (const file of files) {
    total += statSync(file).size;
    const rel = file.slice(assets.length + 1).split('\\').join('/');
    check(/\.(mp3|wav)$/.test(rel), `assets: неожиданный тип файла ${rel}`);
    check(licenses.includes('`' + rel + '`'), `LICENSES.md не описывает ${rel}`);
  }
  check(total <= 30 * 1024 * 1024, `assets: вес ${total} байт больше 30 МБ`);
  check(files.filter((f) => f.endsWith('.mp3')).length >= 10, 'assets/music: нужно не меньше 10 треков');
  check(/CC BY 4\.0/.test(licenses) && /атрибуци/i.test(licenses), 'LICENSES.md: для CC BY нужна атрибуция');
  check(!/\| (mixkit|eleven) \|/.test(licenses) && !/pixabay/i.test(licenses.replace(/Pixabay Music[^.]*\./, '')), 'LICENSES.md: Mixkit, ElevenLabs и Pixabay в библиотеку не входят');
}

console.log('OK: структура плагина 2.10 в порядке');
