import importlib.util
import math
import tempfile
import pathlib
import tempfile
import unittest

HERE=pathlib.Path(__file__).resolve().parent
SPEC=importlib.util.spec_from_file_location("csa_render_worker",HERE/"render_worker.py")
WORKER=importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(WORKER)

class RenderWorkerTests(unittest.TestCase):
    def test_output_presets(self):
        self.assertEqual(WORKER.dimensions("4k","16:9"),(3840,2160))
        self.assertEqual(WORKER.dimensions("4k","9:16"),(2160,3840))
        self.assertEqual(WORKER.dimensions("1080p","1:1"),(1080,1080))
        self.assertEqual(WORKER.dimensions("vertical","16:9"),(1080,1920))
        self.assertEqual(WORKER.dimensions("square","9:16"),(1080,1080))

    def test_audio_tempo_chain_preserves_requested_rate(self):
        for speed in (0.1,0.25,0.5,1,1.5,2,4,8):
            factors=[float(x.split("=")[1]) for x in WORKER.atempo_chain(speed).split(",")]
            self.assertAlmostEqual(math.prod(factors),speed,places=5)
            self.assertTrue(all(0.5<=x<=2 for x in factors))

    def test_reused_media_gets_separate_inputs_and_four_k_output(self):
        media_file=HERE/"sample.mp4"
        state={
            "aspectRatio":"16:9","frameRate":30,
            "tracks":[{"id":"v1","type":"video","muted":False},{"id":"t1","type":"text","muted":False}],
            "media":[{"id":"m1","cloudMediaId":"cloud-1","type":"video/mp4","name":"sample.mp4"},{"id":"title","type":"text","name":"Title"}],
            "clips":[
                {"id":"clip-a","mediaId":"m1","trackId":"v1","timelineStart":0,"sourceIn":0,"sourceOut":2,"speed":1,"volume":1,"opacity":1},
                {"id":"clip-b","mediaId":"m1","trackId":"v1","timelineStart":2,"sourceIn":1,"sourceOut":3,"speed":1,"volume":1,"opacity":0.8},
                {"id":"title-1","mediaId":"title","trackId":"t1","timelineStart":0.5,"sourceIn":0,"sourceOut":1.5,"speed":1,"titleText":"CSA Studio"}
            ]
        }
        command,duration=WORKER.build_render_command(state,"4k",{"cloud-1":media_file},{"cloud-1":{"streams":[{"codec_type":"video"},{"codec_type":"audio"}]}},HERE/"out.mp4")
        joined=" ".join(command)
        self.assertEqual(duration,4)
        self.assertIn("color=c=black:s=3840x2160",joined)
        self.assertIn("[0:v]",joined)
        self.assertIn("[1:v]",joined)
        self.assertIn("drawtext=",joined)
        self.assertIn("amix=inputs=2",joined)
        self.assertIn("libx264",joined)

    def test_ffmpeg_end_to_end_renders_a_real_mp4(self):
        import json
        import subprocess
        with tempfile.TemporaryDirectory(prefix="csa-render-test-") as tmp:
            root=pathlib.Path(tmp)
            source=root/"source.mp4"
            output=root/"rendered.mp4"
            subprocess.run([
                "ffmpeg","-hide_banner","-loglevel","error","-y",
                "-f","lavfi","-i","testsrc2=size=320x240:rate=24:duration=2",
                "-f","lavfi","-i","sine=frequency=440:sample_rate=44100:duration=2",
                "-c:v","libx264","-pix_fmt","yuv420p","-c:a","aac","-shortest",str(source)
            ],check=True,capture_output=True)
            probe=WORKER.ffprobe(source)
            state={
                "aspectRatio":"16:9","frameRate":24,
                "tracks":[{"id":"v1","type":"video","muted":False}],
                "media":[{"id":"m1","cloudMediaId":"cloud-1","type":"video/mp4","name":"source.mp4"}],
                "clips":[{"id":"clip-1","mediaId":"m1","trackId":"v1","timelineStart":0,
                          "sourceIn":0,"sourceOut":2,"speed":1,"volume":1,"opacity":1}]
            }
            command,duration=WORKER.build_render_command(
                state,"1080p",{"cloud-1":source},{"cloud-1":probe},output)
            subprocess.run(["ffmpeg"]+command,check=True,capture_output=True,timeout=120)
            rendered=WORKER.ffprobe(output)
            video=next(s for s in rendered["streams"] if s.get("codec_type")=="video")
            self.assertEqual((video["width"],video["height"]),(1920,1080))
            self.assertGreater(output.stat().st_size,1000)
            self.assertAlmostEqual(float(rendered["format"]["duration"]),duration,delta=0.25)

    def test_speed_change_trims_source_duration_before_time_scaling(self):
        media_file=HERE/"sample.mp4"
        state={
            "aspectRatio":"16:9","frameRate":30,
            "tracks":[{"id":"v1","type":"video","muted":False}],
            "media":[{"id":"m1","cloudMediaId":"cloud-1","type":"video/mp4","name":"sample.mp4"}],
            "clips":[{"id":"clip-fast","mediaId":"m1","trackId":"v1","timelineStart":0,
                      "sourceIn":0,"sourceOut":4,"speed":2,"volume":1,"opacity":1}]
        }
        command,duration=WORKER.build_render_command(
            state,"1080p",{"cloud-1":media_file},
            {"cloud-1":{"streams":[{"codec_type":"video"},{"codec_type":"audio"}]}},
            HERE/"out.mp4")
        graph=command[command.index("-filter_complex")+1]
        self.assertEqual(duration,2)
        self.assertIn("trim=start=0.000000:duration=4.000000",graph)
        self.assertIn("atrim=start=0.000000:duration=4.000000",graph)
        self.assertIn("setpts=(PTS-STARTPTS)/2.000000",graph)
        self.assertIn("atempo=2.000000",graph)

if __name__=="__main__":
    unittest.main()
