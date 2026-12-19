// 3D renderer on a 2D canvas: projected terrain mesh, runway, rings, town, aircraft.
import { clamp, lerp } from "./config.js";
import { terrainHeight, fieldColor, TREES, HOUSES, HANGARS, LIGHTHOUSE, hash2 } from "./world.js";

const W = 1280, H = 720, FOCAL = 780;

export class Renderer {
  constructor(ctx) { this.ctx = ctx; }

  // Build the camera basis from heading / pitch / roll and return a projector.
  cameraFor(plane, mode) {
    const back = mode === "cockpit" ? 2 : 34;
    const lift = mode === "cockpit" ? 3.2 : 10.5;
    const cp = plane.pitch * (mode === "cockpit" ? 0.9 : 0.45);
    const cr = plane.roll * (mode === "cockpit" ? 0.92 : 0.5);
    const sh = Math.sin(plane.heading), ch = Math.cos(plane.heading);
    const fwd = [sh * Math.cos(cp), Math.sin(cp), ch * Math.cos(cp)];
    const right0 = [ch, 0, -sh];
    const up0 = [-sh * Math.sin(cp), Math.cos(cp), -ch * Math.sin(cp)];
    const right = right0.map((v, i) => v * Math.cos(cr) + up0[i] * Math.sin(cr));
    const up = up0.map((v, i) => v * Math.cos(cr) - right0[i] * Math.sin(cr));
    const cam = [plane.x - fwd[0] * back, plane.y + lift - fwd[1] * back, plane.z - fwd[2] * back];
    this.cam = cam; this.fwd = fwd; this.right = right; this.up = up;
    return (x, y, z) => {
      const dx = x - cam[0], dy = y - cam[1], dz = z - cam[2];
      const cz = dx * fwd[0] + dy * fwd[1] + dz * fwd[2];
      if (cz < 4) return null;
      const cx = dx * right[0] + dy * right[1] + dz * right[2];
      const cy = dx * up[0] + dy * up[1] + dz * up[2];
      return { x: W / 2 + cx / cz * FOCAL, y: H / 2 - cy / cz * FOCAL, z: cz, s: FOCAL / cz };
    };
  }

