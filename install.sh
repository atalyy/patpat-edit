#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")" && pwd -P)"
target=codex
skip_whisper=false
auto_ffmpeg=true
python=("${PYTHON:-python3}")

while (( $# )); do
    case "$1" in
        --target) target="${2:?Expected codex or claude}"; shift ;;
        --skip-whisper) skip_whisper=true ;;
        --no-install-ffmpeg) auto_ffmpeg=false ;;
        *) echo "Usage: bash install.sh [--target codex|claude] [--skip-whisper] [--no-install-ffmpeg]" >&2; exit 2 ;;
    esac
    shift
done
case "$target" in
    codex) dest="$HOME/.agents/skills/patpat-edit" ;;
    claude) dest="$HOME/.claude/skills/patpat-edit" ;;
    *) echo "Expected target codex or claude" >&2; exit 2 ;;
esac

if [[ -z "${PYTHON:-}" ]] && command -v py >/dev/null 2>&1 && py -3.12 -c 'import sys' 2>/dev/null; then
    python=(py -3.12)
fi
if ! "${python[@]}" -c 'import sys; raise SystemExit(not ((3, 10) <= sys.version_info[:2] <= (3, 13)))'; then
    echo "Install Python 3.10-3.13 and set PYTHON if needed." >&2; exit 1
fi

if ! command -v ffmpeg >/dev/null || ! command -v ffprobe >/dev/null; then
    if "$auto_ffmpeg"; then
        if [[ "$(uname -s)" == Darwin ]] && command -v brew >/dev/null; then
            brew install ffmpeg
        elif command -v apt-get >/dev/null; then
            admin=()
            if (( EUID != 0 )); then admin=(sudo); fi
            "${admin[@]}" apt-get install -y ffmpeg
        elif command -v dnf >/dev/null; then
            admin=()
            if (( EUID != 0 )); then admin=(sudo); fi
            "${admin[@]}" dnf install -y ffmpeg
        fi
    fi
fi
for tool in ffmpeg ffprobe; do
    if ! command -v "$tool" >/dev/null; then
        echo "Install $tool and add it to PATH. On Windows use install.ps1." >&2; exit 1
    fi
    "$tool" -version | sed -n '1p'
done
"${python[@]}" -c 'import subprocess; f = subprocess.check_output(["ffmpeg", "-hide_banner", "-filters"], text=True).split(); missing = {"subtitles", "drawtext"} - set(f); raise SystemExit("Missing FFmpeg filters: " + ", ".join(sorted(missing)) if missing else 0)'

mkdir -p "$dest"
if [[ "$(cd "$dest" && pwd -P)" != "$root" ]]; then
    cp -R "$root"/{SKILL.md,LICENSE,requirements.txt,scripts,references} "$dest/"
fi
"${python[@]}" -m venv "$dest/.venv"
interpreter="$dest/.venv/bin/python"
if [[ -x "$dest/.venv/Scripts/python.exe" ]]; then interpreter="$dest/.venv/Scripts/python.exe"; fi
if ! "$skip_whisper"; then
    "$interpreter" -m pip install -r "$dest/requirements.txt"
    "$interpreter" -c 'import faster_whisper; print("Faster-Whisper", faster_whisper.__version__)'
fi
printf 'Installed PatPat Edit for %s at %s\n' "$target" "$dest"
