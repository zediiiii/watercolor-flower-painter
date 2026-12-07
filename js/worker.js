/* Paints off the main thread so the sliders stay responsive. */
importScripts('wc.js', 'flowers.js');

self.onmessage = e => {
  const { id, job } = e.data;
  try {
    const r = self.Painter.paintJob(job);
    self.postMessage({ id, w: r.w, h: r.h, data: r.data, ms: r.ms, washes: r.washes }, [r.data.buffer]);
  } catch (err) {
    self.postMessage({ id, error: String((err && err.stack) || err) });
  }
};
