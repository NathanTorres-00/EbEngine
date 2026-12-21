import { pipelineMonitor } from "./runtime.js";
import { trialStats } from "../benchmark.js";
const stats = (rows) =>
  Object.fromEntries(
    [...new Set(rows.flatMap((row) => Object.keys(row)))].map((k) => [
      k,
      trialStats(rows.map((r) => r[k])),
    ]),
  );
export function summarize(rows) {
  return {
    frame: stats(rows.map(({ passes, ...r }) => r)),
    passes: stats(rows.map((r) => r.passes || {})),
  };
}
export function profiler(renderer) {
  const pipeline = pipelineMonitor(renderer.backend);
  const $ = (id) => document.getElementById(id),
    check = $("profile");
  let recent = [],
    capture,
    previous = 0,
    lastPaint = 0,
    first = 0,
    compiled = 0;
  check.onchange = () => {
    $("metrics").hidden = !check.checked;
    recent = [];
  };
  const report = () => ({
    ...summarize(recent),
    memoryBytes: { ...renderer.info.memory },
    startupMs: first,
    programChanges: compiled,
    pipeline: { ...pipeline },
  });
  $("downloadStats").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(report(), null, 2)], {
        type: "application/json",
      }),
    );
    a.download = "valley-profile.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  function paint() {
    const data = report(),
      ctx = $("historyPlot").getContext("2d");
    ctx.clearRect(0, 0, 480, 100);
    ctx.fillStyle = "#ed9f67";
    ctx.fillRect(0, 49, 480, 2);
    recent.slice(-240).forEach(({ ms }, i) => {
      ctx.fillStyle = ms > 18 ? "#fc835e" : "#a5e1c1";
      ctx.fillRect(i * 2, 100, 2, -3 * ms);
    });
    const mem = data.memoryBytes;
    const line = ([key, v]) =>
      key.slice(0, 16).padEnd(17) +
      [v.median, v.p95]
        .map((n) => n?.toFixed(2).padStart(6) ?? "     —")
        .join(" ");
    $("readout").textContent = [
      "ms               median   p95",
      ...["ms", "cpu", "gpu"].map((k) => line([k, data.frame[k] || {}])),
      ...Object.entries(data.passes)
        .sort((a, b) => b[1].median - a[1].median)
        .map(line),
      "",
      "Grass " + (data.frame.blades?.median ?? 0).toLocaleString() + " est.",
      "Tiles in view " + (data.frame.tiles?.median ?? 0),
      "Pipelines " +
        pipeline.pipelines +
        " · " +
        pipeline.submissionMs.toFixed(1) +
        " ms CPU",
      "Draws " + renderer.info.render.drawCalls + " · Programs " + mem.programs,
      "Textures " + Math.round(mem.texturesSize / 1048576) + " MiB",
      "Geometry " +
        Math.round((mem.attributesSize + mem.indexAttributesSize) / 1048576) +
        " MiB",
      "Pass times can overlap.",
    ].join("\n");
  }
  let programs = 0;
  return {
    report,
    enabled: () => check.checked || !!capture,
    hold: (duration) =>
      new Promise((resolve, reject) => {
        if (capture) return reject(Error("Already recording"));
        capture = { duration, resolve, rows: [] };
      }),
    frame(t, start, extras) {
      const mem = renderer.info.memory;
      if (!first) first = performance.now();
      if (programs !== mem.programs) {
        programs = mem.programs;
        compiled++;
      }
      const ms = previous ? t - previous : 0;
      previous = t;
      if (!check.checked && !capture) return;
      const row = {
        ms,
        callbackDelay: start - t,
        cpu: performance.now() - start,
        draws: renderer.info.render.drawCalls,
        triangles: renderer.info.render.triangles,
        ...extras,
      };
      recent.push(row);
      if (recent.length > 300) recent.shift();
      if (check.checked && t - lastPaint > 750) {
        paint();
        lastPaint = t;
      }
      if (capture) {
        capture.start ??= t;
        if (t > capture.start) capture.rows.push(row);
        if (t - capture.start >= capture.duration) {
          const { resolve, rows, start } = capture;
          capture = null;
          setTimeout(
            () =>
              resolve({
                duration: t - start,
                fps: (1000 * rows.length) / (t - start),
                overBudget: rows.filter((r) => r.ms > 1000 / 60).length,
                over33: rows.filter((r) => r.ms > 1000 / 30).length,
                worst: rows.reduce((m, r) => Math.max(m, r.ms), 0),
                p99: rows.map((r) => r.ms).sort((a, b) => a - b)[
                  Math.ceil(0.99 * rows.length) - 1
                ],
                over25: rows.filter((r) => r.ms > 25).length,
                ...summarize(rows),
                longFrames: rows
                  .flatMap((r, i) =>
                    r.ms > 25
                      ? [
                          {
                            index: i,
                            ms: r.ms,
                            priorGPU: rows[i - 1]?.gpu,
                            callbackDelay: r.callbackDelay,
                            priorCPU: rows[i - 1]?.cpu,
                            priorScale: rows[i - 1]?.scale,
                            scale: r.scale,
                          },
                        ]
                      : [],
                  )
                  .slice(0, 50),
                memoryBytes: { ...mem },
              }),
            150,
          );
        }
      }
      return row;
    },
  };
}
