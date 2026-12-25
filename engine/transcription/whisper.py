import math
import wave
from pathlib import Path

from ffmpeg.tools import LOCAL_INPUT, call, checked_input, probe, tool


def transcribe(path, language, model_dir, workspace):
    if language not in ("auto", "tr", "en"):
        raise ValueError("Invalid transcription language.")
    try:
        import numpy as np
        from faster_whisper import WhisperModel
    except ImportError as exc:
        raise RuntimeError("Install automatic captions from Settings.") from exc

    info = probe(path)
    if info["audioIndex"] is None:
        return []
    audio = str(Path(workspace, "speech.wav"))
    call([tool("ffmpeg"), "-v", "error", "-nostdin", "-y", *LOCAL_INPUT, "-i", checked_input(path),
          "-map", f"0:{info['audioIndex']}", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", audio],
         timeout=3600)
    # The setup action downloads this model explicitly. Inference uses local files only.
    model = WhisperModel("tiny", device="cpu", compute_type="int8",
                         download_root=model_dir, local_files_only=True)
    with wave.open(audio, "rb") as stream:
        pcm = np.frombuffer(stream.readframes(stream.getnframes()), dtype="<i2")
    samples = pcm.astype(np.float32) / 32768.0
    segments, _ = model.transcribe(samples, language=None if language == "auto" else language,
                                   vad_filter=True, word_timestamps=True)
    captions = []
    for segment in segments:
        for word in segment.words or []:
            text = word.word.strip()
            start = max(0, word.start)
            end = min(info["duration"], word.end)
            if text and math.isfinite(start) and math.isfinite(end) and end - start >= 0.01:
                captions.append({"start": round(start, 3), "end": round(end, 3), "text": text[:300]})
    return captions
