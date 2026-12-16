#!/usr/bin/env python3
"""Диагностика «Пятницы» ученика. ТОЛЬКО ЧИТАЕТ, ничего не меняет.
Запуск на сервере под ai:  friday-check.py [--home ДИР] [--laptop-skills ФАЙЛ|-] [--no-system]
Запуск на ноутбуке:        friday-check.py --list-skills   (печатает JSON {имя: отпечаток} навыков ноутбука)
Строки ответа: «статус|код|текст», статус: ok | нет | сломано | инфо.
Правило набора: навык считается «стоящим», если папка с таким именем есть. Другая версия или правки ученика не значат «нет»."""
import argparse
import json
import os
import shutil
import socket
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import friday_common as common  # noqa: E402

RULES_VERSION = "9"
PATCH_MARK = "[local-bot-api patch]"
KNOWN_PLUGINS = ("telegram@claude-plugins-official", "ii-ramis-p7@ii-ramis-p7")


def emit(status, code, text):
    print(f"{status}|{code}|{text}")


def run(cmd, timeout=20):
    try:
        done = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, stdin=subprocess.DEVNULL)
        return done.returncode, done.stdout
    except (OSError, subprocess.SubprocessError):
        return 1, ""


def load_json(path):
    try:
        with open(path, encoding="utf-8") as handle:
            return json.load(handle)
    except FileNotFoundError:
        return None
    except (OSError, ValueError):
        return "broken"


def check_access(home):
    access = load_json(os.path.join(common.channel_dir(home), "access.json"))
    if access is None:
        emit("нет", "access", "бот ещё не подружен с хозяином (файла доступа нет)")
        return None
    if access == "broken" or not isinstance(access, dict):
        emit("сломано", "access", "файл доступа бота повреждён")
        return None
    if access.get("allowFrom") and access.get("dmPolicy") == "allowlist":
        emit("ok", "access", "бот отвечает только хозяину")
    else:
        emit("нет", "access", "бот не привязан к хозяину или открыт для чужих")
    return access


def check_reactions(access):
    if access is None:
        return
    ack = access.get("ackReaction")
    if ack == "":
        emit("инфо", "react", "реакция на сообщения выключена вами самими: не трогаю")
    elif ack is None:
        emit("сломано", "react", "реакция на сообщения не включена: в настройках бота нет ackReaction, плагин сам её не ставит")
    elif not common.reaction_is_valid(ack):
        emit("сломано", "react", "в настройках реакции указан значок, который Telegram не принимает ботам; ошибка при этом молчаливая")
    else:
        emit("ok", "react", f"реакция {ack} на каждое сообщение включена")


def check_rules(home):
    try:
        with open(os.path.join(home, ".claude", "CLAUDE.md"), encoding="utf-8") as handle:
            text = handle.read()
    except OSError:
        text = ""
    start, end = "<!-- ii-ramis:server-rules -->", "<!-- /ii-ramis:server-rules -->"
    if start not in text or end not in text:
        emit("нет", "rules", "правила общения бота в Telegram не записаны")
        return
    block = text.split(start, 1)[1].split(end, 1)[0]
    if f"Версия правил: {RULES_VERSION}" in block:
        emit("ok", "rules", "правила общения бота свежие (реакции, голосовые, фоновые помощники)")
    else:
        emit("нет", "rules", "правила общения бота старые (нет про реакции, голосовые и фоновые помощники); обновится только блок ИИ Рамис, ваши строки останутся")


def patched_everywhere(home):
    files = []
    base = os.path.join(home, ".claude", "plugins")
    for folder, dirs, names in os.walk(base):
        dirs[:] = [d for d in dirs if d != "node_modules"]
        if "telegram" in folder and "server.ts" in names:
            files.append(os.path.join(folder, "server.ts"))
    if not files:
        return None
    for path in files:
        try:
            with open(path, encoding="utf-8") as handle:
                if PATCH_MARK not in handle.read():
                    return False
        except OSError:
            return False
    return True


