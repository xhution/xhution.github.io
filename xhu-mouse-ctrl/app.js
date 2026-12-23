const $ = id => document.getElementById(id);
const M = window.Measure;
const sv = (value, digits = 0) => Number(value).toLocaleString('sv-SE', { maximumFractionDigits: digits });
function toast(text) { const el = $('toast'); el.textContent = text; el.className = 'show'; clearTimeout(toast.t); toast.t = setTimeout(() => { el.className = ''; }, 2600); }

/* ---------- Profile ---------- */
const DEFAULTS = { dpi: '800', lod: 'medium', rate: '1000', clickResponse: 'normal', sens: '1' };
const ALLOWED = { dpi: ['400', '800', '1600', '3200'], lod: ['low', 'medium', 'high'], rate: ['125', '500', '1000'], clickResponse: ['fast', 'normal'] };
const HELP = {
  lod: { low: '4 + 1', medium: '5 + 1', high: '4 + 1 + 2' },
  clickResponse: { fast: '4', normal: '5' },
};
let profile = 'profile1';
let settings = { ...DEFAULTS };
let calcDpiEdited = false;

function clean(data) {
  const out = {};
  for (const [key, fallback] of Object.entries(DEFAULTS)) {
    const value = String(data?.[key] ?? '');
    const ok = key === 'sens' ? Number(value) > 0 && Number(value) <= 20 : ALLOWED[key].includes(value);
    out[key] = ok ? value : fallback;
  }
  return out;
}
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } } };
const profileKey = () => `mouse-ctrl-ec2cw:${profile}`;
function save() { if (!store.set(profileKey(), JSON.stringify(settings))) toast('Webbläsaren tillåter inte att profilen sparas'); }
function load() { let data = {}; try { data = JSON.parse(store.get(profileKey()) || '{}'); } catch { /* trasig profil, använd standard */ } settings = clean(data); calcDpiEdited = false; render(); }

