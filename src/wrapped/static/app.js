import {
  chapterSound,
  tick,
  dataTick,
  confirmSound,
  setAmbientActive,
  setAmbientChapter,
  isAudioEnabled,
  notify,
} from "./sound.js";
import {installPlayer, paintChapter, chapterArt, showHours} from "./player.js?v=protocol-9";
import {installVfx, setStatValue, scheduleSlideRollups, cancelRollups, rollNumber} from "./vfx.js";

const $ = (selector) => document.querySelector(selector);
const storyViewport = $("#story-viewport");
const slides = [...document.querySelectorAll(".story-slide")];
const profileDialog = $("#profile-dialog");
const consentDialog = $("#consent-dialog");
const nextButton = $("#next-slide");
const previousButton = $("#previous-slide");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const vfx = installVfx(storyViewport);

let currentSummary = null;
let activeSlide = 0;
let touchStart = null;
let transitions = [];
let speed = 1;
let audioHintShown = false;
let initialLoadDone = false;

function setText(selector, value) {
  const el = $(selector);
  if (el) el.textContent = value ?? "—";
}

function setStat(selector, value) {
  const el = $(selector);
  if (el) setStatValue(el, value);
}

function showError(message) {
  const output = profileDialog.open ? $("#profile-error") : $("#error-message");
  (output.querySelector("span") || output).textContent = message;
  output.hidden = false;
}

function dateRange({from, to}) {
  const date = new Intl.DateTimeFormat("th-TH-u-ca-gregory", {
    day: "numeric", month: "short", year: "numeric",
  });
  return from && to ? [from, to].map(d => date.format(new Date(d + "T00:00:00"))).join(" – ") : "ไม่ทราบช่วงข้อมูล";
}

installPlayer(slides, () => pause(), setActiveSlide, rate => {
  speed = rate;
  paintProgress();
});
$("#retry").onclick = () => location.reload();

const segments = slides.map((slide, index) => {
  const button = document.createElement("button");
  const fill = document.createElement("i");
  button.append(fill);
  button.dataset.title = slide.dataset.title;
  button.title = slide.dataset.title;
  button.setAttribute("aria-label", `สไลด์ ${index + 1} · ${slide.dataset.title}`);
  button.addEventListener("click", () => setActiveSlide(index));
  $("#story-progress").append(button);
  return button;
});

const playback = $("#playback");
const lastIndex = slides.length - 1;
let playing = false;
let timer = null;
let rotationTimers = [];
let elapsed = 0;
let started = 0;

function clearRotationTimers() {
  for (const id of rotationTimers) clearTimeout(id);
  rotationTimers = [];
}

function paintPlayback() {
  const title = playing ? "หยุดชั่วคราว" : elapsed > 0 ? "เล่นต่อ" : "เล่นอัตโนมัติ";
  playback.setAttribute("aria-label", title);
  playback.title = title;
  playback.querySelector("use").setAttribute("href", playing ? "#pause" : "#play");
}

let progress = null;
function paintProgress() {
  progress?.cancel();
  progress = null;
  if ((!playing && !elapsed) || motion.matches) return;
  const duration = activeSlide === 6 ? 14000 : 8500;
  const fill = segments[activeSlide].firstElementChild;
  progress = fill.animate([{transform: "scaleX(0)"}, {transform: "scaleX(1)"}],
    {duration, fill: "both"});
  progress.currentTime = Math.min(elapsed, duration);
  progress.playbackRate = speed;
  if (!playing) progress.pause();
}

function scheduleRotationChoreography() {
  clearRotationTimers();
  if (!playing || activeSlide !== 6 || motion.matches) return;
  [1, 2].forEach((tabIndex, stepIdx) => {
    const triggerAt = 4650 * (stepIdx + 1);
    if (elapsed >= triggerAt) return;
    const waitMs = (triggerAt - elapsed) / speed;
    const id = setTimeout(() => {
      if (!playing || activeSlide !== 6) return;
      showRanking(tabIndex);
      tick(tabIndex + 3);
      emphasize($(".mix-hero"));
    }, waitMs);
    rotationTimers.push(id);
  });
}

function pause({keepAmbient = false} = {}) {
  clearRotationTimers();
  if (!playing) {
    if (!keepAmbient) setAmbientActive(false);
    return;
  }
  playing = false;
  elapsed += (performance.now() - started) * speed;
  clearTimeout(timer);
  progress?.pause();
  if (!keepAmbient) setAmbientActive(false);
  paintPlayback();
}

function play() {
  if (playing || !currentSummary || document.hidden || motion.matches) return;
  if (!audioHintShown && !isAudioEnabled()) {
    audioHintShown = true;
    notify("เสียงเอฟเฟกต์ปิดอยู่ · กดไอคอนคลื่นเสียงด้านบนเพื่อเปิดเสียง");
  }
  if (activeSlide === 0 || activeSlide === lastIndex) setActiveSlide(1);
  playing = true;
  setAmbientActive(true);
  setAmbientChapter(activeSlide);
  const duration = activeSlide === 6 ? 14000 : 8500;
  started = performance.now();
  paintProgress();
  scheduleRotationChoreography();
  timer = setTimeout(() => {
    if (!playing) return;
    const nextIdx = activeSlide + 1;
    setActiveSlide(nextIdx);
    if (nextIdx === lastIndex) {
      notify("สรุปครบทั้งปีแล้ว · บันทึกหรือแชร์การ์ดของคุณได้เลย", "accent");
    }
  }, Math.max(0, duration - elapsed) / speed);
  paintPlayback();
}

playback.hidden = motion.matches;
playback.addEventListener("click", () => playing ? pause() : play());
motion.addEventListener("change", () => {
  pause();
  cancelRollups();
  playback.hidden = motion.matches;
  progress?.cancel();
  elapsed = 0;
  transitions.forEach(animation => animation.cancel());
  storyViewport.querySelectorAll(".veil, .veil-blade").forEach(el => el.remove());
  slides.forEach((slide, i) => { slide.hidden = i !== activeSlide; });
  if (motion.matches) notify("เปิดโหมดลดการเคลื่อนไหว · เลื่อนดูสไลด์ด้วยตัวเอง");
});
document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
storyViewport.addEventListener("focusin", event => {
  if (event.target.closest(".picks,.map-reel,.plot,.ranking,.switcher,#open-clock")) pause();
});

