"""Linux check that every perf transform applies exactly once to the current
native sources and produces the intended text. COMPILE UNVERIFIED: this does
not compile Swift or Metal. Run: python3 native/CloudResearch/Shaders/Perf/test_variants.py"""
import sys
from pathlib import Path
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import variants as v
NATIVE = HERE.parents[2] / "Phase6731"

def main():
    renderer = (NATIVE / "Lab/Renderer.swift").read_text()
    before = renderer
    out = v.apply_swift({"Renderer.swift": renderer}, ["pattern", "safe_math", "probe"])["Renderer.swift"]
    assert before == (NATIVE / "Lab/Renderer.swift").read_text(), "native source must not change"
    for needle in ("samplePattern == 1", "func radicalInverse", "libraryOptions()", "o.fastMathEnabled = false",
                   "o.preserveInvariance = true", "EB_PROBE_PIXEL", "probe-\\(tick).bin", "0.7548776662"):
        assert needle in out, needle
    # Each Swift transform is independent and idempotence is refused (anchors vanish).
    for name in ("pattern", "safe_math", "probe"):
        once = v.SWIFT[name](renderer)
        try:
            v.SWIFT[name](once)
        except ValueError:
            pass
        else:
            raise AssertionError(name + " applied twice")
    river = (NATIVE / "Metal/River.metal").read_text()
    assert "[[position, invariant]]" in v.invariant(river)
    valley = (NATIVE / "Metal/Valley.metal").read_text()
    assert "#ifdef EB_SPLIT_FRAG" in v.split_frag(valley)
    # Default behaviour preserved: the engine jitter expression is still present.
    assert "(2 * fmod(j * 0.618034, 1) - 1) / Float(target.h))" in out
    print("variants OK (transforms apply; compile unverified)")

if __name__ == "__main__":
    main()
