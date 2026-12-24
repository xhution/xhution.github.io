const bossInput = document.querySelector("#bossInput");
const loadoutInput = document.querySelector("#loadoutInput");
const bossHpInput = document.querySelector("#bossHpInput");
const bossProfileSelect = document.querySelector("#bossProfileSelect");
const saveBossProfileBtn = document.querySelector("#saveBossProfileBtn");
const deleteBossProfileBtn = document.querySelector("#deleteBossProfileBtn");
const timerReadout = document.querySelector("#timerReadout");
const statusText = document.querySelector("#statusText");
const currentDps = document.querySelector("#currentDps");
const totalDamage = document.querySelector("#totalDamage");
const averageDps = document.querySelector("#averageDps");
const bossProgressFill = document.querySelector("#bossProgressFill");
const bossProgressPercent = document.querySelector("#bossProgressPercent");
const bossHpLeft = document.querySelector("#bossHpLeft");
const phasesLeft = document.querySelector("#phasesLeft");
const bestPhase = document.querySelector("#bestPhase");
const phaseCount = document.querySelector("#phaseCount");
const phaseList = document.querySelector("#phaseList");
const damageInput = document.querySelector("#damageInput");
const secondsInput = document.querySelector("#secondsInput");
const phaseForm = document.querySelector("#phaseForm");
const captureBtn = document.querySelector("#captureBtn");
const scanBtn = document.querySelector("#scanBtn");
const screenPreview = document.querySelector("#screenPreview");
const captureCanvas = document.querySelector("#captureCanvas");
const ocrStatus = document.querySelector("#ocrStatus");
const liveOcrBtn = document.querySelector("#liveOcrBtn");
const resetLiveBtn = document.querySelector("#resetLiveBtn");
const liveDps = document.querySelector("#liveDps");
const liveDamage = document.querySelector("#liveDamage");
const previewWrap = document.querySelector("#previewWrap");
const roiBox = document.querySelector("#roiBox");

