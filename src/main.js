import { chapters, findLesson, lessonFiles } from "./data/course.js";
import { vi } from "./i18n/vi.js";

const content = document.getElementById("content");
// Đăng ký bài chỉ bằng một dòng trong course.js: dựng bảng nạp từ lessonFiles thay vì
// liệt kê thủ công, để thêm bài không phải sửa mạch định tuyến.
const LESSONS = Object.fromEntries(
  Object.entries(lessonFiles).map(([id, file]) => [id, () => import(`./lessons/${file}.js`)])
);

const opened = new Set(JSON.parse(localStorage.getItem("bmg:opened") || "[]"));
function markOpened(id) {
  if (opened.has(id)) return;
  opened.add(id);
  localStorage.setItem("bmg:opened", JSON.stringify([...opened]));
}

const themeBtn = document.getElementById("theme-btn");
function syncTheme() {
  const dark = document.documentElement.dataset.theme === "dark";
  themeBtn.textContent = dark ? "Giấy" : "Đêm";
  themeBtn.setAttribute("aria-pressed", String(dark));
}
themeBtn.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  localStorage.setItem("bmg:theme", JSON.stringify(next));
  syncTheme();
});

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function home() {
  const built = chapters.reduce((n, c) => n + c.lessons.filter((l) => l.built).length, 0);
  const total = chapters.reduce((n, c) => n + c.lessons.length, 0);
  content.innerHTML = `
  <section class="hero">
    <p class="kicker">${vi.homeKicker}</p>
    <h1>${vi.homeTitle}</h1>
    <p class="lead">${vi.homeLead}</p>
    <p class="meta-line">${chapters.length} chương · ${total} bài trong lộ trình · ${built} bài đã dựng xong</p>
  </section>
  <section class="chapters">
    ${chapters.map((c) => `
      <article class="chapter">
        <header><span class="ch-n">${c.n}</span><h2>${esc(c.title)}</h2></header>
        <ol>
          ${c.lessons.map((l) => l.built
            ? `<li><a class="lesson-link" href="#/${l.id}">${esc(l.title)}<em>${vi.openLesson}</em></a></li>`
            : `<li class="planned">${esc(l.title)}<em>${vi.planned}</em></li>`).join("")}
        </ol>
      </article>`).join("")}
  </section>
  <section class="note-block">
    <h2>Vì sao có bản này</h2>
    <p>Trang <a href="https://well-kept-secrets.vercel.app/" rel="noopener">Well-Kept Secrets</a> của Dilum Sanjaya đã có
    bản tiếng Việt chính thức và miễn phí — nếu chỉ muốn học, hãy đọc bản đó. Bản này tồn tại vì lý do khác: chạy tĩnh
    trên GitHub Pages, không phụ thuộc host của người khác, nhúng được vào học liệu của học phần, và văn bản viết mới
    theo mạch lớp. Toàn bộ chữ và hình ở đây do dự án tự làm.</p>
  </section>`;
}

function about() {
  const total = chapters.reduce((n, c) => n + c.lessons.length, 0);
  content.innerHTML = `
  <section class="hero"><p class="kicker">Minh bạch nguồn gốc</p><h1>${vi.aboutTitle}</h1></section>
  <section class="note-block">
    <h2>Nguồn cảm hứng</h2>
    <p>Cách tổ chức "một bài = một chuỗi bước có sơ đồ động" học từ <em>Well-Kept Secrets</em> của Dilum Sanjaya
    (<a href="https://well-kept-secrets.vercel.app/" rel="noopener">well-kept-secrets.vercel.app</a>). Dự án gốc không
    công khai mã nguồn và không kèm giấy phép tái sử dụng, nên ở đây không có văn bản, hình vẽ hay tệp nào lấy từ trang gốc.</p>
    <h2>Nội dung</h2>
    <p>Toàn bộ lời giảng tiếng Việt là bản viết mới cùng chủ đề, không phải bản dịch. Số liệu trong mỗi bài do mô hình
    toán tính tại thời điểm bạn xem.</p>
    <h2>Giấy phép</h2>
    <p>Mã nguồn: MIT (xem <code>LICENSE</code>). Văn bản và hình tự làm: CC BY-NC-SA 4.0. Font JetBrains Mono thuộc SIL
    Open Font License 1.1, ghi nhận trong <code>THIRD_PARTY_NOTICES.md</code>.</p>
    <h2>Trạng thái</h2>
    <p>Một bài hoàn chỉnh ("Trao đổi khóa") để nghiệm thu cách trình bày; ${total - 1} bài còn lại trong lộ trình, chưa mở.</p>
  </section>`;
}

