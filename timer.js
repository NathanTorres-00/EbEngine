// Three r187 sums every interval. On tile-based GPUs several intervals can
// cover the same time. Use their union, excluding idle gaps between passes.
export function coveredMs(ticks) {
  // Most GPU query timestamps already arrive in submission order.
  // Avoid sorting and allocating interval pairs on that path.
  let sum = 0n,
    through = 0n;
  for (let i = 0; i < ticks.length; i += 2) {
    const a = ticks[i],
      b = ticks[i + 1];
    if (b < a) return NaN;
    if (i && a < ticks[i - 2]) return unorderedMs(ticks);
    if (b > through) {
      sum += b - (a > through ? a : through);
      through = b;
    }
  }
  return Number(sum) / 1e6;
}
function unorderedMs(ticks) {
  const intervals = [];
  for (let i = 0; i < ticks.length; i += 2) {
    if (ticks[i + 1] < ticks[i]) return NaN;
    intervals.push([ticks[i], ticks[i + 1]]);
  }
  intervals.sort((a, b) => Number(a[0] - b[0]));
  let total = 0n,
    end = 0n;
  for (const [a, b] of intervals) {
    if (b <= end) continue;
    total += b - (a > end ? a : end);
    end = b;
  }
  return Number(total) / 1e6;
}

export function frameTimer(backend) {
  const device = backend.device;
  if (!backend.trackTimestamp || !backend.initTimestampQuery) return null;
  const capacity = 128;
  const slots = Array.from({ length: 6 }, () => ({
    queries: device.createQuerySet({ type: "timestamp", count: capacity }),
    resolve: device.createBuffer({
      size: capacity * 8,
      usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC,
    }),
    read: device.createBuffer({
      size: capacity * 8,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    }),
    busy: false,
  }));
  let slot, index, target, labels, detailed;
  const begin = backend.beginRender.bind(backend);
  backend.beginRender = (context) => {
    if (detailed) target = context.textures?.[0]?.name || "Presentation";
    return begin(context);
  };
  // Version-specific hook isolated here. Write directly into this frame's
  // query set so two RAFs never reuse the same pending readback promise.
  backend.initTimestampQuery = (type, uid, desc) => {
    desc.timestampWrites = undefined;
    if (!slot || !(type === "render" || type === "compute")) return;
    if (index >= capacity) {
      index = capacity + 1;
      return;
    }
    if (detailed) labels.push(type === "compute" ? "Visibility" : target);
    desc.timestampWrites = {
      querySet: slot.queries,
      beginningOfPassWriteIndex: index++,
      endOfPassWriteIndex: index++,
    };
  };
  return {
    begin(detail = false) {
      detailed = detail;
      labels = detail ? [] : null;
      slot = slots.find((s) => !s.busy);
      index = 0;
    },
    async end(callback) {
      const names = labels;
      detailed = false;
      const s = slot,
        n = index;
      slot = null;
      if (!s || !n || n > capacity) return NaN;
      s.busy = true;
      try {
        const encoder = device.createCommandEncoder();
        encoder.resolveQuerySet(s.queries, 0, n, s.resolve, 0);
        encoder.copyBufferToBuffer(s.resolve, 0, s.read, 0, n * 8);
        device.queue.submit([encoder.finish()]);
        await s.read.mapAsync(GPUMapMode.READ, 0, n * 8);
        const ticks = new BigUint64Array(s.read.getMappedRange(0, n * 8));
        const ms = coveredMs(ticks);
        if (names && callback && Number.isFinite(ms))
          callback(passTimes(ticks, names));
        return ms;
      } finally {
        if (s.read.mapState === "mapped") s.read.unmap();
        s.busy = false;
      }
    },
  };
}

export function passTimes(ticks, names) {
  const groups = new Map();
  names.forEach((name, i) => {
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(ticks[i * 2], ticks[i * 2 + 1]);
  });
  return Object.fromEntries(
    [...groups].map(([name, times]) => [name, coveredMs(times)]),
  );
}
