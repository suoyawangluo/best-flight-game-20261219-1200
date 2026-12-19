// Sky Courier — Ring Run: mission definitions and flight constants.
export const WORLD = {
  runway: { x: 0, z0: -650, z1: 650, width: 46, heading: 0 },
  ceiling: 950,
  stallSpeed: 34,
  maxSpeed: 118,
};

export const MISSIONS = [
  {
    id: "courier", name: "1 · Ring Courier", brief: "Thread 8 courier rings, then land on runway 36.",
    sky: ["#7ec8ee", "#dff4ff"], sun: 0.82, fuel: 100, par: 150,
    rings: [[0,210,1500],[260,260,2350],[620,300,3200],[430,240,4150],[-80,285,4900],[-560,250,4050],[-640,205,3000],[-300,175,1900]],
  },
  {
    id: "canyon", name: "2 · Canyon Post", brief: "Stay low: 7 valley gates reward nerve, punish climbing.",
    sky: ["#f2b879", "#ffe9c4"], sun: 0.35, fuel: 82, par: 135,
    rings: [[-180,120,1450],[-520,105,2250],[-820,135,3150],[-420,115,4050],[180,140,4650],[640,120,3800],[520,160,2700]],
  },
  {
    id: "sunset", name: "3 · Sunset Landing", brief: "6 rings at dusk, gear down, grease the landing for bonus.",
    sky: ["#5d6fb8", "#f7b267"], sun: 0.12, fuel: 70, par: 120,
    rings: [[320,300,1600],[760,340,2600],[520,280,3750],[-160,320,4500],[-700,260,3400],[-420,200,2100]],
  },
];

export const KEYS_HELP = [
  ["W / S or Shift / Ctrl", "throttle up / down"],
  ["← → or A / D", "bank and turn"],
  ["↑ / ↓", "nose down / pull up"],
  ["Q / E", "rudder"],
  ["G", "landing gear"], ["F", "flaps"], ["B", "wheel brakes"],
  ["C", "chase / cockpit camera"], ["Mouse drag", "steer"],
  ["P", "pause"], ["R", "restart sortie"], ["M", "mute"],
];

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function wrapAngle(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
export function headingDeg(h) { return ((Math.round(h * 180 / Math.PI) % 360) + 360) % 360; }
export function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec));
  return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
}
