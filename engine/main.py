import importlib.util
import json
from pathlib import Path
import subprocess
import sys

from ai.planner import plan
from analysis.silence import scan, waveform
from captions.subtitles import srt
from ffmpeg.tools import probe, thumbnail, tool
from render.pipeline import render
from transcription.whisper import transcribe


def send(message):
    print(json.dumps(message), flush=True)


def execute(request):
    name = request["op"]
    if name == "health":
        found = {}
        for key in ("ffmpeg", "ffprobe"):
            try:
                check = subprocess.run([tool(key), "-version"], capture_output=True, timeout=10)
                found[key] = check.returncode == 0
            except (OSError, subprocess.TimeoutExpired):
                found[key] = False
        return {**found, "python": True,
                "captions": importlib.util.find_spec("faster_whisper") is not None and
                Path(request["models"], "models--Systran--faster-whisper-tiny", "refs", "main").is_file()}
    if name == "probe":
        return probe(request["path"])
    if name == "thumbnail":
        return thumbnail(request["path"], request["at"], request["output"])
    if name == "waveform":
        return waveform(request["path"])
    if name == "plan":
        return plan(request["text"])
    if name == "silence":
        return scan(request["path"])
    if name == "transcribe":
        return transcribe(request["path"], request["language"], request["models"], request["workspace"])
    if name == "render":
        return render(request["plan"], request["output"], request["workspace"],
                      lambda percent: send({"progress": round(percent, 1)}), request["staging"])
    if name == "subtitles":
        return srt(request["captions"], request["vtt"])
    raise ValueError("Unknown engine operation.")


if __name__ == "__main__":
    try:
        send({"result": execute(json.load(sys.stdin))})
    except Exception as exc:
        send({"error": str(exc) or type(exc).__name__})
        sys.exit(1)
