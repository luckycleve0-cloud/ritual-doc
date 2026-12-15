# Сборка портативной версии «Ритуал-Док».
# Использование: powershell -ExecutionPolicy Bypass -File tools\build-portable.ps1 [-Name "Ритуал-Док"]

param([string]$Name = 'Ритуал-Док')

$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$electronDist = Join-Path $root 'node_modules\electron\dist'
$outRoot = Join-Path $root 'dist'
$dest = Join-Path $outRoot $Name
$exe = Join-Path $dest 'Ритуал-Док.exe'

if (-not (Test-Path $electronDist)) {
  throw "Не найден Electron: $electronDist. Выполните npm install."
}

if (Test-Path $dest) {
  $resolved = (Resolve-Path $dest).Path
  if (-not $resolved.StartsWith((Resolve-Path $outRoot).Path)) {
    throw "Отказ: неожиданный путь удаления $resolved"
  }
  Remove-Item -LiteralPath $dest -Recurse -Force
}
New-Item -ItemType Directory -Path $dest -Force | Out-Null

Write-Host 'Копирование Electron...'
Copy-Item -Path (Join-Path $electronDist '*') -Destination $dest -Recurse -Force
Rename-Item -LiteralPath (Join-Path $dest 'electron.exe') -NewName 'Ритуал-Док.exe'

$appDir = Join-Path $dest 'resources\app'
New-Item -ItemType Directory -Path $appDir -Force | Out-Null
foreach ($item in @('main.js', 'preload.js', 'package.json', 'README.md', 'renderer', 'src', 'assets')) {
  Copy-Item -Path (Join-Path $root $item) -Destination $appDir -Recurse -Force
}
Remove-Item -LiteralPath (Join-Path $dest 'resources\default_app.asar') -Force -ErrorAction SilentlyContinue

$rcedit = Join-Path $root 'node_modules\rcedit\bin\rcedit-x64.exe'
if (Test-Path $rcedit) {
  Write-Host 'Запись иконки и метаданных...'
  & $rcedit $exe `
    --set-icon (Join-Path $root 'assets\icon.ico') `
    --set-file-version '1.0.0.0' `
    --set-product-version '1.0.0.0' `
    --set-version-string 'ProductName' 'Ритуал-Док' `
    --set-version-string 'FileDescription' 'Учёт договоров и документов ритуальных услуг' `
    --set-version-string 'CompanyName' 'ИП Булатова Д.С.' | Out-Null
}

$launcher = Join-Path $dest 'Запустить Ритуал-Док.cmd'
@'
@echo off
for %%f in ("%~dp0*.exe") do start "" "%%~ff" --no-sandbox
'@ | Set-Content -LiteralPath $launcher -Encoding ASCII

$readme = Join-Path $dest 'Как запустить.txt'
@'
Ритуал-Док — учёт договоров и документов.

Запуск:
  Ритуал-Док.exe            обычный запуск
  Запустить Ритуал-Док.cmd  запуск с флагом --no-sandbox

Если обычный запуск не открывает окно, используйте .cmd-файл.
Данные хранятся в %APPDATA%\Ритуал-Док\library
'@ | Set-Content -LiteralPath $readme -Encoding UTF8

Write-Host ''
Write-Host "Готово: $dest"
Write-Host "Размер: $([math]::Round((Get-ChildItem $dest -Recurse -File | Measure-Object Length -Sum).Sum / 1MB)) МБ"
