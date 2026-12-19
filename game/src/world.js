// Deterministic valley: patchwork fields, a river, lake, town, hills and one runway.
import { WORLD, clamp } from "./config.js";

export function hash2(x, z) {
  let n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

// Smooth value noise so ridges read as terrain, not spikes.
function noise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function riverX(z) { return 980 + Math.sin(z * 0.00055) * 420; }

export function terrainHeight(x, z) {
  const dist = Math.hypot(x, z - 1800);
  let h = 14 + noise(x / 900, z / 900) * 70 + noise(x / 320, z / 320) * 26;
  // Mountain walls east and west, snow country far north.
  const wall = Math.max(0, Math.abs(x) - 1500) / 900;
  h += wall * wall * 300;
  h += Math.max(0, z - 5600) * 0.055;
  // River valley carves down to water level.
  const rd = Math.abs(x - riverX(z));
  if (rd < 260) h = Math.min(h, 6 + rd * 0.05);
  // Lake basin south-east.
  const lake = Math.hypot(x - 1450, z + 950);
  if (lake < 620) h = Math.min(h, 4 + lake * 0.02);
  // Airfield plateau: flat around the runway so landings are honest.
  const ax = Math.abs(x), az = Math.abs(z);
  if (ax < 520 && az < 1050) {
    const t = clamp(Math.max((ax - 180) / 340, (az - 760) / 290), 0, 1);
    h = h * t + 18 * (1 - t);
  }
  if (dist > 7200) h += (dist - 7200) * 0.04;
  return h;
}

export function isWater(x, z) {
  return Math.abs(x - riverX(z)) < 95 || Math.hypot(x - 1450, z + 950) < 500;
}

export function fieldColor(x, z, h) {
  if (isWater(x, z)) return "#2e7fb8";
  if (h > 300) return "#eef4f7";            // snow caps
  if (h > 205) return "#8d9299";            // rock
  if (h > 135) return "#5d7d4a";            // pine slopes
  const cell = hash2(Math.floor(x / 420), Math.floor(z / 420));
  const palette = ["#79a94e", "#8fbc58", "#c9b458", "#6d9c46", "#a8c46a", "#d8c26a", "#7fae56"];
  return palette[Math.floor(cell * palette.length) % palette.length];
}

// Scenery placed once, deterministically: trees, houses, hangars, lighthouse.
export const TREES = [];
export const HOUSES = [];
for (let i = 0; i < 900; i++) {
  const x = (hash2(i, 7) - 0.5) * 6200, z = hash2(i, 13) * 6800 - 1400;
  if (Math.abs(x) < 240 && Math.abs(z) < 950) continue;
  if (isWater(x, z)) continue;
  TREES.push({ x, z, s: 0.7 + hash2(i, 21) * 0.9 });
}
for (let i = 0; i < 90; i++) {
  const x = -1050 + (hash2(i, 31) - 0.5) * 700, z = 300 + (hash2(i, 37) - 0.5) * 900;
  HOUSES.push({ x, z, w: 26 + hash2(i, 41) * 30, rot: hash2(i, 43) * 0.6 - 0.3,
    roof: ["#b5533c", "#8c4a3a", "#c96f4a", "#6e5a7e"][i % 4] });
}
export const HANGARS = [
  { x: -190, z: -420 }, { x: -205, z: -250 }, { x: 200, z: 330 },
];
export const LIGHTHOUSE = { x: 1980, z: -1250 };

export function onRunway(x, z) {
  const r = WORLD.runway;
  return Math.abs(x - r.x) <= r.width / 2 + 6 && z >= r.z0 - 30 && z <= r.z1 + 30;
}
export function groundAt(x, z) {
  return onRunway(x, z) ? 18 : terrainHeight(x, z);
}