// True 3-layer kinetic wipe: blade (z:1) -> obsidian veil (z:1) -> incoming slide (z:2)
function revealPanel(current, previous, direction) {
  const opening = current === slides[1] && previous === slides[0];
  const forward = direction > 0;
  const accent = getComputedStyle(current).getPropertyValue("--accent").trim() || "#ff4655";
  vfx.triggerBurst(direction, accent);

  const startPoly = forward
    ? "116% 0, 116% 0, 100% 100%, 100% 100%"
    : "0 0, 0 0, -16% 100%, -16% 100%";
  const fullPoly = "0 0, 116% 0, 100% 100%, -16% 100%";
  const masks = opening
    ? ["polygon(50% 50%, 50% 50%, 50% 50%, 50% 50%)", "polygon(-18% -18%, 118% -18%, 118% 118%, -18% 118%)"]
    : [`polygon(${startPoly})`, `polygon(${fullPoly})`];

  const duration = opening ? 540 : 450;
  const slashEase = "cubic-bezier(.72, 0, .14, 1)";
  const settleEase = "cubic-bezier(.16, 1, .3, 1)";
  const animate = (element, frames, options) => {
    const anim = element.animate(frames, {easing: settleEase, fill: "backwards", ...options});
    transitions.push(anim);
    return anim;
  };
  const frames = masks.map(clipPath => ({clipPath}));

  const blade = document.createElement("div");
  blade.className = "veil-blade";
  previous.after(blade);
  const bladeAnim = animate(blade, frames, {duration: duration - 40, easing: slashEase});
  bladeAnim.oncancel = bladeAnim.onfinish = () => blade.remove();

  const veil = document.createElement("div");
  veil.className = "veil";
  blade.after(veil);
  const veilAnim = animate(veil, frames, {duration: duration - 16, delay: 24, easing: slashEase});
  veilAnim.oncancel = veilAnim.onfinish = () => veil.remove();

  const reveal = animate(current, frames, {duration, delay: 56, easing: slashEase});
  reveal.onfinish = () => {
    if (current === slides[activeSlide]) previous.hidden = true;
  };

  animate(previous.querySelector(".content"), [
    {opacity: 1, translate: "0 0"},
    {opacity: 0, translate: (-28 * direction) + "px 0"}
  ], {duration: duration * 0.78});

  const extra = current.querySelector(".record, #card-preview, #open-clock, .rank-stamp");
  if (extra) {
    animate(extra, [
      {opacity: 0, translate: (18 * direction) + "px 16px"},
      {opacity: 1, translate: "0 0"}
    ], {duration: 460, delay: 210});
  }

  const content = current.querySelector(".content");
  [...content.children].forEach((part, i) => {
    const heading = part.matches("h1, h2");
    const start = {opacity: 0, translate: "0 " + (heading ? 28 : 14) * direction + "px"};
    const end = {opacity: 1, translate: "0 0"};
    if (heading) {
      start.clipPath = "inset(-10% -10% 100% -10%)";
      end.clipPath = "inset(-10% -10% -10% -10%)";
    }
    animate(part, [start, end], {
      duration: heading ? 480 : 380,
      delay: (opening ? 220 : 145) + i * 42
    });
  });

  const details = current.querySelectorAll(".stats > div, .map-reel button, .picks button");
  [...details].slice(0, 12).forEach((detail, i) => animate(detail, [
    {opacity: 0, translate: "0 10px"},
    {opacity: 1, translate: "0 0"}
  ], {duration: 320, delay: 255 + 26 * i}));
}

function setActiveSlide(index, animate = true) {
  if (index < 0 || index >= slides.length || (!currentSummary && index !== 0)) return;
  if (animate && activeSlide === index) return;
  const resume = playing && animate && index > 0 && index < lastIndex;
  pause({keepAmbient: resume});
  cancelRollups();
  progress?.cancel();
  elapsed = 0;
  const previous = slides[activeSlide];
  const current = slides[index];
  const direction = Math.sign(index - activeSlide);
  const moving = animate && direction && !motion.matches && current.animate;
  transitions.forEach(animation => animation.cancel());
  storyViewport.querySelectorAll(".veil, .veil-blade").forEach(el => el.remove());
  transitions = [];
  if (previous.contains(document.activeElement) && direction) storyViewport.focus({preventScroll: true});
  if (index === 1 && activeSlide !== 1) {
    selectAgent(0);
    $(".picks").scrollLeft = 0;
  }
  if (index === 2 && index !== activeSlide) {
    selectMap(0);
    $(".map-reel").scrollLeft = 0;
  }
  if (index === 6 && index !== activeSlide) {
    showRanking(0);
  }
  activeSlide = index;
  slides.forEach((slide, i) => {
    const active = slide === current;
    slide.hidden = !active && !(moving && slide === previous);
    slide.inert = !active;
    slide.classList.toggle("is-active", active);
    segments[i].disabled = !currentSummary;
    segments[i].classList.toggle("complete", i < index);
    if (active) segments[i].setAttribute("aria-current", "step");
    else segments[i].removeAttribute("aria-current");
  });
  const label = `${index + 1} จาก ${slides.length} · ${current.dataset.title}`;
  storyViewport.setAttribute("aria-label", label);
  $("#slide-count").innerHTML = String(index + 1).padStart(2, "0") + " <span>/ " + String(slides.length).padStart(2, "0") + "</span>";
  $("#slide-count").setAttribute("aria-label", label);
  const last = index === slides.length - 1;
  previousButton.disabled = index === 0;
  nextButton.disabled = !currentSummary;
  nextButton.setAttribute("aria-label", last ? "ดูอีกครั้ง" : "สไลด์ถัดไป");
  nextButton.querySelector("use").setAttribute("href", last ? "#replay" : "#arrow");
  paintChapter(current, index);

  const chapterAccent = getComputedStyle(current).getPropertyValue("--accent").trim() || "#ff4655";
  vfx.setTheme(chapterAccent, current.classList.contains("is-light"));

  if (direction && animate) chapterSound(index, direction);
  if (moving) {
    revealPanel(current, previous, direction);
    scheduleSlideRollups(current);
  }
  if (resume) play();
  else paintPlayback();
}

function advanceSlide() {
  if (activeSlide === lastIndex) {
    setActiveSlide(0);
    return;
  }
  setActiveSlide(activeSlide + 1);
}

const mapArt = new Set(["ascent", "lotus", "bind", "haven", "sunset", "split", "drift"]);
function mapUrl(name) {
  const slug = name.toLowerCase();
  return mapArt.has(slug) ? "/static/art/maps/" + slug + ".jpg" : "/static/art/mark.svg";
}

function percent(value) {
  return value == null ? "—" : value + "%";
}

function formatKda(results) {
  if (results.kda_ratio != null) return results.kda_ratio.toFixed(2);
  if (results.completed_matches > 0 && results.deaths === 0) return "PERFECT";
  return "—";
}

function revealSelection(img) {
  if (motion.matches || !img.animate) return;
  img.animate([{opacity: .55}, {opacity: 1}], {duration: 320, easing: "ease-out"});
}

function emphasize(element) {
  if (motion.matches || !element?.animate) return;
  element.animate([{opacity: .4, translate: "0 6px"}, {opacity: 1, translate: "0 0"}],
    {duration: 240, easing: "cubic-bezier(.16, 1, .3, 1)"});
}

function pressOnly(group, active) {
  [...group.children].forEach((item, i) => item.setAttribute("aria-pressed", String(i === active)));
}

const pillSizer = new ResizeObserver(entries => {
  for (const {target} of entries) {
    if (target.clientWidth) positionPill(target);
  }
});

function positionPill(group) {
  const selected = group.querySelector('[aria-pressed="true"]');
  if (!selected?.offsetWidth) return;
  group.classList.add("sliding");
  group.style.setProperty("--offset", selected.offsetLeft + "px");
  group.style.setProperty("--pill", selected.offsetWidth + "px");
}

function switcher(selector, target, select) {
  const group = $(selector);
  pillSizer.observe(group);
  const activate = index => {
    pressOnly(group, index);
    positionPill(group);
    select(index);
  };
  [...group.children].forEach((button, index) => button.addEventListener("click", () => {
    pause();
    activate(index);
    tick(index + 2);
    emphasize($(target));
  }));
  return activate;
}

function selectMap(index, animateNums = false) {
  const maps = currentSummary.breakdowns.maps;
  const row = maps[index];
  if (!row) return;
  const rank = maps.findIndex(item => item.matches === row.matches) + 1;
  const tied = maps.filter(item => item.matches === row.matches).length > 1;
  setText("#map-rank", rank === 1 && !tied ? "แผนที่ที่เจอบ่อยที่สุด" : "เจอบ่อยเป็นอันดับ " + rank + (tied ? " ร่วม" : ""));
  setText("#top-map", row.name);
  setStat("#top-map-count", row.matches);
  setStat("#map-share", percent(row.share_pct));
  setStat("#map-wins", percent(row.win_rate_pct));
  if (animateNums) {
    ["#top-map-count", "#map-share", "#map-wins"].forEach(sel => rollNumber($(sel), 320));
  }
  $(".landscape").src = mapUrl(row.name);
  pressOnly($(".map-reel"), index);
}

