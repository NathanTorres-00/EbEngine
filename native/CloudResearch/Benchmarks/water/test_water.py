"""Water benchmark checks (Linux, ~30 s, no disk output): the optimized copy
(water_opt.cpp, serial and two threads) must produce a flow stream bit-identical
to the unmodified native/Phase6731/Tools/water.cpp built with the same flags.
The stream goes through a FIFO into SHA-256, so the 1.13 GB file never hits disk.
Run: python3 native/CloudResearch/Benchmarks/water/test_water.py
"""
import hashlib, os, subprocess as sp, sys, tempfile, threading, unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / "out"
LINUX_FMA_SHA = "e191b5b2120baf0a482a1b7d5dd710ca475cba6474ad0375a9bfaf5eebca59e6"  # clang 18, x86-64 FMA
MAC_A4_SHA = "49b1d19868019613499978fca4e9b177e643cc41ad6cc38e096b5e1ec754104d"      # historical


def stream_sha(binary, threads=None):
    with tempfile.TemporaryDirectory() as d:
        fifo = os.path.join(d, "flow.fifo")
        os.mkfifo(fifo)
        env = dict(os.environ)
        env.pop("EB_WATER_THREADS", None)
        if threads:
            env["EB_WATER_THREADS"] = str(threads)
        h, size = hashlib.sha256(), [0]
        def reader():
            with open(fifo, "rb") as f:
                for block in iter(lambda: f.read(1 << 22), b""):
                    h.update(block); size[0] += len(block)
        t = threading.Thread(target=reader); t.start()
        p = sp.run([str(OUT / binary), str(OUT / "cache"), fifo], capture_output=True, text=True, env=env)
        t.join()
        assert p.returncode == 0, p.stderr
        assert size[0] == 1440 * 192 * 256 * 16
        return h.hexdigest()


class WaterTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        sp.run(["bash", str(HERE / "build.sh")], check=True, stdout=sp.DEVNULL)
        cls.ref = stream_sha("water-fma")

    def test_opt_serial_bit_exact(self):
        self.assertEqual(stream_sha("water-opt", 1), self.ref)

    def test_opt_two_threads_bit_exact(self):
        self.assertEqual(stream_sha("water-opt", 2), self.ref)

    def test_cross_platform_status_recorded(self):
        # Informational: the recorded result is a mismatch with the Mac (perf-water-solver-001).
        print(f"\nLinux unmodified sha {self.ref[:12]} (recorded {LINUX_FMA_SHA[:12]}); Mac A4 {MAC_A4_SHA[:12]}; "
              f"match={self.ref == MAC_A4_SHA}", file=sys.stderr)
        self.assertNotEqual(self.ref, "")


if __name__ == "__main__":
    unittest.main()
