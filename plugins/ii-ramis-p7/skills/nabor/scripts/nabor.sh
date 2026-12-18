#!/usr/bin/env bash
# ИИ Рамис, 7 поток: базовый набор урока 4 (Mac и Linux).
# Использование:
#   nabor.sh check                      проверка семи инструментов (только читает)
#   nabor.sh install <имя|all>          поставить недостающее: graphify playwright find-skills agent-reach humanizer context7 superpowers
#   nabor.sh bonus-check                проверка бонуса (Teardown, Anatomy, игровые навыки)
#   nabor.sh bonus <teardown|anatomy|games> [godot|unity|unreal|web]
#   nabor.sh design-check               проверка набора урока 5 (дизайн, анимации, монтаж; только читает)
#   nabor.sh design-install <имя|all>   поставить недостающее: impeccable emil-design-eng apple-design find-animation-opportunities improve-animations gsap (all = без Refero)
#   nabor.sh refero-install             Refero (навык и MCP): только по явной просьбе ученика, в all не входит
#   nabor.sh l6-check                   проверка набора урока 6 (claude-mem, ECC, монтаж motion-design-reel; только читает)
#   nabor.sh l6-install <claude-mem|ecc|all>   поставить недостающее из набора урока 6 (нужен Bun для claude-mem)
#   nabor.sh l9-check                   проверка набора урока 9 (инструменты безопасности; только читает)
#   nabor.sh l9-install <claude-security|security-guidance|vibesec|all>   поставить недостающее из набора урока 9
# Чужой код в плагине не лежит: всё ставится из первоисточников по закреплённым коммитам и версиям
# (исключение: два плагина Anthropic урока 9 берутся из официального каталога без закрепления, см. istochniki.md).
# Зависимости (git, Node.js, uv) скрипт не ставит: если нет, пишет «ЖДЁТ: ...» и выходит с кодом 2.
set -u

export DISABLE_TELEMETRY=1 DO_NOT_TRACK=1 NPM_CONFIG_UPDATE_NOTIFIER=false
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
export GIT_TERMINAL_PROMPT=0   # git никогда не ждёт логин с клавиатуры

# ---------- закреплённые версии (проверены 06.12.2026) ----------
SKILLS_CLI='skills@1.10.1'
FINDSKILLS_REPO='vercel-labs/skills';         FINDSKILLS_SHA='71e158fd4abf3aa2f1c9d51d06e83d74a1cfa862'
HUMANIZER_REPO='blader/humanizer';            HUMANIZER_SHA='b48c832f0f809c1b5658edbb838c2521b72f2413'   # тег v4.0.0
GRAPHIFY_PKG='graphifyy==0.9.127';            GRAPHIFY_PYTHON='3.13'
AGENTREACH_URL='https://github.com/Panniantong/Agent-Reach/releases/download/v1.6.1/agent-reach.zip'
AGENTREACH_SHA256='51443d733bcb26064262442083a8f8abf6ba5e3e7df54beebafe98c88be04a60'
PLAYWRIGHT_PKG='@playwright/mcp@0.0.86'
CONTEXT7_URL='https://mcp.context7.com/mcp'
TEARDOWN_REPO='elvarofficial/teardown';       TEARDOWN_SHA='a91262ac1109051e014662d42ecb0b7bc1f113b1'
ANATOMY_REPO='wheresryan22/anatomy';          ANATOMY_SHA='1482e8469b0a9e0d8cc18ea2740a01423d29ae80'
GAMES_REPO='gamedev-skills/awesome-gamedev-agent-skills'; GAMES_SHA='19d93f97c9c1ea0f8b306e77aa81e0d3e352d3e9'

# набор урока 5 (проверены 08.12.2026)
EMIL_REPO='emilkowalski/skills';              EMIL_SHA='f1090bec277140d02ed202440185ad9d02ac1490'
IMPECCABLE_REPO='pbakaus/impeccable';         IMPECCABLE_SHA='9fadc41729c38fd47d7ae622b501558653f9d2e9'   # v4.8.0, только навык, без хуков
GSAP_REPO='greensock/gsap-skills';            GSAP_SHA='aed9cfd3277740755f6bfc1155c7aa645403b760'
REFERO_REPO='referodesign/refero_skill';      REFERO_SHA='89174b88275f271584e65c6ee121252de818e5a8'      # v1.0.4, MIT
REFERO_MCP_URL='https://api.refero.design/mcp'

# набор урока 6 (проверены 10.12.2026): плагины из маркетплейсов, версия закреплена тегом и сверена по коммиту
CLAUDEMEM_SPEC='thedotmack/claude-mem#v17.3.2'; CLAUDEMEM_MARKET='thedotmack'; CLAUDEMEM_SHA='295342a854682d578725d1bc194806bc877fac34'; CLAUDEMEM_VER='17.3.2'
ECC_SPEC='affaan-m/ECC#v2.2.3';                 ECC_MARKET='ecc';             ECC_SHA='c05b2d6614f62f6db0047669aa4eefb223d478f9'; ECC_VER='2.2.3'   # коммит под аннотированным тегом v2.2.3