function renderMaps(maps) {
  const reel = $(".map-reel");
  reel.replaceChildren(...maps.map((row, index) => {
    const button = document.createElement("button");
    const img = new Image();
    img.alt = "";
    img.src = mapUrl(row.name);
    img.loading = "lazy";
    button.append(img, row.name);
    button.addEventListener("click", () => {
      pause();
      selectMap(index, true);
      tick(index + 1);
      revealSelection($(".landscape"));
      emphasize($("#top-map"));
      emphasize($(".slide-home .stats"));
    });
    return button;
  }));
  selectMap(0);
}

function histogram(id, counts, labels, names) {
  const group = $("#" + id + "-chart");
  const maxVal = Math.max(...counts);
  const peak = Math.max(1, maxVal);
  const peakLabel = counts.filter(n => n === maxVal).length > 1 ? "สูงสุดร่วม" : "สูงสุด";
  function choose(index) {
    pressOnly(group, index);
    const count = counts[index];
    const isPeak = maxVal > 0 && count === maxVal;
    const summary = names[index] + " · " + count + " แมตช์" + (isPeak ? " · " + peakLabel : "");
    setText(id === "week" ? "#weekday-readout" : "#month-readout", summary);
    return {count, isPeak};
  }
  group.replaceChildren(...counts.map((count, index) => {
    const button = document.createElement("button");
    button.setAttribute("aria-label", names[index] + " " + count + " แมตช์");
    const bar = document.createElement("span");
    bar.style.setProperty("--height", count / peak * 100 + "%");
    bar.style.setProperty("--order", index);
    button.append(bar, labels[index]);
    button.addEventListener("click", () => {
      pause();
      const {isPeak} = choose(index);
      dataTick(count / peak, isPeak);
    });
    return button;
  }));
  choose(maxVal > 0 ? counts.indexOf(maxVal) : 0);
}

function renderActivity(summary) {
  const {highlights, breakdowns, year, timezone} = summary;
  showHours(breakdowns.hours, timezone);
  const times = {"กลางคืน": "00–06", "เช้า": "06–12", "บ่าย": "12–18", "ค่ำ": "18–24"};
  const period = highlights.favorite_play_period;
  setText("#peak-period", period ? "ช่วง" + period : "—");
  setText("#period-copy", period ? times[period] + " น.  ·  " + breakdowns.periods[period] + " แมตช์" : "—");
  setText("#profile-timezone", timezone);
  setText("#plot-year", year);
  histogram("week", breakdowns.weekdays, ["จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส.", "อา."],
    ["วันจันทร์", "วันอังคาร", "วันพุธ", "วันพฤหัสบดี", "วันศุกร์", "วันเสาร์", "วันอาทิตย์"]);
  const months = Array.from({length: 12}, (_, month) =>
    new Date(year, month, 1).toLocaleDateString("th-TH", {month: "long"}));
  histogram("month", breakdowns.months, months.map((_, i) => String(i + 1).padStart(2, "0")), months);
}

const displayKda = switcher("#kda-switch", ".slide-performance .stats", index => {
  const {results} = currentSummary;
  const completed = results.completed_matches;
  setText("#completed-copy", "จาก " + completed + " แมตช์ที่เล่นจบ" + (completed > 0 && results.deaths === 0 ? " · ไม่ตายเลย" : ""));
  for (const stat of ["kills", "deaths", "assists"]) {
    const value = index === 0 ? results[stat].toLocaleString("en-US")
      : completed ? (results[stat] / completed).toFixed(1) : "—";
    setStat("#stat-" + stat, value);
  }
});

const showRanking = switcher("#breakdown-switch", ".mix-hero", index => {
  const {modes, agents, maps} = currentSummary.breakdowns;
  const rows = [modes, agents, maps][index];
  const [subject, question] = [
    ["คุณเข้าคิว", "โหมดไหนบ่อยสุด?"],
    ["คุณล็อก", "เอเจนต์ไหนบ่อยสุด?"],
    ["คุณเจอ", "แผนที่ไหนบ่อยสุด?"],
  ][index];
  $("#rotation-title").replaceChildren(subject, document.createElement("br"), question);
  const top = rows[0];
  setText("#top-pick", top?.name);
  setText("#pick-note", top ? top.matches + " แมตช์ · " + percent(top.share_pct) + " ของแมตช์ทั้งหมด" : "—");
  const board = $("#breakdown");
  board.replaceChildren(...rows.map((row, i) => {
    const entry = document.createElement("div");
    entry.className = "rank-item";
    const number = document.createElement("span");
    number.textContent = String(rows.findIndex(r => r.matches === row.matches) + 1).padStart(2, "0");
    const name = document.createElement("strong");
    name.textContent = row.name;
    const value = document.createElement("span");
    value.textContent = row.matches + " แมตช์ · " + percent(row.share_pct);
    const bar = document.createElement("div");
    bar.className = "rank-bar";
    bar.style.setProperty("--share", percent(row.share_pct));
    bar.style.setProperty("--order", i);
    entry.append(number, name, value, bar);
    if (index !== 0) {
      const img = index === 1 ? face(row.name) : new Image();
      if (index === 2) img.src = mapUrl(row.name);
      img.alt = "";
      number.className = index === 1 ? "avatar" : "map-icon";
      number.replaceChildren(img);
    }
    return entry;
  }));
  board.scrollTop = 0;
});

const portraits = {
  astra: 61, breach: 47, brimstone: 46, chamber: 46, clove: 63,
  cypher: 48, deadlock: 44, fade: 42, gekko: 35, harbor: 48, hush: 51,
  iso: 50, jett: 40, kayo: 50, killjoy: 51, miks: 50, neon: 59, omen: 50,
  phoenix: 48, raze: 35, reyna: 60, sage: 54, skye: 72, sova: 44, tejo: 56,
  veto: 44, viper: 42, vyse: 46, waylay: 50, yoru: 61,
};
const accents = {
  omen: "#3cf2d5", jett: "#9ee5ff", raze: "#ff9b42", sage: "#49f2be",
  killjoy: "#f5d04c", gekko: "#b8ff52", astra: "#ff6b9d", cypher: "#7ce3ff",
  neon: "#5cd6ff", reyna: "#ff5c8a", kayo: "#7db8ff",
};

function agentKey(name) {
  return (name || "").toLowerCase().replace(/[^a-z]/g, "");
}

function portrait(name, featured = false) {
  const key = agentKey(name);
  if (!Object.hasOwn(portraits, key)) return "/static/art/mark.svg";
  if (featured && ["omen", "astra"].includes(key)) return "/static/art/" + key + ".jpg";
  return "/static/art/agents/" + key + ".webp";
}

function face(name) {
  const key = agentKey(name);
  const img = new Image();
  img.alt = "";
  img.dataset.agent = key;
  img.src = portrait(name);
  img.style.setProperty("--focus", (portraits[key] ?? 50) + "%");
  return img;
}

function renderLineup(agents) {
  const group = $(".lineup");
  const featured = agents.slice(0, 3).map((item, idx) => ({...item, rank: idx + 1}));
  if (featured.length === 3) [featured[0], featured[1]] = [featured[1], featured[0]];
  group.replaceChildren(...featured.map(({name, rank}) => {
    const banner = document.createElement("div");
    const key = agentKey(name);
    banner.className = "banner";
    banner.style.setProperty("--hue", accents[key] || "#ff4655");
    const image = face(name);
    if (key === "omen") {
      image.src = portrait(name, true);
      image.className = "hood";
    }
    const caption = document.createElement("span");
    const rankTag = document.createElement("b");
    rankTag.textContent = "#" + String(rank).padStart(2, "0");
    caption.append(rankTag, name);
    banner.append(image, caption);
    return banner;
  }));
  setText("#squad-size", agents.length + " AGENT" + (agents.length === 1 ? "" : "S"));
  $(".avatar").replaceChildren(face(agents[0]?.name));
  const picks = $(".picks");
  picks.replaceChildren(...agents.map(({name}, index) => {
    const button = document.createElement("button");
    button.title = name;
    button.setAttribute("aria-label", "ดูสถิติ " + name);
    button.append(face(name));
    button.addEventListener("click", () => {
      pause();
      selectAgent(index, true);
      tick(index + 1);
      paintChapter($(".slide-agent"), activeSlide);
      const nextAccent = accents[agentKey(name)] || "#ff4655";
      vfx.setTheme(nextAccent, false);
      emphasize($("#agent-story-heading"));
      emphasize($(".slide-agent .stats"));
    });
    return button;
  }));
  selectAgent(0);
}

