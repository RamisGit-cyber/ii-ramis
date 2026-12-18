# Базовый набор урока 4: источники, лицензии, способ установки

Проверено 06.12.2026 по README и репозиториям, установка с нуля в чистой домашней папке. Чужие навыки в этот репозиторий не скопированы: скрипты `scripts/nabor.sh` и `scripts/nabor.ps1` ставят их из первоисточника. Коммиты и версии закреплены, на `latest` и `main` не заменять. Новый коммит или версию принимает Рамис после проверки: меняется один блок констант вверху скрипта.

| Что | Источник | Лицензия | Как ставится | Ключ или аккаунт |
|---|---|---|---|---|
| graphify | github.com/safishamsi/graphify, PyPI `graphifyy` (две «y») 0.9.127 | Apache-2.0 | `uv tool install --no-build --exclude-newer 2026-12-06 graphifyy==0.9.127 --python 3.13` (только готовые сборки, зависимости не новее даты проверки), затем `graphify install` (кладёт навык и короткий раздел в `~/.claude/CLAUDE.md`). Нужен Python 3.11.5–3.14: `--python 3.13` даёт uv, системный (в т.ч. 3.15 с урока 3) не мешает | нет |
| Playwright | github.com/microsoft/playwright-mcp, npm `@playwright/mcp@0.0.86` | Apache-2.0 | `npm install --prefix ~/.ii-ramis-p7/mcp --ignore-scripts @playwright/mcp@0.0.86`, затем `claude mcp add --scope user playwright -- <путь к playwright-mcp> --isolated` (отдельный временный профиль браузера). Нужен Node.js | нет |
| find-skills | github.com/vercel-labs/skills, папка `skills/find-skills`, коммит 71e158f | MIT | клон на закреплённом коммите + `skills@1.10.1` (ставится один раз в `~/.ii-ramis-p7/tools` с `--ignore-scripts`) `add <папка> --skill find-skills -g -a claude-code -y --copy`. Нужен Node.js 22.20+ | нет |
| Agent Reach | github.com/Panniantong/Agent-Reach, релиз v1.6.1 (коммит 7a38047), zip с SHA-256 `51443d73…a60` | MIT | скачать zip релиза, сверить SHA-256, `uv tool install --force --exclude-newer 2026-12-06 <zip>`, `agent-reach setup`. `setup` докачивает инструменты каналов по умолчанию (bilibili-cli, ffmpeg, свой Node для V2EX), их версии задаёт сам Agent Reach: это остаточный риск. `agent-reach update` не запускаем (берёт «последнюю» мимо закрепления). По их `docs/install.md` ставится из `releases/latest`, мы берём тот же релиз, но закреплённый и со сверкой суммы | нет для каналов по умолчанию (GitHub, YouTube, сайты). Каналы с входом в аккаунт не подключаем без просьбы. Расшифровка речи без субтитров требует ключ Groq или OpenAI, его вводит сам ученик |
| humanizer | github.com/blader/humanizer, тег v4.0.0, коммит b48c832 | MIT | клон на закреплённом коммите + `npx skills@1.10.1 add <папка> --skill humanizer -g -a claude-code -y --copy` (официальный путь через маркетплейс берёт ветку по умолчанию без закрепления; запасной вариант из их README `npx skills add` — тот же, что мы используем). Вызов `/humanizer` | нет |
| Context7 | github.com/upstash/context7; удалённый MCP по HTTP | MIT | `claude mcp add --scope user --transport http context7 https://mcp.context7.com/mcp`. Кода на компьютере нет; запросы к документации уходят в сервис Context7 | не нужен (с ключом лимиты выше; ключ ученик берёт сам на context7.com/dashboard) |
| Superpowers | github.com/obra/superpowers v7.0.2, официальный маркетплейс Anthropic | MIT | `claude plugin marketplace add anthropics/claude-plugins-official`, `claude plugin install superpowers@claude-plugins-official`. Версию закрепляет маркетплейс Anthropic. У плагина есть хук `SessionStart` (подсказка «как пользоваться скиллами») | нет |

## Бонус (только по просьбе ученика)

| Что | Источник | Лицензия | Как ставится |
|---|---|---|---|
| Teardown | github.com/elvarofficial/teardown, коммит a91262a | MIT | навык через `skills add` из закреплённого клона; библиотеки (three.js, esbuild, Playwright, ~70 МБ) `npm ci --ignore-scripts` по lock-файлу и браузер `npx playwright install chromium` (~150 МБ). Команда `npm install` из его SKILL.md не используется |
| Anatomy | github.com/wheresryan22/anatomy, коммит 1482e84 | MIT | навык через `skills add`; перед этим удаляются `scripts/publish.mjs` и `publish.test.mjs` (публикация в чужую галерею). Нужен Chrome |
| Игровые навыки | github.com/gamedev-skills/awesome-gamedev-agent-skills, коммит 19d93f9 (77 навыков и роутер) | Apache-2.0 | `skills add` только `router` и навыки выбранного движка (godot, unity, unreal, web = Phaser, PixiJS, three.js); все 77 сразу не ставим: каждый навык занимает место в контексте |

