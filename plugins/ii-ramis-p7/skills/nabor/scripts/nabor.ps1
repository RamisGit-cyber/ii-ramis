# ИИ Рамис, 7 поток: базовый набор урока 4 (Windows, PowerShell).
# Использование:
#   nabor.ps1 check                      проверка семи инструментов (только читает)
#   nabor.ps1 install <имя|all>          graphify playwright find-skills agent-reach humanizer context7 superpowers
#   nabor.ps1 bonus-check                проверка бонуса
#   nabor.ps1 bonus <teardown|anatomy|games> [godot|unity|unreal|web]
# Чужой код в плагине не лежит: всё ставится из первоисточников по закреплённым коммитам и версиям.
# Зависимости (git, Node.js, uv) скрипт не ставит: если нет, пишет «ЖДЁТ: ...» и выходит с кодом 2.
# Не проверено на реальной Windows (проверка только по документации и по Mac-версии).
param([string]$Command = '', [string]$Arg1 = '', [string]$Arg2 = '')
$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8

$env:DISABLE_TELEMETRY = '1'; $env:DO_NOT_TRACK = '1'
$env:Path = [Environment]::GetEnvironmentVariable('Path','User') + ';' + [Environment]::GetEnvironmentVariable('Path','Machine') + ";$HOME\.local\bin"

# ---------- закреплённые версии (проверены 06.12.2026) ----------
$SkillsCli = 'skills@1.10.1'
$FindSkills = @{ Repo = 'vercel-labs/skills'; Sha = '71e158fd4abf3aa2f1c9d51d06e83d74a1cfa862' }
$Humanizer  = @{ Repo = 'blader/humanizer';    Sha = 'b48c832f0f809c1b5658edbb838c2521b72f2413' }
$GraphifyPkg = 'graphifyy==0.9.127'; $GraphifyPython = '3.13'
$AgentReachUrl = 'https://github.com/Panniantong/Agent-Reach/releases/download/v1.6.1/agent-reach.zip'
$AgentReachSha256 = '51443d733bcb26064262442083a8f8abf6ba5e3e7df54beebafe98c88be04a60'
$PlaywrightPkg = '@playwright/mcp@0.0.86'
$Context7Url = 'https://mcp.context7.com/mcp'
$Teardown = @{ Repo = 'elvarofficial/teardown'; Sha = 'a91262ac1109051e014662d42ecb0b7bc1f113b1' }
$Anatomy  = @{ Repo = 'wheresryan22/anatomy';   Sha = '1482e8469b0a9e0d8cc18ea2740a01423d29ae80' }
$Games    = @{ Repo = 'gamedev-skills/awesome-gamedev-agent-skills'; Sha = '19d93f97c9c1ea0f8b306e77aa81e0d3e352d3e9' }

