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

# Маленький сервер: проверяем, что страницы открываются, и смотрим, как браузер представляется сайтам.
$job = Start-Job { $l = New-Object Net.HttpListener; $l.Prefixes.Add('http://127.0.0.1:8123/'); $l.Start(); $c = $l.GetContext(); $c.Request.UserAgent
  $b = [Text.Encoding]::UTF8.GetBytes('<title>ok</title><h1>Astra test page</h1>'); $c.Response.OutputStream.Write($b, 0, $b.Length); $c.Response.Close(); Start-Sleep 2 }

Start-Process $exe
Start-Sleep 35; Shot '2-start'
$all = Get-Process | Where-Object { $_.Path -like "$dir*" }
$all | Group-Object Name | ForEach-Object { "      процесс $($_.Name): $($_.Count)" }
Check (@($all | Where-Object Name -eq 'astra').Count -gt 1) 'браузер работает как astra.exe'
Check (-not (Get-Process firefox -ErrorAction SilentlyContinue)) 'процессов firefox.exe нет'
Check (Test-Path "$env:APPDATA\Astra") 'данные лежат в папке Astra'
Check (-not (Test-Path "$env:APPDATA\Mozilla\Firefox\Profiles")) 'папка Firefox не создана'
$main = $all | Where-Object MainWindowHandle -ne 0 | Select-Object -First 1
Check ([bool]$main) "окно: $($main.MainWindowTitle)"

$n = 3
foreach ($url in 'http://127.0.0.1:8123/', 'about:preferences', 'about:preferences#privacy', 'about:preferences#general', 'about:addons') {
  Start-Process $exe -ArgumentList '-new-tab', $url
  Start-Sleep 10; Shot "$n-$($url -replace '\W+', '_')"; $n++
}
$ua = Receive-Job $job
Check ($ua -match 'Firefox/\d+') "представляется сайтам: $ua"
if ($main) { $main.Refresh(); Check (-not $main.HasExited) 'браузер не упал' }

Get-Process | Where-Object { $_.Path -like "$dir*" } | Stop-Process -Force -ErrorAction SilentlyContinue; Start-Sleep 4
Start-Process "$dir\Uninstall.exe" /S -Wait; Start-Sleep 12
Check (-not (Test-Path $exe)) 'удаление'
if ($failed) { exit 1 }
