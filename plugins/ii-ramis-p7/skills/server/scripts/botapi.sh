#!/usr/bin/env bash
# Выполняется НА сервере под ai (srv.sh botapi-*). Свой сервер Telegram Bot API (файлы до 2 ГБ), как у Пятницы.
#   botapi.sh build     сборка из исходников в фоне (закреплённый коммит), потом ставит программу в ~/opt/telegram-bot-api
#   botapi.sh status    идёт / готово / не вышло (последние строки журнала)
#   botapi.sh service   служба telegram-bot-api (слушает ТОЛЬКО 127.0.0.1:8081) и ночная чистка скачанных файлов
#   botapi.sh wait      подождать, пока порт 8081 откроется (до 60 с)
#   botapi.sh stop      остановить службу
# Ключи api_id и api_hash вашего аккаунта лежат в ~/.config/telegram-bot-api/env (права 600). Папку данных не листать в чат:
# в её названии токен бота.
set -euo pipefail
export XDG_RUNTIME_DIR="/run/user/$(id -u)"
export PATH="$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin"
REPO="https://github.com/tdlib/telegram-bot-api"
SHA="5df614c91dab8662cfbb24a501ec89949fdcfebb"   # проверено 15.12.2026 (Bot API 10.5), тегов у проекта нет
WORK="$HOME/build/telegram-bot-api"
PREFIX="$HOME/opt/telegram-bot-api"
STATUS="$HOME/build/botapi.status"
LOG="$HOME/build/botapi.log"
DATA="$HOME/telegram-bot-api-data"

case "${1:-}" in
  build)
    [ -x "$PREFIX/bin/telegram-bot-api" ] && { echo "уже собран"; exit 0; }
    if [ "$(cat "$STATUS" 2>/dev/null || true)" = running ] && systemctl --user is-active --quiet botapi-build.service 2>/dev/null; then echo "сборка уже идёт"; exit 0; fi
    avail_mb="$(awk '/MemAvailable/{print int($2/1024)}' /proc/meminfo)"
    [ "$avail_mb" -ge 3000 ] || { echo "ОШИБКА: мало свободной памяти ($avail_mb МБ), сборке нужно хотя бы 3000 МБ"; exit 1; }
    mkdir -p "$HOME/build" "$HOME/opt"
    cat > "$HOME/build/botapi-run.sh" <<'RUN'
#!/usr/bin/env bash
set -euo pipefail
REPO="$1"; SHA="$2"; WORK="$3"; PREFIX="$4"; STATUS="$5"
echo running > "$STATUS"
trap 'echo failed > "$STATUS"' ERR
rm -rf -- "$WORK"
git clone -q "$REPO" "$WORK"
git -C "$WORK" checkout -q "$SHA"
git -C "$WORK" submodule update -q --init --recursive
[ "$(git -C "$WORK" rev-parse HEAD)" = "$SHA" ] || { echo "коммит не совпал"; exit 1; }
mkdir -p "$WORK/build"
cd "$WORK/build"
cmake -DCMAKE_BUILD_TYPE=Release -DCMAKE_INSTALL_PREFIX:PATH="$PREFIX" ..
cmake --build . --target install -j 2
rm -rf -- "$WORK"
echo done > "$STATUS"
RUN
    chmod 700 "$HOME/build/botapi-run.sh"
    echo running > "$STATUS"
    systemctl --user reset-failed botapi-build.service 2>/dev/null || true
    systemd-run --user --unit=botapi-build --collect -p MemoryMax=6G -p Nice=15 -p StandardOutput=file:"$LOG" -p StandardError=file:"$LOG" \
      /bin/bash "$HOME/build/botapi-run.sh" "$REPO" "$SHA" "$WORK" "$PREFIX" "$STATUS" >/dev/null
    echo "Сборка запущена в фоне (15–40 минут). Проверяй: botapi.sh status" ;;
  status)
    if [ -x "$PREFIX/bin/telegram-bot-api" ]; then echo "ГОТОВО: свой сервер Telegram собран"; exit 0; fi
    state="$(cat "$STATUS" 2>/dev/null || echo none)"
    case "$state" in
      running) echo "ИДЁТ: сборка ещё работает"; tail -n 2 "$LOG" 2>/dev/null | cut -c1-160 || true ;;
      failed)  echo "НЕ ВЫШЛО: сборка остановилась"; tail -n 8 "$LOG" 2>/dev/null | cut -c1-200 || true ;;
      *)       echo "НЕ ЗАПУСКАЛАСЬ" ;;
    esac ;;
  service)
    [ -x "$PREFIX/bin/telegram-bot-api" ] || { echo "ОШИБКА: сервер Telegram ещё не собран"; exit 1; }
    [ -s "$HOME/.config/telegram-bot-api/env" ] || { echo "ОШИБКА: нет ключей api_id и api_hash (srv.sh botapi-keys)"; exit 1; }
    mkdir -p "$HOME/.config/systemd/user" "$DATA/tmp"
    chmod 700 "$DATA"
    cat > "$HOME/.config/systemd/user/telegram-bot-api.service" <<'UNIT'
[Unit]
Description=Свой сервер Telegram Bot API (файлы до 2 ГБ), только на этом компьютере
After=network-online.target
[Service]
EnvironmentFile=%h/.config/telegram-bot-api/env
ExecStart=%h/opt/telegram-bot-api/bin/telegram-bot-api --local --http-ip-address=127.0.0.1 --http-port=8081 --dir=%h/telegram-bot-api-data --temp-dir=%h/telegram-bot-api-data/tmp --verbosity=1
Restart=on-failure
RestartSec=5
MemoryMax=1G
Nice=10
NoNewPrivileges=yes
PrivateTmp=yes
[Install]
WantedBy=default.target
UNIT
    cat > "$HOME/.config/systemd/user/telegram-bot-api-clean.service" <<'UNIT'
[Unit]
Description=Чистка файлов, скачанных своим сервером Telegram (старше 2 дней)
[Service]
Type=oneshot
ExecStart=/usr/bin/find %h/telegram-bot-api-data -mindepth 3 -maxdepth 3 -type f -mtime +2 -delete
UNIT
    cat > "$HOME/.config/systemd/user/telegram-bot-api-clean.timer" <<'UNIT'
[Unit]
Description=Ежедневная чистка файлов своего сервера Telegram
[Timer]
OnCalendar=*-*-* 04:30
Persistent=true
[Install]
WantedBy=timers.target
UNIT
    systemctl --user daemon-reload
    systemctl --user enable --now telegram-bot-api.service telegram-bot-api-clean.timer >/dev/null
    echo "Служба свой-сервер-Telegram включена (адрес только 127.0.0.1:8081)" ;;
  wait)
    for _ in $(seq 1 30); do
      if (exec 3<>/dev/tcp/127.0.0.1/8081) 2>/dev/null; then echo "порт 8081 открыт"; exit 0; fi
      sleep 2
    done
    echo "ОШИБКА: свой сервер Telegram не отвечает"; exit 1 ;;
  stop)
    systemctl --user disable --now telegram-bot-api.service >/dev/null 2>&1 || true
    echo "Служба остановлена" ;;
  *) echo "использование: botapi.sh build|status|service|wait|stop"; exit 2 ;;
esac
