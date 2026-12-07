/* Live demos for learn.html. Each demo redraws when its sliders move. */
(function () {
  'use strict';
  const W = window.WC;
  const $ = id => document.getElementById(id);
  const INK = '#3b3428', ACC = '#8a5a7a', GRID = '#e2d8c3';

  function bind(ids, draw) {
    const go = () => {
      for (const id of ids) {
        const el = $(id), out = el.parentElement.querySelector('output');
        if (out) out.textContent = el.step && +el.step >= 1 ? el.value : (+el.value).toFixed(2);
      }
      draw();
    };
    for (const id of ids) $(id).addEventListener('input', go);
    go();
    return go;
  }

  // MathML helpers for the live formulas (slider values show in color via class "p")
  const mi = v => `<mi>${v}</mi>`, mo = v => `<mo>${v}</mo>`, mt = v => `<mtext>${v.replace(/^ | $/g, '&#160;')}</mtext>`, mn = v => `<mn>${v}</mn>`;
  const P = (v, d = 2) => `<mn class="p">${(+v).toFixed(d).replace('-', '−')}</mn>`;
  const row = (...a) => `<mrow>${a.join('')}</mrow>`;
  const sup = (b, e) => `<msup>${b}${e}</msup>`, sub = (b, e) => `<msub>${b}${e}</msub>`;
  const par = (...a) => row(mo('('), ...a, mo(')'));
  const mat = rows => row(mo('['), `<mtable>${rows.map(r => `<mtr>${r.map(c => `<mtd>${c}</mtd>`).join('')}</mtr>`).join('')}</mtable>`, mo(']'));
  const math = (...a) => `<math display="block">${a.join('')}</math>`;
  const setEq = (id, ...blocks) => { $(id).innerHTML = blocks.join(''); };
  const mspace = () => '<mspace width="1.5em"/>';
  const ln = mi('ln') + mo('&#x2061;');
  const triple = v => par(v.map(x => P(x)).join(mo(',')));
  const ctx2 = id => { const c = $(id), x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); return [c, x]; };
  function poly(x, pts, fill, stroke, dash) {
    x.beginPath();
    pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])));
    x.closePath();
    if (fill) { x.fillStyle = fill; x.fill(); }
    if (stroke) { x.setLineDash(dash || []); x.strokeStyle = stroke; x.lineWidth = 1.5; x.stroke(); x.setLineDash([]); }
  }

  // 1. glazing: density add vs. ordinary mixing ---------------------------------
  bind(['glazeCoats', 'glazeA', 'glazeB'], () => {
    const [c, x] = ctx2('glazeCanvas'), w = c.width, h = c.height;
    const img = x.createImageData(w, h), d = img.data;
    const coats = +$('glazeCoats').value;
    const ca = W.hexc($('glazeA').value), cb = W.hexc($('glazeB').value);
    const dens = col => col.map(v => -Math.log(Math.max(0.02, v)));
    const da = dens(ca), db = dens(cb);
    const half = w / 2, R = 78;
    for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) {
      const side = X < half ? 0 : 1, lx = X - side * half;
      const inA = (lx - 120) ** 2 + (y - 130) ** 2 < R * R, inB = (lx - 200) ** 2 + (y - 130) ** 2 < R * R;
      let rgb;
      if (side === 0) {
        const D = [0, 0, 0];
        for (let k = 0; k < 3; k++) D[k] = coats * 0.55 * ((inA ? da[k] : 0) + (inB ? db[k] : 0));
        rgb = D.map(v => Math.exp(-v));
      } else {
        rgb = [1, 1, 1];
        for (let n = 0; n < coats; n++) {
          if (inA) rgb = rgb.map((v, k) => v * 0.45 + (ca[k] ** 0.55) * 0.55);
          if (inB) rgb = rgb.map((v, k) => v * 0.5 + (cb[k] ** 0.55) * 0.5);
        }
        if (inA && inB) rgb = rgb.map((v, k) => (v + ((ca[k] + cb[k]) / 2)) / 2);
      }
      const o = (y * w + X) * 4;
      d[o] = rgb[0] * 255; d[o + 1] = rgb[1] * 255; d[o + 2] = rgb[2] * 255; d[o + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    x.fillStyle = INK; x.font = '13px system-ui';
    x.fillText('Densities add (glazing)', 90, 245); x.fillText('Ordinary mixing', half + 110, 245);
    x.fillStyle = GRID; x.fillRect(half - 1, 0, 2, h);
    const k = coats * 0.55, cl = v => Math.max(0.02, v), ov = ca.map((v, i) => cl(v) ** k * cl(cb[i]) ** k);
    setEq('glazeEq',
      math(sub(mi('c'), mn(1)), mo('='), triple(ca), mspace(), sub(mi('c'), mn(2)), mo('='), triple(cb)),
      math(mt('overlap: '), mi('D'), mo('='), P(coats, 0), mo('×'), mn('0.55'), mo('×'),
        par(mo('−'), ln, sub(mi('c'), mn(1)), mo('−'), ln, sub(mi('c'), mn(2)))),
      math(mt('pixel'), mo('='), sup(mi('e'), row(mo('−'), mi('D'))), mo('='),
        sup(sub(mi('c'), mn(1)), P(k)), mo('·'), sup(sub(mi('c'), mn(2)), P(k)), mo('='), triple(ov)));
  });

  // 2. petal formula -------------------------------------------------------------
  bind(['petalA', 'petalB', 'petalBend'], () => {
    const [c, x] = ctx2('petalCanvas');
    const a = +$('petalA').value, b = +$('petalB').value, bend = +$('petalBend').value;
    // left: the curve w(t)
    const t = W.linspace(0, 1, 120), wv = t.map(v => v ** a * (1 - v) ** b), wm = Math.max(...wv) || 1;
    x.strokeStyle = GRID; x.lineWidth = 1; x.strokeRect(30, 30, 240, 190);
    x.fillStyle = '#857a66'; x.font = '12px system-ui';
    x.fillText('t = 0 (base)', 30, 238); x.fillText('t = 1 (tip)', 205, 238); x.fillText('w(t)', 34, 24);
    x.beginPath();
    t.forEach((v, i) => { const px = 30 + v * 240, py = 220 - wv[i] / wm * 180; i ? x.lineTo(px, py) : x.moveTo(px, py); });
    x.strokeStyle = ACC; x.lineWidth = 2.5; x.stroke();
    // right: the petal
    const p = W.place(W.petal(300, 120, a, b, bend), [310, 130]);
    poly(x, p, 'rgba(226,120,154,.35)', ACC);
    x.setLineDash([4, 4]); x.strokeStyle = '#857a66'; x.lineWidth = 1;
    x.beginPath(); x.moveTo(310, 130); x.lineTo(610, 130); x.stroke(); x.setLineDash([]);
    setEq('petalEq',
      math(mi('w'), par(mi('t')), mo('='), sup(mi('t'), P(a)), sup(par(mn(1), mo('−'), mi('t')), P(b))),
      math(mt('widest at '), mi('t'), mo('='), `<mfrac>${mi('a')}${row(mi('a'), mo('+'), mi('b'))}</mfrac>`, mo('='),
        `<mfrac>${P(a)}${row(P(a), mo('+'), P(b))}</mfrac>`, mo('='), P(a / (a + b))),
      math(mt('midline shift'), mo('='), mt('bend'), mo('·'), sup(mi('t'), mn(2)), mo('='), P(bend), sup(mi('t'), mn(2))));
  });

  // 2b. tilt and spin ------------------------------------------------------------
  bind(['tiltN', 'tiltT', 'tiltS'], () => {
    const [, x] = ctx2('tiltCanvas');
    const n = +$('tiltN').value, M = W.plane(+$('tiltT').value, +$('tiltS').value);
    const flower = (cx, mat) => {
      for (let i = 0; i < n; i++) {
        const p = W.petal(105, 70, 0.5, 0.45).map(q => W.rot([q], i * 360 / n)[0]);
        const q = p.map(v => (mat ? W.mv(mat, v) : v)).map(v => [v[0] + cx, v[1] + 128]);
        poly(x, q, 'rgba(224,112,63,.22)', 'rgba(160,70,30,.6)');
      }
    };
    flower(160, null); flower(480, M);
    x.fillStyle = '#857a66'; x.font = '12px system-ui';
    x.fillText('flat', 148, 252); x.fillText('tilted and spun', 440, 252);
    const T = +$('tiltT').value, S = +$('tiltS').value;
    setEq('tiltEq',
      math(mt('petal '), mi('k'), mt(' points at '), mi('k'), mo('·'), `<mfrac>${mn('360°')}${P(n, 0)}</mfrac>`, mo('='),
        mi('k'), mo('·'), P(360 / n, 1), mn('°')),
      math(mi('M'), mo('='),
        mat([[row(mi('cos'), mo('&#x2061;'), P(S, 0), mn('°')), row(mo('−'), mi('sin'), mo('&#x2061;'), P(S, 0), mn('°'))],
             [row(mi('sin'), mo('&#x2061;'), P(S, 0), mn('°')), row(mi('cos'), mo('&#x2061;'), P(S, 0), mn('°'))]]),
        mat([[mn(1), mn(0)], [mn(0), row(mi('cos'), mo('&#x2061;'), P(T, 0), mn('°'))]]),
        mo('='), mat(M.map(r => r.map(v => P(v))))));
  });

  // 3. wobble --------------------------------------------------------------------
  let wobSeed = 5;
  const wobDraw = bind(['wobAmp', 'wobCorr'], () => {
    const [, x] = ctx2('wobCanvas');
    const base = W.resample(W.place(W.petal(480, 170, 0.6, 0.5, 0.05), [80, 125]), 2);
    poly(x, base, null, '#b9ad96');
    const wob = W.wobble(base, +$('wobAmp').value, +$('wobCorr').value, new W.Rng(wobSeed));
    poly(x, wob, 'rgba(79,124,201,.18)', '#4f7cc9');
    const amp = +$('wobAmp').value, sig = Math.max(1, +$('wobCorr').value / 2);
    setEq('wobEq',
      math(sub(mi('p'), mi('i')), mo('←'), sub(mi('p'), mi('i')), mo('+'), P(amp, 1), mo('·'), sub(mi('z'), mi('i')), mo('·'), sub(mi('n'), mi('i'))),
      math(mi('z'), mo('='), mt('rescale'), par(sub(mt('blur'), P(sig, 0)), par(mt('random numbers'))), mt(' to standard deviation 1')));
  });
  $('wobNew').addEventListener('click', () => { wobSeed++; wobDraw(); });

  // 4. a real wash ---------------------------------------------------------------
  function show(canvasId, img) {
    const c = $(canvasId), x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    const tmp = document.createElement('canvas'); tmp.width = img.w; tmp.height = img.h;
    tmp.getContext('2d').putImageData(new ImageData(img.data, img.w, img.h), 0, 0);
    x.drawImage(tmp, 0, 0);
  }
  let layTimer = 0;
  bind(['layN', 'layBlotch', 'layEdge', 'layGran'], () => {
    clearTimeout(layTimer);
    layTimer = setTimeout(() => {
      const cv = new W.Canvas(640, 300, 12, { k: 1 });
      const shape = W.place(W.petal(420, 210, 0.55, 0.5, 0.06), [110, 150], -4);
      cv.wash(shape, '#d0567f', { color2: '#f2b0c4', grad: [[110, 150], [530, 150]],
        layers: +$('layN').value, blotch: +$('layBlotch').value, edge: +$('layEdge').value, gran: +$('layGran').value });
      show('layCanvas', cv.toImage());
      const N = +$('layN').value, bl = +$('layBlotch').value, ed = +$('layEdge').value, gr = +$('layGran').value;
      setEq('layEq',
        math(mi('D'), mo('='), `<munderover><mo>∑</mo>${row(mi('i'), mo('='), mn(1))}${P(N, 0)}</munderover>`, mn('0.085'), mo('·'),
          sub(mi('m'), mi('i')), mo('·'), par(P(1 - bl), mo('+'), P(bl), sub(mi('c'), mi('i')))),
        math(mi('D'), mo('←'), mi('D'), mo('+'), P(ed, 1), mo('·'), mi('max'), mo('&#x2061;'), par(mi('D'), mo('−'), mt('blur'), par(mi('D')), mo(','), mn(0))),
        math(mi('D'), mo('←'), mi('D'), mo('·'), par(P(1 - gr / 2), mo('+'), P(gr), mi('P'))),
        '<div class="eq-note">m = one wobbly copy of the shape, c = the blotch cloud (mostly 0 or 1), P = the paper grain</div>');
    }, 60);
  });

  // 5. edge darkening cross-section ----------------------------------------------
  bind(['rimEdge', 'rimSigma'], () => {
    const [c, x] = ctx2('rimCanvas'), n = c.width;
    const D = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const s = Math.min(1, Math.max(0, (i - 120) / 6), Math.max(0, (520 - i) / 6));
      D[i] = s * (0.55 + 0.07 * Math.sin(i / 23));
    }
    const B = W.blur(D, n, 1, +$('rimSigma').value), edge = +$('rimEdge').value;
    const R = D.map((v, i) => v + edge * Math.max(v - B[i], 0));
    const Y = v => 215 - v * 150;
    const line = (arr, col, wdt, dash) => {
      x.beginPath(); arr.forEach((v, i) => (i ? x.lineTo(i, Y(v)) : x.moveTo(i, Y(v))));
      x.setLineDash(dash || []); x.strokeStyle = col; x.lineWidth = wdt; x.stroke(); x.setLineDash([]);
    };
    x.strokeStyle = GRID; x.beginPath(); x.moveTo(0, Y(0)); x.lineTo(n, Y(0)); x.stroke();
    line(D, '#b9ad96', 3); line(B, INK, 1.2, [5, 4]); line(R, ACC, 2.2);
    x.fillStyle = '#857a66'; x.font = '12px system-ui'; x.fillText('paper', 20, Y(0) - 6); x.fillText('paint', 300, Y(0) - 6);
    setEq('rimEq', math(mi('D'), mo('←'), mi('D'), mo('+'), P(edge, 1), mo('·'), mi('max'), mo('&#x2061;'),
      par(mi('D'), mo('−'), sub(mt('blur'), P(+$('rimSigma').value, 0)), par(mi('D')), mo(','), mn(0))));
  });
})();
