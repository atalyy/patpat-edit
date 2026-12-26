$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
$target=Join-Path $root 'test-output'
New-Item -Path $target -ItemType Directory -Force | Out-Null
$package=Join-Path $env:LOCALAPPDATA 'Microsoft/WinGet/Packages'
$ffmpeg=Get-Command ffmpeg.exe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source
if(-not $ffmpeg) {
    $ffmpeg=Get-ChildItem -Path "$package/Gyan.FFmpeg_*/ffmpeg-*/bin/ffmpeg.exe" | Select-Object -First 1 -ExpandProperty FullName
}
if(-not $ffmpeg){throw 'Install FFmpeg first.'}
Add-Type -AssemblyName System.Speech
$voice=[System.Speech.Synthesis.SpeechSynthesizer]::new()
$voice.SetOutputToWaveFile((Join-Path $target 'speech.wav'))
$voice.Speak('Welcome to the PatPat Edit studio. This is the first part of the sound check.')
$voice.Dispose()
py -3.12 "$PSScriptRoot/scene.py" (Join-Path $target 'scene.ppm')
if($LASTEXITCODE -ne 0){throw 'Scene generation failed.'}
Push-Location -LiteralPath $target
try {
    & $ffmpeg -y -v error -loop 1 -framerate 30 -i scene.ppm -i speech.wav -i speech.wav -f lavfi -t 2.4 -i 'anullsrc=r=22050:cl=mono' -filter_complex '[1:a][3:a][2:a]concat=n=3:v=0:a=1[a];[0:v]scale=960:540[v]' -map '[v]' -map '[a]' -shortest -c:v libx264 -pix_fmt yuv420p -c:a aac 'Studio Check.mp4'
    if($LASTEXITCODE -ne 0){throw 'Fixture encoding failed.'}
} finally {Pop-Location}
