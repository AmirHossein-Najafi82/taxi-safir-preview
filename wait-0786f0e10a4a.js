const DURATION = 180_000;
const persian = new Intl.NumberFormat("fa-IR", { useGrouping: false });
const activeStatuses = new Set(["new", "claimed", "contacted", "quoted"]);
const track = [
  { coinLane: 1, blockedLanes: [] },
  { coinLane: 0, blockedLanes: [] },
  { coinLane: 2, blockedLanes: [1] },
  { coinLane: 1, blockedLanes: [2] },
  { coinLane: 2, blockedLanes: [0] },
  { coinLane: 0, blockedLanes: [2] },
  { coinLane: 1, blockedLanes: [0] },
  { coinLane: 0, blockedLanes: [1] },
  { coinLane: 2, blockedLanes: [0] },
  { coinLane: 1, blockedLanes: [0, 2] },
  { coinLane: 0, blockedLanes: [1] },
  { coinLane: 1, blockedLanes: [0, 2] },
];
const metersPerWave = 80;
const baseTravelMs = 1_850;
const distanceAtTopSpeed = 800;
const maxSpeedIncrease = .55;
const arrival = .88;

export const taxiGameInstructions = "با دکمه‌های چپ و راست از مانع‌ها رد شوید و چراغ‌های زرد را بگیرید.";

export function waitCopy(status, remainingMs) {
  if (status === "coordinated") {
    return { title: "تاکسی شما هماهنگ شد", detail: "هماهنگ‌کننده جزئیات خودرو و حرکت را با شما در میان می‌گذارد.", finished: true };
  }
  if (status === "completed") {
    return { title: "سفر انجام شد", detail: "برای راهنمایی بیشتر به پشتیبانی سفر مراجعه کنید.", finished: true };
  }
  if (status === "cancelled" || status === "unavailable") {
    return { title: status === "cancelled" ? "درخواست لغو شد" : "پیگیری در این مرورگر در دسترس نیست",
      detail: "پشتیبانی سفر می‌تواند وضعیت درخواست را بررسی کند.", finished: true };
  }
  if (status === "sampleReady") {
    return { title: "تاکسی نمونه هماهنگ شد", detail: "این مرحله نتیجهٔ آزمایشی هماهنگی را نشان می‌دهد.", finished: true };
  }
  if (remainingMs <= 0) {
    return { title: "پیگیری درخواست ادامه دارد", detail: "بازهٔ سه‌دقیقه‌ای به پایان رسید. هماهنگ‌کننده پس از پیدا شدن خودرو تماس می‌گیرد.", finished: false };
  }
  return { title: "در حال هماهنگی تاکسی", detail: "هماهنگ‌کننده با شمارهٔ ثبت‌شده با شما تماس می‌گیرد.", finished: false };
}