function render() {
  document.querySelectorAll('[data-setting] button').forEach(b => {
    const on = settings[b.parentElement.dataset.setting] === b.dataset.value;
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
  });
  $('lodHelp').textContent = `Stäng av musen, håll knapp ${HELP.lod[settings.lod]} och slå på den.`;
  $('clickHelp').textContent = `Stäng av musen, håll knapp ${HELP.clickResponse[settings.clickResponse]} och slå på den.`;
  renderCalc(); renderRate(); renderDpi();
}
function set(key, value) { settings[key] = value; if (key === 'dpi') calcDpiEdited = false; save(); render(); }
document.querySelectorAll('[data-setting] button').forEach(b => b.addEventListener('click', () => set(b.parentElement.dataset.setting, b.dataset.value)));
$('profileSelect').addEventListener('change', e => { profile = e.target.value; store.set('mouse-ctrl:active', profile); load(); });
$('resetButton').addEventListener('click', () => { if (confirm('Återställa profilen till standardvärden?')) { settings = { ...DEFAULTS }; calcDpiEdited = false; save(); render(); } });
$('exportButton').addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ format: 'mouse-ctrl-ec2cw-profile', version: 3, model: 'ZOWIE EC2-CW', profile, settings }, null, 2)], { type: 'application/json' }));
  a.download = `zowie-ec2-cw-${profile}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
$('importButton').addEventListener('click', () => $('importFile').click());
$('importFile').addEventListener('change', async e => {
  try {
    const data = JSON.parse(await e.target.files[0].text());
    if (!['mouse-ctrl-ec2cw-profile', 'mouse-ctrl-profile'].includes(data.format) || !data.settings) throw new Error();
    settings = clean(data.settings); calcDpiEdited = false; save(); render(); toast('Profilen är importerad');
  } catch { toast('Filen är ingen profil från xhu-mouse-ctrl'); }
  e.target.value = '';
});

/* ---------- CS2 ---------- */
const calcDpi = $('calcDpi'), calcSens = $('calcSens'), calcCm = $('calcCm');
const plain = (n, d) => String(+n.toFixed(d));
function edpi() { const v = Number(calcDpi.value) * Number(calcSens.value); $('edpi').textContent = v > 0 ? `eDPI ${sv(v, 0)}.` : ''; }
function renderCalc() {
  if (!calcDpiEdited) calcDpi.value = settings.dpi;
  calcSens.value = settings.sens;
  const v = M.cmPerTurn(Number(calcDpi.value), Number(calcSens.value));
  calcCm.value = Number.isFinite(v) ? plain(v, 1) : ''; edpi();
}
function fromSens() { const v = M.cmPerTurn(Number(calcDpi.value), Number(calcSens.value)); calcCm.value = Number.isFinite(v) && v > 0 ? plain(v, 1) : ''; edpi(); }
function keepSens() { const v = Number(calcSens.value); if (v > 0 && v <= 20) { settings.sens = calcSens.value; save(); } }
calcDpi.addEventListener('input', () => { calcDpiEdited = true; fromSens(); });
calcSens.addEventListener('input', () => { fromSens(); keepSens(); });
calcCm.addEventListener('input', () => { const v = M.sensFor(Number(calcDpi.value), Number(calcCm.value)); calcSens.value = Number.isFinite(v) && v > 0 ? plain(v, 3) : ''; edpi(); keepSens(); });

/* ---------- Measuring ---------- */
const BUTTONS = [['Vänster', 0], ['Höger', 2], ['Hjulet', 1], ['Sida bak (4)', 3], ['Sida fram (5)', 4]];
const DOUBLE_MS = 40;
const clicks = Object.fromEntries(BUTTONS.map(([, b]) => [b, { count: 0, doubles: 0, up: -1e9 }]));
const wheel = { up: 0, down: 0 };
let mode = null;            // 'rate' | 'dpi' while the pointer is locked
let times = [], rate = null, moved = false;
let cm = 10, drag = null, runs = [], dpiNote = '';

// Chrome and Edge hand out every packet and unaccelerated counts. Others do not do both reliably.
const chromium = !!navigator.userAgentData?.brands?.some(b => b.brand === 'Chromium');
const hasMouse = matchMedia('(any-pointer: fine)').matches;
const supported = chromium && !navigator.userAgentData.mobile && hasMouse && 'onpointerrawupdate' in window && 'requestPointerLock' in document.body;
if (!supported) {
  $('support').hidden = false;
  $('support').textContent = 'Öppna sidan i Chrome eller Edge på datorn för att mäta musen. CS2-räknaren och profilerna fungerar här.';
  $('mat').hidden = true; document.querySelector('nav a').hidden = true;
}

async function lock(next) {
  const pad = $(next === 'rate' ? 'ratePad' : 'dpiPad');
  try { await pad.requestPointerLock({ unadjustedMovement: true }); }
  catch (error) { toast(error?.name === 'NotSupportedError' ? 'Datorn släpper inte fram råa musvärden' : 'Vänta en sekund och klicka igen'); return; }
  mode = next; pad.classList.add('active'); pad.blur();
  if (next === 'rate') { times = []; moved = false; rate = null; $('rateValue').textContent = 'Rör musen'; renderRate(); }
  else { drag = null; dpiNote = ''; renderDpi(); }
}
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement || !mode) return;
  document.querySelectorAll('.pad').forEach(p => p.classList.remove('active'));
  const was = mode; mode = null; drag = null;
  if (was === 'rate') renderRate(); else renderDpi();
});
$('ratePad').addEventListener('click', () => { if (!mode) lock('rate'); });
$('dpiPad').addEventListener('click', () => { if (!mode) lock('dpi'); });

window.addEventListener('pointerrawupdate', e => {
  if (mode !== 'rate' || e.pointerType !== 'mouse') return;
  const parts = e.getCoalescedEvents?.() || [];
  for (const part of parts.length ? parts : [e]) if (part.movementX || part.movementY) times.push(part.timeStamp);
  const cutoff = times[times.length - 1] - 4000;
  if (times[0] < cutoff - 1000) times = times.filter(t => t >= cutoff);
});
// Sums are taken from pointermove, which carries the full distance exactly once.
window.addEventListener('pointermove', e => { if (mode === 'dpi' && drag && e.pointerType === 'mouse') { drag.push([e.movementX, e.movementY]); } });

window.addEventListener('mousedown', e => {
  if (!mode) return;
  e.preventDefault();
  if (mode === 'rate') {
    const c = clicks[e.button]; if (!c) return;
    c.count += 1; if (e.timeStamp - c.up < DOUBLE_MS) c.doubles += 1; renderButtons();
  } else if (e.button === 0) { drag = []; dpiNote = ''; renderDpi(); }
});
window.addEventListener('mouseup', e => {
  if (!mode) return;
  e.preventDefault();
  if (mode === 'rate') { if (clicks[e.button]) clicks[e.button].up = e.timeStamp; return; }
  if (e.button !== 0 || !drag) return;
  const result = M.dpi(drag, cm); drag = null;
  if (!result) dpiNote = 'Musen rörde sig knappt. Håll vänsterknappen nere hela vägen.';
  else if (!result.straight) dpiNote = 'Rörelsen blev sned och räknades inte. Försök igen längs linjalen.';
  else if (result.overshoot) dpiNote = 'Du gick förbi märket och tillbaka. Den räknades inte, försök igen.';
  else runs.push(result.dpi);
  renderDpi();
});
for (const type of ['auxclick', 'contextmenu']) window.addEventListener(type, e => { if (mode) e.preventDefault(); });
window.addEventListener('wheel', e => { if (mode !== 'rate') return; e.preventDefault(); if (e.deltaY < 0) wheel.up += 1; else if (e.deltaY > 0) wheel.down += 1; renderButtons(); }, { passive: false });

function renderButtons() {
  $('buttonRows').innerHTML = BUTTONS.map(([name, b]) => `<tr class="${clicks[b].count ? 'seen' : ''}"><td>${name}</td><td>${clicks[b].count}</td><td class="${clicks[b].doubles ? 'bad' : ''}">${clicks[b].doubles}</td></tr>`).join('')
    + `<tr class="${wheel.up || wheel.down ? 'seen' : ''}"><td>Rullning</td><td colspan="2">${wheel.up} upp, ${wheel.down} ner</td></tr>`;
}
function action(box, text, label, run) {
  box.hidden = false; box.textContent = text;
  if (label) { const b = document.createElement('button'); b.textContent = label; b.addEventListener('click', run); box.append(b); }
}
function renderRate() {
  if (!supported) return;
  const box = $('rateResult');
  if (mode === 'rate') { box.hidden = true; $('rateHint').textContent = rate ? (rate.sure ? `${sv(rate.hz)} paket per sekund. Testa knapparna. Esc avslutar.` : 'Rör musen snabbare. Esc avslutar.') : 'Snabba cirklar i ett par sekunder. Esc avslutar.'; return; }
  $('rateHint').textContent = rate ? 'Klicka för att mäta igen.' : 'Rör sedan musen snabbt i cirklar. Esc avslutar.';
  if (!rate) { $('rateValue').textContent = 'Klicka här'; box.hidden = true; return; }
  if (!rate.sure) { action(box, `Högst ${sv(rate.hz)} paket per sekund, vilket ligger mellan två lägen. Mät igen med snabbare rörelser.`); return; }
  if (String(rate.mode) === settings.rate) action(box, `Musen går i ${sv(rate.mode)} Hz, samma som i profilen.`);
  else if (ALLOWED.rate.includes(String(rate.mode))) action(box, `Musen går i ${sv(rate.mode)} Hz men profilen säger ${sv(settings.rate)} Hz.`, 'Uppdatera profilen', () => set('rate', String(rate.mode)));
  else action(box, `Musen går i ${sv(rate.mode)} Hz.`);
}
function renderDpi() {
  if (!supported) return;
  const value = runs.length ? M.median(runs) : 0, box = $('dpiResult');
  $('dpiValue').textContent = drag ? 'Dra …' : runs.length ? `${sv(value)} DPI` : mode === 'dpi' ? 'Redo' : 'Klicka här';
  const how = `Håll vänsterknappen nere, dra ${sv(cm, 2)} cm rakt och släpp.`;
  $('dpiHint').textContent = mode === 'dpi' ? (drag ? `Släpp vid ${sv(cm, 2)} cm.` : `${dpiNote || (runs.length ? `Mätning ${runs.length} klar. Gör gärna tre.` : how)} Esc avslutar.`)
    : runs.length ? 'Klicka för att mäta mer.' : 'Lägg en linjal längs musens väg och klicka för att börja.';
  if (!runs.length || mode === 'dpi') { box.hidden = true; return; }
  const near = M.nearest(value, ALLOWED.dpi.map(Number)), off = value / near - 1;
  const spread = runs.length > 1 ? (Math.max(...runs) - Math.min(...runs)) / value : 0;
  let text = `${sv(value)} DPI ${runs.length === 1 ? 'i en mätning' : `är medianen av ${runs.length} mätningar`}.`;
  if (spread > 0.05) text += ` De skiljer ${sv(spread * 100)} %, så gör om dem för säkrare svar.`;
  if (Math.abs(off) <= 0.12) {
    text += ` Det motsvarar läget ${near} (${off >= 0 ? '+' : '−'}${sv(Math.abs(off) * 100, 1)} %).`;
    if (String(near) !== settings.dpi) action(box, `${text} Profilen säger ${settings.dpi}.`, 'Uppdatera profilen', () => set('dpi', String(near)));
    else action(box, text, 'Använd i CS2-räknaren', useDpi);
  } else action(box, text, 'Använd i CS2-räknaren', useDpi);
  const again = document.createElement('button'); again.textContent = 'Börja om'; again.addEventListener('click', () => { runs = []; dpiNote = ''; renderDpi(); }); box.append(again);
}
function useDpi() { calcDpiEdited = true; calcDpi.value = String(Math.round(M.median(runs))); fromSens(); $('cs2').scrollIntoView({ behavior: 'smooth' }); }
$('distance').querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
  cm = Number(b.dataset.value); runs = []; dpiNote = '';
  $('distance').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); renderDpi();
}));
setInterval(() => {
  if (mode !== 'rate') return;
  const now = M.reportRate(times);
  if (now && (!rate?.sure || (now.sure && now.mode >= rate.mode))) { rate = now; $('rateValue').textContent = `${sv(rate.sure ? rate.mode : rate.hz)} Hz`; renderRate(); }
}, 250);

/* ---------- USB details ---------- */
const hex = (n, w = 4) => n.toString(16).padStart(w, '0');
function reports(list, depth = 0) {
  return (list || []).flatMap(c => [`${'  '.repeat(depth)}usagePage 0x${hex(c.usagePage)} usage 0x${hex(c.usage)}: in ${c.inputReports?.length || 0}, ut ${c.outputReports?.length || 0}, feature ${c.featureReports?.length || 0}`, ...reports(c.children, depth + 1)]);
}
const features = list => (list || []).flatMap(c => [...(c.featureReports || []).map(r => r.reportId), ...features(c.children)]);
$('hidButton').addEventListener('click', async () => {
  if (!('hid' in navigator)) { toast('Kräver Chrome eller Edge på dator'); return; }
  let device;
  try {
    [device] = await navigator.hid.requestDevice({ filters: [{ vendorId: 0x04a5 }] });
    if (!device) { toast('Ingen enhet valdes'); return; }
    if (!device.opened) await device.open();
    const lines = [device.productName || 'Okänt namn', `USB ${hex(device.vendorId)}:${hex(device.productId)}`, ...reports(device.collections)];
    for (const id of new Set(features(device.collections))) {
      try { const v = await device.receiveFeatureReport(id); lines.push(`Feature ${id}: ${[...new Uint8Array(v.buffer, v.byteOffset, v.byteLength)].map(x => hex(x, 2)).join(' ') || 'tom'}`); }
      catch (error) { lines.push(`Feature ${id}: gick inte att läsa (${error.name})`); }
    }
    $('hidText').textContent = lines.join('\n'); $('hidText').hidden = $('hidCopy').hidden = false;
  } catch { toast('Enheten gick inte att läsa'); } finally { if (device?.opened) device.close(); }
});
$('hidCopy').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('hidText').textContent); toast('Kopierat'); } catch { toast('Det gick inte att kopiera'); } });

/* ---------- Optional Windows meter, only when the page runs on the same computer ---------- */
async function pollNative() {
  let wait = 3000;
  if (!document.hidden) try {
    const d = await (await fetch('http://127.0.0.1:8766/api/status', { cache: 'no-store' })).json(); wait = 500;
    const ok = d.sampleCount >= 8;
    $('nativeText').textContent = ok ? 'Mäter EC2-CW i bakgrunden.' : 'Rör EC2-CW för att få värden.';
    $('nativeList').innerHTML = (ok ? [['Uppmätt', `${sv(d.measuredHz)} Hz`], ['Jitter', `${sv(d.jitterMs, 3)} ms`], ['Sena paket', `${sv(d.latePacketPercent, 1)} %`], ['Intervall min / p95 / max', `${sv(d.minIntervalMs, 2)} / ${sv(d.p95IntervalMs, 2)} / ${sv(d.maxIntervalMs, 2)} ms`]] : []).map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
  } catch { $('nativeText').textContent = 'MouseCtrl.Native.exe är inte igång. Mätningarna ovan fungerar ändå.'; $('nativeList').innerHTML = ''; }
  setTimeout(pollNative, wait);
}
if (['127.0.0.1', 'localhost'].includes(location.hostname)) { $('native').hidden = false; pollNative(); }

const last = store.get('mouse-ctrl:active');
if (['profile1', 'profile2', 'profile3'].includes(last)) { profile = last; $('profileSelect').value = last; }
renderButtons(); load();
