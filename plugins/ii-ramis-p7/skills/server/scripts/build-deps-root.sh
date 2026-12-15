#!/usr/bin/env bash
# Выполняется НА сервере под root (srv.sh build-deps): программы для сборки своего сервера Telegram и бесплатной расшифровки.
# Только пакеты из системного каталога Ubuntu. Можно запускать повторно.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
apt-get -o DPkg::Lock::Timeout=120 update -qq </dev/null
apt-get -o DPkg::Lock::Timeout=120 install -y -qq make git cmake g++ gperf zlib1g-dev libssl-dev ffmpeg </dev/null >/dev/null
echo "ГОТОВО (root): программы для сборки стоят"
