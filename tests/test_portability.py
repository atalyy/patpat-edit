"""Exercise native paths, timeline effects and source preservation with synthetic media."""

import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"


def command(*args):
    result = subprocess.run(args, capture_output=True)
    if result.returncode:
        raise AssertionError(result.stderr.decode("utf-8", errors="replace"))
    return result.stdout


def script(name, *args):
    return command(sys.executable, SCRIPTS / f"{name}.py", *args)


class NativeMediaTest(unittest.TestCase):
    def test_edl_and_media_paths(self):
        with tempfile.TemporaryDirectory(prefix="patpat-") as temp:
            root = Path(temp) / "Türkçe boşluk, [1]'"
            root.mkdir()
            output_dir = root / "edit"
            output_dir.mkdir()
            source = root / "Çekim üç.mp4"
            command(
                "ffmpeg", "-v", "error", "-f", "lavfi", "-i",
                "color=black:s=320x240:r=24:d=3,drawbox=x=90:y=80:w=45:h=60:color=red:t=fill",
                "-f", "lavfi", "-i", "sine=d=3", "-c:v", "libx264", "-c:a", "aac", source,
            )
            digest = hashlib.sha256(source.read_bytes()).hexdigest()
            words = output_dir / "Türkçe sözler.json"
            words.write_text(json.dumps([
                {"word": "İstanbul", "start": 0.9, "end": 1.15},
                {"word": "ışık", "start": 1.15, "end": 1.45},
            ], ensure_ascii=False), encoding="utf-8")
            captions = output_dir / "Türkçe altyazı.ass"
            script("captions_ass", words, captions, "--width", "180", "--height", "320",
                   "--preset", "karaoke-highlight", "--uppercase")
            self.assertIn("İSTANBUL", captions.read_text(encoding="utf-8"))
            plan = output_dir / "kurgu.json"
            output = output_dir / "Çekim üç-dikey.mp4"
            edl = {
                "inputs": [{"id": "a", "path": source.as_posix()}],
                "segments": [{"source": "a", "start": 0.5, "end": 2.5}],
                "output": {"width": 180, "height": 320, "fps": 24, "fit": "pad", "crf": 0},
                "zooms": [{"start": 0.35, "end": 0.75, "factor": 1.5}],
                "texts": [{"text": "ĞÜŞİÖÇ", "start": 1.4, "end": 1.85, "position": "top", "size": 20}],
                "subtitles": {"path": captions.as_posix()},
            }
            plan.write_text(json.dumps(edl, ensure_ascii=False), encoding="utf-8-sig")
            script("render_edl", plan, output)
            info = json.loads(script("probe", output))
            self.assertAlmostEqual(info["duration"], 2.0, delta=0.08)
            self.assertEqual((info["video"]["width"], info["video"]["height"]), (180, 320))
            self.assertTrue(info["has_audio"])
            sheet = output_dir / "Kare tablosu.png"
            script("snapshot", output, sheet, "--times", "0.2,0.5,1.2,1.65")
            self.assertEqual(sheet.read_bytes()[:8], b"\x89PNG\r\n\x1a\n")

            def frame(time):
                return command("ffmpeg", "-v", "error", "-ss", time, "-i", output,
                               "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-")

            baseline = frame("0.2")
            self.assertNotEqual(baseline, frame("0.5"), "zoom should affect pixels")
            self.assertNotEqual(baseline, frame("1.2"), "captions should affect pixels")
            self.assertNotEqual(baseline, frame("1.65"), "title should affect pixels")
            for protected in (source, plan, captions):
                with self.assertRaisesRegex(AssertionError, "Output path must differ"):
                    script("render_edl", plan, protected)
            alias = output_dir / "hard-link.mp4"
            os.link(source, alias)
            with self.assertRaisesRegex(AssertionError, "Output path must differ"):
                script("render_edl", plan, alias)
            self.assertEqual(hashlib.sha256(source.read_bytes()).hexdigest(), digest)

    def test_recipe_effects(self):
        with tempfile.TemporaryDirectory(prefix="patpat-recipes-") as temp:
            root = Path(temp)
            source = root / "source.mp4"
            command("ffmpeg", "-v", "error", "-f", "lavfi", "-i",
                    "testsrc2=s=240x160:r=24:d=1", "-c:v", "libx264", source)
            treated = root / "treated.mp4"
            command("ffmpeg", "-v", "error", "-i", source, "-vf",
                    "deshake,eq=saturation=1.2:contrast=1.05", "-c:v", "libx264", treated)
            gif = root / "result.gif"
            command("ffmpeg", "-v", "error", "-i", treated, "-vf",
                    "fps=10,split[a][b];[a]palettegen[p];[b][p]paletteuse", "-loop", "0", gif)
            info = json.loads(script("probe", gif))
            self.assertEqual(info["video"]["codec"], "gif")
            self.assertAlmostEqual(info["duration"], 1.0, delta=0.12)


if __name__ == "__main__":
    unittest.main(verbosity=2)
