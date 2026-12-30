// Camera optics and timecode. Conventions follow EB 2.0 engine/cinema.js:
// filmback width in mm with a 16:9 gate, focal length in mm, focus in metres.
import type { Lens } from "./types.ts";
import { clamp } from "./math.ts";

export const LENS_LIMITS = {
  sensor: [8, 70], focal: [8, 600], fstop: [0.95, 32], focus: [0.1, 10000], shutter: [1, 360],
} as const;

export const FOCAL_PRESETS = [14, 18, 24, 35, 50, 85, 135, 200];
export const FSTOP_STOPS = [1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22];
export const FILMBACKS: Record<string, number> = {
  "Full frame 36 mm": 36, "Super 35 24.9 mm": 24.89, "ALEXA LF 36.7 mm": 36.7, "APS-C 23.5 mm": 23.5, "MFT 17.3 mm": 17.3,
};

export const defaultLens = (): Lens => ({
  sensor: 36, focal: 35, fstop: 4, focus: 12, shutter: 180, dof: true, focusTarget: null,
});

const gateHeight = (sensor: number, aspect = 16 / 9) => sensor / aspect;

/** Vertical field of view in degrees for a 16:9 gate (matches 2.0 fov()). */
export function verticalFov(l: Pick<Lens, "sensor" | "focal">, aspect = 16 / 9): number {
  return (360 / Math.PI) * Math.atan(gateHeight(l.sensor, aspect) / 2 / l.focal);
}

export function horizontalFov(l: Pick<Lens, "sensor" | "focal">): number {
  return (360 / Math.PI) * Math.atan(l.sensor / 2 / l.focal);
}

/** Inverse of verticalFov (matches 2.0 focal()). */
export function focalFromVerticalFov(fovDeg: number, sensor: number, aspect = 16 / 9): number {
  return gateHeight(sensor, aspect) / 2 / Math.tan((fovDeg * Math.PI) / 360);
}

/** Circle of confusion in mm, scaled from 0.030 mm on a 36 mm filmback. */
export const circleOfConfusion = (sensor: number): number => 0.03 * (sensor / 36);

/** Hyperfocal distance in metres. */
export function hyperfocal(l: Pick<Lens, "sensor" | "focal" | "fstop">): number {
  const c = circleOfConfusion(l.sensor);
  return ((l.focal * l.focal) / (l.fstop * c) + l.focal) / 1000;
}

/** Near and far limits of acceptable sharpness in metres (far may be Infinity). */
export function depthOfField(l: Pick<Lens, "sensor" | "focal" | "fstop" | "focus">): { near: number; far: number; total: number } {
  const H = hyperfocal(l) * 1000, f = l.focal, s = l.focus * 1000;
  const near = (s * (H - f)) / (H + s - 2 * f);
  const far = s >= H ? Infinity : (s * (H - f)) / (H - s);
  return { near: near / 1000, far: far / 1000, total: far === Infinity ? Infinity : (far - near) / 1000 };
}

/** Exposure time in seconds for a shutter angle at a frame rate. */
export const exposureTime = (shutterDeg: number, fps: number): number => shutterDeg / 360 / fps;

/** Camera EV100 for aperture N and exposure time t (ISO 100). */
export const cameraEV100 = (fstop: number, t: number): number => Math.log2((fstop * fstop) / t);

/** EV100 suggested by an incident meter for illuminance E in lux (calibration C = 250). */
export const meteredEV100 = (lux: number): number => Math.log2((Math.max(lux, 1e-6) * 100) / 250);

export function clampLens(l: Lens): Lens {
  return {
    ...l,
    sensor: clamp(l.sensor, ...LENS_LIMITS.sensor),
    focal: clamp(l.focal, ...LENS_LIMITS.focal),
    fstop: clamp(l.fstop, ...LENS_LIMITS.fstop),
    focus: clamp(l.focus, ...LENS_LIMITS.focus),
    shutter: clamp(l.shutter, ...LENS_LIMITS.shutter),
  };
}

// ---------------------------------------------------------------- timecode

/** Non-drop-frame SMPTE timecode HH:MM:SS:FF for a zero-based frame index. */
export function timecode(frame: number, fps: number): string {
  const f = Math.max(0, Math.round(frame));
  const r = Math.round(fps);
  const ff = f % r, s = Math.floor(f / r);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}:${p(ff)}`;
}

export function parseTimecode(tc: string, fps: number): number {
  const m = /^(\d+):(\d{1,2}):(\d{1,2})[:;](\d{1,2})$/.exec(tc.trim());
  if (!m) throw new Error(`not a timecode: ${tc}`);
  const [h, mi, s, f] = m.slice(1).map(Number);
  if (mi > 59 || s > 59 || f >= Math.round(fps)) throw new Error(`timecode out of range: ${tc}`);
  return ((h * 60 + mi) * 60 + s) * Math.round(fps) + f;
}