const RUNS_KEY = "destiny-dps-runs-v1";
const STORAGE_KEY = "destiny-dps-tracker-v1";
const PROFILE_STORAGE_KEY = "destiny-dps-boss-profiles-v1";
const OCR_SCALE_FAST = 1;
const OCR_SCALE_ACCURATE = 2.4;
const OCR_VARIANTS = [
  { filter: "grayscale(1) contrast(2.15) brightness(1.18)", threshold: 150 },
  { filter: "grayscale(1) contrast(2.6) brightness(1.05)", threshold: 125 },
  { filter: "grayscale(1) contrast(1.8) brightness(1.35)", threshold: 175 },
];
const DEFAULT_BOSS_PROFILES = [
  { id: "oryx-kings-fall", name: "Oryx, the Taken King", hp: 21159450, source: "Kings Fall", estimate: true },
  { id: "warpriest-kings-fall", name: "Warpriest", hp: 24041550, source: "Kings Fall", estimate: true },
  { id: "golgoroth-kings-fall", name: "Golgoroth", hp: 21522984, source: "Kings Fall", estimate: true },
  { id: "ir-yut-crotas-end", name: "Ir Yut, the Deathsinger", hp: 14401350, source: "Crota's End", estimate: true },
  { id: "crota-crotas-end", name: "Crota, Son of Oryx", hp: 24022250, source: "Crota's End", estimate: true },
  { id: "nezarec-root-of-nightmares", name: "Nezarec, Final God of Pain", hp: 13104100, source: "Root of Nightmares", estimate: true },
  { id: "explicator-root-of-nightmares", name: "Zo'aurc, Explicator of Planets", hp: 14776750, source: "Root of Nightmares", estimate: true },
  { id: "rhulk-vow", name: "Rhulk, Disciple of the Witness", hp: 19881900, source: "Vow of the Disciple", estimate: true },
  { id: "caretaker-vow", name: "The Caretaker", hp: 33189300, source: "Vow of the Disciple", estimate: true },
  { id: "taniks-deep-stone-crypt", name: "Taniks, the Abomination", hp: 13881950, source: "Deep Stone Crypt", estimate: true },
  { id: "atraks-deep-stone-crypt", name: "Atraks-1", hp: 3801750, source: "Deep Stone Crypt", estimate: true },
  { id: "riven-last-wish", name: "Riven of a Thousand Voices", hp: 8512750, source: "Last Wish", estimate: true },
  { id: "kalli-last-wish", name: "Kalli, the Corrupted", hp: 14972000, source: "Last Wish", estimate: true },
  { id: "shuro-chi-last-wish", name: "Shuro Chi, the Corrupted", hp: 12675550, source: "Last Wish", estimate: true },
  { id: "sanctified-mind-garden", name: "Sanctified Mind", hp: 9829300, source: "Garden of Salvation", estimate: true },
  { id: "consecrated-mind-garden", name: "Consecrated Mind", hp: 7672750, source: "Garden of Salvation", estimate: true },
  { id: "the-witness-salvations-edge", name: "The Witness", hp: 26811404, source: "Salvation's Edge", estimate: true },
  { id: "herald-salvations-edge", name: "The Herald of Finality", hp: 19553950, source: "Salvation's Edge", estimate: true },
  { id: "agraios-desert-perpetual", name: "Agraios, Inherent", hp: 26522550, source: "Desert Perpetual", estimate: true },
  { id: "epoptes-desert-perpetual", name: "Epoptes, Lord of Quanta", hp: 26872300, source: "Desert Perpetual", estimate: true },
  { id: "iatros-desert-perpetual", name: "Iatros, Inward-Turned", hp: 12507700, source: "Desert Perpetual", estimate: true },
  { id: "koregos-desert-perpetual", name: "Koregos, the Worldline", hp: 37803400, source: "Desert Perpetual", estimate: true },
  { id: "simmumah-ghosts", name: "Simmumah ur-Nokru", hp: 8201721, source: "Ghosts of the Deep", estimate: true },
  { id: "ecthar-ghosts", name: "Ecthar, the Shield of Savathun", hp: 9840583, source: "Ghosts of the Deep", estimate: true },
  { id: "persys-spire", name: "Persys, Primordial Ruin", hp: 7863124, source: "Spire of the Watcher", estimate: true },
  { id: "akeloos-spire", name: "Akelous, the Siren's Current", hp: 5932084, source: "Spire of the Watcher", estimate: true },
  { id: "caiatl-duality", name: "Caiatl, Princess-Imperial", hp: 5874300, source: "Duality", estimate: true },
  { id: "gahlran-duality", name: "Nightmare of Gahlran", hp: 6656650, source: "Duality", estimate: true },
  { id: "hefnd-warlords-ruin", name: "Hefnd's Vengeance", hp: 12749950, source: "Warlord's Ruin", estimate: true },
  { id: "locus-warlords-ruin", name: "Locus of Wailing Grief", hp: 11953650, source: "Warlord's Ruin", estimate: true },
  { id: "rathil-warlords-ruin", name: "Rathil, First Broken Knight", hp: 5619650, source: "Warlord's Ruin", estimate: true },
  { id: "raneiks-vespers-host", name: "Raneiks Unified", hp: 11214550, source: "Vesper's Host", estimate: true },
  { id: "puppeteer-vespers-host", name: "The Corrupted Puppeteer", hp: 16263900, source: "Vesper's Host", estimate: true },
  { id: "zoetic-lockset-sundered-doctrine", name: "Zoetic Lockset", hp: 10277350, source: "Sundered Doctrine", estimate: true },
  { id: "kerrev-sundered-doctrine", name: "Kerrev, the Erased", hp: 14818500, source: "Sundered Doctrine", estimate: true },
];

let phases = [];
let runs = [];
let undoState = null;
let startedAt = 0;
let elapsedBeforeStop = 0;
let rafId = 0;
let running = false;
let screenStream = null;
let liveOcrRunning = false;
let liveOcrTimer = 0;
let liveStartedAt = 0;
let liveDamageTotal = 0;
let tesseractWorker = null;
let tesseractReady = false;
let tesseractBusy = false;
const recentReads = new Map();
let roi = { x: 0.35, y: 0.2, width: 0.38, height: 0.42 };
let roiDragStart = null;
let bossProfiles = [];

function parseNumber(value, allowDecimal = false) {
  if (typeof value === "number") return value;

  const compact = String(value).replace(/\s/g, "");

  // 1,2m = 1 200 000 och 850k = 850 000
  const short = /^(\d+(?:[.,]\d+)?)([km])$/i.exec(compact);
  if (short) return Math.round(Number(short[1].replace(",", ".")) * (short[2].toLowerCase() === "m" ? 1e6 : 1e3));

  if (allowDecimal && /^\d{1,4}[,.]\d+$/.test(compact)) {
    return Number(compact.replace(",", "."));
  }

  return Number(compact.replace(/[^0-9]/g, ""));
}

