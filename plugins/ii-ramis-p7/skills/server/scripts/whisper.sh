#!/usr/bin/env bash
# Выполняется НА сервере под ai (srv.sh voice-local*). Бесплатная расшифровка голосовых на самом сервере (whisper.cpp).
#   whisper.sh build    сборка программы и скачивание модели (~570 МБ) в фоне
#   whisper.sh status   идёт / готово / не вышло
# whisper.cpp взят на закреплённом теге, модель сверяется по SHA-256. Всё ставится в папки ученика, без прав администратора.
set -euo pipefail
export XDG_RUNTIME_DIR="/run/user/$(id -u)"
export PATH="$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin"
REPO="https://github.com/ggml-org/whisper.cpp"
SHA="48f628a84833905ee4a0658ee6d4a5c915ce1997"   # тег v1.8.7, проверено 15.12.2026
MODEL_URL="https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin"
MODEL_SHA256="394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2"
WORK="$HOME/build/whisper.cpp"
STATUS="$HOME/build/whisper.status"
LOG="$HOME/build/whisper.log"
MODEL="$HOME/whisper-models/ggml-large-v3-turbo-q5_0.bin"

case "${1:-}" in
  build)
    if [ -x "$HOME/.local/bin/whisper-cli" ] && [ -f "$MODEL" ]; then echo "уже стоит"; exit 0; fi
    if [ "$(cat "$STATUS" 2>/dev/null || true)" = running ] && systemctl --user is-active --quiet whisper-build.service 2>/dev/null; then echo "сборка уже идёт"; exit 0; fi
    avail_mb="$(awk '/MemAvailable/{print int($2/1024)}' /proc/meminfo)"
    free_mb="$(df -Pm "$HOME" | awk 'NR==2{print $4}')"
    [ "$avail_mb" -ge 3000 ] || { echo "ОШИБКА: мало свободной памяти ($avail_mb МБ)"; exit 1; }
    [ "$free_mb" -ge 4000 ] || { echo "ОШИБКА: мало места на диске ($free_mb МБ)"; exit 1; }
    mkdir -p "$HOME/build" "$HOME/whisper-models" "$HOME/.local/bin"
    cat > "$HOME/build/whisper-run.sh" <<'RUN'
#!/usr/bin/env bash
set -euo pipefail
REPO="$1"; SHA="$2"; WORK="$3"; STATUS="$4"; MODEL_URL="$5"; MODEL_SHA256="$6"; MODEL="$7"
echo running > "$STATUS"
trap 'echo failed > "$STATUS"' ERR
if [ ! -x "$HOME/.local/bin/whisper-cli" ]; then
  rm -rf -- "$WORK"
  git clone -q "$REPO" "$WORK"
  git -C "$WORK" checkout -q "$SHA"
  [ "$(git -C "$WORK" rev-parse HEAD)" = "$SHA" ] || { echo "коммит не совпал"; exit 1; }
  cmake -S "$WORK" -B "$WORK/build" -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF
  cmake --build "$WORK/build" -j 2 --config Release --target whisper-cli
  install -m 755 "$WORK/build/bin/whisper-cli" "$HOME/.local/bin/whisper-cli"
  rm -rf -- "$WORK"
fi
if [ ! -f "$MODEL" ]; then
  curl -fL --proto '=https' --retry 3 --connect-timeout 20 -o "$MODEL.part" "$MODEL_URL"
  [ "$(sha256sum "$MODEL.part" | cut -d' ' -f1)" = "$MODEL_SHA256" ] || { rm -f "$MODEL.part"; echo "контрольная сумма модели не совпала"; exit 1; }
  mv "$MODEL.part" "$MODEL"
fi
echo done > "$STATUS"
RUN
    chmod 700 "$HOME/build/whisper-run.sh"
    echo running > "$STATUS"
    systemctl --user reset-failed whisper-build.service 2>/dev/null || true
    systemd-run --user --unit=whisper-build --collect -p MemoryMax=6G -p Nice=15 -p StandardOutput=file:"$LOG" -p StandardError=file:"$LOG" \
      /bin/bash "$HOME/build/whisper-run.sh" "$REPO" "$SHA" "$WORK" "$STATUS" "$MODEL_URL" "$MODEL_SHA256" "$MODEL" >/dev/null
    echo "Сборка запущена в фоне (10–25 минут). Проверяй: whisper.sh status" ;;
  status)
    if [ -x "$HOME/.local/bin/whisper-cli" ] && [ -f "$MODEL" ]; then echo "ГОТОВО: бесплатная расшифровка стоит"; exit 0; fi
    state="$(cat "$STATUS" 2>/dev/null || echo none)"
    case "$state" in
      running) echo "ИДЁТ: сборка ещё работает"; tail -n 2 "$LOG" 2>/dev/null | cut -c1-160 || true ;;
      failed)  echo "НЕ ВЫШЛО: сборка остановилась"; tail -n 8 "$LOG" 2>/dev/null | cut -c1-200 || true ;;
      *)       echo "НЕ ЗАПУСКАЛАСЬ" ;;
    esac ;;
  *) echo "использование: whisper.sh build|status"; exit 2 ;;
esac
