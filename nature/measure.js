import { trialStats } from "../benchmark.js";
export function measureSweep({ view, renderer, turn, readHeading, settings }) {
  const $ = (id) => document.getElementById(id);
  const result = $("sample"),
    button = $("measure");
  let job;
  result.title = "Dismiss reading";
  result.onclick = () => {
    if (!job) result.textContent = "";
  };
  document.querySelector("aside").addEventListener("input", result.onclick);
  document.querySelector("nav").addEventListener("click", result.onclick);

  function finish(message) {
    if (!job) return;
    turn(job.center);
    job = null;
    document.querySelector("aside").inert = false;
    for (const id of ["output", "home", "reset", "full"])
      $(id).disabled = false;
    view.querySelector("canvas").inert = false;
    button.textContent = "Measure";
    result.textContent = message;
  }
  button.onclick = () => {
    if (job) return finish("Cancelled");
    if ($("output").disabled) return;
    const canvas = renderer.domElement;
    job = {
      center: readHeading(),
      size: [canvas.width, canvas.height],
      samples: [
        { frames: [], gpu: [] },
        { frames: [], gpu: [] },
      ],
      stage: 0,
    };
    document.querySelector("aside").inert = true;
    for (const id of ["output", "home", "reset", "full"]) $(id).disabled = true;
    canvas.inert = true;
    button.textContent = "Cancel";
    result.textContent = "Warming up…";
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) finish("Repeat in active tab");
  });
  function frame(t) {
    if (!job) return;
    const { samples, size, center, stage } = job;
    const canvas = renderer.domElement;
    if (size[0] !== canvas.width || size[1] !== canvas.height)
      return finish("Size changed · repeat test");
    job.start ??= t;
    const elapsed = t - job.start;
    if (stage === 1) turn(center + 0.13 * Math.sin((elapsed * Math.PI) / 2700));
    if (elapsed < 900) return;
    const batch = samples[stage];
    if (job.last != null) batch.frames.push(t - job.last);
    job.last = t;
    const progress =
      (stage === 0 ? "Fixed" : "Pan") +
      " · " +
      Math.max(0, Math.ceil((5900 - elapsed) / 1000)) +
      " s";
    if (progress !== result.textContent) result.textContent = progress;
    if (elapsed < 5900) return batch.gpu;
    if (stage === 0) {
      job.stage = 1;
      job.start = job.last = null;
      return;
    }
    const runs = samples.map(({ frames, gpu }, i) => ({
      shot: i ? "Pan" : "Fixed",
      fps: (1000 * frames.length) / frames.reduce((a, b) => a + b, 0),
      frameMs: trialStats(frames),
      gpuMs: trialStats(gpu),
      over25ms: frames.filter((ms) => ms > 25).length,
    }));
    const report = {
      size,
      syncGPU: new URLSearchParams(location.search).has("syncGPU"),
      look: document.querySelector("nav [aria-pressed=true]").id,
      settings: { ...settings, camera: $("shotView").value },
      runs,
    };
    console.info("EB Valley", JSON.stringify(report));
    const summary = runs
      .map(
        (r) =>
          r.shot +
          " " +
          r.fps.toFixed(1) +
          " FPS · p95 " +
          r.frameMs.p95?.toFixed(1) +
          " ms" +
          (r.gpuMs.p95 ? " · GPU p95 " + r.gpuMs.p95.toFixed(2) + " ms" : ""),
      )
      .join("\n");
    finish(size.join(" × ") + "\n" + summary);
  }
  return { frame, active: () => !!job };
}
