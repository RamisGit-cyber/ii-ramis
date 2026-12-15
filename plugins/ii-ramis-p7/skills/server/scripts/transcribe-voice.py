#!/usr/bin/env python3
"""Расшифровка голосового сообщения:  transcribe-voice файл.oga  → текст в stdout.
Порядок: 1) СВОЙ ключ ученика OpenAI (~/.config/env/openai.env, строка OPENAI_API_KEY=...), быстро;
         2) бесплатный whisper на самом сервере (~/.local/bin/whisper-cli и модель в ~/whisper-models), медленнее (минуты).
Чужих платных ключей здесь нет. Ключ не печатается. Нет ни ключа, ни whisper: понятная фраза в stderr и код 2."""
import json
import os
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
import uuid

HOME = os.path.expanduser("~")
KEY_FILE = os.path.join(HOME, ".config", "env", "openai.env")
MODEL = os.environ.get("WHISPER_MODEL") or os.path.join(HOME, "whisper-models", "ggml-large-v3-turbo-q5_0.bin")
WHISPER = os.path.join(HOME, ".local", "bin", "whisper-cli")
OPENAI_URL = "https://api.openai.com/v1/audio/transcriptions"
if os.environ.get("II_RAMIS_TEST") == "1":
    _test_url = os.environ.get("TRANSCRIBE_OPENAI_URL", "")
    if _test_url.startswith("http://127.0.0.1:"):   # только свой компьютер, ключ наружу не уйдёт
        OPENAI_URL = _test_url
MODELS = ("gpt-4o-mini-transcribe", "whisper-1")
MAX_BYTES = 100 * 1024 * 1024


def read_key():
    key = os.environ.get("OPENAI_API_KEY", "")
    try:
        with open(KEY_FILE, encoding="utf-8") as handle:
            for line in handle:
                if line.startswith("OPENAI_API_KEY="):
                    key = line.split("=", 1)[1].strip().strip("'\"")
    except OSError:
        pass
    return key if key.startswith("sk-") and len(key) > 20 else ""


def multipart(model, path, name):
    boundary = uuid.uuid4().hex
    head = (f'--{boundary}\r\nContent-Disposition: form-data; name="model"\r\n\r\n{model}\r\n'
            f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{name}"\r\n'
            "Content-Type: application/octet-stream\r\n\r\n").encode()
    with open(path, "rb") as handle:
        body = head + handle.read() + f"\r\n--{boundary}--\r\n".encode()
    return body, f"multipart/form-data; boundary={boundary}"


def cloud(path, key):
    name = os.path.basename(path)
    if name.endswith(".oga"):
        name = name[:-4] + ".ogg"
    for model in MODELS:
        body, content_type = multipart(model, path, name)
        request = urllib.request.Request(OPENAI_URL, data=body, headers={"Authorization": f"Bearer {key}", "Content-Type": content_type})
        try:
            with urllib.request.urlopen(request, timeout=90) as response:
                text = json.load(response)["text"].strip()
            if text:
                return text
        except (urllib.error.URLError, KeyError, ValueError, OSError):
            continue
    return None


def local(path):
    if not (os.path.isfile(WHISPER) and os.path.isfile(MODEL)):
        return None
    with tempfile.TemporaryDirectory() as tmp:
        wav = os.path.join(tmp, "v.wav")
        try:
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-protocol_whitelist", "file,pipe", "-i", path, "-ar", "16000", "-ac", "1", wav], check=True, timeout=120, stdin=subprocess.DEVNULL)
            done = subprocess.run(["nice", "-n", "10", WHISPER, "-m", MODEL, "-l", "auto", "-nt", "-t", "2", "-f", wav],
                                  check=True, capture_output=True, text=True, timeout=900, stdin=subprocess.DEVNULL)
        except (OSError, subprocess.SubprocessError):
            return None
        return done.stdout.strip() or None


def main():
    if len(sys.argv) != 2 or not os.path.isfile(sys.argv[1]):
        print("Использование: transcribe-voice файл.oga", file=sys.stderr)
        return 1
    path = sys.argv[1]
    if os.path.getsize(path) > MAX_BYTES:
        print("Файл слишком большой для голосового.", file=sys.stderr)
        return 1
    key = read_key()
    text = cloud(path, key) if key else None
    if text is None:
        text = local(path)
    if text:
        print(text)
        return 0
    if key:
        print("Не удалось расшифровать: облако не ответило, а бесплатной расшифровки на сервере нет.", file=sys.stderr)
    else:
        print("Расшифровка голосовых не включена: нет ключа OpenAI и нет бесплатной расшифровки на сервере. Скажи хозяину: пусть напишет Claude на ноутбуке «проверь мою Пятницу».", file=sys.stderr)
    return 2


if __name__ == "__main__":
    sys.exit(main())
