"""Общие мелочи для проверки и настройки «Пятницы» ученика (friday-check.py, friday-fix.py, friday-net.py).
Только стандартная библиотека. Секреты (токен, ключи) читаются в память и никогда не печатаются."""
import hashlib
import os
import re
import tempfile
from datetime import date

# Реакции, которые Telegram разрешает ботам (список из Bot API, ReactionTypeEmoji). Всё остальное он отвергает,
# а плагин telegram глотает эту ошибку молча: поэтому «не работает» и ничего не видно.
REACTIONS = {
    "👍", "👎", "❤", "🔥", "🥰", "👏", "😁", "🤔", "🤯", "😱", "🤬", "😢", "🎉", "🤩", "🤮", "💩", "🙏", "👌", "🕊",
    "🤡", "🥱", "🥴", "😍", "🐳", "❤‍🔥", "🌚", "🌭", "💯", "🤣", "⚡", "🍌", "🏆", "💔", "🤨", "😐", "🍓", "🍾",
    "💋", "🖕", "😈", "😴", "😭", "🤓", "👻", "👨‍💻", "👀", "🎃", "🙈", "😇", "😨", "🤝", "✍", "🤗", "🫡", "🎅",
    "🎄", "☃", "💅", "🤪", "🗿", "🆒", "💘", "🙉", "🦄", "😘", "💊", "🙊", "😎", "👾", "🤷‍♂", "🤷", "🤷‍♀", "😡",
}
DEFAULT_REACTION = "👀"
LOCAL_API_ROOT = "http://127.0.0.1:8081"
# Файлы, которые никогда не копируем и не хешируем (ключи, пароли).
SECRET_FILE_NAMES = re.compile(
    r"(^\.env($|\.))|(\.pem$)|(\.key$)|(^id_rsa)|(^id_ed25519)|(^credentials)|(^\.netrc$)|(^\.npmrc$)|(\.p12$)|(\.pfx$)|(\.secret$)|(^service-account.*\.json$)|(^\.git-credentials$)|(^\.pgpass$)|(\.ppk$)|(\.jks$)|(^token)|(^secrets?\b)"
)
SKILL_NAME = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$")


def home_dir(override=None):
    return os.path.abspath(os.path.expanduser(override)) if override else os.path.expanduser("~")


def normalize_emoji(value):
    return str(value).replace("️", "").strip()


def reaction_is_valid(value):
    return normalize_emoji(value) in {normalize_emoji(item) for item in REACTIONS}


def today():
    return os.environ.get("FRIDAY_TODAY") or date.today().isoformat()


def backup_file(path):
    """Копия рядом с файлом: <файл>.bak-ГГГГ-ММ-ДД (если такая есть, то -2, -3). Нет файла: None. Права копии 600."""
    if not os.path.isfile(path):
        return None
    base = f"{path}.bak-{today()}"
    target, number = base, 1
    while os.path.exists(target):
        number += 1
        target = f"{base}-{number}"
    with open(path, "rb") as source:
        data = source.read()
    fd = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "wb") as handle:
        handle.write(data)
    return target


def atomic_write(path, text, mode=0o600):
    folder = os.path.dirname(path) or "."
    os.makedirs(folder, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=".tmp-", dir=folder)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            handle.write(text)
        os.chmod(tmp, mode)
        os.replace(tmp, path)
    except BaseException:
        if os.path.exists(tmp):
            os.unlink(tmp)
        raise


def channel_dir(home):
    return os.path.join(home, ".claude", "channels", "telegram")


def read_env_file(path):
    """Словарь ИМЯ=значение из файла настроек. Значения остаются в памяти, наружу не выводятся."""
    values = {}
    try:
        with open(path, encoding="utf-8") as handle:
            for line in handle:
                match = re.match(r"^([A-Za-z_][A-Za-z0-9_]*)=(.*)$", line.rstrip("\n"))
                if match:
                    values[match.group(1)] = match.group(2).strip().strip("'\"")
    except OSError:
        pass
    return values


def scrub(text, secrets):
    """Убирает из текста все известные секреты и всё, что похоже на токен бота."""
    out = str(text)
    for secret in secrets:
        if secret and len(secret) >= 6:
            out = out.replace(secret, "<скрыто>")
    return re.sub(r"[0-9]{6,12}:[A-Za-z0-9_-]{30,}", "<токен скрыт>", out)


def skills_root(home):
    return os.path.join(home, ".claude", "skills")


def list_skill_dirs(home):
    """{имя: путь} навыков: папка, где лежит SKILL.md (и в synced/*/). Скрытые и не-папки пропускаем."""
    root = skills_root(home)
    found = {}
    if not os.path.isdir(root):
        return found
    for name in sorted(os.listdir(root)):
        path = os.path.join(root, name)
        if name.startswith(".") or not os.path.isdir(path):
            continue
        if os.path.isfile(os.path.join(path, "SKILL.md")):
            found[name] = path
        elif name == "synced":
            for sub in sorted(os.listdir(path)):
                inner = os.path.join(path, sub)
                if os.path.isdir(inner):
                    for skill in sorted(os.listdir(inner)):
                        if os.path.isfile(os.path.join(inner, skill, "SKILL.md")):
                            found.setdefault(skill, os.path.join(inner, skill))
    return found


def tree_hash(path):
    """Отпечаток содержимого папки навыка. Нужен только чтобы сказать «у вас своя версия»; на решение «нет навыка» не влияет."""
    digest = hashlib.sha256()
    for folder, dirs, files in os.walk(path, followlinks=False):
        dirs.sort()
        for file_name in sorted(files):
            if SECRET_FILE_NAMES.search(file_name):
                continue
            full = os.path.join(folder, file_name)
            if os.path.islink(full):
                continue
            digest.update(os.path.relpath(full, path).encode("utf-8", "replace") + b"\0")
            try:
                with open(full, "rb") as handle:
                    digest.update(handle.read())
            except OSError:
                pass
    return digest.hexdigest()
