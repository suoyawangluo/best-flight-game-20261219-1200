// HUD: compass tape, speed/altitude tapes, mission panel, gauges, minimap, menus.
import { clamp, headingDeg, fmtTime, KEYS_HELP, MISSIONS } from "./config.js";
import { riverX } from "./world.js";

const W = 1280, H = 720;

function panel(c, x, y, w, h, alpha = 0.62) {
  c.fillStyle = `rgba(8,24,40,${alpha})`;
  c.strokeStyle = "rgba(150,210,255,.55)"; c.lineWidth = 1.5;
  c.beginPath(); c.roundRect(x, y, w, h, 12); c.fill(); c.stroke();
}
function text(c, s, x, y, size = 16, color = "#eaf6ff", align = "left", bold = true) {
  c.fillStyle = color; c.font = `${bold ? "bold " : ""}${size}px Verdana`;
  c.textAlign = align; c.fillText(s, x, y);
}

export function drawCompass(c, plane) {
  panel(c, 440, 14, 400, 46);
  const hdg = headingDeg(plane.heading);
  const names = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
  for (let d = -60; d <= 60; d += 15) {
    const deg = ((Math.round(hdg / 15) * 15 + d) % 360 + 360) % 360;
    const x = 640 + (deg - hdg > 180 ? deg - hdg - 360 : deg - hdg < -180 ? deg - hdg + 360 : deg - hdg) * 3.1;
    c.strokeStyle = "#9fd4ff"; c.lineWidth = 2;
    c.beginPath(); c.moveTo(x, 46); c.lineTo(x, 56); c.stroke();
    text(c, names[deg] || String(Math.round(deg / 10) % 36), x, 40, names[deg] ? 17 : 13,
      names[deg] === "N" ? "#ffd76a" : "#cfe9ff", "center");
  }
  c.fillStyle = "#ffd76a";
  c.beginPath(); c.moveTo(640, 62); c.lineTo(632, 74); c.lineTo(648, 74); c.closePath(); c.fill();
  text(c, `HDG ${String(hdg).padStart(3, "0")}°`, 640, 92, 17, "#ffffff", "center");
}

export function drawTapes(c, state) {
  const p = state.plane;
  const knots = Math.round(p.speed * 1.94);
  const feet = Math.round((p.y - 18) * 3.28);
  // Speed tape (left)
  panel(c, 18, 190, 104, 320);
  text(c, "SPEED", 70, 216, 13, "#9fd4ff", "center");
  for (let v = Math.floor(knots / 20) * 20 - 60; v <= knots + 60; v += 20) {
    if (v < 0) continue;
    const y = 350 - (v - knots) * 1.55;
    if (y < 228 || y > 478) continue;
    text(c, String(v), 58, y + 5, 15, v < 70 ? "#ff9a7a" : "#eaf6ff", "right");
    c.strokeStyle = "#9fd4ff"; c.beginPath(); c.moveTo(66, y); c.lineTo(86, y); c.stroke();
  }
  c.fillStyle = "#ffd76a"; c.beginPath();
  c.moveTo(122, 350); c.lineTo(104, 338); c.lineTo(104, 362); c.closePath(); c.fill();
  text(c, `${knots} kt`, 70, 502, 19, "#ffffff", "center");
  // Altitude tape (right)
  panel(c, 1158, 190, 104, 320);
  text(c, "ALTITUDE", 1210, 216, 13, "#9fd4ff", "center");
  for (let v = Math.floor(feet / 200) * 200 - 600; v <= feet + 600; v += 200) {
    if (v < 0) continue;
    const y = 350 - (v - feet) * 0.16;
    if (y < 228 || y > 478) continue;
    text(c, String(v), 1206, y + 5, 14, "#eaf6ff", "right");
    c.strokeStyle = "#9fd4ff"; c.beginPath(); c.moveTo(1212, y); c.lineTo(1232, y); c.stroke();
  }
  c.fillStyle = "#ffd76a"; c.beginPath();
  c.moveTo(1158, 350); c.lineTo(1176, 338); c.lineTo(1176, 362); c.closePath(); c.fill();
  text(c, `${feet} ft`, 1210, 502, 19, "#ffffff", "center");
  const vs = Math.round(p.vy * 196.85);
  text(c, `${vs >= 0 ? "▲" : "▼"} ${Math.abs(vs)} fpm`, 1210, 180, 14,
    vs < -700 ? "#ff9a7a" : "#bfe8c8", "center");
}

