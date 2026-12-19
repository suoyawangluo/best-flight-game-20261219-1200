// Flight model: throttle, pitch, banked turns, stall, gear/flap drag, ground roll.
import { WORLD, clamp, wrapAngle } from "./config.js";
import { groundAt, onRunway } from "./world.js";

export function newPlane() {
  return {
    x: 0, y: 235, z: 420, heading: 0, pitch: 0.02, roll: 0,
    speed: 68, throttle: 0.72, vy: 0, gear: false, flaps: 0,
    grounded: false, prop: 0, gForce: 1,
  };
}

// Advance one step. input: {pitch, roll, rudder, throttleDelta, brake}
export function stepFlight(p, input, dt, fuel) {
  const authority = clamp(p.speed / 70, 0.25, 1.15);
  p.roll += input.roll * 1.9 * authority * dt;
  p.roll *= Math.pow(0.35, dt);                       // wings level themselves slowly
  p.roll = clamp(p.roll, -1.25, 1.25);
  p.pitch += input.pitch * 0.85 * authority * dt;
  p.pitch *= Math.pow(0.55, dt);
  p.pitch = clamp(p.pitch, -0.62, 0.58);
  p.throttle = clamp(p.throttle + input.throttleDelta * dt, 0, 1);

  const turnRate = Math.tan(clamp(p.roll, -1.1, 1.1)) * 9.81 / Math.max(p.speed, 28);
  p.heading = wrapAngle(p.heading + (turnRate + input.rudder * 0.22) * dt);
  p.gForce = 1 / Math.max(0.35, Math.cos(p.roll)) + Math.abs(input.pitch) * 0.6;

  // Energy: engine vs drag vs gravity along the flight path.
  const thrust = fuel > 0 ? p.throttle * 26 : 0;
  const drag = 0.0038 * p.speed * p.speed + (p.gear ? 2.6 : 0) + p.flaps * 2.2
    + Math.abs(p.roll) * 1.8;
  const stall = p.speed < WORLD.stallSpeed + p.flaps * -4;
  let accel = thrust - drag - Math.sin(p.pitch) * 21;
  if (p.grounded) accel = thrust * 0.8 - (input.brake ? 16 : 2.2) - p.speed * 0.06;
  p.speed = clamp(p.speed + accel * dt, 0, WORLD.maxSpeed);

  const liftPitch = stall ? -0.38 : p.pitch;          // nose drops in a stall
  p.vy = Math.sin(liftPitch) * p.speed + (stall ? -9 : 0);
  const horiz = Math.cos(p.pitch) * p.speed;
  p.x += Math.sin(p.heading) * horiz * dt;
  p.z += Math.cos(p.heading) * horiz * dt;
  p.y += p.vy * dt;
  p.y = Math.min(p.y, WORLD.ceiling);
  p.prop += dt * (4 + p.throttle * 46);

  const ground = groundAt(p.x, p.z);
  let event = null;
  if (p.y <= ground + 2.2) {
    const sink = -p.vy, bank = Math.abs(p.roll);
    if (!p.grounded) {
      if (onRunway(p.x, p.z) && p.gear && sink < 7 && bank < 0.28 && p.speed < 78) event = "touchdown";
      else if (onRunway(p.x, p.z) && p.gear && sink < 12) event = "hard";
      else event = "crash";
    }
    p.y = ground + 2.2; p.vy = 0; p.pitch *= 0.6; p.roll *= 0.6;
    p.grounded = true;
    if (p.speed < 9 && onRunway(p.x, p.z)) event = event || "stopped";
  } else if (p.y > ground + 6) {
    p.grounded = false;
  }
  return { event, stall, ground };
}

export function ringPassed(p, ring, prev) {
  // Crossed the ring plane this step and inside its radius?
  const [rx, ry, rz] = ring;
  const dNow = (p.x - rx) * Math.sin(p.heading) + (p.z - rz) * Math.cos(p.heading);
  const dPrev = (prev.x - rx) * Math.sin(p.heading) + (prev.z - rz) * Math.cos(p.heading);
  if (dPrev > 0 || dNow < 0) return 0;
  const off = Math.hypot(p.x - rx, p.y - ry, p.z - rz);
  if (off > 95) return 0;
  return off < 38 ? 2 : 1;                            // 2 = bullseye through the middle
}
