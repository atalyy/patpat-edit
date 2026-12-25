import json
import math
import os
from pathlib import Path
import subprocess

DEMUXERS = "mov,matroska,webm,avi,mpegts,mpeg,flv,mxf,ogg"
VIDEO_SUFFIXES = {".mp4", ".mov", ".m4v", ".mkv", ".webm", ".avi", ".mts", ".m2ts", ".mpg", ".mpeg", ".flv", ".mxf", ".ogv"}
LOCAL_INPUT = ["-protocol_whitelist", "file", "-format_whitelist", DEMUXERS]


def checked_input(value):
    path = Path(value).resolve(strict=True)
    if not path.is_file() or path.suffix.lower() not in VIDEO_SUFFIXES:
        raise ValueError("Select a supported local video file.")
    return str(path)


def tool(name):
    return os.environ.get("PATPAT_" + name.upper(), name)


def call(args, **kwargs):
    result = subprocess.run(args, capture_output=True, encoding="utf-8", errors="replace", **kwargs)
    if result.returncode:
        raise RuntimeError(result.stderr.strip()[-2400:] or "Media command failed.")
    return result


def probe(value):
    path = checked_input(value)
    data = json.loads(call([tool("ffprobe"), "-v", "error", *LOCAL_INPUT, "-show_format",
                            "-show_streams", "-of", "json", path], timeout=30).stdout)
    video = next((s for s in data["streams"] if s["codec_type"] == "video"
                  and not s.get("disposition", {}).get("attached_pic")), None)
    if video is None:
        raise ValueError("The file has no playable video stream.")
    audio = next((s for s in data["streams"] if s["codec_type"] == "audio"), None)
    length = float(data["format"]["duration"])
    if not math.isfinite(length) or not 0.04 <= length <= 86400:
        raise ValueError("Unsupported video duration.")
    width, height = video["width"], video["height"]
    rotation = next((s.get("rotation", 0) for s in video.get("side_data_list", [])
                     if "rotation" in s), 0)
    sar = video.get("sample_aspect_ratio", "1:1").split(":")
    if len(sar) == 2 and all(value.isdigit() and int(value) > 0 for value in sar):
        width = max(2, round(width * int(sar[0]) / int(sar[1])))
    if abs(rotation) % 180 == 90:
        width, height = height, width
    return {"duration": length, "width": width, "height": height, "videoIndex": video["index"],
            "audioIndex": audio["index"] if audio else None, "codec": video["codec_name"],
            "audioCodec": audio["codec_name"] if audio else None, "fps": video["avg_frame_rate"]}


def thumbnail(path, at, destination):
    info = probe(path)
    call([tool("ffmpeg"), "-v", "error", "-nostdin", "-y", "-ss", str(at),
          *LOCAL_INPUT, "-i", checked_input(path), "-map", f"0:{info['videoIndex']}",
          "-frames:v", "1", "-vf", "scale=240:-2,setsar=1", str(destination)], timeout=60)