export function formatWaitClock(milliseconds) {
  const seconds = Math.ceil(Math.max(0, milliseconds) / 1000);
  const time = String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
  return time.replace(/[0-9]/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
}

function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

function taxiGame(game, signal) {
  const scene = game.querySelector("[data-game-scene]");
  const road = game.querySelector("[data-game-road]");
  const taxi = game.querySelector("[data-game-taxi]");
  const coin = game.querySelector("[data-game-coin]");
  const obstacles = Array.from(game.querySelectorAll("[data-game-obstacle]"));
  const markers = [coin, ...obstacles];
  const scoreOutput = game.querySelector("[data-game-score]");
  const distanceOutput = game.querySelector("[data-game-distance]");
  const toggle = game.querySelector("[data-game-toggle]");
  const help = game.querySelector("[data-game-help]");
  const directions = Array.from(game.querySelectorAll("[data-game-direction]"));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0;
  let lastFrame = null;
  let lane = 1;
  let lastWave = -1;
  let resolved = false;
  let score = 0;
  let distance = 0;
  let travel = 0;

  function measure() {
    travel = Math.max(0, road.clientHeight - taxi.offsetHeight - 20);
  }

  function stop(label = "دوباره بازی کنید") {
    cancelAnimationFrame(frame);
    frame = 0;
    for (const marker of markers) marker.hidden = true;
    game.dataset.playing = "false";
    setText(toggle, label);
    for (const control of directions) control.disabled = true;
  }

  function draw(now) {
    const elapsed = lastFrame === null ? 0 : Math.min(64, now - lastFrame);
    lastFrame = now;
    const speed = 1 + Math.min(1, distance / distanceAtTopSpeed) * maxSpeedIncrease;
    distance += elapsed * metersPerWave * speed / baseTravelMs;
    const waveIndex = Math.floor(distance / metersPerWave);
    if (waveIndex >= track.length) {
      setText(distanceOutput, persian.format(track.length * metersPerWave));
      stop();
      setText(help, "امتیاز این دور " + persian.format(score) + " شد.");
      return;
    }
    setText(distanceOutput, persian.format(Math.floor(distance / 5) * 5));
    const wave = track[waveIndex];
    const position = (distance % metersPerWave) / metersPerWave;
    if (waveIndex !== lastWave) {
      lastWave = waveIndex;
      resolved = false;
      coin.hidden = false;
      coin.dataset.lane = String(wave.coinLane);
      obstacles.forEach((obstacle, index) => {
        const blockedLane = wave.blockedLanes[index];
        obstacle.hidden = blockedLane === undefined;
        if (blockedLane !== undefined) obstacle.dataset.lane = String(blockedLane);
      });
    }
    if (!resolved && position >= arrival) {
      resolved = true;
      if (wave.blockedLanes.includes(lane)) {
        stop();
        setText(help, "با مانع برخورد کردید. برای شروع یک دور تازه، دوباره بازی کنید.");
        return;
      }
      if (lane === wave.coinLane) {
        coin.hidden = true;
        score += 1;
        setText(scoreOutput, persian.format(score));
      }
    }
    const offset = Math.round((reduced.matches ? arrival : position) * travel);
    road.style.setProperty("--marker-y", offset + "px");
    road.style.setProperty("--road-offset", (distance % 36) + "px");
    frame = requestAnimationFrame(draw);
  }

  function move(delta) {
    if (!frame) return;
    lane = Math.max(0, Math.min(2, lane + delta));
    taxi.dataset.lane = String(lane);
  }

  toggle.addEventListener("click", () => {
    if (frame) {
      stop();
      return;
    }
    lane = 1;
    taxi.dataset.lane = "1";
    score = 0;
    distance = 0;
    lastWave = -1;
    lastFrame = null;
    measure();
    setText(scoreOutput, "۰");
    setText(distanceOutput, "۰");
    setText(toggle, "توقف بازی");
    setText(help, taxiGameInstructions);
    for (const control of directions) control.disabled = false;
    game.dataset.playing = "true";
    frame = requestAnimationFrame(draw);
    scene.focus({ preventScroll: true });
  }, { signal });

  for (const control of directions) {
    control.addEventListener("click", () => move(Number(control.dataset.gameDirection)), { signal });
  }
  game.addEventListener("keydown", (event) => {
    if (!frame || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    move(event.key === "ArrowLeft" ? -1 : 1);
  }, { signal });
  window.addEventListener("resize", measure, { signal });

  return {
    pause() { if (frame) stop(); },
    close() {
      if (frame) stop();
      toggle.disabled = true;
      if (score > 0) setText(help, "امتیاز این دور " + persian.format(score) + " شد.");
    },
  };
}

/**
 * @param {HTMLElement} root
 * @param {{status: string, remainingMs: number, route: string[], demo?: boolean, refresh?: (signal: AbortSignal) => Promise<{status: string, remainingMs: number, route: string[]}>}} request
 */
export function connectUrgentWait(root, request) {
  const events = new AbortController();
  const countdown = root.querySelector("[data-wait-countdown]");
  const time = root.querySelector("[data-wait-time]");
  const progress = root.querySelector("[data-wait-progress]");
  const heading = root.querySelector("[data-wait-heading]");
  const message = root.querySelector("[data-wait-message]");
  const route = root.querySelector("[data-wait-route]");
  const game = taxiGame(root.querySelector("[data-wait-game]"), events.signal);
  let status = request.status;
  let deadline = performance.now() + request.remainingMs;
  let ticker = 0;
  let pollTimer = 0;
  let checking = false;

  setText(route, request.route.join(" به "));
  root.querySelector("[data-wait-route-wrap]").hidden = !request.route.length;

  function drawStatus() {
    const left = Math.max(0, deadline - performance.now());
    if (request.demo && left === 0 && activeStatuses.has(status)) status = "sampleReady";
    const copy = waitCopy(status, left);
    root.dataset.waitState = status;
    countdown.hidden = copy.finished;
    setText(time, formatWaitClock(left));
    progress.value = Math.min(DURATION, Math.ceil(left / 1000) * 1000);
    setText(heading, copy.title);
    setText(message, copy.detail);
    if (copy.finished) game.close();
    if (copy.finished || left === 0) {
      clearInterval(ticker);
      ticker = 0;
    }
  }

  async function refreshStatus() {
    if (!request.refresh || checking || document.hidden || events.signal.aborted || !activeStatuses.has(status)) return;
    checking = true;
    try {
      const data = await request.refresh(AbortSignal.any([events.signal, AbortSignal.timeout(6500)]));
      if (events.signal.aborted) return;
      status = data.status;
      deadline = Math.min(deadline, performance.now() + data.remainingMs);
      drawStatus();
    } catch (error) {
      if (!events.signal.aborted && error?.status === 404) {
        status = "unavailable";
        drawStatus();
      }
    } finally {
      checking = false;
      if (!document.hidden && !events.signal.aborted && activeStatuses.has(status)) {
        pollTimer = window.setTimeout(refreshStatus, performance.now() < deadline ? 7000 : 15000);
      }
    }
  }

  function syncVisibility() {
    clearTimeout(pollTimer);
    clearInterval(ticker);
    ticker = 0;
    if (document.hidden) {
      game.pause();
      return;
    }
    drawStatus();
    if (activeStatuses.has(status) && performance.now() < deadline) ticker = window.setInterval(drawStatus, 250);
    void refreshStatus();
  }

  document.addEventListener("visibilitychange", syncVisibility, { signal: events.signal });
  syncVisibility();
  root.dataset.waitReady = "true";

  return () => {
    events.abort();
    clearTimeout(pollTimer);
    clearInterval(ticker);
    game.pause();
  };
}
