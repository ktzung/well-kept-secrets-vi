// Sân khấu SVG: một vòng requestAnimationFrame duy nhất, tween theo thuộc tính,
// tôn trọng prefers-reduced-motion, tự dừng khi tab ẩn hoặc khi rời bài.

const NS = "http://www.w3.org/2000/svg";

export function el(tag, attrs = {}, children = []) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined) continue;
    node.setAttribute(k, String(v));
  }
  for (const c of [].concat(children)) {
    if (c === null || c === undefined) continue;
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

export function text(value, attrs = {}) {
  const node = el("text", attrs);
  node.textContent = value;
  return node;
}

export const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const jobs = new Set();
let running = false;
let visible = true;

function tick(now) {
  running = false;
  if (!visible) return;
  for (const job of [...jobs]) {
    if (job.dead) { jobs.delete(job); continue; }
    if (!job.start) job.start = now;
    const t = job.dur > 0 ? Math.min(1, (now - job.start) / job.dur) : 1;
    job.step(job.ease ? job.ease(t) : t);
    if (t >= 1) { job.dead = true; jobs.delete(job); job.done && job.done(); }
  }
  if (jobs.size) { running = true; requestAnimationFrame(tick); }
}

function ensureLoop() {
  if (running || !visible || !jobs.size) return;
  running = true;
  requestAnimationFrame(tick);
}

document.addEventListener("visibilitychange", () => {
  visible = !document.hidden;
  if (visible) ensureLoop();
});

// dur = 0 hoặc reduced-motion: nhảy thẳng tới trạng thái cuối.
export function tween({ from = 0, to = 1, dur = 600, ease, step, done }) {
  if (reducedMotion() || dur <= 0) { step(to); done && done(); return { cancel() {} }; }
  const lerp = (v) => from + (to - from) * v;
  // `done` phải nằm trong job: tick() gọi job.done() khi kết thúc, thiếu nó thì mọi lời hẹn
  // kết thúc diễn hoạ (gói mờ dần rồi gỡ) im lặng không chạy ở chế độ có hoạt hình.
  const job = { start: 0, dur, ease, dead: false, done, step: (v) => step(lerp(v)) };
  jobs.add(job);
  ensureLoop();
  return {
    cancel() { job.dead = true; jobs.delete(job); },
  };
}

export const easeOut = (t) => 1 - Math.pow(1 - t, 3);
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// Điểm trên đường tròn đơn vị, góc 0 ở đỉnh, quay theo chiều kim đồng hồ.
export function ringPoint(cx, cy, r, frac) {
  const a = frac * Math.PI * 2 - Math.PI / 2;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
}

export function fade(node, { from = 0, to = 1, dur = 320, delay = 0 } = {}) {
  node.style.opacity = String(from);
  const run = () => tween({ from, to, dur, ease: easeOut, step: (v) => { node.style.opacity = String(v); } });
  if (delay > 0 && !reducedMotion()) setTimeout(run, delay); else run();
}

export function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

export function cancelAll() { for (const j of jobs) j.dead = true; jobs.clear(); }
