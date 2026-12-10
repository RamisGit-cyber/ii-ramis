#!/usr/bin/env python3
"""Шаг 1. Видео -> кадры 1080x1920 (30 кадров/с), звук и project.json.
Запуск:  python extract.py <папка проекта> <видео> [--start 0] [--dur 15]
Пишет:   frames/00001.jpg ..., voice48.wav (для сведения), voice16.wav (для расшифровки), project.json.
"""
import argparse, glob, json, os, shutil, subprocess, sys

ap = argparse.ArgumentParser()
ap.add_argument('project'); ap.add_argument('video')
ap.add_argument('--start', type=float, default=0.0); ap.add_argument('--dur', type=float, default=0.0)
ap.add_argument('--fps', type=int, default=30)
a = ap.parse_args()
if not shutil.which('ffmpeg'):
    sys.exit('Не найден ffmpeg. Установите: Mac  brew install ffmpeg  |  Windows  winget install Gyan.FFmpeg')
P = os.path.abspath(a.project); os.makedirs(os.path.join(P, 'frames'), exist_ok=True)
for old in glob.glob(os.path.join(P, 'frames', '*.jpg')): os.remove(old)
cut = ['-ss', str(a.start)] if a.start else []
if a.dur: cut += ['-t', str(a.dur)]
vf = f'fps={a.fps},scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1'   # вертикаль 9:16, поворот iPhone ffmpeg применяет сам
subprocess.run(['ffmpeg', '-v', 'error', '-y', *cut, '-i', a.video, '-vf', vf, '-q:v', '2', os.path.join(P, 'frames', '%05d.jpg')], check=True)
n = len(glob.glob(os.path.join(P, 'frames', '*.jpg')))
subprocess.run(['ffmpeg', '-v', 'error', '-y', *cut, '-i', a.video, '-vn', '-ac', '2', '-ar', '48000', '-c:a', 'pcm_s16le', os.path.join(P, 'voice48.wav')], check=True)
subprocess.run(['ffmpeg', '-v', 'error', '-y', *cut, '-i', a.video, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', os.path.join(P, 'voice16.wav')], check=True)
json.dump({'fps': a.fps, 'frames': n, 'duration': round(n / a.fps, 3), 'source': os.path.basename(a.video)}, open(os.path.join(P, 'project.json'), 'w'), ensure_ascii=False)
print(f'кадров {n} ({n / a.fps:.1f} с) -> {P}/frames, звук voice48.wav / voice16.wav, project.json')
