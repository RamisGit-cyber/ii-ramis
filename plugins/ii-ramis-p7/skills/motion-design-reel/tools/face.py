#!/usr/bin/env python3
"""Шаг 4. Где лицо на каждом кадре -> face.json. Лицо считается по маске (шаг 3): верх головы и ширина головы на уровне ушей.
Рамка [x, y, w, h] идёт от линии лба до подбородка с запасом вниз; по ней сцена не кладёт карточки на лицо и ставит субтитры ниже подбородка.
Запуск:  python face.py <папка проекта>     читает masks/*.png, пишет face.json (сглажено, индекс = номер кадра - 1; кадр 1080x1920)."""
import json, glob, os, sys
import cv2, numpy as np

work = os.path.abspath(sys.argv[1]); files = sorted(glob.glob(os.path.join(work, 'frames', '*.jpg')))
if not files: sys.exit('Нет frames/*.jpg')
tops, cxs, ws = [], [], []
last = (600.0, 330.0, 760.0)
for f in files:
    mp = os.path.join(work, 'masks', os.path.basename(f).replace('.jpg', '.png'))
    img = cv2.imread(mp, cv2.IMREAD_UNCHANGED)
    if img is None: sys.exit('Нет маски ' + mp + ' — сначала шаг segment.py')
    m = img[:, :, 3] > 128
    rows = np.where(m[:, 200:880].any(axis=1))[0]
    if len(rows):
        top = float(rows.min()); xs0, xs1 = [], []
        for dy in range(220, 420, 20):
            y = int(top) + dy
            if y >= m.shape[0]: break
            r = np.where(m[y])[0]
            if len(r): xs0.append(r.min()); xs1.append(r.max())
        x0, x1 = (float(np.median(xs0)), float(np.median(xs1))) if xs0 else (last[1], last[2])
        last = (top, x0, x1)
    top, x0, x1 = last                                  # человек пропал из кадра — держим прошлое положение
    tops.append(top); cxs.append((x0 + x1) / 2); ws.append(min(x1 - x0, 520))
def sm(a, n=15): a = np.array(a); k = np.ones(n) / n; return np.convolve(np.pad(a, n // 2, mode='edge'), k, 'valid')[:len(a)]
T, C, Wd = sm(tops), sm(cxs), sm(ws)
face = [[round(c - w * 0.5, 1), round(t + 90, 1), round(w, 1), 470.0] for t, c, w in zip(T, C, Wd)]   # лоб ... подбородок
json.dump({'face': face, 'top': [round(float(t), 1) for t in T]}, open(os.path.join(work, 'face.json'), 'w'))
print('face done', len(files), '| верх головы y', round(T.min()), '..', round(T.max()), '| ширина головы', round(Wd.min()), '..', round(Wd.max()))
