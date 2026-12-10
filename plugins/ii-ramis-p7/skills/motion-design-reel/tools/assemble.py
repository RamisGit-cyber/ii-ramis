#!/usr/bin/env python3
"""Шаг 9. Кадры out/frames + звук out/mix.wav -> out/final.mp4 (1080x1920, 30 кадров/с, H.264, AAC; открывается в Instagram и на телефоне).
Запуск:  python assemble.py <папка проекта>"""
import glob, json, os, subprocess, sys
P = os.path.abspath(sys.argv[1]); out = os.path.join(P, 'out')
n = json.load(open(os.path.join(P, 'project.json')))['frames']; have = len(glob.glob(os.path.join(out, 'frames', '*.jpg')))
if have < n: sys.exit(f'Готово кадров {have} из {n}: сначала дорисуйте render_all.mjs')
audio = os.path.join(out, 'mix.wav')
if not os.path.exists(audio): sys.exit('Нет out/mix.wav — шаг mix.py')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', '30', '-i', os.path.join(out, 'frames', '%05d.jpg'), '-i', audio, '-c:v', 'libx264', '-preset', 'medium', '-crf', '18',
                '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', os.path.join(out, 'final.mp4')], check=True)
print('готово:', os.path.join(out, 'final.mp4'), f'{os.path.getsize(os.path.join(out, "final.mp4")) / 1e6:.1f} МБ')
