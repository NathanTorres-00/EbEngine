// Pure analysis so a saved run can be evaluated without a GPU or browser.
function quantile(sorted, fraction) {
  if (!sorted.length) return NaN;
  const index = (sorted.length - 1) * fraction;
  const lo = Math.floor(index);
  return sorted[lo] + (sorted[Math.ceil(index)] - sorted[lo]) * (index - lo);
}

export function median(samples) {
  return quantile(
    samples.slice().sort((a, b) => a - b),
    0.5,
  );
}

export function trialStats(raw = []) {
  const data = raw
    .filter((x) => Number.isFinite(x) && x > 0)
    .sort((a, b) => a - b);
  return {
    samples: data.length,
    median: quantile(data, 0.5) || null,
    p95: quantile(data, 0.95) || null,
    iqr: data.length ? quantile(data, 0.75) - quantile(data, 0.25) : null,
  };
}

// A conservative noise flag, not a statistical confidence interval. GPU clocks
// change between trials and sequential frames need not be independent.
function compare(trials, key) {
  const stats = trials.map((trial) => trialStats(trial[key]));
  if (stats.some((s) => s.samples < 10)) {
    return {
      off: null,
      on: null,
      delta: null,
      roundDeltas: [],
      noiseFloor: null,
      quality: "missing",
      stats,
    };
  }

  const [a, b, c, d] = stats.map((s) => s.median);
  const off = (a + d) / 2,
    on = (b + c) / 2;
  const delta = on - off;
  const roundDeltas = [b - a, c - d];
  const noiseFloor = Math.max(0.1, median(stats.map((s) => s.iqr)) / 2);
  let quality = "noisy";
  if (roundDeltas.every((v) => Math.abs(v) < 0.005)) quality = "flat";
  else if (
    roundDeltas.every(
      (v) => Math.sign(v) === Math.sign(delta) && Math.abs(v) >= noiseFloor,
    )
  )
    quality = "clear";
  return { off, on, delta, roundDeltas, noiseFloor, quality, stats };
}

export function summarizePass(trials) {
  const order = [false, true, true, false];
  if (
    trials.length !== 4 ||
    trials.some(
      (trial, i) => trial.pass !== trials[0].pass || trial.enabled !== order[i],
    )
  ) {
    throw new Error(
      "Expected four trials of one pass in off, on, on, off order.",
    );
  }
  return {
    pass: trials[0].pass,
    gpu: compare(trials, "gpuMs"),
    frame: compare(trials, "frameMs"),
  };
}

function display(ms, signed = false) {
  if (!Number.isFinite(ms)) return "—";
  if (Math.abs(ms) < 0.005) return "0.00";
  return (signed && ms > 0 ? "+" : "") + ms.toFixed(2);
}

function difference(metric) {
  return display(metric.delta, true) + (metric.quality === "noisy" ? " *" : "");
}

export function formatComparison({ gpu, frame }, hasGPU = true) {
  const primary = hasGPU ? gpu : frame;
  return [
    display(primary.off),
    display(primary.on),
    difference(gpu),
    difference(frame),
  ];
}
