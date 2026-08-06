Add-Type -AssemblyName System.Drawing
$srcPath = Join-Path $PSScriptRoot "..\public\icons\logo-source.jpg"
$src = [System.Drawing.Image]::FromFile((Resolve-Path $srcPath))
$outDir = Join-Path $PSScriptRoot "..\public\icons"
foreach ($size in 16, 48, 128) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.Clear([System.Drawing.Color]::FromArgb(20, 18, 24))
  $g.DrawImage($src, 0, 0, $size, $size)
  $out = Join-Path $outDir "icon$size.png"
  $bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose()
  $bmp.Dispose()
  Write-Host "wrote $out"
}
$src.Dispose()
