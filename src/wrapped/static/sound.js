// Unified Tactical Toast Bus & Local Web Audio Sound Engine (opt-in only, zero external files).

let feedbackTimer;

export function notify(message, tone = "info") {
  const toast = document.querySelector("#feedback");
  if (!toast || !message) return;
  clearTimeout(feedbackTimer);
  toast.dataset.tone = tone;
  toast.textContent = message;
  toast.classList.add("shown");
  feedbackTimer = setTimeout(() => toast.classList.remove("shown"), 2400);
}

const scale = [220.0, 246.94, 261.63, 293.66, 329.63, 392.0, 440.0, 493.88, 523.25, 659.25, 783.99];
const chapterSignatures = [
  { notes: [0, 4, 6], sub: 82.41, bright: 1500, bedRoot: 55.0, bedCut: 195 },       // 01 Cover
  { notes: [4, 6, 9], sub: 98.0, bright: 2400, bedRoot: 55.0, bedCut: 230 },        // 02 Agent
  { notes: [2, 5, 8], sub: 87.31, bright: 1950, bedRoot: 49.0, bedCut: 215 },       // 03 Map
  { notes: [1, 5, 7, 9], sub: 73.42, bright: 1450, bedRoot: 55.0, bedCut: 180 },    // 04 Prime Time
  { notes: [0, 5, 6, 10], sub: 110.0, bright: 2700, bedRoot: 65.41, bedCut: 295 },  // 05 Volume (Alabaster)
  { notes: [6, 8, 9, 10], sub: 92.5, bright: 3200, bedRoot: 55.0, bedCut: 255 },    // 06 KDA Combat
  { notes: [4, 5, 8], sub: 82.41, bright: 2150, bedRoot: 49.0, bedCut: 225 },       // 07 Matrix
  { notes: [0, 4, 6, 9, 10], sub: 65.41, bright: 2850, bedRoot: 55.0, bedCut: 250 },// 08 Finale
];

const toggle = document.querySelector("#sound-toggle");
const coverToggle = document.querySelector("#cover-audio");
const volume = document.querySelector("#volume");
const output = document.querySelector("#volume-level");

let ctx;
let master;
let compressor;
let noiseBuffer;
let bedGain;
let bedOscA;
let bedOscB;
let bedFilter;
let bedActive = false;
let enabled = false;
let lastCue = -1;
let lastTick = -1;

export function isAudioEnabled() {
  return enabled;
}

function createNoiseBuffer(audioCtx) {
  const len = Math.ceil(audioCtx.sampleRate * 0.65);
  const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.08 * white) / 1.08;
    data[i] = white * 0.65 + last * 1.4;
  }
  return buf;
}

function initAmbientBed() {
  if (!ctx || bedGain) return;
  bedGain = ctx.createGain();
  bedGain.gain.value = 0;

  bedFilter = ctx.createBiquadFilter();
  bedFilter.type = "lowpass";
  bedFilter.frequency.value = 210;
  bedFilter.Q.value = 1.5;

  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.type = "sine";
  lfo.frequency.value = 0.13;
  lfoGain.gain.value = 55;
  lfo.connect(lfoGain).connect(bedFilter.frequency);
  lfo.start();

  bedOscA = ctx.createOscillator();
  bedOscA.type = "triangle";
  bedOscA.frequency.value = 55.0;

  bedOscB = ctx.createOscillator();
  bedOscB.type = "sine";
  bedOscB.frequency.value = 82.41;

  const mixA = ctx.createGain();
  mixA.gain.value = 0.55;
  const mixB = ctx.createGain();
  mixB.gain.value = 0.45;

  bedOscA.connect(mixA).connect(bedFilter);
  bedOscB.connect(mixB).connect(bedFilter);
  bedFilter.connect(bedGain).connect(compressor);

  bedOscA.start();
  bedOscB.start();
}

function syncBed() {
  if (!ctx || !bedGain) return;
  const target = enabled && bedActive && !document.hidden ? 0.09 : 0;
  bedGain.gain.setTargetAtTime(target, ctx.currentTime, 0.32);
}

