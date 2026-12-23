// Pure calculations, kept apart from the page so that they can be tested on their own.
(function (root) {
  const RATES = [125, 250, 500, 1000, 2000, 4000, 8000];
  const nearest = (value, list) => list.reduce((best, item) => Math.abs(Math.log(item / value)) < Math.abs(Math.log(best / value)) ? item : best);

  // A mouse only reports while it moves, so slow movement gives gaps. The busiest half
  // seconds therefore show the real rate; the 90th percentile ignores a single burst.
  function reportRate(times, windowMs = 500) {
    if (times.length < 20 || times[times.length - 1] - times[0] < windowMs) return null;
    const counts = [];
    let end = 0;
    for (let start = 0; start < times.length; start += Math.max(1, Math.floor(times.length / 400))) {
      if (times[start] + windowMs > times[times.length - 1]) break;
      while (end < times.length && times[end] < times[start] + windowMs) end += 1;
      counts.push(end - start);
    }
    if (!counts.length) return null;
    counts.sort((a, b) => a - b);
    const hz = counts[Math.floor((counts.length - 1) * 0.9)] * 1000 / windowMs;
    const mode = nearest(hz, RATES);
    return { hz: Math.round(hz), mode, sure: Math.abs(hz / mode - 1) <= 0.12 };
  }

  // steps: [dx, dy] in raw sensor counts. Straight-line length, so a slightly rotated mouse is fine.
  function dpi(steps, cm) {
    let x = 0, y = 0;
    const path = steps.map(([dx, dy]) => [x += dx, y += dy]);
    const length = Math.hypot(x, y);
    if (length < 100) return null;
    const bend = Math.max(...path.map(([px, py]) => Math.abs(px * y - py * x) / length)) / length;
    // Going past the mark and back again makes the result too low.
    const furthest = Math.max(...path.map(([px, py]) => (px * x + py * y) / length));
    return { dpi: length / (cm / 2.54), straight: bend <= 0.05, overshoot: furthest > length * 1.02 };
  }

  const median = list => { const s = [...list].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const YAW = 0.022;
  const cmPerTurn = (dpiValue, sens) => 360 * 2.54 / (dpiValue * sens * YAW);
  const sensFor = (dpiValue, cm) => 360 * 2.54 / (dpiValue * cm * YAW);
  const api = { RATES, nearest, reportRate, dpi, median, cmPerTurn, sensFor };
  if (typeof module !== 'undefined') module.exports = api; else root.Measure = api;
})(this);
