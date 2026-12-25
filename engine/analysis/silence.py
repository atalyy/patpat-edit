import re

from ffmpeg.tools import LOCAL_INPUT, call, checked_input, probe, tool


def scan(path):
    info = probe(path)
    index = info["audioIndex"]
    if index is None:
        return []
    result = call([tool("ffmpeg"), "-hide_banner", "-nostdin", "-nostats", *LOCAL_INPUT,
                   "-i", checked_input(path), "-map", f"0:{index}", "-vn", "-af",
                   "silencedetect=noise=-35dB:d=0.55", "-f", "null", "-"], timeout=1800)
    ranges = []
    start = 0
    for event, value in re.findall(r"silence_(start|end):\s*(-?\d+(?:\.\d+)?)", result.stderr):
        if event == "start":
            start = float(value)
        else:
            left = max(0, start + 0.12)
            right = min(info["duration"], float(value) - 0.12)
            if left < right:
                ranges.append([left, right])
    return ranges


def waveform(path, bins=96):
    import array
    import subprocess

    info = probe(path)
    index = info["audioIndex"]
    if index is None:
        return []
    process = subprocess.Popen([tool("ffmpeg"), "-v", "error", "-nostdin", *LOCAL_INPUT,
                                "-i", checked_input(path), "-map", f"0:{index}", "-vn",
                                "-ac", "1", "-ar", "4000", "-f", "s16le", "-"],
                               stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    peaks = [0] * bins
    offset = 0
    size = info["duration"] * 4000
    try:
        while block := process.stdout.read(8192):
            samples = array.array("h", block)
            for i, sample in enumerate(samples):
                bucket = min(bins - 1, int((offset + i) * bins / size))
                peaks[bucket] = max(peaks[bucket], abs(sample))
            offset += len(samples)
        if process.wait() != 0:
            raise RuntimeError("Waveform generation failed.")
    finally:
        if process.poll() is None:
            process.kill()
            process.wait()
        process.stdout.close()
    return [round(peak / 32768, 3) for peak in peaks]