$McpDir = "$HOME\.ii-ramis-p7\mcp"
$ToolsDir = "$HOME\.ii-ramis-p7\tools"   # сюда один раз ставится установщик навыков skills (без скриптов установки)
$FreezeDate = '2026-12-06T00:00:00Z'      # uv не берёт версии зависимостей новее даты проверки
$Work = Join-Path ([IO.Path]::GetTempPath()) ('ii-ramis-p7-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force $Work | Out-Null
$script:Fails = 0; $script:Waits = 0
function Ok($n)   { "уже стоит: $n" }
function Done($n) { "поставил: $n" }
function Fail($n, $why) { "НЕ ПОСТАВИЛОСЬ: $n ($why)"; $script:Fails++ }
function Wait-For($n, $why) { "ЖДЁТ: $n ($why)"; $script:Waits++ }

# ---------- проверки состояния ----------
function Has-Skill($n) { (Test-Path -LiteralPath "$HOME\.claude\skills\$n\SKILL.md") -or (@(Get-ChildItem -Path "$HOME\.claude\skills\synced\*\$n\SKILL.md" -ErrorAction SilentlyContinue).Count -gt 0) }
function Find-Claude {
  $c = Get-Command claude -ErrorAction SilentlyContinue
  if ($c) { return $c.Source }
  $candidates = @($env:CLAUDE_CODE_EXECPATH, "$HOME\.local\bin\claude.exe") + @(Get-ChildItem -Path "$env:APPDATA\Claude\claude-code\*\claude.exe" -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName })
  foreach ($p in $candidates) { if ($p -and (Test-Path -LiteralPath $p)) { return $p } }
  return $null
}
function Get-McpNames {
  $m = @()
  try {
    $c = Get-Content -LiteralPath "$HOME\.claude.json" -Raw | ConvertFrom-Json
    if ($c.mcpServers) { $m += $c.mcpServers.PSObject.Properties.Name }
    foreach ($p in $c.projects.PSObject.Properties) { if ($p.Value.mcpServers) { $m += $p.Value.mcpServers.PSObject.Properties.Name } }
  } catch {}
  $m
}
function Has-Mcp($n) { (Get-McpNames) -contains $n }
function Has-Plugin($n, $market = '') {
  $cl = Find-Claude; if (-not $cl) { return $false }
  ((& $cl plugin list --json 2>$null) -join "`n") -match ('"id": "' + [regex]::Escape($n) + '@' + [regex]::Escape($market))
}
# Защита: установщики не должны менять settings.json ученика (разрешения, режим, хуки)
function Settings-Hash { $f = "$HOME\.claude\settings.json"; if (Test-Path -LiteralPath $f) { (Get-FileHash -Algorithm SHA256 -LiteralPath $f).Hash } else { 'none' } }
function Settings-Guard($name, $before) { if ((Settings-Hash) -ne $before) { Fail $name 'установщик изменил ~/.claude/settings.json: скажи Рамису и ничего больше не ставь' } }
function Node-Fresh { try { $v = [version]((node -v) -replace '^v',''); ($v.Major -gt 22) -or ($v.Major -eq 22 -and $v.Minor -ge 20) } catch { $false } }
function Graphify-Ready {
  if (-not (Has-Skill 'graphify')) { return $false }
  if (-not (Get-Command graphify -ErrorAction SilentlyContinue)) { return $false }
  graphify --version *> $null
  return ($LASTEXITCODE -eq 0)
}
function AgentReach-Ready { (Has-Skill 'agent-reach') -and (Get-Command agent-reach -ErrorAction SilentlyContinue) -and (((agent-reach version 2>$null) -join '') -match '"ok": true') }
function Playwright-Ready { (Has-Mcp 'playwright') -or (Has-Plugin 'playwright') }
function Context7-Ready   { (Has-Mcp 'context7') -or (Has-Plugin 'context7') }
function Humanizer-Ready  { (Has-Skill 'humanizer') -or (Has-Plugin 'humanizer') }
function Superpowers-Ready { Has-Plugin 'superpowers' 'claude-plugins-official' }

function Line($name, [bool]$ready) { if ($ready) { "ok|$name" } else { "нет|$name" } }
function Do-Check {
  Line 'graphify' ([bool](Graphify-Ready))
  Line 'playwright' ([bool](Playwright-Ready))
  Line 'find-skills' ([bool](Has-Skill 'find-skills'))
  Line 'agent-reach' ([bool](AgentReach-Ready))
  Line 'humanizer' ([bool](Humanizer-Ready))
  Line 'context7' ([bool](Context7-Ready))
  Line 'superpowers' ([bool](Superpowers-Ready))
}
function Do-BonusCheck {
  Line 'teardown' ([bool](Has-Skill 'teardown'))
  Line 'anatomy' ([bool](Has-Skill 'anatomy'))
  Line 'games' ([bool](Has-Skill 'router'))
}

# ---------- скачивание строго на закреплённом коммите ----------
function Git-Pinned($repo, $sha, $dir) {
  if (-not (Get-Command git -ErrorAction SilentlyContinue)) { return $false }
  git clone -q --no-recurse-submodules -c protocol.file.allow=never "https://github.com/$repo.git" $dir *> $null
  if ($LASTEXITCODE -ne 0) { return $false }
  git -C $dir checkout -q $sha *> $null
  if ($LASTEXITCODE -ne 0) { return $false }
  if ((git -C $dir rev-parse HEAD) -ne $sha) { return $false }
  $links = @(Get-ChildItem -LiteralPath $dir -Recurse -Force -ErrorAction SilentlyContinue | Where-Object { ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -and $_.FullName -notmatch '[\\/]\.git[\\/]' })
  return ($links.Count -eq 0)
}
$SkillsBin = "$ToolsDir\node_modules\.bin\skills.cmd"
function Need-SkillsCli {
  if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Wait-For 'git' 'нужен Git, см. навык kompyuter'; return $false }
  if (-not (Node-Fresh)) { Wait-For 'Node.js 22.20+' 'нужен для установки навыков, обновить по навыку kompyuter'; return $false }
  if (-not (Test-Path -LiteralPath $SkillsBin)) {
    New-Item -ItemType Directory -Force $ToolsDir | Out-Null
    npm.cmd install --prefix $ToolsDir --registry https://registry.npmjs.org/ --userconfig NUL --ignore-scripts --no-audit --no-fund $SkillsCli *> $null
  }
  if (-not (Test-Path -LiteralPath $SkillsBin)) { Fail 'установщик навыков' "npm install $SkillsCli"; return $false }
  return $true
}
function Skill-Pinned($spec, $name, $label) {
  if (-not $label) { $label = $name }
  if (Has-Skill $name) { Ok $label; return }
  if (-not (Need-SkillsCli)) { return }
  $dir = Join-Path $Work $name
  if (-not (Git-Pinned $spec.Repo $spec.Sha $dir)) { Fail $label 'не скачалось на закреплённом коммите'; return }
  & $SkillsBin add $dir --skill $name -g -a claude-code -y --copy *> $null
  if (Has-Skill $name) { Done $label } else { Fail $label 'npx skills add' }
}
function Need-Uv {
  if (Get-Command uv -ErrorAction SilentlyContinue) { return $true }
  Wait-For 'uv' 'маленькая программа-установщик; ставить только после «да» ученика, см. SKILL.md'
  return $false
}