export function drawGauges(c, state) {
  const p = state.plane;
  panel(c, 18, 586, 330, 122);
  const rows = [
    ["THROTTLE", p.throttle, "#ffd76a"],
    ["FUEL", state.fuel / state.mission.fuel, state.fuel < 18 ? "#ff6655" : "#7ee2a0"],
    ["HULL", state.hull / 100, state.hull < 40 ? "#ff6655" : "#7ec8ee"],
  ];
  rows.forEach(([label, frac, color], i) => {
    const y = 614 + i * 26;
    text(c, label, 34, y + 5, 13, "#cfe9ff");
    c.fillStyle = "rgba(255,255,255,.16)"; c.beginPath(); c.roundRect(128, y - 9, 196, 15, 7); c.fill();
    c.fillStyle = color; c.beginPath();
    c.roundRect(128, y - 9, Math.max(8, 196 * clamp(frac, 0, 1)), 15, 7); c.fill();
  });
  text(c, `GEAR ${p.gear ? "DOWN ▼" : "UP ▲"}   FLAPS ${p.flaps ? "SET" : "—"}   ${p.gForce.toFixed(1)} G`,
    34, 700, 14, p.gear ? "#7ee2a0" : "#ffd76a");
}

export function drawMission(c, state) {
  panel(c, 932, 14, 330, 118);
  text(c, state.mission.name.toUpperCase(), 950, 42, 17, "#ffd76a");
  const total = state.mission.rings.length;
  text(c, state.ringIndex < total
    ? `RING ${state.ringIndex + 1} / ${total}   ${Math.round(state.targetDist)} m`
    : `LAND ON RUNWAY 36   ${Math.round(state.targetDist)} m`, 950, 70, 16);
  text(c, `SCORE ${state.score}    TIME ${fmtTime(state.elapsed)} / par ${fmtTime(state.mission.par)}`, 950, 96, 15, "#cfe9ff");
  text(c, state.combo > 1 ? `COMBO ×${state.combo} — clean flying pays!` : "Bullseye rings for combo bonus",
    950, 120, 13, state.combo > 1 ? "#7ee2a0" : "#9fb8cc", "left", false);
  // Target arrow around the reticle
  const rel = state.targetBearing;
  if (rel !== null && Math.abs(rel) > 0.06) {
    c.save(); c.translate(640, 330); c.rotate(rel);
    c.fillStyle = "#ffd76a";
    c.beginPath(); c.moveTo(0, -118); c.lineTo(-13, -92); c.lineTo(13, -92); c.closePath(); c.fill();
    c.restore();
  }
  // Centre reticle + flight-path marker
  c.strokeStyle = "rgba(255,215,106,.9)"; c.lineWidth = 2.5;
  c.beginPath(); c.arc(640, 330, 15, 0, 7); c.stroke();
  c.beginPath();
  c.moveTo(600, 330); c.lineTo(620, 330); c.moveTo(660, 330); c.lineTo(680, 330);
  c.moveTo(640, 300); c.lineTo(640, 314); c.stroke();
}

export function drawMinimap(c, state) {
  const x0 = 1064, y0 = 512, s = 0.026;
  panel(c, x0 - 10, y0 - 10, 208, 208, 0.82);
  const mx = (x) => x0 + 94 + x * s, mz = (z) => y0 + 168 - z * s;
  c.strokeStyle = "rgba(90,170,230,.8)"; c.lineWidth = 5; c.beginPath();
  for (let z = -1400; z <= 5600; z += 400) {
    const px = mx(riverX(z)), py = mz(z);
    z === -1400 ? c.moveTo(px, py) : c.lineTo(px, py);
  }
  c.stroke();
  c.fillStyle = "#d8d8d0"; c.fillRect(mx(-23), mz(650), 46 * s + 3, 1300 * s);
  text(c, "36", mx(0), mz(760), 12, "#ffffff", "center");
  state.mission.rings.forEach((r, i) => {
    c.strokeStyle = i < state.ringIndex ? "#5a7a5a" : i === state.ringIndex ? "#ffc21f" : "#8fd8ff";
    c.lineWidth = i === state.ringIndex ? 3.5 : 2;
    c.beginPath(); c.arc(mx(r[0]), mz(r[2]), 7, 0, 7); c.stroke();
  });
  const p = state.plane;
  c.save(); c.translate(mx(p.x), mz(p.z)); c.rotate(p.heading);
  c.fillStyle = "#ffffff";
  c.beginPath(); c.moveTo(0, -11); c.lineTo(7, 8); c.lineTo(0, 4); c.lineTo(-7, 8); c.closePath(); c.fill();
  c.restore();
}

