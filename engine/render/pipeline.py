import json
import math
import os
from pathlib import Path
import subprocess
import tempfile

from audio.filters import clip_audio
from captions.subtitles import srt
from ffmpeg.tools import LOCAL_INPUT, call, checked_input, probe, tool


def number(value, low, high):
    if type(value) not in (int, float) or not math.isfinite(value) or not low <= value <= high:
        raise ValueError("Edit parameter outside supported limits.")
    return float(value)


def canvas(width, height, fit, fps):
    w, h = width, height
    fill = f"scale={w}:{h}:force_original_aspect_ratio=increase:force_divisible_by=2:reset_sar=1,crop={w}:{h}"
    inside = f"scale={w}:{h}:force_original_aspect_ratio=decrease:force_divisible_by=2:reset_sar=1"
    normalize = f"fps={fps},format=yuv420p,setsar=1"
    if fit == "blur":
        return (f"split[bg][fg];[bg]{fill},gblur=sigma=22[b];[fg]{inside}[f];"
                f"[b][f]overlay=(W-w)/2:(H-h)/2,{normalize}")
    if fit == "fit":
        return f"{inside},pad={w}:{h}:(ow-iw)/2:(oh-ih)/2,{normalize}"
    return f"{fill},{normalize}"


def render(plan, output, workspace, emit, stage_path=None):
    settings = plan["settings"]
    width, height = (int(number(settings[k], 2, 4096)) for k in ("width", "height"))
    fps = settings["fps"]
    fit = settings["fit"]
    if width % 2 or height % 2 or fps not in (24, 25, 30, 50, 60) or fit not in ("fit", "crop", "blur"):
        raise ValueError("Invalid canvas dimensions, frame rate or fit.")
    quality = int(number(settings["quality"], 16, 32))
    segments = plan["segments"]
    if not 1 <= len(segments) <= 400:
        raise ValueError("The timeline must contain 1â€“400 clips.")
    sources = {}
    durations = []
    for segment in segments:
        path = checked_input(segment["path"])
        if path not in sources:
            sources[path] = probe(path)
        info = sources[path]
        start = number(segment["start"], 0, info["duration"])
        end = number(segment["end"], start + 0.039, info["duration"] + 0.004)
        durations.append(max(1, math.floor((end - start) * fps + 0.5)) / fps)
    total = sum(durations)
    captions = plan.get("captions", [])
    if len(captions) > 20000:
        raise ValueError("Too many captions.")
    for caption in captions:
        start = number(caption["start"], 0, total + len(segments) / fps)
        number(caption["end"], start, total + len(segments) / fps)
        if not isinstance(caption["text"], str) or len(caption["text"]) > 300 or "\n" in caption["text"]:
            raise ValueError("Invalid caption text.")

    folder = Path(workspace)
    base = [tool("ffmpeg"), "-hide_banner", "-v", "error", "-nostdin", "-y", "-filter_complex_threads", "2"]
    encoder = ["-c:v", "libx264", "-crf", str(quality), "-preset", "veryfast", "-threads", "4"]
    completed = 0
    for i, (segment, seconds) in enumerate(zip(segments, durations)):
        path = checked_input(segment["path"])
        info = sources[path]
        frame = canvas(width, height, fit, fps)
        # Read one extra frame for CFR conversion, then bound both streams to the frame-aligned duration.
        graph = (f"[0:{info['videoIndex']}]{frame},"
                 f"tpad=stop_mode=clone:stop_duration={1/fps:.6f}[v];"
                 + clip_audio(info["audioIndex"], seconds))
        temp = f"clip-{i}.mkv"
        run_progress([*base, "-ss", str(segment["start"]), "-t", f"{seconds+1/fps:.6f}",
                      *LOCAL_INPUT, "-i", path, "-filter_complex", graph, "-map", "[v]", "-map", "[a]",
                      "-t", f"{seconds:.6f}", *encoder, "-c:a", "pcm_s16le", temp],
                     folder, lambda position: emit(min(84, 84 * (completed + min(position, seconds)) / total)))
        completed += seconds

    folder.joinpath("join.txt").write_text(
        "".join(f"file clip-{i}.mkv\nduration {seconds:.9f}\n" for i, seconds in enumerate(durations)),
        encoding="ascii")
    concat = [*base, "-f", "concat", "-safe", "1", "-i", "join.txt"]
    output = Path(output)
    if output.exists():
        raise ValueError("Choose a new filename. Existing files are protected.")
    if stage_path:
        staging = Path(stage_path)
        with staging.open("xb"):
            pass
    else:
        with tempfile.NamedTemporaryFile(prefix=".patpat-", suffix=".mp4", dir=output.parent, delete=False) as handle:
            staging = Path(handle.name)
    try:
        video_filter = f"fps={fps}"
        if captions:
            # ASS styles are generated from SRT by libass. Use a fixed workdir-relative filename.
            folder.joinpath("captions.srt").write_text(srt(captions), encoding="utf-8")
            margin = 52 if height > width else 23
            video_filter += f",subtitles=captions.srt:force_style='FontName=Arial,FontSize=22,Outline=2,MarginV={margin}'"
        run_progress([*concat, "-map", "0:v:0", "-map", "0:a:0", "-vf", video_filter, *encoder,
                      "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(staging)], folder,
                     lambda position: emit(min(98, 84 + 14 * position / total)))
        result = probe(str(staging))
        if ((result["width"], result["height"], result["codec"], result["audioCodec"]) !=
                (width, height, "h264", "aac") or abs(result["duration"] - total) > max(0.12, 2 / fps)
                or result["fps"] != f"{fps}/1"):
            raise RuntimeError(f"Export verification failed: {json.dumps(result)}")
        if os.name == "nt":
            staging.rename(output)
        else:
            os.link(staging, output)
        emit(100)
        return result
    finally:
        staging.unlink(missing_ok=True)


def run_progress(args, directory, report):
    with tempfile.TemporaryFile() as log:
        process = subprocess.Popen([args[0], "-progress", "pipe:1", *args[1:]], cwd=directory,
                                   stdout=subprocess.PIPE, stderr=log, encoding="utf-8", errors="replace")
        try:
            for line in process.stdout:
                if line.startswith("out_time_us="):
                    value = line.strip().split("=", 1)[1]
                    if value.lstrip("-").isdigit():
                        report(max(0, int(value)) / 1000000)
            if process.wait() != 0:
                log.seek(0, 2)
                log.seek(max(0, log.tell() - 2400))
                raise RuntimeError(log.read().decode("utf-8", "replace") or "FFmpeg render failed.")
        finally:
            if process.poll() is None:
                process.kill()
                process.wait()
            process.stdout.close()
