"""Run with Python after tests/make-fixture.ps1. All media are synthetic."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = ROOT / "test-output" / "Studio Check.mp4"
sys.path.insert(0,str(ROOT/"engine"))
from ffmpeg.tools import probe, tool
from analysis.silence import scan, waveform
from ai.planner import plan
from render.pipeline import render
from captions.subtitles import srt
from transcription.whisper import transcribe

for name in ("ffmpeg","ffprobe"):
    if os.name == "nt":
        winget = Path(os.environ["LOCALAPPDATA"],"Microsoft","WinGet","Packages")
        candidates = list(winget.glob(f"Gyan.FFmpeg_*/ffmpeg-*/bin/{name}.exe"))
        if candidates:
            os.environ["PATPAT_"+name.upper()] = str(candidates[0])


class EngineTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(dir=ROOT/"test-output")
        self.addCleanup(self.temp.cleanup)
        self.directory = Path(self.temp.name)
        self.before = hashlib.sha256(FIXTURE.read_bytes()).digest()

    def tearDown(self):
        self.assertEqual(self.before,hashlib.sha256(FIXTURE.read_bytes()).digest())

    def export(self, segments, captions=None, width=960, height=540, fit="fit"):
        target = self.directory/"output.mp4"
        progress=[]
        published=render({"settings":{"width":width,"height":height,"fps":30,"quality":22,"fit":fit},
                          "segments":[{"path":str(FIXTURE),"start":a,"end":b} for a,b in segments],
                          "captions":captions or []}, target,self.directory,progress.append)
        self.assertEqual(progress[-1],100)
        self.assertEqual(published,probe(target))
        self.assertEqual((published["width"],published["height"],published["codec"],published["audioCodec"]),
                         (width,height,"h264","aac"))
        print(json.dumps(published), flush=True)
        return target,published

    def test_rule_planning(self):
        self.assertEqual(plan("İlk 5 saniyeyi sil")["operations"],[{"type":"removeFirst","seconds":5}])
        self.assertEqual(plan("Videoyu 30 saniyeye indir.")["operations"],[{"type":"limit","seconds":30}])
        self.assertEqual([op["type"] for op in plan("Remove silence and add Turkish captions")["operations"]],
                         ["silence","captions"])
        self.assertEqual(plan("Keep only 00:01-00:04")["operations"],[{"type":"keepRange","start":1,"end":4}])
        with self.assertRaises(ValueError):
            plan("Bu videodan üç tane Shorts çıkar")

    def test_trim_and_vertical(self):
        _, info = self.export([(1.5,4.5)],width=1080,height=1920,fit="crop")
        self.assertAlmostEqual(info["duration"],3,delta=.09)

    def test_silence_cleanup(self):
        original=probe(FIXTURE)
        gaps=scan(FIXTURE)
        self.assertTrue(any(right-left > 1.7 for left,right in gaps))
        cursor = 0
        segments = []
        for left,right in gaps:
            if left-cursor >= .04:
                segments.append((cursor,left))
            cursor = right
        if original["duration"]-cursor >= .04:
            segments.append((cursor,original["duration"]))
        _, info=self.export(segments,width=540,height=960,fit="blur")
        self.assertAlmostEqual(info["duration"],sum(right-left for left,right in segments),delta=.13)
        self.assertGreater(max(waveform(FIXTURE)),0.1)
        remaining=scan(self.directory/"output.mp4")
        self.assertEqual(remaining,[])

    def test_burned_caption_timing(self):
        cue={"start":1.15,"end":2.10,"text":"İstanbul ışık çığ ğüşöç"}
        self.assertIn("00:00:01,150 --> 00:00:02,100",srt([cue]))
        self.assertIn("00:00:01.150 --> 00:00:02.100",srt([cue],True))
        target,_=self.export([(1,4)],[cue])
        def matching_difference(at):
            def pixels(file,when):
                return subprocess.check_output([tool("ffmpeg"),"-v","error","-ss",str(when),"-i",str(file),
                       "-frames:v","1","-vf","crop=800:145:80:380,format=gray","-f","rawvideo","-"])
            result=pixels(target,at)
            baseline=pixels(FIXTURE,1+at)
            return sum(abs(a-b)>45 for a,b in zip(result,baseline))
        self.assertLess(matching_difference(.6),40)
        self.assertGreater(matching_difference(1.5),100)
        self.assertLess(matching_difference(2.6),40)

    def test_whisper_local_english(self):
        model_dir=os.environ.get("PATPAT_TEST_MODELS")
        if not model_dir:
            self.skipTest("Set PATPAT_TEST_MODELS to the downloaded model cache.")
        cues=transcribe(FIXTURE,"en",model_dir,self.directory)
        self.assertGreaterEqual(len(cues),10)
        self.assertIn("sound"," ".join(c["text"] for c in cues).lower())
        self.assertTrue(all(c["end"]>c["start"]>=0 for c in cues))
        self.assertLess(cues[-1]["end"],probe(FIXTURE)["duration"]+.001)


    def test_whisper_local_turkish(self):
        model_dir=os.environ.get("PATPAT_TEST_MODELS")
        fixture=ROOT/"test-output"/"Studio Check TR.mp4"
        if not model_dir or not fixture.exists():
            self.skipTest("Set the model cache and generate the Turkish Windows speech fixture.")
        original = hashlib.sha256(fixture.read_bytes()).digest()
        cues=transcribe(fixture,"tr",model_dir,self.directory)
        self.assertGreaterEqual(len(cues),8)
        self.assertIn("merhaba", " ".join(c["text"] for c in cues).lower())
        self.assertTrue(all(c["end"]>c["start"]>=0 for c in cues))
        self.assertEqual(original,hashlib.sha256(fixture.read_bytes()).digest())


if __name__=="__main__":
    unittest.main(verbosity=2)