export function setAmbientActive(active) {
  const next = Boolean(active);
  if (bedActive === next) return;
  bedActive = next;
  syncBed();
}

export function setAmbientChapter(index) {
  if (!ctx || !bedOscA || !bedOscB || !bedFilter) return;
  const sig = chapterSignatures[index] || chapterSignatures[0];
  const now = ctx.currentTime;
  bedOscA.frequency.setTargetAtTime(sig.bedRoot, now, 0.45);
  bedOscB.frequency.setTargetAtTime(sig.bedRoot * 1.498, now, 0.45);
  bedFilter.frequency.setTargetAtTime(sig.bedCut, now, 0.45);
}

function applyGain() {
  if (master && ctx) {
    const level = enabled ? Number(volume.value) / 100 : 0;
    master.gain.setTargetAtTime(level, ctx.currentTime, 0.015);
  }
}

function updateControls() {
  toggle.setAttribute("aria-pressed", String(enabled));
  toggle.title = enabled ? "ปิดเสียงเอฟเฟกต์" : "เปิดเสียงเอฟเฟกต์";
  coverToggle.setAttribute("aria-pressed", String(enabled));
  coverToggle.querySelector("strong").textContent = enabled ? "ปิดเสียง" : "เปิดเสียง";
  if (!enabled) volume.value = 0;
  else if (Number(volume.value) === 0) volume.value = volume.defaultValue;
  output.value = enabled ? volume.value + "%" : "ปิด";
  applyGain();
  syncBed();
}

async function setAudio(on) {
  try {
    if (on && !ctx) {
      ctx = new AudioContext();
      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.16;

      master = ctx.createGain();
      master.gain.value = 0;
      compressor.connect(master).connect(ctx.destination);
      noiseBuffer = createNoiseBuffer(ctx);
      initAmbientBed();
    }
    enabled = on;
    updateControls();
    if (on && ctx.state !== "running") await ctx.resume();
  } catch {
    enabled = false;
    updateControls();
    output.value = "เปิดเสียงไม่ได้";
    toggle.title = "ลองเปิดเสียงอีกครั้ง";
    return false;
  }
}

function tone(hz, start, length, level, type = "sine", endHz = hz) {
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(hz, start);
  if (endHz !== hz) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endHz), start + length);
  }
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.linearRampToValueAtTime(level, start + 0.006);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(amp).connect(compressor);
  osc.start(start);
  osc.stop(start + length + 0.02);
}

function metallicPing(hz, at, duration = 0.42, gain = 0.085) {
  tone(hz, at, duration, gain, "triangle");
  tone(hz * 2.003, at, duration * 0.48, gain * 0.28, "sine");
  tone(hz * 3.0, at, duration * 0.16, gain * 0.1, "sine");
}

function tacticalWhoosh(at, reverse, brightHz = 2000) {
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  source.buffer = noiseBuffer;
  filter.type = "bandpass";
  filter.Q.value = 2.1;
  filter.frequency.setValueAtTime(reverse ? brightHz : 260, at);
  filter.frequency.exponentialRampToValueAtTime(reverse ? 260 : brightHz, at + 0.26);
  amp.gain.setValueAtTime(0.0001, at);
  amp.gain.linearRampToValueAtTime(0.14, at + 0.07);
  amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.32);
  source.connect(filter).connect(amp).connect(compressor);
  source.start(at);
  source.stop(at + 0.36);
}

function mechanicalClick(at, pitch = 1100, gain = 0.09) {
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const amp = ctx.createGain();
  source.buffer = noiseBuffer;
  filter.type = "highpass";
  filter.frequency.value = pitch;
  amp.gain.setValueAtTime(0.0001, at);
  amp.gain.linearRampToValueAtTime(gain, at + 0.002);
  amp.gain.exponentialRampToValueAtTime(0.0001, at + 0.03);
  source.connect(filter).connect(amp).connect(compressor);
  source.start(at);
  source.stop(at + 0.04);
}

