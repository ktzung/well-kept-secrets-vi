// Bài: Trao đổi khóa (Diffie–Hellman).
// Nội dung do dự án tự viết. Mọi con số trong lời giảng sinh từ modmath.js, không gõ tay.

import { el, text, tween, fade, clear, ringPoint, easeOut, easeInOut, reducedMotion } from "../lib/stage.js";
import { modPow, discreteLog, order, powerCycle, bits, bruteSeconds, humanSeconds } from "../lib/modmath.js";

const PRIMES = [11, 17, 23, 29, 37, 47];
const W = 960;
const H = 700;
const RING = { cx: 480, cy: 402, r: 132 };
const ALICE = { x: 118, y: 132 };
const BOB = { x: 842, y: 132 };
const EVE = { x: 480, y: 86 };
const WIRE_Y = 176;

export const meta = {
  id: "trao-doi-khoa",
  chapter: 3,
  title: "Trao đổi khóa",
  sub: "Hai người lạ cùng tạo ra một bí mật ngay trước mắt kẻ nghe",
  minutes: 9,
};

const N = (v) => Number(v);

function stateOf(s) {
  const p = BigInt(PRIMES[s.pIdx]);
  const g = BigInt(s.g);
  const a = BigInt(s.a);
  const b = BigInt(s.b);
  const A = modPow(g, a, p);
  const B = modPow(g, b, p);
  const shared = modPow(B, a, p);
  const sharedCheck = modPow(A, b, p);
  const ord = order(g, p);
  const eve = s.eve;
  // Eve đứng giữa: cô ta dựng hai kênh riêng, mỗi kênh với một khóa chung khác.
  const e = (p - 1n) / 2n || 1n;
  const Ea = modPow(g, e, p);
  const Eb = Ea;
  const sAlice = modPow(Eb, a, p);
  const sBob = modPow(Ea, b, p);
  return { p, g, a, b, A, B, shared, sharedCheck, ord, eve, e, Ea, sAlice, sBob };
}

export const initialState = { pIdx: 2, g: 5, a: 6, b: 15, eve: false };

export function controls(s) {
  const p = PRIMES[s.pIdx];
  return [
    { type: "range", id: "pIdx", label: "Số nguyên tố p", min: 0, max: PRIMES.length - 1, step: 1, value: s.pIdx, fmt: (v) => String(PRIMES[v]) },
    { type: "range", id: "g", label: "Cơ số g", min: 2, max: Math.max(2, p - 2), step: 1, value: s.g, fmt: (v) => String(v) },
    { type: "range", id: "a", label: "Số riêng của Alice (a)", min: 2, max: p - 2, step: 1, value: s.a, fmt: (v) => String(v) },
    { type: "range", id: "b", label: "Số riêng của Bob (b)", min: 2, max: p - 2, step: 1, value: s.b, fmt: (v) => String(v) },
    { type: "toggle", id: "eve", label: "Eve chặn giữa đường", value: s.eve },
    { type: "button", id: "brute", label: "Đếm thử như Eve" },
  ];
}

