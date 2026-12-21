// Hysteresis keeps transient compilation and single slow frames from causing
// repeated render-target reallocations. All decisions are relative to user caps.
export function adaptiveQuality() {
  let frames = [],
    level = 0,
    cool = 0,
    stable = 0,
    previous = "";
  return (settings, ms, gpu, moving, active = true, playback = false) => {
    const {
      adaptive,
      floor,
      ceiling,
      budget,
      refine,
      lockGI,
      lockScale,
      lockMask,
    } = settings;
    const key = [active, adaptive, floor, ceiling, budget].join();
    if (key !== previous) {
      level = 0;
      frames = [];
      cool = 0;
      stable = 0;
      previous = key;
    }
    if (!active) return { scale: 1, gi: 1, mask: 1, level: 0 };
    // Choose the user floor once for playback. Keep adaptive history for pause.
    if (adaptive && playback)
      return {
        scale: lockScale ? ceiling : Math.min(ceiling, floor),
        gi: lockGI ? 1 : 0.8,
        mask: lockMask ? 1 : 0.5,
        level: 2,
      };
    if (adaptive && ms > 0 && ms < 250) {
      const cost = gpu > 0 ? gpu : ms * 0.74;
      frames.push(ms > 22 ? Math.max(cost, budget + 2) : cost);
      if (frames.length >= 45) {
        frames.sort((a, b) => a - b);
        const high = frames[40] > budget,
          low = frames[40] < budget - 1.6;
        stable = low && (!moving || !refine) ? stable + 1 : 0;
        if (cool > 0) cool--;
        else if (high && level < 5) {
          level++;
          cool = 1;
          stable = 0;
        } else if (stable >= 3 && level > 0) {
          level--;
          cool = 2;
          stable = 0;
        }
        frames = [];
      }
    }
    const scale = lockScale
      ? ceiling
      : Math.max(Math.min(ceiling, floor), ceiling - level * 0.05);
    return {
      scale: +scale.toFixed(2),
      gi: lockGI ? 1 : Math.max(0.5, 1 - 0.1 * level),
      mask: lockMask || level < 3 ? 1 : 0.5,
      level,
    };
  };
}