export function chapterSound(index, direction) {
  setAmbientChapter(index);
  if (!enabled || !ctx || ctx.state !== "running" || ctx.currentTime - lastCue < 0.1) return;
  const now = ctx.currentTime;
  lastCue = now;
  const sig = chapterSignatures[index] || chapterSignatures[0];

  tacticalWhoosh(now, direction < 0, sig.bright);
  mechanicalClick(now + 0.02, 1600, 0.07);
  tone(sig.sub * 1.8, now + 0.06, 0.34, 0.16, "sine", sig.sub * 0.65);

  const seq = direction < 0 ? sig.notes.slice(0, 2).reverse() : sig.notes;
  seq.forEach((pitchIdx, i) => {
    const isLast = i === seq.length - 1;
    metallicPing(
      scale[pitchIdx % scale.length],
      now + 0.11 + i * 0.068,
      isLast ? 0.72 : 0.32,
      isLast ? 0.09 : 0.065
    );
  });
}

export function tick(index = 0) {
  if (!enabled || !ctx || ctx.state !== "running" || ctx.currentTime - lastTick < 0.045) return;
  const now = ctx.currentTime;
  lastTick = now;
  mechanicalClick(now, 1850 + (index % 5) * 140, 0.052);
  const hz = scale[index % scale.length] * 1.5;
  tone(hz, now + 0.004, 0.09, 0.055, "triangle", hz * 1.015);
}

// Data-driven sonification for histograms and 24h polar radar:
// 0 matches plays a dry low detent; higher ratios climb monotonically; peak bars shimmer.
export function dataTick(ratio = 0, isPeak = false) {
  if (!enabled || !ctx || ctx.state !== "running" || ctx.currentTime - lastTick < 0.04) return;
  const now = ctx.currentTime;
  lastTick = now;

  if (ratio <= 0) {
    mechanicalClick(now, 950, 0.038);
    tone(145, now, 0.065, 0.05, "sine", 95);
    return;
  }

  const clamped = Math.max(0, Math.min(1, ratio));
  const idx = Math.min(scale.length - 1, Math.round(clamped * (scale.length - 1)));
  const hz = scale[idx] * 1.25;
  mechanicalClick(now, 1700 + idx * 90, 0.05);
  tone(hz, now + 0.003, isPeak ? 0.24 : 0.11, isPeak ? 0.075 : 0.055, "triangle");
  if (isPeak) {
    tone(hz * 1.5, now + 0.032, 0.28, 0.045, "sine");
  }
}

export function confirmSound() {
  if (!enabled || !ctx || ctx.state !== "running") return;
  const now = ctx.currentTime;
  mechanicalClick(now, 1400, 0.08);
  tone(110, now, 0.22, 0.13, "sine", 55);
  metallicPing(scale[6], now + 0.02, 0.34, 0.085);
  metallicPing(scale[9], now + 0.09, 0.68, 0.095);
}

updateControls();
toggle.hidden = coverToggle.hidden = !window.AudioContext;
volume.closest(".volume-control").hidden = !window.AudioContext;

async function toggleSound() {
  if (await setAudio(!enabled) === false) return notify("เปิดเสียงไม่ได้ ลองใหม่อีกครั้ง", "warn");
  notify(enabled ? "เปิดเสียงเอฟเฟกต์ · " + volume.value + "%" : "ปิดเสียงเอฟเฟกต์แล้ว", enabled ? "accent" : "info");
  if (enabled) confirmSound();
}

toggle.addEventListener("click", toggleSound);
coverToggle.addEventListener("click", toggleSound);
volume.addEventListener("input", async () => {
  const val = volume.valueAsNumber;
  if (val > 0) {
    volume.defaultValue = volume.value;
    if (!enabled) {
      await setAudio(true);
    } else {
      output.value = volume.value + "%";
      applyGain();
    }
  } else if (enabled) {
    await setAudio(false);
  }
});
volume.addEventListener("change", () => { if (enabled) confirmSound(); });
document.addEventListener("visibilitychange", () => {
  if (!ctx || !enabled) return;
  if (document.hidden) {
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.015);
    syncBed();
  } else {
    updateControls();
  }
});