# ---------- установка семи инструментов ----------
function Install-FindSkills { Skill-Pinned $FindSkills 'find-skills' $null }
function Install-Humanizer { if (Humanizer-Ready) { Ok 'humanizer'; return }; Skill-Pinned $Humanizer 'humanizer' $null }
function Install-Graphify {
  if (Graphify-Ready) { Ok 'graphify'; return }
  if (-not (Need-Uv)) { return }
  $before = Settings-Hash
  # --no-build: только готовые сборки (wheel), без запуска сборочного кода; --exclude-newer: зависимости не новее даты проверки
  uv tool install --force --exclude-newer $FreezeDate --no-build $GraphifyPkg --python $GraphifyPython *> $null
  if (Get-Command graphify -ErrorAction SilentlyContinue) { graphify install *> $null }
  Settings-Guard 'graphify' $before
  if (Graphify-Ready) { Done 'graphify' } else { Fail 'graphify' "uv tool install $GraphifyPkg; нужен Python 3.11.5–3.14, у uv свой 3.13" }
}
function Install-AgentReach {
  if (AgentReach-Ready) { Ok 'agent-reach'; return }
  if (-not (Need-Uv)) { return }
  $zip = Join-Path $Work 'agent-reach.zip'
  $before = Settings-Hash
  try { Invoke-WebRequest -Uri $AgentReachUrl -OutFile $zip -TimeoutSec 120 } catch { Fail 'agent-reach' 'не скачался релиз v1.6.1'; return }
  if ((Get-FileHash -Algorithm SHA256 -LiteralPath $zip).Hash.ToLower() -ne $AgentReachSha256) { Fail 'agent-reach' 'контрольная сумма релиза не совпала, не ставлю'; return }
  uv tool install --force --exclude-newer $FreezeDate $zip *> $null
  # setup докачивает инструменты каналов по умолчанию (bilibili-cli, ffmpeg, свой Node для V2EX); версии их задаёт сам Agent Reach
  if (Get-Command agent-reach -ErrorAction SilentlyContinue) { agent-reach setup *> $null }
  Settings-Guard 'agent-reach' $before
  if (AgentReach-Ready) { Done 'agent-reach' } else { Fail 'agent-reach' 'uv tool install из релиза v1.6.1 или agent-reach setup' }
}
function Install-Playwright {
  if (Playwright-Ready) { Ok 'playwright'; return }
  $cl = Find-Claude; if (-not $cl) { Fail 'playwright' 'команда claude не найдена'; return }
  if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) { Wait-For 'Node.js' 'нужен npm, см. навык kompyuter'; return }
  New-Item -ItemType Directory -Force $McpDir | Out-Null
  npm.cmd install --prefix $McpDir --registry https://registry.npmjs.org/ --userconfig NUL --ignore-scripts --no-audit --no-fund $PlaywrightPkg *> $null
  $bin = "$McpDir\node_modules\.bin\playwright-mcp.cmd"
  if (Test-Path -LiteralPath $bin) { & $cl mcp add --scope user playwright -- $bin --isolated *> $null }
  if (Playwright-Ready) { Done 'playwright' } else { Fail 'playwright' "npm install $PlaywrightPkg или claude mcp add" }
}
function Install-Context7 {
  if (Context7-Ready) { Ok 'context7'; return }
  $cl = Find-Claude; if (-not $cl) { Fail 'context7' 'команда claude не найдена'; return }
  & $cl mcp add --scope user --transport http context7 $Context7Url *> $null
  if (Context7-Ready) { Done 'context7' } else { Fail 'context7' 'claude mcp add --transport http context7' }
}
function Install-Superpowers {
  if (Superpowers-Ready) { Ok 'superpowers'; return }
  $cl = Find-Claude; if (-not $cl) { Fail 'superpowers' 'команда claude не найдена'; return }
  & $cl plugin marketplace add anthropics/claude-plugins-official *> $null
  & $cl plugin install superpowers@claude-plugins-official *> $null
  if (Superpowers-Ready) { Done 'superpowers' } else { Fail 'superpowers' 'claude plugin install superpowers@claude-plugins-official' }
}