function selectAgent(index, animateNums = false) {
  const {breakdowns, highlights} = currentSummary;
  const agent = breakdowns.agents[index];
  if (!agent) return;
  const key = agentKey(agent.name);
  const top = agent.matches === highlights.top_agent.matches;
  const rank = breakdowns.agents.findIndex(row => row.matches === agent.matches) + 1;
  const joint = breakdowns.agents.filter(row => row.matches === agent.matches).length > 1;
  setText("#agent-rank", top ? "02 · SIGNATURE AGENT" : "02 · YOUR LINEUP");
  setText("#agent-copy", top ? "เอเจนต์ที่คุณล็อกบ่อยที่สุด" + (joint ? "ร่วมกัน" : "") : "คุณเลือกบ่อยเป็นอันดับ " + rank + (joint ? " ร่วม" : ""));
  setText("#agent-story-heading", agent.name);
  setText("#agent-ghost", agent.name);
  setText(".rank-stamp", "#" + String(rank).padStart(2, "0"));
  setStat("#agent-wins", percent(agent.win_rate_pct));
  setStat("#agent-story-count", agent.matches);
  setStat("#agent-story-share", agent.share_pct + "%");
  if (animateNums) {
    ["#agent-story-count", "#agent-story-share", "#agent-wins"].forEach(sel => rollNumber($(sel), 320));
  }
  const accent = accents[key] || "#ff4655";
  $(".slide-agent").style.setProperty("--accent", accent);
  $("#agent-story-heading").style.setProperty("--chars", Math.max(5, agent.name.length));
  const art = $(".feature");
  art.src = portrait(agent.name, true);
  art.style.objectPosition = key === "astra" ? "84% center" : key === "hush" ? "50% 30%" : "50% top";
  art.classList.toggle("roster-art", key !== "omen" && key !== "astra");
  pressOnly($(".picks"), index);
}

const artDialog = $("#art-dialog");
const artCategoryKeys = ["agents", "maps", "weapons", "gimmicks"];

const mapArtItems = ["Ascent", "Bind", "Drift", "Haven", "Lotus", "Split", "Sunset"].map(name => ({
  id: "map:" + name.toLowerCase(),
  category: "maps",
  name,
  src: mapUrl(name),
  mode: "cover",
}));

const weaponArtItems = [
  ["Prime Vandal", "prime-vandal.png"],
  ["Reaver Vandal", "reaver-vandal.png"],
  ["Kuronami Vandal", "kuronami-vandal.png"],
  ["Prelude to Chaos", "prelude-vandal.png"],
  ["Champions 2021", "champions-vandal.png"],
  ["Oni Phantom", "oni-phantom.png"],
  ["Protocol 781-A", "protocol-phantom.png"],
  ["Reaver Operator", "reaver-operator.png"],
  ["Ion Operator", "ion-operator.png"],
  ["Singularity Sheriff", "singularity-sheriff.png"],
  ["Neo Frontier Sheriff", "neo-frontier-sheriff.png"],
  ["Reaver Karambit", "reaver-karambit.png"],
  ["Kuronami no Yaiba", "kuronami-knife.png"],
  ["RGX Firefly", "rgx-firefly.png"],
  ["Prime Karambit", "prime-karambit.png"],
].map(([name, file]) => ({
  id: "weapon:" + file.replace(".png", ""),
  category: "weapons",
  name,
  src: "/static/art/weapons/" + file,
  mode: "weapon",
}));

const gimmickArtItems = [
  { id: "gimmick:armory", name: "Tactical Armory", src: "/static/art/armory.jpg", mode: "cover" },
  { id: "gimmick:sky", name: "Night Facility", src: "/static/art/sky.jpg", mode: "cover" },
  { id: "gimmick:wingman", name: "Wingman", src: "/static/art/gimmicks/spray-wingman.png", mode: "emblem" },
  { id: "gimmick:crystal", name: "Radianite Crystal", src: "/static/art/gimmicks/radianite-crystal.png", mode: "emblem" },
  { id: "gimmick:spike", name: "Cake or Spike?", src: "/static/art/gimmicks/spike-spray.png", mode: "emblem" },
  { id: "gimmick:clutch", name: "Clutch or Kick", src: "/static/art/gimmicks/clutch-spray.png", mode: "emblem" },
  { id: "gimmick:gg", name: "GG Shooter", src: "/static/art/gimmicks/gg-spray.png", mode: "emblem" },
  { id: "gimmick:tactibear", name: "TactiBear", src: "/static/art/gimmicks/tactibear-spray.png", mode: "emblem" },
  { id: "gimmick:iron", name: "Iron 3", src: "/static/art/gimmicks/tier-iron-3.png", mode: "emblem" },
  { id: "gimmick:bronze", name: "Bronze 3", src: "/static/art/gimmicks/tier-bronze-3.png", mode: "emblem" },
  { id: "gimmick:silver", name: "Silver 3", src: "/static/art/gimmicks/tier-silver-3.png", mode: "emblem" },
  { id: "gimmick:gold", name: "Gold 3", src: "/static/art/gimmicks/tier-gold-3.png", mode: "emblem" },
  { id: "gimmick:platinum", name: "Platinum 3", src: "/static/art/gimmicks/tier-platinum-3.png", mode: "emblem" },
  { id: "gimmick:diamond", name: "Diamond 3", src: "/static/art/gimmicks/tier-diamond-3.png", mode: "emblem" },
  { id: "gimmick:ascendant", name: "Ascendant 3", src: "/static/art/gimmicks/tier-ascendant-3.png", mode: "emblem" },
  { id: "gimmick:immortal", name: "Immortal 3", src: "/static/art/gimmicks/tier-immortal-3.png", mode: "emblem" },
  { id: "gimmick:radiant", name: "Radiant", src: "/static/art/gimmicks/tier-radiant.png", mode: "emblem" },
].map(item => ({ ...item, category: "gimmicks" }));

const cardBgCatalog = [
  { id: "bg:obsidian", name: "ค่าเริ่มต้น", src: null },
  { id: "bg:armory", name: "Armory", src: "/static/art/armory.jpg" },
  { id: "bg:sky", name: "Night", src: "/static/art/sky.jpg" },
  ...mapArtItems.map(m => ({ id: "bg:" + m.name.toLowerCase(), name: m.name, src: m.src })),
];
let cardBg = cardBgCatalog[0];

function agentCardArt(nameOrKey) {
  const key = agentKey(nameOrKey);
  const label = key === "kayo" ? "KAY/O" : key ? key[0].toUpperCase() + key.slice(1) : "Agent";
  return {
    id: "agent:" + key,
    category: "agents",
    name: label,
    src: portrait(key, true),
    mode: "portrait",
    agentKey: key,
  };
}

const agentArtItems = Object.keys(portraits).map(agentCardArt);
const artCatalog = {
  agents: agentArtItems,
  maps: mapArtItems,
  weapons: weaponArtItems,
  gimmicks: gimmickArtItems,
};

let cardArt = agentCardArt("omen");
let activeArtCategory = 0;

function renderBgPicker() {
  const container = $("#art-bg-options");
  if (!container.childElementCount) {
    container.replaceChildren(...cardBgCatalog.map(bg => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.id = bg.id;
      if (bg.src) {
        const img = new Image();
        img.alt = "";
        img.src = bg.src;
        img.loading = "lazy";
        btn.append(img);
      }
      btn.append(bg.name);
      btn.addEventListener("click", () => {
        cardBg = bg;
        syncBgPreview();
        tick(3);
        if (cardArt && (cardArt.mode === "weapon" || cardArt.mode === "emblem")) {
          drawCard(currentSummary, cardArt);
        }
        notify("พื้นหลังภาพ: " + bg.name, "info");
      });
      return btn;
    }));
  }
  syncBgPreview();
}

