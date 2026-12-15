export class FluidGrid {
  readonly size: number;
  readonly width: number;
  readonly height: number;
  readonly dt = 1 / 60;
  readonly u: Float32Array;
  readonly v: Float32Array;
  readonly u0: Float32Array;
  readonly v0: Float32Array;
  readonly dye: Float32Array;
  readonly dye0: Float32Array;
  readonly solid: Uint8Array;
  private pressure: Float32Array;
  private divergence: Float32Array;
  viscosity = 0.000018;
  diffusion = 0.00001;
  iterations = 12;

  constructor(width = 112, height = 64) {
    this.width = width;
    this.height = height;
    this.size = (width + 2) * (height + 2);
    this.u = new Float32Array(this.size); this.v = new Float32Array(this.size);
    this.u0 = new Float32Array(this.size); this.v0 = new Float32Array(this.size);
    this.dye = new Float32Array(this.size); this.dye0 = new Float32Array(this.size);
    this.solid = new Uint8Array(this.size);
    this.pressure = new Float32Array(this.size); this.divergence = new Float32Array(this.size);
  }
  private ix(x: number, y: number) { return x + (this.width + 2) * y; }
  inject(x: number, y: number, dx: number, dy: number, amount = 1) {
    const gx = Math.max(1, Math.min(this.width, Math.round(x * this.width)));
    const gy = Math.max(1, Math.min(this.height, Math.round(y * this.height)));
    for (let oy = -2; oy <= 2; oy++) for (let ox = -2; ox <= 2; ox++) {
      const xx = gx + ox, yy = gy + oy; if (xx < 1 || xx > this.width || yy < 1 || yy > this.height) continue;
      const i = this.ix(xx, yy), w = Math.exp(-(ox * ox + oy * oy) / 3.4);
      if (this.solid[i]) continue;
      this.u[i] += dx * 0.012 * w; this.v[i] += dy * 0.012 * w; this.dye[i] = Math.min(1, this.dye[i] + amount * w);
    }
  }
  paintObstacle(x: number, y: number, erase = false) {
    const gx = Math.round(x * this.width), gy = Math.round(y * this.height);
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      if (ox * ox + oy * oy > 2) continue;
      const xx = gx + ox, yy = gy + oy;
      if (xx < 1 || xx > this.width || yy < 1 || yy > this.height) continue;
      const i = this.ix(xx, yy); this.solid[i] = erase ? 0 : 1;
      if (!erase) { this.u[i] = 0; this.v[i] = 0; this.dye[i] = 0; }
    }
  }
  step() {
    const w = this.width, h = this.height, dt = this.dt;
    this.linear(1, this.u0, this.u, this.viscosity * dt);
    this.linear(2, this.v0, this.v, this.viscosity * dt);
    this.project(this.u0, this.v0);
    this.advect(1, this.u, this.u0, this.u0, this.v0);
    this.advect(2, this.v, this.v0, this.u0, this.v0);
    this.project(this.u, this.v);
    this.linear(0, this.dye0, this.dye, this.diffusion * dt);
    this.advect(0, this.dye, this.dye0, this.u, this.v);
    for (let y = 1; y <= h; y++) for (let x = 1; x <= w; x++) {
      const i = this.ix(x, y); this.dye[i] *= 0.996;
      this.u[i] *= 0.999; this.v[i] *= 0.999;
    }
  }
  private setBounds(b: number, x: Float32Array) {
    const w = this.width, h = this.height;
    for (let i = 1; i <= w; i++) { x[this.ix(i, 0)] = b === 2 ? -x[this.ix(i, 1)] : x[this.ix(i, 1)]; x[this.ix(i, h + 1)] = b === 2 ? -x[this.ix(i, h)] : x[this.ix(i, h)]; }
    for (let j = 1; j <= h; j++) { x[this.ix(0, j)] = b === 1 ? -x[this.ix(1, j)] : x[this.ix(1, j)]; x[this.ix(w + 1, j)] = b === 1 ? -x[this.ix(w, j)] : x[this.ix(w, j)]; }
    x[this.ix(0, 0)] = .5 * (x[this.ix(1, 0)] + x[this.ix(0, 1)]); x[this.ix(w + 1, 0)] = .5 * (x[this.ix(w, 0)] + x[this.ix(w + 1, 1)]);
    x[this.ix(0, h + 1)] = .5 * (x[this.ix(1, h + 1)] + x[this.ix(0, h)]); x[this.ix(w + 1, h + 1)] = .5 * (x[this.ix(w, h + 1)] + x[this.ix(w + 1, h)]);
  }
  private linear(b: number, x: Float32Array, x0: Float32Array, a: number) {
    const w = this.width, h = this.height, c = 1 + 4 * a;
    for (let k = 0; k < this.iterations; k++) {
      for (let y = 1; y <= h; y++) for (let xx = 1; xx <= w; xx++) { const i = this.ix(xx, y); x[i] = (x0[i] + a * (x[i - 1] + x[i + 1] + x[i - w - 2] + x[i + w + 2])) / c; }
      this.setBounds(b, x);
    }
  }
  private project(u: Float32Array, v: Float32Array) {
    const w = this.width, h = this.height, p = this.pressure, d = this.divergence;
    for (let y = 1; y <= h; y++) for (let x = 1; x <= w; x++) { const i = this.ix(x, y); if (this.solid[i]) { d[i] = 0; p[i] = 0; u[i] = 0; v[i] = 0; continue; } d[i] = -.5 * ((u[i + 1] - u[i - 1]) / w + (v[i + w + 2] - v[i - w - 2]) / h); p[i] = 0; }
    this.setBounds(0, d); this.setBounds(0, p);
    for (let k = 0; k < this.iterations; k++) { for (let y = 1; y <= h; y++) for (let x = 1; x <= w; x++) { const i = this.ix(x, y); p[i] = (d[i] + p[i - 1] + p[i + 1] + p[i - w - 2] + p[i + w + 2]) / 4; } this.setBounds(0, p); }
    for (let y = 1; y <= h; y++) for (let x = 1; x <= w; x++) { const i = this.ix(x, y); if (this.solid[i]) { u[i] = 0; v[i] = 0; continue; } u[i] -= .5 * w * (p[i + 1] - p[i - 1]); v[i] -= .5 * h * (p[i + w + 2] - p[i - w - 2]); }
    this.setBounds(1, u); this.setBounds(2, v);
  }
  private advect(b: number, d: Float32Array, d0: Float32Array, u: Float32Array, v: Float32Array) {
    const w = this.width, h = this.height, dt0x = this.dt * w, dt0y = this.dt * h;
    for (let y = 1; y <= h; y++) for (let x = 1; x <= w; x++) {
      const i = this.ix(x, y); let px = x - dt0x * u[i], py = y - dt0y * v[i];
      px = Math.max(.5, Math.min(w + .5, px)); py = Math.max(.5, Math.min(h + .5, py));
      const x0 = Math.floor(px), x1 = x0 + 1, y0 = Math.floor(py), y1 = y0 + 1, sx = px - x0, sy = py - y0;
      d[i] = (1 - sy) * ((1 - sx) * d0[this.ix(x0, y0)] + sx * d0[this.ix(x1, y0)]) + sy * ((1 - sx) * d0[this.ix(x0, y1)] + sx * d0[this.ix(x1, y1)]);
    }
    this.setBounds(b, d);
  }
  clear() { this.u.fill(0); this.v.fill(0); this.u0.fill(0); this.v0.fill(0); this.dye.fill(0); this.dye0.fill(0); this.solid.fill(0); }
  sample(x: number, y: number) { const i = this.ix(Math.max(1, Math.min(this.width, Math.round(x * this.width))), Math.max(1, Math.min(this.height, Math.round(y * this.height)))); return [this.u[i] * 60, this.v[i] * 60] as const; }
  isSolidAt(x: number, y: number) { return this.solid[this.ix(Math.max(1, Math.min(this.width, Math.round(x * this.width))), Math.max(1, Math.min(this.height, Math.round(y * this.height))))] === 1; }
  get dyeAmount() { let n = 0; for (let i = 0; i < this.dye.length; i++) if (this.dye[i] > .05) n++; return n; }
}