## Остаточный риск (честно)

- Транзитивные зависимости PyPI и npm пакетов верхнего уровня не закреплены хешами: ограничены датой (`--exclude-newer`), для graphify только готовые сборки, у npm-пакетов отключены скрипты установки. Полная заморозка потребовала бы lock-файлов в плагине.
- Superpowers берётся из официального маркетплейса Anthropic (на 06.12.2026 версия 7.0.2); скрипт версию не закрепляет, маркетплейс задаёт её сам. У плагина хук `SessionStart`, он работает в каждой сессии.
- Teardown: `npx playwright install chromium` скачивает браузер (код из lock-файла).
- Установщик uv (если нужен) ставится только с «да» ученика, предпочтительно через brew или winget.

## Что осознанно не ставим

- Официальные pdf/docx/xlsx: уже есть в Claude (решение Рамиса 06.12.2026).
- Дизайн-скиллы: урок 5.
- Пакет `agent-reach` с PyPI: это другой проект.
- Плагин-версии без закрепления (`claude plugin marketplace add blader/humanizer`): ставят последнюю ветку, а не проверенный коммит.

## Сколько занимает

Семь инструментов: около минуты на хорошем интернете (загрузка Python 3.13 для uv и зависимостей graphify и Agent Reach — основная часть), до 1 ГБ на диске вместе с загрузками (кэш можно чистить). Всегда в контексте: описания навыков (find-skills, humanizer, graphify, agent-reach, superpowers — по ~50–150 токенов каждое).

## Набор урока 6 (харнесс): проверено 10.12.2026

| Что | Источник | Лицензия | Как ставится |
|---|---|---|---|
| claude-mem 17.3.2 | github.com/thedotmack/claude-mem, тег v17.3.2, коммит 295342a8 | Apache-2.0 (по LICENSE) | `claude plugin marketplace add thedotmack/claude-mem#v17.3.2`, сверка коммита, `claude plugin install claude-mem@thedotmack`. Перед установкой `~/.claude-mem/settings.json` (`CLAUDE_MEM_AUTO_UPDATE: "false"`) и `~/.claude-mem/telemetry.json` (`enabled: false`; файл только с `enabled` программа переписывает, поэтому пишем и `installId`, `decidedAt`). Нужен Bun (после «да» ученика). Хук Setup при первом запуске сессии ставит около 600 МБ зависимостей (`bun install`) |
| ECC 2.2.3 | github.com/affaan-m/ECC, тег v2.2.3 (аннотированный), коммит c05b2d66 | MIT | `claude plugin marketplace add affaan-m/ECC#v2.2.3`, сверка коммита, `claude plugin install ecc@ecc --config hook_profile=minimal` |
| motion-design-reel | в плагине, навык Рамиса | свой; шрифты Onest и JetBrains Mono (OFL) | идёт с плагином. Модель выреза (RVM, GPL-3, 15 МБ) качается с github.com/PeterL1n/RobustVideoMatting v1.0.0 и сверяется по SHA-256 `88d45312…cbd2828`. Python-пакеты ставятся в окружение проекта с `--only-binary=:all:` |

Не делаем: официальный `npx claude-mem install` (вход в аккаунт, пробный период с картой, телеметрия по умолчанию), автообновление claude-mem мимо закрепления.

Остаточный риск урока 6 (честно):
- claude-mem: рабочий процесс (Bun) слушает только 127.0.0.1, но это постоянно работающая программа с хуками на каждый запрос; хук Setup ставит npm-зависимости по их `bun.lock` без `--ignore-scripts` (так устроен сам плагин). Сообщение Claude Code «packages not installed: bun.lock does not list the plugin as its only workspace» нормально, зависимости докачивает Setup.
- ECC: у плагина хуки на каждое действие (PreToolUse, PostToolUse, Stop и др.), часть умеет блокировать. Режим `minimal` заявлен их кодом (`scripts/lib/hook-flags.js`), но на живой сессии ученика не проверялся. Установка ECC пишет предупреждение «package.json sets overrides»; на работу хуков это не влияет, проверено только запуском установки.
- faster-whisper (монтаж) качает модель речи с Hugging Face без закрепления версии; Python-пакеты монтажа не закреплены хешами.
- Ревью безопасности 10.12.2026 (КРИТИЧНЫХ и ВЫСОКИХ нет): после добавления маркетплейса скрипт сверяет коммит, чистую рабочую копию, источник и что плагин берётся из папки маркетплейса (`./…`); версия плагина сверяется после установки. Остаётся: установщик Bun с bun.sh/install без контрольной суммы (после «да» ученика); Chrome для рендера монтажа запускается с `--no-sandbox` (страница грузит только локальный код); `render.mjs` отдаёт по localhost папку проекта (Host проверяется); пути видео и музыки передаются в ffmpeg без префикса `file:`; сам хеш модели выреза сверен нами с файлом релиза, но не с подписью автора.
- Телеметрия и автообновление claude-mem выключены файлами в `~/.claude-mem`; если ученик их сотрёт, программа может включить их обратно.

