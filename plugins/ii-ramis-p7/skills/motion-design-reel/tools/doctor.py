#!/usr/bin/env python3
"""Шаг 0. Проверка компьютера: чего не хватает и какой командой поставить. Запуск:  python doctor.py"""
import importlib.util, os, platform, shutil, subprocess, sys

mac, win = platform.system() == 'Darwin', platform.system() == 'Windows'
bad = []
def row(ok, name, fix):
    print(('ОК      ' if ok else 'НЕТ     ') + name + ('' if ok else '   -> ' + fix))
    if not ok: bad.append(name)

row(sys.version_info >= (3, 10), f'Python {sys.version.split()[0]} (нужен 3.10+)', 'winget install Python.Python.3.12' if win else 'brew install python@3.12')
row(bool(shutil.which('ffmpeg')), 'ffmpeg', 'winget install Gyan.FFmpeg (потом перезапустить терминал)' if win else 'brew install ffmpeg')
node = shutil.which('node'); ver = 0
if node:
    try: ver = int(subprocess.run([node, '-v'], capture_output=True, text=True).stdout.strip().lstrip('v').split('.')[0])
    except Exception: ver = 0
row(ver >= 22, f'Node.js {ver or "не найден"} (нужен 22+)', 'winget install OpenJS.NodeJS.LTS' if win else 'brew install node')
chrome = None
for p in ['/Applications/Google Chrome.app', '/Applications/Microsoft Edge.app', '/Applications/Chromium.app', os.path.expandvars(r'%PROGRAMFILES%\Google\Chrome\Application\chrome.exe'),
          os.path.expandvars(r'%PROGRAMFILES(X86)%\Google\Chrome\Application\chrome.exe'), os.path.expandvars(r'%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe'),
          os.path.expandvars(r'%PROGRAMFILES(X86)%\Microsoft\Edge\Application\msedge.exe'), '/usr/bin/google-chrome', '/usr/bin/chromium']:
    if os.path.exists(p): chrome = p; break
chrome = os.environ.get('CHROME') or chrome
row(bool(chrome), 'Chrome или Edge', 'winget install Google.Chrome' if win else 'brew install --cask google-chrome')
for mod, pipname in [('numpy', 'numpy'), ('cv2', 'opencv-python-headless'), ('onnxruntime', 'onnxruntime'), ('PIL', 'pillow')]:
    row(importlib.util.find_spec(mod) is not None, f'python-пакет {pipname}', f'pip install {pipname}  (в виртуальном окружении проекта)')
fw = importlib.util.find_spec('faster_whisper') is not None
row(fw or bool(shutil.which('whisper-cli')), 'расшифровка речи (faster-whisper или whisper-cli)', 'pip install faster-whisper')
print('\n' + ('Всё на месте, можно монтировать.' if not bad else f'Не хватает: {", ".join(bad)}. Поставьте и запустите проверку ещё раз.'))
sys.exit(1 if bad else 0)