function formatNumber(value) {
  return Math.round(value || 0).toLocaleString("sv-SE");
}

function formatTime(seconds) {
  const safeSeconds = Math.max(0, seconds || 0);
  const minutes = Math.floor(safeSeconds / 60);
  const remaining = safeSeconds - minutes * 60;
  return `${String(minutes).padStart(2, "0")}:${remaining.toFixed(1).padStart(4, "0")}`;
}

function getElapsedSeconds() {
  if (!running) return elapsedBeforeStop;
  return elapsedBeforeStop + (performance.now() - startedAt) / 1000;
}

function saveState() {
  const data = {
    boss: bossInput.value,
    loadout: loadoutInput.value,
    bossHp: bossHpInput.value,
    phases,
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function saveProfiles() {
  localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(bossProfiles));
}

function loadProfiles() {
  const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
  if (!raw) {
    bossProfiles = DEFAULT_BOSS_PROFILES;
    saveProfiles();
    return;
  }

  try {
    const data = JSON.parse(raw);
    const savedProfiles = Array.isArray(data) ? data : [];
    const defaultsById = new Map(DEFAULT_BOSS_PROFILES.map((profile) => [profile.id, profile]));
    const savedIds = new Set(savedProfiles.map((profile) => profile.id));
    const mergedSavedProfiles = savedProfiles.map((profile) => {
      const defaultProfile = defaultsById.get(profile.id);
      if (!defaultProfile) return profile;

      return {
        ...defaultProfile,
        ...profile,
        hp: profile.hp || defaultProfile.hp,
      };
    });
    const missingDefaults = DEFAULT_BOSS_PROFILES.filter((profile) => !savedIds.has(profile.id));
    bossProfiles = [...mergedSavedProfiles, ...missingDefaults];
    saveProfiles();
  } catch {
    bossProfiles = DEFAULT_BOSS_PROFILES;
    saveProfiles();
  }
}

function getProfileId(name) {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "");
}

function renderProfiles() {
  const selected = bossProfileSelect.value;
  bossProfileSelect.innerHTML = `<option value="">Välj sparad profil</option>`;

  bossProfiles
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, "sv"))
    .forEach((profile) => {
      const option = document.createElement("option");
      option.value = profile.id;
      const source = profile.source ? ` · ${profile.source}` : "";
      const suffix = profile.estimate ? " ca" : "";
      option.textContent = profile.hp
        ? `${profile.name}${source} (${formatNumber(profile.hp)} HP${suffix})`
        : `${profile.name}${source} - lägg in HP`;
      bossProfileSelect.append(option);
    });

  if (bossProfiles.some((profile) => profile.id === selected)) {
    bossProfileSelect.value = selected;
  }
}

function saveCurrentBossProfile() {
  const name = bossInput.value.trim();
  const hp = parseNumber(bossHpInput.value);

  if (!name || !hp) {
    ocrStatus.textContent = "Fyll i boss och HP först";
    bossInput.focus();
    return;
  }

  const id = getProfileId(name);
  const existingIndex = bossProfiles.findIndex((profile) => profile.id === id);
  const profile = { id, name, hp };

  if (existingIndex >= 0) {
    bossProfiles[existingIndex] = profile;
  } else {
    bossProfiles.push(profile);
  }

  saveProfiles();
  renderProfiles();
  bossProfileSelect.value = id;
  ocrStatus.textContent = `Sparade profil: ${name}`;
}

function applyBossProfile(profileId) {
  const profile = bossProfiles.find((item) => item.id === profileId);
  if (!profile) return;

  bossInput.value = profile.name;
  bossHpInput.value = profile.hp ? String(profile.hp) : "";
  saveState();
  render();
  ocrStatus.textContent = profile.hp
    ? `Valde profil: ${profile.name}`
    : `Valde ${profile.name}. Fyll i HP och spara profilen.`;
}

function deleteCurrentBossProfile() {
  const profileId = bossProfileSelect.value || getProfileId(bossInput.value);
  const profile = bossProfiles.find((item) => item.id === profileId);

  if (!profile) {
    ocrStatus.textContent = "Ingen profil vald";
    return;
  }

  bossProfiles = bossProfiles.filter((item) => item.id !== profile.id);
  saveProfiles();
  renderProfiles();
  bossProfileSelect.value = "";
  ocrStatus.textContent = `Tog bort profil: ${profile.name}`;
}

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return;

  try {
    const data = JSON.parse(raw);
    bossInput.value = data.boss || "";
    loadoutInput.value = data.loadout || "";
    bossHpInput.value = data.bossHp || "";
    phases = Array.isArray(data.phases) ? data.phases : [];
  } catch {
    phases = [];
  }
}

