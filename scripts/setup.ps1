param(
    [Parameter(Mandatory)]
    [string]$Runtime,
    [switch]$Captions
)
$ErrorActionPreference = 'Stop'
function Install-Package([string]$Id) {
    & winget install --id $Id --exact --source winget --accept-source-agreements --accept-package-agreements --disable-interactivity
    if ($LASTEXITCODE -ne 0) {
        throw "WinGet could not install $Id ($LASTEXITCODE)."
    }
}
if (-not (Get-Command ffmpeg.exe -ErrorAction SilentlyContinue) -or -not (Get-Command ffprobe.exe -ErrorAction SilentlyContinue)) {
    $links = Join-Path $env:LOCALAPPDATA 'Microsoft/WinGet/Links'
    $packages = Join-Path $env:LOCALAPPDATA 'Microsoft/WinGet/Packages'
    $installed = Get-ChildItem -Path "$packages/Gyan.FFmpeg_*/ffmpeg-*/bin/ffmpeg.exe" -ErrorAction SilentlyContinue
    if (-not $installed -and -not ((Test-Path (Join-Path $links 'ffmpeg.exe')) -and (Test-Path (Join-Path $links 'ffprobe.exe')))) {
        Install-Package 'Gyan.FFmpeg'
    }
}
if (-not (Get-Command py.exe -ErrorAction SilentlyContinue)) {
    Install-Package 'Python.Python.3.12'
}
$launcher = Get-Command py.exe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source
if (-not $launcher) {
    $launcher = @("$env:LOCALAPPDATA/Programs/Python/Launcher/py.exe", "$env:WINDIR/py.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
}
if (-not $launcher) { throw 'Restart PatPat Edit after installing Python.' }
if ($Captions) {
    $venv = Join-Path $Runtime 'whisper'
    & $launcher -3.12 -c 'import sys'
    if ($LASTEXITCODE -ne 0) { Install-Package 'Python.Python.3.12' }
    & $launcher -3.12 -m venv $venv
    if ($LASTEXITCODE -ne 0) { throw 'Could not create the transcription environment.' }
    $python = Join-Path $venv 'Scripts/python.exe'
    & $python -m pip install --only-binary=:all: faster-whisper==1.2.1
    if ($LASTEXITCODE -ne 0) { throw 'Could not install Faster-Whisper.' }
    $env:HF_HUB_DISABLE_XET = '1'
    & $python -c "import sys; from faster_whisper.utils import download_model; download_model('tiny', cache_dir=sys.argv[1])" (Join-Path $Runtime 'models')
    if ($LASTEXITCODE -ne 0) { throw 'Could not download the Whisper tiny model.' }
}