# набор урока 9 (проверены 18.12.2026): два официальных плагина Anthropic из каталога claude-plugins-official (как Superpowers в уроке 4;
# каталог не закрепляется: имена с «claude-» в чужом каталоге запрещены, а пересоздание каталога убрало бы чужие плагины ученика).
# Версии ниже: какие проверены. Другая версия не ломает проверку, но скрипт пишет «заметка», чтобы Рамис её посмотрел.
OFFICIAL_MARKET='claude-plugins-official'
SECURITYGUIDANCE_TESTED='2.0.27'
CLAUDESECURITY_TESTED='0.13.1'
VIBESEC_REPO='BehiSecc/VibeSec-Skill';          VIBESEC_SHA='1d5b2af0cbb52fe6867df3919d0597d90f1fedf6'

MCP_DIR="$HOME/.ii-ramis-p7/mcp"
TOOLS_DIR="$HOME/.ii-ramis-p7/tools"   # сюда один раз ставится установщик навыков skills (без скриптов установки)
FREEZE_DATE='2026-12-06T00:00:00Z'      # uv не берёт версии зависимостей новее даты проверки
WORK="$(mktemp -d "${TMPDIR:-/tmp}/ii-ramis-p7.XXXXXX")"
trap 'rm -rf -- "$WORK"' EXIT   # только своя временная папка

FAILS=0
WAITS=0
ok()   { echo "уже стоит: $1"; }
done_() { echo "поставил: $1"; }
fail() { echo "НЕ ПОСТАВИЛОСЬ: $1 ($2)"; FAILS=$((FAILS+1)); }
wait_for() { echo "ЖДЁТ: $1 ($2)"; WAITS=$((WAITS+1)); }

# ---------- проверки состояния ----------
has_skill() { [ -f "$HOME/.claude/skills/$1/SKILL.md" ] || compgen -G "$HOME/.claude/skills/synced/*/$1/SKILL.md" >/dev/null; }

# Команда с ограничением по времени и без ввода с клавиатуры (stdin из /dev/null). На Mac нет timeout: берём gtimeout или perl.
run_to() {  # run_to <секунд> <команда...>
  local secs="$1"; shift
  if command -v timeout >/dev/null 2>&1; then timeout -k 3 "$secs" "$@" </dev/null
  elif command -v gtimeout >/dev/null 2>&1; then gtimeout -k 3 "$secs" "$@" </dev/null
  elif command -v perl >/dev/null 2>&1; then perl -e 'alarm shift; exec @ARGV or exit 127' "$secs" "$@" </dev/null
  else "$@" </dev/null; fi
}
step() { echo "шаг: $*"; }

