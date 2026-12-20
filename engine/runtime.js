// Track pipeline construction on the submission thread. Async GPU-driver
// compilation can continue beyond this call, so never report this as GPU time.
export function pipelineMonitor(backend) {
  const create = backend.createRenderPipeline.bind(backend);
  const totals = { pipelines: 0, submissionMs: 0, slowestMs: 0 };
  backend.createRenderPipeline = (...args) => {
    const start = performance.now();
    try {
      return create(...args);
    } finally {
      const duration = performance.now() - start;
      totals.pipelines++;
      totals.submissionMs += duration;
      totals.slowestMs = Math.max(totals.slowestMs, duration);
    }
  };
  return totals;
}
export function graph(stages) {
  const names = new Set();
  for (const { id, after = [] } of stages) {
    if (names.has(id) || after.some((key) => !names.has(key)))
      throw Error("Invalid stage order at " + id);
    names.add(id);
  }
  return {
    order: [...names],
    run(context) {
      for (const { enabled, run } of stages)
        if (!enabled || enabled(context)) run(context);
    },
  };
}