# ---------- бонус: только по просьбе ученика ----------
function Bonus-Teardown {
  if (Has-Skill 'teardown') { Ok 'teardown'; return }
  Skill-Pinned $Teardown 'teardown' $null
  if (-not (Has-Skill 'teardown')) { return }
  $sd = "$HOME\.claude\skills\teardown"
  Push-Location $sd
  # Не `npm install` из SKILL.md Teardown: ставим по lock-файлу и без скриптов установки.
  npm.cmd ci --ignore-scripts --userconfig NUL --registry https://registry.npmjs.org/ --no-audit --no-fund *> $null
  $okCi = ($LASTEXITCODE -eq 0)
  if ($okCi) { npx.cmd playwright install chromium *> $null; $okCi = ($LASTEXITCODE -eq 0) }
  Pop-Location
  if ($okCi) { 'поставил: библиотеки Teardown и браузер для проверки' } else { Fail 'teardown (библиотеки)' "npm ci и npx playwright install chromium в $sd" }
}
function Bonus-Anatomy {
  if (Has-Skill 'anatomy') { Ok 'anatomy'; return }
  if (-not (Need-SkillsCli)) { return }
  $dir = Join-Path $Work 'anatomy'
  if (-not (Git-Pinned $Anatomy.Repo $Anatomy.Sha $dir)) { Fail 'anatomy' 'не скачалось на закреплённом коммите'; return }
  Remove-Item -LiteralPath "$dir\scripts\publish.mjs", "$dir\scripts\publish.test.mjs", "$dir\references\publish.md" -Force -ErrorAction SilentlyContinue   # публикацию в чужую галерею не ставим
  & $SkillsBin add $dir --skill anatomy -g -a claude-code -y --copy *> $null
  if (Has-Skill 'anatomy') { Done 'anatomy' } else { Fail 'anatomy' 'npx skills add' }
}
function Bonus-Games($engine) {
  if (-not $engine) { $engine = 'web' }
  $folder = switch ($engine) { 'godot' { 'godot' } 'unity' { 'unity' } 'unreal' { 'unreal' } { $_ -in 'web','phaser','threejs','pixi' } { 'web-engines' } default { $null } }
  if (-not $folder) { 'движок не из списка: godot, unity, unreal, web'; exit 3 }
  if (-not (Need-SkillsCli)) { return }
  $dir = Join-Path $Work 'games'
  if (-not (Git-Pinned $Games.Repo $Games.Sha $dir)) { Fail 'игровые навыки' 'не скачалось на закреплённом коммите'; return }
  $names = @('router') + @(Get-ChildItem -LiteralPath "$dir\skills\$folder" -Directory | Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'SKILL.md') } | ForEach-Object { $_.Name })
  & $SkillsBin add $dir --skill @names -g -a claude-code -y --copy *> $null
  if (Has-Skill 'router') { Done "игровые навыки ($engine): $($names.Count) шт. вместе с роутером" } else { Fail 'игровые навыки' 'npx skills add' }
}

# ---------- запуск ----------
try {
  switch ($Command) {
    'check' { Do-Check; exit 0 }
    'bonus-check' { Do-BonusCheck; exit 0 }
    'install' {
      switch ($(if ($Arg1) { $Arg1 } else { 'all' })) {
        'graphify' { Install-Graphify } 'playwright' { Install-Playwright } 'find-skills' { Install-FindSkills }
        'agent-reach' { Install-AgentReach } 'humanizer' { Install-Humanizer } 'context7' { Install-Context7 }
        'superpowers' { Install-Superpowers }
        'all' { Install-FindSkills; Install-Humanizer; Install-Playwright; Install-Context7; Install-Superpowers; Install-Graphify; Install-AgentReach }
        default { "неизвестный инструмент: $Arg1"; exit 3 }
      }
    }
    'bonus' {
      switch ($Arg1) {
        'teardown' { Bonus-Teardown } 'anatomy' { Bonus-Anatomy } 'games' { Bonus-Games $Arg2 }
        default { 'бонус: teardown | anatomy | games [godot|unity|unreal|web]'; exit 3 }
      }
    }
    default { 'команды: check | install <имя|all> | bonus-check | bonus <teardown|anatomy|games>'; exit 3 }
  }
  "ошибок: $($script:Fails), ждёт ответа ученика: $($script:Waits)"
  if ($script:Fails -gt 0) { exit 1 }
  if ($script:Waits -gt 0) { exit 2 }
  exit 0
} finally {
  Remove-Item -LiteralPath $Work -Recurse -Force -ErrorAction SilentlyContinue
}
