# Rün Asistanı kurulumu: uygulama simgesini üretir ve masaüstüne kısayol koyar.
# Klasörü başka yere taşırsan bu betiği yeniden çalıştır (kur.bat).
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$dir = $PSScriptRoot
$png = Join-Path $dir 'public\icon.png'
$ico = Join-Path $dir 'icon.ico'

# 256x256 simge: koyu zemin, altın halka ve rün işareti
$bmp = New-Object System.Drawing.Bitmap 256, 256
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = 'AntiAlias'
$g.Clear([System.Drawing.Color]::Transparent)
$bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush ([System.Drawing.Point]::new(0, 0)), ([System.Drawing.Point]::new(0, 256)), ([System.Drawing.Color]::FromArgb(255, 9, 20, 40)), ([System.Drawing.Color]::FromArgb(255, 1, 10, 19))
$g.FillEllipse($bg, 8, 8, 240, 240)
$gold = [System.Drawing.Color]::FromArgb(255, 200, 170, 110)
$g.DrawEllipse((New-Object System.Drawing.Pen $gold, 12), 14, 14, 228, 228)
$teal = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(255, 10, 200, 185)), 14
$teal.StartCap = 'Round'; $teal.EndCap = 'Round'; $teal.LineJoin = 'Round'
# Elmas biçimli rün + ortadan geçen çizgi
$pts = [System.Drawing.Point[]]@([System.Drawing.Point]::new(128, 52), [System.Drawing.Point]::new(190, 128), [System.Drawing.Point]::new(128, 204), [System.Drawing.Point]::new(66, 128))
$g.DrawPolygon($teal, $pts)
$g.DrawLine((New-Object System.Drawing.Pen $gold, 12), 128, 84, 128, 172)
$g.FillEllipse((New-Object System.Drawing.SolidBrush $gold), 114, 114, 28, 28)
$g.Dispose()
$bmp.Save($png, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()

# PNG gömülü .ico (Windows Vista ve sonrası destekler)
$data = [System.IO.File]::ReadAllBytes($png)
$ms = New-Object System.IO.MemoryStream
$w = New-Object System.IO.BinaryWriter $ms
$w.Write([UInt16]0); $w.Write([UInt16]1); $w.Write([UInt16]1)
$w.Write([byte]0); $w.Write([byte]0); $w.Write([byte]0); $w.Write([byte]0)
$w.Write([UInt16]1); $w.Write([UInt16]32); $w.Write([UInt32]$data.Length); $w.Write([UInt32]22)
$w.Write($data)
[System.IO.File]::WriteAllBytes($ico, $ms.ToArray())

# Masaüstü kısayolu
$desktop = [Environment]::GetFolderPath('Desktop')
$lnk = Join-Path $desktop 'Rün Asistanı.lnk'
$sh = New-Object -ComObject WScript.Shell
$s = $sh.CreateShortcut($lnk)
$exe = Join-Path $dir 'dist\RunAsistani.exe'
if (-not (Test-Path $exe)) { throw 'dist\RunAsistani.exe yok; önce build.bat çalıştır.' }
$s.TargetPath = $exe
$s.WorkingDirectory = $dir
$s.IconLocation = "$ico,0"
$s.Description = 'League of Legends rün ve eşya asistanı'
$s.Save()
Write-Host "Kısayol oluşturuldu: $lnk" -ForegroundColor Green
