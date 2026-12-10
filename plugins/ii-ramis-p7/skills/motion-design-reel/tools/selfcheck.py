#!/usr/bin/env python3
"""Самопроверка готового ролика. Обязательна перед тем, как показать результат человеку.
Запуск:  python selfcheck.py <папка проекта>
Делает: 1) лист кадров out/sheet_2s.jpg — по одному кадру каждые 2 секунды, с подписью времени (его ОБЯЗАТЕЛЬНО открыть и посмотреть глазами);
        2) читает отчёт раскладки out/check.json (его пишет `node render.mjs check`) и печатает ПРОВАЛ/ОК по пунктам:
           карточки не лезут на лицо, субтитры ниже подбородка, субтитры и карточки в безопасной зоне Instagram, нет долгих пустых мест."""
import glob, json, os, subprocess, sys
from PIL import Image, ImageDraw

P = os.path.abspath(sys.argv[1]); out = os.path.join(P, 'out'); video = os.path.join(out, 'final.mp4')
fail = []
if os.path.exists(video):
    tmp = os.path.join(out, 'sheet_src'); os.makedirs(tmp, exist_ok=True)
    for f in glob.glob(os.path.join(tmp, '*.jpg')): os.remove(f)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', video, '-vf', 'fps=1/2,scale=270:480', os.path.join(tmp, 's%03d.jpg')], check=True)
    fs = sorted(glob.glob(os.path.join(tmp, 's*.jpg'))); cols = 8; rows = (len(fs) + cols - 1) // cols
    sheet = Image.new('RGB', (270 * cols, 480 * rows), (0, 0, 0))
    for i, f in enumerate(fs):
        im = Image.open(f); d = ImageDraw.Draw(im); d.rectangle([0, 0, 52, 18], fill=(0, 0, 0)); d.text((4, 3), f'{i * 2} s', fill=(255, 235, 80))
        # линии безопасной зоны Instagram (верх 220, низ 1560 из 1920): тонкие красные штрихи по краям
        for y in (int(220 / 4), int(1560 / 4)): d.line([(0, y), (12, y)], fill=(255, 60, 60), width=2); d.line([(258, y), (270, y)], fill=(255, 60, 60), width=2)
        sheet.paste(im, ((i % cols) * 270, (i // cols) * 480))
    sheet.save(os.path.join(out, 'sheet_2s.jpg'), quality=85); print('лист кадров:', os.path.join(out, 'sheet_2s.jpg'), f'({len(fs)} кадров) — откройте и посмотрите глазами')
else:
    print('final.mp4 ещё нет — лист кадров не собран (проверка раскладки ниже всё равно работает)')

cp = os.path.join(out, 'check.json')
if os.path.exists(cp):
    c = json.load(open(cp, encoding='utf-8'))
    def line(ok, text): print(('ОК     ' if ok else 'ПРОВАЛ ') + text); (None if ok else fail.append(text))
    line(c['badFace'] == 0, f"карточки не закрывают лицо (нарушений {c['badFace']}) {c['badSample'][:2]}")
    line(c['badChin'] == 0, f"субтитры ниже подбородка с запасом >= 20 px (нарушений {c['badChin']}) — рот не перекрыт")
    line(not c['badSafeSubs'], f"субтитры в безопасной зоне Instagram (низ самой низкой плашки {c['subBottomMax']} px, предел 1560)")
    line(not c['badSafeCards'], f"карточки в безопасной зоне Instagram {c['badSafeCards']}")
    line(not c['subLong'], f"в каждой фразе один кегль, длинных фраз нет {c['subLong']}")
    line(c["gaps"] <= 60, f"долгих мест без карточек: {c['gaps']} шагов по 0,05 с (допустимо до 60, это 3 с)")
else:
    print('нет out/check.json — выполните: node tools/render.mjs check --project <папка> > out/check.json')
print('\nИТОГ: ' + ('все автоматические пункты пройдены; теперь посмотрите лист кадров глазами: лицо и рот открыты, текст читается' if not fail else f'{len(fail)} пункт(ов) провалено — исправьте plan.json и повторите'))
sys.exit(1 if fail else 0)
