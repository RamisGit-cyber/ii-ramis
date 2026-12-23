# Как писать промпты

Пиши по-английски, ученику показывай короткий пересказ по-русски. Реплики героя оставляй на языке, на котором он говорит. Описывай то, что видно и слышно, а не «красиво, вирусно, эпично».

## Картинка
Порядок: **что снимаем → детали → место → свет → камера → чего нет**.

> Commercial product photo of a glass jar of golden mountain honey on a rough dark stone. Cream paper label with the single word "TUMAR" in bold serif letters. Background: out-of-focus alpine meadow at sunrise. Light: warm low sun from the left. 85mm lens, shallow depth of field. Leave empty space above the jar. No other text, no logos.

- Надпись бери в кавычки, цвет можно кодом (`#D1FE17`). Кириллицу проверяй по буквам.
- Свет называй всегда: откуда, тёплый или холодный.
- Правка фото: «Change only …. Keep the face, pose, background and light exactly the same.» Пример: «Change only the T-shirt color to dark green.»

## Референсы: каждая часть отдельно
Ролик собирается из частей. На одной картинке — одна часть, ничего лишнего.

- **Герой** — лист героя (ниже).
- **Место** — общий план без людей: «Empty [место], no people, no products. [свет, время суток]. Eye-level wide shot, ordinary phone photo.»
- **Предмет или товар** — крупно на простом фоне, целиком в кадре: «Only [предмет] on a plain light grey background, whole object in frame, soft daylight, real texture.» Есть настоящее фото — бери его.

Собранный кадр «герой с товаром на месте» референсом не давай: модель повторит позу и ошибки кадра, движение выйдет скованным.

## Живая кожа
ИИ любит гладкий пластик. Для людей добавляй в картинку и в ролик:

> Natural unretouched skin with visible pores, fine lines, slight redness and uneven tone, a few stray hairs. Ordinary phone-camera look, plain daylight from a window, no beauty filter, no glossy highlights on the face.

Не пиши `beautiful, perfect, flawless, cinematic, 8k`: от этих слов лицо становится глянцевым. Место тоже обычное: кружка на столе, складки на одежде, чуть неровный кадр.

## Лист героя
Одна картинка 16:9, три вида: лицо крупно и рост с двух сторон. В рост голову не показываем: мелкое лицо выходит неточным и портит сходство. Герой вымышленный и взрослый.

> Photorealistic three-panel character reference sheet of one fictional adult [кто, возраст] on a clean white background. CLOTHING IDENTICAL IN EVERY PANEL: [каждая вещь и её цвет]. LEFT PANEL: body front view from the neck down to the shoes, head out of frame. CENTER PANEL: large frontal face close-up, neutral expression. RIGHT PANEL: body rear view from the neck down to the shoes, head out of frame. Soft even daylight, natural unretouched skin with visible pores and fine lines. No captions, no labels, no logos.

В ролике скажи, что лист задаёт, а что нет:

> @Image1 controls identity and outfit only: [лицо, волосы, одежда]. Its white background, panels and lighting never appear. Scene: … Exactly one woman.

Два героя — два листа, у каждого своё имя и своя сторона кадра.

Так же делается лист товара: спереди, сбоку, этикетка крупно.

## Ролик
Шесть частей: **кто → где → действие по секундам → камера → свет → звук**, в конце — что не меняется.

> @Image1 is the woman: identity and outfit only, its white background and panels never appear. @Image2 is the place: the same room and window light. @Image3 is the cup: same shape and color. One continuous shot, no cuts, real time. Scene: she sits at the table by the window. Action: 0-2s: she lifts the cup, fingers wrap around it. 2-5s: she takes a small sip and breathes out. Camera: slow push-in. Sound: quiet room, cup touches the table, no music, no voice. Exactly one woman, one cup. No new text, no logos.

- Назови роль каждой картинки: что берём и чего не берём.
- Как герой идёт, садится, поворачивается, модель решает сама. Опиши действие и вес, а позу по градусам не расписывай.

- 5 секунд — одно главное действие. Больше событий — длиннее ролик или следующий ролик.
- Одно движение камеры: push-in (наезд), orbit (облёт), tracking (едет рядом), static (стоит).
- Ролик начинается ровно с фото ученика (`happy-wan`, `kling-4.5`) — описывай движение, а не внешность: внешность уже на картинке.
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
**Реклама товара.** Фото товара + место отдельной картинкой → ролик 1: общий план с наездом → ролик 2: крупно деталь → ролик 3: товар в деле. Во всех одна и та же фраза про форму и этикетку. Цена и призыв — в монтаже.

**Говорящий герой.** Лист героя + место → `muse-video`, средний план, смотрит в камеру, одна реплика в кавычках. Губы и русскую речь проверь на слух.

**История на 20–30 секунд.** Лист героя + 1–2 места + предметы (центы) → ученик смотрит → 4–5 роликов из одних и тех же референсов, в каждом своё действие → склейка в `montazh`. Время суток называй одинаково во всех.

## Как не сжечь деньги
1. Сначала референсы, потом ролик.
2. 4–5 секунд вместо 10.
3. Один ролик, посмотрел, потом серия.
4. Меняй одно слово или одну часть промпта за раз.
5. Сделай 2–3 дешёвых дубля и возьми из каждого лучший кусок: склеить дешевле, чем добиваться идеального ролика.
6. Дорогую модель бери только для кадра, который уже понравился дёшево.
