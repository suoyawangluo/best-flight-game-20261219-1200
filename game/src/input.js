// Keyboard + mouse-drag steering. Discrete toggles are queued as actions.
export class Input {
  constructor(canvas, onAction) {
    this.keys = new Set();
    this.drag = null;
    this.onAction = onAction;
    window.addEventListener("keydown", (e) => {
      const k = e.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
      if (!e.repeat) {
        const map = { g: "gear", f: "flaps", c: "camera", p: "pause", r: "restart", m: "mute",
          "1": "mission1", "2": "mission2", "3": "mission3", enter: "confirm", " ": "confirm" };
        if (map[k]) onAction(map[k]);
      }
      this.keys.add(k);
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.key.toLowerCase()));
    canvas.addEventListener("pointerdown", (e) => { this.drag = { x: e.clientX, y: e.clientY }; onAction("pointer", e); });
    window.addEventListener("pointermove", (e) => { if (this.drag) { this.drag.dx = e.clientX - this.drag.x; this.drag.dy = e.clientY - this.drag.y; } });
    window.addEventListener("pointerup", () => { this.drag = null; });
    canvas.addEventListener("wheel", (e) => { e.preventDefault(); onAction("wheel", e.deltaY); }, { passive: false });
  }
  read() {
    const k = this.keys;
    let pitch = 0, roll = 0, rudder = 0, throttleDelta = 0;
    if (k.has("arrowdown")) pitch += 1;          // pull back: nose up
    if (k.has("arrowup")) pitch -= 1;
    if (k.has("arrowleft") || k.has("a")) roll -= 1;
    if (k.has("arrowright") || k.has("d")) roll += 1;
    if (k.has("q")) rudder -= 1;
    if (k.has("e")) rudder += 1;
    if (k.has("w") || k.has("shift")) throttleDelta += 0.55;
    if (k.has("s") || k.has("control")) throttleDelta -= 0.55;
    if (this.drag && this.drag.dx !== undefined) {
      roll += Math.max(-1, Math.min(1, this.drag.dx / 160));
      pitch += Math.max(-1, Math.min(1, this.drag.dy / 160));
    }
    return { pitch, roll, rudder, throttleDelta, brake: k.has("b") };
  }
}