  poly(points, fill, stroke) {
    const c = this.ctx;
    c.beginPath();
    points.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y));
    c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1; c.stroke(); }
  }

  drawSky(mission, plane, time) {
    const c = this.ctx;
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, mission.sky[0]); g.addColorStop(0.55, mission.sky[1]); g.addColorStop(1, "#f6e8c8");
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // Sun disc + glow, fixed bearing so turns swing it across the sky.
    const sunBearing = 2.4, rel = Math.sin(sunBearing - plane.heading);
    const sx = W / 2 + rel * 900, sy = 90 + (1 - mission.sun) * 300 - plane.pitch * 260;
    if (sx > -200 && sx < W + 200) {
      const glow = c.createRadialGradient(sx, sy, 8, sx, sy, 190);
      glow.addColorStop(0, "rgba(255,244,190,.95)"); glow.addColorStop(0.25, "rgba(255,214,130,.45)");
      glow.addColorStop(1, "rgba(255,214,130,0)");
      c.fillStyle = glow; c.fillRect(sx - 200, sy - 200, 400, 400);
      c.fillStyle = "#fff3c4"; c.beginPath(); c.arc(sx, sy, 34, 0, 7); c.fill();
    }
    // Drifting cumulus billboards.
    c.fillStyle = "rgba(255,255,255,.88)";
    for (let i = 0; i < 26; i++) {
      const cx0 = (hash2(i, 91) - 0.5) * 9000, cz0 = hash2(i, 97) * 9000 - 2000;
      const p = this.project(cx0, 620 + hash2(i, 99) * 160, cz0);
      if (!p || p.z > 6500) continue;
      const s = clamp(p.s * 130, 6, 150);
      for (const [ox, oy, r] of [[0, 0, 1], [-0.8, 0.18, 0.7], [0.85, 0.15, 0.75], [0.2, -0.35, 0.65]]) {
        c.beginPath(); c.ellipse(p.x + ox * s, p.y + oy * s * 0.4, s * r, s * r * 0.42, 0, 0, 7); c.fill();
      }
    }
  }

  drawTerrain(plane) {
    const step = 170, range = 2550;
    const gx = Math.round(plane.x / step) * step, gz = Math.round(plane.z / step) * step;
    const cells = [];
    for (let x = gx - range; x < gx + range; x += step)
      for (let z = gz - range; z < gz + range; z += step) {
        const d = Math.hypot(x + step / 2 - plane.x, z + step / 2 - plane.z);
        if (d < range) cells.push([d, x, z]);
      }
    cells.sort((a, b) => b[0] - a[0]);
    for (const [, x, z] of cells) {
      const corners = [[x, z], [x + step, z], [x + step, z + step], [x, z + step]];
      const pts = corners.map(([cx, cz]) => this.project(cx, terrainHeight(cx, cz), cz));
      if (pts.some(p => !p)) continue;
      if (pts.every(p => p.x < -80 || p.x > W + 80 || p.y < -80 || p.y > H + 80)) continue;
      const h = terrainHeight(x + step / 2, z + step / 2);
      this.poly(pts, fieldColor(x + step / 2, z + step / 2, h), "rgba(40,70,35,.14)");
    }
  }

  groundQuad(x0, z0, x1, z1, y, fill) {
    const pts = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => this.project(x, y, z));
    if (pts.some(p => !p)) return;
    this.poly(pts, fill);
  }

  drawRunway(time) {
    // Apron, strip, threshold bars, centreline dashes, edge lights, hangars, windsock.
    this.groundQuad(-150, -760, 150, 760, 18.2, "#9aa38e");
    this.groundQuad(-23, -650, 23, 650, 18.6, "#3c4148");
    this.groundQuad(-23, -650, -20, 650, 18.8, "#e8e8e2");
    this.groundQuad(20, -650, 23, 650, 18.8, "#e8e8e2");
    for (let z = -610; z < 640; z += 90) this.groundQuad(-1.6, z, 1.6, z + 42, 19, "#f4f4ec");
    for (let i = -3; i <= 3; i++) {
      this.groundQuad(i * 6 - 1.8, -638, i * 6 + 1.8, -566, 19, "#f4f4ec");
      this.groundQuad(i * 6 - 1.8, 566, i * 6 + 1.8, 638, 19, "#f4f4ec");
    }
    const c = this.ctx;
    for (let z = -650; z <= 650; z += 100) for (const x of [-30, 30]) {
      const p = this.project(x, 20, z);
      if (!p) continue;
      c.fillStyle = Math.floor(time * 2 + z / 100) % 2 ? "#ffd76a" : "#fff2b0";
      c.beginPath(); c.arc(p.x, p.y, clamp(p.s * 1.6, 1.2, 5), 0, 7); c.fill();
    }
    for (const hg of HANGARS) this.drawBuilding(hg.x, hg.z, 90, 26, 70, "#7d8a96", "#54626e");
    // Windsock: pole + orange cone streaming with the breeze.
    const base = this.project(95, 18, -520), top = this.project(95, 46, -520);
    if (base && top) {
      c.strokeStyle = "#e8e8e8"; c.lineWidth = 3;
      c.beginPath(); c.moveTo(base.x, base.y); c.lineTo(top.x, top.y); c.stroke();
      const wave = Math.sin(time * 5) * 4;
      c.fillStyle = "#f07830";
      c.beginPath(); c.moveTo(top.x, top.y - 5);
      c.lineTo(top.x + 42 * top.s * 0.14 + 18, top.y + wave);
      c.lineTo(top.x, top.y + 7); c.closePath(); c.fill();
    }
  }

  drawBuilding(x, z, w, hgt, d, wall, roof) {
    const y = terrainHeight(x, z);
    const c = [[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]];
    const top = c.map(([ox, oz]) => this.project(x + ox, y + hgt, z + oz));
    const bot = c.map(([ox, oz]) => this.project(x + ox, y, z + oz));
    if (top.some(p => !p) || bot.some(p => !p)) return;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.poly([bot[i], bot[j], top[j], top[i]], wall);
    }
    this.poly(top, roof);
  }

  drawScenery(plane) {
    const items = [];
    for (const t of TREES) {
      const d = Math.hypot(t.x - plane.x, t.z - plane.z);
      if (d < 2300) items.push([d, "tree", t]);
    }
    for (const h of HOUSES) {
      const d = Math.hypot(h.x - plane.x, h.z - plane.z);
      if (d < 2600) items.push([d, "house", h]);
    }
    items.sort((a, b) => b[0] - a[0]);
    const c = this.ctx;
    for (const [, kind, o] of items) {
      const y = terrainHeight(o.x, o.z);
      if (kind === "tree") {
        const p = this.project(o.x, y, o.z);
        if (!p) continue;
        const s = clamp(p.s * 15 * o.s, 1.5, 60);
        c.fillStyle = "#5a4632"; c.fillRect(p.x - s * 0.06, p.y - s * 0.35, s * 0.12, s * 0.35);
        c.fillStyle = "#2f6136";
        for (let i = 0; i < 3; i++) {
          const wdt = s * (0.62 - i * 0.15), yy = p.y - s * (0.3 + i * 0.42);
          c.beginPath(); c.moveTo(p.x - wdt / 2, yy); c.lineTo(p.x + wdt / 2, yy);
          c.lineTo(p.x, yy - s * 0.62); c.closePath(); c.fill();
        }
      } else {
        this.drawBuilding(o.x, o.z, o.w, o.w * 0.55, o.w * 0.8, "#e6dcc8", o.roof);
      }
    }
    // Striped lighthouse on the lake shore, beam sweeping.
    const lh = LIGHTHOUSE, ly = terrainHeight(lh.x, lh.z);
    for (let i = 0; i < 5; i++)
      this.drawBuilding(lh.x, lh.z, 22 - i * 1.6, 16, 22 - i * 1.6,
        i % 2 ? "#c8452c" : "#f2ede2", i % 2 ? "#c8452c" : "#f2ede2");
    const lamp = this.project(lh.x, ly + 86, lh.z);
    if (lamp) { c.fillStyle = "#ffe98a"; c.beginPath(); c.arc(lamp.x, lamp.y, clamp(lamp.s * 4, 2, 9), 0, 7); c.fill(); }
  }

  drawRings(state, time) {
    const c = this.ctx;
    state.mission.rings.forEach((ring, i) => {
      if (i < state.ringIndex || i > state.ringIndex + 2) return;
      const active = i === state.ringIndex;
      const prev = i === 0 ? [state.plane.x, 0, state.plane.z - 400] : state.mission.rings[i - 1];
      let nx = ring[0] - prev[0], nz = ring[2] - prev[2];
      const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
      const ux = nz, uz = -nx, R = 62;
      const pts = [];
      for (let a = 0; a <= 40; a++) {
        const t = a / 40 * Math.PI * 2;
        const p = this.project(ring[0] + ux * Math.cos(t) * R, ring[1] + Math.sin(t) * R, ring[2] + uz * Math.cos(t) * R);
        if (!p) return;
        pts.push(p);
      }
      const pulse = active ? 1 + Math.sin(time * 4) * 0.16 : 1;
      c.beginPath();
      pts.forEach((p, j) => j ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y));
      c.strokeStyle = active ? "rgba(255,190,40,.35)" : "rgba(120,220,255,.18)";
      c.lineWidth = clamp(pts[0].s * 7 * pulse, 2, 26); c.stroke();
      c.beginPath();
      pts.forEach((p, j) => j ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y));
      c.strokeStyle = active ? "#ffc21f" : "rgba(150,225,255,.75)";
      c.lineWidth = clamp(pts[0].s * 2.6, 1.2, 9); c.stroke();
      const centre = this.project(ring[0], ring[1], ring[2]);
      if (centre && active) {
        c.fillStyle = "#fff7d6"; c.font = "bold 20px Verdana"; c.textAlign = "center";
        c.fillText(String(i + 1), centre.x, centre.y - R * centre.s - 12);
      }
    });
  }

  drawShadow(plane) {
    const gy = terrainHeight(plane.x, plane.z);
    const p = this.project(plane.x, gy + 1, plane.z);
    if (!p) return;
    const c = this.ctx, s = clamp(p.s * 26, 4, 90);
    c.fillStyle = "rgba(20,40,25,.32)";
    c.beginPath(); c.ellipse(p.x, p.y, s, s * 0.28, -plane.roll * 0.4, 0, 7); c.fill();
  }

  // The courier plane, chase view: built fuselage, striped wings, spinning prop.
  drawAircraft(plane, time) {
    const c = this.ctx;
    const cx = W / 2, cy = H / 2 + 118 - plane.pitch * 90;
    c.save(); c.translate(cx, cy); c.rotate(plane.roll * 0.82);
    const wingSpan = 330, wingY = 6;
    // Tailplane + fin
    c.fillStyle = "#2456a6";
    c.beginPath(); c.moveTo(-86, 52); c.lineTo(86, 52); c.lineTo(58, 74); c.lineTo(-58, 74); c.closePath(); c.fill();
    c.fillStyle = "#f07830";
    c.beginPath(); c.moveTo(-7, 18); c.lineTo(7, 18); c.lineTo(12, 66); c.lineTo(-12, 66); c.closePath(); c.fill();
    // Main wings with orange tips and aileron lines
    for (const side of [-1, 1]) {
      const grad = c.createLinearGradient(0, wingY, side * wingSpan / 2, wingY + 30);
      grad.addColorStop(0, "#2f6fd0"); grad.addColorStop(0.82, "#2f6fd0"); grad.addColorStop(1, "#f07830");
      c.fillStyle = grad;
      c.beginPath();
      c.moveTo(side * 18, wingY - 14);
      c.lineTo(side * wingSpan / 2, wingY + 16);
      c.lineTo(side * wingSpan / 2, wingY + 34);
      c.lineTo(side * 20, wingY + 26);
      c.closePath(); c.fill();
      c.strokeStyle = "rgba(10,30,60,.5)"; c.lineWidth = 2;
      c.beginPath(); c.moveTo(side * 70, wingY + 12); c.lineTo(side * (wingSpan / 2 - 14), wingY + 30); c.stroke();
      // Nav light: red left, green right, strobing
      const on = Math.floor(time * 1.6) % 2 === 0;
      c.fillStyle = side < 0 ? "#ff4444" : "#33ff77";
      c.globalAlpha = on ? 1 : 0.35;
      c.beginPath(); c.arc(side * wingSpan / 2, wingY + 25, 5, 0, 7); c.fill();
      c.globalAlpha = 1;
    }
    // Fuselage tapering to the tail, cream over blue
    const body = c.createLinearGradient(0, -46, 0, 78);
    body.addColorStop(0, "#fdf6e3"); body.addColorStop(0.55, "#f3e2bb"); body.addColorStop(1, "#2f6fd0");
    c.fillStyle = body;
    c.beginPath();
    c.moveTo(0, -52);
    c.bezierCurveTo(30, -40, 34, 6, 20, 52);
    c.bezierCurveTo(14, 72, 8, 80, 0, 80);
    c.bezierCurveTo(-8, 80, -14, 72, -20, 52);
    c.bezierCurveTo(-34, 6, -30, -40, 0, -52);
    c.closePath(); c.fill();
    c.strokeStyle = "rgba(30,50,90,.45)"; c.lineWidth = 2; c.stroke();
    // Canopy glass with a sky reflection
    const glass = c.createLinearGradient(-16, -38, 16, 6);
    glass.addColorStop(0, "#bfe8ff"); glass.addColorStop(0.5, "#3d7ea6"); glass.addColorStop(1, "#16324a");
    c.fillStyle = glass;
    c.beginPath(); c.ellipse(0, -14, 17, 30, 0, 0, 7); c.fill();
    c.fillStyle = "rgba(255,255,255,.65)";
    c.beginPath(); c.ellipse(-6, -26, 5, 13, -0.35, 0, 7); c.fill();
    // Prop blur disc ahead of the nose
    c.fillStyle = "rgba(40,40,48,.20)";
    c.beginPath(); c.ellipse(0, -56, 58, 13, Math.sin(plane.prop) * 0.12, 0, 7); c.fill();
    c.strokeStyle = "rgba(40,40,48,.5)"; c.lineWidth = 3;
    c.beginPath(); c.ellipse(0, -56, 58, 13, Math.sin(plane.prop) * 0.12, 0, 7); c.stroke();
    c.fillStyle = "#f07830"; c.beginPath(); c.arc(0, -54, 7, 0, 7); c.fill();
    // Landing gear legs and wheels
    if (plane.gear) {
      c.strokeStyle = "#333"; c.lineWidth = 5;
      for (const side of [-1, 1]) {
        c.beginPath(); c.moveTo(side * 16, 34); c.lineTo(side * 44, 66); c.stroke();
        c.fillStyle = "#1c1c22";
        c.beginPath(); c.ellipse(side * 46, 72, 9, 13, 0, 0, 7); c.fill();
        c.fillStyle = "#c8ccd2"; c.beginPath(); c.arc(side * 46, 72, 4, 0, 7); c.fill();
      }
    }
    c.restore();
  }

  drawCockpit(plane, time) {
    const c = this.ctx;
    // Nose + prop
    c.fillStyle = "#f3e2bb";
    c.beginPath(); c.moveTo(520, H); c.quadraticCurveTo(640, 470, 760, H); c.closePath(); c.fill();
    c.fillStyle = "rgba(40,40,48,.18)";
    c.beginPath(); c.ellipse(640, 512, 150, 26, Math.sin(plane.prop) * 0.1, 0, 7); c.fill();
    // Dashboard with lit instruments
    const dash = c.createLinearGradient(0, 540, 0, H);
    dash.addColorStop(0, "#2b3442"); dash.addColorStop(1, "#141a24");
    c.fillStyle = dash;
    c.beginPath(); c.moveTo(90, H); c.lineTo(150, 566); c.quadraticCurveTo(640, 512, 1130, 566);
    c.lineTo(1190, H); c.closePath(); c.fill();
    c.strokeStyle = "#4a586c"; c.lineWidth = 3; c.stroke();
    const gauges = [
      [330, 622, "RPM", plane.throttle], [470, 606, "FUEL", plane.fuelFrac ?? 1],
      [640, 598, "ATT", null], [810, 606, "OIL", 0.72], [950, 622, "GEAR", plane.gear ? 1 : 0],
    ];
    for (const [x, y, label, frac] of gauges) {
      c.fillStyle = "#0d1420"; c.beginPath(); c.arc(x, y, 46, 0, 7); c.fill();
      c.strokeStyle = "#8fa3ba"; c.lineWidth = 3; c.stroke();
      if (label === "ATT") {
        c.save(); c.beginPath(); c.arc(x, y, 46, 0, 7); c.clip();
        c.translate(x, y); c.rotate(-plane.roll);
        c.fillStyle = "#4a90c2"; c.fillRect(-60, -60 + plane.pitch * 60, 120, 60);
        c.fillStyle = "#8a6b42"; c.fillRect(-60, plane.pitch * 60, 120, 60);
        c.strokeStyle = "#ffd76a"; c.lineWidth = 4;
        c.beginPath(); c.moveTo(-30, 0); c.lineTo(-10, 0); c.lineTo(0, 7); c.lineTo(10, 0); c.lineTo(30, 0); c.stroke();
        c.restore();
      } else {
        for (let i = 0; i <= 10; i++) {
          const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
          c.strokeStyle = i > 8 ? "#ff6655" : "#cfe0f0"; c.lineWidth = 2;
          c.beginPath();
          c.moveTo(x + Math.cos(a) * 38, y + Math.sin(a) * 38);
          c.lineTo(x + Math.cos(a) * 45, y + Math.sin(a) * 45); c.stroke();
        }
        const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
        c.strokeStyle = "#ffd76a"; c.lineWidth = 4;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * 40, y + Math.sin(a) * 40); c.stroke();
        c.fillStyle = "#ffd76a"; c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill();
      }
      c.fillStyle = "#cfe0f0"; c.font = "bold 13px Verdana"; c.textAlign = "center";
      c.fillText(label, x, y + 64);
    }
    // Yoke that moves with the controls
    c.save(); c.translate(640 + plane.roll * 26, 700); c.rotate(plane.roll * 0.7);
    c.strokeStyle = "#10141c"; c.lineWidth = 13; c.lineCap = "round";
    c.beginPath(); c.moveTo(-78, -34); c.quadraticCurveTo(0, 16, 78, -34); c.stroke();
    c.restore();
    // Windshield pillars
    c.fillStyle = "rgba(20,28,40,.92)";
    c.beginPath(); c.moveTo(0, 0); c.lineTo(120, 0); c.lineTo(210, 580); c.lineTo(60, H); c.lineTo(0, H); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(W, 0); c.lineTo(1160, 0); c.lineTo(1070, 580); c.lineTo(1220, H); c.lineTo(W, H); c.closePath(); c.fill();
  }

  drawParticles(particles) {
    const c = this.ctx;
    for (const pt of particles) {
      const p = this.project(pt.x, pt.y, pt.z);
      if (!p) continue;
      c.globalAlpha = clamp(pt.life, 0, 1) * 0.75;
      c.fillStyle = pt.color;
      c.beginPath(); c.arc(p.x, p.y, clamp(p.s * pt.size, 1, 42), 0, 7); c.fill();
    }
    c.globalAlpha = 1;
  }

  drawScene(state, time) {
    const plane = state.plane;
    this.project = this.cameraFor(plane, state.camera);
    this.drawSky(state.mission, plane, time);
    this.drawTerrain(plane);
    this.drawRunway(time);
    this.drawScenery(plane);
    this.drawRings(state, time);
    this.drawShadow(plane);
    this.drawParticles(state.particles);
    if (state.camera === "cockpit") this.drawCockpit(plane, time);
    else this.drawAircraft(plane, time);
  }
}
export { lerp };
