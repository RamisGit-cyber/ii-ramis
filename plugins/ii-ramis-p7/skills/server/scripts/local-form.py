"""Локальная форма для ввода значения (токен бота, пароль сервера, пароль окна браузера, ключ OpenAI, ключи my.telegram.org).
Запуск: local-form.py <файл> <вид> <подпись>   вид: token | password | vnc | openai | tgapi
Что делает: поднимает страницу ТОЛЬКО на 127.0.0.1 (случайный порт, одноразовый ключ в адресе), открывает её в браузере.
Ученик вводит значение в поле type=password, оно пишется прямо в <файл> (права 600) и в чат не попадает.
Сервер гаснет после отправки или через 9 минут. Значение не печатается и не логируется.
Коды выхода: 0 сохранено, 2 неверные аргументы, 3 не удалось поднять страницу или открыть браузер, 4 время вышло."""
import html
import http.server
import os
import re
import secrets
import sys
import threading
import time
import webbrowser
from urllib.parse import parse_qs

TIMEOUT_SECONDS = 540
MAX_BYTES = 4096
RULES = {
    "token": (re.compile(r"^[0-9]{6,12}:[A-Za-z0-9_-]{30,}$"), "Токен выглядит как 123456789:AAH… Скопируй его целиком из BotFather."),
    "vnc": (re.compile(r"^[A-Za-z0-9]{6,8}$"), "Пароль окна: 6–8 букв и цифр, без пробелов."),
    "password": (re.compile(r"^[\x21-\x7e]{6,200}$"), "Пароль без пробелов, не короче 6 знаков."),
    "openai": (re.compile(r"^sk-[A-Za-z0-9_-]{20,200}$"), "Ключ OpenAI начинается с sk-. Скопируй его целиком."),
    "tgapi": (re.compile(r"^[0-9]{4,12}:[a-f0-9]{32}$"), "Впиши api_id, двоеточие и api_hash без пробелов, например 1234567:0123456789abcdef0123456789abcdef"),
}


def page(title, hint, action, csrf, error=""):
    err = f'<p class="err">{html.escape(error)}</p>' if error else ""
    return f"""<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ИИ Рамис</title>
<style>body{{font:18px system-ui,sans-serif;max-width:480px;margin:12vh auto;padding:0 20px;color:#111}}
input{{width:100%;box-sizing:border-box;font-size:18px;padding:12px;margin:12px 0;-webkit-text-security:disc}}
button{{font-size:18px;padding:12px 24px;cursor:pointer}}.err{{color:#b00020}}small{{color:#555}}</style>
<h2>{html.escape(title)}</h2><p>{html.escape(hint)}</p>{err}
<form method="post" action="{action}" autocomplete="off">
<input type="hidden" name="c" value="{csrf}">
<input type="text" name="v" autofocus required autocomplete="off" autocapitalize="off" spellcheck="false" data-lpignore="true">
<button type="submit">Отправить</button></form>
<p><small>Эта страница открыта только на твоём компьютере. Значение попадёт сразу в защищённый файл и не уйдёт в чат.</small></p></html>"""


WRITE_LOCK = threading.Lock()


def make_handler(path, rule, label, key, done):
    pattern, rule_hint = RULES[rule]
    base = "/" + key
    csrf = secrets.token_urlsafe(24)   # лежит только в теле страницы, проверяется на отправке
    served = threading.Event()         # адрес с ключом отдаёт страницу один раз

    class Handler(http.server.BaseHTTPRequestHandler):
        server_version = "form"
        timeout = 15

        def log_message(self, *args):  # ничего не логируем
            return

        def host_ok(self):
            return self.headers.get("Host", "") == f"127.0.0.1:{self.server.server_address[1]}"

        def send_page(self, status, body):
            data = body.encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header("X-Frame-Options", "DENY")
            self.send_header("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'")
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            if self.host_ok() and self.path == base:
                if served.is_set():
                    self.send_page(410, "<!doctype html><meta charset='utf-8'><body style='font:20px system-ui;margin:20vh auto;max-width:420px'><h2>Ссылка уже использована</h2><p>Вернись в Claude и запусти ввод заново.</p>")
                    return
                served.set()
                self.send_page(200, page(label, rule_hint, base + "/send", csrf))
            else:
                self.send_page(404, "<p>Не найдено</p>")

        def do_POST(self):
            if not (self.host_ok() and self.path == base + "/send") or done.is_set():
                self.send_page(404, "<p>Не найдено</p>")
                return
            origin = self.headers.get("Origin")
            if origin != f"http://127.0.0.1:{self.server.server_address[1]}":
                self.send_page(403, "<p>Нельзя</p>")
                return
            try:
                length = int(self.headers.get("Content-Length", "0") or 0)
            except ValueError:
                length = 0
            if length <= 0 or length > MAX_BYTES:
                self.send_page(400, page(label, rule_hint, base + "/send", csrf, "Пустое или слишком длинное значение."))
                return
            body = self.rfile.read(length).decode("utf-8", "replace")
            fields = parse_qs(body, keep_blank_values=True)
            if not secrets.compare_digest(fields.get("c", [""])[0], csrf):
                self.send_page(403, "<p>Нельзя</p>")
                return
            value = fields.get("v", [""])[0].strip()
            if not pattern.fullmatch(value):
                self.send_page(400, page(label, rule_hint, base + "/send", csrf, "Не подходит. " + rule_hint))
                return
            with WRITE_LOCK:
                if done.is_set():
                    self.send_page(404, "<p>Не найдено</p>")
                    return
                flags = os.O_WRONLY | os.O_CREAT | os.O_TRUNC | getattr(os, "O_NOFOLLOW", 0)
                fd = os.open(path, flags, 0o600)
                with os.fdopen(fd, "w", encoding="utf-8") as handle:
                    handle.write(value)
                done.set()
            self.send_page(200, "<!doctype html><meta charset='utf-8'><body style='font:20px system-ui;margin:20vh auto;max-width:420px'><h2>Готово</h2><p>Можно закрыть эту вкладку и вернуться в Claude.</p>")

    return Handler


def main():
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except (AttributeError, ValueError):
            pass
    if len(sys.argv) != 4 or sys.argv[2] not in RULES:
        print("использование: local-form.py <файл> <token|password|vnc|openai|tgapi> <подпись>", file=sys.stderr)
        return 2
    path, rule, label = sys.argv[1], sys.argv[2], sys.argv[3]
    key = secrets.token_urlsafe(24)
    done = threading.Event()
    try:
        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), make_handler(path, rule, label, key, done))
    except OSError:
        return 3
    port = server.server_address[1]
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{port}/{key}"
    if not webbrowser.open(url):
        server.shutdown()
        return 3
    print("ФОРМА ОТКРЫТА В БРАУЗЕРЕ (одноразовая, только на этом компьютере, гаснет через 9 минут)", flush=True)
    finished = done.wait(TIMEOUT_SECONDS)
    time.sleep(0.5)  # дать браузеру получить страницу «Готово»
    server.shutdown()
    return 0 if finished else 4


if __name__ == "__main__":
    sys.exit(main())
