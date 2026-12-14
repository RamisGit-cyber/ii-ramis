#!/usr/bin/env bash
# Выполняется НА сервере под root (srv.sh tailscale): ставит Tailscale и печатает ссылку входа. Можно запускать повторно.
# Закрытая сеть из устройств ученика: фаервол пускает трафик из сети Tailscale, остальные порты закрыты как раньше.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
if ! command -v tailscale >/dev/null; then
  echo "==> Ставлю Tailscale (официальный установщик)"
  installer="$(mktemp)"
  curl -fsSL -o "$installer" https://tailscale.com/install.sh
  bash "$installer" </dev/null >/dev/null 2>&1
  rm -f "$installer"
fi
command -v tailscale >/dev/null || { echo "ОШИБКА: Tailscale не поставился, запусти ещё раз"; exit 1; }
systemctl enable --now tailscaled >/dev/null 2>&1 || true
ufw allow in on tailscale0 to any port 6080 proto tcp >/dev/null 2>&1 || true
if [ -n "$(tailscale ip -4 2>/dev/null | head -1)" ]; then
  echo "УЖЕ В СЕТИ: адрес сервера $(tailscale ip -4 | head -1)"; exit 0
fi
log=/run/ii-tailscale-up.log
: > "$log"
nohup timeout 900 tailscale up --accept-dns=false >"$log" 2>&1 </dev/null &
url=""
for _ in $(seq 1 15); do
  url="$(grep -oE 'https://login\.tailscale\.com/[^[:space:]]+' "$log" | head -1 || true)"
  [ -n "$url" ] && break
  sleep 2
done
if [ -n "$url" ]; then echo "ССЫЛКА ВХОДА В TAILSCALE: $url"
else echo "Ссылка не появилась:"; tail -5 "$log"; fi
