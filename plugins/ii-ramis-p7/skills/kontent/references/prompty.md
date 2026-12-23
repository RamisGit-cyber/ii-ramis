# Как писать промпты

Пиши по-английски, ученику показывай короткий пересказ по-русски. Реплики героя оставляй на языке, на котором он говорит. Описывай то, что видно и слышно, а не «красиво, вирусно, эпично».

## Картинка
Порядок: **что снимаем → детали → место → свет → камера → чего нет**.

> Commercial product photo of a glass jar of golden mountain honey on a rough dark stone. Cream paper label with the single word "TUMAR" in bold serif letters. Background: out-of-focus alpine meadow at sunrise. Light: warm low sun from the left. 85mm lens, shallow depth of field. Leave empty space above the jar. No other text, no logos.

- Надпись бери в кавычки, цвет можно кодом (`#D1FE17`). Кириллицу проверяй по буквам.
- Свет называй всегда: откуда, тёплый или холодный.
- Правка фото: «Change only …. Keep the face, pose, background and light exactly the same.» Пример: «Change only the T-shirt color to dark green.»
- Несколько картинок: напиши, что берём из каждой (`@Image1` — товар, `@Image2` — место).

## Живая кожа
ИИ любит гладкий пластик. Для людей добавляй в картинку и в ролик:

> Natural unretouched skin with visible pores, fine lines, slight redness and uneven tone, a few stray hairs. Ordinary phone-camera look, plain daylight from a window, no beauty filter, no glossy highlights on the face.

Не пиши `beautiful, perfect, flawless, cinematic, 8k`: от этих слов лицо становится глянцевым. Место тоже обычное: кружка на столе, складки на одежде, чуть неровный кадр.

## Лист героя
Одна картинка 16:9, три вида. Герой вымышленный и взрослый.

> Photorealistic three-panel character reference sheet of one fictional adult [кто, возраст] on a clean white background. CLOTHING IDENTICAL IN EVERY PANEL: [каждая вещь и её цвет]. LEFT PANEL: full-body rear view. CENTER PANEL: large frontal face close-up, neutral expression. RIGHT PANEL: full-body front view. Soft even daylight, realistic skin texture. No captions, no labels, no logos.

В ролике скажи, что лист задаёт, а что нет:

> @Image1 controls identity and outfit only: [лицо, волосы, одежда]. Its white background, panels and lighting never appear. Scene: … Exactly one woman.

Два героя — два листа, у каждого своё имя и своя сторона кадра.

Так же делается лист товара (спереди, сбоку, этикетка крупно) и места (общий план без людей).

## Ролик
Шесть частей: **кто → где → действие по секундам → камера → свет → звук**, в конце — что не меняется.

> Use @Image1 as the first frame. One continuous shot, no cuts, real time. Camera: slow push-in. Action: 0-2s: the drop falls from the dipper. 2-5s: a second thread of honey runs down. The label stays sharp and in the same position. Sound: soft wind, one honey drip, no music, no voice. No new text, no logos.

- 5 секунд — одно главное действие. Больше событий — длиннее ролик или следующий ролик.
- Одно движение камеры: push-in (наезд), orbit (облёт), tracking (едет рядом), static (стоит).
- Оживляешь фото — описывай движение, а не внешность: внешность уже на картинке.
- Чувство показывай действием: не «грустная», а «опускает глаза и выдыхает».
- Звук называй по предметам. Музыка не нужна — пиши `no music`.
- Реплика на 5 секунд — до 10 слов, в кавычках.
- Предмет изменился (откусили, разбили) — напиши, что он остаётся таким до конца.
- Герой за что-то берётся или идёт — опиши вес и касание: `fingers press into the bread`, `boots sink into the snow`.
- Руки в кадре — напиши, за что они держатся, и `five fingers on each hand`.

## Несколько планов в одном ролике
Для `kling-4.5` и длинного `muse-video`: номер, секунды, склейка.

> Shot 1 (0-2 seconds): wide shot, … HARD CUT. Shot 2 (2-5 seconds): close-up, … Same person, same outfit, same light in both shots.

## Готовые связки
**Реклама товара.** Фото товара или картинка → ролик 1: общий план с наездом → ролик 2: крупно деталь → ролик 3: товар в деле. Во всех одна и та же фраза про форму и этикетку. Цена и призыв — в монтаже.

**Говорящий герой.** Лист героя → `muse-video`, средний план, смотрит в камеру, одна реплика в кавычках. Губы и русскую речь проверь на слух.

**История на 20–30 секунд.** Лист героя → 4–5 картинок-кадров (центы) → ученик выбирает → ролик из каждого → склейка в `montazh`. Место и время суток называй одинаково во всех.

## Как не сжечь деньги
1. Сначала картинка, потом ролик.
2. 4–5 секунд вместо 10.
3. Один ролик, посмотрел, потом серия.
4. Меняй одно слово или одну часть промпта за раз.
5. Сделай 2–3 дешёвых дубля и возьми из каждого лучший кусок: склеить дешевле, чем добиваться идеального ролика.
6. Дорогую модель бери только для кадра, который уже понравился дёшево.