function renderTimer() {
  const elapsed = getElapsedSeconds();
  timerReadout.textContent = formatTime(elapsed);
  if (running) {
    secondsInput.placeholder = `${elapsed.toFixed(1)} sek`;
    rafId = requestAnimationFrame(renderTimer);
  }
}

function render() {
  const total = phases.reduce((sum, phase) => sum + phase.damage, 0);
  const totalSeconds = phases.reduce((sum, phase) => sum + phase.seconds, 0);
  const best = phases.reduce((top, phase) => Math.max(top, phase.damage / phase.seconds), 0);
  const latest = phases.at(-1);
  const bossHp = parseNumber(bossHpInput.value);
  const hpLeft = Math.max(0, bossHp - total);
  const progress = bossHp ? Math.min(100, (total / bossHp) * 100) : 0;
  const averagePhaseDamage = phases.length ? total / phases.length : 0;

  currentDps.textContent = latest ? formatNumber(latest.damage / latest.seconds) : "0";
  totalDamage.textContent = formatNumber(total);
  averageDps.textContent = totalSeconds ? formatNumber(total / totalSeconds) : "0";
  bossProgressFill.style.width = `${progress}%`;
  bossProgressPercent.textContent = bossHp ? `${progress.toFixed(1)}%` : "0%";
  bossHpLeft.textContent = bossHp ? formatNumber(hpLeft) : "0";
  phasesLeft.textContent = bossHp && averagePhaseDamage
    ? Math.ceil(hpLeft / averagePhaseDamage)
    : "-";
  bestPhase.textContent = `${formatNumber(best)} DPS`;
  phaseCount.textContent = phases.length;

  if (!phases.length) {
    phaseList.innerHTML = `<div class="empty">Inga faser loggade än.</div>`;
    return;
  }

  phaseList.innerHTML = phases.map((phase, index) => {
    const dps = phase.damage / phase.seconds;
    return `
      <article class="phase-item">
        <div class="phase-number">${index + 1}</div>
        <div class="phase-meta">
          <b>${formatNumber(dps)} DPS</b>
          <span>${formatNumber(phase.damage)} damage på ${phase.seconds.toFixed(1)} sek</span>
        </div>
        <button class="remove" type="button" data-remove-phase="${index}" aria-label="Ta bort fas ${index + 1}">×</button>
      </article>
    `;
  }).join("");
}

function setRunning(nextRunning) {
  running = nextRunning;
  statusText.textContent = running ? "Mäter" : "Redo";
  statusText.classList.toggle("running", running);
}

function pickDamageNumber(textBlocks) {
  const joined = textBlocks.map((block) => block.rawValue || "").join(" ");
  const numbers = joined.match(/\d[\d\s,.]{3,}/g) || [];
  const candidates = numbers
    .map((value) => parseNumber(value))
    .filter((value) => value >= 1000 && value <= 20000000);

  if (!candidates.length) return 0;

  const frequency = new Map();
  for (const candidate of candidates) {
    frequency.set(candidate, (frequency.get(candidate) || 0) + 1);
  }

  return candidates.sort((a, b) => {
    const frequencyDiff = (frequency.get(b) || 0) - (frequency.get(a) || 0);
    return frequencyDiff || b - a;
  })[0];
}

function blocksFromPlainText(text) {
  return String(text || "")
    .split(/\n+/)
    .map((line) => ({ rawValue: line.trim(), boundingBox: { x: 0, y: 0 } }))
    .filter((block) => block.rawValue);
}

function blocksFromTesseractData(data) {
  const wordBlocks = Array.isArray(data.words)
    ? data.words
        .filter((word) => word.text && word.confidence >= 45)
        .map((word) => ({
          rawValue: word.text,
          boundingBox: {
            x: word.bbox?.x0 || 0,
            y: word.bbox?.y0 || 0,
          },
        }))
    : [];

  return [...wordBlocks, ...blocksFromPlainText(data.text)];
}

