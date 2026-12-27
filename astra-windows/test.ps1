# Проверка на настоящей Windows: установка, запуск, снимки экрана, удаление.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
function Shot($name) {
  $b = [System.Windows.Forms.SystemInformation]::VirtualScreen
  $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
  [System.Drawing.Graphics]::FromImage($bmp).CopyFromScreen($b.Left, $b.Top, 0, 0, $bmp.Size)
  $jpg = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg'
  $q = New-Object System.Drawing.Imaging.EncoderParameters 1
  $q.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 55L
  $m = New-Object IO.MemoryStream; $bmp.Save($m, $jpg, $q)
  # Снимок печатается в журнал, чтобы его можно было посмотреть без скачивания.
  $t = [Convert]::ToBase64String($m.ToArray())
  for ($i = 0; $i -lt $t.Length; $i += 3000) { "SHOT $name " + $t.Substring($i, [Math]::Min(3000, $t.Length - $i)) }
}
# Итог каждой проверки виден и в журнале, и на странице сборки.
function Check($ok, $what) { if ($ok) { "::notice::OK    $what" } else { "::error::FAIL  $what"; $script:failed = $true } }

$ui = Start-Process .\AstraSetup.exe -PassThru
Start-Sleep 12; Shot '1-setup'
Stop-Process -Id $ui.Id -Force; Start-Sleep 2

$p = Start-Process .\AstraSetup.exe /S -PassThru -Wait
Check ($p.ExitCode -eq 0) "установка (код $($p.ExitCode))"
$dir = "$env:LOCALAPPDATA\Programs\Astra"; $exe = "$dir\astra.exe"
Check (Test-Path "$([Environment]::GetFolderPath('Desktop'))\Астра.lnk") 'ярлык на рабочем столе'
$info = (Get-Item $exe).VersionInfo
Check ($info.ProductName -eq 'Астра' -and $info.FileDescription -eq 'Астра') "описание файла: $($info.ProductName) / $($info.CompanyName)"

# Маленький сервер: страницы с данными на 30 МБ. Первая строка — как браузер представляется сайтам.
$job = Start-Job { $l = New-Object Net.HttpListener; $l.Prefixes.Add('http://127.0.0.1:8123/'); $l.Prefixes.Add('http://localhost:8123/'); $l.Start(); $first = $true
  while ($true) { $c = $l.GetContext(); if ($first) { $c.Request.UserAgent; $first = $false }
    $b = [Text.Encoding]::UTF8.GetBytes("<meta charset=utf-8><title>Страница $($c.Request.Url.AbsolutePath)</title><h1>Astra test page</h1><script>window.x=[];for(let i=0;i<4e6;i++)x.push(i+.5)</script>")
    try { $c.Response.ContentType = 'text/html'; $c.Response.OutputStream.Write($b, 0, $b.Length); $c.Response.Close() } catch {} } }

# Собственная память процессов: общие библиотеки не считаются по нескольку раз.
function Memory($folder, $what) {
  $set = @{}; Get-CimInstance Win32_PerfFormattedData_PerfProc_Process | ForEach-Object { $set[[int]$_.IDProcess] = $_.WorkingSetPrivate / 1MB }
  $list = Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -like "$folder*" }
  $parts = $list | ForEach-Object { $kind = if ($_.CommandLine -match '-contentproc') { ($_.CommandLine -split ' ')[-1] } else { $_.Name }; "$kind $([int]$set[[int]$_.ProcessId])" }
  $sum = [int]($list | ForEach-Object { $set[[int]$_.ProcessId] } | Measure-Object -Sum).Sum
  "::notice::ПАМЯТЬ $what`: $sum МБ, процессов $(@($list).Count) ($($parts -join ', '))"
}
function Stop-All($folder) { Get-Process | Where-Object { $_.Path -like "$folder*" } | Stop-Process -Force -ErrorAction SilentlyContinue; Start-Sleep 4 }
function Pages($program, $extra) { foreach ($i in 1..8) { $h = if ($i % 2) { '127.0.0.1' } else { 'localhost' }; Start-Process $program -ArgumentList ($extra + @('-new-tab', "http://${h}:8123/$i")); Start-Sleep 2 }; Start-Sleep 8 }
Add-Type -Namespace U -Name M -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetCursorPos(int x,int y); [DllImport("user32.dll")] public static extern void mouse_event(int f,int x,int y,int d,int e);'