function syncBgPreview() {
  const container = $("#art-bg-options");
  for (const btn of container.children) {
    btn.setAttribute("aria-pressed", String(btn.dataset.id === cardBg.id));
  }
  const gallery = $(".gallery");
  if (cardBg.src) {
    gallery.classList.add("has-bg");
    gallery.style.setProperty("--tile-bg", `url("${cardBg.src}")`);
  } else {
    gallery.classList.remove("has-bg");
    gallery.style.removeProperty("--tile-bg");
  }
}

function renderArtGallery(categoryIndex) {
  activeArtCategory = categoryIndex;
  const cat = artCategoryKeys[categoryIndex] || "agents";
  const gallery = $(".gallery");
  gallery.dataset.category = cat;
  $("#art-bg-picker").hidden = !(cat === "gimmicks" || cat === "weapons");
  renderBgPicker();
  const items = artCatalog[cat] || [];
  gallery.replaceChildren(...items.map(item => {
    const option = document.createElement("button");
    option.type = "button";
    option.dataset.id = item.id;
    option.setAttribute("aria-pressed", String(item.id === cardArt?.id));
    const img = item.mode === "portrait" ? face(item.name) : new Image();
    if (item.mode !== "portrait") {
      img.alt = "";
      img.src = item.src;
      img.className = "art-" + item.mode;
    }
    img.loading = "lazy";
    option.append(img, item.name);
    option.addEventListener("click", () => {
      tick(5);
      artDialog.close();
      drawCard(currentSummary, item);
      notify("เปลี่ยนภาพการ์ดเป็น " + item.name, "accent");
    });
    return option;
  }));
  gallery.scrollTop = 0;
}

const selectArtCategory = switcher("#art-category-switch", ".gallery", renderArtGallery);

$("#customize").addEventListener("click", () => {
  const catIdx = Math.max(0, artCategoryKeys.indexOf(cardArt?.category || "agents"));
  selectArtCategory(catIdx);
  tick(2);
  artDialog.showModal();
});

function renderSummary(summary) {
  currentSummary = summary;
  const {profile, year, totals, coverage, highlights, breakdowns, results} = summary;
  const rate = percent(results.win_rate_pct);
  const count = totals.matches.toLocaleString("en-US");
  const kdaText = formatKda(results);

  setText("#cover-year", year);
  setText("#cover-display-name", profile.display_name);
  setText("#region", profile.region);
  setText("#cover-copy", breakdowns.agents.length > 1
    ? `${count} แมตช์ กับเอเจนต์ ${breakdowns.agents.length} คน\nปีนี้คุณล็อกใครบ่อยที่สุด?`
    : `ย้อนดูปีของคุณจาก ${count} แมตช์`);
  setText("#sample-tag", profile.is_sample ? "ข้อมูลจำลอง" : "ข้อมูลผู้เล่น");
  setText("#coverage-copy", dateRange(coverage) + (coverage.complete ? "" : " · บางส่วนของปี"));

  renderLineup(breakdowns.agents);
  renderMaps(breakdowns.maps);
  renderActivity(summary);

  setStat("#stat-matches", count);
  setStat("#stat-days", totals.active_days);
  setStat("#stat-hours", totals.playtime_hours + " ชม.");
  setText("#stat-hours-note", totals.playtime_is_estimated ? "เวลาเล่นโดยประมาณ" : "เวลาในเกม");
  setText("#stat-average", Math.round(totals.playtime_minutes / totals.matches) + " นาที");
  setStat("#stat-win-rate", rate);

  chapterArt($(".feature").getAttribute("src"), $(".landscape").getAttribute("src"), $(".lineup"), highlights.peak_rank?.icon);
  const track = $(".record-track");
  track.hidden = !results.decided_matches;
  track.style.setProperty("--won", rate);
  track.style.setProperty("--step", 100 / Math.max(1, Math.min(36, results.decided_matches)) + "%");
  setText("#stat-record", results.wins + " ชนะ · " + results.losses + " แพ้");

  displayKda(0);
  setStat("#stat-kda", kdaText);
  const rankColors = {
    iron: "#8e98a2", bronze: "#d39562", silver: "#d6dde6", gold: "#f0c96b",
    platinum: "#4bc4cf", diamond: "#c97bff", ascendant: "#3cf2b5",
    immortal: "#ff4655", radiant: "#ffe596",
  };
  const peakRank = highlights.peak_rank;
  const perfSlide = $(".slide-performance");
  const rankIcon = $("#peak-rank-icon");
  if (peakRank) {
    const family = peakRank.name.split(" ")[0].toLowerCase();
    perfSlide.style.setProperty("--rank-glow", rankColors[family] || "#ff4655");
    rankIcon.src = peakRank.icon;
    rankIcon.alt = "Peak rank " + peakRank.name;
    rankIcon.hidden = false;
    setText("#peak-rank-name", peakRank.name);
    setText("#peak-rank-year", "SEASON " + year);
  } else {
    perfSlide.style.setProperty("--rank-glow", "#95a5b5");
    rankIcon.hidden = true;
    rankIcon.removeAttribute("src");
    setText("#peak-rank-name", "UNRATED");
    setText("#peak-rank-year", "ไม่มีข้อมูลแรงก์ในปี " + year);
  }
  setText("#end-story-copy", profile.display_name + " ลงเล่น " + count + " แมตช์ กับเอเจนต์ " + breakdowns.agents.length + " คน บน " + breakdowns.maps.length + " แผนที่");
  showRanking(0);

  $("#start").disabled = false;
  $("#profile-button").setAttribute("aria-label", profile.display_name + " · เลือกโปรไฟล์และปี");
  setActiveSlide(0, false);
  playback.disabled = false;
  drawCard(summary, agentCardArt(highlights.top_agent?.name));
}

// Collector card themes: Radianite, Alabaster, Protocol
const palettes = [
  {
    name: "Radianite",
    base: "#0f1923",
    surface: "#162331",
    text: "#ece8e1",
    accent: "#ff4655",
    muted: "#95a5b5",
    grid: "rgba(236,232,225,0.06)",
    line: "rgba(236,232,225,0.22)",
  },
  {
    name: "Alabaster",
    base: "#ece8e1",
    surface: "#ded8cd",
    text: "#0f1923",
    accent: "#ff4655",
    muted: "#516070",
    grid: "rgba(15,25,35,0.07)",
    line: "rgba(15,25,35,0.22)",
  },
  {
    name: "Protocol",
    base: "#08161c",
    surface: "#0f242e",
    text: "#ece8e1",
    accent: "#3cf2d5",
    muted: "#87a7b2",
    grid: "rgba(60,242,213,0.06)",
    line: "rgba(60,242,213,0.24)",
  },
];

let cardStyle = 0;
switcher("#style-switch", "#card-preview", index => {
  cardStyle = index;
  drawCard(currentSummary, cardArt);
});

const previewDialog = $("#preview-dialog");
const portraitCard = document.createElement("canvas");
portraitCard.width = 1080;
portraitCard.height = 1920;
const exportButton = $("#export-card");
const nativeShareButton = $("#native-share");
let format = 0;
let cardReady = false;

const supportsFileShare = (() => {
  try {
    if (!navigator.canShare || !navigator.share) return false;
    const probe = new File([new Uint8Array([137, 80, 78, 71])], "probe.png", {type: "image/png"});
    return navigator.canShare({files: [probe]});
  } catch {
    return false;
  }
})();
nativeShareButton.hidden = !supportsFileShare;

