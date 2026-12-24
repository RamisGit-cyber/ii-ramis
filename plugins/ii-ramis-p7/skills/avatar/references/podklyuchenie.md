# Подключение набора урока 12

Коннектор добавляет и входит в аккаунт сам ученик: это его окно и его пароль. Ты даёшь по одному шагу и проверяешь. Адреса бери только отсюда, похожие из поиска не подставляй.

## Общий путь
Приложение Claude → Customize → Connectors → плюс → Add custom connector → имя и адрес → Connect → войти → разрешить. Потом новый чат во вкладке Code и «проверь набор урока 12».

| Что | Адрес | Нужен ли тариф |
|---|---|---|
| Apify | `https://mcp.apify.com` | нет, $5 в месяц бесплатно (около 1900 рилсов) |
| HeyGen | `https://mcp.heygen.com/mcp/v1` | тратит кредиты своего тарифа |
| ElevenLabs | готовый в каталоге Connectors, адрес не нужен | Free хватает на пробу, клон голоса со Starter $6 |
| Suno | `https://api.suno.com/mcp` | работает на всех, скачивание с Pro $10 |
| Composio (Instagram) | `https://connect.composio.dev/mcp` | внутри подключить Instagram, аккаунт Business или Creator |

Порядок: Apify → HeyGen → ElevenLabs → Suno → Composio. Подключили один, проверили, взялись за следующий.

Внутри Composio подключаем только Instagram. Почту, диск и другие приложения для этого урока не подключай.

## Проверка без трат
- Apify: найди актор `apify/instagram-reel-scraper` и прочитай описание, запускать не надо.
- HeyGen: остаток кредитов и список личных аватаров.
- ElevenLabs: список голосов.
- Suno: видны инструменты; песню для проверки не делай.
- Composio: статус подключения Instagram; пробный пост не выкладывай.

## Свой голос внутри HeyGen
1. HeyGen: Create → AI Studio → выбрать аватара.
2. Voice → New Voice → Integrate 3rd Party Voice → ElevenLabs.
3. Ключ из ElevenLabs (раздел API Keys, доступ к голосам и озвучке) ученик вставляет сам прямо в HeyGen и жмёт Confirm.

Ключ в чат не просим. Попал в чат, в группу или на скрин — удалить в ElevenLabs и создать новый.

## Отключить
Customize → Connectors → нужный коннектор → отключить. Для Instagram доступ ещё убирается в самом Composio.
