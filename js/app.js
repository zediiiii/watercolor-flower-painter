/* UI: builds the controls from the presets, paints in a worker, exports PNGs. */
(function () {
  'use strict';
  const { PRESETS, BY_ID, SANDBOX, paintJob } = window.Painter;
  const $ = id => document.getElementById(id);

  // Count console errors for the self-test.
  let consoleErrors = 0;
  const origErr = console.error.bind(console);
  console.error = (...a) => { consoleErrors++; origErr(...a); };
  window.addEventListener('error', () => consoleErrors++);

  // ------------------------------------------------------------------ control specs
  const PAINT = [
    ['layers', 'Wash layers', 0.3, 2.5, 0.05],
    ['alpha', 'Wash strength', 0.3, 2.5, 0.05],
    ['wob', 'Edge wobble', 0, 3, 0.05],
    ['blotch', 'Blotchiness', 0, 2, 0.05],
    ['edge', 'Edge darkening', 0, 3, 0.05],
    ['gran', 'Paper grain', 0, 3, 0.05],
    ['soft', 'Softness', 0, 4, 0.05],
  ];
  const FLOWER = [
    ['petalDelta', 'Petal count', -3, 6, 1],
    ['petalSize', 'Petal size', 0.6, 1.4, 0.01],
    ['leaves', 'Leaves', 0, 2, 0.05],
  ];
  const BGW = [
    ['strength', 'Wash strength', 0.2, 2.5, 0.05],
    ['size', 'Wash size', 0.5, 1.6, 0.01],
  ];
  const SHAPE = [
    ['blooms', 'Blooms', 1, 6, 1],
    ['width', 'Petal width', 0.3, 1.4, 0.01],
    ['a', 'Widest point', 0.1, 0.8, 0.01],
    ['b', 'Tip roundness', 0.05, 1, 0.01],
    ['bend', 'Bend', -0.4, 0.4, 0.01],
    ['tilt', 'Tilt (deg)', 0, 75, 1],
    ['center', 'Center size', 0, 0.5, 0.01],
  ];

  // ------------------------------------------------------------------ state
  const defaults = () => ({
    preset: 'syringa', seed: BY_ID.syringa.seed, colors: {},
    mods: Object.fromEntries(PAINT.map(p => [p[0], 1])),
    petalDelta: 0, petalSize: 1, leaves: 1, sandbox: Object.assign({}, SANDBOX),
    bgWash: { on: false, strength: 1, size: 1, color: null },
    quality: 0.5, bg: 'white', exportSize: 1200, trim: true, transparent: false,
  });
  let state = defaults();

  function loadHash() {
    if (!location.hash || location.hash.length < 3) return;
    try {
      const s = JSON.parse(decodeURIComponent(escape(atob(location.hash.slice(1)))));
      if (s && BY_ID[s.preset]) {
        const d = defaults();
        state = Object.assign(d, s, { mods: Object.assign(d.mods, s.mods), sandbox: Object.assign(d.sandbox, s.sandbox),
          bgWash: Object.assign(d.bgWash, s.bgWash) });
      }
    } catch (e) { /* ignore a bad link */ }
  }
  const stateLink = () => location.href.split('#')[0] + '#' + btoa(unescape(encodeURIComponent(JSON.stringify(state))));

  // ------------------------------------------------------------------ widgets
  const fmt = (v, step) => step >= 1 ? String(Math.round(v)) : Number(v).toFixed(2);

  function slider(parent, [key, label, min, max, step], get, set, note) {
    const row = document.createElement('label');
    row.className = 'slider';
    row.innerHTML = `<span class="name">${label}</span><output></output><input type="range" min="${min}" max="${max}" step="${step}">`;
    const inp = row.querySelector('input'), out = row.querySelector('output');
    const show = () => { out.textContent = note ? note(+inp.value) : fmt(inp.value, step); };
    inp.value = get();
    show();
    inp.addEventListener('input', () => { set(+inp.value); show(); schedule(); });
    row.refresh = () => { inp.value = get(); show(); };
    parent.appendChild(row);
    return row;
  }

  let widgets = [];
  function buildControls() {
    widgets = [];
    const P = BY_ID[state.preset];
    for (const id of ['flowerSliders', 'paintSliders', 'shapeSliders', 'colors', 'bgSliders']) $(id).innerHTML = '';
    for (const spec of BGW) {
      widgets.push(slider($('bgSliders'), spec, () => state.bgWash[spec[0]], v => { state.bgWash[spec[0]] = v; }));
    }
    $('bgOn').checked = state.bgWash.on;
    $('bgAuto').checked = !state.bgWash.color;
    $('bgColor').disabled = !state.bgWash.color;
    if (state.bgWash.color) $('bgColor').value = state.bgWash.color;
    $('bgSliders').classList.toggle('off', !state.bgWash.on);

    for (const spec of FLOWER) {
      if (spec[0] === 'petalDelta' && P.petals == null) continue;
      const note = spec[0] === 'petalDelta'
        ? v => `${v > 0 ? '+' : ''}${v}  (${P.petals} → ${Math.max(1, P.petals + v)}${P.petalNote ? ', ' + P.petalNote : ''})`
        : null;
      widgets.push(slider($('flowerSliders'), spec, () => state[spec[0]], v => { state[spec[0]] = v; }, note));
    }
    for (const spec of PAINT) {
      widgets.push(slider($('paintSliders'), spec, () => state.mods[spec[0]], v => { state.mods[spec[0]] = v; }));
    }
    $('shapeSection').hidden = !P.sandbox;
    if (P.sandbox) {
      for (const spec of SHAPE) {
        widgets.push(slider($('shapeSliders'), spec, () => state.sandbox[spec[0]], v => { state.sandbox[spec[0]] = v; }));
      }
    }
    for (const [key, [hex, label]] of Object.entries(P.colors)) {
      const row = document.createElement('label');
      row.className = 'swatch';
      row.innerHTML = `<input type="color"><span>${label}</span>`;
      const inp = row.querySelector('input');
      inp.value = state.colors[key] || hex;
      inp.addEventListener('input', () => { state.colors[key] = inp.value; schedule(); });
      $('colors').appendChild(row);
    }
    $('preset').value = state.preset;
    $('seed').value = state.seed;
    $('quality').value = String(state.quality);
    $('bg').value = state.bg;
    $('exportSize').value = String(state.exportSize);
    $('trim').checked = state.trim;
    $('transparent').checked = state.transparent;
    applyBg();
  }

  function applyBg() {
    if (state.bg !== 'white' && !applyBg.done) {
      document.body.style.setProperty('--tooth', `url(${paperTexture()})`); applyBg.done = true;
    }
    document.body.dataset.bg = state.bg;
  }

  /** A tileable cold-press paper texture: a few octaves of wrapped value noise,
   * lit from the upper left so the bumps read as tooth, not as a pattern. */
  function paperTexture(N = 300) {
    const h = new Float32Array(N * N);
    const octave = (cells, amp) => {
      const g = new Float32Array(cells * cells).map(() => Math.random());
      const s = t => t * t * (3 - 2 * t);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const fx = x / N * cells, fy = y / N * cells, ix = Math.floor(fx), iy = Math.floor(fy);
        const tx = s(fx - ix), ty = s(fy - iy), x1 = (ix + 1) % cells, y1 = (iy + 1) % cells;
        const a = g[iy * cells + ix], b = g[iy * cells + x1], c = g[y1 * cells + ix], d = g[y1 * cells + x1];
        h[y * N + x] += amp * ((a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty);
      }
    };
    octave(40, 0.6); octave(75, 1); octave(150, 0.5);
    const c = document.createElement('canvas'); c.width = c.height = N;
    const x = c.getContext('2d'), img = x.createImageData(N, N), D = img.data;
    for (let y = 0; y < N; y++) for (let X = 0; X < N; X++) {
      const H = (i, j) => h[((j + N) % N) * N + ((i + N) % N)];
      const sh = (H(X - 1, y - 1) - H(X + 1, y + 1)) * 1.2;   // light from the upper left
      const o = (y * N + X) * 4, k = Math.max(-1, Math.min(1, sh));
      if (k > 0) { D[o] = D[o + 1] = D[o + 2] = 255; D[o + 3] = k * 14; }
      else { D[o] = 110; D[o + 1] = 98; D[o + 2] = 80; D[o + 3] = -k * 10; }
    }
    x.putImageData(img, 0, 0);
    return c.toDataURL();
  }

  // ------------------------------------------------------------------ painting (worker, main-thread fallback)
  let worker = null, nextId = 1;
  const pending = new Map();
  function startWorker() {
    try {
      worker = new Worker('js/worker.js');
      worker.onmessage = e => { const p = pending.get(e.data.id); if (p) { pending.delete(e.data.id); p(e.data); } };
      worker.onerror = e => {
        e.preventDefault();
        worker = null;
        const waiting = [...pending.values()];
        pending.clear();
        waiting.forEach(cb => cb({ retry: true }));
      };
    } catch (e) { worker = null; }
  }

  function runMain(job) {
    try { return paintJob(job); } catch (err) { return { error: String((err && err.stack) || err) }; }
  }

  function paint(job) {
    return new Promise(resolve => {
      if (!worker) { setTimeout(() => resolve(runMain(job)), 0); return; }
      const id = nextId++;
      pending.set(id, r => resolve(r.retry ? runMain(job) : r));
      worker.postMessage({ id, job });
    });
  }

  const jobFor = (k, extra) => Object.assign({
    preset: state.preset, seed: state.seed, k, mods: state.mods, colors: state.colors,
    petalDelta: state.petalDelta, petalSize: state.petalSize, leaves: state.leaves, sandbox: state.sandbox, bgWash: state.bgWash,
    trim: false, transparent: false,
  }, extra);

  let timer = 0, busy = false, again = false;
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(render, 150);
  }

  async function render() {
    if (busy) { again = true; return; }
    busy = true;
    $('status').textContent = 'Painting…';
    document.body.classList.add('busy');
    const r = await paint(jobFor(state.quality));
    busy = false;
    document.body.classList.remove('busy');
    if (again) { again = false; render(); return; }
    if (r.error) { $('status').textContent = 'Error: ' + r.error.split('\n')[0]; console.error(r.error); return; }
    const c = $('view');
    c.width = r.w; c.height = r.h;
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.data.buffer || r.data), r.w, r.h), 0, 0);
    $('status').textContent = `${BY_ID[state.preset].label} · seed ${state.seed} · ${r.washes} washes · ${Math.round(r.ms)} ms${worker ? '' : ' (main thread)'}`;
  }

  function toCanvas(r) {
    const c = document.createElement('canvas');
    c.width = r.w; c.height = r.h;
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.data.buffer || r.data), r.w, r.h), 0, 0);
    return c;
  }

  async function exportPng(size, opts) {
    const r = await paint(jobFor(size / 1200, { trim: opts.trim, transparent: opts.transparent }));
    if (r.error) throw new Error(r.error);
    const blob = await new Promise(res => toCanvas(r).toBlob(res, 'image/png'));
    return { blob, w: r.w, h: r.h };
  }

  async function download() {
    const btn = $('download');
    btn.disabled = true;
    $('status').textContent = `Painting ${state.exportSize} px…`;
    try {
      const { blob } = await exportPng(state.exportSize, state);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `flower-${state.preset}-${state.seed}.png`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      $('status').textContent = 'Downloaded ' + a.download;
    } catch (e) {
      $('status').textContent = 'Export failed: ' + String(e.message || e).split('\n')[0];
      console.error(e);
    } finally { btn.disabled = false; }
  }

  // ------------------------------------------------------------------ events
  function wire() {
    const sel = $('preset');
    for (const P of PRESETS) {
      const o = document.createElement('option');
      o.value = P.id; o.textContent = P.label;
      sel.appendChild(o);
    }
    sel.addEventListener('change', () => {
      state.preset = sel.value;
      state.seed = BY_ID[sel.value].seed;
      state.colors = {};
      state.petalDelta = 0;
      buildControls(); schedule();
    });
    $('seed').addEventListener('change', () => { state.seed = Math.max(0, parseInt($('seed').value, 10) || 0); schedule(); });
    $('reroll').addEventListener('click', () => {
      state.seed = Math.floor(Math.random() * 1e6); $('seed').value = state.seed; schedule();
    });
    $('resetColors').addEventListener('click', () => { state.colors = {}; buildControls(); schedule(); });
    $('resetAll').addEventListener('click', () => {
      const keep = state.preset;
      state = defaults(); state.preset = keep; state.seed = BY_ID[keep].seed;
      buildControls(); schedule();
    });
    $('quality').addEventListener('change', () => { state.quality = +$('quality').value; schedule(); });
    $('bg').addEventListener('change', () => { state.bg = $('bg').value; applyBg(); });
    $('exportSize').addEventListener('change', () => { state.exportSize = +$('exportSize').value; });
    $('trim').addEventListener('change', () => { state.trim = $('trim').checked; });
    $('transparent').addEventListener('change', () => { state.transparent = $('transparent').checked; });
    $('download').addEventListener('click', download);
    $('bgOn').addEventListener('change', () => {
      state.bgWash.on = $('bgOn').checked; $('bgSliders').classList.toggle('off', !state.bgWash.on); schedule();
    });
    $('bgAuto').addEventListener('change', () => {
      state.bgWash.color = $('bgAuto').checked ? null : $('bgColor').value;
      $('bgColor').disabled = $('bgAuto').checked; schedule();
    });
    $('bgColor').addEventListener('input', () => { state.bgWash.color = $('bgColor').value; schedule(); });
    $('copyLink').addEventListener('click', async () => {
      const url = stateLink();
      history.replaceState(null, '', url);
      try { await navigator.clipboard.writeText(url); $('status').textContent = 'Link copied.'; }
      catch (e) { $('status').textContent = 'Link is in the address bar.'; }
    });
  }

  // ------------------------------------------------------------------ self-test (PLAN.md acceptance checks)
  function fnv(data) {
    let h = 0x811c9dc5;
    for (let i = 0; i < data.length; i += 3) { h ^= data[i]; h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function inkShare(r) {
    let n = 0;
    for (let i = 0; i < r.data.length; i += 4) if (Math.min(r.data[i], r.data[i + 1], r.data[i + 2]) < 240) n++;
    return n / (r.w * r.h);
  }

  window.painterSelfTest = async function (k = 0.25) {
    const out = { pass: true, checks: [] };
    const note = (name, ok, detail) => { out.checks.push({ name, ok, detail }); if (!ok) out.pass = false; };
    const base = id => ({ preset: id, seed: BY_ID[id].seed, k, mods: defaults().mods, colors: {}, petalDelta: 0,
      petalSize: 1, leaves: 1, sandbox: Object.assign({}, SANDBOX), trim: false, transparent: false });
    const run = job => { const r = paintJob(job); return { r, h: fnv(r.data) }; };

    // 1. every preset paints with ink
    for (const P of PRESETS) {
      try {
        const { r } = run(base(P.id));
        const ink = inkShare(r);
        note('paints: ' + P.id, ink > 0.02, `ink ${(ink * 100).toFixed(1)}%, ${Math.round(r.ms)} ms, ${r.washes} washes`);
      } catch (e) { note('paints: ' + P.id, false, String(e)); }
    }
    // 2. determinism
    const ref = run(base('camas')).h;
    note('same settings, same pixels', run(base('camas')).h === ref, '');
    note('new seed, new pixels', run(Object.assign(base('camas'), { seed: 34 })).h !== ref, '');
    // 3. every control changes the output
    const tweaks = PAINT.map(([key, , min, max]) => [key, j => { j.mods = Object.assign({}, j.mods, { [key]: key === 'soft' ? max : (max + 1) / 2 }); }]);
    tweaks.push(['petalDelta', j => { j.petalDelta = 2; }], ['petalSize', j => { j.petalSize = 1.3; }],
      ['leaves', j => { j.leaves = 0.3; }], ['color', j => { j.colors = { petal: '#20a040' }; }],
      ['background wash', j => { j.bgWash = { on: true, strength: 1, size: 1, color: null }; }]);
    for (const [name, fn] of tweaks) {
      const j = base('camas'); fn(j);
      note('changes output: ' + name, run(j).h !== ref, '');
    }
    const sb = base('sandbox'), sbRef = run(sb).h;
    for (const [key, , min, max] of SHAPE) {
      const j = base('sandbox'); j.sandbox = Object.assign({}, SANDBOX, { [key]: key === 'blooms' ? 2 : (min + max) / 2 + (max - min) * 0.2 });
      note('changes output: sandbox ' + key, run(j).h !== sbRef, '');
    }
    // 4. export
    try {
      const { blob, w, h } = await exportPng(1200, { trim: true, transparent: false });
      note('1200 px export is a PNG', blob && blob.type === 'image/png' && w > 300 && w <= 1200 && h <= 1200, `${w}x${h}, ${Math.round(blob.size / 1024)} KB`);
      const t = paintJob(Object.assign(base(state.preset), { k: 0.25, transparent: true }));
      note('transparent background', t.data[3] < 255, `corner alpha ${t.data[3]}`);
    } catch (e) { note('export', false, String(e)); }
    // 5. no errors, no outside requests
    note('no console errors', consoleErrors === 0, `${consoleErrors} errors`);
    const outside = performance.getEntriesByType('resource').map(e => e.name).filter(u => !u.startsWith(location.origin));
    note('no outside requests', outside.length === 0, outside.join(' '));
    console.table(out.checks);
    return out;
  };

  // ------------------------------------------------------------------ start
  loadHash();
  wire();
  buildControls();
  startWorker();
  // Inside an embed (e.g. Google Sites) downloads and clipboard may be blocked: offer the full page.
  if (window.top !== window.self) { const a = $("openFull"); a.href = location.href.split("#")[0]; a.hidden = false; }
  render();
})();