function renderProof() {
  const canvas = format ? portraitCard : $("#recap");
  $("#full-card").src = canvas.toDataURL("image/png");
  $("#full-card").alt = $("#recap").getAttribute("aria-label");
  setText("#export-card span", "บันทึก PNG · " + canvas.width + " × " + canvas.height);
  setText("#export-status", "");
  exportButton.disabled = nativeShareButton.disabled = false;
}

function openProof() {
  if (!cardReady) return;
  tick(3);
  renderProof();
  previewDialog.showModal();
}

$("#share-button").addEventListener("click", openProof);
$("#card-preview").addEventListener("click", openProof);
switcher("#format-switch", "#full-card", index => {
  format = index;
  renderProof();
});

function drawTacticalGrid(ctx, w, h, step, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  for (let x = step; x < w; x += step) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
  }
  for (let y = step; y < h; y += step) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }
  ctx.restore();
}

function drawBrackets(ctx, x, y, w, h, len, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y + len); ctx.lineTo(x, y); ctx.lineTo(x + len, y);
  ctx.moveTo(x + w - len, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + len);
  ctx.moveTo(x, y + h - len); ctx.lineTo(x, y + h); ctx.lineTo(x + len, y + h);
  ctx.moveTo(x + w - len, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h - len);
  ctx.stroke();
  ctx.restore();
}

// Auto-scale font size downward rather than horizontally squishing glyphs
function drawFittedText(ctx, text, x, y, maxSize, minSize, maxWidth, color, weight = 700) {
  const str = String(text ?? "—");
  let size = maxSize;
  while (size > minSize) {
    ctx.font = `${weight} ${size}px "IBM Plex Sans","IBM Plex Sans Thai",sans-serif`;
    if (ctx.measureText(str).width <= maxWidth) break;
    size -= 2;
  }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  return size;
}

function drawWinBar(ctx, x, y, w, h, winRatePct, accent, trackColor) {
  const segmentsCount = 20;
  const gap = 3;
  const segW = (w - gap * (segmentsCount - 1)) / segmentsCount;
  const filled = winRatePct == null ? 0 : Math.round((winRatePct / 100) * segmentsCount);
  for (let i = 0; i < segmentsCount; i++) {
    ctx.fillStyle = i < filled ? accent : trackColor;
    ctx.fillRect(x + i * (segW + gap), y, segW, h);
  }
}

function drawCoverImage(ctx, img, bay) {
  if (!img?.naturalWidth) return;
  const scale = Math.max(bay.w / img.naturalWidth, bay.h / img.naturalHeight);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  const dx = bay.x + (bay.w - dw) / 2;
  const dy = bay.y + (bay.h - dh) / 2;
  ctx.drawImage(img, dx, dy, dw, dh);
}

