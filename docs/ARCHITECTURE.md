# Architecture and reference review

## Reference

Reviewed [zapzup-edit](https://github.com/YigitEfe-DEV/zapzup-edit/tree/c7a0ae7bbdaccd1c88f34da91634c568657bfa2c) at commit `c7a0ae7`. Its README and SKILL.md describe a Claude Code skill that maps Turkish and English requests to individual Python utilities. Probe results inform all edits. The render script normalizes clips to common video and audio parameters, then builds an FFmpeg filter graph for transforms and overlays. The reference splits source-time segments from output-time captions. When needed, it transcribes the already-cut video and burns captions in a later pass. The platform, FFmpeg, caption and Remotion references explain format choices and advanced effects. The Bash tests generate synthetic video/audio, check EDL validation, and use FFprobe to verify output media. The reference license is MIT. PatPat Edit credits the workflow and uses its own source and assets.

## Application boundaries

| Component | Responsibility |
| --- | --- |
| React + Zustand | Timeline interactions, preview transport, draft plans, undo/redo |
| Electron preload | Allowlisted request methods and progress events |
| Electron main | Local dialogs, source authorization, validated project IPC, media range requests, recovery and workers |
| Python | Format and stream probe, silence analysis, captions, render and output verification |

The isolated renderer uses a Content Security Policy. The app disables renderer Node integration, blocks navigation and denies permission requests. The local protocol maps random media identifiers to files selected by the user. Worker commands specify executable arguments directly with no shell. FFmpeg input is restricted to local file protocol and allowed demuxers.

The assistant returns a versioned operation list. The editor computes proposed clips and words before committing a project snapshot. Silence uses a −35 dB threshold, a 0.55-second minimum and roughly 120 ms of padding. Recognized word intervals remain attached to source media. The editor intersects these intervals with each clip and maps them to output time, including after reorder and trims.

## Project data

`.patpat` documents are UTF-8 JSON with version 1, project UUID, display name, media IDs and absolute paths, source-time word cues, ordered clip intervals and export settings. Export and preview use copies of a validated snapshot. Current file paths must remain accessible. App data stores the last autosave and recent project list. Projects are portable across folders on the same machine when their source paths still resolve.

## Render

FFmpeg normalizes each selected interval independently, inserts silent audio for sources without an audio stream, and fades the ends of audio intervals briefly. It joins the temporary clips, applies a constant frame rate, burns the caption track and outputs H.264/AAC MP4 to a staging file. FFprobe verifies duration, width, height, frame rate and codecs before publication. Existing export files are protected.

The Windows development machine’s Gyan build lists NVIDIA NVENC (`h264_nvenc`), Intel Quick Sync (`h264_qsv`) and AMD AMF (`h264_amf`). Listing encoders verifies the FFmpeg build configuration. Runtime availability also depends on the active GPU and driver. This release uses libx264 on CPU. See the [FFmpeg codec documentation](https://ffmpeg.org/ffmpeg-codecs.html) and [FFmpeg integration notes](https://www.ffmpeg.org/general.html).
