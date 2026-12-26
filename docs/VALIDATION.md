# Validation

The test fixture combines an original procedural landscape, two Windows-synthesized speech intervals and a silent gap. A second fixture uses the installed Turkish Windows voice. Test media, transcripts, model files and generated projects remain local.

| Check | Result |
| --- | --- |
| TypeScript and Vite build | Passed |
| Offline rule parser | Passed for Turkish and English duration, range, removal and social framing requests |
| 3-second vertical trim | FFprobe reported 1080 × 1920, 30 fps, H.264/AAC, 3.000 seconds |
| Silence removal and blurred vertical framing | FFmpeg found the silent ranges. The exported 540 × 960 test video measured 8.967 seconds. A second silence scan found no interval meeting the threshold |
| Subtitle burn and timing | Compared pixels before, during and after a Turkish caption interval. Both SRT and VTT timestamps verified |
| Faster-Whisper CPU transcription | Passed on English and Turkish synthesized speech with word timestamps |
| Electron desktop flow | Passed import, playback, trim, split, undo/redo, AI confirmation, silence removal, captions, save and reopen, autosave recovery, render cancellation and retry, preview and MP4 export |
| Desktop MP4 | FFprobe reported 1080 × 1920, 30 fps, H.264/AAC, 7.667 seconds from the edited fixture |
| Windows x64 installer | Installed the NSIS package, verified the desktop shortcut target, and launched the installed application. Python, FFmpeg, FFprobe and Faster-Whisper reported ready |
| Original media | SHA-256 matched before and after the engine and desktop editing tests |

The desktop test replaces only the file picker responses to select test paths. The app executes its production IPC, Python engine and FFmpeg for the rest of the flow.
