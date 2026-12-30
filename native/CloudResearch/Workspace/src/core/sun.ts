// Approximate solar position and daylight for the Light workspace (prototype accuracy:
// declination from a cosine fit, local solar time, no equation of time or refraction).
import type { LightSettings, Vec3 } from "./types.ts";
import { clamp, deg, lerp, rad } from "./math.ts";

export interface SunState {
  elevation: number;   // degrees above horizon
  azimuth: number;     // degrees clockwise from north
  direction: Vec3;     // unit vector from scene toward the sun (y up, north = -z rotated by northOffset)
  illuminance: number; // lux on a horizontal plane, clear sky approximation
  temperature: number; // K, approximate correlated colour temperature of direct sun
  color: string;       // sRGB hex approximation of `temperature`
}

export function declination(dayOfYear: number): number {
  return -23.44 * Math.cos(((2 * Math.PI) / 365) * (dayOfYear + 10));
}

export function sunAngles(dayOfYear: number, hours: number, latitude: number): { elevation: number; azimuth: number } {
  const d = rad(declination(dayOfYear));
  const phi = rad(latitude);
  const H = rad(15 * (hours - 12));
  const sinEl = Math.sin(phi) * Math.sin(d) + Math.cos(phi) * Math.cos(d) * Math.cos(H);
  const el = Math.asin(clamp(sinEl, -1, 1));
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(d) * Math.cos(phi));
  return { elevation: deg(el), azimuth: (deg(az) + 180 + 360) % 360 };
}

/** Kelvin to approximate sRGB hex (Tanner Helland fit). */
export function kelvinToHex(k: number): string {
  const t = clamp(k, 1000, 40000) / 100;
  let r: number, g: number, b: number;
  if (t <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(t) - 161.1195681661;
    b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * (t - 60) ** -0.1332047592;
    g = 288.1221695283 * (t - 60) ** -0.0755148492;
    b = 255;
  }
  const h = (v: number) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0");
  return "#" + h(r) + h(g) + h(b);
}

export function sunState(l: LightSettings): SunState {
  const { elevation, azimuth } = sunAngles(l.dayOfYear, l.timeOfDay, l.latitude);
  const a = rad(azimuth + l.northOffset), e = rad(elevation);
  const direction: Vec3 = [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)];
  const s = Math.max(0, Math.sin(e));
  // air-mass attenuated clear-sky direct + diffuse, roughly 100-120 klx at zenith
  const airmass = s > 0.01 ? 1 / (s + 0.50572 * (elevation + 6.07995) ** -1.6364) : 40;
  const direct = 1.0e5 * s * 0.7 ** (airmass ** 0.678) / 0.7 ** 1;
  const diffuse = elevation > -6 ? 1.5e4 * Math.max(0, Math.sin(rad(elevation + 6))) ** 1.2 : 0;
  const illuminance = l.sunIntensity * direct + l.skyIntensity * diffuse;
  const temperature = elevation <= 0 ? 2000 : lerp(2000, 5800, clamp(elevation / 35, 0, 1) ** 0.6);
  return { elevation, azimuth, direction, illuminance, temperature, color: kelvinToHex(temperature) };
}

/** Sky tint for the prototype viewport background (not a physical sky model). */
export function skyColors(elevation: number): { zenith: string; horizon: string } {
  if (elevation < -6) return { zenith: "#0b1020", horizon: "#1a2238" };
  if (elevation < 4) return { zenith: "#3a4e7a", horizon: "#e89a62" };
  if (elevation < 15) return { zenith: "#4f7cb8", horizon: "#f2c595" };
  return { zenith: "#4a86c8", horizon: "#bcd6ea" };
}
