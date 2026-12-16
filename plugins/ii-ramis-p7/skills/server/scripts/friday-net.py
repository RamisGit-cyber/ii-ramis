#!/usr/bin/env python3
"""Обращения к Telegram от имени бота ученика. Токен читается из файла настроек бота в память, не печатается,
из текстов ошибок вырезается. Запуск на сервере под ai:  friday-net.py [--home ДИР] <команда>
  react-test      отправить хозяину «проверка реакций» и поставить на это сообщение 👀; пишет, получилось ли
  logout-cloud    выйти ботом из обычного Telegram (нужно один раз перед переходом на свой сервер; потом 10 минут нельзя вернуться)
  local-getme     спросить свой сервер Telegram, видит ли он бота
  logout-local    выйти ботом со своего сервера (для возврата на обычный Telegram)
Адреса в тестах можно подменить только при II_RAMIS_TEST=1."""
import argparse
import json
import os
import sys
import http.client
import re
import urllib.error
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import friday_common as common  # noqa: E402

CLOUD = "https://api.telegram.org"
TIMEOUT = 20


def endpoints():
    cloud, local = CLOUD, common.LOCAL_API_ROOT
    if os.environ.get("II_RAMIS_TEST") == "1":
        for name in ("FRIDAY_TG_CLOUD", "FRIDAY_TG_LOCAL"):
            value = os.environ.get(name, "")
            if value.startswith("http://127.0.0.1:"):   # только свой компьютер, токен наружу не уйдёт
                if name == "FRIDAY_TG_CLOUD":
                    cloud = value
                else:
                    local = value
    return cloud, local


def call(root, token, method, payload=None):
    """Возвращает (ok, ответ-словарь или текст ошибки без секретов)."""
    if not re.fullmatch(r"[0-9]{6,12}:[A-Za-z0-9_-]{30,}", token):
        return False, {"description": "токен бота выглядит неправильно"}
    data = json.dumps(payload or {}).encode("utf-8")
    request = urllib.request.Request(f"{root}/bot{token}/{method}", data=data, headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT) as response:
            body = json.load(response)
        return bool(body.get("ok")), body
    except urllib.error.HTTPError as error:
        try:
            body = json.load(error)
            return False, body
        except (ValueError, OSError):
            return False, {"description": f"HTTP {error.code}"}
    except (urllib.error.URLError, http.client.HTTPException, OSError, ValueError) as error:
        return False, {"description": common.scrub(str(getattr(error, "reason", error)), [token])}


def describe(body, token):
    return common.scrub(str(body.get("description", "неизвестная ошибка")), [token])


def load(home):
    state = common.channel_dir(home)
    token = common.read_env_file(os.path.join(state, ".env")).get("TELEGRAM_BOT_TOKEN", "")
    owner = None
    try:
        with open(os.path.join(state, "access.json"), encoding="utf-8") as handle:
            allow = json.load(handle).get("allowFrom") or []
        owner = str(allow[0]) if allow else None
    except (OSError, ValueError, IndexError):
        pass
    return token, owner


def cmd_react_test(home):
    token, owner = load(home)
    if not token or not owner:
        print("Нет токена бота или хозяин ещё не подружен с ботом.")
        return 3
    env = common.read_env_file(os.path.join(common.channel_dir(home), ".env"))
    cloud, local = endpoints()
    root = local if env.get("TELEGRAM_API_ROOT") else cloud
    ok, body = call(root, token, "sendMessage", {"chat_id": owner, "text": "Проверка реакций от ИИ Рамис: сейчас на это сообщение должен появиться значок 👀"})
    if not ok:
        print("Сообщение не отправилось: " + describe(body, token))
        return 1
    message_id = body["result"]["message_id"]
    ok, body = call(root, token, "setMessageReaction", {"chat_id": owner, "message_id": message_id,
                                                         "reaction": [{"type": "emoji", "emoji": common.DEFAULT_REACTION}]})
    if ok:
        print("Реакция 👀 поставилась на тестовое сообщение: Telegram её принимает.")
        return 0
    print("Telegram отказал в реакции: " + describe(body, token))
    return 1


def cmd_logout(home, which):
    token, _ = load(home)
    if not token:
        print("Нет токена бота.")
        return 3
    cloud, local = endpoints()
    ok, body = call(cloud if which == "cloud" else local, token, "logOut")
    print("Бот вышел из " + ("обычного Telegram" if which == "cloud" else "своего сервера Telegram") + "." if ok else "Выйти не получилось: " + describe(body, token))
    return 0 if ok else 1


def cmd_local_getme(home):
    token, _ = load(home)
    if not token:
        print("Нет токена бота.")
        return 3
    _, local = endpoints()
    ok, body = call(local, token, "getMe")
    print("Свой сервер Telegram видит бота." if ok else "Свой сервер Telegram бота не видит: " + describe(body, token))
    return 0 if ok else 1


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--home")
    parser.add_argument("command", choices=["react-test", "logout-cloud", "logout-local", "local-getme"])
    args = parser.parse_args()
    home = common.home_dir(args.home)
    if args.command == "react-test":
        return cmd_react_test(home)
    if args.command == "local-getme":
        return cmd_local_getme(home)
    return cmd_logout(home, "cloud" if args.command == "logout-cloud" else "local")


if __name__ == "__main__":
    sys.exit(main())
