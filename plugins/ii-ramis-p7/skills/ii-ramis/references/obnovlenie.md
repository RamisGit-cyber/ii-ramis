# Обновление плагина

Ученик пишет «обнови плагин ИИ Рамис» (или «обнови плагин», «обновись»). Выполни сам, без объяснений про команды:

1. Запомни текущую версию: `claude plugin list` (строка `ii-ramis-p7@ii-ramis-p7`).
2. Обнови каталог и плагин:
   - `claude plugin marketplace update ii-ramis-p7`
   - `claude plugin update ii-ramis-p7@ii-ramis-p7`
3. Команды пишут в `~/.claude`, а песочница Claude Desktop это запрещает («Operation not permitted»). Объясни ученику одной фразой, что случилось, спроси, можно ли повторить вне песочницы, и после «да» повтори (`dangerouslyDisableSandbox: true`). Ничего не скрывай.
4. Не находится команда `claude`: на Mac попробуй `~/.local/bin/claude`, затем `/Applications/Claude.app/Contents/MacOS/claude` и копии внутри `~/Library/Application Support/Claude/claude-code/*/`; на Windows `claude.exe` в `%USERPROFILE%\.local\bin` и `%APPDATA%\Claude\claude-code\*\`. Найди через `find` / `Get-ChildItem`, запусти по полному пути.
5. Проверь версию после (`claude plugin list`) и скажи: «Было X, стало Y. Закрой приложение Claude полностью (Mac: Cmd+Q, Windows: через значок в трее) и открой заново».
6. Версия не изменилась — значит, новой нет: так и скажи.

Если у ученика стоит `ii-ramis` от 6 потока, сам не трогай его: это другой плагин. Для 7 потока ставится именно `ii-ramis-p7`. Если стоят оба, скажи, что два плагина шлют двойные сводки и подсказки, спроси, какой оставить, и второй отключи только после его «да» (`claude plugin disable <имя>@<маркетплейс>`).
