$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$bitmap=[Drawing.Bitmap]::new(256,256)
$g=[Drawing.Graphics]::FromImage($bitmap)
$g.SmoothingMode='AntiAlias'
$g.Clear([Drawing.Color]::Transparent)
$purple=[Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml('#8257E8'))
$white=[Drawing.SolidBrush]::new([Drawing.Color]::White)
$g.FillEllipse($purple,8,8,240,240)
$points=[Drawing.Point[]]@([Drawing.Point]::new(92,65),[Drawing.Point]::new(185,128),[Drawing.Point]::new(92,191))
$g.FillPolygon($white,$points)
$png=[IO.MemoryStream]::new()
$bitmap.Save($png,[Drawing.Imaging.ImageFormat]::Png)
$file=[IO.File]::Create((Join-Path (Get-Location).Path 'assets/patpat.ico'))
$writer=[IO.BinaryWriter]::new($file)
try {
  $writer.Write([uint16]0)
  $writer.Write([uint16]1)
  $writer.Write([uint16]1)
  $writer.Write([uint32]0)
  $writer.Write([uint16]1)
  $writer.Write([uint16]32)
  $writer.Write([uint32]$png.Length)
  $writer.Write([uint32]22)
  $writer.Write($png.ToArray())
} finally {
  $writer.Dispose()
  $png.Dispose()
  $g.Dispose()
  $bitmap.Dispose()
}