function getReadKey(block, value) {
  const box = block.boundingBox || {};
  const x = Math.round((box.x || 0) / 24);
  const y = Math.round((box.y || 0) / 24);
  return `${value}:${x}:${y}`;
}

function pickLiveDamageNumbers(textBlocks) {
  const now = performance.now();
  const freshWindowMs = 1300;

  for (const [key, seenAt] of recentReads) {
    if (now - seenAt > freshWindowMs) recentReads.delete(key);
  }

  let sum = 0;
  for (const block of textBlocks) {
    const matches = String(block.rawValue || "").match(/\d[\d\s,.]{2,}/g) || [];
    for (const match of matches) {
      const value = parseNumber(match);
      if (value < 100 || value > 2000000) continue;

      const key = getReadKey(block, value);
      if (recentReads.has(key)) continue;

      recentReads.set(key, now);
      sum += value;
    }
  }

  return sum;
}

function resetLiveReadout(message = "Live nollställd") {
  liveDamageTotal = 0;
  liveStartedAt = performance.now();
  recentReads.clear();
  liveDps.textContent = "0";
  liveDamage.textContent = "0";
  ocrStatus.textContent = message;
}

function applyThreshold(context, width, height, threshold) {
  if (!threshold) return;

  const image = context.getImageData(0, 0, width, height);
  const pixels = image.data;
  for (let index = 0; index < pixels.length; index += 4) {
    const brightness = pixels[index] * 0.299 + pixels[index + 1] * 0.587 + pixels[index + 2] * 0.114;
    const value = brightness >= threshold ? 255 : 0;
    pixels[index] = value;
    pixels[index + 1] = value;
    pixels[index + 2] = value;
  }
  context.putImageData(image, 0, 0);
}

function prepareCaptureCanvas(variant = OCR_VARIANTS[0], scale = OCR_SCALE_FAST) {
  const width = screenPreview.videoWidth;
  const height = screenPreview.videoHeight;
  if (!width || !height) throw new Error("no-video");

  const cropX = Math.round(width * roi.x);
  const cropY = Math.round(height * roi.y);
  const cropWidth = Math.max(1, Math.round(width * roi.width));
  const cropHeight = Math.max(1, Math.round(height * roi.height));
  const outputWidth = Math.round(cropWidth * scale);
  const outputHeight = Math.round(cropHeight * scale);

  captureCanvas.width = outputWidth;
  captureCanvas.height = outputHeight;
  const context = captureCanvas.getContext("2d", { willReadFrequently: true });
  context.imageSmoothingEnabled = false;
  context.filter = variant.filter;
  context.drawImage(screenPreview, cropX, cropY, cropWidth, cropHeight, 0, 0, outputWidth, outputHeight);
  applyThreshold(context, outputWidth, outputHeight, variant.threshold);
}

async function detectTextBlocks(options = {}) {
  if (!screenStream) throw new Error("no-stream");

  prepareCaptureCanvas(OCR_VARIANTS[0], options.accurate ? OCR_SCALE_ACCURATE : OCR_SCALE_FAST);

  if ("TextDetector" in window) {
    const detector = new TextDetector();
    const bitmap = await createImageBitmap(captureCanvas);
    const blocks = await detector.detect(bitmap);
    if (blocks.length || !options.allowTesseractFallback) return blocks;
  }

  if (!options.allowTesseractFallback) return [];

  return detectWithTesseract(options.accurate);
}

async function ensureTesseractWorker() {
  if (!("Tesseract" in window)) throw new Error("no-ocr");
  if (tesseractReady) return tesseractWorker;

  ocrStatus.textContent = "Startar OCR-motor...";
  tesseractWorker = await Tesseract.createWorker("eng", 1, {
    logger: ({ status, progress }) => {
      if (status === "recognizing text") {
        ocrStatus.textContent = `OCR läser... ${Math.round(progress * 100)}%`;
      }
    },
  });
  await tesseractWorker.setParameters({
    tessedit_char_whitelist: "0123456789., ",
    preserve_interword_spaces: "1",
    tessedit_pageseg_mode: "6",
  });
  tesseractReady = true;
  return tesseractWorker;
}

async function detectWithTesseract(accurate = false) {
  if (tesseractBusy) return [];
  tesseractBusy = true;
  try {
    const worker = await ensureTesseractWorker();
    const variants = accurate ? OCR_VARIANTS : [OCR_VARIANTS[0]];
    const scale = accurate ? OCR_SCALE_ACCURATE : OCR_SCALE_FAST;
    const blocks = [];

    for (const variant of variants) {
      prepareCaptureCanvas(variant, scale);
      const { data } = await worker.recognize(captureCanvas);
      blocks.push(...blocksFromTesseractData(data));
    }

    return blocks;
  } finally {
    tesseractBusy = false;
  }
}