## Набор урока 9 (безопасность вайбкодинга): проверено 18.12.2026

| Что | Источник | Лицензия | Как ставится |
|---|---|---|---|
| claude-security (проверена 0.13.1) | github.com/anthropics/claude-plugins-official, папка `plugins/claude-security`, каталог на 16.12.2026 (коммит 03ee161f) | проприетарная Anthropic (LICENSE плагина: использовать с Claude Code можно, раздавать другим нельзя); копии у нас нет, ученик скачивает у Anthropic сам | `claude plugin marketplace add anthropics/claude-plugins-official`, `marketplace update`, `claude plugin install claude-security@claude-plugins-official --config live_view=false` |
| security-guidance (проверена 2.0.27) | то же, папка `plugins/security-guidance` | Apache-2.0 | `claude plugin install security-guidance@claude-plugins-official` |
| VibeSec | github.com/BehiSecc/VibeSec-Skill, коммит 1d5b2af0 (26.11.2026; тегов нет) | Apache-2.0 | клон на закреплённом коммите + `skills@1.10.1 add <папка> --skill vibesec -g -a claude-code -y --copy` |

Почему плагины Anthropic НЕ закреплены: `claude plugin validate` запрещает чужому каталогу имена с «claude-» (claude-security), а переименование ломает плагин (его агенты зовутся `claude-security:…`). Закрепить сам каталог значило бы убрать и добавить его заново, и у ученика пропали бы другие плагины из него (Superpowers). Остаётся доверие к каталогу Anthropic, как у Claude Code; скрипт пишет «заметку», если версия не та, что проверена. Обновить проверенные версии: ревью, правка констант `*_TESTED` в `nabor.sh` и этой таблицы.

Что делают плагины (по README и коду плагинов, 18.12.2026):
- claude-security: агенты читают проект, ищут уязвимости и перепроверяют каждую; отчёт `CLAUDE-SECURITY-<время>/` в папке проекта (с собственным `.gitignore`), заплатки по просьбе. Работает с правами ученика, без изоляции (изоляция только в консольной команде на Linux, на Mac её нет). Хуки плагина (`hooks.json`) следят за командами своих агентов и ничего не разрешают сами; модуль «живая карта» (`live_view`) при установке выключен. По списку адресов в коде чужих сервисов нет: только api.anthropic.com, downloads.claude.ai, github.com и ссылки на документацию Anthropic; входы в Vertex/Foundry и токены облака нужны только для CI.
- security-guidance: хуки на правку файлов (шаблоны опасного кода, без сети), на конец ответа (разбор изменений моделью, по умолчанию самой новой Opus: в API-запросе уходят пути файлов, фрагменты изменений и нужные куски файлов) и на `git commit`/`git push` (проверка моделью и поиск живых ключей в добавляемых строках без сети). По README файлы `.env*`, ключи SSH и подобные в проверку не уходят. При старте сессии ставит Claude Agent SDK через `pip` в свою папку (около 450 МБ), нужен Python 3.8+. Лог в `~/.claude/security/log.txt` без содержимого файлов. Метрики, по его README, сам никуда не шлёт (код полностью не читан).
- VibeSec: четыре справочных файла и `SKILL.md`, всего ~40 КБ текста. Скриптов, хуков, сетевых вызовов и просьб что-то скачать или отправить нет (прочитано целиком, 18.12.2026).

Остаточный риск урока 9 (честно):
- Оба плагина тратят лимит подписки ученика: проверка security-guidance идёт после каждого ответа с правками, скан claude-security дорогой. Новичок на тарифе Pro может упереться в лимит быстрее.
- Код плагинов Anthropic (около 36 тысяч строк Python и JS) полностью не читался: прочитаны README, `hooks.json`, `plugin.json`, список сетевых адресов и места вызова сети; установка проверена в чистой домашней папке.
- security-guidance пишет файлы в `~/.claude/plugins/data/` и `~/.claude/security/`; `pip` берёт Agent SDK из PyPI без закрепления версии и хешей (так устроен сам плагин).
- Плагин claude-security заявляет модуль для Claude Code 2.1.292+; на более старом приложении живая карта (она и так выключена) недоступна, остальное работает.
- На живой сессии ученика (Claude Desktop) работа хуков не проверялась.
- Версия плагинов не закреплена: если у официального каталога включено автообновление, версия у ученика может уйти от проверенной (автообновление не проверялось). `l9-check` печатает «заметку» при другой версии, но сам ничего не откатывает.
- `claude plugin install` сам пишет `enabledPlugins` в `~/.claude/settings.json`, поэтому `l9-install` без защиты «settings.json не менялся» (как `l6-install`); сам код набора этот файл не трогает. `live_view=false` ставится только при установке: если claude-security стоял раньше, значение не проверяется.
