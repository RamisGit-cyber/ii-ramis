# Обновление плагина

Ученик пишет «обнови плагин ИИ Рамис» (или «обнови плагин», «обновись»). Выполни сам, без объяснений про команды:

1. Запомни текущую версию: `claude plugin list` (строка `ii-ramis-p7@ii-ramis-p7`).
2. Обнови каталог и плагин:
   - `claude plugin marketplace update ii-ramis-p7`
   - `claude plugin update ii-ramis-p7@ii-ramis-p7`
3. Команды пишут в `~/.claude`, а песочница Claude Desktop это запрещает («Operation not permitted»). Ученик сам попросил обновить, поэтому сразу повтори ту же команду вне песочницы (`dangerouslyDisableSandbox: true`), не спрашивая «можно ли». Появилось окно «Bash command (unsandboxed)»: скажи одной строкой «нажми «Разрешить»». Ничего другого для обхода не делай.
4. Не находится команда `claude`: на Mac попробуй `~/.local/bin/claude`, затем `/Applications/Claude.app/Contents/MacOS/claude` и копии внутри `~/Library/Application Support/Claude/claude-code/*/`; на Windows `claude.exe` в `%USERPROFILE%\.local\bin` и `%APPDATA%\Claude\claude-code\*\`. Найди через `find` / `Get-ChildItem`, запусти по полному пути.
5. Проверь версию после (`claude plugin list`) и скажи: «Было X, стало Y. Закрой приложение Claude полностью (Mac: Cmd+Q, Windows: через значок в трее) и открой заново».
6. Версия не изменилась — значит, новой нет: так и скажи. Если ученик уверен, что новая версия вышла, а `plugin update` пишет «already at the latest version», запусти ещё раз `claude plugin marketplace update ii-ramis-p7` (каталог мог не обновиться) и повтори `plugin update`; не помогло — скажи «Это место сложное, покажем Рамису на уроке» и отметь «помощь: да» в сводке.
7. После обновления до 1.3 скажи: «Добавился набор урока 6: проверь его фразой «проверь набор урока 6»».

Если у ученика стоит `ii-ramis` от 6 потока, сам не трогай его: это другой плагин. Для 7 потока ставится именно `ii-ramis-p7`. Если стоят оба, скажи, что два плагина шлют двойные сводки и подсказки, спроси, какой оставить, и второй отключи только после его «да» (`claude plugin disable <имя>@<маркетплейс>`).
