/* Flower presets (browser port of flowers.py) and the paint job runner.
 * Every flower reads cv.cfg: colors, petalDelta (petal count offset), petalSize,
 * leaves (multiplier on leaf count) and sandbox (shape sliders for the Sandbox bloom).
 */
(function (root) {
  'use strict';
  const { Canvas, petal, place, plane, mv, bez, rot, linspace, Rng, hexc, blur } = root.WC;
  const S = 1200;

  const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const mul = (a, s) => [a[0] * s, a[1] * s];
  const mulv = (a, b) => [a[0] * b[0], a[1] * b[1]];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rot1 = (v, deg) => rot([v], deg)[0];
  const cosd = d => Math.cos(d * Math.PI / 180);

  // role: 'petal' = count and size follow the sliders, 'size' = size only, 'leaf' = neither
  function radial(cv, c, n, L, W, color, color2, o = {}) {
    const { tilt = 0, spin = 0, start = 0, a = 0.6, b = 0.5, bend = 0.0, jitter = 6, role = 'petal', ...kw } = o;
    const cf = cv.cfg, r = cv.rng;
    if (role !== 'leaf') { L *= cf.petalSize; W *= cf.petalSize; }
    if (role === 'petal') n = Math.max(2, n + cf.petalDelta);
    const M = plane(tilt, spin), tips = [];
    for (let i = 0; i < n; i++) {
      const th = start + 360 * i / n + r.normal(0, jitter);
      const Li = L * r.uniform(0.92, 1.06);
      const p = petal(Li, W * r.uniform(0.92, 1.05), a, b, bend * r.uniform(-1, 1));
      const q = place(p, c, th, M), tip = place([[Li, 0]], c, th, M)[0];
      tips.push(tip);
      cv.wash(q, color, Object.assign({}, kw, { color2, grad: color2 ? [c, tip] : null }));
    }
    return tips;
  }

  function stamens(cv, c, n, r, color = '#d9a520', stalk = '#c9b26a', M = null, dot = 4.5) {
    const rng = cv.rng, ps = cv.cfg.petalSize;
    r *= ps; dot *= ps;
    for (let i = 0; i < n; i++) {
      const th = 2 * Math.PI * rng.random(), rr = r * rng.uniform(0.5, 1.0);
      let e = [Math.cos(th) * rr, Math.sin(th) * rr];
      if (M) e = mv(M, e);
      e = add(c, e);
      cv.line([c, e], stalk, 1.6, 1.0, { strength: 0.35 });
      cv.dot(e, dot * rng.uniform(0.8, 1.2), color, { layers: 4, alpha: 0.25, gran: 0.2 });
    }
  }

  function ellipse(c, rx, ry, ang = 0, n = 60) {
    return place(linspace(0, 2 * Math.PI, n, false).map(t => [rx * Math.cos(t), ry * Math.sin(t)]), c, ang);
  }

  function bud(cv, base, ang, L, W, color, color2 = null, sepal = null, sepals = true) {
    const tip = cv.leaf(base, ang, L, W, color, color2, { a: 0.7, b: 0.7, vein: null, layers: 10, edge: 1.8 });
    if (sepals) {
      for (const s of [-22, 22]) {
        cv.leaf(base, ang + s, L * 0.45, W * 0.32, sepal || cv.cfg.colors.leaf || '#7f9c5a', null,
          { vein: null, layers: 7, a: 0.4, b: 1 });
      }
    }
    return tip;
  }

  function at(pts, t) {
    const N = pts.length, i = Math.floor(clamp(t, 0, 1) * (N - 1));
    const a = pts[Math.min(N - 1, i + 2)], b = pts[Math.max(0, i - 2)];
    return [pts[i], Math.atan2(a[1] - b[1], a[0] - b[0]) * 180 / Math.PI];
  }

  // Scale a hand-placed list of leaves by the leaf slider: drop evenly, or add jittered copies.
  function leafSet(cv, list, jit) {
    const n = Math.max(0, Math.round(list.length * cv.cfg.leaves));
    if (n === list.length) return list;
    const out = [];
    if (n < list.length) {
      for (let i = 0; i < n; i++) out.push(list[Math.floor((i + 0.5) * list.length / n)]);
      return out;
    }
    out.push(...list);
    for (let i = list.length; i < n; i++) out.push(jit(list[i % list.length], cv.rng));
    return out;
  }
  const countLeaves = (cv, n) => Math.max(0, Math.round(n * cv.cfg.leaves));

  // ---------------------------------------------------------------- 1 Syringa
  function syringa(cv) {
    const C = cv.cfg.colors, ps = cv.cfg.petalSize;
    const br = cv.stem([[150, 1150], [330, 780], [690, 820], [1020, 330]], 18, 6, C.branch, '#7d8f55');
    for (const [t, Lf] of leafSet(cv, [[0.15, 240], [0.42, 220], [0.72, 170]],
      (v, r) => [clamp(v[0] + r.uniform(-0.1, 0.1), 0.05, 0.92), v[1] * r.uniform(0.75, 1)])) {
      const [p, d] = at(br, t);
      cv.leaf(p, d - 64, Lf, Lf * 0.48, C.leaf, C.leafDark, { a: 0.45, b: 0.95, bend: 0.08 });
      cv.leaf(p, d + 60, Lf * 0.92, Lf * 0.46, C.leafLight, C.leaf, { a: 0.45, b: 0.95, bend: -0.08 });
    }
    const bloom = (t, off, R, tilt, spin, start) => {
      const [p] = at(br, t), c = add(p, off);
      cv.stem([p, add(p, mulv(off, [0.2, 0.6])), c], 6, 4, '#86825a');
      const M = plane(tilt, spin);
      radial(cv, c, 4, R, R * 0.8, C.petal, C.petal2, { tilt, spin, start, a: 0.45, b: 0.42, layers: 12,
        alpha: 0.08, edge: 2.4, blotch: 0.6, jitter: 5 });
      radial(cv, c, 2, R * 0.7, R * 0.45, C.shadow, null, { tilt, spin, start: start + 50, a: 0.5, b: 0.7,
        layers: 6, alpha: 0.07, edge: 0.6, blotch: 0.7, strength: 0.7, role: 'size' });
      cv.dot(c, R * 0.15 * ps, C.center, { layers: 6, alpha: 0.12 });
      stamens(cv, c, 28, R * 0.3, C.stamen, '#cfc07a', M, R * 0.035);
    };
    bloom(0.30, [-25, -230], 150, 25, -20, 10);
    bloom(0.60, [20, -250], 140, 38, 15, 30);
    bloom(0.85, [90, 190], 125, 30, 70, 5);
    const [p, d] = at(br, 1.0);
    bud(cv, p, d, 80, 52, '#dfe3d6', '#f0efe6', C.leaf);
  }

  // ---------------------------------------------------------------- 2 Glacier lily
  function glacierLily(cv) {
    const C = cv.cfg.colors, r = cv.rng, ps = cv.cfg.petalSize, delta = cv.cfg.petalDelta;
    for (const [b, ang, L, W, kind, bend] of leafSet(cv,
      [[[600, 1150], -112, 560, 170, 0, -0.06], [[610, 1150], -62, 480, 150, 1, 0.08]],
      (v, rr) => [add(v[0], [rr.uniform(-30, 30), 0]), v[1] + rr.uniform(-25, 25), v[2] * rr.uniform(0.7, 0.95),
        v[3] * rr.uniform(0.8, 1), rr.random() < 0.5 ? 0 : 1, -v[5]])) {
      cv.leaf(b, ang, L, W, kind ? C.leafLight : C.leaf, kind ? C.leaf : C.leafDark,
        { a: 0.4, b: 0.9, bend, veins: 0 });
    }
    const lily = (P, ctrl, scale, face) => {
      cv.stem(ctrl, 9, 6, '#7f8a4c', '#8d6c4a');
      scale *= ps;
      for (let k = 0; k < 6; k++) {
        const dx = (k - 2.5) * 9 * scale;
        const e = add(P, [dx + face * 8, 120 * scale + r.normal(0, 8)]);
        cv.line([add(P, [0, 8]), e], '#d9c98c', 1.8, 1.4, { strength: 0.45 });
        cv.wash(place(petal(26 * scale, 8 * scale, 0.5, 0.5), sub(e, [0, 13 * scale]), 90), C.anther,
          { layers: 5, alpha: 0.2, edge: 1, blotch: 0.2 });
      }
      cv.line([P, add(P, [face * 4, 150 * scale])], '#bfc58d', 2.5, 2, { strength: 0.4 });
      const n = Math.max(3, 6 + delta);
      const angs = (delta === 0 ? [-170, -140, -112, -70, -40, -12] : linspace(-170, -12, n)).map(a => a + face * 6);
      angs.forEach((ang, i) => {
        const L = 220 * scale * r.uniform(0.9, 1.05);
        const bend = ang < -90 ? -0.22 : 0.22;
        const back = Math.abs(i - (n - 1) / 2) < 1;
        const q = place(petal(L, 62 * scale, 0.55, 0.85, bend), P, ang);
        const tip = place([[L, bend * L]], P, ang)[0];
        cv.wash(q, back ? C.back : C.petal, { color2: back ? null : C.petal2, grad: back ? null : [tip, P],
          layers: 13, alpha: 0.085, edge: 1.8, strength: back ? 0.6 : 0.95 });
        cv.line(place(linspace(0.05, 0.55, 12).map(t => [t * L, bend * L * t * t]), P, ang), C.vein, 3, 1,
          { strength: 0.25, blur: 2 });
      });
    };
    lily([440, 470], [[600, 1140], [560, 700], [470, 380], [440, 470]], 1.0, -1);
    lily([830, 610], [[620, 1140], [720, 760], [850, 520], [830, 610]], 0.85, 1);
    cv.stem([[615, 1140], [600, 850], [300, 740], [290, 830]], 7, 5, '#7f8a4c');
    cv.leaf([290, 828], 95, 120, 38, C.bud, '#c9a23a', { a: 0.5, b: 0.8, vein: null, layers: 10 });
  }

  // ---------------------------------------------------------------- 3 Camas
  function camas(cv) {
    const C = cv.cfg.colors, r = cv.rng;
    for (const [ang, L, bend] of leafSet(cv, [[-100, 640, 0.08], [-82, 560, -0.1], [-114, 430, 0.15], [-68, 380, -0.05]],
      (v, rr) => [v[0] + rr.uniform(-20, 20), v[1] * rr.uniform(0.6, 0.95), -v[2]])) {
      cv.leaf([590, 1180], ang, L, 34, C.leaf, C.leafDark, { a: 0.25, b: 1.0, bend, vein: null, layers: 10 });
    }
    const spike = (ctrl, n, scale) => {
      const pts = cv.stem(ctrl, 10 * scale, 5 * scale, C.stem);
      for (let k = 0; k < n; k++) {
        const t = 0.42 + 0.56 * k / (n - 1), [p] = at(pts, t), side = k % 2 === 0 ? 1 : -1;
        if (t < 0.84) {
          const off = [side * 75 * scale, 8 * scale], c = add(p, off);
          cv.line([p, add(p, mulv(off, [0.6, -1.5])), c], C.stem, 3 * scale, 2 * scale, { strength: 0.6 });
          const tilt = r.uniform(15, 45), spin = r.uniform(-40, 40);
          radial(cv, c, 6, 112 * scale * (1.1 - 0.35 * t), 32 * scale, C.petal, C.petal2, { tilt, spin,
            start: r.uniform(0, 60), a: 0.5, b: 0.9, bend: 0.12, layers: 11, alpha: 0.09, edge: 1.8 });
          stamens(cv, c, 6, 42 * scale, C.stamen, '#cfcde8', plane(tilt, spin), 5 * scale);
        } else {
          bud(cv, p, -90 + side * 35, 70 * scale * (1.3 - t * 0.6), 22 * scale, '#7d8f55', C.bud, null, false);
        }
      }
    };
    spike([[560, 1180], [540, 800], [600, 500], [590, 140]], 11, 1.0);
    spike([[640, 1180], [700, 900], [760, 650], [830, 430]], 8, 0.8);
  }

  // ---------------------------------------------------------------- 4 Woods' rose
  function woodsRose(cv) {
    const C = cv.cfg.colors, r = cv.rng, ps = cv.cfg.petalSize;
    const stems = {
      main: cv.stem([[300, 1180], [380, 950], [470, 800], [562, 690]], 14, 8, C.stem, C.cane),
      side: cv.stem([[470, 800], [600, 760], [760, 700], [870, 560]], 9, 6, C.stem),
      side2: cv.stem([[420, 880], [300, 820], [230, 700], [220, 600]], 8, 5, C.stem),
    };
    for (const t of [0.2, 0.45, 0.7]) {
      const [p, d] = at(stems.main, t);
      cv.line([p, add(p, rot1([16, 0], d - 120))], '#8a4a3a', 4, 1, { strength: 0.6 });
    }
    const pinnate = (base, ang, L, n = 2, sz = 72) => {
      const rach = place(linspace(0, L, 20).map(x => [x, 0]), base, ang);
      cv.line(rach, C.stem, 3, 2, { strength: 0.6 });
      for (let j = 0; j < n; j++) {
        const t = 0.3 + 0.45 * j / Math.max(1, n - 1), p = add(base, rot1([t * L, 0], ang));
        for (const s of [-1, 1]) cv.leaf(p, ang + s * 55, sz, sz * 0.56, C.leaf, C.leafDark, { a: 0.5, b: 0.7, veins: 2 });
      }
      cv.leaf(rach[rach.length - 1], ang, sz * 1.1, sz * 0.6, C.leaf, C.leafDark, { a: 0.5, b: 0.7, veins: 2 });
    };
    for (const [s, t, ang, L, n, sz] of leafSet(cv,
      [['main', 0.3, 195, 200, 2, 72], ['main', 0.62, 12, 190, 2, 72], ['side2', 0.5, 150, 150, 1, 62], ['side', 0.55, -60, 150, 1, 60]],
      (v, rr) => [v[0], clamp(v[1] + rr.uniform(-0.15, 0.15), 0.1, 0.9), v[2] + rr.uniform(-25, 25), v[3] * rr.uniform(0.7, 0.9), 1, v[5] * 0.9])) {
      pinnate(at(stems[s], t)[0], ang, L, n, sz);
    }
    const rose = (c, R, tilt, spin) => {
      const M = plane(tilt, spin), Rp = R * ps;
      radial(cv, c, 5, R, R * 1.02, C.base, C.petal, { tilt, spin, start: r.uniform(0, 72), a: 0.32, b: 0.28,
        layers: 13, alpha: 0.085, edge: 2.0 });
      cv.wash(ellipse(c, Rp * 0.2, Rp * 0.2 * cosd(tilt), spin), C.center, { layers: 7 });
      stamens(cv, c, 44, R * 0.36, C.stamen, '#d9c37a', M, R * 0.032);
    };
    rose([575, 500], 190, 18, 0);
    rose([885, 470], 125, 55, 25);
    bud(cv, [220, 600], -95, 105, 60, '#f0b6c6', '#cf5c80', C.leaf);
  }

  // ---------------------------------------------------------------- 5 Arrowleaf balsamroot
  function arrowLeaf(L, W) {
    const up = [...bez([[L, 0], [0.55 * L, 0.12 * W], [0.25 * L, 0.5 * W], [0.02 * L, 0.5 * W]], 40),
      ...bez([[0.02 * L, 0.5 * W], [-0.15 * L, 0.5 * W], [-0.24 * L, 0.28 * W], [-0.12 * L, 0.12 * W]], 30),
      ...bez([[-0.12 * L, 0.12 * W], [-0.05 * L, 0.05 * W], [0, 0.02 * W], [0.02 * L, 0]], 10)];
    return up.concat(up.map(([x, y]) => [x, -y]).reverse());
  }

  function balsamroot(cv) {
    const C = cv.cfg.colors, r = cv.rng, ps = cv.cfg.petalSize, B = [600, 1150];
    for (const [ang, L, W] of leafSet(cv, [[-124, 450, 200], [-58, 430, 190], [-91, 330, 150]],
      (v, rr) => [v[0] + rr.uniform(-25, 25), v[1] * rr.uniform(0.65, 0.9), v[2] * rr.uniform(0.7, 0.9)])) {
      const tip = add(B, rot1([L, 0], ang)), lb = add(B, rot1([0.3 * L, 0], ang));
      cv.stem([B, mul(add(B, lb), 0.5), lb], 8, 6, '#8c9c78');
      cv.wash(place(arrowLeaf(L * 0.75, W), lb, ang), C.leaf, { color2: C.leafDark, grad: [lb, tip], layers: 14, edge: 1.6 });
      cv.line([lb, add(lb, mul(sub(tip, lb), 0.9))], '#5f7550', 2.4, 1, { strength: 0.35 });
    }
    const head = (c, R, tilt, spin, ctrl) => {
      cv.stem(ctrl, 9, 6, '#80916a');
      radial(cv, c, 13, R, R * 0.3, C.petal, C.petal2, { tilt, spin, start: r.uniform(0, 30), a: 0.35, b: 0.45,
        layers: 10, alpha: 0.09, edge: 1.6, jitter: 4 });
      const Rp = R * ps, ry = cosd(tilt);
      cv.wash(ellipse(c, Rp * 0.3, Rp * 0.3 * ry, spin), C.disk, { color2: C.disk2,
        grad: [add(c, [0, -Rp * 0.3]), add(c, [0, Rp * 0.3])], layers: 10, edge: 1.5 });
      const M = plane(tilt, spin);
      for (let i = 0; i < 40; i++) {
        const rr = Rp * 0.26 * Math.sqrt(r.random()), th = r.random() * 6.28;
        cv.dot(add(c, mv(M, [Math.cos(th) * rr, Math.sin(th) * rr])), 4, '#6e4418', { layers: 3, alpha: 0.2 });
      }
    };
    head([430, 430], 175, 18, -10, [B, [560, 900], [440, 650], [430, 450]]);
    head([830, 560], 140, 50, 22, [B, [650, 900], [800, 720], [830, 580]]);
    cv.stem([B, [600, 950], [280, 820], [260, 700]], 7, 5, '#80916a');
    radial(cv, [260, 690], 7, 50, 26, '#a9b77f', '#e9b52a', { tilt: 40, a: 0.5, b: 0.6, layers: 8, role: 'size' });
  }

  // ---------------------------------------------------------------- 6 Shooting star
  function shootingStar(cv) {
    const C = cv.cfg.colors, r = cv.rng, ps = cv.cfg.petalSize, B = [600, 1180];
    for (const [ang, L] of leafSet(cv, [[-160, 300], [-128, 340], [-55, 330], [-22, 290]],
      (v, rr) => [v[0] + rr.uniform(-15, 15), v[1] * rr.uniform(0.7, 0.95)])) {
      cv.leaf(B, ang, L, 92, C.leaf, C.leafDark, { a: 1.3, b: 0.45, veins: 0 });
    }
    const apex = [600, 390];
    cv.stem([B, [590, 900], [610, 600], apex], 10, 6, C.stem, '#8a5a5a');
    const flower = (P, scale, lean) => {
      const n = Math.max(3, 5 + cv.cfg.petalDelta);
      for (const a0 of linspace(-150, -30, n)) {
        const ang = a0 + lean + r.normal(0, 5);
        const L = 150 * scale * r.uniform(0.9, 1.05), bend = ang > -90 ? 0.12 : -0.12;
        const q = place(petal(L, 46 * scale, 0.55, 0.75, bend), P, ang), tip = place([[L, bend * L]], P, ang)[0];
        cv.wash(q, C.base, { color2: C.petal, grad: [P, tip], layers: 12, alpha: 0.09, edge: 1.8 });
      }
      cv.wash(ellipse(add(P, [0, 6 * scale]), 22 * scale, 11 * scale), C.ring, { layers: 7 });
      cv.wash(place(petal(80 * scale, 26 * scale, 0.3, 1.0), add(P, [0, 8 * scale]), 90 - lean * 0.3), C.nose,
        { layers: 10, alpha: 0.1, edge: 1.2 });
    };
    for (const [dx, dy, sc, lean] of [[-250, 170, 0.9, -20], [-120, 260, 1.0, -8], [40, 280, 1.0, 5],
      [180, 220, 0.95, 15], [290, 120, 0.8, 25]]) {
      const P = add(apex, [dx, dy]);
      cv.stem([apex, add(apex, [dx * 0.55, -70]), add(P, [0, -130 * sc]), P], 4.5, 3, '#7d6a4a');
      flower(P, sc * ps, lean);
    }
    for (const [dx, ang] of [[-70, 100], [70, 80]]) {
      const p0 = add(apex, [dx, 40]);
      cv.stem([apex, add(apex, [dx * 0.6, -50]), p0], 3.5, 3, '#7d6a4a');
      cv.leaf(p0, ang, 80, 26, C.bud, '#7a3a5a', { a: 0.5, b: 0.8, vein: null, layers: 9 });
    }
  }

  // ---------------------------------------------------------------- 7 Silky lupine
  function lupine(cv) {
    const C = cv.cfg.colors, ps = cv.cfg.petalSize;
    const palmate = (base, c, R, tilt, spin) => {
      cv.stem([base, add(mul(add(base, c), 0.5), [20, 0]), c], 5, 4, '#7f9670');
      radial(cv, c, 8, R, R * 0.22, C.leaf, C.leafLight, { tilt, spin, a: 0.5, b: 0.8, layers: 9, edge: 1.4, role: 'leaf' });
    };
    for (const v of leafSet(cv, [[[600, 1180], [360, 930], 150, 35, -15], [[610, 1180], [870, 980], 135, 45, 20],
      [[600, 1180], [500, 1080], 110, 55, 0]],
      (v, rr) => [v[0], add(v[1], [rr.uniform(-120, 120), rr.uniform(-40, 60)]), v[2] * rr.uniform(0.7, 0.9),
        rr.uniform(30, 60), rr.uniform(-30, 30)])) palmate(...v);
    const nf = Math.max(2, 4 + cv.cfg.petalDelta);
    const spike = (ctrl, scale) => {
      const pts = cv.stem(ctrl, 12 * scale, 5 * scale, C.stem), levels = 12, start = 0.38;
      for (let k = 0; k < levels; k++) {
        const t = start + (1 - start) * k / (levels - 1), [p] = at(pts, t);
        const s = scale * (1.1 - 0.55 * (t - start) / (1 - start)) * ps;
        for (let j = 0; j < nf; j++) {
          const phi = (j * 360 / nf + k * 40) * Math.PI / 180, x = Math.cos(phi), front = Math.sin(phi);
          const c = add(p, [x * 48 * s, 4 * s]), st = front > 0 ? 1.0 : 0.55;
          if (t > 0.88) {
            cv.wash(ellipse(c, 9 * s, 13 * s), '#8f9a7a', { layers: 6, strength: st });
            cv.wash(ellipse(add(c, [0, -4 * s]), 7 * s, 9 * s), C.bud, { layers: 5, strength: st * 0.8 });
            continue;
          }
          const ban = place(petal(50 * s, 46 * s, 0.5, 0.4), c, -90 + x * 40);
          const tip = place([[50 * s, 0]], c, -90 + x * 40)[0];
          cv.wash(ban, C.base, { color2: C.petal, grad: [c, tip], layers: 9, alpha: 0.1, edge: 1.8, strength: st });
          cv.wash(place(petal(38 * s, 22 * s, 0.5, 0.7), c, 90 - x * 55), C.keel,
            { layers: 8, alpha: 0.1, edge: 1.4, strength: st });
        }
      }
    };
    spike([[600, 1180], [590, 850], [620, 550], [605, 200]], 1.0);
    spike([[615, 1180], [700, 950], [800, 700], [860, 470]], 0.75);
  }

  // ---------------------------------------------------------------- 8 Sagebrush mariposa lily
  function mariposa(cv) {
    const C = cv.cfg.colors, r = cv.rng, ps = cv.cfg.petalSize;
    for (const [ang, L, bend] of leafSet(cv, [[-105, 520, 0.25], [-78, 470, -0.3], [-125, 360, 0.3]],
      (v, rr) => [v[0] + rr.uniform(-20, 20), v[1] * rr.uniform(0.6, 0.9), -v[2]])) {
      cv.leaf([600, 1180], ang, L, 26, C.leaf, C.leafDark, { a: 0.3, b: 1.0, bend, vein: null, layers: 9 });
    }
    const cup = (c, R, spin, ctrl) => {
      cv.stem(ctrl, 7, 5, '#7f9064');
      R *= ps;
      for (const ang of [-155, -25, -88]) {
        cv.leaf(c, ang + spin, R * 1.12, R * 0.2, '#9aa67c', '#b99ac9', { a: 0.4, b: 1, vein: null, layers: 9, strength: 0.8 });
      }
      for (const [ang, L, st] of [[-90, R * 0.95, 0.65], [-35, R, 1.0], [-145, R, 1.0], [-95, R * 0.62, 0.9]]) {
        const a_ = ang + spin, tip = place([[L, 0]], c, a_)[0], dir = sub(tip, c);
        cv.wash(place(petal(L, R * 0.9, 0.42, 0.5), c, a_), C.base, { color2: C.petal, grad: [c, tip],
          layers: 12, alpha: 0.085, edge: 2.0, strength: st });
        const band = place(petal(R * 0.22, R * 0.42, 0.7, 0.7), c, a_).map(q => add(q, mul(dir, 0.27)));
        cv.wash(band, C.band, { layers: 8, alpha: 0.1, edge: 1.6, strength: 0.8 * st });
        for (let i = 0; i < 6; i++) {
          const q0 = add(add(c, mul(dir, r.uniform(0.08, 0.22))), [r.normal(0, R * 0.05), r.normal(0, R * 0.05)]);
          cv.line([q0, add(q0, mul(dir, 0.07))], C.hair, 1.5, 1, { strength: 0.5 });
        }
      }
    };
    cup([470, 560], 215, -6, [[600, 1180], [560, 900], [480, 700], [470, 565]]);
    cup([830, 680], 160, 14, [[605, 1180], [680, 950], [820, 800], [830, 685]]);
    cv.stem([[600, 1180], [560, 800], [330, 520], [300, 420]], 5, 4, '#7f9064');
    bud(cv, [300, 425], -100, 120, 44, '#a7b07f', '#c4a5d8', C.leaf);
  }

  // ---------------------------------------------------------------- Indian paintbrush
  function paintbrush(cv) {
    const C = cv.cfg.colors, r = cv.rng, ps = cv.cfg.petalSize;
    const plant = (ctrl, scale) => {
      const pts = cv.stem(ctrl, 9 * scale, 6 * scale, C.stem);
      linspace(0.1, 0.55, countLeaves(cv, 5)).forEach((t, k) => {
        const [p, d] = at(pts, t), s = k % 2 ? 1 : -1;
        cv.leaf(p, d + s * 40, 170 * scale * (1 - 0.4 * t), 30 * scale, C.leaf, C.leafDark,
          { a: 0.4, b: 0.9, bend: -s * 0.12, veins: 0 });
      });
      const nb = Math.max(6, 28 + 4 * cv.cfg.petalDelta);
      for (let k = 0; k < nb; k++) {
        const t = 0.6 + 0.4 * k / (nb - 1), [p, d] = at(pts, t);
        const ang = d + r.uniform(-75, 75) * (1.1 - 0.6 * (t - 0.6) / 0.4);
        const L = (100 - 50 * (t - 0.6) / 0.4) * scale * ps, low = t < 0.66;
        cv.leaf(p, ang, L, L * 0.66, low ? C.low : C.bract, low ? C.bract : C.bract2,
          { a: 0.45, b: 0.5, vein: null, layers: 9, alpha: 0.1, edge: 1.8, strength: 0.72 });
      }
    };
    plant([[600, 1180], [590, 900], [560, 600], [560, 230]], 1.0);
    plant([[580, 1180], [500, 950], [380, 700], [330, 430]], 0.85);
    plant([[620, 1180], [700, 950], [820, 700], [880, 380]], 0.9);
  }

  // ---------------------------------------------------------------- 10 Bitterroot
  function bitterroot(cv) {
    const C = cv.cfg.colors, r = cv.rng, ps = cv.cfg.petalSize, B = [600, 930];
    for (const ang of linspace(-175, -5, countLeaves(cv, 11))) {
      cv.leaf(B, ang + r.normal(0, 6), r.uniform(130, 200), 22, C.leaf, C.leafDark, { a: 0.9, b: 0.6, vein: null, layers: 8 });
    }
    for (const c of [[460, 600], [800, 650]]) cv.stem([B, add(mul(add(B, c), 0.5), [0, 40]), c], 9, 7, '#9b8a6a');
    const bloom = (c, R, tilt, spin, n) => {
      const M = plane(tilt, spin), Rp = R * ps;
      radial(cv, c, n, R, R * 0.27, C.base, C.petal, { tilt, spin, a: 0.5, b: 0.6, layers: 11, alpha: 0.09, edge: 2.0, jitter: 4 });
      cv.wash(ellipse(c, Rp * 0.2, Rp * 0.2 * cosd(tilt), spin), C.center, { layers: 7 });
      stamens(cv, c, 30, R * 0.26, C.stamen, '#e9c7d3', M, R * 0.03);
    };
    bloom([460, 600], 230, 38, -10, 15);
    bloom([800, 650], 190, 52, 15, 14);
    cv.stem([B, [500, 880], [330, 800], [300, 760]], 6, 5, '#9b8a6a');
    bud(cv, [300, 760], -125, 120, 40, '#f3c0d0', '#d6668c', '#c7a7a0');
  }

  // ---------------------------------------------------------------- 11 Blue flax
  function flax(cv) {
    const C = cv.cfg.colors, r = cv.rng, ps = cv.cfg.petalSize, B = [600, 1180];
    const heads = [[[360, 420], 125, 30, -20], [[650, 290], 135, 20, 10], [[880, 470], 118, 45, 30],
      [[520, 650], 105, 55, -30], [[800, 760], 100, 35, 15]];
    for (const [c, R, tilt, spin] of heads) {
      const pts = cv.stem([B, add(B, mulv(sub(c, B), [0.1, 0.4])), add(c, [0, (B[1] - c[1]) * 0.25]), c], 5, 3, C.stem);
      for (const t of linspace(0.25, 0.8, countLeaves(cv, 7))) {
        const [p, d] = at(pts, t);
        cv.line([p, add(p, rot1([30, 0], d + r.choice([-35, 35])))], C.stem, 2.5, 1, { strength: 0.55 });
      }
      const tips = radial(cv, c, 5, R, R * 0.95, C.petal, C.petal2, { tilt, spin, start: r.uniform(0, 72),
        a: 0.38, b: 0.32, layers: 12, alpha: 0.085, edge: 2.0 });
      for (const tip of tips) {
        for (const off of [-9, 0, 9]) {
          const v = mul(rot1(sub(tip, c), off), 0.78);
          cv.line([c, add(c, mul(v, 0.5)), add(c, v)], C.vein, 1.4, 0.6, { strength: 0.22 });
        }
      }
      cv.dot(c, R * 0.11 * ps, C.center, { layers: 6, alpha: 0.15 });
    }
    for (const [c, ang] of [[[250, 620], -120], [[960, 640], -60], [[700, 520], -80]]) {
      cv.stem([B, add(B, mulv(sub(c, B), [0.1, 0.4])), add(c, [0, 80]), c], 3.5, 2.5, C.stem);
      bud(cv, c, ang, 60, 22, '#8ea870', C.bud, null, false);
    }
  }

  // ---------------------------------------------------------------- 12 Fireweed
  function fireweed(cv) {
    const C = cv.cfg.colors, r = cv.rng;
    const pts = cv.stem([[600, 1190], [585, 900], [625, 520], [600, 130]], 14, 5, C.stem, '#a0506a');
    linspace(0.03, 0.3, countLeaves(cv, 6)).forEach((t, k) => {
      const [p, d] = at(pts, t), s = k % 2 ? 1 : -1;
      cv.leaf(p, d + s * 58, 270 * (1 - 0.5 * t), 46, C.leaf, C.leafDark, { a: 0.35, b: 1.0, bend: -s * 0.06, veins: 4 });
    });
    linspace(0.4, 0.78, 9).forEach((t, k) => {
      const [p] = at(pts, t), side = k % 2 === 0 ? 1 : -1, s = 1.15 - 0.45 * (t - 0.4) / 0.38;
      const c = add(p, [side * 95 * s, -12 * s]);
      cv.line([p, add(p, [side * 50 * s, 10 * s]), c], '#9a4767', 4 * s, 3 * s, { strength: 0.6 });
      const tilt = r.uniform(20, 45), spin = side * 25;
      radial(cv, c, 4, 82 * s, 70 * s, C.petal, C.petal2, { tilt, spin, start: r.uniform(0, 90), a: 0.42, b: 0.38,
        layers: 11, alpha: 0.09, edge: 2.0 });
      radial(cv, c, 4, 68 * s, 13 * s, C.sepal, null, { tilt, spin, start: 45, a: 0.4, b: 1, layers: 6, alpha: 0.1, strength: 0.55 });
      cv.line([c, add(c, [side * 40 * s, 30 * s])], '#f1d8e6', 2.5, 1.5, { strength: 0.6 });
    });
    linspace(0.8, 1.0, 7).forEach((t, k) => {
      const [p] = at(pts, t), side = k % 2 === 0 ? 1 : -1, L = 60 * (1.2 - (t - 0.8) * 2.5);
      bud(cv, p, 90 + side * (30 + 20 * (1 - t) / 0.2) - (t > 0.97 ? 180 : 0), L, L * 0.38, C.bud, '#7f2350', null, false);
    });
  }

  // ---------------------------------------------------------------- Hydrangea
  function hydrangea(cv) {
    const C = cv.cfg.colors, rng = cv.rng, ps = cv.cfg.petalSize;
    const head = (c, R, pal) => {
      cv.wash(ellipse(add(c, [0, R * 0.05]), R * 1.0, R * 0.86), pal[0], { color2: pal[pal.length - 1],
        grad: [sub(c, [R, R]), add(c, [R, R])], layers: 10, alpha: 0.05, edge: 1.2, strength: 0.3 });
      const sp = 30 * ps * 1.05, pts = [];
      let j = 0;
      for (let y = -R; y < R; y += sp * 0.87, j++) {
        for (let x = -R + (j % 2) * sp / 2; x < R; x += sp) {
          const q = [x + rng.normal(0, sp * 0.18), y + rng.normal(0, sp * 0.18)];
          if ((q[0] / R) ** 2 + (q[1] / (R * 0.86)) ** 2 < 0.9) pts.push(add(c, q));
        }
      }
      pts.sort((a, b) => a[1] - b[1]); // back (top) florets first
      for (const p of pts) {
        const u = clamp((((p[0] - c[0]) * 0.6 + (p[1] - c[1]) * 0.8) / R + 1) / 2 + rng.normal(0, 0.1), 0, 0.999);
        const col = pal[Math.floor(u * pal.length)], fl = 30 * rng.uniform(0.85, 1.1);
        radial(cv, p, 4, fl, fl * 0.95, col, null, { tilt: rng.uniform(0, 35), spin: rng.uniform(0, 180),
          start: rng.uniform(0, 90), a: 0.55, b: 0.6, layers: 6, alpha: 0.09, edge: 1.6,
          strength: 0.42 + 0.25 * Math.max(0, (p[1] - c[1]) / R) });
        cv.dot(p, 2.6 * ps, '#7a6aa8', { layers: 3, alpha: 0.2 });
      }
    };
    cv.stem([[600, 1180], [610, 950], [570, 760], [535, 590]], 10, 7, C.stem);
    cv.stem([[610, 1180], [680, 990], [770, 860], [815, 740]], 8, 6, C.stem);
    for (const [base, ang, L, W, bend] of leafSet(cv, [[[602, 1010], -152, 260, 115, 0.10], [[606, 950], -40, 200, 90, -0.10],
      [[588, 830], -165, 210, 92, 0.08], [[745, 890], 20, 200, 85, -0.08], [[568, 700], -135, 150, 68, 0.1]],
      (v, rr) => [add(v[0], [rr.uniform(-30, 30), rr.uniform(-60, 30)]), v[1] + rr.uniform(-30, 30),
        v[2] * rr.uniform(0.7, 0.9), v[3] * rr.uniform(0.7, 0.9), -v[4]])) {
      cv.leaf(base, ang, L, W, C.leaf, C.leafDark, { a: 0.5, b: 0.8, bend, veins: 4, strength: 0.75 });
    }
    head([510, 400], 215, [C.a1, C.a2, C.a3, C.a4, C.a5]);
    head([840, 620], 150, [C.b1, C.b2, C.b3, C.b4]);
  }

  // ---------------------------------------------------------------- Sandbox bloom
  const SANDBOX = { blooms: 3, width: 0.8, a: 0.4, b: 0.35, bend: 0.1, tilt: 40, center: 0.22 };
  function sandbox(cv) {
    const C = cv.cfg.colors, r = cv.rng, ps = cv.cfg.petalSize, sb = cv.cfg.sandbox, B = [600, 1180];
    for (const [ang, L, bend] of leafSet(cv, [[-150, 300, 0.1], [-118, 360, -0.1], [-62, 340, 0.1], [-30, 290, -0.1]],
      (v, rr) => [v[0] + rr.uniform(-20, 20), v[1] * rr.uniform(0.6, 0.9), -v[2]])) {
      cv.leaf(B, ang, L, L * 0.3, C.leaf, C.leafDark, { a: 0.5, b: 0.8, bend, veins: 3 });
    }
    const nb = Math.round(sb.blooms);
    for (let i = 0; i < nb; i++) {
      const off = nb === 1 ? 0 : i / (nb - 1) - 0.5;
      const c = [600 + off * 640 + r.normal(0, 25), 430 + Math.abs(off) * 280 + r.normal(0, 30)];
      cv.stem([B, add(B, [off * 120, -300]), add(c, [0, 220]), c], 8, 5, C.stem);
      const R = 170 * r.uniform(0.85, 1.05) * (nb > 3 ? 0.8 : 1), tilt = r.uniform(0, sb.tilt), spin = r.uniform(-30, 30);
      radial(cv, c, 6, R, R * sb.width, C.base, C.petal, { tilt, spin, start: r.uniform(0, 90), a: sb.a, b: sb.b,
        bend: sb.bend, layers: 12, alpha: 0.085, edge: 2.0 });
      if (sb.center > 0.01) {
        const Rp = R * ps;
        cv.wash(ellipse(c, Rp * sb.center, Rp * sb.center * cosd(tilt), spin), C.center, { layers: 8 });
        stamens(cv, c, 24, R * sb.center * 1.5, C.stamen, '#d9c37a', plane(tilt, spin), R * 0.03);
      }
    }
  }

  // ---------------------------------------------------------------- presets
  const LEAF = { leaf: ['#7f9c5a', 'Leaf'], leafDark: ['#56753f', 'Leaf shade'] };
  const LEAF3 = Object.assign({}, LEAF, { leafLight: ['#a9bf86', 'Leaf light'] });
  const STEM = { stem: ['#76904f', 'Stem'] };
  const PRESETS = [
    { id: 'syringa', label: 'Syringa (mock orange)', seed: 11, petals: 4, fn: syringa,
      colors: { petal: ['#c4cfbb', 'Petal'], petal2: ['#ece9df', 'Petal tip'], shadow: ['#d0d7e3', 'Petal shadow'],
        center: ['#c7c27a', 'Center'], stamen: ['#e0a91c', 'Stamens'], branch: ['#8b7355', 'Branch'], ...LEAF3 } },
    { id: 'glacier_lily', label: 'Glacier lily', seed: 22, petals: 6, fn: glacierLily,
      colors: { petal: ['#f4cd3a', 'Petal'], petal2: ['#e39a1f', 'Throat'], back: ['#f0d77a', 'Back petals'],
        anther: ['#c98d3a', 'Anthers'], vein: ['#d98a1c', 'Petal veins'], bud: ['#efcf55', 'Bud'], ...LEAF3 } },
    { id: 'camas', label: 'Camas', seed: 33, petals: 6, fn: camas,
      colors: { petal: ['#544fae', 'Petal base'], petal2: ['#8d91de', 'Petal tip'], stamen: ['#e8c44a', 'Stamens'],
        bud: ['#6a5fb0', 'Buds'], ...LEAF, ...STEM } },
    { id: 'woods_rose', label: "Woods' rose", seed: 44, petals: 5, fn: woodsRose,
      colors: { base: ['#f8e2df', 'Petal base'], petal: ['#e2789a', 'Petal edge'], center: ['#cfd17a', 'Center'],
        stamen: ['#e2a923', 'Stamens'], cane: ['#8a5a40', 'Cane'], ...LEAF, stem: ['#6f7c45', 'Stem'] } },
    { id: 'balsamroot', label: 'Arrowleaf balsamroot', seed: 55, petals: 13, fn: balsamroot,
      colors: { petal: ['#e49d16', 'Ray base'], petal2: ['#f7d34c', 'Ray tip'], disk: ['#c98a2b', 'Disk'],
        disk2: ['#8c5a22', 'Disk shade'], leaf: ['#a6b892', 'Leaf'], leafDark: ['#71895f', 'Leaf shade'] } },
    { id: 'shooting_star', label: 'Shooting star', seed: 66, petals: 5, fn: shootingStar,
      colors: { base: ['#f3e2a4', 'Petal base'], petal: ['#cc347f', 'Petal'], ring: ['#efc93c', 'Ring'],
        nose: ['#3a2542', 'Nose'], bud: ['#a6346e', 'Buds'], ...LEAF, ...STEM } },
    { id: 'lupine', label: 'Silky lupine', seed: 77, petals: 4, petalNote: 'florets per whorl', fn: lupine,
      colors: { base: ['#f1edf8', 'Banner base'], petal: ['#6a5cc0', 'Banner'], keel: ['#5547a6', 'Keel'],
        bud: ['#7a6fb8', 'Buds'], leaf: ['#6f8a5f', 'Leaf'], leafLight: ['#9cb08a', 'Leaf tip'], ...STEM } },
    { id: 'mariposa', label: 'Sagebrush mariposa lily', seed: 88, petals: null, fn: mariposa,
      colors: { base: ['#f2e6bd', 'Petal base'], petal: ['#c09ddb', 'Petal'], band: ['#6a2d78', 'Band'],
        hair: ['#d9b53a', 'Hairs'], ...LEAF } },
    { id: 'paintbrush', label: 'Indian paintbrush', seed: 99, petals: 28, petalNote: 'bracts, x4', fn: paintbrush,
      colors: { bract: ['#e8603e', 'Bract'], bract2: ['#f27552', 'Bract tip'], low: ['#b9b260', 'Lower bracts'],
        ...LEAF, ...STEM } },
    { id: 'hydrangea', label: 'Hydrangea', seed: 909, petals: 4, petalNote: 'per floret', fn: hydrangea,
      colors: { a1: ['#86a3e4', 'Head 1, top'], a2: ['#9599e2', 'Head 1'], a3: ['#a98fd8', 'Head 1'],
        a4: ['#bf92d2', 'Head 1'], a5: ['#d89ac6', 'Head 1, bottom'], b1: ['#de9cc6', 'Head 2, top'],
        b2: ['#e5a6c8', 'Head 2'], b3: ['#cc9bd6', 'Head 2'], b4: ['#aea6e2', 'Head 2, bottom'], ...LEAF, ...STEM } },
    { id: 'bitterroot', label: 'Bitterroot', seed: 1010, petals: 15, fn: bitterroot,
      colors: { base: ['#fbeef0', 'Petal base'], petal: ['#e8869f', 'Petal tip'], center: ['#e3e8cf', 'Center'],
        stamen: ['#d2557f', 'Stamens'], leaf: ['#8fa36a', 'Leaf'], leafDark: ['#6f8a52', 'Leaf shade'] } },
    { id: 'flax', label: 'Blue flax', seed: 1111, petals: 5, fn: flax,
      colors: { petal: ['#4f7cc9', 'Petal base'], petal2: ['#a2c1ec', 'Petal tip'], vein: ['#3a5ea8', 'Veins'],
        center: ['#efd24c', 'Center'], bud: ['#7c9cd6', 'Buds'], stem: ['#7c9460', 'Stem'] } },
    { id: 'fireweed', label: 'Fireweed', seed: 1212, petals: 4, fn: fireweed,
      colors: { petal: ['#bf2f78', 'Petal base'], petal2: ['#ea8cbf', 'Petal tip'], sepal: ['#6e1d45', 'Sepals'],
        bud: ['#b2406f', 'Buds'], ...LEAF, stem: ['#7d8f55', 'Stem'] } },
    { id: 'sandbox', label: 'Sandbox bloom (shape sliders)', seed: 7, petals: 6, fn: sandbox, sandbox: true,
      colors: { base: ['#fbe7d4', 'Petal base'], petal: ['#e0703f', 'Petal tip'], center: ['#d9b44a', 'Center'],
        stamen: ['#9a4b1c', 'Stamens'], ...LEAF, ...STEM } },
  ];
  const BY_ID = Object.fromEntries(PRESETS.map(p => [p.id, p]));

  // ---------------------------------------------------------------- background wash
  /** The petals' colour (leaves and stems ignored), lightened: the wash's default tint. */
  function flowerTint(cv) {
    const A = cv.A, n = cv.PW * cv.PH, sum = [0, 0, 0];
    let wsum = 0, count = 0;
    for (let i = 0; i < n; i += 2) {
      const r = Math.exp(-A[i * 3]), g = Math.exp(-A[i * 3 + 1]), b = Math.exp(-A[i * 3 + 2]);
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = (mx - mn) / Math.max(mx, 1e-3);
      const green = g >= r && g >= b && b < r + 0.05;
      if (mn < 0.9 && !green && sat > 0.15) { sum[0] += r * sat; sum[1] += g * sat; sum[2] += b * sat; wsum += sat; count++; }
    }
    if (count < 500 * cv.k * cv.k / 2) return [0.86, 0.88, 0.74]; // white flower: soft sage-gold
    const mean = sum.map(v => v / wsum), m = Math.max(...mean);
    return mean.map(v => Math.min(1, Math.max(0, 1 - (1 - v / m) * 0.9)));
  }

  /** Low-frequency value noise in [0,1]: a cells x cells random grid, smoothly interpolated. */
  function smoothNoise(rng, w, h, cells) {
    const gw = cells + 2, gh = Math.max(2, Math.round(h / w * cells)) + 2, G = new Float32Array(gw * gh);
    for (let i = 0; i < G.length; i++) G[i] = rng.random();
    const out = new Float32Array(w * h), sx = (gw - 3) / w, sy = (gh - 3) / h;
    const S = t => t * t * (3 - 2 * t);
    for (let y = 0; y < h; y++) {
      const fy = 1 + y * sy, iy = Math.floor(fy), ty = S(fy - iy);
      for (let x = 0; x < w; x++) {
        const fx = 1 + x * sx, ix = Math.floor(fx), tx = S(fx - ix), o = iy * gw + ix;
        const top = G[o] + (G[o + 1] - G[o]) * tx, bot = G[o + gw] + (G[o + gw + 1] - G[o + gw]) * tx;
        out[y * w + x] = top + (bot - top) * ty;
      }
    }
    return out;
  }

  /** A soft, irregular pool of colour behind the flower, with a feathered edge and a faint
   * dried rim (port of the card builder's background). Added in density, so it glazes under the flower. */
  function backgroundWash(cv, o, seed) {
    const { PW, PH, A, k } = cv, rng = new Rng((seed | 0) + 7919);
    // centre it on the painting's ink
    let xa = PW, ya = PH, xb = -1, yb = -1;
    for (let y = 0; y < PH; y += 2) for (let x = 0; x < PW; x += 2) {
      const i = (y * PW + x) * 3;
      if (A[i] + A[i + 1] + A[i + 2] > 0.06) { if (x < xa) xa = x; if (x > xb) xb = x; if (y < ya) ya = y; if (y > yb) yb = y; }
    }
    if (xb < 0) { xa = 0; ya = 0; xb = PW; yb = PH; }
    const size = o.size ?? 1, cx = (xa + xb) / 2, cy = (ya + yb) / 2;
    const rx = Math.max(60 * k, (xb - xa) * 0.56 * size), ry = Math.max(60 * k, (yb - ya) * 0.52 * size);
    const tint = o.color ? hexc(o.color) : flowerTint(cv);
    const lob = [2, 3, 5].map(n => [n, rng.uniform(0.04, 0.09), rng.uniform(0, 6.3)]);
    const big = smoothNoise(rng, PW, PH, 5), body = smoothNoise(rng, PW, PH, 7);
    const strength = 0.34 * (o.strength ?? 1), fade = 40 * k;
    let amt = new Float32Array(PW * PH);
    for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
      const j = y * PW + x, ux = (x - cx) / rx, uy = (y - cy) / ry, th = Math.atan2(uy, ux);
      let lobes = 0;
      for (const [n, a, p] of lob) lobes += a * Math.cos(n * th + p);
      const d = Math.sqrt(ux * ux + uy * uy) * (1 + lobes) + (big[j] - 0.5) * 0.25;
      let m = Math.min(1, Math.max(0, (1 - d) / 0.45)); m = m * m * (3 - 2 * m);
      const rim = d < 1.05 ? Math.exp(-(((d - 0.9) / 0.07) ** 2)) : 0;
      amt[j] = Math.min(1, strength * m * (0.85 + 0.3 * body[j]) + 0.11 * (o.strength ?? 1) * rim);
    }
    amt = blur(amt, PW, PH, 5 * k);
    const dens = tint.map(v => 1 - v);
    for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
      const e = Math.min(x, PW - 1 - x, y, PH - 1 - y) / fade;      // fade out before the canvas edge
      const keep = e >= 1 ? 1 : e * e * (3 - 2 * e), j = y * PW + x, a = amt[j] * keep;
      if (a <= 0) continue;
      for (let c = 0; c < 3; c++) A[j * 3 + c] += -Math.log(Math.max(0.02, 1 - a * dens[c]));
    }
  }

  /** job: {preset, seed, k, mods, colors, petalDelta, petalSize, leaves, sandbox, bgWash, trim, transparent} */
  function paintJob(job) {
    const t0 = (typeof performance !== 'undefined' ? performance : Date).now();
    const P = BY_ID[job.preset];
    if (!P) throw new Error('unknown preset ' + job.preset);
    const colors = {};
    for (const key of Object.keys(P.colors)) colors[key] = (job.colors && job.colors[key]) || P.colors[key][0];
    const cv = new Canvas(S, S, job.seed | 0, { k: job.k || 0.5, g: job.mods });
    cv.cfg = { colors, petalDelta: job.petalDelta | 0, petalSize: job.petalSize ?? 1, leaves: job.leaves ?? 1,
      sandbox: Object.assign({}, SANDBOX, job.sandbox || {}) };
    P.fn(cv);
    if (job.bgWash && job.bgWash.on) backgroundWash(cv, job.bgWash, job.seed);
    const img = cv.toImage({ trim: !!job.trim, transparent: !!job.transparent, pad: Math.round(24 * cv.k) });
    img.ms = (typeof performance !== 'undefined' ? performance : Date).now() - t0;
    img.washes = cv.washes;
    return img;
  }

  root.Painter = { PRESETS, BY_ID, SANDBOX, paintJob, S };
})(typeof self !== 'undefined' ? self : this);
