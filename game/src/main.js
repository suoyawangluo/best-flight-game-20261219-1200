// Sky Courier — Ring Run: game state, mission flow, scoring, shot poses for screenshots.
import { MISSIONS, clamp, wrapAngle } from "./config.js";
import { newPlane, stepFlight, ringPassed } from "./physics.js";
import { Renderer } from "./render.js";
import { drawHud, drawMenu, drawEnd, drawPause } from "./hud.js";
import { Input } from "./input.js";
import { SoundBank } from "./audio.js";
import { groundAt } from "./world.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const renderer = new Renderer(ctx);
const sound = new SoundBank();
const params = new URLSearchParams(location.search);

const state = {
  phase: "menu", missionIndex: 0, mission: MISSIONS[0],
  plane: newPlane(), camera: "chase",
  ringIndex: 0, ringsHit: 0, bullseyes: 0, combo: 0,
  score: 0, fuel: MISSIONS[0].fuel, hull: 100, elapsed: 0,
  particles: [], toast: "", toastUntil: 0, stall: false,
  targetDist: 0, targetBearing: null, landingGrade: "", endReason: "",
  paused: false, warnedAt: 0,
};
state.plane.fuelFrac = 1;

function toast(msg, now) { state.toast = msg; state.toastUntil = now + 2.6; }

function startMission(index) {
  state.missionIndex = index;
  state.mission = MISSIONS[index];
  state.plane = newPlane();
  state.ringIndex = 0; state.ringsHit = 0; state.bullseyes = 0; state.combo = 0;
  state.score = 0; state.fuel = state.mission.fuel; state.hull = 100;
  state.elapsed = 0; state.particles = []; state.landingGrade = "";
  state.phase = "fly"; state.paused = false; state.camera = "chase";
  sound.ensure();
}

function target() {
  const p = state.plane;
  const ring = state.mission.rings[state.ringIndex];
  const t = ring ? { x: ring[0], y: ring[1], z: ring[2] } : { x: 0, y: 40, z: -200 };
  state.targetDist = Math.hypot(t.x - p.x, t.y - p.y, t.z - p.z);
  state.targetBearing = wrapAngle(Math.atan2(t.x - p.x, t.z - p.z) - p.heading);
}

function spawnParticles(x, y, z, color, n, spread, size) {
  for (let i = 0; i < n; i++) {
    state.particles.push({
      x: x + (Math.random() - 0.5) * spread, y: y + Math.random() * 4,
      z: z + (Math.random() - 0.5) * spread,
      vx: (Math.random() - 0.5) * 9, vy: Math.random() * 7, vz: (Math.random() - 0.5) * 9,
      life: 0.7 + Math.random() * 0.8, color, size,
    });
  }
}

function finish(won, reason) {
  state.phase = won ? "won" : "lost";
  state.endReason = reason;
  if (won) {
    const timeBonus = Math.max(0, Math.round((state.mission.par - state.elapsed) * 4));
    state.score += 500 + timeBonus + Math.round(state.fuel * 3) + Math.round(state.hull * 2);
    sound.fanfare();
  }
  sound.setEngine(0, 0, false);
}

const input = new Input(canvas, (action, ev) => {
  sound.ensure();
  const now = performance.now() / 1000;
  if (action.startsWith("mission")) {
    const i = Number(action.slice(7)) - 1;
    if (state.phase === "menu") { state.missionIndex = i; state.mission = MISSIONS[i]; }
    else startMission(i);
    return;
  }
  if (action === "confirm") {
    if (state.phase === "menu" || state.phase === "won" || state.phase === "lost")
      startMission(state.missionIndex);
    return;
  }
  if (action === "pointer" && state.phase === "menu") {
    const r = canvas.getBoundingClientRect();
    const y = (ev.clientY - r.top) / r.height * 720;
    const i = Math.floor((y - 228) / 92);
    if (i >= 0 && i < 3) { state.missionIndex = i; state.mission = MISSIONS[i]; }
    return;
  }
  if (state.phase !== "fly") return;
  if (action === "gear") { state.plane.gear = !state.plane.gear; toast(state.plane.gear ? "Gear down" : "Gear up — cleaner, faster", now); sound.blip(520, 0.1); }
  if (action === "flaps") { state.plane.flaps = state.plane.flaps ? 0 : 1; toast(state.plane.flaps ? "Flaps set — slower stall" : "Flaps up", now); }
  if (action === "camera") state.camera = state.camera === "chase" ? "cockpit" : "chase";
  if (action === "pause") state.paused = !state.paused;
  if (action === "restart") startMission(state.missionIndex);
  if (action === "mute") { sound.muted = !sound.muted; toast(sound.muted ? "Sound off" : "Sound on", now); }
  if (action === "wheel") state.plane.throttle = clamp(state.plane.throttle - ev * 0.0006, 0, 1);
});

