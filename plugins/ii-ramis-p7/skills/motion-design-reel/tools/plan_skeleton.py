#!/usr/bin/env python3
"""Шаг 5а. Заготовка plan.json из words.json: фразы субтитров по 2-3 слова (обрыв на паузе и знаках), мягкие наезды, пустой список карточек.
Запуск:  python plan_skeleton.py <папка проекта>
Дальше Claude вычитывает фразы (text — это то, что видно на экране; ошибки распознавания правятся здесь),
выбирает в каждой фразе ключевое слово (key — оно станет голубым) и добавляет карточки в items. См. references/plan-format.md."""
import json, os, sys

P = os.path.abspath(sys.argv[1])
words = json.load(open(os.path.join(P, 'words.json'), encoding='utf-8'))
proj = json.load(open(os.path.join(P, 'project.json')))
chunks, cur = [], []
for i, w in enumerate(words):
    cur.append(i)
    gap = (words[i + 1]['s'] - w['e']) if i + 1 < len(words) else 9
    if len(cur) >= 3 or (len(cur) >= 2 and gap > 0.3) or gap > 0.6:
        chunks.append(cur); cur = []
if cur: chunks.append(cur)
if len(chunks) > 1 and len(chunks[-1]) == 1:                                 # одинокое слово в конце: берём к нему слово из предыдущей фразы
    if len(chunks[-2]) < 3: chunks[-2] += chunks.pop()
    else: chunks[-1].insert(0, chunks[-2].pop())
plan_chunks = [{'ix': ix, 'text': ' '.join(words[j]['w'] for j in ix), 'key': ''} for ix in chunks]
total = proj['frames'] / proj['fps']
zoom = [{'t': 0, 'z': 1.0}]
t, up = 6.0, True
while t < total - 4:
    zoom.append({'t': round(t, 2), 'z': 1.05 if up else 1.0}); up = not up; t += 14.0   # плавный наезд 1.05 и возврат, не чаще раза в 14 с
plan = {'items': [], 'chunks': plan_chunks, 'zoom': zoom}
json.dump(plan, open(os.path.join(P, 'plan.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(f'фраз: {len(plan_chunks)}, наездов: {len(zoom) - 1}, карточек: 0 -> {P}/plan.json')
