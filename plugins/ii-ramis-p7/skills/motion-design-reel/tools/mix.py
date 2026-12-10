#!/usr/bin/env python3
"""Шаг 8. Звук: ваш голос как есть + тихие мягкие звуки на появлении карточек (синтезируются тут же, файлов не нужно) + музыка по желанию.
Звуки на 16 LU тише голоса, музыка на 17 LU тише, итог -14 LUFS. Запуск:
  python mix.py <папка проекта> [--music путь/к/музыке.mp3]
Музыку берите только свободную (CC0 / ваша собственная), иначе ролик закроют по авторским правам. Читает voice48.wav и plan.json, пишет out/mix.wav."""
import argparse, json, os, re, subprocess, sys
import numpy as np

SR = 48000
ap = argparse.ArgumentParser(); ap.add_argument('project'); ap.add_argument('--music', default=''); a = ap.parse_args()
P = os.path.abspath(a.project)

def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)

def lufs(x):
    r = subprocess.run(['ffmpeg', '-nostats', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', 'ebur128', '-f', 'null', '-'], input=x.astype(np.float32).tobytes(), capture_output=True)
    found = re.findall(r'I:\s+(-?[\d.]+) LUFS', r.stderr.decode())
    return float(found[-1]) if found else -70.0

def tone(freq, dur, decay, glide=0.0):
    t = np.arange(int(dur * SR)) / SR
    f = freq * (1 - glide * t / dur)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.35 * np.sin(4 * np.pi * np.cumsum(f) / SR)
    s *= np.exp(-t * decay) * np.minimum(1, t * 400)               # мягкая атака, без щелчка
    return np.stack([s, s], 1) * 0.5

def make_sounds():
    tok = tone(520, 0.45, 9, 0.12)                                   # тёплый «ток»
    sel = np.zeros((int(0.5 * SR), 2)); b = tone(660, 0.3, 11); sel[:len(b)] += b; o = int(0.07 * SR); c = tone(880, 0.3, 12); sel[o:o + len(c)] += c * 0.8
    low = tone(390, 0.5, 8, 0.1)
    chime = tone(988, 0.9, 4)
    return [tok, sel, low], chime

voice = load(os.path.join(P, 'voice48.wav')); N = len(voice)
plan = json.load(open(os.path.join(P, 'plan.json'), encoding='utf-8')); items = plan.get('items', [])
sounds, chime = make_sounds(); sfx = np.zeros((N, 2))
for i, it in enumerate(items):
    s = chime if (i == len(items) - 1 and len(items) > 2) else sounds[i % 3]
    st = int((it['t0'] + 0.06) * SR)
    if st < N: sfx[st:st + len(s)] += s[:max(0, N - st)]
mix_parts = [voice, sfx]
if a.music:
    mus = load(a.music)
    if len(mus) < N: mus = np.tile(mus, (N // len(mus) + 1, 1))
    mus = mus[:N].copy(); fi, fo = int(1.0 * SR), int(2.5 * SR); mus[:fi] *= np.linspace(0, 1, fi)[:, None]; mus[-fo:] *= np.linspace(1, 0, fo)[:, None]
lv = lufs(voice)
if np.abs(sfx).max() > 0: sfx *= 10 ** ((lv - 16 - lufs(sfx)) / 20)
mix = voice + sfx
if a.music: mus *= 10 ** ((lv - 17 - lufs(mus)) / 20); mix = mix + mus
mix *= 10 ** ((-14 - lufs(mix)) / 20)
os.makedirs(os.path.join(P, 'out'), exist_ok=True)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', 'alimiter=limit=0.89:attack=3:release=60:level=0', '-c:a', 'pcm_s16le', os.path.join(P, 'out', 'mix.wav')], input=mix.astype(np.float32).tobytes(), check=True)
print(f'голос {lv:.1f} LUFS, звуков {len(items)}, музыка {"есть" if a.music else "нет"} -> out/mix.wav')