export const steps = [
  {
    id: "tinhhuong",
    kicker: "Tình huống",
    title: "Hai người chưa từng gặp nhau",
    body: () =>
      "Alice ở Hà Nội, Bob ở Đà Nẵng, giữa họ là một đường dây mà ai cũng có thể nghe trộm. Hai người chưa từng nói chuyện, nên chưa có sẵn bí mật chung — mà muốn mã hóa thì phải có khóa chung trước đã. Các bạn sẽ thấy cách tạo ra một khóa như thế mà không cần gửi khóa đi.",
  },
  {
    id: "congnhat",
    kicker: "Của chung",
    title: "p và g công khai, không ai phải giấu",
    body: (s) =>
      `Cả hai thỏa thuận một số nguyên tố p = ${N(s.p)} và một cơ số g = ${N(s.g)}. Hai số này nằm lộ trên đường dây, Eve đọc được cũng không sao. Điểm tựa là phép luỹ thừa theo mod ${N(s.p)}: cứ nhân thêm ${N(s.g)} là nhảy sang một vị trí khác trên vòng ${N(s.p)} điểm, và chu kỳ của ${N(s.g)} dài tới ${N(s.ord.k)} bước — không theo trật tự nào dễ đoán.`,
  },
  {
    id: "riban",
    kicker: "Của riêng",
    title: "Mỗi người giữ một số mũ",
    body: (s) =>
      `Alice giữ bí mật a = ${N(s.a)}, Bob giữ bí mật b = ${N(s.b)}. Hai số này không rời máy. Toàn bộ độ an toàn nằm ở một chiều duy nhất: từ ${N(s.g)}^${N(s.a)} mod ${N(s.p)} suy ngược về ${N(s.a)} là bài toán log rời rạc, và chưa ai tìm được thuật toán hiệu quả cho số lớn.`,
  },
  {
    id: "tron",
    kicker: "Trộn",
    title: "Bí mật nhân với công khai",
    body: (s) =>
      `Alice tính A = ${N(s.g)}^${N(s.a)} mod ${N(s.p)} = ${N(s.A)}: đếm trên vòng, nhảy ${N(s.a)} bước rồi đáp ở vị trí ${N(s.A)}. Bob làm y hệt với b = ${N(s.b)} và được B = ${N(s.B)}. Cả hai giá trị này đều gửi ra ngoài được, vì muốn ngược từ ${N(s.A)} về ${N(s.a)} thì phải thử tới cỡ ${N(s.p)} khả năng.`,
  },
  {
    id: "trao",
    kicker: "Trao đổi",
    title: "A và B đi qua đường hở",
    body: (s) =>
      `A bay sang Bob, B bay sang Alice. Eve chụp cả hai gói: cô ta biết đủ p = ${N(s.p)}, g = ${N(s.g)}, A = ${N(s.A)}, B = ${N(s.B)}. Thứ cô ta không có là ${N(s.a)} và ${N(s.b)} — và thiếu hai số mũ đó thì chưa ra khóa.`,
  },
  {
    id: "khop",
    kicker: "Khớp",
    title: "Hai phép tính khác nhau, một kết quả",
    body: (s) =>
      `Alice nhận B nên tính s = ${N(s.B)}^${N(s.a)} mod ${N(s.p)} = ${N(s.shared)}. Bob nhận A nên tính s = ${N(s.A)}^${N(s.b)} mod ${N(s.p)} = ${N(s.sharedCheck)}. Hai biểu thức khác nhau nhưng cùng ra một số, vì luỹ thừa giao hoán theo số mũ: (${N(s.g)}^${N(s.b)})^${N(s.a)} = (${N(s.g)}^${N(s.a)})^${N(s.b)}. Từ lúc này ${N(s.shared)} là khóa đối xứng của hai người, và nó chưa từng đi qua mạng.`,
  },
  {
    id: "gioihan",
    kicker: "Giới hạn",
    title: "Eve chịu khó đếm — và cái giá của việc không xác thực",
    body: (s) => {
      const tries = N(s.p);
      // p 2048 bit: vét cạn số mũ phải thử tới ~2^2048 khả năng. Đổi sang log10 để nói
      // được bằng con số, vì 2^2048 tràn mọi số thực dấu phẩy động trong JS.
      const log10Tries = 2048 * Math.log10(2);
      const log10Secs = log10Tries - 18; // 10^18 phép thử mỗi giây: mức siêu hư cấu, vẫn không đủ
      const line = s.eve
        ? `Nhưng nút "Eve chặn giữa" đang bật, và đó mới là lỗ hổng thật: Eve không giải mã gì cả, cô ta chỉ đổi khóa. Alice nói với Eve mà tưởng là Bob — khóa chung ${N(s.sAlice)}; Bob nói với Eve mà tưởng là Alice — khóa chung ${N(s.sBob)}. Hai kênh khác nhau, và cả hai đều tin là mình an toàn. Trao đổi khóa tự nó không chứng minh ai đang ở đầu dây bên kia; muốn có chuyện đó cần chữ ký số.`
        : `Trao đổi khóa tạo ra bí mật chung nhưng không chứng minh ai đang ở đầu dây bên kia. Một kẻ chặn giữa có thể tự dựng hai kênh riêng với hai người, và không ai thấy gì lạ. Bật "Eve chặn giữa" để xem đúng kịch bản đó.`;
      return `Với p = ${N(s.p)}, Eve vét cạn được thật: bấm "Đếm thử như Eve" để xem cô ta phải nhảy bao nhiêu lần mới tìm ra a = ${N(s.a)}. Ở cỡ ${tries} phép thì chuyện đó nhanh hơn một cái nhấp nháy. Cùng phép đếm ấy với nhóm 2048 bit phải thử tới khoảng 10^${Math.round(log10Tries)} khả năng — kể cả khi có 10^18 phép mỗi giây vẫn cần cỡ 10^${Math.round(log10Secs)} giây, gấp hàng trăm chữ số không lần tuổi vũ trụ. ${line}`;
    },
  },
];