function drawArtInBay(ctx, image, art, bay, pal, bgImage = null) {
  if (!image.naturalWidth) return;
  const mode = art.mode || "portrait";
  const key = art.agentKey || "";

  if (mode === "cover") {
    drawCoverImage(ctx, image, bay);
    return;
  }

  if (mode === "weapon" || mode === "emblem") {
    if (bgImage?.naturalWidth) {
      drawCoverImage(ctx, bgImage, bay);
      ctx.fillStyle = "rgba(11,18,25,0.52)";
      ctx.fillRect(bay.x, bay.y, bay.w, bay.h);
    }
    const cx = bay.cx;
    const cy = bay.cy;
    ctx.save();
    ctx.strokeStyle = "rgba(236,232,225,0.1)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.min(bay.w, bay.h) * (mode === "weapon" ? 0.34 : 0.36), 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.arc(cx, cy, Math.min(bay.w, bay.h) * (mode === "weapon" ? 0.44 : 0.46), 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    const maxW = bay.w * (mode === "weapon" ? 0.84 : 0.62);
    const maxH = bay.h * (mode === "weapon" ? 0.68 : 0.62);
    const scale = Math.min(maxW / image.naturalWidth, maxH / image.naturalHeight);
    const dw = image.naturalWidth * scale;
    const dh = image.naturalHeight * scale;

    ctx.translate(cx, cy);
    if (mode === "weapon") ctx.rotate((-12 * Math.PI) / 180);
    ctx.shadowColor = "rgba(0,0,0,0.6)";
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 18;
    ctx.drawImage(image, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();

    ctx.save();
    ctx.font = `700 ${bay.labelSize}px "IBM Plex Sans","IBM Plex Sans Thai",sans-serif`;
    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(236,232,225,0.72)";
    ctx.fillText(art.name.toUpperCase(), bay.labelX, bay.labelY);
    ctx.fillStyle = pal.accent;
    ctx.fillRect(bay.labelX - 52, bay.labelY + 10, 52, 3);
    ctx.restore();
    return;
  }

  // Default portrait framing (matches original agent framing)
  if (bay.isPortraitCard) {
    const w = Math.max(1080, 1020 * image.naturalWidth / image.naturalHeight);
    const focal = key === "astra" ? 0.76 : (portraits[key] ?? 50) / 100;
    const x = Math.min(0, Math.max(1080 - w, 540 - w * focal));
    ctx.drawImage(image, x, key === "hush" ? -160 : 0, w, w * image.naturalHeight / image.naturalWidth);
  } else {
    const width = Math.max(720, 630 * image.naturalWidth / image.naturalHeight);
    const height = width * image.naturalHeight / image.naturalWidth;
    const x = key === "astra" ? 0 : Math.min(1200 - width, 920 - width * (portraits[key] ?? 50) / 100);
    ctx.drawImage(image, x, key === "hush" ? -135 : 0, width, height);
  }
}

function drawPortraitCard(summary, image, art, stats, bgImage = null) {
  const pal = palettes[cardStyle];
  const {profile, year, coverage, results} = summary;
  const ctx = portraitCard.getContext("2d");

  ctx.fillStyle = pal.base;
  ctx.fillRect(0, 0, 1080, 1920);
  drawTacticalGrid(ctx, 1080, 1920, 72, pal.grid);

  // Top artwork frame harmonized to #17212c for seamless portrait blending
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(1080, 0);
  ctx.lineTo(1080, 810);
  ctx.lineTo(0, 910);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = "#17212c";
  ctx.fillRect(0, 0, 1080, 930);
  const glow = ctx.createRadialGradient(540, 360, 40, 540, 360, 520);
  glow.addColorStop(0, "rgba(255,70,85,0.22)");
  glow.addColorStop(1, "rgba(15,25,35,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1080, 930);

  drawArtInBay(ctx, image, art, {
    x: 0, y: 0, w: 1080, h: 910,
    cx: 540, cy: 465,
    labelX: 1012, labelY: 742, labelSize: 24,
    isPortraitCard: true,
  }, pal, bgImage);
  const topFade = ctx.createLinearGradient(0, 0, 0, 910);
  topFade.addColorStop(0, "rgba(11,18,25,0.74)");
  topFade.addColorStop(0.28, "rgba(11,18,25,0.06)");
  topFade.addColorStop(0.72, "rgba(11,18,25,0.12)");
  topFade.addColorStop(1, "rgba(11,18,25,0.9)");
  ctx.fillStyle = topFade;
  ctx.fillRect(0, 0, 1080, 930);
  ctx.restore();

  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, 910);
  ctx.lineTo(1080, 810);
  ctx.stroke();

  drawFittedText(ctx, "VALORANT  //  WRAPPED", 70, 128, 34, 24, 720, "#ece8e1");
  drawFittedText(ctx, String(year), 900, 128, 38, 28, 120, pal.accent);

  drawFittedText(ctx, `YEAR IN PLAY · ${profile.region}`, 70, 976, 26, 20, 940, pal.accent);
  drawFittedText(ctx, profile.display_name, 66, 1094, 114, 54, 944, pal.text);

  drawWinBar(ctx, 70, 1132, 940, 14, results.win_rate_pct, pal.accent, pal.line);

  stats.forEach(([name, value], i) => {
    const x = 70 + (i % 2) * 490;
    const y = 1222 + Math.floor(i / 2) * 148;
    const isHero = i < 2;
    drawFittedText(ctx, name.toUpperCase(), x, y, 26, 18, 430, isHero ? pal.accent : pal.muted);
    drawFittedText(ctx, value ?? "—", x, y + 70, isHero ? 72 : 64, 38, 430, pal.text);
  });

  ctx.fillStyle = pal.accent;
  ctx.fillRect(70, 1664, 140, 4);
  ctx.fillStyle = pal.line;
  ctx.fillRect(210, 1666, 800, 2);

  drawFittedText(ctx, (profile.is_sample ? "ข้อมูลจำลอง · " : "") + dateRange(coverage), 70, 1738, 28, 20, 940, pal.text);
  drawFittedText(ctx, "ผลงานแฟนเกมที่ไม่ได้รับการรับรองจาก Riot Games", 70, 1794, 24, 18, 940, pal.muted);
  drawBrackets(ctx, 36, 36, 1008, 1848, 28, pal.accent);
}

async function drawCard(summary, artSelection) {
  const art = typeof artSelection === "string" ? agentCardArt(artSelection) : (artSelection || cardArt);
  const bgSelection = cardBg;
  const usesBg = (art.mode === "weapon" || art.mode === "emblem") && Boolean(bgSelection?.src);
  cardReady = false;
  cardArt = art;
  const canvas = $("#recap");
  const {profile, totals, year, highlights, coverage, results} = summary;
  const image = new Image();
  image.src = art.src;
  const bgImage = usesBg ? new Image() : null;
  if (bgImage) bgImage.src = bgSelection.src;
  const button = $("#share-button");
  button.disabled = $("#card-preview").disabled = true;
  const font = '700 24px "IBM Plex Sans", "IBM Plex Sans Thai", sans-serif';
  const waits = [document.fonts.load(font, "YEAR ข้อมูล"), image.decode()];
  if (bgImage) waits.push(bgImage.decode());
  await Promise.allSettled(waits);
  if (summary !== currentSummary || cardArt.id !== art.id || cardBg.id !== bgSelection.id) return;

  const pal = palettes[cardStyle];
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = pal.base;
  ctx.fillRect(0, 0, 1200, 630);
  drawTacticalGrid(ctx, 1200, 630, 48, pal.grid);

  ctx.save();
  ctx.font = '700 220px "IBM Plex Sans", sans-serif';
  ctx.fillStyle = pal.grid;
  ctx.fillText(String(year), 28, 520);
  ctx.restore();

  // Diagonal clipped portrait bay (#17212c base matches RGB art + spotlight for RGBA cutouts)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(696, 0);
  ctx.lineTo(1200, 0);
  ctx.lineTo(1200, 560);
  ctx.lineTo(582, 560);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = "#17212c";
  ctx.fillRect(540, 0, 660, 560);
  const bayGlow = ctx.createRadialGradient(910, 220, 30, 910, 220, 360);
  bayGlow.addColorStop(0, "rgba(255,70,85,0.24)");
  bayGlow.addColorStop(1, "rgba(15,25,35,0)");
  ctx.fillStyle = bayGlow;
  ctx.fillRect(540, 0, 660, 560);

  drawArtInBay(ctx, image, art, {
    x: 582, y: 0, w: 618, h: 560,
    cx: 916, cy: 266,
    labelX: 1158, labelY: 512, labelSize: 18,
    isPortraitCard: false,
  }, pal, bgImage);
  ctx.restore();

  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(696, 0);
  ctx.lineTo(582, 560);
  ctx.stroke();

  ctx.strokeStyle = pal.line;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(682, 0);
  ctx.lineTo(568, 560);
  ctx.stroke();

  ctx.fillStyle = pal.accent;
  ctx.fillRect(50, 46, 11, 11);
  drawFittedText(ctx, `VALORANT  //  WRAPPED ${year} · ${profile.region}`, 72, 59, 19, 15, 560, pal.accent);
  drawFittedText(ctx, profile.display_name, 48, 140, 68, 36, 565, pal.text);

  drawWinBar(ctx, 50, 162, 505, 8, results.win_rate_pct, pal.accent, pal.line);

  const stats = [
    ["เอเจนต์คู่ใจ", highlights.top_agent?.name],
    ["อัตราชนะ", percent(results.win_rate_pct)],
    ["แผนที่ประจำ", highlights.top_map?.name],
    ["KDA", formatKda(results)],
    ["แมตช์ทั้งหมด", totals.matches.toLocaleString("en-US")],
    ["เวลาเล่น (ชม.)", totals.playtime_hours],
  ];
  stats.forEach(([name, value], i) => {
    const x = 50 + (i % 2) * 268;
    const y = 216 + Math.floor(i / 2) * 110;
    const isHero = i < 2;
    drawFittedText(ctx, name, x, y, 19, 15, 232, isHero ? pal.accent : pal.muted);
    drawFittedText(ctx, value ?? "—", x, y + 49, isHero ? 48 : 42, 26, 232, pal.text);
  });

  ctx.fillStyle = pal.surface;
  ctx.fillRect(0, 560, 1200, 70);
  ctx.fillStyle = pal.accent;
  ctx.fillRect(0, 560, 1200, 2);
  drawFittedText(ctx, (profile.is_sample ? "ข้อมูลจำลอง · " : "") + dateRange(coverage), 50, 602, 19, 14, 610, pal.text);
  drawFittedText(ctx, "ผลงานแฟนเกมที่ไม่ได้รับการรับรองจาก Riot Games", 686, 602, 17, 13, 470, pal.muted);
  drawBrackets(ctx, 18, 18, 1164, 524, 18, pal.accent);

  canvas.setAttribute("aria-label", profile.display_name + " " + year + " · " + stats.map(pair => pair.join(" ")).join(" · "));
  drawPortraitCard(summary, image, art, stats, bgImage);
  cardReady = true;
  button.disabled = $("#card-preview").disabled = false;
}

function exportBlob(callback) {
  const canvas = format ? portraitCard : $("#recap");
  const year = currentSummary.year;
  const suffix = format ? "-story" : "";
  const filename = `valorant-wrapped-${currentSummary.profile.slug}-${year}${suffix}.png`;
  canvas.toBlob(blob => callback(blob, filename), "image/png");
}

exportButton.addEventListener("click", () => {
  exportButton.disabled = true;
  setText("#export-status", "กำลังสร้างไฟล์…");
  exportBlob((blob, filename) => {
    exportButton.disabled = false;
    if (!blob) return setText("#export-status", "สร้างการ์ดไม่สำเร็จ ลองอีกครั้ง");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    confirmSound();
    setText("#export-status", "ส่งไฟล์ให้เบราว์เซอร์ดาวน์โหลดแล้ว");
    notify("บันทึกการ์ด PNG เรียบร้อย", "accent");
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  });
});

nativeShareButton.addEventListener("click", () => {
  nativeShareButton.disabled = true;
  setText("#export-status", "กำลังเตรียมไฟล์สำหรับแชร์…");
  exportBlob(async (blob, filename) => {
    nativeShareButton.disabled = false;
    if (!blob) return setText("#export-status", "สร้างการ์ดไม่สำเร็จ ลองอีกครั้ง");
    try {
      const file = new File([blob], filename, {type: "image/png"});
      await navigator.share({
        title: `VALORANT Wrapped ${currentSummary.year} · ${currentSummary.profile.display_name}`,
        files: [file],
      });
      confirmSound();
      setText("#export-status", "แชร์การ์ดเรียบร้อย");
      notify("แชร์การ์ดเรียบร้อย", "accent");
    } catch (err) {
      if (err?.name !== "AbortError") {
        setText("#export-status", "แชร์ไม่สำเร็จ สามารถกดบันทึก PNG แทนได้");
      } else {
        setText("#export-status", "");
      }
    }
  });
});

const form = $("#profile-form");
async function loadWrapped(overrideSlug = null) {
  $("#profile-error").hidden = $("#error-message").hidden = true;
  const slug = overrideSlug || new FormData(form).get("profile");
  const year = $("#year-select").valueAsNumber;
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    return showError("กรุณากรอกปี ค.ศ. ระหว่าง 2000 ถึง 2100");
  }
  const button = $("#load-button");
  button.disabled = true;
  button.textContent = "กำลังโหลด…";
  try {
    const response = await fetch(`/api/v1/profiles/${encodeURIComponent(slug)}/wrapped/${year}`);
    if (!response.ok) throw new Error();
    const summary = await response.json();
    if (!summary.totals.matches) {
      if (!currentSummary && !profileDialog.open) {
        setText("#cover-copy", "ยังไม่มีแมตช์ในปี " + year + " เลือกโปรไฟล์หรือปีอื่นเพื่อเริ่มดู");
        profileDialog.showModal();
      }
      return showError("ยังไม่มีแมตช์ในปี " + year + " ลองเลือกปี 2026 เพื่อดูตัวอย่าง");
    }
    renderSummary(summary);
    for (const radio of form.querySelectorAll("[name=profile]")) {
      radio.checked = radio.value === summary.profile.slug;
    }
    profileDialog.close();
    const params = new URLSearchParams(location.search);
    params.set("profile", summary.profile.slug);
    params.set("year", String(summary.year));
    history.replaceState(null, "", `?${params.toString()}`);
    if (initialLoadDone) {
      confirmSound();
      notify(`โหลดสรุป ${summary.profile.display_name} · ปี ${summary.year} (${summary.totals.matches} แมตช์)`, "accent");
    }
    initialLoadDone = true;
  } catch {
    showError("โหลดสรุปปีนี้ไม่ได้ ลองอีกครั้ง");
  } finally {
    button.disabled = false;
    button.textContent = "ดู Wrapped";
  }
}

