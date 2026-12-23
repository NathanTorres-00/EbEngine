import math, subprocess as sp, tempfile, unittest
from pathlib import Path
import motion

def make(path, extra='', frames=24, source='testsrc2=size=640x360:rate=24'):
    vf = f"noise=alls=6:all_seed=3:allf=t{',' + extra if extra else ''}"
    sp.run(['ffmpeg', '-y', '-v', 'error', '-f', 'lavfi', '-i', source, '-vf', vf, '-frames:v', str(frames), '-fps_mode', 'passthrough',
            '-enc_time_base', '1/24000', '-c:v', 'ffv1', str(path)], check=True)
    return path

class Motion(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory(); self.p = Path(self.dir.name)
        self.clean = motion.score(make(self.p / 'clean.mkv'), width=640)
    def tearDown(self): self.dir.cleanup()

    def test_scores_exactly_the_intended_frames(self):
        self.assertEqual(list(self.clean['frames']), [1, 3, 5, 7, 9, 11, 13, 15, 17, 19])
        self.assertEqual(self.clean['scored'], 10)
        self.assertEqual(self.clean['excluded'], [21, 23])

    def test_flicker_in_one_frame_is_found_at_that_frame(self):
        for bad in (3, 9, 19): # 3 is a frame the 6.7.3 tool never looked at
            s = motion.score(make(self.p / f'f{bad}.mkv', f"eq=brightness=0.12:enable='eq(n,{bad})'"), width=640)
            self.assertEqual(s['worst']['frame'], bad)
            self.assertLess(s['frames'][bad], self.clean['frames'][bad] - 3)
            for i in s['frames']:
                if abs(i - bad) > 4: self.assertAlmostEqual(s['frames'][i], self.clean['frames'][i], delta=.5)

    def test_flicker_in_a_source_frame_hurts_both_neighbours(self):
        s = motion.score(make(self.p / 'even.mkv', "eq=brightness=0.12:enable='eq(n,10)'"), width=640)
        for i in (9, 11): self.assertLess(s['frames'][i], self.clean['frames'][i] - 1)

    def test_trail_from_older_frames_lowers_the_score(self):
        # Frame 9 keeps a half-strength ghost of frame 1.
        f = "split[x][y];[y]setpts=PTS+8/24/TB[z];[x][z]blend=all_mode=average:enable='eq(n,9)',setpts=N/24/TB"
        s = motion.score(make(self.p / 'trail.mkv', f), width=640)
        self.assertEqual(s['worst']['frame'], 9)
        self.assertLess(s['frames'][9], self.clean['frames'][9] - 1)

    def test_missing_frame_is_refused(self):
        with self.assertRaisesRegex(ValueError, 'is at'): motion.score(make(self.p / 'gap.mkv', "select='not(eq(n,7))'"), width=640)
        with self.assertRaisesRegex(ValueError, '23 frames'): motion.score(make(self.p / 'short.mkv', frames=23), width=640)

    def test_repeated_frame_is_refused(self):
        with self.assertRaisesRegex(ValueError, 'repeats'): motion.score(make(self.p / 'dup.mkv', "loop=loop=1:size=1:start=7,setpts=N/24/TB"), width=640)

    def test_shifted_timestamp_is_refused(self):
        with self.assertRaisesRegex(ValueError, 'is at'): motion.score(make(self.p / 'late.mkv', "settb=1/24000,setpts='N*1000+if(gte(N,12),480,0)'"), width=640)

if __name__ == '__main__': unittest.main()
