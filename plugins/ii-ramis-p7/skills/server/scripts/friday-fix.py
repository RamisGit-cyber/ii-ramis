#!/usr/bin/env python3
"""Правки настроек «Пятницы» ученика. Каждая правка: копия файла .bak-ДАТА, потом изменение; повтор ничего не дублирует.
Запуск на сервере под ai:  friday-fix.py [--home ДИР] <команда>
  reactions                    включить реакцию 👀 (ackReaction) в access.json; остальное в файле не трогает
  set-env <путь> <ИМЯ>         значение из stdin в файл настроек (только из белого списка путей), права 600
  unset-env <путь> <ИМЯ>       убрать строку ИМЯ из файла настроек
  skills-extract               tar со СТОРОННИМИ навыками из stdin в ~/.claude/skills: только то, чего там физически нет
  install-script <имя>         положить команду (transcribe-voice) в ~/.local/bin, если там ещё ничего нет
Секреты не печатаются."""
import argparse
import io
import json
import os
import re
import shutil
import sys
import tarfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import friday_common as common  # noqa: E402

ENV_TARGETS = {
    ".config/env/openai.env": {"OPENAI_API_KEY"},
    ".config/telegram-bot-api/env": {"TELEGRAM_API_ID", "TELEGRAM_API_HASH"},
    ".claude/channels/telegram/.env": {"TELEGRAM_API_ROOT", "TELEGRAM_BOT_TOKEN"},
}
VALUE_RULES = {
    "OPENAI_API_KEY": re.compile(r"^sk-[A-Za-z0-9_-]{20,200}$"),
    "TELEGRAM_API_ID": re.compile(r"^[0-9]{4,12}$"),
    "TELEGRAM_API_HASH": re.compile(r"^[a-f0-9]{32}$"),
    "TELEGRAM_BOT_TOKEN": re.compile(r"^[0-9]{6,12}:[A-Za-z0-9_-]{30,}$"),
    "TELEGRAM_API_ROOT": re.compile(r"^" + re.escape(common.LOCAL_API_ROOT) + r"$"),
}
INSTALLABLE = {"transcribe-voice": "transcribe-voice.py"}
MAX_SKILL_BYTES = 200 * 1024 * 1024


def cmd_reactions(home):
    path = os.path.join(common.channel_dir(home), "access.json")
    if not os.path.isfile(path):
        print("Бот ещё не подружен с хозяином: настройки реакции появятся после этого (tg-pair).")
        return 3
    try:
        with open(path, encoding="utf-8") as handle:
            access = json.load(handle)
    except (OSError, ValueError):
        print("Файл доступа бота повреждён, не трогаю.")
        return 1
    ack = access.get("ackReaction")
    if ack == "":
        print("Реакция выключена вами самими, не трогаю.")
        return 0
    if ack is not None and common.reaction_is_valid(ack):
        print(f"Реакция {ack} уже включена, ничего не менял.")
        return 0
    backup = common.backup_file(path)
    updated = dict(access)
    updated["ackReaction"] = common.DEFAULT_REACTION
    common.atomic_write(path, json.dumps(updated, ensure_ascii=False, indent=2), 0o600)
    print(f"Включил реакцию {common.DEFAULT_REACTION} на каждое сообщение. Копия прежних настроек: {os.path.basename(backup)}. Перезапуск бота не нужен.")
    return 0


def env_path(home, rel):
    if rel not in ENV_TARGETS:
        print("Такой файл настроек менять нельзя.", file=sys.stderr)
        return None
    return os.path.join(home, rel)


def cmd_set_env(home, rel, name):
    path = env_path(home, rel)
    if path is None or name not in ENV_TARGETS[rel]:
        print("Такое значение сюда записывать нельзя.", file=sys.stderr)
        return 2
    value = sys.stdin.read().strip()
    if not VALUE_RULES[name].fullmatch(value):
        print(f"Значение для {name} выглядит неправильно, не записываю.", file=sys.stderr)
        return 2
    current = common.read_env_file(path)
    if current.get(name) == value:
        os.chmod(path, 0o600)
        os.chmod(os.path.dirname(path), 0o700)
        print(f"{name} уже записан, ничего не менял.")
        return 0
    try:
        with open(path, encoding="utf-8") as handle:
            lines = handle.read().split("\n")
    except FileNotFoundError:
        lines = []
    backup = common.backup_file(path)
    lines = [line for line in lines if not line.startswith(name + "=") and line != ""]
    lines.append(f"{name}={value}")
    os.makedirs(os.path.dirname(path), mode=0o700, exist_ok=True)
    common.atomic_write(path, "\n".join(lines) + "\n", 0o600)
    print(f"{name} записан." + (f" Копия прежнего файла: {os.path.basename(backup)}." if backup else ""))
    return 0


