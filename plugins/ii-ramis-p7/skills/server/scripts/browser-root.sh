#!/usr/bin/env bash
# Выполняется НА сервере под root (srv.sh browser): пакеты окна браузера (виртуальный экран, VNC, noVNC) и Google Chrome.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
echo "==> Пакеты окна браузера"
apt-get update -qq </dev/null
apt-get install -y -qq xvfb x11vnc novnc websockify fonts-liberation ca-certificates </dev/null >/dev/null
if ! command -v google-chrome-stable >/dev/null; then
  echo "==> Google Chrome"
  deb="$(mktemp --suffix=.deb)"
  curl -fsSL -o "$deb" https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb
  apt-get install -y -qq "$deb" </dev/null >/dev/null
  rm -f "$deb"
fi
command -v google-chrome-stable >/dev/null || { echo "ОШИБКА: Chrome не поставился"; exit 1; }
echo "ГОТОВО (root): Chrome $(google-chrome-stable --version 2>/dev/null | head -1)"
