// Lightweight 60fps Tactical HUD & Kinetic Particle Canvas + Race-Free Numeric Roll-up.
// Automatically suspends on document.hidden, open modal dialogs, or prefers-reduced-motion.

const motion = matchMedia("(prefers-reduced-motion: reduce)");
const finePointer = matchMedia("(hover: hover) and (pointer: fine)");

function hexToRgba(hex, alpha) {
  const clean = (hex || "#ff4655").trim().replace("#", "");
  const full = clean.length === 3
    ? clean.split("").map(c => c + c).join("")
    : clean.padEnd(6, "0").slice(0, 6);
  const num = parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

export function installVfx(stage) {
  const canvas = document.createElement("canvas");
  canvas.className = "stage-vfx";
  canvas.setAttribute("aria-hidden", "true");
  stage.append(canvas);
  const ctx = canvas.getContext("2d");

  let width = 0;
  let height = 0;
  let dpr = 1;
  let raf = 0;
  let accent = "#ff4655";
  let isLightSlide = false;
  let pointer = null;

  const ambient = Array.from({ length: 22 }, () => ({
    x: Math.random(),
    y: Math.random(),
    vx: (Math.random() - 0.5) * 0.00022,
    vy: -(0.0001 + Math.random() * 0.00028),
    size: 1.2 + Math.random() * 1.9,
    alpha: 0.14 + Math.random() * 0.32,
    diamond: Math.random() > 0.55,
  }));

  let sparks = [];
  let flash = 0;
  let flashDir = 1;

  function resize() {
    const rect = stage.getBoundingClientRect();
    width = Math.max(1, Math.round(rect.width));
    height = Math.max(1, Math.round(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  const ro = new ResizeObserver(resize);
  ro.observe(stage);
  resize();

  if (finePointer.matches) {
    stage.addEventListener("pointermove", event => {
      const rect = stage.getBoundingClientRect();
      pointer = {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      };
      start();
    }, { passive: true });
    stage.addEventListener("pointerleave", () => { pointer = null; });
  }

  function drawFrame() {
    raf = 0;
    if (motion.matches || document.hidden) {
      ctx.clearRect(0, 0, width, height);
      return;
    }

    ctx.clearRect(0, 0, width, height);

    // 1. Ambient tactical particles
    const particleColor = isLightSlide ? "#0f1923" : accent;
    for (const p of ambient) {
      p.x += p.vx;
      p.y += p.vy;
      if (p.y < -0.04) { p.y = 1.04; p.x = Math.random(); }
      if (p.x < -0.04) p.x = 1.04;
      if (p.x > 1.04) p.x = -0.04;

      const px = p.x * width;
      const py = p.y * height;
      ctx.fillStyle = hexToRgba(particleColor, isLightSlide ? p.alpha * 0.42 : p.alpha);
      if (p.diamond) {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        ctx.restore();
      } else {
        ctx.fillRect(px, py, p.size * 1.4, p.size * 0.7);
      }
    }

    // 2. Kinetic transition slash flare + directional sparks
    if (flash > 0.01) {
      const progress = 1 - flash;
      const xPos = flashDir > 0
        ? width * (1.08 - progress * 1.18)
        : width * (-0.08 + progress * 1.18);
      ctx.save();
      ctx.strokeStyle = hexToRgba(accent, flash * 0.7);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(xPos + 60, 0);
      ctx.lineTo(xPos - 60, height);
      ctx.stroke();

      ctx.strokeStyle = hexToRgba(isLightSlide ? "#0f1923" : "#ece8e1", flash * 0.25);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(xPos + 82, 0);
      ctx.lineTo(xPos - 38, height);
      ctx.stroke();
      ctx.restore();
      flash *= 0.86;
    } else {
      flash = 0;
    }

    if (sparks.length) {
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vx *= 0.93;
        s.vy *= 0.93;
        s.life -= 0.034;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.strokeStyle = hexToRgba(s.color, s.life * 0.85);
        ctx.lineWidth = s.width;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - s.vx * 2.1, s.y - s.vy * 2.1);
        ctx.stroke();
      }
    }

    // 3. Subtle desktop tactical reticle (bottom-right telemetry, non-colliding)
    if (pointer && width >= 760 && !document.querySelector("dialog[open]")) {
      const { x, y } = pointer;
      const hudInk = isLightSlide ? "rgba(15,25,35,0.2)" : "rgba(236,232,225,0.16)";
      const accentTick = hexToRgba(accent, isLightSlide ? 0.52 : 0.44);
      ctx.save();
      ctx.strokeStyle = hudInk;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x - 13, y); ctx.lineTo(x - 5, y);
      ctx.moveTo(x + 5, y); ctx.lineTo(x + 13, y);
      ctx.moveTo(x, y - 13); ctx.lineTo(x, y - 5);
      ctx.moveTo(x, y + 5); ctx.lineTo(x, y + 13);
      ctx.stroke();

      ctx.fillStyle = accentTick;
      ctx.fillRect(x - 1, y - 1, 2, 2);

      const nx = String(Math.round((x / width) * 999)).padStart(3, "0");
      const ny = String(Math.round((y / height) * 999)).padStart(3, "0");
      ctx.font = '600 9.5px "IBM Plex Sans", monospace';
      ctx.fillStyle = hudInk;
      ctx.textAlign = "right";
      ctx.fillText(`LOC ${nx}:${ny}`, width - 18, height - 14);
      ctx.restore();
    }

    raf = requestAnimationFrame(drawFrame);
  }

  function start() {
    if (!raf && !motion.matches && !document.hidden) {
      raf = requestAnimationFrame(drawFrame);
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else {
      start();
    }
  });
  motion.addEventListener("change", () => {
    if (motion.matches && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
      ctx.clearRect(0, 0, width, height);
    } else {
      start();
    }
  });

  start();

  return {
    setTheme(nextAccent, light = false) {
      accent = nextAccent || "#ff4655";
      isLightSlide = Boolean(light);
    },
    triggerBurst(direction = 1, burstAccent) {
      if (motion.matches || document.hidden) return;
      const color = burstAccent || accent;
      flash = 1;
      flashDir = direction >= 0 ? 1 : -1;
      const originX = flashDir > 0 ? width * 0.78 : width * 0.22;
      for (let i = 0; i < 15; i++) {
        sparks.push({
          x: originX + (Math.random() - 0.5) * width * 0.2,
          y: Math.random() * height,
          vx: -flashDir * (6 + Math.random() * 13),
          vy: (Math.random() - 0.5) * 3.2,
          width: 1 + Math.random() * 1.3,
          life: 0.72 + Math.random() * 0.34,
          color: i % 3 === 0 ? (isLightSlide ? "#0f1923" : "#ece8e1") : color,
        });
      }
      start();
    },
  };
}

// Race-free stat storage & roll-up animation: canonical string is always stored in dataset.rawValue.
const activeRollups = new WeakMap();
let pendingRollTimers = [];

export function cancelRollups(root = document) {
  for (const timerId of pendingRollTimers) clearTimeout(timerId);
  pendingRollTimers = [];
  for (const el of root.querySelectorAll("[data-raw-value]")) {
    const prev = activeRollups.get(el);
    if (prev) {
      cancelAnimationFrame(prev);
      activeRollups.delete(el);
    }
    el.textContent = el.dataset.rawValue;
  }
}

export function setStatValue(element, value) {
  if (!element) return;
  const prev = activeRollups.get(element);
  if (prev) {
    cancelAnimationFrame(prev);
    activeRollups.delete(element);
  }
  const str = String(value ?? "—");
  element.dataset.rawValue = str;
  element.textContent = str;
}

export function scheduleSlideRollups(slide) {
  cancelRollups();
  if (motion.matches || !slide) return;
  const targets = slide.querySelectorAll(
    "#agent-story-count, #agent-story-share, #agent-wins, #top-map-count, #map-share, #map-wins, #stat-matches, #stat-days, #stat-hours, #stat-win-rate, #stat-kda, #stat-kills, #stat-deaths, #stat-assists"
  );
  targets.forEach((el, i) => {
    const id = setTimeout(() => rollNumber(el, 410 + i * 45), 140 + i * 32);
    pendingRollTimers.push(id);
  });
}

export function rollNumber(element, duration = 450) {
  if (!element || motion.matches) return;
  const canonical = (element.dataset.rawValue ?? element.textContent ?? "").trim();
  element.dataset.rawValue = canonical;
  const match = canonical.match(/^([^0-9-]*)(-?[0-9][0-9,]*(?:\.[0-9]+)?)(.*)$/);
  if (!match) {
    element.textContent = canonical;
    return;
  }

  const [, prefix, numStr, suffix] = match;
  const target = parseFloat(numStr.replace(/,/g, ""));
  if (!Number.isFinite(target)) {
    element.textContent = canonical;
    return;
  }

  const decimals = numStr.includes(".") ? numStr.split(".")[1].length : 0;
  const useCommas = numStr.includes(",");

  const prev = activeRollups.get(element);
  if (prev) cancelAnimationFrame(prev);

  const startedAt = performance.now();
  function step(now) {
    const t = Math.min(1, (now - startedAt) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    const current = target * eased;
    const formatted = useCommas
      ? current.toLocaleString("en-US", {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        })
      : current.toFixed(decimals);
    element.textContent = prefix + formatted + suffix;
    if (t < 1) {
      activeRollups.set(element, requestAnimationFrame(step));
    } else {
      element.textContent = canonical;
      activeRollups.delete(element);
    }
  }
  activeRollups.set(element, requestAnimationFrame(step));
}
