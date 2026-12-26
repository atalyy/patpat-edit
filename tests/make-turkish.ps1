$ErrorActionPreference='Stop'
# Windows must already have an installed Turkish speech synthesis voice.
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[Windows.Media.SpeechSynthesis.SpeechSynthesizer,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime] | Out-Null
[Windows.Media.SpeechSynthesis.SpeechSynthesisStream,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime] | Out-Null
$voice=[Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | Where-Object {$_.Language -eq 'tr-TR'} | Select-Object -First 1
if(-not $voice){ throw 'No installed Turkish Windows voice.' }
$synth=[Windows.Media.SpeechSynthesis.SpeechSynthesizer]::new()
$synth.Voice=$voice
$async=$synth.SynthesizeTextToStreamAsync('Merhaba. Pat Pat video düzenleme stüdyosuna hoş geldiniz. Bugün Türkçe altyazıları ve ses eşleşmesini kontrol ediyoruz.')
$asTask=[System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {$_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1} | Select-Object -First 1
$task=$asTask.MakeGenericMethod([Windows.Media.SpeechSynthesis.SpeechSynthesisStream]).Invoke($null,@($async))
$task.Wait()
$source=[System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($task.Result)
$target=Join-Path (Split-Path $PSScriptRoot -Parent) 'test-output'
$file=[IO.File]::Create((Join-Path $target 'speech-tr.wav'))
try{ $source.CopyTo($file) } finally { $file.Dispose(); $source.Dispose(); $synth.Dispose() }
$package=Join-Path $env:LOCALAPPDATA 'Microsoft/WinGet/Packages'
$ffmpeg=Get-Command ffmpeg.exe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source
if(-not $ffmpeg){$ffmpeg=Get-ChildItem -Path "$package/Gyan.FFmpeg_*/ffmpeg-*/bin/ffmpeg.exe" | Select-Object -First 1 -ExpandProperty FullName}
Push-Location -LiteralPath $target
try{
    & $ffmpeg -y -v error -loop 1 -framerate 30 -i scene.ppm -i speech-tr.wav -shortest -c:v libx264 -pix_fmt yuv420p -c:a aac 'Studio Check TR.mp4'
    if($LASTEXITCODE -ne 0){throw 'Turkish fixture encoding failed.'}
}finally{Pop-Location}