function update(dt, now) {
  const p = state.plane;
  const prev = { x: p.x, z: p.z };
  const ctrl = input.read();
  state.fuel = Math.max(0, state.fuel - dt * (0.32 + p.throttle * 0.85));
  const { event, stall } = stepFlight(p, ctrl, dt, state.fuel);
  state.stall = stall && !p.grounded;
  if (state.stall && now - state.warnedAt > 0.9) { sound.warn(); state.warnedAt = now; }
  state.elapsed += dt;
  p.fuelFrac = state.fuel / state.mission.fuel;
  sound.setEngine(p.throttle, p.speed, true);

  // Exhaust puffs at high power, wingtip vapour in hard turns.
  if (p.throttle > 0.75 && Math.random() < 0.5)
    spawnParticles(p.x, p.y - 1, p.z, "rgba(240,240,240,.8)", 1, 3, 2.2);
  if (Math.abs(p.roll) > 0.85 && p.speed > 75)
    spawnParticles(p.x, p.y, p.z, "rgba(255,255,255,.9)", 2, 26, 1.6);

  const ring = state.mission.rings[state.ringIndex];
  if (ring) {
    const hit = ringPassed(p, ring, prev);
    if (hit) {
      state.ringsHit++; state.ringIndex++;
      if (hit === 2) { state.bullseyes++; state.combo++; } else state.combo = 0;
      const pts = hit === 2 ? 250 + state.combo * 50 : 150;
      state.score += pts;
      sound.ring(hit === 2);
      spawnParticles(ring[0], ring[1], ring[2], hit === 2 ? "#ffd76a" : "#8fd8ff", 26, 60, 3);
      toast(hit === 2 ? `BULLSEYE! +${pts}` : `Ring ${state.ringsHit} threaded +${pts}`, now);
      if (state.ringIndex >= state.mission.rings.length)
        toast("All rings done — land on runway 36 (gear G)", now);
    } else if (Math.hypot(p.x - ring[0], p.z - ring[2]) < 40 && Math.abs(p.y - ring[1]) > 110) {
      // Flew past the ring plane far off-centre: combo lost, ring stays live.
      state.combo = 0;
    }
  }

  if (event === "touchdown" || event === "hard") {
    const hard = event === "hard";
    state.hull -= hard ? 22 : 0;
    state.landingGrade = hard ? "Firm arrival" : "Greased it!";
    sound.thud(hard);
    spawnParticles(p.x, p.y, p.z, "#e8e2d2", hard ? 34 : 18, 16, 3.4);
    toast(hard ? "Hard touchdown — hull damaged" : "Touchdown! Brake with B", now);
    if (state.ringIndex < state.mission.rings.length && p.speed < 20)
      toast("Landed early — take off again and finish the rings", now);
  } else if (event === "crash") {
    state.hull = 0;
    spawnParticles(p.x, p.y + 3, p.z, "#ff8a3c", 60, 26, 5);
    spawnParticles(p.x, p.y + 6, p.z, "#555560", 40, 20, 6);
    sound.thud(true);
    finish(false, p.gear ? "The valley claimed another courier." : "Gear-up arrival — the airframe folded.");
    return;
  } else if (event === "stopped" && state.ringIndex >= state.mission.rings.length) {
    finish(true, "Parcel delivered, plane in one piece. The valley applauds.");
    return;
  }
  // Scraping terrain outside the runway bleeds hull.
  if (p.grounded && Math.abs(p.x) > 40 && p.speed > 24) {
    state.hull -= dt * 14;
    if (state.hull <= 0) { finish(false, "Tore the gear off in the rough."); return; }
  }
  if (state.fuel <= 0 && p.grounded && p.speed < 6) {
    finish(false, "Out of fuel short of the delivery.");
  }
  target();
}

