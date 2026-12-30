"""Perf shader and renderer candidates as exact source transforms.

COMPILE UNVERIFIED. Nothing here has been compiled with the Metal or Swift
toolchain; the transforms are only checked (test_variants.py, Linux) to apply
exactly once to the current native sources. They follow the repository's own
practice (Phase674/Speed/build.py `change`): every edit names a unique anchor
and fails loudly if the anchor is missing or repeated, and nothing in native/
is edited in place. MacValidation stages apply them to *copies* of an app
bundle or of Lab/*.swift.

Swift transforms (need a rebuild of the worker, see make_app):
  pattern      EB_PATTERN=r2|halton decorrelates pixel jitter from the lens
               sample (Renderer.swift:586-601). Default (unset) is unchanged.
               Only `halton` (several lines: Halton jitter, progressive lens
               radius and angle, radicalInverse helper) beats engine-44; on the
               CPU fixture it needs 40 spp with SSIM included (perf-sampling-
               lupine-002). `r2` is the one-expression variant and does not.
  safe_math    EB_SAFE_MATH=1 compiles the Metal library with fast math off;
               EB_INVARIANT=1 additionally sets preserveInvariance.
  probe        EB_PROBE_PIXEL=x,y writes every spatial sample's color (rgba16F)
               at that pixel, per frame, to probe-<tick>.bin (8 bytes/sample).
Metal transforms (runtime-compiled source in Contents/Resources, no rebuild):
  invariant    [[position, invariant]] on Raster.clip (River.metal).
  split_frag   EB_SPLIT_FRAG compiles valleySurface to return a constant
               colour with the true depth: timing-only, image is wrong.

Usage on the Mac (from native/Phase6731, like the Speed scripts):
  python3 -B ../CloudResearch/Shaders/Perf/variants.py make StayCPattern StayCA pattern
  python3 -B ../CloudResearch/Shaders/Perf/variants.py make StayCTileSafe StayCA --variant=select safe_math probe invariant
  python3 -B ../CloudResearch/Shaders/Perf/variants.py metal build/StayCTileSafe.app invariant
"""
from __future__ import annotations

import shutil
import subprocess as sp
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent


def change(s: str, a: str, b: str) -> str:
    if s.count(a) != 1:
        raise ValueError(f"anchor found {s.count(a)} times: {a[:80]!r}")
    return s.replace(a, b)


# ----------------------------------------------------------------- Swift

def pattern(s: str) -> str:
    """Renderer.swift: decorrelate jitter from the lens disk.

    The engine's jitter x = (2j/N-1) is monotone in j like the lens radius
    sqrt(j/N), and jitter y = frac(0.618 j) equals 1 - theta/2pi up to the
    0.32 sin(17.93 j) wobble, so the 4D (jitter, lens) samples lie on a 2D set.
    CPU fixture: Evidence/perf-sampling-lupine-001.
    """
    old = """          : SIMD2(
            (2 * j / Float(samples) - 1) / Float(target.w),
            (2 * fmod(j * 0.618034, 1) - 1) / Float(target.h))"""
    new = """          : samplePattern == 1
            ? SIMD2(
              (2 * fmod(0.5 + j * 0.7548776662, 1) - 1) / Float(target.w),
              (2 * fmod(0.5 + j * 0.5698402910, 1) - 1) / Float(target.h))
            : samplePattern == 2
              ? SIMD2(
                (2 * radicalInverse(UInt32(i + 1), 2) - 1) / Float(target.w),
                (2 * radicalInverse(UInt32(i + 1), 3) - 1) / Float(target.h))
              : SIMD2(
                (2 * j / Float(samples) - 1) / Float(target.w),
                (2 * fmod(j * 0.618034, 1) - 1) / Float(target.h))"""
    s = change(s, old, new)
    # Halton also replaces the lens disk with a progressive one (radius from
    # base 5, angle from base 7), matching the fixture's uniform-prog pattern.
    lens_old = """          let theta = j * 2.399963 + 0.32 * sin(j * 17.93)
          let radius = camera.aperture * sqrt(j / Float(samples))"""
    lens_new = """          let theta = samplePattern == 2
            ? 6.2831853 * radicalInverse(UInt32(i + 1), 7) + Float(i) * 2.399963
            : j * 2.399963 + 0.32 * sin(j * 17.93)
          let radius = samplePattern == 2
            ? camera.aperture * sqrt(radicalInverse(UInt32(i + 1), 5))
            : camera.aperture * sqrt(j / Float(samples))"""
    s = change(s, lens_old, lens_new)
    s = change(s, "let clusterVertices = optimization >= 5 ? 96 : 288",
               """let clusterVertices = optimization >= 5 ? 96 : 288
// CloudResearch perf candidate (compile unverified): 0 engine, 1 R2 jitter, 2 Halton jitter + lens.
let samplePattern = ["r2": 1, "halton": 2][ProcessInfo.processInfo.environment["EB_PATTERN"] ?? ""] ?? 0
func radicalInverse(_ index: UInt32, _ base: UInt32) -> Float {
  var i = index, f: Float = 1, r: Float = 0
  while i > 0 { f /= Float(base); r += f * Float(i % base); i /= base }
  return r
}""")
    return s


def safe_math(s: str) -> str:
    """Renderer.swift: optional fast-math off and invariance for the tile outlier study."""
    old = """        + "\\n" + extra + "\\n" + study, options: nil)"""
    new = """        + "\\n" + extra + "\\n" + study, options: libraryOptions())"""
    s = change(s, old, new)
    s = change(s, "  func reload(_ file: URL? = nil) throws {", """  /// CloudResearch perf candidate (compile unverified). Unset keeps options nil.
  func libraryOptions() -> MTLCompileOptions? {
    let env = ProcessInfo.processInfo.environment
    guard env["EB_SAFE_MATH"] == "1" || env["EB_INVARIANT"] == "1" else { return nil }
    let o = MTLCompileOptions()
    if env["EB_SAFE_MATH"] == "1" { o.fastMathEnabled = false }
    if env["EB_INVARIANT"] == "1" { o.preserveInvariance = true }
    return o
  }
  func reload(_ file: URL? = nil) throws {""")
    return s


