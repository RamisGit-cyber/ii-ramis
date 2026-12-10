#!/usr/bin/env python3
"""Шаг 3. Вырез человека из фона: маска на каждый кадр. Robust Video Matting (RVM, mobilenetv3, ONNX): бесплатно, локально, на процессоре,
учитывает соседние кадры, поэтому край не дрожит.
Запуск:  python segment.py <папка проекта>        читает frames/*.jpg, пишет masks/*.png (альфа-канал = человек)
Модель (15 МБ, лицензия GPL-3) в архив скилла не вложена: скрипт скачивает её один раз в папку motion-design-reel в домашней папке
с github.com/PeterL1n/RobustVideoMatting. Свой файл модели можно указать переменной RVM_MODEL.
Нужно:  pip install onnxruntime opencv-python-headless numpy"""
import sys, os, glob, hashlib, urllib.request
import numpy as np, cv2, onnxruntime as ort

URL = 'https://github.com/PeterL1n/RobustVideoMatting/releases/download/v1.0.0/rvm_mobilenetv3_fp32.onnx'
SHA256 = '88d4531297118f595bf2fd60f6f566aec2e559393802d1f436c380f0cbbd2828'   # проверено 10.12.2026

def sha256_of(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for block in iter(lambda: f.read(1 << 20), b''):
            h.update(block)
    return h.hexdigest()
store = os.path.join(os.path.expanduser('~'), 'motion-design-reel-models'); os.makedirs(store, exist_ok=True)
model = os.environ.get('RVM_MODEL') or os.path.join(store, 'rvm_mobilenetv3_fp32.onnx')
if not os.environ.get('RVM_MODEL') and os.path.exists(model) and (os.path.getsize(model) < 10_000_000 or sha256_of(model) != SHA256):
    print('Файл модели повреждён или подменён, удаляю и скачиваю заново…', flush=True)
    os.remove(model)
if not os.path.exists(model):
    print('Скачиваю модель выреза (15 МБ), один раз…', flush=True)
    with urllib.request.urlopen(URL, timeout=120) as resp, open(model + '.part', 'wb') as out:
        for block in iter(lambda: resp.read(1 << 20), b''):
            out.write(block)
    if sha256_of(model + '.part') != SHA256:
        os.remove(model + '.part')
        sys.exit('Контрольная сумма модели не совпала, файл удалён. Скачайте rvm_mobilenetv3_fp32.onnx вручную с GitHub (v1.0.0) и задайте RVM_MODEL.')
    os.replace(model + '.part', model)

work = os.path.abspath(sys.argv[1])
so = ort.SessionOptions(); so.intra_op_num_threads = max(1, min(6, (os.cpu_count() or 4) - 1))
sess = ort.InferenceSession(model, so, providers=['CPUExecutionProvider'])
files = sorted(glob.glob(os.path.join(work, 'frames', '*.jpg')))
if not files: sys.exit('Нет frames/*.jpg — сначала шаг extract.py')
os.makedirs(os.path.join(work, 'masks'), exist_ok=True)
rec = [np.zeros((1, 1, 1, 1), np.float32) for _ in range(4)]
ratio = np.array([0.4], np.float32)
for i, f in enumerate(files):
    rgb = cv2.cvtColor(cv2.imread(f), cv2.COLOR_BGR2RGB)
    src = (rgb.astype(np.float32) / 255.0).transpose(2, 0, 1)[None]
    fgr, pha, *rec = sess.run(None, {'src': src, 'r1i': rec[0], 'r2i': rec[1], 'r3i': rec[2], 'r4i': rec[3], 'downsample_ratio': ratio})
    m = np.clip(pha[0, 0], 0, 1)
    m = np.clip((m - 0.08) / 0.84, 0, 1)            # чуть жёстче край, убираем серый ореол
    a = (m * 255).astype(np.uint8); cv2.imwrite(os.path.join(work, 'masks', os.path.basename(f).replace('.jpg', '.png')), np.dstack([np.full_like(a, 255)] * 3 + [a]))
    if i % 100 == 0: print(i, len(files), flush=True)
print('masks done', len(files))
