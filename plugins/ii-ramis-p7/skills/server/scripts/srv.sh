#!/usr/bin/env bash
# Навык «свой сервер»: всё, что Claude делает с компьютера ученика (Mac или Windows с Git Bash).
# Состояние: ~/.ii-server/ (адрес сервера, ключ доступа, временный пароль root — права 600).
# Секреты (пароль, токен бота, код входа) передаются ТОЛЬКО через stdin, не аргументами, и не печатаются.
# Команды: newpass | savepass < пароль | init <IP> | setup | push <папка> | login-start | login-code < код |
#          tg-token | tg-start | tg-pair <код> | rc | tailscale | ts-status | browser | check | rules | status | ssh "<команда>" | root "<команда>"
#          Пятница (урок 8): friday-check | fix-react | react-test | voice-key | voice-local | voice-status | build-deps | botapi-keys | botapi-build | botapi-status | botapi-on | botapi-off | skills-copy <имена>
# Токен бота НЕ идёт через чат: tg-token открывает скрытое окно ввода (Mac, Windows) или пустой файл для вставки.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
STATE="$HOME/.ii-server"
KEY="$STATE/id_ed25519"
PASSFILE="$STATE/root-password"
mkdir -p "$STATE" && chmod 700 "$STATE"

die() { echo "ОШИБКА: $*" >&2; exit 1; }
if grep -q $'\r' "$HERE"/*.sh 2>/dev/null; then die "скрипты навыка испорчены переводом строк Windows — напиши «обнови плагин ИИ Рамис»"; fi
ip_of() { [ -s "$STATE/ip" ] || die "нет адреса сервера: сначала srv.sh init <IP>"; cat "$STATE/ip"; }
ssh_opts=(-o StrictHostKeyChecking=accept-new -o ConnectTimeout=20 -o ServerAliveInterval=20 -o UserKnownHostsFile="$STATE/known_hosts")
as_root() { ssh "${ssh_opts[@]}" -o BatchMode=yes -i "$KEY" "root@$(ip_of)" "$@"; }
as_ai()   { ssh "${ssh_opts[@]}" -o BatchMode=yes -i "$KEY" "ai@$(ip_of)" "$@"; }
# Блок правил между метками заменяется целиком (новая версия плагина обновляет правила), остальное в CLAUDE.md ученика не трогаем.
add_rules() { as_ai 'mkdir -p ~/.claude && touch ~/.claude/CLAUDE.md && python3 -c "
import re, sys, pathlib
path = pathlib.Path.home() / \".claude/CLAUDE.md\"
block = sys.stdin.read().strip()
text = path.read_text(encoding=\"utf-8\")
pattern = re.compile(r\"<!-- ii-ramis:server-rules -->.*?<!-- /ii-ramis:server-rules -->\", re.S)
start, end = \"<!-- ii-ramis:server-rules -->\", \"<!-- /ii-ramis:server-rules -->\"
if text.count(start) == 1 and text.count(end) == 1 and pattern.search(text):
    text = pattern.sub(lambda m: block, text)
elif start not in text:
    text = text.rstrip() + \"\\n\\n\" + block + \"\\n\"
else:
    sys.exit(\"метки правил в CLAUDE.md повреждены, правила не тронуты\")
import datetime, shutil
backup = str(path) + \".bak-\" + datetime.date.today().isoformat()
if text != path.read_text(encoding=\"utf-8\") and not pathlib.Path(backup).exists():
    shutil.copy2(path, backup)
tmp = path.with_suffix(\".md.tmp\")
tmp.write_text(text, encoding=\"utf-8\")
tmp.replace(path)
"' < "$HERE/server-rules.md"; }
# Форма на 127.0.0.1 (scripts/local-form.py): браузер открывается сам, значение пишется прямо в файл с правами 600, в чат не попадает.
find_python() {
  local c
  for c in python3 python; do
    if command -v "$c" >/dev/null 2>&1 && "$c" -c 'import sys; sys.exit(0 if sys.version_info[0] == 3 else 1)' >/dev/null 2>&1; then echo "$c"; return 0; fi
  done
  return 1
}
native_path() { if command -v cygpath >/dev/null 2>&1; then cygpath -w "$1"; else printf '%s' "$1"; fi; }
form_to_file() {  # form_to_file <файл> <token|password|vnc> <подпись>: 0 если ввели и сохранили
  local py; py="$(find_python)" || return 1
  rm -f "$1"
  FORM_RC=0
  "$py" -I "$HERE/local-form.py" "$(native_path "$1")" "$2" "$3" || FORM_RC=$?
  [ "$FORM_RC" = 0 ] && [ -s "$1" ]
}
FORM_RC=0
# Запасной путь: скрытое окно ввода токена: Mac (osascript), Windows (окно пароля PowerShell). Нет окна: возвращает 1.
ask_secret() {
  local os; os="$(uname -s)"
  case "$os" in
    Darwin) osascript -e 'text returned of (display dialog "Вставь токен бота из BotFather" with title "ИИ Рамис" default answer "" with hidden answer buttons {"Отмена","Готово"} default button "Готово")' 2>/dev/null ;;
    MINGW*|MSYS*|CYGWIN*) powershell.exe -NoProfile -Command '$c = Get-Credential -UserName "bot" -Message "Вставь токен бота в поле Пароль"; if ($c) { [Console]::Out.Write($c.GetNetworkCredential().Password) }' 2>/dev/null ;;
    *) return 1 ;;
  esac
}
open_file_for_user() {
  local f="$1" os; os="$(uname -s)"
  case "$os" in
    Darwin) open -e "$f" >/dev/null 2>&1 || true ;;
    MINGW*|MSYS*|CYGWIN*) notepad.exe "$(cygpath -w "$f")" >/dev/null 2>&1 & ;;
    *) xdg-open "$f" >/dev/null 2>&1 || true ;;
  esac
}
read_secret() { IFS= read -r value || true; value="${value//$'\r'/}"; printf '%s' "$value"; }

# Инструменты проверки и настройки «Пятницы» едут на сервер одним архивом в ~/.local/share/ii-ramis (только наши скрипты).
TOOLS="friday_common.py friday-check.py friday-fix.py friday-net.py patch-telegram-plugin.py transcribe-voice.py botapi.sh whisper.sh"
sync_tools() {
  ( cd "$HERE" && COPYFILE_DISABLE=1 tar -cf - $TOOLS ) | as_ai 'install -d -m 700 ~/.local/share/ii-ramis && tar -xf - -C ~/.local/share/ii-ramis && chmod 700 ~/.local/share/ii-ramis/*'
}
RT='~/.local/share/ii-ramis'
# Записать значение секрета из локального файла на сервер через friday-fix (копия .bak, права 600). Файл с секретом стирается.
push_secret() {  # push_secret <файл> <путь на сервере от ~> <ИМЯ>
  as_ai "python3 $RT/friday-fix.py set-env '$2' '$3'" < "$1"
}

case "${1:-}" in
  newpass)
    # 20 символов: заглавные, строчные и цифры — подходит под правила Contabo и OVH.
    while :; do
      pw="$(LC_ALL=C tr -dc 'A-Za-z0-9' </dev/urandom 2>/dev/null | head -c 20 || true)"
      [[ ${#pw} -eq 20 && "$pw" =~ [A-Z] && "$pw" =~ [a-z] && "$pw" =~ [0-9] ]] && break
    done
    printf '%s' "$pw" > "$PASSFILE"; chmod 600 "$PASSFILE"
    echo "$pw" ;;
  savepass)
    pw=""; if [ ! -t 0 ]; then pw="$(read_secret)"; fi
    if [ -z "$pw" ]; then
      trap 'rm -f "$PASSFILE"' EXIT
      if form_to_file "$PASSFILE" password "Пароль root из письма Contabo"; then trap - EXIT; echo "пароль сохранён"; exit 0; fi
      die "не получилось открыть форму. Передай пароль через stdin: printf '%s' '<пароль>' | srv.sh savepass"
    fi
    printf '%s' "$pw" > "$PASSFILE"; chmod 600 "$PASSFILE"; echo "пароль сохранён" ;;
  init)
    ip="${2:?Укажи IP сервера}"
    [[ "$ip" =~ ^([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})\.([0-9]{1,3})$ ]] || die "это не похоже на IP: $ip"
    for octet in "${BASH_REMATCH[@]:1}"; do [ "$octet" -le 255 ] || die "это не похоже на IP: $ip"; done
    echo "$ip" > "$STATE/ip"
    # Старый отпечаток сервера стирается ТОЛЬКО по явному флагу: init <IP> --reinstalled (ученик подтвердил, что переустанавливал сервер).
    if [ "${3:-}" = "--reinstalled" ]; then ssh-keygen -R "$ip" -f "$STATE/known_hosts" >/dev/null 2>&1 || true; fi
    [ -f "$KEY" ] || ssh-keygen -q -t ed25519 -N "" -C "ii-ramis-server" -f "$KEY"
    if as_root true 2>/dev/null; then echo "Ключ уже работает"; exit 0; fi
    [ -s "$PASSFILE" ] || die "нет пароля root. Пароль пришёл письмом — передай его в savepass через stdin"
    echo "Первый вход по паролю (один раз), кладу ключ доступа…"
    askpass="$STATE/askpass.sh"
    printf '#!/bin/sh\ncat "%s"\n' "$PASSFILE" > "$askpass"; chmod 700 "$askpass"
    SSH_ASKPASS="$askpass" SSH_ASKPASS_REQUIRE=force DISPLAY="${DISPLAY:-:0}" \
      ssh "${ssh_opts[@]}" -o PreferredAuthentications=password,keyboard-interactive -o PubkeyAuthentication=no \
      "root@$ip" "mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys" < "$KEY.pub" || true
    rm -f "$askpass"
    as_root true || die "не получилось войти: проверь IP и пароль; если сервер только что создан — подожди 5 минут и повтори"
    echo "Ключ доступа установлен, дальше вход только по ключу"
    echo "Отпечаток ключа сервера (запомнен при первом подключении; сверь с консолью провайдера, если сомневаешься):"
    ssh-keygen -lF "$ip" -f "$STATE/known_hosts" 2>/dev/null | grep -v '^#' | head -3 || true ;;
  setup)
    trap 'rm -f "$PASSFILE"' EXIT
    as_root 'bash -s' < "$HERE/remote-root.sh"
    as_ai 'bash -s' < "$HERE/remote-ai.sh"
    add_rules
    rm -f "$PASSFILE"   # пароль root больше не нужен: вход по паролю на сервере выключен, сам пароль заблокирован
    echo "Пароль root удалён с компьютера (на сервер теперь входим только по ключу)" ;;
  push)
    src="${2:?Укажи папку второго мозга}"
    [ -d "$src" ] || die "нет такой папки: $src"
    tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
    secrets=(--exclude='.env' --exclude='.env.*' --exclude='*.pem' --exclude='*.key' --exclude='id_rsa*' --exclude='id_ed25519*'
             --exclude='credentials*' --exclude='.netrc' --exclude='.npmrc' --exclude='*.p12' --exclude='*.pfx' --exclude='service-account*.json' --exclude='*.secret' --exclude='.ii-server' --exclude='.git' --exclude='.ssh')
    junk=(--exclude='node_modules' --exclude='.next' --exclude='dist' --exclude='.DS_Store' --exclude='._*')
    echo "Собираю архив (без ключей и .env, node_modules и файлов больше 200 МБ)…"
    found="$(cd "$src" && find . \( -name '.env' -o -name '.env.*' -o -name '*.pem' -o -name '*.key' -o -name 'credentials*' -o -name '*.secret' \) -not -path '*/node_modules/*' 2>/dev/null | head -20 || true)"
    ( cd "$src" && { find . -type f -size +200M > "$tmp/skip.txt" 2>/dev/null || true; }
      COPYFILE_DISABLE=1 tar -czf "$tmp/brain.tgz" "${secrets[@]}" "${junk[@]}" -X "$tmp/skip.txt" . )
    parts=()
    for item in CLAUDE.md skills agents rules; do if [ -e "$HOME/.claude/$item" ]; then parts+=("$item"); fi; done
    if [ ${#parts[@]} -gt 0 ]; then ( cd "$HOME/.claude" && COPYFILE_DISABLE=1 tar -czf "$tmp/claude.tgz" "${secrets[@]}" "${junk[@]}" "${parts[@]}" ); fi
    echo "Отправляю второй мозг: $(du -h "$tmp/brain.tgz" | cut -f1)…"
    as_ai 'mkdir -p ~/Мозг && tar -xzf - -C ~/Мозг' < "$tmp/brain.tgz"
    if [ -s "$tmp/claude.tgz" ]; then as_ai 'mkdir -p ~/.claude && tar -xzf - --skip-old-files -C ~/.claude' < "$tmp/claude.tgz"; fi
    add_rules
    as_ai 'echo "На сервере: $(find ~/Мозг -type f | wc -l) файлов в ~/Мозг, скиллов: $(ls ~/.claude/skills 2>/dev/null | wc -l)"'
    if [ -s "$tmp/skip.txt" ]; then echo "Не перенесены большие файлы (>200 МБ): $(wc -l < "$tmp/skip.txt") шт."; fi
    if [ -n "$found" ]; then echo "Не перенесены файлы с ключами (.env и подобные), их ИИ на сервере не увидит:"; echo "$found"; fi ;;
  login-start)
    as_ai 'bash -s' < "$HERE/login-start.sh" ;;
  login-code)
    # Код со страницы Claude бывает длинным и с точками, тильдами и т.п. Пробелы и переносы от копирования убираем.
    code="$(read_secret | tr -d '[:space:]')"
    [[ ${#code} -ge 10 && ${#code} -le 4000 && "$code" =~ ^[[:graph:]]+$ ]] || die "код пустой или слишком короткий — скопируй его целиком со страницы Claude"
    printf '%s\n' "$code" | as_ai 'IFS= read -r code
tmux send-keys -t login -l -- "$code"; sleep 1; tmux send-keys -t login Enter; sleep 10
tmux send-keys -t login Enter 2>/dev/null; sleep 2; tmux kill-session -t login 2>/dev/null || true
export PATH="$HOME/.local/bin:$PATH"
if timeout 90 claude -p "ответь одним словом: ок" 2>/dev/null | grep -qiwE "ок|ok"; then echo "ВХОД ОК: Claude на сервере работает от подписки"; else echo "ВХОД НЕ ПРОШЁЛ: запусти login-start заново и возьми новую ссылку"; fi' ;;
  tg-token)
    # Токен вводит сам ученик: сохранённый им файл или скрытое окно. В чат токен не попадает и не печатается.
    tokfile="$STATE/bot-token.txt"; token=""
    trap 'rm -f "$tokfile"' EXIT
    if [ -s "$tokfile" ]; then token="$(tr -d '[:space:]' < "$tokfile")"
    elif form_to_file "$tokfile" token "Токен бота из BotFather"; then
      token="$(tr -d '[:space:]' < "$tokfile")"
    elif [ "$FORM_RC" = 4 ]; then
      die "время на ввод вышло (9 минут). Запусти tg-token ещё раз"
    else
      token="$(ask_secret || true)"; token="$(printf '%s' "$token" | tr -d '[:space:]')"
      if [ -z "$token" ]; then
        : > "$tokfile"; chmod 600 "$tokfile"; open_file_for_user "$tokfile"; trap - EXIT
        echo "ЖДЁТ УЧЕНИКА: открыл пустой файл. Вставь туда токен бота из BotFather, сохрани файл и напиши «готово». Токен в чат не пиши."
        exit 4
      fi
    fi
    [[ "$token" =~ ^[0-9]{6,12}:[A-Za-z0-9_-]{30,}$ ]] || { rm -f "$tokfile"; die "это не похоже на токен BotFather (цифры:буквы). Скопируй его целиком и запусти tg-token ещё раз"; }
    sync_tools
    printf '%s' "$token" | as_ai "install -d -m 700 ~/.claude/channels/telegram && python3 ~/.local/share/ii-ramis/friday-fix.py set-env .claude/channels/telegram/.env TELEGRAM_BOT_TOKEN"
    rm -f "$tokfile" ;;
  tg-start)
    as_ai 'bash -s' < "$HERE/bot-install.sh" ;;
  tg-pair)
    code="${2:?Нужен код из ответа бота}"
    [[ "$code" =~ ^[A-Za-z0-9]{4,8}$ ]] || die "код должен быть из букв и цифр, как прислал бот"
    as_ai "python3 - '$code'" < "$HERE/tg-pair.py" ;;
  rc)
    as_ai 'bash -s' < "$HERE/rc-install.sh" ;;
  tailscale)
    as_root 'bash -s' < "$HERE/tailscale.sh" ;;
  ts-status)
    as_root 'tailscale status 2>&1 | head -8; echo "адрес сервера в сети: $(tailscale ip -4 2>/dev/null | head -1)"' ;;
  browser)
    as_root 'bash -s' < "$HERE/browser-root.sh"
    if ! as_ai 'test -s ~/.vnc/passwd' 2>/dev/null; then
      vncfile="$STATE/vnc-pass.txt"; trap 'rm -f "$vncfile"' EXIT
      if form_to_file "$vncfile" vnc "Придумай пароль для окна браузера (6–8 букв и цифр)"; then
        as_ai 'mkdir -p ~/.vnc; IFS= read -r p || true; [ -n "$p" ] && x11vnc -storepasswd "$p" ~/.vnc/passwd >/dev/null 2>&1 && chmod 600 ~/.vnc/passwd' < "$vncfile" || true
        if as_ai 'test -s ~/.vnc/passwd' 2>/dev/null; then echo "Пароль окна браузера задан тобой в форме"; else echo "Не удалось сохранить пароль окна: скрипт создаст его сам"; fi
      fi
    fi
    as_ai 'bash -s' < "$HERE/browser-ai.sh" ;;
  friday-check)
    # Диагностика без изменений: что есть, чего нет, что сломано. Навыки ноутбука сравниваются с сервером ПО ИМЕНИ.
    [ -s "$STATE/ip" ] || { echo "нет|server|сервер ещё не подключён"; exit 0; }
    py="$(find_python)" || die "на этом компьютере нет Python 3"
    tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
    "$py" "$HERE/friday-check.py" --list-skills > "$tmp/laptop.json"
    sync_tools
    as_ai "python3 $RT/friday-check.py --laptop-skills -" < "$tmp/laptop.json" ;;
  fix-react)
    sync_tools
    as_ai "python3 $RT/friday-fix.py reactions" ;;
  react-test)
    sync_tools
    as_ai "python3 $RT/friday-net.py react-test" ;;
  voice-key)
    # Ключ OpenAI ученика: только форма на 127.0.0.1, в чат не попадает
    keyfile="$STATE/openai-key.txt"; trap 'rm -f "$keyfile"' EXIT
    form_to_file "$keyfile" openai "Ключ OpenAI для расшифровки голосовых (начинается с sk-)" || die "ключ не введён (форма закрыта или время вышло). Запусти voice-key ещё раз"
    sync_tools
    push_secret "$keyfile" .config/env/openai.env OPENAI_API_KEY
    as_ai "chmod 700 ~/.config/env; python3 $RT/friday-fix.py install-script transcribe-voice" ;;
  voice-local)
    as_root 'bash -s' < "$HERE/build-deps-root.sh"
    sync_tools
    as_ai "bash $RT/whisper.sh build; python3 $RT/friday-fix.py install-script transcribe-voice" ;;
  voice-status)
    sync_tools
    as_ai "bash $RT/whisper.sh status" ;;
  build-deps)
    as_root 'bash -s' < "$HERE/build-deps-root.sh" ;;
  botapi-keys)
    # api_id и api_hash вашего аккаунта с my.telegram.org: только форма на 127.0.0.1
    apifile="$STATE/tgapi.txt"; trap 'rm -f "$apifile"' EXIT
    form_to_file "$apifile" tgapi "Ключи с my.telegram.org: api_id:api_hash" || die "ключи не введены (форма закрыта или время вышло). Запусти botapi-keys ещё раз"
    sync_tools
    api_id="$(cut -d: -f1 < "$apifile" | tr -d '[:space:]')"; api_hash="$(cut -d: -f2 < "$apifile" | tr -d '[:space:]')"
    printf '%s' "$api_id" | as_ai "python3 $RT/friday-fix.py set-env .config/telegram-bot-api/env TELEGRAM_API_ID"
    printf '%s' "$api_hash" | as_ai "python3 $RT/friday-fix.py set-env .config/telegram-bot-api/env TELEGRAM_API_HASH"
    as_ai 'chmod 700 ~/.config/telegram-bot-api' ;;
  botapi-build)
    as_root 'bash -s' < "$HERE/build-deps-root.sh"
    sync_tools
    as_ai "bash $RT/botapi.sh build" ;;
  botapi-status)
    sync_tools
    as_ai "bash $RT/botapi.sh status" ;;
  botapi-on)
    # Переход бота на свой сервер Telegram. Всё проверяем ДО выхода из обычного Telegram (после выхода назад 10 минут нельзя).
    sync_tools
    as_ai 'test -x ~/opt/telegram-bot-api/bin/telegram-bot-api && test -s ~/.config/telegram-bot-api/env' || die "свой сервер Telegram ещё не собран или нет ключей: botapi-build и botapi-keys"
    as_ai "bash $RT/botapi.sh service && bash $RT/botapi.sh wait" || die "свой сервер Telegram не запустился, бота не трогал"
    as_ai "python3 $RT/patch-telegram-plugin.py" || die "плагин Telegram изменился и не принял правку, бота не трогал"
    as_ai 'tmux kill-session -t "=bot" 2>/dev/null || true'
    if as_ai "python3 $RT/friday-net.py local-getme" >/dev/null 2>&1; then echo "Свой сервер уже видит бота, из обычного Telegram второй раз не выхожу"
    elif ! as_ai "python3 $RT/friday-net.py logout-cloud"; then as_ai 'bash ~/assistant/start-bot.sh' || true; die "выйти из обычного Telegram не вышло, бот возвращён как был"; fi
    if ! { printf '%s' 'http://127.0.0.1:8081' | as_ai "python3 $RT/friday-fix.py set-env .claude/channels/telegram/.env TELEGRAM_API_ROOT" && as_ai 'bash -s' < "$HERE/bot-install.sh"; }; then
      echo "ВНИМАНИЕ: настройка не закончилась. Бот вышел из обычного Telegram, запусти botapi-on ещё раз (повтор безопасен) или botapi-off"; exit 1
    fi
    sleep 5
    as_ai "python3 $RT/friday-net.py local-getme" || echo "ВНИМАНИЕ: свой сервер пока не видит бота; подожди минуту и запусти friday-check. Вернуть как было: botapi-off (обычный Telegram примет бота через 10 минут)" ;;
  botapi-off)
    sync_tools
    as_ai 'tmux kill-session -t "=bot" 2>/dev/null || true'
    as_ai "python3 $RT/friday-net.py logout-local || true"
    as_ai "python3 $RT/friday-fix.py unset-env .claude/channels/telegram/.env TELEGRAM_API_ROOT"
    as_ai "bash $RT/botapi.sh stop"
    as_ai 'bash ~/assistant/start-bot.sh' || true
    echo "Бот вернётся на обычный Telegram. Telegram пускает бота обратно не сразу (до 10 минут), бот поднимется сам." ;;
  skills-copy)
    # Копирует на сервер ТОЛЬКО указанные навыки и только те, которых там физически нет. Существующие не перезаписываются.
    shift
    [ $# -gt 0 ] || die "укажи имена навыков (их назвал friday-check строками нет|skill:имя)"
    for name in "$@"; do [[ "$name" =~ ^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$ ]] || die "странное имя навыка: $name"; [ -f "$HOME/.claude/skills/$name/SKILL.md" ] || die "на этом компьютере нет навыка $name"; done
    sync_tools
    ( cd "$HOME/.claude/skills" && COPYFILE_DISABLE=1 tar -cf - --exclude='.env' --exclude='.env.*' --exclude='*.pem' --exclude='*.key' --exclude='id_rsa*' --exclude='id_ed25519*' --exclude='credentials*' --exclude='.netrc' --exclude='.npmrc' --exclude='*.secret' --exclude='node_modules' --exclude='.git' --exclude='.DS_Store' "$@" ) | as_ai "python3 $RT/friday-fix.py skills-extract" ;;
  check)
    [ -s "$STATE/ip" ] || { echo "нет|сервер (адрес не задан: сервер ещё не подключён)"; exit 0; }
    as_ai 'bash -s' < "$HERE/check-remote.sh" || echo "нет|сервер не отвечает (проверь, что он включён, и повтори)" ;;
  rules)
    # «обнови правила бота»: свежие правила общения в CLAUDE.md сервера и чистый перезапуск бота, чтобы он их перечитал.
    add_rules
    as_ai '[ -f ~/assistant/start-bot.sh ] || { echo "Правила обновлены. Бот ещё не установлен: сначала tg-start"; exit 0; }
      tmux kill-session -t "=bot" 2>/dev/null || true; sleep 2
      bash ~/assistant/start-bot.sh && echo "Правила бота обновлены, бот перезапущен"' ;;
  status)
    as_ai 'export PATH="$HOME/.local/bin:$PATH"; echo "Сервер: $(hostname), $(uptime -p)"; free -h | sed -n 2p; df -h / | tail -1; tmux ls 2>/dev/null || echo "бот не запущен"; systemctl --user is-active assistant.timer 2>/dev/null || true' ;;
  ssh)
    shift; as_ai "$@" ;;
  root)
    shift; as_root "$@" ;;
  *)
    echo "Использование: srv.sh newpass | savepass < пароль | init <IP> | setup | push <папка> | login-start | login-code < код | tg-token | tg-start | tg-pair <код> | rc | tailscale | ts-status | browser | check | rules | status | ssh '<команда>' | friday-check | fix-react | react-test | voice-key | voice-local | voice-status | botapi-keys | botapi-build | botapi-status | botapi-on | botapi-off | skills-copy <имена>"; exit 1 ;;
esac
