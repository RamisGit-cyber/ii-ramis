#!/usr/bin/env python3
"""Учит официальный плагин telegram принимать и отдавать файлы до 2 ГБ через СВОЙ сервер Telegram Bot API (принцип как у Пятницы).
Что меняет в server.ts плагина: бот берёт адрес из TELEGRAM_API_ROOT; файл копируется с диска (в режиме --local сервер отдаёт
путь на этом же компьютере; берём только из его рабочей папки); лимит вложений 2000 МБ. Без TELEGRAM_API_ROOT плагин ведёт себя как прежде.
Идемпотентен: метка «[local-bot-api patch]» уже есть, ничего не делает. Плагин изменился и места не найдены: файл НЕ трогает, код выхода 1.
Перед правкой рядом кладётся server.ts.orig (если его ещё нет).
Запуск:  patch-telegram-plugin.py [--home ДИР] [server.ts ...]   (по умолчанию все копии плагина telegram в ~/.claude/plugins)"""
import argparse
import os
import shutil
import sys

MARK = "[local-bot-api patch]"

HELPER = """const bot = new Bot(TOKEN, API_ROOT ? { client: { apiRoot: API_ROOT } } : undefined)
// [local-bot-api patch] helper: файл из Bot API -> диск
async function saveTelegramFile(filePath: string, dest: string): Promise<void> {
  if (API_ROOT && filePath.startsWith('/')) {
    // --local: сервер отдаёт абсолютный путь на этом же диске. Берём только из его рабочей папки.
    const dataDir = realpathSync(process.env.TELEGRAM_LOCAL_DIR ?? join(homedir(), 'telegram-bot-api-data'))
    const real = realpathSync(filePath)
    if (!real.startsWith(dataDir + sep)) throw new Error('file path outside local Bot API dir')
    copyFileSync(real, dest)
    return
  }
  const res = await fetch(`${API_ROOT ?? 'https://api.telegram.org'}/file/bot${TOKEN}/${filePath}`)
  if (!res.ok) throw new Error(`download failed: HTTP ${res.status}`)
  writeFileSync(dest, Buffer.from(await res.arrayBuffer()))
}"""

REPLACEMENTS = [
    ("chmodSync } from 'fs'", "chmodSync, copyFileSync } from 'fs'"),
    ("const bot = new Bot(TOKEN)\n",
     "const API_ROOT = /^http:\\/\\/(127\\.0\\.0\\.1|localhost):/.test(process.env.TELEGRAM_API_ROOT ?? '') ? process.env.TELEGRAM_API_ROOT : undefined // [local-bot-api patch]\n" + HELPER + "\n"),
    ("""        const url = `https://api.telegram.org/file/bot${TOKEN}/${file.file_path}`
        const res = await fetch(url)
        if (!res.ok) throw new Error(`download failed: HTTP ${res.status}`)
        const buf = Buffer.from(await res.arrayBuffer())
""", ""),
    ("""        mkdirSync(INBOX_DIR, { recursive: true })
        writeFileSync(path, buf)
        return { content: [{ type: 'text', text: path }] }""",
     """        mkdirSync(INBOX_DIR, { recursive: true })
        await saveTelegramFile(file.file_path, path)
        return { content: [{ type: 'text', text: path }] }"""),
    ("""      const url = `https://api.telegram.org/file/bot${TOKEN}/${file.file_path}`
      const res = await fetch(url)
      const buf = Buffer.from(await res.arrayBuffer())
""", ""),
    ("""      mkdirSync(INBOX_DIR, { recursive: true })
      writeFileSync(path, buf)
      return path""",
     """      mkdirSync(INBOX_DIR, { recursive: true })
      await saveTelegramFile(file.file_path, path)
      return path"""),
    ("Telegram caps bot downloads at 20MB.", "Files up to 2GB are supported (local Bot API)."),
    ("const MAX_ATTACHMENT_BYTES = 50 * 1024 * 1024",
     "const MAX_ATTACHMENT_BYTES = (process.env.TELEGRAM_API_ROOT ? 2000 : 50) * 1024 * 1024 // [local-bot-api patch]"),
    ("max 50MB)", "max ${MAX_ATTACHMENT_BYTES / 1024 / 1024}MB)"),
    ("Max 50MB each.", "Max 50MB each (2000MB with local Bot API)."),
]


def find_copies(home):
    found = []
    for folder, dirs, names in os.walk(os.path.join(home, ".claude", "plugins")):
        dirs[:] = [d for d in dirs if d != "node_modules"]
        if "telegram" in folder and "server.ts" in names:
            found.append(os.path.join(folder, "server.ts"))
    return found


def patch_text(source):
    """(новый текст, None) или (None, что не нашлось)."""
    out = source
    for old, new in REPLACEMENTS:
        if out.count(old) != 1:
            return None, old[:50]
        out = out.replace(old, new)
    return out, None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--home", default=os.path.expanduser("~"))
    parser.add_argument("files", nargs="*")
    args = parser.parse_args()
    files = args.files or find_copies(os.path.abspath(args.home))
    if not files:
        print("server.ts плагина telegram не найден", file=sys.stderr)
        return 1
    bad = 0
    for path in files:
        with open(path, encoding="utf-8") as handle:
            source = handle.read()
        if MARK in source:
            print(f"уже научен: {path}")
            continue
        patched, missing = patch_text(source)
        if patched is None:
            print(f"плагин изменился (не нашёл {missing!r}), не трогаю: {path}", file=sys.stderr)
            bad += 1
            continue
        if not os.path.exists(path + ".orig"):
            shutil.copy2(path, path + ".orig")
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as handle:
            handle.write(patched)
        shutil.copymode(path, tmp)
        os.replace(tmp, path)
        print(f"научен: {path}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
