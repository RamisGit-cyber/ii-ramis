#!/usr/bin/env bash
# Выполняется НА сервере под ai (srv.sh browser): службы окна браузера. Окно открывается ТОЛЬКО по адресу Tailscale, с паролем.
# Управление Chrome (порт 9222) слушает только сам сервер; ИИ работает с ним через Playwright MCP.
set -euo pipefail
export PATH="$HOME/.local/bin:$PATH" XDG_RUNTIME_DIR="/run/user/$(id -u)"
tsip="$(tailscale ip -4 2>/dev/null | head -1 || true)"
[ -n "$tsip" ] || { echo "ЖДЁТ: сначала Tailscale (srv.sh tailscale): окно браузера открывается только через него"; exit 2; }
mkdir -p "$HOME/.vnc" "$HOME/chrome-profile" "$HOME/.config/systemd/user"
newpass=""
if [ ! -s "$HOME/.vnc/passwd" ]; then
  newpass="$(LC_ALL=C tr -dc 'A-Za-z0-9' </dev/urandom 2>/dev/null | head -c 8 || true)"
  x11vnc -storepasswd "$newpass" "$HOME/.vnc/passwd" >/dev/null 2>&1
  chmod 600 "$HOME/.vnc/passwd"
fi
u="$HOME/.config/systemd/user"
cat > "$u/srv-xvfb.service" <<'UNIT'
[Unit]
Description=Виртуальный экран сервера
[Service]
ExecStart=/usr/bin/Xvfb :99 -screen 0 1366x768x24
Restart=always
[Install]
WantedBy=default.target
UNIT
cat > "$u/srv-chrome.service" <<'UNIT'
[Unit]
Description=Chrome сервера
After=srv-xvfb.service
Requires=srv-xvfb.service
[Service]
Environment=DISPLAY=:99
ExecStart=/usr/bin/google-chrome-stable --user-data-dir=%h/chrome-profile --remote-debugging-port=9222 --remote-debugging-address=127.0.0.1 --no-first-run --no-default-browser-check --window-position=0,0 --window-size=1366,768
Restart=always
RestartSec=5
[Install]
WantedBy=default.target
UNIT
cat > "$u/srv-vnc.service" <<'UNIT'
[Unit]
Description=VNC экрана сервера (только внутри сервера)
After=srv-xvfb.service
Requires=srv-xvfb.service
[Service]
ExecStart=/usr/bin/x11vnc -display :99 -rfbauth %h/.vnc/passwd -localhost -forever -shared -noxdamage
Restart=always
[Install]
WantedBy=default.target
UNIT
cat > "$u/srv-novnc.service" <<UNIT
[Unit]
Description=Окно браузера сервера, только по адресу Tailscale
After=srv-vnc.service
[Service]
ExecStart=/usr/bin/websockify --web /usr/share/novnc $tsip:6080 127.0.0.1:5900
Restart=always
RestartSec=10
[Install]
WantedBy=default.target
UNIT
systemctl --user daemon-reload
systemctl --user enable --now srv-xvfb srv-chrome srv-vnc srv-novnc >/dev/null 2>&1
# ИИ управляет этим Chrome через Playwright MCP (версия закреплена, как в наборе урока 4)
if ! claude mcp list </dev/null 2>/dev/null | grep -q '^playwright'; then
  claude mcp add -s user playwright -- npx -y @playwright/mcp@0.0.86 --cdp-endpoint http://127.0.0.1:9222 </dev/null >/dev/null 2>&1 || true
fi
sleep 5
for s in srv-xvfb srv-chrome srv-vnc srv-novnc; do
  systemctl --user is-active --quiet "$s" || { echo "ОШИБКА: служба $s не запустилась:"; systemctl --user status "$s" --no-pager 2>&1 | tail -6; exit 1; }
done
echo "ОКНО БРАУЗЕРА: http://$tsip:6080/vnc.html (открывается только с устройств в твоём Tailscale)"
if [ -n "$newpass" ]; then echo "ПАРОЛЬ ОКНА (покажи только ученику, в группу не пересылай): $newpass"; else echo "Пароль окна задан раньше (файл ~/.vnc/passwd на сервере)."; fi
