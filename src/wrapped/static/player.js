import {tick, dataTick, notify} from "./sound.js";

const $ = selector => document.querySelector(selector);
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const two = n => String(n).padStart(2, "0");
const chapters = $("#chapters");
const grid = $("#chapter-grid");
const chapterButton = $("#chapter-button");
const dial = $("#clock-dialog");
const picker = $("#hour-picker");

export function installPlayer(slides, pause, jump, changeSpeed) {
  const shortTitles = ["หน้าปก", "เอเจนต์คู่ใจ", "แผนที่", "เวลาเล่น", "สถิติการเล่น", "KDA", "อันดับ", "การ์ดสรุป"];
  grid.replaceChildren(...slides.map((slide, i) => {
    const button = document.createElement("button");
    button.dataset.step = two(i + 1);
    const title = document.createElement("strong");
    title.textContent = shortTitles[i] || slide.dataset.title;
    button.append(title);
    button.addEventListener("click", () => {
      chapters.close();
      jump(i);
    });
    return button;
  }));
  chapterButton.addEventListener("click", () => {
    pause();
    tick(2);
    chapters.showModal();
    grid.querySelector("[aria-current]")?.focus({preventScroll: true});
  });
  const speeds = [0.75, 1, 1.5];
  const speedButtons = [...$("#speed-switch").children];
  speedButtons.forEach((button, i) => button.addEventListener("click", () => {
    speedButtons.forEach(other => other.setAttribute("aria-pressed", String(other === button)));
    changeSpeed(speeds[i]);
    tick(i + 3);
    notify("ความเร็วในการเล่น · " + speeds[i] + "×");
  }));
  const setMotion = () => { $("#speed-control").hidden = motion.matches; };
  setMotion();
  motion.addEventListener("change", setMotion);
  $("#open-clock").addEventListener("click", () => {
    pause();
    tick(4);
    dial.showModal();
    picker.focus({preventScroll: true});
  });
}

export function paintChapter(slide, index) {
  const accent = getComputedStyle(slide).getPropertyValue("--accent").trim();
  $(".shell").style.setProperty("--chapter", accent);
  [...grid.children].forEach((button, i) => {
    if (i === index) button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
  });
}

export function chapterArt(feature, landscape, lineup, peakRankIcon = null) {
  chapterButton.disabled = false;
  grid.children[4].dataset.stat = $("#stat-win-rate").textContent;
  const art = ["armory.jpg", feature, landscape, "sky.jpg", "", peakRankIcon || "prism.jpg", "armory.jpg", feature];
  [...grid.children].forEach((button, i) => {
    if (!art[i]) return;
    const url = art[i].startsWith("/") ? art[i] : "/static/art/" + art[i];
    button.style.setProperty("--art", 'url("' + url + '")');
  });
  const banner = lineup.cloneNode(true);
  grid.firstChild.querySelector(".lineup")?.remove();
  grid.firstChild.prepend(banner);
}

export function showHours(hours, zone) {
  const maxVal = Math.max(...hours);
  const peak = Math.max(1, maxVal);
  const tied = maxVal > 0 && hours.filter(n => n === maxVal).length > 1;
  const ring = $("#hour-ring");
  $("#hour-zone").textContent = zone;

  function select(hour, audible = true) {
    const count = hours[hour];
    const isPeak = maxVal > 0 && count === maxVal;
    const range = two(hour) + ":00–" + two(hour) + ":59";
    picker.value = hour;
    picker.setAttribute("aria-valuetext", range + " น. " + count + " แมตช์");
    $("#hour-status").textContent = isPeak ? (tied ? "สูงสุดร่วม" : "สูงสุด") : "เวลาเริ่มเกม";
    $("#hour-label").textContent = range;
    $("#hour-count").textContent = count + " แมตช์";
    [...ring.children].forEach((bar, i) => bar.setAttribute("aria-pressed", String(i === hour)));
    if (audible) dataTick(count / peak, isPeak);
  }

  ring.replaceChildren(...hours.map((count, i) => {
    const bar = document.createElement("button");
    bar.style.setProperty("--angle", (i * 15) + "deg");
    bar.style.setProperty("--value", count / peak);
    bar.setAttribute("aria-label", two(i) + ":00 น. " + count + " แมตช์");
    bar.tabIndex = -1;
    bar.onclick = () => select(i);
    return bar;
  }));

  $("#hour-spark").replaceChildren(...hours.map(count => {
    const line = document.createElement("i");
    line.style.height = (14 + 86 * count / peak) + "%";
    return line;
  }));

  picker.oninput = () => select(picker.valueAsNumber);
  select(maxVal > 0 ? hours.indexOf(maxVal) : 20, false);
}
