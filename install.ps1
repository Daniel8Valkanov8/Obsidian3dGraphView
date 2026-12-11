<#
  Nexus за Obsidian - инсталатор (Windows / PowerShell)

  Слага във vault-а:
    - темата Nexus            -> .obsidian\themes\Nexus
    - анимациите nexus-motion -> .obsidian\snippets
    - плъгина New 3D Graph    -> .obsidian\plugins\new-3d-graph (сваля се от официалния GitHub release)
    - Nexus Graph FX          -> .obsidian\plugins\nexus-graph-fx (холографски точки + червени сигнали по връзките)
    - настройките на 3D графа (ако вече имаш свои, не ги пипа без -Force)
  и ги включва в appearance.json и community-plugins.json.

  Затвори Obsidian преди пускане, после:
    powershell -ExecutionPolicy Bypass -File .\install.ps1 -VaultPath "C:\път\до\твоя\vault"
#>
param(
    [Parameter(Mandatory = $true)] [string]$VaultPath,
    [string]$GraphVersion = '2.8.3',
    [switch]$Force
)
$ErrorActionPreference = 'Stop'
$src = $PSScriptRoot
$ob  = Join-Path $VaultPath '.obsidian'
if (-not (Test-Path $ob)) { throw "Не намирам $ob - това vault на Obsidian ли е?" }
if (Get-Process Obsidian -ErrorAction SilentlyContinue) { Write-Warning "Obsidian е отворен - затвори го, иначе може да презапише настройките." }

$utf8 = New-Object Text.UTF8Encoding $false
function Read-Json($p, $default) { if (Test-Path $p) { Get-Content $p -Raw | ConvertFrom-Json } else { $default } }

# 1. тема и snippet
New-Item -ItemType Directory -Force "$ob\themes\Nexus", "$ob\snippets" | Out-Null
Copy-Item "$src\themes\Nexus\*" "$ob\themes\Nexus\" -Force
Copy-Item "$src\snippets\nexus-motion.css" "$ob\snippets\" -Force
Write-Host "Тема и анимации - копирани" -ForegroundColor Green

# 2. плъгин New 3D Graph от GitHub
$pd = "$ob\plugins\new-3d-graph"
New-Item -ItemType Directory -Force $pd | Out-Null
$base = "https://github.com/Apoo711/obsidian-3d-graph/releases/download/$GraphVersion"
foreach ($f in 'manifest.json', 'main.js', 'styles.css') {
    Invoke-WebRequest "$base/$f" -OutFile "$pd\$f" -UseBasicParsing
}
if ($Force -or -not (Test-Path "$pd\data.json")) {
    Copy-Item "$src\plugins\new-3d-graph\data.json" "$pd\data.json" -Force
    Write-Host "New 3D Graph $GraphVersion + настройки - инсталирани" -ForegroundColor Green
} else {
    Write-Host "New 3D Graph $GraphVersion - инсталиран (старите ти настройки са запазени; -Force ги заменя)" -ForegroundColor Green
}

# 3. appearance.json: тема + snippet + тъмен режим
$ap = Read-Json "$ob\appearance.json" ([pscustomobject]@{})
$ap | Add-Member -Force NoteProperty theme 'obsidian'
$ap | Add-Member -Force NoteProperty cssTheme 'Nexus'
$ap | Add-Member -Force NoteProperty accentColor '#22d3ee'
$sn = @(); if ($ap.PSObject.Properties.Name -contains 'enabledCssSnippets') { $sn = @($ap.enabledCssSnippets) }
if ($sn -notcontains 'nexus-motion') { $sn += 'nexus-motion' }
$ap | Add-Member -Force NoteProperty enabledCssSnippets $sn
[IO.File]::WriteAllText("$ob\appearance.json", ($ap | ConvertTo-Json -Depth 5), $utf8)

# 4. Nexus Graph FX (холографски точки + сигнали по връзките)
New-Item -ItemType Directory -Force "$ob\plugins\nexus-graph-fx" | Out-Null
Copy-Item "$src\plugins\nexus-graph-fx\main.js", "$src\plugins\nexus-graph-fx\manifest.json" "$ob\plugins\nexus-graph-fx\" -Force
Write-Host "Nexus Graph FX - инсталиран" -ForegroundColor Green

# 5. community-plugins.json (обикновен списък от имена)
$cp = New-Object System.Collections.Generic.List[string]
if (Test-Path "$ob\community-plugins.json") {
    foreach ($x in (Get-Content "$ob\community-plugins.json" -Raw | ConvertFrom-Json)) { foreach ($y in @($x)) { if ($y -is [string]) { $cp.Add($y) } } }
}
foreach ($id in 'new-3d-graph', 'nexus-graph-fx') { if (-not $cp.Contains($id)) { $cp.Add($id) } }
$json = '[' + (($cp | ForEach-Object { '"' + $_.Replace('"', '\"') + '"' }) -join ',') + ']'
[IO.File]::WriteAllText("$ob\community-plugins.json", $json, $utf8)

Write-Host "`nГотово. Отвори Obsidian; ако пита за community plugins - включи ги (Turn on community plugins)." -ForegroundColor Cyan
Write-Host "3D графът: иконката в лявата лента или Ctrl+P -> 'Open 3D Graph'."