function updateRoiBox() {
  roiBox.style.left = `${roi.x * 100}%`;
  roiBox.style.top = `${roi.y * 100}%`;
  roiBox.style.width = `${roi.width * 100}%`;
  roiBox.style.height = `${roi.height * 100}%`;
}

function setRoiFromDrag(startEvent, currentEvent) {
  const rect = previewWrap.getBoundingClientRect();
  const startX = (startEvent.clientX - rect.left) / rect.width;
  const startY = (startEvent.clientY - rect.top) / rect.height;
  const currentX = (currentEvent.clientX - rect.left) / rect.width;
  const currentY = (currentEvent.clientY - rect.top) / rect.height;
  const left = Math.max(0, Math.min(startX, currentX));
  const top = Math.max(0, Math.min(startY, currentY));
  const right = Math.min(1, Math.max(startX, currentX));
  const bottom = Math.min(1, Math.max(startY, currentY));

  roi = {
    x: left,
    y: top,
    width: Math.max(0.05, right - left),
    height: Math.max(0.05, bottom - top),
  };
  updateRoiBox();
}

async function scanDamageFromScreen() {
  if (!screenStream) {
    ocrStatus.textContent = "Välj skärm först";
    return;
  }

  if (!("TextDetector" in window) && !("Tesseract" in window)) {
    ocrStatus.textContent = "OCR kunde inte laddas";
    return;
  }

  try {
    ocrStatus.textContent = "Läser skärmen...";
    const textBlocks = await detectTextBlocks({ accurate: false, allowTesseractFallback: true });
    const damage = pickDamageNumber(textBlocks);

    if (!damage) {
      ocrStatus.textContent = "Hittade inget tydligt damage-nummer";
      return;
    }

    damageInput.value = formatNumber(damage).replace(/\s/g, "");
    ocrStatus.textContent = `Hittade ${formatNumber(damage)} damage`;
  } catch {
    ocrStatus.textContent = "Kunde inte läsa skärmen";
  }
}

async function liveOcrTick() {
  if (!liveOcrRunning) return;

  try {
    if (!("TextDetector" in window)) {
      ocrStatus.textContent = "Live kräver snabb OCR i webbläsaren. Använd Läs nu istället.";
      liveOcrTimer = window.setTimeout(liveOcrTick, 1500);
      return;
    }

    const textBlocks = await detectTextBlocks({ accurate: false, allowTesseractFallback: false });
    const damage = pickLiveDamageNumbers(textBlocks);
    liveDamageTotal += damage;

    const seconds = Math.max(0.1, (performance.now() - liveStartedAt) / 1000);
    liveDps.textContent = formatNumber(liveDamageTotal / seconds);
    liveDamage.textContent = formatNumber(liveDamageTotal);
    ocrStatus.textContent = damage
      ? `Live: +${formatNumber(damage)} damage läst`
      : "Live: väntar på tydliga träffnummer";
  } catch (error) {
    if (error.message === "no-ocr") {
      ocrStatus.textContent = "Live OCR stöds inte i den här webbläsaren";
      liveOcrRunning = false;
    } else if (error.message === "no-stream") {
      ocrStatus.textContent = "Välj skärm först";
      liveOcrRunning = false;
    } else {
      ocrStatus.textContent = "Live: kunde inte läsa bilden";
    }
  }

  liveOcrTimer = window.setTimeout(liveOcrTick, 500);
}

document.querySelector("#startBtn").addEventListener("click", () => {
  if (running) return;
  startedAt = performance.now();
  setRunning(true);
  renderTimer();
});

document.querySelector("#stopBtn").addEventListener("click", () => {
  if (!running) return;
  elapsedBeforeStop = getElapsedSeconds();
  secondsInput.value = elapsedBeforeStop.toFixed(1);
  setRunning(false);
  cancelAnimationFrame(rafId);
  renderTimer();
});

document.querySelector("#resetBtn").addEventListener("click", () => {
  elapsedBeforeStop = 0;
  startedAt = performance.now();
  secondsInput.value = "";
  renderTimer();
});

phaseForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const damage = parseNumber(damageInput.value);
  const seconds = parseNumber(secondsInput.value || getElapsedSeconds(), true);

  if (!damage || !seconds) {
    damageInput.focus();
    return;
  }

  undoState = null;
  undoBtn.hidden = true;
  runMessage.textContent = "";
  phases = [...phases, { damage, seconds }];
  damageInput.value = "";
  secondsInput.value = "";
  elapsedBeforeStop = 0;
  setRunning(false);
  cancelAnimationFrame(rafId);
  renderTimer();
  saveState();
  render();
});

const undoBtn = document.querySelector("#undoBtn");
const saveRunBtn = document.querySelector("#saveRunBtn");
const copyRunBtn = document.querySelector("#copyRunBtn");
const runList = document.querySelector("#runList");
const runMessage = document.querySelector("#runMessage");

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

function summarize(list) {
  const damage = list.reduce((sum, phase) => sum + phase.damage, 0);
  const seconds = list.reduce((sum, phase) => sum + phase.seconds, 0);
  return { damage, seconds, dps: seconds ? damage / seconds : 0 };
}

function changePhases(next, message) {
  undoState = phases;
  phases = next;
  undoBtn.hidden = false;
  runMessage.textContent = message;
  saveState();
  render();
}

function saveRuns() {
  try {
    localStorage.setItem(RUNS_KEY, JSON.stringify(runs));
  } catch {
    runMessage.textContent = "Lagringen är full. Ta bort en äldre run.";
  }
}

function loadRuns() {
  try {
    const data = JSON.parse(localStorage.getItem(RUNS_KEY) || "[]");
    runs = Array.isArray(data) ? data.filter((run) => run && Array.isArray(run.phases) && run.phases.length) : [];
  } catch {
    runs = [];
  }
}

function renderRuns() {
  if (!runs.length) {
    runList.innerHTML = `<div class="empty">Spara en run för att jämföra vapen och builds.</div>`;
    return;
  }

  const rows = runs.map((run) => ({ ...run, ...summarize(run.phases) }));
  const bestByBoss = new Map();
  rows.forEach((run) => bestByBoss.set(run.boss, Math.max(bestByBoss.get(run.boss) || 0, run.dps)));

  // Samma boss hamnar ihop, med högst DPS först.
  rows.sort((a, b) => a.boss.localeCompare(b.boss, "sv") || b.dps - a.dps);
  runList.innerHTML = rows.map((run) => {
    const best = bestByBoss.get(run.boss);
    const diff = best && run.dps < best ? `−${((1 - run.dps / best) * 100).toFixed(1)} %` : "Bäst";
    return `
      <article class="phase-item run-item">
        <div class="phase-meta">
          <b>${escapeHtml(run.loadout || "Utan build")}</b>
          <span>${escapeHtml(run.boss || "Utan boss")} · ${formatNumber(run.dps)} DPS · ${run.phases.length} ${run.phases.length === 1 ? "fas" : "faser"} · ${new Date(run.savedAt).toLocaleDateString("sv-SE")}</span>
        </div>
        <span class="diff${diff === "Bäst" ? " best" : ""}">${diff}</span>
        <button class="remove" type="button" data-remove-run="${escapeHtml(run.id)}" aria-label="Ta bort sparad run">×</button>
      </article>
    `;
  }).join("");
}

function describeRun() {
  const { damage, seconds, dps } = summarize(phases);
  const bossHp = parseNumber(bossHpInput.value);
  return [
    `${bossInput.value.trim() || "Boss"}${loadoutInput.value.trim() ? ` – ${loadoutInput.value.trim()}` : ""}`,
    ...phases.map((phase, index) => `Fas ${index + 1}: ${formatNumber(phase.damage)} på ${phase.seconds.toFixed(1)} s = ${formatNumber(phase.damage / phase.seconds)} DPS`),
    `Totalt: ${formatNumber(damage)} på ${seconds.toFixed(1)} s = ${formatNumber(dps)} DPS${bossHp ? ` (${Math.min(100, (damage / bossHp) * 100).toFixed(1)} % av bossen)` : ""}`,
  ].join("\n");
}

document.querySelector("#clearHistoryBtn").addEventListener("click", () => {
  if (phases.length) changePhases([], "Faserna är rensade.");
});

phaseList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-remove-phase]");
  if (!button) return;
  const index = Number(button.dataset.removePhase);
  changePhases(phases.filter((_, position) => position !== index), `Fas ${index + 1} är borttagen.`);
});

