param(
    [ValidateSet('Codex', 'Claude')][string]$Target = 'Codex',
    [string]$Python,
    [switch]$SkipWhisper,
    [switch]$NoInstallFFmpeg
)
$ErrorActionPreference = 'Stop'
function Invoke-Checked([string]$Executable, [string[]]$CommandArgs) {
    $ErrorActionPreference = 'Continue'
    & $Executable @CommandArgs
    if ($LASTEXITCODE -ne 0) { throw "$Executable failed with exit code $LASTEXITCODE" }
}
function Test-Python([string]$Executable, [string[]]$Prefix = @()) {
    & $Executable @Prefix -c 'import sys; raise SystemExit(not ((3, 10) <= sys.version_info[:2] <= (3, 13)))' 2>$null
    return $LASTEXITCODE -eq 0
}

$pythonArgs = @()
if (!$Python) {
    if ((Get-Command py -ErrorAction SilentlyContinue) -and (Test-Python py @('-3.12'))) {
        $Python = 'py'
        $pythonArgs = @('-3.12')
    } else {
        $Python = 'python'
    }
}
if (!(Get-Command $Python -ErrorAction SilentlyContinue) -or !(Test-Python $Python $pythonArgs)) {
    throw 'Install Python 3.10-3.13 (recommended: winget install --id Python.Python.3.12 -e) or pass -Python with an existing executable.'
}

if (!(Get-Command ffmpeg -ErrorAction SilentlyContinue) -or !(Get-Command ffprobe -ErrorAction SilentlyContinue)) {
    if ($NoInstallFFmpeg -or !(Get-Command winget -ErrorAction SilentlyContinue)) {
        throw 'Install FFmpeg and FFprobe and add both to PATH.'
    }
    Invoke-Checked winget @('install', '--id', 'Gyan.FFmpeg', '-e', '--accept-package-agreements', '--accept-source-agreements')
    $env:Path += ';' + [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
    $package = Join-Path $env:LOCALAPPDATA 'Microsoft/WinGet/Packages'
    $bin = Get-ChildItem -Path "$package/Gyan.FFmpeg*/ffmpeg*/bin/ffprobe.exe" -ErrorAction SilentlyContinue |
        Select-Object -First 1 -ExpandProperty DirectoryName
    if ($bin) { $env:Path += ";$bin" }
}
foreach ($tool in @('ffmpeg', 'ffprobe')) {
    if (!(Get-Command $tool -ErrorAction SilentlyContinue)) { throw "$tool is unavailable. Open a fresh terminal or add it to PATH." }
    Invoke-Checked $tool @('-version') | Select-Object -First 1
}
Invoke-Checked $Python ($pythonArgs + @('-c', 'import subprocess; f = subprocess.check_output([''ffmpeg'', ''-hide_banner'', ''-filters''], text=True).split(); missing = {''subtitles'', ''drawtext''} - set(f); raise SystemExit(''Missing FFmpeg filters: '' + '', ''.join(sorted(missing)) if missing else 0)'))

$root = if ($Target -eq 'Codex') { Join-Path $HOME '.agents/skills' } else { Join-Path $HOME '.claude/skills' }
$dest = Join-Path $root 'patpat-edit'
New-Item -ItemType Directory -Force -Path $dest | Out-Null
if ((Get-Item -LiteralPath $dest).FullName -ne (Get-Item -LiteralPath $PSScriptRoot).FullName) {
    foreach ($name in @('SKILL.md', 'LICENSE', 'requirements.txt', 'scripts', 'references')) {
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot $name) -Destination $dest -Recurse -Force
    }
}
$venv = Join-Path $dest '.venv'
Invoke-Checked $Python ($pythonArgs + @('-m', 'venv', $venv))
$interpreter = Join-Path $venv 'Scripts/python.exe'
if (!$SkipWhisper) {
    Invoke-Checked $interpreter @('-m', 'pip', 'install', '-r', (Join-Path $dest 'requirements.txt'))
    Invoke-Checked $interpreter @('-c', 'import faster_whisper; print(''Faster-Whisper'', faster_whisper.__version__)')
}
Write-Host "Installed PatPat Edit for $Target at $dest"
