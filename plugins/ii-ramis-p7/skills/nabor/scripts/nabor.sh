#!/usr/bin/env bash
# ИИ Рамис, 7 поток: базовый набор урока 4 (Mac и Linux).
# Использование:
#   nabor.sh check                      проверка семи инструментов (только читает)
#   nabor.sh install <имя|all>          поставить недостающее: graphify playwright find-skills agent-reach humanizer context7 superpowers
#   nabor.sh bonus-check                проверка бонуса (Teardown, Anatomy, игровые навыки)
#   nabor.sh bonus <teardown|anatomy|games> [godot|unity|unreal|web]
#   nabor.sh design-check               проверка набора урока 5 (дизайн, анимации, монтаж; только читает)
#   nabor.sh design-install <имя|all>   поставить недостающее: impeccable emil-design-eng apple-design find-animation-opportunities improve-animations gsap refero hyperframes
# Чужой код в плагине не лежит: всё ставится из первоисточников по закреплённым коммитам и версиям.
# Зависимости (git, Node.js, uv) скрипт не ставит: если нет, пишет «ЖДЁТ: ...» и выходит с кодом 2.
set -u

export DISABLE_TELEMETRY=1 DO_NOT_TRACK=1 NPM_CONFIG_UPDATE_NOTIFIER=false
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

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
HYPERFRAMES_REPO='heygen-com/hyperframes';    HYPERFRAMES_SHA='b4cc674f7f312e77ded32e0b53006cc0bad6723b'  # тег v0.9.19
REFERO_REPO='referodesign/refero_skill';      REFERO_SHA='89174b88275f271584e65c6ee121252de818e5a8'      # v1.0.4, MIT
REFERO_MCP_URL='https://api.refero.design/mcp'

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

find_claude() {
  if command -v claude >/dev/null 2>&1; then command -v claude; return 0; fi
  local c
  for c in "${CLAUDE_CODE_EXECPATH:-}" "$HOME/.local/bin/claude" \
           "/Applications/Claude.app/Contents/MacOS/claude" \
           "$HOME"/Library/Application\ Support/Claude/claude-code/*/claude; do
    [ -n "$c" ] && [ -x "$c" ] && { echo "$c"; return 0; }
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
  "$cl" plugin list --json 2>/dev/null | grep -q "\"id\": \"$1@${2:-}"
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
  # У HyperFrames папка packages/ (исходный код их инструментов) не ставится и не проверяется.
  local bad
  bad="$(find "$dir" -path "$dir/.git" -prune -o -path "$dir/packages" -prune -o -type l -print | while read -r link; do
    case "$link" in "$dir/CLAUDE.md"|"$dir/GEMINI.md") [ "$(readlink "$link")" = "AGENTS.md" ] || echo "$link" ;; *) echo "$link" ;; esac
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
    "$cl" mcp add --scope user playwright -- "$MCP_DIR/node_modules/.bin/playwright-mcp" --isolated >/dev/null 2>&1
  fi
  if playwright_ready; then done_ playwright; else fail playwright "npm install $PLAYWRIGHT_PKG или claude mcp add"; fi
}

install_context7() {
  if context7_ready; then ok context7; return 0; fi
  local cl; cl="$(find_claude)" || { fail context7 "команда claude не найдена"; return 0; }
  "$cl" mcp add --scope user --transport http context7 "$CONTEXT7_URL" >/dev/null 2>&1
  if context7_ready; then done_ context7; else fail context7 "claude mcp add --transport http context7"; fi
}

install_superpowers() {
  if superpowers_ready; then ok superpowers; return 0; fi
  local cl; cl="$(find_claude)" || { fail superpowers "команда claude не найдена"; return 0; }
  "$cl" plugin marketplace add anthropics/claude-plugins-official >/dev/null 2>&1
  "$cl" plugin install superpowers@claude-plugins-official >/dev/null 2>&1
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
  line hyperframes has_skill hyperframes
  line montazh montazh_ready
}

install_refero() {
  if refero_ready; then ok refero; return 0; fi
  local cl; cl="$(find_claude)" || { fail refero "команда claude не найдена"; return 0; }
  skill_pinned "$REFERO_REPO" "$REFERO_SHA" refero-design refero-навык
  if ! refero_mcp_ready; then
    "$cl" mcp add --scope user --transport http refero "$REFERO_MCP_URL" >/dev/null 2>&1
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
    refero) install_refero ;;
    hyperframes) skill_pinned "$HYPERFRAMES_REPO" "$HYPERFRAMES_SHA" "hyperframes hyperframes-cli hyperframes-registry media-use" hyperframes ;;
    all)
      skill_pinned "$IMPECCABLE_REPO" "$IMPECCABLE_SHA" impeccable
      skill_pinned "$EMIL_REPO" "$EMIL_SHA" emil-design-eng
      skill_pinned "$EMIL_REPO" "$EMIL_SHA" "apple-design animate animation-vocabulary find-animation-opportunities improve-animations" apple-design
      skill_pinned "$GSAP_REPO" "$GSAP_SHA" "gsap-core gsap-frameworks gsap-performance gsap-plugins gsap-react gsap-scrolltrigger gsap-timeline gsap-utils" gsap
      skill_pinned "$HYPERFRAMES_REPO" "$HYPERFRAMES_SHA" "hyperframes hyperframes-cli hyperframes-registry media-use" hyperframes
      install_refero ;;
    *) echo "неизвестный инструмент: $target"; exit 3 ;;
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
  design-install) install_design "${1:-all}" ;;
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
  *) echo "команды: check | install <имя|all> | design-check | design-install <имя|all> | bonus-check | bonus <teardown|anatomy|games>"; exit 3 ;;
esac

echo "ошибок: $FAILS, ждёт ответа ученика: $WAITS"
[ "$FAILS" -gt 0 ] && exit 1
[ "$WAITS" -gt 0 ] && exit 2
exit 0