undoBtn.addEventListener("click", () => {
  if (undoState) phases = undoState;
  undoState = null;
  undoBtn.hidden = true;
  runMessage.textContent = "";
  saveState();
  render();
});

saveRunBtn.addEventListener("click", () => {
  if (!phases.length) {
    runMessage.textContent = "Logga minst en fas först.";
    return;
  }
  runs.push({ id: `${Date.now()}`, savedAt: Date.now(), boss: bossInput.value.trim(), loadout: loadoutInput.value.trim(), phases });
  saveRuns();
  renderRuns();
  changePhases([], "Run sparad. Byt build och kör igen för att jämföra.");
  undoState = null;
  undoBtn.hidden = true;
});

copyRunBtn.addEventListener("click", async () => {
  if (!phases.length) {
    runMessage.textContent = "Logga minst en fas först.";
    return;
  }
  const text = describeRun();
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    try { await navigator.share({ text }); } catch { /* avbruten */ }
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    runMessage.textContent = "Kopierat. Klistra in i Discord.";
  } catch {
    runMessage.textContent = "Kunde inte kopiera.";
  }
});

runList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-remove-run]");
  if (!button || !confirm("Ta bort den sparade runnen?")) return;
  runs = runs.filter((run) => run.id !== button.dataset.removeRun);
  saveRuns();
  renderRuns();
});

// Mellanslag startar och stoppar, R nollställer. Gäller inte när du skriver i ett fält.
document.addEventListener("keydown", (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || event.target.closest("input, select, textarea, button")) return;
  if (event.code === "Space") {
    event.preventDefault();
    document.querySelector(running ? "#stopBtn" : "#startBtn").click();
  } else if (event.key.toLowerCase() === "r") {
    document.querySelector("#resetBtn").click();
  }
});

captureBtn.addEventListener("click", async () => {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    ocrStatus.textContent = "Skärmläsning fungerar bara på dator. Skriv in damage för hand.";
    return;
  }
  try {
    screenStream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: false,
    });
    screenPreview.srcObject = screenStream;
    await screenPreview.play();
    screenStream.getVideoTracks()[0].addEventListener("ended", () => {
      screenStream = null;
      screenPreview.srcObject = null;
      if (liveOcrRunning) liveOcrBtn.click();
      ocrStatus.textContent = "Skärmdelningen är avslutad";
    });
    ocrStatus.textContent = "Skärm vald";
  } catch {
    ocrStatus.textContent = "Skärmdelning avbröts";
  }
});

bossProfileSelect.addEventListener("change", () => {
  applyBossProfile(bossProfileSelect.value);
});

saveBossProfileBtn.addEventListener("click", saveCurrentBossProfile);
deleteBossProfileBtn.addEventListener("click", deleteCurrentBossProfile);

scanBtn.addEventListener("click", scanDamageFromScreen);

liveOcrBtn.addEventListener("click", () => {
  if (liveOcrRunning) {
    liveOcrRunning = false;
    window.clearTimeout(liveOcrTimer);
    liveOcrBtn.textContent = "Live DPS";
    ocrStatus.textContent = "Live stoppad";
    return;
  }

  if (!screenStream) {
    ocrStatus.textContent = "Välj skärm först";
    return;
  }

  resetLiveReadout("Live startad");
  liveOcrRunning = true;
  liveOcrBtn.textContent = "Stoppa live";
  liveOcrTick();
});

resetLiveBtn.addEventListener("click", () => {
  resetLiveReadout();
});

previewWrap.addEventListener("pointerdown", (event) => {
  roiDragStart = event;
  previewWrap.setPointerCapture(event.pointerId);
  setRoiFromDrag(event, event);
});

previewWrap.addEventListener("pointermove", (event) => {
  if (!roiDragStart) return;
  setRoiFromDrag(roiDragStart, event);
});

previewWrap.addEventListener("pointerup", (event) => {
  if (!roiDragStart) return;
  setRoiFromDrag(roiDragStart, event);
  roiDragStart = null;
  previewWrap.releasePointerCapture(event.pointerId);
  ocrStatus.textContent = "Läsruta uppdaterad";
});

[bossInput, loadoutInput, bossHpInput].forEach((input) => {
  input.addEventListener("input", saveState);
  input.addEventListener("input", render);
});

loadState();
loadRuns();
renderRuns();
loadProfiles();
renderProfiles();
updateRoiBox();
renderTimer();
render();