let nav = null;
let active = null;
// Bài dựng bằng import động: nếu thầy đổi trang khi mô-đun còn đang tải, lời vẽ dở
// phải bị bỏ, nếu không nó ghi đè lên trang mới.
let seq = 0;

async function lesson(id, stepArg) {
  const my = seq;
  const found = findLesson(id);
  if (!found || !found.lesson.built || !LESSONS[id]) return notFound(id);

  // Dựng khung ngay từ dữ liệu đồng bộ rồi mới chờ import: nếu để trang trống cho tới
  // khi mô-đun về, footer nhảy một cú dài (CLS 0,15 trên di động).
  content.innerHTML = `
  <article class="lesson is-loading">
    <header class="lesson-head">
      <a class="back" href="#/">← Khóa học</a>
      <div class="lesson-id">
        <p class="kicker">Chương ${found.chapter.n}. ${esc(found.chapter.title)}</p>
        <h1>${esc(found.lesson.title)}</h1>
      </div>
    </header>
    <div class="lesson-body">
      <figure class="stage-wrap"><svg id="stage" xmlns="http://www.w3.org/2000/svg" role="img" aria-busy="true"></svg></figure>
      <aside class="story"><p class="step-kicker">Đang mở bài…</p><h2 class="step-title">&nbsp;</h2><p class="step-body">&nbsp;</p></aside>
    </div>
  </article>`;

  const L = await LESSONS[id]();
  if (my !== seq) return;
  markOpened(id);

  content.innerHTML = `
  <article class="lesson">
    <header class="lesson-head">
      <a class="back" href="#/">← Khóa học</a>
      <div class="lesson-id">
        <p class="kicker">Chương ${found.chapter.n}. ${esc(found.chapter.title)}</p>
        <h1>${esc(L.meta.title)}</h1>
        <p class="sub">${esc(L.meta.sub)}</p>
      </div>
      <p class="stepcount" id="stepcount"></p>
    </header>
    <div class="lesson-body">
      <figure class="stage-wrap">
        <svg id="stage" xmlns="http://www.w3.org/2000/svg" role="img"></svg>
        <figcaption id="stage-cap"></figcaption>
      </figure>
      <aside class="story">
        <p class="step-kicker" id="step-kicker"></p>
        <h2 class="step-title" id="step-title"></h2>
        <p class="step-body" id="step-body"></p>
        <div class="rail" id="rail" role="group" aria-label="Điều hướng bước"></div>
        <section class="panel"><h3>${vi.controls}</h3><div id="controls" class="controls"></div></section>
        <section class="panel"><h3>${vi.telemetry}</h3><table class="telemetry" id="telemetry"></table></section>
        <p class="hint">${vi.keyboard}</p>
      </aside>
    </div>
  </article>`;

  const engine = L.create({ stage: document.getElementById("stage") });
  let step = Math.max(0, Math.min(L.steps.length - 1, (Number(stepArg) || 1) - 1));

  const rail = document.getElementById("rail");
  rail.innerHTML = `
    <button type="button" id="prev" class="nav-btn">← ${vi.prev}</button>
    <span class="dots" id="dots"></span>
    <button type="button" id="next" class="nav-btn primary">${vi.next} →</button>
    <button type="button" id="replay" class="nav-btn ghost" aria-label="${vi.replay}">↻ ${vi.replay}</button>`;

  // Một lần dựng điều khiển; về sau chỉ cập nhật chặn và giá trị, để đang kéo slider
  // mà dựng lại DOM thì con trỏ mất phần tử, kéo tiếp không được.
  const defs = L.controls(engine.state);
  const ctrlBox = document.getElementById("controls");
  ctrlBox.innerHTML = defs.map((c) => {
    if (c.type === "range") return `<label class="ctl range"><span>${esc(c.label)}</span>
      <input type="range" data-id="${c.id}" min="${c.min}" max="${c.max}" step="${c.step}" value="${c.value}" aria-label="${esc(c.label)}">
      <output data-out="${c.id}">${esc(c.fmt(c.value))}</output></label>`;
    if (c.type === "toggle") return `<label class="ctl toggle">
      <input type="checkbox" data-id="${c.id}" ${c.value ? "checked" : ""}><span>${esc(c.label)}</span></label>`;
    return `<button type="button" class="ctl button" data-id="${c.id}">${esc(c.label)}</button>`;
  }).join("");

  const readParams = () => {
    const out = {};
    for (const input of ctrlBox.querySelectorAll("input")) {
      out[input.dataset.id] = input.type === "checkbox" ? input.checked : Number(input.value);
    }
    return out;
  };

  function refreshControls() {
    const st = engine.state;
    for (const c of L.controls(st)) {
      const input = ctrlBox.querySelector(`[data-id="${c.id}"]`);
      if (!input) continue;
      if (c.type === "range") {
        input.min = c.min; input.max = c.max;
        input.value = Math.min(Number(input.value), c.max);
        const out = ctrlBox.querySelector(`[data-out="${c.id}"]`);
        out.textContent = c.fmt(Number(input.value));
      } else if (c.type === "toggle") input.checked = !!c.value;
    }
    return st;
  }

  function sync() {
    engine.setParams(readParams());
    refreshControls();
    paint();
  }

  function paint() {
    // Lời giảng đọc từ trạng thái dẫn xuất (p, A, B, khóa chung) — tham số thô chỉ đủ cho điều khiển.
    const st = engine.derived;
    const s = L.steps[step];
    document.getElementById("step-kicker").textContent = s.kicker;
    document.getElementById("step-title").textContent = s.title;
    document.getElementById("step-body").textContent = s.body(st);
    document.getElementById("stepcount").textContent = vi.stepOf(step, L.steps.length);
    document.getElementById("stage-cap").textContent = s.title;
    const dots = document.getElementById("dots");
    dots.innerHTML = L.steps.map((x, i) =>
      `<button type="button" class="dot-btn ${i === step ? "on" : ""}" data-i="${i}" aria-label="Bước ${i + 1}: ${esc(x.title)}"></button>`).join("");
    document.getElementById("prev").disabled = step === 0;
    document.getElementById("next").disabled = step === L.steps.length - 1;
    document.getElementById("telemetry").innerHTML = engine.telemetry()
      .map((r) => `<tr><th>${esc(r.k)}</th><td class="v ${r.tone || ""}">${esc(r.v)}</td></tr>`).join("");
    history.replaceState(null, "", `#/${id}/${step + 1}`);
  }

  function go(i, { animate = true } = {}) {
    step = Math.max(0, Math.min(L.steps.length - 1, i));
    engine.setStep(step, { animate });
    paint();
  }

  ctrlBox.addEventListener("input", sync);
  ctrlBox.addEventListener("change", sync);
  ctrlBox.addEventListener("click", (e) => { if (e.target.dataset.id === "brute") engine.brute(); });
  document.getElementById("dots").addEventListener("click", (e) => {
    if (e.target.dataset.i !== undefined) go(Number(e.target.dataset.i));
  });
  document.getElementById("prev").addEventListener("click", () => go(step - 1));
  document.getElementById("next").addEventListener("click", () => go(step + 1));
  document.getElementById("replay").addEventListener("click", () => go(step));

  nav = {
    next: () => go(step + 1),
    prev: () => go(step - 1),
    to: (i) => go(i),
    replay: () => go(step),
  };

  active = engine;
  refreshControls();
  go(step, { animate: false });
  setTimeout(() => { if (my === seq) go(step, { animate: true }); }, 140);
}

