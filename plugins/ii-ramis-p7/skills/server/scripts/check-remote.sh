#!/usr/bin/env bash
# Выполняется НА сервере под ai (srv.sh check): только читает. Каждая строка «ok|что» или «нет|что».
export PATH="$HOME/.local/bin:$HOME/.bun/bin:$PATH" XDG_RUNTIME_DIR="/run/user/$(id -u)"
line() { if [ "$1" = ok ]; then echo "ok|$2"; else echo "нет|$2"; fi; }
plugins="$(claude plugin list </dev/null 2>/dev/null || true)"
if command -v claude >/dev/null && timeout 90 claude -p "ответь одним словом: ок" </dev/null 2>/dev/null | grep -qiwE "ок|ok"; then line ok "Claude Code на сервере, вошёл в аккаунт"; else line нет "Claude Code на сервере: вход в аккаунт (login-start)"; fi
if grep -q "telegram@claude-plugins-official" <<<"$plugins" && [ -s "$HOME/.claude/channels/telegram/.env" ]; then line ok "Связь с Telegram: плагин и токен бота на месте"; else line нет "Связь с Telegram: плагин или токен бота (tg-token)"; fi
if tmux has-session -t bot 2>/dev/null; then line ok "Бот запущен (сам поднимается после перезагрузки)"; else line нет "Бот не запущен (tg-start)"; fi
if python3 -c "import json,os,sys; a=json.load(open(os.path.expanduser('~/.claude/channels/telegram/access.json'))); sys.exit(0 if a.get('allowFrom') else 1)" 2>/dev/null; then line ok "Бот отвечает только хозяину"; else line нет "Бот ещё не подружен с хозяином (tg-pair)"; fi
if [ -n "$(find "$HOME/Мозг" -type f 2>/dev/null | head -1)" ]; then line ok "Второй мозг на месте (~/Мозг), скиллов: $(ls "$HOME/.claude/skills" 2>/dev/null | wc -l | tr -d ' ')"; else line нет "Второй мозг не перенесён (push)"; fi
if grep -q "ii-ramis:server-rules" "$HOME/.claude/CLAUDE.md" 2>/dev/null && [ -d "$HOME/Мозг/Заметки" ] && systemctl --user is-enabled --quiet daily-restart.timer 2>/dev/null; then line ok "Память: правила и заметки на месте, ночной перезапуск включён"; else line нет "Память: правила, папка заметок или ночной перезапуск (rules / setup)"; fi
if grep -q "ii-ramis-p7@ii-ramis-p7" <<<"$plugins"; then line ok "Плагин ИИ Рамис на сервере: $(grep -A3 'ii-ramis-p7@ii-ramis-p7' <<<"$plugins" | grep -i version | head -1 | tr -d ' ')"; else line нет "Плагин ИИ Рамис на сервере (setup)"; fi
if tmux has-session -t rc 2>/dev/null; then line ok "Remote Control включён (сессия «Мой сервер»)"; else line нет "Remote Control (rc)"; fi
if command -v tailscale >/dev/null && [ -n "$(tailscale ip -4 2>/dev/null | head -1)" ]; then line ok "Tailscale: сервер в сети, адрес $(tailscale ip -4 | head -1)"; else line нет "Tailscale (tailscale)"; fi
if systemctl --user is-active --quiet srv-chrome srv-novnc 2>/dev/null; then line ok "Браузер на сервере работает"; else line нет "Браузер на сервере (browser)"; fi
exit 0