# Кандидат должен быть консольной программой Claude Code. Десктопное приложение (…/MacOS/Claude) не запускаем никогда:
# на Mac файловая система не различает регистр, поэтому «claude» и «Claude» там один и тот же файл.
claude_candidate_ok() {
  local c="$1" low real
  case "$c" in (/*) ;; (*) return 1 ;; esac            # только абсолютный путь (пустой элемент PATH или «.» не годятся)
  case "$c" in (*/../*|*/..) return 1 ;; esac
  [ -f "$c" ] && [ -x "$c" ] || return 1
  real="$(perl -MCwd=abs_path -e 'print abs_path(shift)' "$c" 2>/dev/null)"; [ -n "$real" ] || real="$c"
  for low in "$c" "$real"; do                              # проверяем и сам путь, и то, куда он ведёт (симлинк на десктопное приложение)
    low="$(printf '%s' "$low" | tr '[:upper:]' '[:lower:]')"
    case "$low" in
      (/applications/claude.app/*) return 1 ;;
      (*/contents/macos/claude) case "$low" in (*/claude-code/*) ;; (*) return 1 ;; esac ;;
    esac
  done
  run_to 10 "$c" --version 2>/dev/null | grep -q "Claude Code"
}

find_claude() {
  local cache="$WORK/claude-path" c base f v
  if [ -s "$cache" ]; then cat "$cache"; return 0; fi
  local -a list=()
  command -v claude >/dev/null 2>&1 && list+=("$(command -v claude)")
  list+=("${CLAUDE_CODE_EXECPATH:-}" "$HOME/.local/bin/claude" "/opt/homebrew/bin/claude" "/usr/local/bin/claude")
  # Mac, Claude Desktop: claude-code/<версия>/<хеш>/claude.app/Contents/MacOS/claude (новые версии первыми)
  base="$HOME/Library/Application Support/Claude/claude-code"
  while IFS= read -r c; do [ -n "$c" ] && list+=("$c"); done < <(
    for f in "$base"/*/*/claude.app/Contents/MacOS/claude "$base"/*/claude; do
      [ -e "$f" ] || continue
      v="${f#"$base"/}"; v="${v%%/*}"
      printf '%s %s\n' "$(printf '%s' "$v" | awk -F. '{printf "%06d%06d%06d", $1, $2, $3}')" "$f"
    done | sort -r | sed 's/^[0-9]* //')
  for c in "${list[@]}"; do
    if claude_candidate_ok "$c"; then printf '%s\n' "$c" > "$cache"; cat "$cache"; return 0; fi
  done
  return 1
}

mcp_names() {
  command -v node >/dev/null 2>&1 || return 0
  node -e '
    try {
      const c = JSON.parse(require("fs").readFileSync(process.env.HOME + "/.claude.json", "utf8"));
      const names = new Set(Object.keys(c.mcpServers || {}));
      for (const p of Object.values(c.projects || {})) Object.keys(p.mcpServers || {}).forEach((n) => names.add(n));
      console.log([...names].join("\n"));
    } catch (e) {}
  ' 2>/dev/null
}
has_mcp() { mcp_names | grep -qx "$1"; }

has_plugin() {  # has_plugin <имя> [маркетплейс]
  local cl; cl="$(find_claude)" || return 1
  run_to 20 "$cl" plugin list --json 2>/dev/null | grep -q "\"id\": \"$1@${2:-}"
}

# Защита: установщики не должны менять settings.json ученика (разрешения, режим, хуки)
settings_hash() {
  local f="$HOME/.claude/settings.json"
  if [ -f "$f" ]; then (sha256sum "$f" 2>/dev/null || shasum -a 256 "$f") | cut -d' ' -f1; else echo none; fi
}
settings_guard() {  # settings_guard <имя> <хеш до>
  [ "$(settings_hash)" = "$2" ] || fail "$1" "установщик изменил ~/.claude/settings.json: скажи Рамису и ничего больше не ставь"
}

node_fresh() {  # skills CLI требует Node 22.20+
  command -v node >/dev/null 2>&1 || return 1
  local v major minor; v="$(node -v | sed 's/^v//')"; major="${v%%.*}"; minor="$(echo "$v" | cut -d. -f2)"
  [ "$major" -gt 22 ] || { [ "$major" -eq 22 ] && [ "$minor" -ge 20 ]; }
}

graphify_ready()    { has_skill graphify && command -v graphify >/dev/null 2>&1 && graphify --version >/dev/null 2>&1; }
agentreach_ready()  { has_skill agent-reach && command -v agent-reach >/dev/null 2>&1 && agent-reach version 2>/dev/null | grep -q '"ok": true'; }
playwright_ready()  { has_mcp playwright || has_plugin playwright; }
context7_ready()    { has_mcp context7 || has_plugin context7; }
humanizer_ready()   { has_skill humanizer || has_plugin humanizer; }
superpowers_ready() { has_plugin superpowers claude-plugins-official; }

line() {  # line <имя> <функция-проверка> [аргументы]
  local name="$1"; shift
  if "$@"; then echo "ok|$name"; else echo "нет|$name"; fi
}

do_check() {
  line graphify graphify_ready
  line playwright playwright_ready
  line find-skills has_skill find-skills
  line agent-reach agentreach_ready
  line humanizer humanizer_ready
  line context7 context7_ready
  line superpowers superpowers_ready
}

do_bonus_check() {
  line teardown has_skill teardown
  line anatomy has_skill anatomy
  line games has_skill router
}

# ---------- скачивание строго на закреплённом коммите ----------
git_pinned() {  # git_pinned <репозиторий> <sha> <папка> ; 0 только если HEAD == sha и нет посторонних символических ссылок
  local repo="$1" sha="$2" dir="$3"
  command -v git >/dev/null 2>&1 || return 1
  git clone -q --no-recurse-submodules -c protocol.file.allow=never "https://github.com/$repo.git" "$dir" >/dev/null 2>&1 || return 1
  git -C "$dir" checkout -q "$sha" >/dev/null 2>&1 || return 1
  [ "$(git -C "$dir" rev-parse HEAD)" = "$sha" ] || return 1
  # Разрешены только CLAUDE.md и GEMINI.md в корне, если они ведут на AGENTS.md (так у greensock/gsap-skills).
  # Шаблоны case со скобкой слева: bash 3.2 на Mac иначе ломается на case внутри подстановки.
  local bad
  bad="$(find "$dir" -path "$dir/.git" -prune -o -type l -print | while read -r link; do
    case "$link" in ("$dir/CLAUDE.md"|"$dir/GEMINI.md") [ "$(readlink "$link")" = "AGENTS.md" ] || echo "$link" ;; (*) echo "$link" ;; esac
  done | head -1)"
  [ -z "$bad" ] || return 1
  return 0
}

SKILLS_BIN="$TOOLS_DIR/node_modules/.bin/skills"
need_skills_cli() {
  command -v git >/dev/null 2>&1 || { wait_for git "нужен Git, см. навык kompyuter"; return 1; }
  node_fresh || { wait_for "Node.js 22.20+" "нужен для установки навыков, обновить по навыку kompyuter"; return 1; }
  if [ ! -x "$SKILLS_BIN" ]; then
    mkdir -p "$TOOLS_DIR"
    npm install --prefix "$TOOLS_DIR" --registry https://registry.npmjs.org/ --userconfig /dev/null \
      --ignore-scripts --no-audit --no-fund "$SKILLS_CLI" >/dev/null 2>&1
  fi
  [ -x "$SKILLS_BIN" ] || { fail "установщик навыков" "npm install $SKILLS_CLI"; return 1; }
  return 0
}

skill_pinned() {  # skill_pinned <repo> <sha> "<имя навыка или несколько через пробел>" <метка> ; проверка по первому имени
  local repo="$1" sha="$2" names_str="$3" label="${4:-$3}"
  local -a names
  read -r -a names <<<"$names_str"
  local name="${names[0]}"
  if has_skill "$name"; then ok "$label"; return 0; fi
  need_skills_cli || return 0
  local dir="$WORK/$name"
  git_pinned "$repo" "$sha" "$dir" || { fail "$label" "не скачалось на закреплённом коммите"; return 0; }
  "$SKILLS_BIN" add "$dir" --skill "${names[@]}" -g -a claude-code -y --copy >/dev/null 2>&1
  if has_skill "$name"; then done_ "$label"; else fail "$label" "npx skills add"; fi
}

need_uv() {
  command -v uv >/dev/null 2>&1 && return 0
  wait_for uv "маленькая программа-установщик; ставить только после «да» ученика, см. SKILL.md"
  return 1
}

# ---------- установка семи инструментов ----------
install_findskills() { skill_pinned "$FINDSKILLS_REPO" "$FINDSKILLS_SHA" find-skills; }
install_humanizer()  {
  if humanizer_ready; then ok humanizer; return 0; fi
  skill_pinned "$HUMANIZER_REPO" "$HUMANIZER_SHA" humanizer
}

install_graphify() {
  if graphify_ready; then ok graphify; return 0; fi
  need_uv || return 0
  local before; before="$(settings_hash)"
  # --no-build: только готовые сборки (wheel), без запуска сборочного кода; --exclude-newer: зависимости не новее даты проверки
  uv tool install --force --exclude-newer "$FREEZE_DATE" --no-build "$GRAPHIFY_PKG" --python "$GRAPHIFY_PYTHON" >/dev/null 2>&1
  if command -v graphify >/dev/null 2>&1; then graphify install >/dev/null 2>&1; fi
  settings_guard graphify "$before"
  if graphify_ready; then done_ graphify; else fail graphify "uv tool install $GRAPHIFY_PKG; нужен Python 3.11.5–3.14, у uv свой 3.13"; fi
}

install_agentreach() {
  if agentreach_ready; then ok agent-reach; return 0; fi
  need_uv || return 0
  local zip="$WORK/agent-reach.zip" got
  curl -fsSL --proto '=https' --tlsv1.2 --max-time 120 -o "$zip" "$AGENTREACH_URL" >/dev/null 2>&1 || { fail agent-reach "не скачался релиз v1.6.1"; return 0; }
  got="$( (sha256sum "$zip" 2>/dev/null || shasum -a 256 "$zip") | cut -d' ' -f1)"
  [ "$got" = "$AGENTREACH_SHA256" ] || { fail agent-reach "контрольная сумма релиза не совпала, не ставлю"; return 0; }
  local before; before="$(settings_hash)"
  uv tool install --force --exclude-newer "$FREEZE_DATE" "$zip" >/dev/null 2>&1
  # setup докачивает инструменты каналов по умолчанию (bilibili-cli, ffmpeg, свой Node для V2EX); версии их задаёт сам Agent Reach
  if command -v agent-reach >/dev/null 2>&1; then agent-reach setup >/dev/null 2>&1; fi
  settings_guard agent-reach "$before"
  if agentreach_ready; then done_ agent-reach; else fail agent-reach "uv tool install из релиза v1.6.1 или agent-reach setup"; fi
}

install_playwright() {
  if playwright_ready; then ok playwright; return 0; fi
  local cl; cl="$(find_claude)" || { fail playwright "команда claude не найдена"; return 0; }
  command -v npm >/dev/null 2>&1 || { wait_for "Node.js" "нужен npm, см. навык kompyuter"; return 0; }
  mkdir -p "$MCP_DIR"
  npm install --prefix "$MCP_DIR" --registry https://registry.npmjs.org/ --userconfig /dev/null \
    --ignore-scripts --no-audit --no-fund "$PLAYWRIGHT_PKG" >/dev/null 2>&1
  if [ -x "$MCP_DIR/node_modules/.bin/playwright-mcp" ]; then
    run_to 60 "$cl" mcp add --scope user playwright -- "$MCP_DIR/node_modules/.bin/playwright-mcp" --isolated >/dev/null 2>&1
  fi
  if playwright_ready; then done_ playwright; else fail playwright "npm install $PLAYWRIGHT_PKG или claude mcp add"; fi
}

install_context7() {
  if context7_ready; then ok context7; return 0; fi
  local cl; cl="$(find_claude)" || { fail context7 "команда claude не найдена"; return 0; }
  run_to 60 "$cl" mcp add --scope user --transport http context7 "$CONTEXT7_URL" >/dev/null 2>&1
  if context7_ready; then done_ context7; else fail context7 "claude mcp add --transport http context7"; fi
}

install_superpowers() {
  if superpowers_ready; then ok superpowers; return 0; fi
  local cl; cl="$(find_claude)" || { fail superpowers "команда claude не найдена"; return 0; }
  run_to 180 "$cl" plugin marketplace add anthropics/claude-plugins-official >/dev/null 2>&1
  run_to 300 "$cl" plugin install superpowers@claude-plugins-official >/dev/null 2>&1
  if superpowers_ready; then done_ superpowers; else fail superpowers "claude plugin install superpowers@claude-plugins-official"; fi
}

# ---------- набор урока 5: дизайн, анимации, монтаж ----------
refero_mcp_ready() { has_mcp refero || has_plugin refero; }
refero_ready()     { has_skill refero-design && refero_mcp_ready; }
montazh_ready()    { [ -f "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../montazh/SKILL.md" ]; }

do_design_check() {
  line impeccable has_skill impeccable
  line emil-design-eng has_skill emil-design-eng
  line apple-design has_skill apple-design
  line find-animation-opportunities has_skill find-animation-opportunities
  line improve-animations has_skill improve-animations
  line gsap has_skill gsap-core
  line refero refero_ready
  line montazh montazh_ready
}

install_refero() {
  if refero_ready; then ok refero; return 0; fi
  local cl; cl="$(find_claude)" || { fail refero "команда claude не найдена"; return 0; }
  skill_pinned "$REFERO_REPO" "$REFERO_SHA" refero-design refero-навык
  if ! refero_mcp_ready; then
    run_to 60 "$cl" mcp add --scope user --transport http refero "$REFERO_MCP_URL" >/dev/null 2>&1
  fi
  if refero_ready; then done_ "refero (вход в аккаунт Refero и платный тариф ученик оформляет сам)"; else fail refero "claude mcp add --transport http refero"; fi
}

install_design() {
  local target="${1:-all}"
  case "$target" in
    impeccable) skill_pinned "$IMPECCABLE_REPO" "$IMPECCABLE_SHA" impeccable ;;
    emil-design-eng) skill_pinned "$EMIL_REPO" "$EMIL_SHA" emil-design-eng ;;
    apple-design|find-animation-opportunities|improve-animations)
      skill_pinned "$EMIL_REPO" "$EMIL_SHA" "apple-design animate animation-vocabulary find-animation-opportunities improve-animations" apple-design ;;
    gsap) skill_pinned "$GSAP_REPO" "$GSAP_SHA" "gsap-core gsap-frameworks gsap-performance gsap-plugins gsap-react gsap-scrolltrigger gsap-timeline gsap-utils" gsap ;;
    refero) install_refero ;;   # только по явной просьбе ученика
    all)
      skill_pinned "$IMPECCABLE_REPO" "$IMPECCABLE_SHA" impeccable
      skill_pinned "$EMIL_REPO" "$EMIL_SHA" emil-design-eng
      skill_pinned "$EMIL_REPO" "$EMIL_SHA" "apple-design animate animation-vocabulary find-animation-opportunities improve-animations" apple-design
      skill_pinned "$GSAP_REPO" "$GSAP_SHA" "gsap-core gsap-frameworks gsap-performance gsap-plugins gsap-react gsap-scrolltrigger gsap-timeline gsap-utils" gsap
      ;;
    *) echo "неизвестный инструмент: $target"; exit 3 ;;
  esac
}

# ---------- набор урока 6: память, ECC, монтаж ----------
plugin_version() {  # plugin_version <имя> <маркетплейс>: версия из claude plugin list или пусто
  local cl; cl="$(find_claude)" || return 0
  command -v node >/dev/null 2>&1 || return 0
  run_to 20 "$cl" plugin list --json 2>/dev/null | node -e '
    let t = ""; process.stdin.on("data", (c) => { t += c; }).on("end", () => {
      try { const d = JSON.parse(t); const l = Array.isArray(d) ? d : (d.installed || []);
        const p = l.find((x) => x.id === process.argv[1] + "@" + process.argv[2]); if (p) console.log(p.version || ""); } catch (e) {}
    });' "$1" "$2" 2>/dev/null
}
# Готово только если стоит именно закреплённая версия (тег изменяем, версию сверяем после установки)
market_at() { [ "$(git -C "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/plugins/marketplaces/$1" rev-parse HEAD 2>/dev/null)" = "$2" ]; }
claudemem_ready() { [ "$(plugin_version claude-mem "$CLAUDEMEM_MARKET")" = "$CLAUDEMEM_VER" ] && market_at "$CLAUDEMEM_MARKET" "$CLAUDEMEM_SHA"; }
ecc_ready()       { [ "$(plugin_version ecc "$ECC_MARKET")" = "$ECC_VER" ] && market_at "$ECC_MARKET" "$ECC_SHA"; }
motion_ready()    { [ -f "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../motion-design-reel/SKILL.md" ]; }

do_l6_check() {
  line claude-mem claudemem_ready
  line ecc ecc_ready
  line motion-design-reel motion_ready
}

need_bun() {
  command -v bun >/dev/null 2>&1 && return 0
  [ -x "$HOME/.bun/bin/bun" ] && return 0
  wait_for bun "программа, на которой работает память claude-mem; ставить только после «да» ученика, см. SKILL.md"
  return 1
}

# Маркетплейс на закреплённом теге. Стоит с другой версии (например с main) и это тот же репозиторий: убираем и добавляем заново.
# После добавления проверяем: коммит совпал, рабочая копия не изменена, источник тот же,
# плагин внутри маркетплейса берётся из его же папки (./...), а не с чужого адреса.
# Не прошло: убираем только то, что добавили сами. Причина неудачи остаётся в MARKET_WHY.
market_origin_ok() {  # market_origin_ok <папка> <владелец/репозиторий>
  git -C "$1" remote get-url origin 2>/dev/null | grep -qiE "^(https://|ssh://git@|git@)github\.com[:/]$2(\.git)?/?$"
}
MARKET_WHY=''
market_pinned() {  # market_pinned <spec> <имя маркетплейса> <sha> <имя плагина>
  MARKET_WHY=''
  local cl; cl="$(find_claude)" || return 1
  local dir="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/plugins/marketplaces/$2" repo="${1%%#*}" existed=0 removed=0 added=0 listing
  if ! listing="$(run_to 20 "$cl" plugin marketplace list 2>/dev/null)"; then
    MARKET_WHY="не смог прочитать список каталогов Claude, ничего не менял; повтори позже"; return 1
  fi
  printf '%s\n' "$listing" | grep -qE "❯ $2\$" && existed=1
  if [ "$existed" -eq 1 ] && [ "$(git -C "$dir" rev-parse HEAD 2>/dev/null)" != "$3" ]; then
    market_origin_ok "$dir" "$repo" || { MARKET_WHY="каталог $2 уже добавлен из другого источника, не трогаю; скажи Рамису"; return 1; }
    step "каталог $2 стоит не на закреплённой версии, заменяю (плагин переустановится; папку ~/.claude-mem не трогаю)"
    run_to 60 "$cl" plugin marketplace remove "$2" >/dev/null 2>&1
    removed=1; existed=0
  fi
  if [ "$existed" -eq 0 ]; then
    step "добавляю каталог $1 (до 3 минут)"
    run_to 180 "$cl" plugin marketplace add "$1" >/dev/null 2>&1
    added=1
  fi
  if [ "$(git -C "$dir" rev-parse HEAD 2>/dev/null)" = "$3" ] \
     && [ -z "$(git -C "$dir" status --porcelain 2>/dev/null)" ] \
     && market_origin_ok "$dir" "$repo" \
     && node -e '
       const fs = require("fs");
       const j = JSON.parse(fs.readFileSync(process.argv[1] + "/.claude-plugin/marketplace.json", "utf8"));
       const p = (j.plugins || []).find((x) => x.name === process.argv[2]);
       process.exit(p && typeof p.source === "string" && p.source.startsWith("./") ? 0 : 1);
     ' "$dir" "$4" 2>/dev/null; then
    return 0
  fi
  [ "$added" -eq 1 ] && run_to 60 "$cl" plugin marketplace remove "$2" >/dev/null 2>&1
  if [ "$removed" -eq 1 ]; then
    MARKET_WHY="старый каталог $2 убран, а новый не встал: проверь интернет и повтори «поставь набор урока 6»"
  else
    MARKET_WHY="не скачался закреплённый тег или коммит не совпал"
  fi
  return 1
}

# Автообновление claude-mem выключаем (иначе он уходит с закреплённой версии), телеметрию выключаем.
# Файлы пишем только если решения ученика там ещё нет.
claudemem_config() {
  node -e '
    const fs = require("fs"), crypto = require("crypto");
    const dir = require("os").homedir() + "/.claude-mem";
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const sf = dir + "/settings.json";
    let s = {};
    if (fs.existsSync(sf)) { try { s = JSON.parse(fs.readFileSync(sf, "utf8")); } catch (e) { process.exit(3); } }
    const target = s.env && typeof s.env === "object" ? s.env : s;
    if (target.CLAUDE_MEM_AUTO_UPDATE === undefined) target.CLAUDE_MEM_AUTO_UPDATE = "false";
    fs.writeFileSync(sf, JSON.stringify(s, null, 2) + "\n", { mode: 0o600 });
    const tf = dir + "/telemetry.json";
    if (!fs.existsSync(tf)) fs.writeFileSync(tf, JSON.stringify({ enabled: false, installId: crypto.randomUUID(), decidedAt: new Date().toISOString() }, null, 2) + "\n", { mode: 0o600 });
  ' >/dev/null 2>&1
}

install_claudemem() {
  if claudemem_ready; then ok claude-mem; return 0; fi
  local cl; cl="$(find_claude)" || { fail claude-mem "команда claude не найдена"; return 0; }
  command -v git >/dev/null 2>&1 || { wait_for git "нужен Git, см. навык kompyuter"; return 0; }
  command -v node >/dev/null 2>&1 || { wait_for "Node.js" "нужен для памяти, см. навык kompyuter"; return 0; }
  need_bun || return 0
  step "настраиваю память (автообновление и телеметрия выключены)"
  claudemem_config || { fail claude-mem "не удалось записать ~/.claude-mem/settings.json (файл повреждён?)"; return 0; }
  market_pinned "$CLAUDEMEM_SPEC" "$CLAUDEMEM_MARKET" "$CLAUDEMEM_SHA" claude-mem || { fail claude-mem "$MARKET_WHY"; return 0; }
  step "ставлю claude-mem $CLAUDEMEM_VER (до 5 минут)"
  run_to 300 "$cl" plugin install "claude-mem@$CLAUDEMEM_MARKET" >/dev/null 2>&1
  if claudemem_ready; then done_ "claude-mem (при первом запуске сессии докачает около 600 МБ, это один раз; телеметрия и автообновление выключены)"; else fail claude-mem "claude plugin install claude-mem@$CLAUDEMEM_MARKET"; fi
}

install_ecc() {
  if ecc_ready; then ok ecc; return 0; fi
  local cl; cl="$(find_claude)" || { fail ecc "команда claude не найдена"; return 0; }
  command -v git >/dev/null 2>&1 || { wait_for git "нужен Git, см. навык kompyuter"; return 0; }
  command -v node >/dev/null 2>&1 || { wait_for "Node.js" "хуки ECC работают на Node.js, см. навык kompyuter"; return 0; }
  market_pinned "$ECC_SPEC" "$ECC_MARKET" "$ECC_SHA" ecc || { fail ecc "$MARKET_WHY"; return 0; }
  step "ставлю ECC $ECC_VER (до 5 минут)"
  run_to 300 "$cl" plugin install "ecc@$ECC_MARKET" --config hook_profile=minimal >/dev/null 2>&1
  if ecc_ready; then done_ "ecc (хуки в самом лёгком режиме minimal)"; else fail ecc "claude plugin install ecc@$ECC_MARKET --config hook_profile=minimal"; fi
}

install_l6() {
  local cl; cl="$(find_claude)" || { fail "Claude Code" "не нашёл программу claude (не десктопное приложение); открой вкладку Code и повтори"; return 0; }
  step "нашёл Claude Code: $(printf '%s' "$cl" | tr -d '[:cntrl:]')"
  case "${1:-all}" in
    claude-mem) install_claudemem ;;
    ecc) install_ecc ;;
    all) install_claudemem; install_ecc ;;
    *) echo "неизвестный инструмент: $1"; exit 3 ;;
  esac
}

# ---------- набор урока 9: безопасность ----------
securityguidance_ready() { [ -n "$(plugin_version security-guidance "$OFFICIAL_MARKET")" ]; }
claudesecurity_ready()   { [ -n "$(plugin_version claude-security "$OFFICIAL_MARKET")" ]; }
vibesec_ready()          { has_skill vibesec; }

version_note() {  # version_note <имя> <проверенная версия>: заметка, если стоит другая версия (каталог мог обновить плагин)
  local ver; ver="$(plugin_version "$1" "$OFFICIAL_MARKET")"
  [ -z "$ver" ] || [ "$ver" = "$2" ] || echo "заметка: $1 версии $ver, проверена $2; скажи Рамису в сводке"
}

do_l9_check() {
  line claude-security claudesecurity_ready
  line security-guidance securityguidance_ready
  line vibesec vibesec_ready
  version_note claude-security "$CLAUDESECURITY_TESTED"
  version_note security-guidance "$SECURITYGUIDANCE_TESTED"
}

# Нужен настоящий Python 3.8+ (на чистом Mac python3 может быть заглушкой, которая просит поставить средства разработчика) и pip.
python_found() {
  local py
  for py in python3 python; do
    command -v "$py" >/dev/null 2>&1 || continue
    run_to 20 "$py" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 8) else 1)' >/dev/null 2>&1 \
      && run_to 20 "$py" -m pip --version >/dev/null 2>&1 && return 0
  done
  return 1
}

install_official_plugin() {  # install_official_plugin <имя> <проверенная версия> <функция-проверка> [аргументы install...]; 0 только если плагин стоит
  local name="$1" tested="$2" ready_fn="$3"; shift 3
  local cl; cl="$(find_claude)" || { fail "$name" "команда claude не найдена"; return 1; }
  python_found || { wait_for "Python" "скрипты $name работают на Python, поставить по навыку kompyuter"; return 1; }
  step "подключаю и обновляю каталог $OFFICIAL_MARKET (до 5 минут)"
  run_to 180 "$cl" plugin marketplace add anthropics/claude-plugins-official >/dev/null 2>&1
  run_to 120 "$cl" plugin marketplace update "$OFFICIAL_MARKET" >/dev/null 2>&1
  step "ставлю $name (до 5 минут)"
  run_to 300 "$cl" plugin install "$name@$OFFICIAL_MARKET" "$@" >/dev/null 2>&1
  if ! "$ready_fn"; then fail "$name" "claude plugin install $name@$OFFICIAL_MARKET"; return 1; fi
  version_note "$name" "$tested"
  return 0
}

install_securityguidance() {
  if securityguidance_ready; then ok security-guidance; return 0; fi
  install_official_plugin security-guidance "$SECURITYGUIDANCE_TESTED" securityguidance_ready \
    && done_ "security-guidance (при первом запуске сессии докачает около 450 МБ; в фоне читает изменения кода и расходует лимит подписки)"
  return 0
}

# live_view=false: без него плагин запускает свой код внутри Claude Code и читает запросы и ответы агентов; для урока он не нужен.
install_claudesecurity() {
  if claudesecurity_ready; then ok claude-security; return 0; fi
  install_official_plugin claude-security "$CLAUDESECURITY_TESTED" claudesecurity_ready --config live_view=false \
    && done_ "claude-security (ставится с выключенной живой картой скана; скан расходует лимит подписки, запускается только по просьбе)"
  return 0
}

install_vibesec() { skill_pinned "$VIBESEC_REPO" "$VIBESEC_SHA" vibesec VibeSec; }

install_l9() {
  case "${1:-all}" in
    claude-security) install_claudesecurity ;;
    security-guidance) install_securityguidance ;;
    vibesec) install_vibesec ;;
    all) install_vibesec; install_claudesecurity; install_securityguidance ;;
    *) echo "неизвестный инструмент: $1"; exit 3 ;;
  esac
}

# ---------- бонус: только по просьбе ученика ----------
bonus_teardown() {
  if has_skill teardown; then ok teardown; return 0; fi
  skill_pinned "$TEARDOWN_REPO" "$TEARDOWN_SHA" teardown
  has_skill teardown || return 0
  local sd="$HOME/.claude/skills/teardown"
  # Не `npm install` из SKILL.md Teardown: ставим по lock-файлу и без скриптов установки.
  ( cd "$sd" && npm ci --ignore-scripts --userconfig /dev/null --registry https://registry.npmjs.org/ --no-audit --no-fund >/dev/null 2>&1 \
      && npx playwright install chromium >/dev/null 2>&1 ) \
    && echo "поставил: библиотеки Teardown и браузер для проверки" \
    || fail "teardown (библиотеки)" "npm ci и npx playwright install chromium в $sd"
}

bonus_anatomy() {
  if has_skill anatomy; then ok anatomy; return 0; fi
  need_skills_cli || return 0
  local dir="$WORK/anatomy"
  git_pinned "$ANATOMY_REPO" "$ANATOMY_SHA" "$dir" || { fail anatomy "не скачалось на закреплённом коммите"; return 0; }
  rm -f -- "$dir/scripts/publish.mjs" "$dir/scripts/publish.test.mjs" "$dir/references/publish.md"   # публикацию в чужую галерею не ставим
  "$SKILLS_BIN" add "$dir" --skill anatomy -g -a claude-code -y --copy >/dev/null 2>&1
  if has_skill anatomy; then done_ anatomy; else fail anatomy "npx skills add"; fi
}

bonus_games() {
  local engine="${1:-web}" folder
  case "$engine" in
    godot) folder=godot ;; unity) folder=unity ;; unreal) folder=unreal ;; web|phaser|threejs|pixi) folder=web-engines ;;
    *) echo "движок не из списка: godot, unity, unreal, web"; return 3 ;;
  esac
  need_skills_cli || return 0
  local dir="$WORK/games"
  git_pinned "$GAMES_REPO" "$GAMES_SHA" "$dir" || { fail "игровые навыки" "не скачалось на закреплённом коммите"; return 0; }
  local names=(router) d
  for d in "$dir/skills/$folder"/*/; do [ -f "$d/SKILL.md" ] && names+=("$(basename "$d")"); done
  "$SKILLS_BIN" add "$dir" --skill "${names[@]}" -g -a claude-code -y --copy >/dev/null 2>&1
  if has_skill router; then done_ "игровые навыки ($engine): ${#names[@]} шт. вместе с роутером"; else fail "игровые навыки" "npx skills add"; fi
}

# ---------- запуск ----------
cmd="${1:-}"; shift || true
case "$cmd" in
  check) do_check; exit 0 ;;
  bonus-check) do_bonus_check; exit 0 ;;
  design-check) do_design_check; exit 0 ;;
  design-install)
    before_settings="$(settings_hash)"
    install_design "${1:-all}"
    settings_guard design-install "$before_settings" ;;
  refero-install)
    before_settings="$(settings_hash)"
    install_refero
    settings_guard refero-install "$before_settings" ;;
  l6-check) do_l6_check; exit 0 ;;
  l6-install) install_l6 "${1:-all}" ;;
  l9-check) do_l9_check; exit 0 ;;
  l9-install) install_l9 "${1:-all}" ;;
  install)
    target="${1:-all}"
    case "$target" in
      graphify) install_graphify ;; playwright) install_playwright ;; find-skills) install_findskills ;;
      agent-reach) install_agentreach ;; humanizer) install_humanizer ;; context7) install_context7 ;;
      superpowers) install_superpowers ;;
      all) install_findskills; install_humanizer; install_playwright; install_context7; install_superpowers; install_graphify; install_agentreach ;;
      *) echo "неизвестный инструмент: $target"; exit 3 ;;
    esac ;;
  bonus)
    case "${1:-}" in
      teardown) bonus_teardown ;; anatomy) bonus_anatomy ;; games) bonus_games "${2:-web}" ;;
      *) echo "бонус: teardown | anatomy | games [godot|unity|unreal|web]"; exit 3 ;;
    esac ;;
  *) echo "команды: check | install <имя|all> | design-check | design-install <имя|all> | l6-check | l6-install <claude-mem|ecc|all> | l9-check | l9-install <claude-security|security-guidance|vibesec|all> | bonus-check | bonus <teardown|anatomy|games>"; exit 3 ;;
esac

echo "ошибок: $FAILS, ждёт ответа ученика: $WAITS"
[ "$FAILS" -gt 0 ] && exit 1
[ "$WAITS" -gt 0 ] && exit 2
exit 0