async function loadProfiles() {
  try {
    const response = await fetch("/api/v1/profiles");
    if (!response.ok) throw new Error();
    const {profiles} = await response.json();
    if (!profiles.length) return showError("ยังไม่มีโปรไฟล์สาธารณะ");

    const params = new URLSearchParams(location.search);
    const requestedSlug = params.get("profile");
    const requestedYear = Number(params.get("year"));
    const hasMatch = profiles.some(p => p.slug === requestedSlug);
    if (Number.isInteger(requestedYear) && requestedYear >= 2000 && requestedYear <= 2100) {
      $("#year-select").value = String(requestedYear);
    }

    profiles.forEach((profile, index) => {
      const label = document.createElement("label");
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = "profile";
      radio.value = profile.slug;
      radio.checked = hasMatch ? profile.slug === requestedSlug : index === 0;
      label.append(radio, profile.display_name + " · " + profile.region);
      $("#profile-directory").append(label);
    });
    await loadWrapped();
  } catch {
    showError("เปิดรายชื่อผู้เล่นไม่ได้ กรุณาโหลดหน้าใหม่");
  }
}

const riotIdInput = $("#riot-id-input");
const riotLookupButton = $("#riot-lookup-button");
const privateProfileGate = $("#private-profile-gate");
const openRsoFromGate = $("#open-rso-from-gate");

async function lookupByRiotId() {
  const riotId = riotIdInput.value.trim();
  privateProfileGate.hidden = true;
  $("#profile-error").hidden = true;
  if (!riotId) {
    return showError("กรุณากรอก Riot ID ในรูปแบบ Name#Tag (เช่น OrbitOne#SEA)");
  }

  riotLookupButton.disabled = true;
  riotLookupButton.textContent = "กำลังค้นหา…";
  try {
    const response = await fetch("/api/v1/profiles/lookup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ riot_id: riotId }),
    });
    const body = await response.json().catch(() => ({}));
    if (response.ok && body?.profile?.slug) {
      await loadWrapped(body.profile.slug);
      return;
    }
    if (response.status === 403) {
      privateProfileGate.hidden = false;
      tick(1);
      return;
    }
    showError(body?.detail || "ค้นหาโปรไฟล์ไม่ได้ กรุณาลองอีกครั้ง");
  } catch {
    showError("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองอีกครั้ง");
  } finally {
    riotLookupButton.disabled = false;
    riotLookupButton.textContent = "ค้นหา";
  }
}

riotLookupButton.addEventListener("click", lookupByRiotId);
riotIdInput.addEventListener("keydown", event => {
  if (event.key === "Enter") {
    event.preventDefault();
    lookupByRiotId();
  }
});
openRsoFromGate.addEventListener("click", () => {
  profileDialog.close();
  tick(2);
  consentDialog.showModal();
});

$("#profile-button").addEventListener("click", () => {
  $("#profile-error").hidden = true;
  privateProfileGate.hidden = true;
  riotIdInput.value = "";
  if (currentSummary) {
    for (const radio of form.querySelectorAll("[name=profile]")) {
      radio.checked = radio.value === currentSummary.profile.slug;
    }
    $("#year-select").value = currentSummary.year;
  }
  pause();
  tick(1);
  profileDialog.showModal();
});
form.addEventListener("submit", event => {
  event.preventDefault();
  loadWrapped();
});
for (const close of document.querySelectorAll(".close")) {
  close.addEventListener("click", () => close.closest("dialog").close());
}
for (const dialog of document.querySelectorAll("dialog")) {
  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
}
$("#consent-preview-button").addEventListener("click", () => {
  pause();
  tick(2);
  consentDialog.showModal();
});
const consentCheck = $("#consent-preview-check");
const consentContinue = $("#consent-preview-continue");
consentCheck.onchange = () => {
  consentContinue.disabled = !consentCheck.checked;
  tick(consentCheck.checked ? 5 : 1);
};
consentContinue.onclick = () => {
  $("#consent-preview-result").hidden = false;
  consentContinue.hidden = true;
  confirmSound();
};
consentDialog.onclose = () => {
  consentCheck.checked = false;
  consentContinue.disabled = true;
  consentContinue.hidden = false;
  $("#consent-preview-result").hidden = true;
};

$("#start").addEventListener("click", () => {
  if (motion.matches) advanceSlide();
  else play();
});
previousButton.addEventListener("click", () => setActiveSlide(activeSlide - 1));
nextButton.addEventListener("click", advanceSlide);
document.addEventListener("keydown", (event) => {
  if ($("dialog[open]") || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.target.closest("input, textarea, select, [contenteditable='true']")) return;
  if (event.code === "Space" && !motion.matches && !event.target.closest("button,a")) {
    event.preventDefault();
    if (!event.repeat) playing ? pause() : play();
  } else if (event.key === "ArrowRight") {
    event.preventDefault();
    advanceSlide();
  } else if (event.key === "ArrowLeft") {
    event.preventDefault();
    setActiveSlide(activeSlide - 1);
  }
});
storyViewport.addEventListener("touchstart", (event) => {
  if (event.target.closest(".picks,.map-reel,.plot,.ranking,.switcher,#open-clock,.cover-actions")) {
    pause();
    touchStart = null;
    return;
  }
  const touch = event.changedTouches[0];
  touchStart = { x: touch.clientX, y: touch.clientY };
}, { passive: true });
storyViewport.addEventListener("touchend", (event) => {
  if (!touchStart) return;
  const touch = event.changedTouches[0];
  const deltaX = touch.clientX - touchStart.x;
  const deltaY = touch.clientY - touchStart.y;
  touchStart = null;
  if (Math.abs(deltaX) < 55 || Math.abs(deltaX) < Math.abs(deltaY)) return;
  if (deltaX < 0) advanceSlide();
  else setActiveSlide(activeSlide - 1);
}, { passive: true });

storyViewport.addEventListener("touchcancel", () => { touchStart = null; });
setActiveSlide(0, false);
loadProfiles();
