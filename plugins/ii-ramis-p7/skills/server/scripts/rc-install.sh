#!/usr/bin/env bash
# Выполняется НА сервере под ai (srv.sh rc): Remote Control как постоянная служба.
#  ~/assistant/start-rc.sh поднимает «claude remote-control» в tmux-сессии «rc», если её нет;
#  assistant-rc.timer проверяет это каждые 5 минут и после загрузки (режим сервера выходит после ~10 минут без сети).
# Можно запускать повторно. Нужен вход в Claude по подписке (srv.sh login-start), не по ключу API.
set -euo pipefail
export PATH="$HOME/.local/bin:$HOME/.bun/bin:$PATH"
mkdir -p "$HOME/assistant" "$HOME/.config/systemd/user"

cat > "$HOME/assistant/start-rc.sh" <<'SH'
#!/usr/bin/env bash
# Поднимает Remote Control, если он не запущен. Безопасно вызывать сколько угодно раз.
set -euo pipefail
export PATH="$HOME/.local/bin:$HOME/.bun/bin:/usr/local/bin:/usr/bin:/bin"
tmux has-session -t rc 2>/dev/null && exit 0
tmux new-session -d -s rc -x 200 -y 50 -c "$HOME/Мозг" \
  claude remote-control --name "Мой сервер" --spawn=same-dir --permission-mode bypassPermissions
SH
chmod +x "$HOME/assistant/start-rc.sh"

cat > "$HOME/.config/systemd/user/assistant-rc.service" <<'UNIT'
[Unit]
Description=Remote Control: поднять, если не запущен
[Service]
Type=oneshot
KillMode=process
Environment=PATH=%h/.local/bin:%h/.bun/bin:/usr/local/bin:/usr/bin:/bin
Environment=LANG=C.UTF-8
ExecStart=/bin/bash %h/assistant/start-rc.sh
UNIT
cat > "$HOME/.config/systemd/user/assistant-rc.timer" <<'UNIT'
[Unit]
Description=Проверка Remote Control каждые 5 минут
[Timer]
OnBootSec=90s
OnUnitActiveSec=5min
[Install]
WantedBy=timers.target
UNIT

export XDG_RUNTIME_DIR="/run/user/$(id -u)"
systemctl --user daemon-reload
systemctl --user enable --now assistant-rc.timer >/dev/null
tmux kill-session -t rc 2>/dev/null || true
bash "$HOME/assistant/start-rc.sh"

# Первый запуск Remote Control спрашивает «Enable Remote Control?»: отвечаем «y» (дальше не спросит).
for _ in 1 2 3 4 5 6 7 8; do
  sleep 3
  screen="$(tmux capture-pane -pt rc -S -30 2>/dev/null || true)"
  if grep -qiE "Enable Remote Control\?" <<<"$screen"; then tmux send-keys -t rc y Enter; fi
  grep -qiE "claude\.ai/code|Remote Control (is )?(active|connected)" <<<"$screen" && break
done
sleep 5
screen="$(tmux capture-pane -pt rc -S -30 2>/dev/null || true)"
if ! tmux has-session -t rc 2>/dev/null || grep -qiE "not logged in|please run /login|did not start|not trusted" <<<"$screen"; then
  echo "ОШИБКА: Remote Control не поднялся. Экран:"; printf '%s\n' "$screen" | tail -12
  echo "Частые причины: сервер не вошёл в Claude по подписке (login-start), версия Claude Code старая."
  exit 1
fi
echo "REMOTE CONTROL РАБОТАЕТ: сессия «Мой сервер» (служба поднимет её сама). Найди её в приложении Claude, вкладка Code, или на claude.ai/code."