def probe(s: str) -> str:
    """Renderer.swift: dump each spatial sample's colour at one pixel."""
    s = change(s, "  private(set) var lastPlan: FrameGraph?", """  private(set) var lastPlan: FrameGraph?
  // CloudResearch perf probe (compile unverified): EB_PROBE_PIXEL=x,y
  private lazy var probePixel: (Int, Int)? = {
    guard let v = ProcessInfo.processInfo.environment["EB_PROBE_PIXEL"] else { return nil }
    let p = v.split(separator: ",").compactMap { Int($0) }
    return p.count == 2 ? (p[0], p[1]) : nil
  }()
  private lazy var probeBuffer = gpu.makeBuffer(length: 2048 * 8, options: .storageModeShared)!""")
    old = """        e.endEncoding()
        if isolated && !reflected {"""
    new = """        e.endEncoding()
        if let pixel = probePixel, !reflected, pixel.0 < target.w, pixel.1 < target.h {
          let (px, py) = pixel
          let blit = cmd.makeBlitCommandEncoder()!
          blit.copy(from: target.color, sourceSlice: 0, sourceLevel: 0,
                    sourceOrigin: MTLOrigin(x: px, y: py, z: 0), sourceSize: MTLSize(width: 1, height: 1, depth: 1),
                    to: probeBuffer, destinationOffset: i * 8, destinationBytesPerRow: 8, destinationBytesPerImage: 8)
          blit.endEncoding()
        }
        if isolated && !reflected {"""
    s = change(s, old, new)
    old = "    wasGolden = camera.route == 17\n"
    new = """    wasGolden = camera.route == 17
    if probePixel != nil {
      try Data(bytes: probeBuffer.contents(), count: samples * 8)
        .write(to: URL(fileURLWithPath: "probe-\\(tick).bin"))
    }
"""
    return change(s, old, new)


# ----------------------------------------------------------------- Metal

def invariant(s: str) -> str:
    """River.metal: invariant clip position so separately compiled pipelines rasterize identically."""
    return change(s, " float4 clip [[position]];", " float4 clip [[position, invariant]];")


def split_frag(s: str) -> str:
    """Valley.metal: timing-only variant, constant colour with real depth."""
    return change(s, " float z=dot(p-v.eye.xyz,v.fwd.xyz);\n",
                  " float z=dot(p-v.eye.xyz,v.fwd.xyz);\n#ifdef EB_SPLIT_FRAG\n return half4(.2h,.3h,.1h,half(z));\n#endif\n")


SWIFT = {"pattern": pattern, "safe_math": safe_math, "probe": probe}
METAL = {"invariant": ("River.metal", invariant), "split_frag": ("Valley.metal", split_frag)}


def apply_swift(sources: dict[str, str], names) -> dict[str, str]:
    out = dict(sources)
    for n in names:
        out["Renderer.swift"] = SWIFT[n](out["Renderer.swift"])
    return out


def metal(app: Path, names) -> None:
    """Apply Metal transforms in place to a COPY of an app bundle's Resources."""
    res = Path(app) / "Contents/Resources"
    for n in names:
        file, fn = METAL[n]
        p = res / file
        p.write_text(fn(p.read_text()))
    if sys.platform == "darwin":
        sp.run(["codesign", "--force", "--sign", "-", str(app)], check=True)


def make_app(name: str, source: str, names, phase6731: Path = Path("."), variant: str = "base") -> Path:
    """Build an isolated worker like Speed/resident.py, with Swift transforms.

    Must run in native/Phase6731 on the Mac. Copies build/<source>.app, compiles
    Lab/*.swift (+ Speed/worker.swift and the resident.py edits) with the
    requested transforms. Never touches the original sources.
    """
    sys.path.insert(0, str((phase6731 / "../Phase674/Speed").resolve()))
    import resident  # noqa: E402  (Mac-only path)
    assert name.isalnum() and name.startswith("StayC")
    dest = phase6731 / "build" / (name + ".app")
    if dest.exists():
        raise FileExistsError(dest)
    resident.make(name, source, variant)  # standard StayCA-style worker (base/tile/select/packed)
    local = phase6731 / "build" / name   # resident.make leaves its edited Swift here
    files = {p.name: p.read_text() for p in local.glob("*.swift")}
    files = apply_swift(files, [n for n in names if n in SWIFT])
    for k, v in files.items():
        (local / k).write_text(v)
    here = (phase6731 / "../Phase674/Speed").resolve()
    sp.run(["swiftc", "-j", "5", "-module-cache-path", "build/modules", "-O", *sorted(local.glob("*.swift")),
            here / "worker.swift", local / "scene.o", "-lc++", "-o", dest / "Contents/MacOS/eblab"], check=True)
    metal(dest, [n for n in names if n in METAL])
    sp.run(["codesign", "--force", "--sign", "-", dest], check=True)
    return dest


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "make":
        args = sys.argv[4:]
        variant = "base"
        if args and args[0].startswith("--variant="):
            variant = args.pop(0).split("=", 1)[1]
        print(make_app(sys.argv[2], sys.argv[3], args, variant=variant))
    elif cmd == "metal":
        metal(Path(sys.argv[2]), sys.argv[3:])
    else:
        print(__doc__)
        sys.exit(2)