def port_open(port):
    try:
        with socket.create_connection(("127.0.0.1", port), timeout=2):
            return True
    except OSError:
        return False


def check_bot_api(home, system):
    binary = os.path.join(home, "opt", "telegram-bot-api", "bin", "telegram-bot-api")
    env = common.read_env_file(os.path.join(common.channel_dir(home), ".env"))
    root = env.get("TELEGRAM_API_ROOT", "")
    keys = common.read_env_file(os.path.join(home, ".config", "telegram-bot-api", "env"))
    has_binary = os.path.isfile(binary) and os.access(binary, os.X_OK)
    emit("ok" if has_binary else "нет", "botapi-build", "свой сервер Telegram собран" if has_binary else "свой сервер Telegram (для файлов до 2 ГБ) не собран")
    has_keys = bool(keys.get("TELEGRAM_API_ID")) and bool(keys.get("TELEGRAM_API_HASH"))
    emit("ok" if has_keys else "нет", "botapi-keys", "ключи вашего аккаунта Telegram для него сохранены" if has_keys else "ключи api_id и api_hash с my.telegram.org не сохранены")
    patched = patched_everywhere(home)
    if patched is None:
        emit("нет", "botapi-plugin", "плагин Telegram не найден")
    elif patched:
        emit("ok", "botapi-plugin", "плагин Telegram умеет принимать файлы до 2 ГБ")
    else:
        emit("нет", "botapi-plugin", "плагин Telegram ещё не научен принимать файлы больше 20 МБ")
    port = int(os.environ.get("FRIDAY_BOTAPI_PORT", "8081")) if os.environ.get("II_RAMIS_TEST") == "1" else 8081   # порт меняется только в тестах
    up = port_open(port)
    if system:
        code, out = run(["systemctl", "--user", "is-active", "telegram-bot-api"])
        service_on = out.strip() == "active"
    else:
        service_on = up
    if root and root != common.LOCAL_API_ROOT:
        emit("сломано", "botapi-switch", "бот смотрит на чужой адрес Telegram, а не на свой сервер на этом компьютере")
    elif root and not (service_on and up):
        emit("сломано", "botapi-switch", "бот переключён на свой сервер Telegram, а он не работает: бот будет молчать")
    elif root:
        emit("ok", "botapi-switch", "бот работает через свой сервер Telegram, файлы до 2 ГБ")
    else:
        emit("нет", "botapi-switch", "бот работает через обычный Telegram: файлы только до 20 МБ")


def check_voice(home):
    tool = os.path.join(home, ".local", "bin", "transcribe-voice")
    has_tool = os.path.isfile(tool) and os.access(tool, os.X_OK)
    emit("ok" if has_tool else "нет", "voice-tool", "команда расшифровки голосовых есть" if has_tool else "команды расшифровки голосовых нет")
    key_path = os.path.join(home, ".config", "env", "openai.env")
    key = common.read_env_file(key_path).get("OPENAI_API_KEY", "")
    if key:
        mode = os.stat(key_path).st_mode & 0o077
        if mode:
            emit("сломано", "voice-key", "файл с вашим ключом OpenAI открыт для других пользователей сервера")
        else:
            emit("ok", "voice-key", "ваш ключ OpenAI для голосовых сохранён")
    else:
        emit("нет", "voice-key", "ключа OpenAI для облачной расшифровки нет")
    model = os.path.join(home, "whisper-models", "ggml-large-v3-turbo-q5_0.bin")
    cli = os.path.join(home, ".local", "bin", "whisper-cli")
    local_ok = os.path.isfile(cli) and os.path.isfile(model) and os.path.getsize(model) > 100_000_000
    emit("ok" if local_ok else "нет", "voice-local", "бесплатная расшифровка на самом сервере стоит" if local_ok else "бесплатной расшифровки на самом сервере нет")
    if key or local_ok:
        emit("ok" if has_tool else "нет", "voice", "голосовые расшифровываются" if has_tool else "способ расшифровки есть, но нет команды")
    else:
        emit("нет", "voice", "голосовые расшифровать нечем: нужен ключ OpenAI или бесплатная расшифровка на сервере")