// ---------------------------------------------------------------- vẽ

export function create(host) {
  const { stage } = host;
  let s = initialState;
  let step = 0;
  let cancels = [];
  // Hẹn giờ vẽ cũng phải bị hủy khi vẽ lại: không thì lời hẹn của lần trước vẫn chạy,
  // thả thêm gói mồ côi đè lên gói hiện tại.
  let timers = [];
  const flush = () => { for (const c of cancels) c.cancel(); cancels = []; for (const h of timers) clearTimeout(h); timers = []; };
  // s chỉ giữ chỉ số pIdx; số nguyên tố phải lấy qua mô hình, đọc s.p là undefined.
  const pNow = () => Number(stateOf(s).p);

  const layer = {};
  function build() {
    clear(stage);
    stage.setAttribute("viewBox", `0 0 ${W} ${H}`);
    stage.setAttribute("role", "img");

    layer.actors = el("g", { class: "l-actors" });
    layer.wire = el("g", { class: "l-wire" });
    layer.ring = el("g", { class: "l-ring" });
    layer.marks = el("g", { class: "l-marks" });
    layer.packets = el("g", { class: "l-packets" });
    layer.eve = el("g", { class: "l-eve" });
    layer.note = el("g", { class: "l-note" });
    stage.append(layer.actors, layer.wire, layer.ring, layer.marks, layer.packets, layer.eve, layer.note);

    drawActors();
    drawWire();
    drawRing();
  }

  function person(g, at, name, tone) {
    const grp = el("g", { transform: `translate(${at.x} ${at.y})` });
    grp.append(
      el("circle", { r: 21, class: `head ${tone}` }),
      el("path", { d: "M-31 46 C-31 22 31 22 31 46", class: `body ${tone}` }),
      text(name, { y: 70, "text-anchor": "middle", class: "name" }),
    );
    g.appendChild(grp);
    return grp;
  }

  function drawActors() {
    person(layer.actors, ALICE, "Alice", "alice");
    person(layer.actors, BOB, "Bob", "bob");
    // Eve: kẻ nghe, vẽ cao hơn đường dây.
    const e = el("g", { transform: `translate(${EVE.x} ${EVE.y})`, class: "eve-node" });
    e.append(
      el("circle", { r: 17, class: "head eve" }),
      el("path", { d: "M-25 38 C-25 17 25 17 25 38", class: "body eve" }),
      text("Eve", { y: 58, "text-anchor": "middle", class: "name eve" }),
    );
    layer.eve.appendChild(e);
    for (const [x1, y1, x2, y2] of [[EVE.x - 14, EVE.y + 26, ALICE.x + 40, WIRE_Y - 6], [EVE.x + 14, EVE.y + 26, BOB.x - 40, WIRE_Y - 6]]) {
      layer.eve.appendChild(el("path", { d: `M${x1} ${y1} L${x2} ${y2}`, class: "tap-line" }));
    }
    layer.eve.style.opacity = "0";
  }

  function drawWire() {
    layer.wire.append(
      el("path", { d: `M${ALICE.x + 46} ${WIRE_Y} H${BOB.x - 46}`, class: "wire" }),
      // Nhãn đặt dưới hai làn bay (làn dưới chạm y=WIRE_Y+28): để trên dây thì gói A→B
      // quét đúng chữ giữa lúc bay.
      text("đường dây công cộng", { x: (ALICE.x + BOB.x) / 2, y: WIRE_Y + 52, "text-anchor": "middle", class: "cap" }),
    );
    layer.break = el("g", { class: "wire-break" });
    layer.break.append(
      el("path", { d: `M${(ALICE.x + BOB.x) / 2 - 26} ${WIRE_Y - 12} l18 24 M${(ALICE.x + BOB.x) / 2 + 2} ${WIRE_Y - 12} l-18 24`, class: "slash" }),
    );
    layer.break.style.opacity = "0";
    layer.wire.appendChild(layer.break);
  }

  function drawRing() {
    const p = pNow();
    clear(layer.ring);
    clear(layer.marks);
    layer.ring.append(el("circle", { cx: RING.cx, cy: RING.cy, r: RING.r, class: "ring-line" }));
    layer.tickGroup = el("g", {});
    layer.ring.appendChild(layer.tickGroup);
    // Nhãn cách quãng: 23 vạch mà đánh số cả 23 thì chữ chồng lên nhau thành một đám.
    const every = p <= 14 ? 1 : Math.ceil(p / 12);
    for (let k = 0; k < p; k += 1) {
      const [x1, y1] = ringPoint(RING.cx, RING.cy, RING.r - 7, k / p);
      const [x2, y2] = ringPoint(RING.cx, RING.cy, RING.r + 7, k / p);
      const [lx, ly] = ringPoint(RING.cx, RING.cy, RING.r + 24, k / p);
      layer.tickGroup.append(el("line", { x1, y1, x2, y2, class: "tick" }));
      if (k % every === 0) {
        layer.tickGroup.append(text(String(k), { x: lx, y: ly + 4, "text-anchor": "middle", class: "tick-label" }));
      }
    }
    layer.ring.append(
      text(`vòng số học mod ${p}`, { x: RING.cx, y: RING.cy - 8, "text-anchor": "middle", class: "cap big" }),
      text(`${N(s.g)} mũ`, { x: RING.cx, y: RING.cy + 16, "text-anchor": "middle", class: "cap" }),
    );
    layer.ring.style.opacity = "0";

    layer.hop = el("circle", { r: 7, class: "hop" });
    layer.hop.style.opacity = "0";
    layer.marks.appendChild(layer.hop);
    layer.trail = el("path", { class: "trail" });
    layer.marks.insertBefore(layer.trail, layer.hop);

    layer.A = markChip("A", "alice");
    layer.B = markChip("B", "bob");
    layer.S = markChip("s", "gold");
    layer.S2 = markChip("s₂", "eve");
    for (const m of [layer.A, layer.B, layer.S, layer.S2]) m.g.style.opacity = "0";
  }

  function markChip(label, tone) {
    const g = el("g", { class: `mark ${tone}` });
    g.append(
      el("circle", { r: 15, class: "mark-dot" }),
      text(label, { y: 5, "text-anchor": "middle", class: "mark-label" }),
    );
    layer.marks.appendChild(g);
    return { g, x: 0, y: 0 };
  }

  function place(mark, value) {
    const p = pNow();
    const [x, y] = ringPoint(RING.cx, RING.cy, RING.r, (N(value) % p) / p);
    mark.x = x; mark.y = y;
    mark.g.setAttribute("transform", `translate(${x} ${y})`);
  }

  // Chữ trong SVG không tự xuống dòng, nên ngắt tay theo từ: một câu dài vẫn nằm gọn
  // trong bản vẽ, không tràn ra mép.
  function wrapWords(str, max) {
    const lines = [];
    let line = "";
    for (const w of String(str).split(" ")) {
      if (line && (line + " " + w).length > max) { lines.push(line); line = w; }
      else line = line ? `${line} ${w}` : w;
    }
    if (line) lines.push(line);
    return lines;
  }

  function note(str, { warn = false, sub = null } = {}) {
    clear(layer.note);
    const lines = wrapWords(str, 88);
    const t = el("text", { x: W / 2, y: 590, "text-anchor": "middle", class: warn ? "note warn" : "note" });
    lines.forEach((ln, i) => t.appendChild(el("tspan", { x: W / 2, dy: i === 0 ? 0 : 20 }, ln)));
    layer.note.appendChild(t);
    fade(t, { dur: 260 });
    if (sub) {
      layer.note.appendChild(
        text(sub, { x: W / 2, y: 590 + lines.length * 20 + 8, "text-anchor": "middle", class: "note sub" }),
      );
    }
  }

  // Nhảy luỹ thừa g^1..g^exp trên vòng, để lại dấu mờ.
  function hopTo(exp, colour, done) {
    const p = pNow();
    const g = N(s.g);
    const cycle = powerCycle(BigInt(g), BigInt(p), N(exp));
    layer.hop.setAttribute("class", `hop ${colour}`);
    layer.hop.style.opacity = "1";
    const pts = cycle.map((v, i) => ringPoint(RING.cx, RING.cy, RING.r, N(v) / p));
    const start = ringPoint(RING.cx, RING.cy, RING.r, 0);
    const seq = [start, ...pts];
    layer.trail.setAttribute("stroke", colour === "alice" ? "var(--alice)" : colour === "bob" ? "var(--bob)" : "var(--gold)");
    layer.trail.setAttribute("d", `M${seq[0][0]} ${seq[0][1]}`);
    let i = 0;
    const per = reducedMotion() ? 0 : Math.max(70, 620 / Math.max(1, seq.length - 1));
    const walk = () => {
      if (i >= seq.length - 1) {
        tween({ from: 1, to: 0, dur: 420, step: (v) => { layer.hop.style.opacity = String(v); layer.trail.style.opacity = String(v * 0.7); } });
        done && done();
        return;
      }
      i += 1;
      const [x, y] = seq[i];
      layer.trail.setAttribute("d", layer.trail.getAttribute("d") + ` L${x} ${y}`);
      layer.trail.style.opacity = "0.7";
      tween({ dur: per, ease: easeOut, from: 0, to: 1, step: (v) => {
        const [px, py] = seq[i - 1];
        layer.hop.setAttribute("cx", px + (x - px) * v);
        layer.hop.setAttribute("cy", py + (y - py) * v);
      }, done: walk });
    };
    walk();
    cancels.push({ cancel: () => { i = seq.length; } });
  }

  function packet(from, to, label, tone, lane) {
    const w = 22 + label.length * 9;
    // Lùi vào trong theo chiều bay; inset một chiều sẽ đẩy gói ngược ra ngoài mép.
    const dir = to.x > from.x ? 1 : -1;
    const x0 = from.x + 46 * dir, x1 = to.x - 46 * dir;
    // Hai gói đi ngược chiều trên cùng đường dây: tách làn để lúc giao nhau không đè chữ.
    const y = WIRE_Y + lane;
    // Transform ban đầu phải có ngay khi node vào cây: tween chỉ kịp dời node ở frame kế
    // tiếp, nên thiếu nó thì một frame vẽ gói ở góc gốc trên trái.
    const g = el("g", { class: `packet ${tone}`, transform: `translate(${x0} ${y})` });
    g.append(el("rect", { x: -w / 2, y: -13, width: w, height: 26, rx: 13 }), text(label, { y: 5, "text-anchor": "middle", class: "packet-label" }));
    layer.packets.appendChild(g);
    tween({ from: x0, to: x1, dur: reducedMotion() ? 0 : 900, ease: easeInOut, step: (v) => g.setAttribute("transform", `translate(${v} ${y})`), done: () => {
      fade(g, { from: 1, to: 0, dur: 260, delay: 320 });
      timers.push(setTimeout(() => g.remove(), 700));
    } });
  }

  function show(node, on, delay = 0) {
    if (on) fade(node, { from: N(node.style.opacity || 0), to: 1, dur: 300, delay });
    else node.style.opacity = "0";
  }

  function render(animate = true) {
    flush();
    clear(layer.packets);
    clear(layer.note);
    const st = stateOf(s);
    const late = (fn, ms) => {
      if (!animate || reducedMotion()) { fn(); return null; }
      const h = setTimeout(() => { timers = timers.filter((t) => t !== h); fn(); }, ms);
      timers.push(h);
      return h;
    };

    // Vòng số học xuất hiện từ bước 2.
    show(layer.ring, step >= 1);
    show(layer.eve, st.eve || step === 0 || step >= 4);
    show(layer.A.g, step >= 3);
    show(layer.B.g, step >= 3);
    show(layer.S.g, step >= 5 && !st.eve);
    show(layer.S2.g, step >= 6 && st.eve);
    layer.break.style.opacity = st.eve && step >= 6 ? "1" : "0";

    place(layer.A, st.A);
    place(layer.B, st.B);
    place(layer.S, st.shared);
    place(layer.S2, st.sAlice);

    stage.setAttribute("aria-label", ariaFor(st));

    if (step === 0) {
      note("chưa có khóa chung — làm sao tạo ra một bí mật mà không gửi bí mật đi?");
    } else if (step === 1) {
      note(`p = ${N(st.p)}  ·  g = ${N(st.g)}  ·  chu kỳ của g dài ${N(st.ord.k)} bước`);
      if (animate) late(() => hopTo(4n, "gold"), 260);
    } else if (step === 2) {
      note(`a = ${N(st.a)} và b = ${N(st.b)} không rời máy`);
    } else if (step === 3) {
      note(`A = ${N(st.g)}^${N(st.a)} mod ${N(st.p)} = ${N(st.A)}   ·   B = ${N(st.g)}^${N(st.b)} mod ${N(st.p)} = ${N(st.B)}`);
      if (animate) late(() => hopTo(st.a, "alice", () => late(() => hopTo(st.b, "bob"), 200)), 260);
    } else if (step === 4) {
      note("Eve chụp được A và B — nhưng không chụp được a và b");
      if (animate) {
        late(() => packet(ALICE, BOB, `A=${N(st.A)}`, "alice", -15), 260);
        late(() => packet(BOB, ALICE, `B=${N(st.B)}`, "bob", 15), 620);
      }
    } else if (step === 5) {
      note(`s = ${N(st.shared)} — hai bên tính ra cùng một số, khóa chưa từng đi qua mạng`);
      if (animate) late(() => hopTo(st.a, "gold"), 200);
    } else if (step === 6) {
      note(st.eve
        ? `Alice–Eve dùng chung ${N(st.sAlice)}, Bob–Eve dùng chung ${N(st.sBob)}: hai khóa khác nhau`
        : `Eve biết p, g, A, B. Để ra ${N(st.shared)} cô ta phải tìm lại số mũ — bấm "Đếm thử như Eve"`);
    }
    return st;
  }

  function ariaFor(st) {
    return `Sơ đồ trao đổi khóa Diffie–Hellman với p=${N(st.p)}, g=${N(st.g)}. Alice công bố ${N(st.A)}, Bob công bố ${N(st.B)}${st.eve ? ", Eve chặn giữa nên hai phía không cùng khóa" : `, khóa chung ${N(st.shared)}`}.`;
  }

  function telemetry() {
    const st = stateOf(s);
    const rows = [
      { k: "p (công khai)", v: N(st.p) },
      { k: "g (công khai)", v: N(st.g) },
      { k: "a riêng của Alice", v: N(st.a), tone: "alice" },
      { k: "b riêng của Bob", v: N(st.b), tone: "bob" },
      { k: `A = g^a mod p`, v: N(st.A), tone: "alice" },
      { k: `B = g^b mod p`, v: N(st.B), tone: "bob" },
      { k: "khóa chung", v: st.eve && step >= 6 ? `${N(st.sAlice)} / ${N(st.sBob)}` : N(st.shared), tone: "gold" },
      { k: "Eve biết", v: st.eve ? "p, g, A, B" : "p, g, A, B" },
      { k: "kiểm tra (A^b ≡ B^a)", v: st.shared === st.sharedCheck ? "khớp" : "LỖI MÔ HÌNH", tone: st.shared === st.sharedCheck ? "ok" : "bad" },
    ];
    return rows;
  }

  function brute() {
    const st = stateOf(s);
    const res = discreteLog(st.g, st.A, st.p, 200000n);
    const found = res.x !== null;
    const msg = found
      ? `Eve nhảy ${res.tries} lần thì tìm ra số mũ: a = ${N(res.x)} (đúng bằng ${N(st.a)}). Với p = ${N(st.p)}, an toàn chỉ là ảo giác.`
      : `p = ${N(st.p)} quá lớn cho phép đếm trong trình duyệt: đã thử ${res.tries} số mũ mà chưa ra. Đây chính là chỗ dựa của Diffie–Hellman.`;
    note(msg, {
      warn: true,
      sub: `p=${N(st.p)} · ${bits(st.p)} bit · ước lượng phá bằng vét cạn ở 10^8 phép/giây: ${humanSeconds(bruteSeconds(st.p, 1e8))}`,
    });
    return { found, tries: N(res.tries), x: res.x === null ? null : N(res.x) };
  }

  build();
  render(false);

  return {
    setStep(i, { animate = true } = {}) {
      step = Math.max(0, Math.min(steps.length - 1, i));
      render(animate);
    },
    setParams(patch) {
      const before = pNow();
      s = { ...s, ...patch };
      if (pNow() !== before) {
        // p đổi thì số điểm vòng thay đổi: vẽ lại toàn bộ vòng.
        drawRing();
        s = { ...s, a: Math.min(s.a, PRIMES[s.pIdx] - 2), b: Math.min(s.b, PRIMES[s.pIdx] - 2), g: Math.min(s.g, PRIMES[s.pIdx] - 2) };
      }
      return render(true);
    },
    get state() { return { ...s }; },
    get derived() { return stateOf(s); },
    telemetry,
    render,
    brute,
    step: () => step,
    destroy() { flush(); clear(stage); },
  };
}