// Deterministic poses so screenshots show the real game at its best.
function shotPose(name) {
  const p = state.plane;
  state.phase = "fly";
  if (name === "cover") {
    startMission(0);
    Object.assign(state.plane, { x: -60, y: 252, z: 980, heading: 0.16, pitch: 0.05, roll: -0.34, speed: 82, throttle: 0.78, gear: false });
    state.ringIndex = 0; state.score = 0; state.elapsed = 24; state.fuel = 88;
    toast("Ring 1 ahead — thread it dead centre!", 0);
    state.toastUntil = 1e9;
  } else if (name === "cockpit") {
    startMission(1);
    Object.assign(state.plane, { x: -360, y: 168, z: 1680, heading: -0.27, pitch: 0.01, roll: 0.18, speed: 74, throttle: 0.7, gear: false });
    state.camera = "cockpit"; state.ringIndex = 1; state.ringsHit = 1;
    state.score = 300; state.elapsed = 41; state.fuel = 64; state.combo = 2;
  } else if (name === "landing") {
    startMission(2);
    Object.assign(state.plane, { x: 26, y: 118, z: -1250, heading: 0.03, pitch: -0.07, roll: 0.06, speed: 52, throttle: 0.34, gear: true, flaps: 1 });
    state.ringIndex = 6; state.ringsHit = 6; state.bullseyes = 3;
    state.score = 1750; state.elapsed = 108; state.fuel = 31;
    toast("Final approach runway 36 — gear down, flaps set", 0);
    state.toastUntil = 1e9;
  } else if (name === "menu") {
    state.phase = "menu"; state.missionIndex = 0; state.mission = MISSIONS[0];
    Object.assign(p, { x: -260, y: 300, z: 760, heading: 0.35, pitch: 0.04, roll: -0.22, speed: 80, throttle: 0.75 });
  }
  state.plane.fuelFrac = state.fuel / state.mission.fuel;
  target();
}

let last = performance.now();
function frame(nowMs) {
  const now = nowMs / 1000;
  const dt = clamp((nowMs - last) / 1000, 0, 0.05);
  last = nowMs;
  if (state.phase === "fly" && !state.paused && !params.has("shot")) update(dt, now);
  if (state.phase === "menu" && !params.has("shot")) {
    // Attract mode: gentle circuit over the airfield behind the menu.
    const p = state.plane;
    p.heading += dt * 0.11; p.roll = -0.24; p.prop += dt * 30;
    p.x += Math.sin(p.heading) * 62 * dt;
    p.z += Math.cos(p.heading) * 62 * dt;
    p.y = 300 + Math.sin(now * 0.4) * 26;
    target();
  }
  for (const pt of state.particles) {
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt; pt.life -= dt;
  }
  state.particles = state.particles.filter(pt => pt.life > 0);
  const t = params.has("shot") ? 12.35 : now;
  renderer.drawScene(state, t);
  if (state.phase === "menu") drawMenu(ctx, state, t);
  else {
    drawHud(ctx, state, t);
    if (state.paused) drawPause(ctx);
    if (state.phase === "won" || state.phase === "lost") drawEnd(ctx, state);
  }
  requestAnimationFrame(frame);
}

if (params.has("shot")) shotPose(params.get("shot"));
else { state.plane.x = -260; state.plane.y = 300; state.plane.z = 760; target(); }
requestAnimationFrame(frame);