def check_power(home):
    ram_gb = disk_gb = 0.0
    try:
        with open("/proc/meminfo", encoding="utf-8") as handle:
            for line in handle:
                if line.startswith("MemTotal:"):
                    ram_gb = int(line.split()[1]) / 1024 / 1024
    except (OSError, ValueError, IndexError):
        pass
    try:
        disk_gb = shutil.disk_usage(home).free / 1024**3
    except OSError:
        pass
    cores = os.cpu_count() or 1
    good = ram_gb >= 6 and disk_gb >= 6 and cores >= 2
    emit("ok" if good else "нет", "power", f"сервер потянет сборку и бесплатную расшифровку: память {ram_gb:.0f} ГБ, свободно {disk_gb:.0f} ГБ, ядер {cores}" if good
         else f"серверу может не хватить сил для сборки: память {ram_gb:.0f} ГБ, свободно {disk_gb:.0f} ГБ, ядер {cores}")


def check_skills(home, laptop):
    if not isinstance(laptop, dict):
        return
    server = common.list_skill_dirs(home)
    missing = [name for name in sorted(laptop) if name not in server]
    own = [name for name in sorted(laptop) if name in server and common.tree_hash(server[name]) != laptop[name]]
    for name in missing:
        emit("нет", f"skill:{name}", f"навыка {name} на сервере физически нет (на ноутбуке есть)")
    if own:
        emit("инфо", "skills-own", "на сервере своя версия навыков, не трогаю: " + ", ".join(own))
    standing = len(laptop) - len(missing)
    emit("ok", "skills", f"навыков ноутбука уже стоит на сервере: {standing} из {len(laptop)}")


def check_plugins(system):
    if not system:
        return
    code, out = run(["claude", "plugin", "list", "--json"], timeout=40)
    ids = set()
    try:
        data = json.loads(out)
        entries = data if isinstance(data, list) else data.get("plugins", [])
        ids = {str(item.get("id", "")).split("@v")[0] for item in entries if isinstance(item, dict)}
    except (ValueError, AttributeError):
        pass
    if code != 0 and not ids:
        emit("инфо", "plugins", "список плагинов прочитать не удалось")
        return
    for plugin in KNOWN_PLUGINS:
        stands = any(item == plugin or item.startswith(plugin + "@") for item in ids)
        emit("ok" if stands else "нет", f"plugin:{plugin}", f"плагин {plugin} " + ("стоит" if stands else "не стоит"))


def check_bot(system):
    if not system:
        return
    code, _ = run(["tmux", "has-session", "-t", "bot"])
    emit("ok" if code == 0 else "нет", "bot", "бот запущен" if code == 0 else "бот не запущен")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--home")
    parser.add_argument("--laptop-skills")
    parser.add_argument("--list-skills", action="store_true")
    parser.add_argument("--no-system", action="store_true")
    args = parser.parse_args()
    home = common.home_dir(args.home)
    if args.list_skills:
        found = common.list_skill_dirs(home)
        print(json.dumps({name: common.tree_hash(path) for name, path in found.items()}, ensure_ascii=False))
        return 0
    system = not args.no_system
    laptop = None
    if args.laptop_skills:
        raw = sys.stdin.read() if args.laptop_skills == "-" else open(args.laptop_skills, encoding="utf-8").read()
        try:
            laptop = json.loads(raw)
        except ValueError:
            emit("инфо", "skills", "список навыков ноутбука не прочитался")
    check_bot(system)
    access = check_access(home)
    check_reactions(access)
    check_rules(home)
    check_bot_api(home, system)
    check_voice(home)
    check_power(home)
    check_skills(home, laptop)
    check_plugins(system)
    return 0


if __name__ == "__main__":
    sys.exit(main())