Start-Process $exe
Start-Sleep 35; Shot '2-start'; Memory $dir 'Астра, пустая'
$all = Get-Process | Where-Object { $_.Path -like "$dir*" }
$all | Group-Object Name | ForEach-Object { "      процесс $($_.Name): $($_.Count)" }
Check (@($all | Where-Object Name -eq 'astra').Count -gt 1) 'браузер работает как astra.exe'
Check (-not (Get-Process firefox -ErrorAction SilentlyContinue)) 'процессов firefox.exe нет'
Check (Test-Path "$env:APPDATA\Astra") 'данные лежат в папке Astra'
Check (-not (Test-Path "$env:APPDATA\Mozilla\Firefox\Profiles")) 'папка Firefox не создана'
$main = $all | Where-Object MainWindowHandle -ne 0 | Select-Object -First 1
Check ([bool]$main) "окно: $($main.MainWindowTitle)"

function Click($x, $y) { [U.M]::SetCursorPos($x, $y); Start-Sleep -Milliseconds 300; [U.M]::mouse_event(2, 0, 0, 0, 0); [U.M]::mouse_event(4, 0, 0, 0, 0); Start-Sleep 2 }
Click 32 30; Shot '3-menu'
[System.Windows.Forms.SendKeys]::SendWait('{ESC}'); Start-Sleep 1; [System.Windows.Forms.SendKeys]::SendWait('^ '); Start-Sleep 2; Shot '4-palette'
[System.Windows.Forms.SendKeys]::SendWait('{ESC}'); Start-Sleep 1
Click 176 30; Shot '4-space'; Click 74 30 # второе пространство и обратно
Pages $exe @(); Shot '5-pages'; Memory $dir 'Астра, 8 страниц'
Start-Process $exe -ArgumentList '-new-tab', 'about:preferences'; Start-Sleep 8; Shot '6-preferences'
$ua = Receive-Job $job
$ua = @($ua)[0]; Check ($ua -match 'Firefox/\d+') "представляется сайтам: $ua"
if ($main) { $main.Refresh(); Check (-not $main.HasExited) 'браузер не упал' }

Stop-All $dir

# Для сравнения: та же «Астра» без отдельного процесса видеокарты и обычный Firefox, если он есть на машине.
$alt = "$env:TEMP\alt"; New-Item -ItemType Directory $alt | Out-Null
'user_pref("layers.gpu-process.enabled", false);' | Set-Content "$alt\user.js"
Start-Process $exe -ArgumentList '-profile', $alt; Start-Sleep 25; Memory $dir 'Астра без процесса видеокарты, пустая'; Stop-All $dir
$fox = "$env:ProgramFiles\Mozilla Firefox"
if (Test-Path "$fox\firefox.exe") {
  $ff = "$env:TEMP\ff"; New-Item -ItemType Directory $ff | Out-Null
  Start-Process "$fox\firefox.exe" -ArgumentList '-profile', $ff; Start-Sleep 35; Memory $fox "Firefox $((Get-Item "$fox\firefox.exe").VersionInfo.ProductVersion), пустой"
  Pages "$fox\firefox.exe" @('-profile', $ff); Memory $fox 'Firefox, 8 страниц'; Stop-All $fox
} else { 'Firefox на машине не найден' }
Start-Process "$dir\Uninstall.exe" /S -Wait; Start-Sleep 12
Check (-not (Test-Path $exe)) 'удаление'
if ($failed) { exit 1 }