export function drawWarnings(c, state, time) {
  const msgs = [];
  if (state.stall) msgs.push(["⚠ STALL — nose down, add power", "#ff5544"]);
  if (state.fuel < 18 && state.fuel > 0) msgs.push(["⚠ LOW FUEL", "#ffb04a"]);
  if (state.fuel <= 0) msgs.push(["⚠ ENGINE OUT — glide to the runway", "#ff5544"]);
  if (state.ringIndex >= state.mission.rings.length && !state.plane.gear && state.plane.y < 320)
    msgs.push(["⚠ GEAR UP — press G before landing", "#ffb04a"]);
  msgs.forEach(([m, color], i) => {
    if (Math.floor(time * 2.4) % 2 && i === 0) return;
    panel(c, 440, 108 + i * 40, 400, 34, 0.72);
    text(c, m, 640, 131 + i * 40, 16, color, "center");
  });
  if (state.toast && state.toastUntil > time) {
    panel(c, 390, 560, 500, 44, 0.78);
    text(c, state.toast, 640, 589, 19, "#ffe9a8", "center");
  }
}

export function drawHud(c, state, time) {
  drawCompass(c, state.plane);
  drawTapes(c, state);
  drawGauges(c, state);
  drawMission(c, state);
  drawMinimap(c, state);
  drawWarnings(c, state, time);
}

export function drawMenu(c, state, time) {
  c.fillStyle = "rgba(6,20,36,.45)"; c.fillRect(0, 0, W, H);
  text(c, "SKY COURIER", 640, 118, 64, "#ffffff", "center");
  text(c, "R I N G   R U N", 640, 158, 26, "#ffd76a", "center");
  text(c, "Thread the courier rings over the valley, mind your fuel, grease the landing.",
    640, 192, 17, "#dff2ff", "center", false);
  MISSIONS.forEach((m, i) => {
    const y = 228 + i * 92, sel = state.missionIndex === i;
    panel(c, 340, y, 600, 78, sel ? 0.88 : 0.62);
    if (sel) { c.strokeStyle = "#ffd76a"; c.lineWidth = 3; c.beginPath(); c.roundRect(340, y, 600, 78, 12); c.stroke(); }
    text(c, m.name, 368, y + 34, 22, sel ? "#ffd76a" : "#ffffff");
    text(c, m.brief, 368, y + 60, 15, "#cfe9ff", "left", false);
    text(c, `par ${fmtTime(m.par)}`, 912, y + 34, 15, "#9fd4ff", "right");
  });
  panel(c, 340, 512, 600, 150, 0.66);
  KEYS_HELP.slice(0, 5).forEach(([k, v], i) => {
    text(c, k, 368, 542 + i * 24, 14, "#ffd76a");
    text(c, v, 600, 542 + i * 24, 14, "#eaf6ff", "left", false);
  });
  if (Math.floor(time * 1.6) % 2 === 0)
    text(c, "Press 1–3 to choose · ENTER to fly", 640, 700, 20, "#ffffff", "center");
}

export function drawEnd(c, state) {
  c.fillStyle = "rgba(6,20,36,.5)"; c.fillRect(0, 0, W, H);
  panel(c, 340, 150, 600, 420, 0.9);
  const won = state.phase === "won";
  text(c, won ? "DELIVERY COMPLETE!" : "SORTIE OVER", 640, 216, 40, won ? "#7ee2a0" : "#ff9a7a", "center");
  text(c, state.endReason, 640, 254, 17, "#dff2ff", "center", false);
  const rows = [
    ["Rings threaded", `${state.ringsHit} / ${state.mission.rings.length}`],
    ["Bullseyes", String(state.bullseyes)],
    ["Landing", state.landingGrade || "—"],
    ["Time", `${fmtTime(state.elapsed)}  (par ${fmtTime(state.mission.par)})`],
    ["Fuel remaining", `${Math.max(0, Math.round(state.fuel))}%`],
    ["Hull", `${Math.max(0, Math.round(state.hull))}%`],
  ];
  rows.forEach(([k, v], i) => {
    text(c, k, 420, 306 + i * 34, 17, "#9fd4ff");
    text(c, v, 860, 306 + i * 34, 17, "#ffffff", "right");
  });
  text(c, `FINAL SCORE  ${state.score}`, 640, 528, 30, "#ffd76a", "center");
  text(c, "ENTER — fly again · 1–3 — change mission", 640, 606, 17, "#ffffff", "center");
}

export function drawPause(c) {
  c.fillStyle = "rgba(6,20,36,.55)"; c.fillRect(0, 0, W, H);
  panel(c, 390, 170, 500, 380, 0.92);
  text(c, "PAUSED", 640, 232, 38, "#ffffff", "center");
  KEYS_HELP.forEach(([k, v], i) => {
    text(c, k, 440, 282 + i * 26, 15, "#ffd76a");
    text(c, v, 660, 282 + i * 26, 15, "#eaf6ff", "left", false);
  });
  text(c, "P — resume", 640, 606, 17, "#ffffff", "center");
}
