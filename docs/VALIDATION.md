# Validation

The Windows validation used FFmpeg and FFprobe 9.1, Python 3.12 for the installed skill,
PowerShell, and Git Bash. The Skill Creator validator accepted the SKILL.md frontmatter.
All sample media was generated locally. The README demo uses a test tone and hand-timed
Turkish captions. Regenerate it with `bash docs/make_demo.sh`.

## Reproduce the tests

```bash
bash tests/run_tests.sh
```

The reference suites cover silence segmentation and rendering, caption presets,
Turkish uppercase, EDL rendering with speed changes and transitions, text and logo
overlays, background audio and ducking, loudness, invalid plans, four aspect ratios,
contact sheets, audio extraction and concatenation. The native-path tests also check
rendered subtitle, title and zoom pixels, UTF-8 paths and EDLs, overwrite rejection,
source SHA-256, GIF export, color adjustment and the FFmpeg `deshake` filter.

All three reference suites passed the Windows checks after the portability fixes.
The two additional native tests also passed. The 1080×1920 EDL fixture was within its
duration tolerance and measured within −16 to −12 LUFS after two-pass normalization.

## Local speech recognition

The PowerShell installer installed Faster-Whisper 1.2.1. The multilingual `tiny` model
ran on CPU and transcribed a locally synthesized English sentence to timed words and
SRT. That word JSON also rendered to karaoke ASS. The Turkish caption tests use
authored word fixtures to verify spelling, glyphs and timing.

## Motion graphics

Remotion 4.0.551 rendered a transparent 24-frame ProRes 4444 title in Headless
Chromium. FFmpeg composited it at 0.5 seconds over the 360×640 Codex output.
The 2.00-second result kept its audio, and the contact sheet showed the Turkish
title only during the scheduled interval.

## Agent integration

- Codex CLI 0.175.0 discovered the PowerShell-installed skill in `~/.agents/skills`.
  A Turkish `$patpat-edit` prompt removed one second from a three-second clip named
  `Çekim üç.mp4`, wrote the EDL and rendered a 360×640, 30 fps video with audio. FFprobe
  measured 2.00 seconds. The 12-frame contact sheet was inspected and the source SHA-256
  remained identical. This run used the local full-access execution profile on synthetic media.
- The Bash installer deployed the personal skill for Claude Code 2.1.319 on Windows.
  The skill format and invocation were checked against the official documentation.
  Claude Code model execution requires a signed-in account and was untested here.
- Native Linux and macOS runs were outside this Windows validation.
