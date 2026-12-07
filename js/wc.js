/* Tiny procedural watercolor engine (browser port of wc.py).
 *
 * Paint is stored as optical density (Beer-Lambert), so overlapping washes glaze
 * like real transparent watercolor. Output is RGB on white (or unmixed to RGBA).
 * Geometry is in "design units" (a 1200 x 1200 page); the canvas scale k turns
 * design units into pixels, so the same painting renders at any resolution.
 */
(function (root) {
  'use strict';

  // ---------------------------------------------------------------- random
  class Rng {
    constructor(seed) { this.s = (seed >>> 0) ^ 0x9e3779b9; this._g = null; }
    random() { // mulberry32
      let t = (this.s = (this.s + 0x6D2B79F5) | 0);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    uniform(a, b) { return a + (b - a) * this.random(); }
    normal(mu = 0, sd = 1) {
      if (this._g !== null) { const g = this._g; this._g = null; return mu + sd * g; }
      let u = 0; while (u === 0) u = this.random();
      const v = this.random(), r = Math.sqrt(-2 * Math.log(u));
      this._g = r * Math.sin(2 * Math.PI * v);
      return mu + sd * r * Math.cos(2 * Math.PI * v);
    }
    integers(a, b) { return a + Math.floor(this.random() * (b - a)); }
    choice(arr) { return arr[Math.floor(this.random() * arr.length)]; }
  }

  // ---------------------------------------------------------------- small helpers
  function hexc(h) {
    if (Array.isArray(h)) return h;
    h = h.replace('#', '');
    return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16) / 255);
  }
  function linspace(a, b, n, endpoint = true) {
    const out = new Array(Math.max(0, n));
    if (n === 1) { out[0] = a; return out; }
    const d = endpoint ? (b - a) / (n - 1) : (b - a) / n;
    for (let i = 0; i < n; i++) out[i] = a + d * i;
    return out;
  }

  function resample(pts, step = 2.0, closed = true) {
    const P = closed ? pts.concat([pts[0]]) : pts;
    const s = [0];
    for (let i = 1; i < P.length; i++) s.push(s[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const total = s[s.length - 1];
    if (total < 1e-6) return pts.slice();
    const n = Math.max(8, Math.floor(total / step));
    const sn = linspace(0, total, n, !closed);
    const out = new Array(n);
    let j = 0;
    for (let i = 0; i < n; i++) {
      const v = sn[i];
      while (j < s.length - 2 && s[j + 1] < v) j++;
      const seg = s[j + 1] - s[j];
      const t = seg > 0 ? Math.min(1, Math.max(0, (v - s[j]) / seg)) : 0;
      out[i] = [P[j][0] + (P[j + 1][0] - P[j][0]) * t, P[j][1] + (P[j + 1][1] - P[j][1]) * t];
    }
    return out;
  }

  function normals(pts, closed = true) {
    const n = pts.length, out = new Array(n);
    for (let i = 0; i < n; i++) {
      let dx, dy;
      if (closed) {
        const a = pts[(i + 1) % n], b = pts[(i - 1 + n) % n];
        dx = a[0] - b[0]; dy = a[1] - b[1];
      } else if (i === 0) { dx = pts[1][0] - pts[0][0]; dy = pts[1][1] - pts[0][1]; }
      else if (i === n - 1) { dx = pts[n - 1][0] - pts[n - 2][0]; dy = pts[n - 1][1] - pts[n - 2][1]; }
      else { dx = (pts[i + 1][0] - pts[i - 1][0]) / 2; dy = (pts[i + 1][1] - pts[i - 1][1]) / 2; }
      const l = Math.hypot(dx, dy) + 1e-9;
      out[i] = [dy / l, -dx / l];
    }
    return out;
  }

  function gauss1dWrap(x, sigma) {
    const n = x.length, r = Math.floor(4 * sigma + 0.5), k = [];
    let ks = 0;
    for (let j = -r; j <= r; j++) { const v = Math.exp(-0.5 * (j / sigma) ** 2); k.push(v); ks += v; }
    const out = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = -r; j <= r; j++) s += k[j + r] * x[(((i + j) % n) + n) % n];
      out[i] = s / ks;
    }
    return out;
  }

  function wobble(pts, amp, corr, rng, step = 2.0) {
    const n = pts.length;
    let x = new Float64Array(n);
    for (let i = 0; i < n; i++) x[i] = rng.normal();
    x = gauss1dWrap(x, Math.min(Math.max(1.0, corr / step), n / 6));
    let m = 0; for (let i = 0; i < n; i++) m += x[i]; m /= n;
    let v = 0; for (let i = 0; i < n; i++) { x[i] -= m; v += x[i] * x[i]; }
    const sd = Math.sqrt(v / n) + 1e-9;
    const nr = normals(pts, true), out = new Array(n);
    for (let i = 0; i < n; i++) {
      const d = x[i] / sd * amp;
      out[i] = [pts[i][0] + nr[i][0] * d, pts[i][1] + nr[i][1] * d];
    }
    return out;
  }

  function bez(P, n = 80) {
    const out = new Array(n);
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : i / (n - 1), u = 1 - t;
      if (P.length === 3) {
        out[i] = [u * u * P[0][0] + 2 * u * t * P[1][0] + t * t * P[2][0],
                  u * u * P[0][1] + 2 * u * t * P[1][1] + t * t * P[2][1]];
      } else {
        const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
        out[i] = [a * P[0][0] + b * P[1][0] + c * P[2][0] + d * P[3][0],
                  a * P[0][1] + b * P[1][1] + c * P[2][1] + d * P[3][1]];
      }
    }
    return out;
  }

  function ribbon(pts, w0, w1) {
    pts = resample(pts, 2.0, false);
    if (w1 == null) w1 = w0;
    const nr = normals(pts, false), n = pts.length, left = [], right = [];
    for (let i = 0; i < n; i++) {
      const wd = (w0 + (w1 - w0) * (n === 1 ? 0 : i / (n - 1))) / 2;
      left.push([pts[i][0] + nr[i][0] * wd, pts[i][1] + nr[i][1] * wd]);
      right.push([pts[i][0] - nr[i][0] * wd, pts[i][1] - nr[i][1] * wd]);
    }
    return left.concat(right.reverse());
  }

  function rot(p, deg) {
    const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return p.map(q => [q[0] * c - q[1] * s, q[0] * s + q[1] * c]);
  }

  /** Petal/leaf outline along +x from the origin. a: base fullness, b: tip
   * fullness (small = blunt), bend: curve sideways, skew: asymmetry. */
  function petal(L, W, a = 0.7, b = 0.6, bend = 0.0, n = 70, skew = 0.0) {
    const t = linspace(0, 1, n), w = t.map(v => (v ** a) * ((1 - v) ** b));
    const wm = Math.max(...w) || 1;
    const left = [], right = [];
    for (let i = 0; i < n; i++) {
      const wi = w[i] / wm * W / 2, c = bend * L * t[i] * t[i];
      left.push([t[i] * L, c + wi * (1 + skew)]);
      right.push([t[i] * L, c - wi * (1 - skew)]);
    }
    return left.concat(right.reverse());
  }

  /** 2x2 matrix mapping a flower plane onto the page (squash, then spin). */
  function plane(tilt = 0, spin = 0) {
    const a = spin * Math.PI / 180, ct = Math.cos(tilt * Math.PI / 180);
    return [[Math.cos(a), -Math.sin(a) * ct], [Math.sin(a), Math.cos(a) * ct]];
  }
  function mv(M, v) { return [M[0][0] * v[0] + M[0][1] * v[1], M[1][0] * v[0] + M[1][1] * v[1]]; }

  function place(p, origin, ang = 0, M = null) {
    let q = rot(p, ang);
    if (M) q = q.map(v => mv(M, v));
    return q.map(v => [v[0] + origin[0], v[1] + origin[1]]);
  }

  // ---------------------------------------------------------------- blur
  function boxSizes(sigma, n) {
    const wIdeal = Math.sqrt((12 * sigma * sigma / n) + 1);
    let wl = Math.floor(wIdeal); if (wl % 2 === 0) wl--;
    const wu = wl + 2;
    const m = Math.round((12 * sigma * sigma - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4));
    const out = [];
    for (let i = 0; i < n; i++) out.push(i < m ? wl : wu);
    return out;
  }

  // one 1D pass along rows (horiz) or columns, either a kernel or a box of radius r
  function pass(src, dst, w, h, horiz, wrap, kernel, r) {
    const len = horiz ? w : h, lines = horiz ? h : w;
    const stride = horiz ? 1 : w, lstride = horiz ? w : 1;
    const idx = new Int32Array(len + 2 * r + 2);
    for (let j = -r - 1; j <= len + r; j++) {
      let q = j;
      if (wrap) q = ((q % len) + len) % len; else q = q < 0 ? 0 : (q >= len ? len - 1 : q);
      idx[j + r + 1] = q;
    }
    const off = r + 1;
    for (let l = 0; l < lines; l++) {
      const base = l * lstride;
      if (kernel) {
        for (let i = 0; i < len; i++) {
          let s = 0;
          for (let j = -r; j <= r; j++) s += kernel[j + r] * src[base + idx[i + j + off] * stride];
          dst[base + i * stride] = s;
        }
      } else {
        const inv = 1 / (2 * r + 1);
        let s = 0;
        for (let j = -r; j <= r; j++) s += src[base + idx[j + off] * stride];
        for (let i = 0; i < len; i++) {
          dst[base + i * stride] = s * inv;
          s += src[base + idx[i + r + 1 + off] * stride] - src[base + idx[i - r + off] * stride];
        }
      }
    }
  }

  function blur(src, w, h, sigma, wrap = false) {
    if (!(sigma > 0.25)) return Float32Array.from(src);
    const a = Float32Array.from(src), b = new Float32Array(src.length);
    if (sigma <= 3.0) {
      const r = Math.ceil(3.5 * sigma), k = new Float32Array(2 * r + 1);
      let ks = 0;
      for (let j = -r; j <= r; j++) { k[j + r] = Math.exp(-0.5 * (j / sigma) ** 2); ks += k[j + r]; }
      for (let j = 0; j < k.length; j++) k[j] /= ks;
      pass(a, b, w, h, true, wrap, k, r);
      pass(b, a, w, h, false, wrap, k, r);
      return a;
    }
    for (const bs of boxSizes(sigma, 3)) {
      const r = (bs - 1) / 2;
      pass(a, b, w, h, true, wrap, null, r);
      pass(b, a, w, h, false, wrap, null, r);
    }
    return a;
  }

  // ---------------------------------------------------------------- textures
  const TEX_CACHE = {};
  function makeTextures(k) {
    const key = k.toFixed(4);
    if (TEX_CACHE[key]) return TEX_CACHE[key];
    const r = new Rng(424242), N = Math.max(256, Math.round(1024 * k));
    const z = sig => {
      const a = new Float32Array(N * N);
      for (let i = 0; i < a.length; i++) a[i] = r.normal();
      const b = blur(a, N, N, sig * k, true);
      let m = 0, v = 0;
      for (let i = 0; i < b.length; i++) m += b[i];
      m /= b.length;
      for (let i = 0; i < b.length; i++) v += (b[i] - m) ** 2;
      const sd = Math.sqrt(v / b.length) + 1e-9;
      for (let i = 0; i < b.length; i++) b[i] /= sd;
      return b;
    };
    const tex = [[22, 6], [34, 9], [15, 4]].map(([big, small]) => {
      const A = z(big), B = z(small), out = new Float32Array(N * N);
      for (let i = 0; i < out.length; i++) out[i] = 0.5 + 0.5 * Math.tanh((0.8 * A[i] + 0.4 * B[i]) * 0.9);
      return out;
    });
    const g1 = z(1.0), g3 = z(3.0), paper = new Float32Array(N * N);
    for (let i = 0; i < paper.length; i++) paper[i] = 0.5 + 0.5 * Math.tanh((0.7 * g1[i] + 0.5 * g3[i]) * 0.8);
    for (const key2 of Object.keys(TEX_CACHE)) delete TEX_CACHE[key2]; // keep one scale only
    return (TEX_CACHE[key] = { N, tex, paper });
  }

  // ---------------------------------------------------------------- raster helper
  let RC = null, RCW = 0, RCH = 0;
  function maskCtx(w, h) {
    if (!RC || RCW < w || RCH < h) {
      RCW = Math.max(w, RCW, 256); RCH = Math.max(h, RCH, 256);
      let c;
      if (typeof OffscreenCanvas !== 'undefined') c = new OffscreenCanvas(RCW, RCH);
      else { c = document.createElement('canvas'); c.width = RCW; c.height = RCH; }
      RC = c.getContext('2d', { willReadFrequently: true });
    }
    return RC;
  }
  function rasterize(w, h, draw) {
    const ctx = maskCtx(w, h);
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
    ctx.beginPath(); // the clip rect must not stay in the path, or fills become box-with-hole
    ctx.fillStyle = '#000'; ctx.strokeStyle = '#000';
    draw(ctx);
    ctx.restore();
    const d = ctx.getImageData(0, 0, w, h).data, m = new Float32Array(w * h);
    for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] / 255;
    return m;
  }

  const DEF_G = { layers: 1, alpha: 1, wob: 1, blotch: 1, edge: 1, gran: 1, soft: 1 };

  // ---------------------------------------------------------------- canvas
  class Canvas {
    constructor(W = 1200, H = 1200, seed = 1, opts = {}) {
      this.W = W; this.H = H;
      this.k = opts.k || 1;
      this.PW = Math.round(W * this.k); this.PH = Math.round(H * this.k);
      this.rng = new Rng(seed);
      this.A = new Float32Array(this.PW * this.PH * 3);
      this.T = makeTextures(this.k);
      this.g = Object.assign({}, DEF_G, opts.g || {});
      this.washes = 0;
    }

    _crop(T, w, h) {
      const N = this.T.N, ox = this.rng.integers(0, N), oy = this.rng.integers(0, N);
      const out = new Float32Array(w * h);
      const col = new Int32Array(w);
      for (let x = 0; x < w; x++) col[x] = (ox + x) % N;
      for (let y = 0; y < h; y++) {
        const row = ((oy + y) % N) * N, o = y * w;
        for (let x = 0; x < w; x++) out[o + x] = T[row + col[x]];
      }
      return out;
    }

    // pixel-space bounding box of design-space points
    _box(pts, pad) {
      const k = this.k;
      let xa = Infinity, ya = Infinity, xb = -Infinity, yb = -Infinity;
      for (const p of pts) {
        if (p[0] < xa) xa = p[0]; if (p[0] > xb) xb = p[0];
        if (p[1] < ya) ya = p[1]; if (p[1] > yb) yb = p[1];
      }
      return [Math.max(0, Math.floor(xa * k) - pad), Math.max(0, Math.floor(ya * k) - pad),
              Math.min(this.PW, Math.ceil(xb * k) + pad), Math.min(this.PH, Math.ceil(yb * k) + pad)];
    }

    _apply(D, box, color, color2 = null, grad = null, strength = 1.0) {
      const [x0, y0, x1, y1] = box, w = x1 - x0, h = y1 - y0, A = this.A, PW = this.PW, k = this.k;
      const dens = c => hexc(c).map(v => -Math.log(Math.min(1, Math.max(0.02, v))));
      const a1 = dens(color);
      if (!color2) {
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const d = D[y * w + x] * strength;
          if (d === 0) continue;
          const i = ((y0 + y) * PW + x0 + x) * 3;
          A[i] += d * a1[0]; A[i + 1] += d * a1[1]; A[i + 2] += d * a1[2];
        }
        return;
      }
      const a2 = dens(color2);
      const p0 = [grad[0][0] * k, grad[0][1] * k], p1 = [grad[1][0] * k, grad[1][1] * k];
      const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dd = dx * dx + dy * dy || 1;
      const tc = this._crop(this.T.tex[1], w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const j = y * w + x, d = D[j] * strength;
        if (d === 0) continue;
        let t = ((x0 + x - p0[0]) * dx + (y0 + y - p0[1]) * dy) / dd + 0.25 * (tc[j] - 0.5);
        t = t < 0 ? 0 : (t > 1 ? 1 : t);
        const i = ((y0 + y) * PW + x0 + x) * 3;
        A[i] += d * (a1[0] * (1 - t) + a2[0] * t);
        A[i + 1] += d * (a1[1] * (1 - t) + a2[1] * t);
        A[i + 2] += d * (a1[2] * (1 - t) + a2[2] * t);
      }
    }

    wash(poly, color, o = {}) {
      const g = this.g, r = this.rng, k = this.k;
      const color2 = o.color2 || null, grad = o.grad || null;
      const layers = Math.max(1, Math.round((o.layers ?? 14) * g.layers));
      const alpha = (o.alpha ?? 0.085) * g.alpha;
      const wob = (o.wob ?? 1.0) * g.wob;
      const blotch = Math.min(1, (o.blotch ?? 0.55) * g.blotch);
      const edge = (o.edge ?? 1.4) * g.edge;
      const gran = Math.min(1.9, (o.gran ?? 0.3) * g.gran);
      const soft = (o.soft ?? 0.8) * g.soft;
      const strength = o.strength ?? 1.0;
      this.washes++;

      poly = resample(poly, 2.0);
      let xa = Infinity, ya = Infinity, xb = -Infinity, yb = -Infinity;
      for (const p of poly) { xa = Math.min(xa, p[0]); xb = Math.max(xb, p[0]); ya = Math.min(ya, p[1]); yb = Math.max(yb, p[1]); }
      const size = Math.min(Math.max(xb - xa, yb - ya, 4.0), 260.0);
      let base = wobble(poly, 0.018 * size * wob, Math.max(30, size * 0.25), r);
      base = wobble(base, 0.008 * size * wob, Math.max(10, size * 0.08), r);
      const box = this._box(base, Math.floor((0.06 * size * wob + 16) * k) + 2);
      const [x0, y0, x1, y1] = box, w = x1 - x0, h = y1 - y0;
      if (w < 2 || h < 2) return;
      let D = new Float32Array(w * h);
      for (let i = 0; i < layers; i++) {
        let p = wobble(base, 0.009 * size * wob + 0.4, Math.max(8, size * 0.06), r);
        p = wobble(p, 0.0025 * size * wob + 0.5, 4, r);
        const mf = rasterize(w, h, ctx => {
          ctx.moveTo(p[0][0] * k - x0, p[0][1] * k - y0);
          for (let j = 1; j < p.length; j++) ctx.lineTo(p[j][0] * k - x0, p[j][1] * k - y0);
          ctx.closePath(); ctx.fill();
        });
        if (blotch > 0) {
          const t = this._crop(this.T.tex[i % 3], w, h), u = r.uniform(0.3, 0.7);
          for (let j = 0; j < mf.length; j++) {
            if (mf[j] === 0) continue;
            let c = (t[j] - u) / 0.12 + 0.5; c = c < 0 ? 0 : (c > 1 ? 1 : c);
            mf[j] *= (1 - blotch) + blotch * c;
          }
        }
        for (let j = 0; j < D.length; j++) D[j] += mf[j] * alpha;
      }
      if (soft > 0) D = blur(D, w, h, soft * k);
      const es = o.edgeSigma || Math.max(2.5, size * 0.012);
      const Db = blur(D, w, h, es * k);
      for (let j = 0; j < D.length; j++) { const e = D[j] - Db[j]; if (e > 0) D[j] += edge * e; }
      if (gran > 0) {
        const P = this._crop(this.T.paper, w, h);
        for (let j = 0; j < D.length; j++) D[j] *= (1 - gran / 2) + gran * P[j];
      }
      this._apply(D, box, color, color2, grad, strength);
    }

    line(pts, color, w0 = 3.0, w1 = null, o = {}) {
      const k = this.k, strength = o.strength ?? 0.7, bl = o.blur ?? 0.7;
      if (w1 == null) w1 = w0;
      const box = this._box(pts, Math.floor((Math.max(w0, w1) + 6) * k) + 2);
      const [x0, y0, x1, y1] = box, w = x1 - x0, h = y1 - y0;
      if (w < 2 || h < 2) return;
      const n = pts.length - 1;
      let D = rasterize(w, h, ctx => {
        ctx.lineCap = 'round';
        for (let i = 0; i < n; i++) {
          const th = w0 + (w1 - w0) * i / Math.max(1, n - 1);
          ctx.lineWidth = Math.max(1, Math.round(th)) * k;
          ctx.beginPath();
          ctx.moveTo(pts[i][0] * k - x0, pts[i][1] * k - y0);
          ctx.lineTo(pts[i + 1][0] * k - x0, pts[i + 1][1] * k - y0);
          ctx.stroke();
        }
      });
      if (bl) D = blur(D, w, h, bl * k);
      const P = this._crop(this.T.paper, w, h);
      for (let j = 0; j < D.length; j++) D[j] *= strength * (0.7 + 0.6 * P[j]);
      this._apply(D, box, color);
    }

    dot(c, r, color, o = {}) {
      const poly = linspace(0, 2 * Math.PI, 40, false).map(t => [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]);
      this.wash(poly, color, Object.assign({ layers: 6, alpha: 0.16, blotch: 0.3, edge: 1.0 }, o));
    }

    stem(ctrl, w0, w1, color, color2 = null, o = {}) {
      const pts = bez(ctrl);
      this.wash(ribbon(pts, w0, w1), color, Object.assign({ wob: 0.25, layers: 9, alpha: 0.11, blotch: 0.3 }, o,
        { color2, grad: color2 ? [pts[0], pts[pts.length - 1]] : null }));
      return pts;
    }

    leaf(base, ang, L, W, color, color2 = null, o = {}) {
      const { a = 0.55, b = 0.85, bend = 0.0, vein = '#4f6b3a', veins = 3, skew = 0.0, M = null, ...kw } = o;
      const p = petal(L, W, a, b, bend, 70, skew);
      const pts = place(p, base, ang, M);
      const tipc = place([[L, bend * L]], base, ang, M)[0];
      this.wash(pts, color, Object.assign({}, kw, { color2, grad: color2 ? [base, tipc] : null }));
      if (vein) {
        const mid = place(linspace(0.02, 0.9, 30).map(t => [t * L, bend * L * t * t]), base, ang, M);
        this.line(mid, vein, 2.2, 0.8, { strength: 0.35 });
        let wmax = 0;
        for (const ts of linspace(0, 1, 200)) wmax = Math.max(wmax, (ts ** a) * ((1 - ts) ** b));
        for (let i = 0; i < veins; i++) {
          const tt = 0.2 + 0.6 * i / Math.max(1, veins - 1);
          for (const sgn of [1, -1]) {
            const te = Math.min(tt + 0.13, 0.95);
            const we = (te ** a) * ((1 - te) ** b) / wmax * W / 2;
            const v = [[tt * L, bend * L * tt * tt], [te * L, bend * L * te * te + sgn * 0.62 * we]];
            this.line(place(v, base, ang, M), vein, 1.3, 0.6, { strength: 0.18 });
          }
        }
      }
      return tipc;
    }

    /** RGBA image. trim: crop to the painted area; transparent: unmix the white. */
    toImage({ trim = false, pad = 24, transparent = false } = {}) {
      const { A, PW, PH } = this;
      let x0 = 0, y0 = 0, x1 = PW, y1 = PH;
      if (trim) {
        let xa = PW, ya = PH, xb = -1, yb = -1;
        for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
          const i = (y * PW + x) * 3;
          if (A[i] + A[i + 1] + A[i + 2] > 0.03) {
            if (x < xa) xa = x; if (x > xb) xb = x; if (y < ya) ya = y; if (y > yb) yb = y;
          }
        }
        if (xb >= 0) {
          x0 = Math.max(0, xa - pad); x1 = Math.min(PW, xb + pad);
          y0 = Math.max(0, ya - pad); y1 = Math.min(PH, yb + pad);
        }
      }
      const w = x1 - x0, h = y1 - y0, out = new Uint8ClampedArray(w * h * 4);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = ((y + y0) * PW + x + x0) * 3, o = (y * w + x) * 4;
        const r = Math.exp(-A[i]), g = Math.exp(-A[i + 1]), b = Math.exp(-A[i + 2]);
        if (!transparent) {
          out[o] = r * 255 + 0.5; out[o + 1] = g * 255 + 0.5; out[o + 2] = b * 255 + 0.5; out[o + 3] = 255;
        } else {
          const m = Math.min(r, g, b), al = 1 - m;
          if (al < 1 / 255) continue;
          out[o] = (r - m) / al * 255 + 0.5; out[o + 1] = (g - m) / al * 255 + 0.5;
          out[o + 2] = (b - m) / al * 255 + 0.5; out[o + 3] = al * 255 + 0.5;
        }
      }
      return { w, h, data: out };
    }
  }

  root.WC = { Rng, Canvas, hexc, linspace, resample, wobble, bez, ribbon, rot, petal, plane, place, mv, blur };
})(typeof self !== 'undefined' ? self : this);