def cmd_unset_env(home, rel, name):
    path = env_path(home, rel)
    if path is None or name not in ENV_TARGETS[rel]:
        return 2
    if name not in common.read_env_file(path):
        print(f"{name} и так не задан, ничего не менял.")
        return 0
    with open(path, encoding="utf-8") as handle:
        lines = handle.read().split("\n")
    backup = common.backup_file(path)
    kept = [line for line in lines if not line.startswith(name + "=") and line != ""]
    common.atomic_write(path, ("\n".join(kept) + "\n") if kept else "", 0o600)
    print(f"{name} убран. Копия прежнего файла: {os.path.basename(backup)}.")
    return 0


def safe_member(member):
    parts = member.name.split("/")
    if member.name.startswith("/") or ".." in parts or not common.SKILL_NAME.match(parts[0]):
        return False
    if not (member.isfile() or member.isdir()):
        return False  # ни ссылок, ни устройств
    return not any(common.SECRET_FILE_NAMES.search(part) for part in parts)


def cmd_skills_extract(home):
    root = common.skills_root(home)
    os.makedirs(root, exist_ok=True)
    existing = set(os.listdir(root)) | set(common.list_skill_dirs(home))
    data = sys.stdin.buffer.read(MAX_SKILL_BYTES + 1)
    if len(data) > MAX_SKILL_BYTES:
        print("Архив навыков слишком большой, ничего не записал.", file=sys.stderr)
        return 1
    added, skipped = [], []
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:") as archive:
        members = archive.getmembers()
        if sum(m.size for m in members if m.isfile()) > MAX_SKILL_BYTES:
            print("Навыки слишком большие, ничего не записал.", file=sys.stderr)
            return 1
        for name in sorted({m.name.split("/")[0] for m in members if m.name.split("/")[0] not in ("", ".")}):
            if name in existing:
                skipped.append(name)
        for member in members:
            top = member.name.split("/")[0]
            if top in existing or not safe_member(member):
                continue
            target = os.path.join(root, member.name)
            if member.isdir():
                os.makedirs(target, exist_ok=True)
                continue
            os.makedirs(os.path.dirname(target), exist_ok=True)
            source = archive.extractfile(member)
            fd = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o644)
            with os.fdopen(fd, "wb") as handle:
                shutil.copyfileobj(source, handle)
            if top not in added:
                added.append(top)
    print("Добавил навыки: " + (", ".join(added) if added else "ничего") + ".")
    if skipped:
        print("Уже стоят, не трогал: " + ", ".join(skipped) + ".")
    return 0


def cmd_install_script(home, name):
    if name not in INSTALLABLE:
        return 2
    source = os.path.join(os.path.dirname(os.path.abspath(__file__)), INSTALLABLE[name])
    target = os.path.join(home, ".local", "bin", name)
    if os.path.exists(target):
        with open(source, "rb") as a, open(target, "rb") as b:
            same = a.read() == b.read()
        print(f"Команда {name} уже есть" + ("" if same else " в вашей версии, не трогаю") + ".")
        return 0
    os.makedirs(os.path.dirname(target), exist_ok=True)
    shutil.copyfile(source, target)
    os.chmod(target, 0o755)
    print(f"Команда {name} установлена.")
    return 0


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--home")
    parser.add_argument("command")
    parser.add_argument("rest", nargs="*")
    args = parser.parse_args()
    home = common.home_dir(args.home)
    if args.command == "reactions":
        return cmd_reactions(home)
    if args.command == "set-env" and len(args.rest) == 2:
        return cmd_set_env(home, *args.rest)
    if args.command == "unset-env" and len(args.rest) == 2:
        return cmd_unset_env(home, *args.rest)
    if args.command == "skills-extract":
        return cmd_skills_extract(home)
    if args.command == "install-script" and len(args.rest) == 1:
        return cmd_install_script(home, args.rest[0])
    parser.error("неизвестная команда")
    return 2


if __name__ == "__main__":
    sys.exit(main())
