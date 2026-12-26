<p align="center"><img src="docs/logo.svg" width="340" alt="PatPat Edit — Kara Production"></p>

<p align="center">
  <strong>AI video editing skill for Codex and Claude Code</strong><br>
  <strong>Codex ve Claude Code için doğal dille video düzenleme</strong>
</p>

<p align="center">
  <img alt="Python 3.10–3.13" src="https://img.shields.io/badge/Python-3.10%E2%80%933.13-3776AB">
  <img alt="FFmpeg" src="https://img.shields.io/badge/FFmpeg-%2B%20FFprobe-007808">
  <img alt="Faster-Whisper" src="https://img.shields.io/badge/Faster--Whisper-local%20ASR-157D78">
  <img alt="MIT" src="https://img.shields.io/badge/license-MIT-5C5C5C">
</p>

Give your agent a local video path and an edit request in English or Turkish. PatPat Edit
probes the source, writes a JSON edit decision list (EDL), renders it, and verifies the result
with FFprobe and a contact sheet. It saves the finished file in `edit/` next to the original.

Videonun yerel yolunu ve ne istediğini Türkçe ya da İngilizce yaz. PatPat Edit kaynağı analiz
eder, JSON düzenleme planı hazırlar, çıktı zamanına göre altyazıları senkronlar ve sonucu
FFprobe ile kontrol eder. Kaynak dosya korunur. Çıktı videonun yanındaki `edit/` klasöründedir.

<p align="center"><img src="docs/demo.gif" width="840" alt="Before/after demo of silence removal, vertical reframing and Turkish subtitles on synthetic video"></p>

*Before / After · Önce / Sonra.* The demo uses synthetic footage and a diagnostic tone
with a silent gap. Turkish caption timings are authored for the demo. Rebuild with
`bash docs/make_demo.sh` using Bash on Linux, macOS or Git for Windows.

## Features / Özellikler

| English | Türkçe |
| --- | --- |
| Trim, crop, merge, transitions and transcript-guided filler removal | Kesme, kırpma, birleştirme, geçiş ve transkripte göre dolgu sözcüklerini temizleme |
| Silence detection, word-timed TikTok and karaoke captions | Sessizlik tespiti, kelime zamanlı TikTok ve karaoke altyazıları |
| 9:16, 16:9, 1:1 and 4:5, zoom, text and logo overlays | 9:16, 16:9, 1:1 ve 4:5, yakınlaştırma, metin ve logo |
| Background audio mixing, ducking, loudness normalization and speed changes | Arka plan sesi, konuşmada kısma, ses normalizasyonu ve hız ayarı |
| FFmpeg recipes for color, stabilization, GIFs and thumbnails | Renk, stabilizasyon, GIF ve kapak görseli için FFmpeg tarifleri |
| Optional Remotion workflow for animated titles and transparent overlays | Animasyonlu başlık ve şeffaf katmanlar için isteğe bağlı Remotion akışı |

## Installation / Kurulum

Requires Git, Python 3.10–3.13 with venv (3.12 recommended), and FFmpeg with FFprobe, libx264,
libass and drawtext. The scripts check the tools and create an isolated Python environment.
On Windows, the PowerShell installer uses WinGet if FFmpeg or FFprobe is missing. On Linux
and macOS, the Bash installer uses an available supported package manager (APT, DNF or
Homebrew). If your FFmpeg build lacks the required filters, install a full build.

Altyazı ve konuşmaya göre düzenleme için Faster-Whisper otomatik kurulur. İlk konuşma analizi,
seçilen modelin indirilmesi için internet kullanır. `-SkipWhisper` (PowerShell) veya
`--skip-whisper` (Bash) yalnızca ses tanıma gerektirmeyen işler için kurulumu hızlandırır.

### Codex

**Windows PowerShell**

```powershell
git clone https://github.com/atalyy/patpat-edit.git
cd patpat-edit
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -Target Codex
```

**Linux / macOS**

```bash
git clone https://github.com/atalyy/patpat-edit.git
cd patpat-edit
bash install.sh --target codex
```

The skill installs in `~/.agents/skills/patpat-edit`. In a new session, select
`$patpat-edit` or describe a video edit. [Codex skill documentation](https://developers.openai.com/codex/skills)

### Claude Code

**Windows PowerShell**

```powershell
git clone https://github.com/atalyy/patpat-edit.git
cd patpat-edit
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -Target Claude
```

**Linux / macOS**

```bash
git clone https://github.com/atalyy/patpat-edit.git
cd patpat-edit
bash install.sh --target claude
```

The skill installs in `~/.claude/skills/patpat-edit`. Open Claude Code and use
`/patpat-edit` or describe the edit in plain language. [Claude Code skill documentation](https://code.claude.com/docs/en/skills)

## Examples / Örnek komutlar

Give your agent the full video path, then add a request like:

- “Bu videodaki sessizlikleri kes, Türkçe kelime kelime altyazı ekle ve Instagram Reels formatına dönüştür.”
- “İlk 3 saniyeyi çıkar, 4:5 yap ve en iyi kareyi kapak görseli olarak kaydet.”
- “Merge these three clips with half-second fades. Add my music file and duck it under the voice.”
- “Keep 0:10–0:40, speed it up to 1.25× and add karaoke captions.”

For direct CLI use, run the scripts with the skill's Python interpreter and `--help`.
See the [EDL schema](references/edit-plan.md), [caption options](references/captions.md),
[FFmpeg recipes](references/ffmpeg-recipes.md), [platform presets](references/platforms.md)
and [Remotion workflow](references/remotion-motion.md).

## Tests / Testler

Run `bash tests/run_tests.sh` with FFmpeg, FFprobe and Python 3 on PATH. On Windows use
Git Bash. The tests create synthetic media in temporary directories, then probe
their outputs. See [validation](docs/VALIDATION.md) for the test environment and coverage.

## Attribution and license / Atıf ve lisans

PatPat Edit is developed by **Kara Production** and based on
[ZapZup Edit](https://github.com/YigitEfe-DEV/zapzup-edit) at
[`c7a0ae7`](https://github.com/YigitEfe-DEV/zapzup-edit/tree/c7a0ae7bbdaccd1c88f34da91634c568657bfa2c).
PatPat Edit, **ZapZup Edit temel alınarak** geliştirilmiştir. The upstream MIT text
and copyright notice are preserved in [LICENSE](LICENSE).

The upstream project credited these workflow references:
- [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes): HTML-to-video compositions
- [kajisho5/ffmpeg-skill](https://github.com/kajisho5/ffmpeg-skill): ffmpeg recipe coverage
- [remotion-dev/skills](https://github.com/remotion-dev/skills): Remotion best practices
- [browser-use/video-use](https://github.com/browser-use/video-use): transcript-first editing, production hard rules
- [haidrrrry/claude-remotion-skill](https://github.com/haidrrrry/claude-remotion-skill): motion graphics with Remotion
- [social-media-skills/video-editing-skill](https://github.com/social-media-skills/video-editing-skill): social video workflow
- [Melvynx/video-agent-skills](https://github.com/Melvynx/video-agent-skills): shorts editing, captions, music beds
- [tenfoldmarc/video-edit-skill](https://github.com/tenfoldmarc/video-edit-skill): reels pipeline, safe-zone checks
- [iamaanahmad/agents-video-editing-skills](https://github.com/iamaanahmad/agents-video-editing-skills): broad tool catalog
- [Clipwing/skills](https://github.com/Clipwing/skills): clip and effects skills