function notFound(id) {
  content.innerHTML = `<section class="hero"><p class="kicker">Chưa có</p><h1>Bài “${esc(id)}” chưa được dựng</h1>
  <p class="lead">Quay lại <a href="#/">danh sách bài</a>.</p></section>`;
}

function route() {
  const [id, step] = location.hash.replace(/^#\/?/, "").split("/");
  seq += 1;
  nav = null;
  if (active) { active.destroy(); active = null; }
  document.querySelectorAll(".topnav a").forEach((a) => {
    const on = a.dataset.nav === "home" ? Boolean(id) && id !== "gioi-thieu" : id === "gioi-thieu";
    if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  if (!id) return home();
  if (id === "gioi-thieu") return about();
  return lesson(id, step);
}

window.addEventListener("hashchange", route);
window.addEventListener("keydown", (e) => {
  if (!nav) return;
  if (e.target.matches("input, textarea, select")) return;
  if (e.key === "ArrowRight") { e.preventDefault(); nav.next(); }
  else if (e.key === "ArrowLeft") { e.preventDefault(); nav.prev(); }
  else if (/^[1-9]$/.test(e.key)) { e.preventDefault(); nav.to(Number(e.key) - 1); }
  else if (e.key === "r" || e.key === "R") { e.preventDefault(); nav.replay(); }
});

syncTheme();
route();
