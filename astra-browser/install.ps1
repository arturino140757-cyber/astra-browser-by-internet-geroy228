# Установка «Астры» для Windows 10/11 (64 бит). Права администратора не нужны.
# Повторный запуск = обновление, профиль сохраняется.
param(
  [string]$Firefox,      # уже скачанный установщик Firefox (exe)
  [string]$Tor,          # уже скачанный Tor Expert Bundle (tar.gz)
  [switch]$Uninstall
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$root = Join-Path $env:LOCALAPPDATA 'Astra'
$app = Join-Path $root 'app'
$userProfile = Join-Path $root 'profile'
$links = @((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Астра.lnk'), (Join-Path ([Environment]::GetFolderPath('Programs')) 'Астра.lnk'))

function Assert-Closed {
  $running = Get-Process -Name firefox, tor -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($app, 'OrdinalIgnoreCase') }
  if ($running) { throw 'Сначала закройте все окна Астры и запустите установку снова.' }
}

function Get-LatestTorVersion([string]$html) {
  [regex]::Matches($html, 'href="(\d+(?:\.\d+)+)/"') | ForEach-Object { [version]$_.Groups[1].Value } | Sort-Object | Select-Object -Last 1
}

function Get-TorBundle([string]$to) {
  $base = 'https://dist.torproject.org/torbrowser/'
  $version = Get-LatestTorVersion (Invoke-WebRequest $base -UseBasicParsing -TimeoutSec 30).Content
  if (-not $version) { throw 'не найдена версия Tor' }
  $name = "tor-expert-bundle-windows-x86_64-$version.tar.gz"
  Invoke-WebRequest "$base$version/$name" -OutFile $to -UseBasicParsing
  $sumsFile = "$to.sums"
  Invoke-WebRequest "$base$version/sha256sums-signed-build.txt" -OutFile $sumsFile -UseBasicParsing
  $line = Get-Content $sumsFile | Where-Object { $_ -match ('\s\*?' + [regex]::Escape($name) + '$') } | Select-Object -First 1
  if (-not $line -or ($line -split '\s+')[0] -ne (Get-FileHash $to -Algorithm SHA256).Hash) { throw 'контрольная сумма Tor не совпала' }
}

if ($Uninstall) {
  Assert-Closed
  if (Test-Path $app) { Remove-Item $app -Recurse -Force }
  $links | Where-Object { Test-Path $_ } | Remove-Item
  Write-Host "Астра удалена. Ваши данные остались в папке $userProfile"
  return
}

if (-not [Environment]::Is64BitOperatingSystem) { throw 'Нужна 64-битная Windows 10 или 11.' }
Assert-Closed
$tmp = Join-Path ([IO.Path]::GetTempPath()) ("astra-" + [guid]::NewGuid().ToString('N'))
New-Item $tmp -ItemType Directory | Out-Null
try {
  if (-not $Firefox) {
    Write-Host 'Скачиваю Firefox с сайта Mozilla (около 80 МБ)'
    $Firefox = Join-Path $tmp 'firefox.exe'
    Invoke-WebRequest 'https://download.mozilla.org/?product=firefox-latest-ssl&os=win64&lang=ru' -OutFile $Firefox -UseBasicParsing
  }
  $Firefox = (Resolve-Path $Firefox).Path
  $signature = Get-AuthenticodeSignature $Firefox
  if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'O=Mozilla Corporation') { throw 'У файла Firefox нет верной подписи Mozilla. Установка остановлена.' }

  Write-Host 'Распаковываю'
  $unpacked = Join-Path $tmp 'ff'
  Start-Process $Firefox -ArgumentList "/ExtractDir=`"$unpacked`"" -Wait
  $core = Join-Path $unpacked 'core'
  if (-not (Test-Path (Join-Path $core 'firefox.exe'))) { throw 'Не удалось распаковать Firefox.' }
  Copy-Item (Join-Path $PSScriptRoot 'core\*') $core -Recurse -Force

  $torDir = Join-Path $core 'astra\tor'
  try {
    if (-not $Tor) {
      Write-Host 'Скачиваю Tor'
      $Tor = Join-Path $tmp 'tor.tar.gz'
      Get-TorBundle $Tor
    }
    $torTmp = Join-Path $tmp 'tor'
    New-Item $torTmp -ItemType Directory | Out-Null
    & "$env:SystemRoot\System32\tar.exe" -xf (Resolve-Path $Tor).Path -C $torTmp
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path (Join-Path $torTmp 'tor\tor.exe'))) { throw 'архив Tor не распаковался' }
    Copy-Item (Join-Path $torTmp 'tor') $torDir -Recurse
  } catch {
    $old = Join-Path $app 'astra\tor'
    if (Test-Path $old) { Copy-Item $old $torDir -Recurse }
    else { Write-Warning "Tor поставить не удалось: $($_.Exception.Message). Браузер работает, но без анонимного окна. Скачайте Tor Expert Bundle (windows x86_64) и запустите: install.bat -Tor путь\к\файлу.tar.gz" }
  }

  New-Item $userProfile -ItemType Directory -Force | Out-Null
  if (Test-Path $app) { Remove-Item $app -Recurse -Force }
  Move-Item $core $app

  $shell = New-Object -ComObject WScript.Shell
  foreach ($path in $links) {
    $link = $shell.CreateShortcut($path)
    $link.TargetPath = Join-Path $app 'firefox.exe'
    $link.Arguments = "-profile `"$userProfile`""
    $link.IconLocation = Join-Path $app 'astra\branding\astra.ico'
    $link.WorkingDirectory = $app
    $link.Save()
  }
  Write-Host 'Готово. Ярлык «Астра» лежит на рабочем столе.' -ForegroundColor Green
  Start-Process (Join-Path $app 'firefox.exe') -ArgumentList "-profile `"$userProfile`""
} finally {
  Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
}
