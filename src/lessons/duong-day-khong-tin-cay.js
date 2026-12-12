// Bài: Đường truyền không hề tin cậy (chương 01).
// Mô hình sinh số: n chặng do slider quyết (1–12); Eve đứng ở chặng giữa Math.floor(n/2) —
// suy ra bằng code, không gõ tay. Nội dung gói là mảng byte ASCII của KEYWORD khai báo dưới.
// "Eve sửa" lật đúng một bit của byte cuối (XOR FLIP); "Eve chặn" làm gói chết tại chặng của cô ta.
// Mọi số liệu trong lời giảng, ô chú ý trên hình và bảng telemetry đều đọc từ stateOf()
// tại thời điểm vẽ. Hằng số khai báo một lần: MS_PER_HOP, FLIP, KEYWORD.

import { el, text, tween, fade, clear, easeOut, easeInOut, reducedMotion } from "../lib/stage.js";

const KEYWORD = "CHUYEN TIEN"; // nội dung gói: mã ASCII không dấu, 11 byte
const FLIP = 0x20;             // mặt nạ của Eve: lật một bit của byte cuối
const MS_PER_HOP = 34;         // xử lý + xếp hàng quy đổi ở mỗi chặng (ms)

const W = 960;
const H = 700;
const ALICE = { x: 95, y: 205 };
const BOB = { x: 865, y: 205 };
const WIRE_Y = 250;      // đường bay của gói
const ROUTER_L = 170;    // tâm chấm chặng đầu
const ROUTER_R = 790;    // tâm chấm chặng cuối
const EVE_Y = 120;       // vòng Eve, nằm trên đường dây
const CHIP_Y = 168;      // chỗ bản sao của Eve đậu lại
const NOTE_Y = 556;      // dòng chú ý dưới đáy sân khấu

const hex2 = (b) => b.toString(16).toUpperCase().padStart(2, "0");
const routerX = (i, n) =>
  n === 1 ? (ROUTER_L + ROUTER_R) / 2 : ROUTER_L + (i * (ROUTER_R - ROUTER_L)) / (n - 1);

function stateOf(s) {
  const n = Math.max(1, Math.min(12, Math.round(Number(s.n) || 1)));
  const bytes = [...KEYWORD].map((c) => c.charCodeAt(0));
  const sent = bytes[bytes.length - 1];
  const flip = sent ^ FLIP;
  const nghe = Boolean(s.nghe);
  const sua = Boolean(s.sua);
  const chan = Boolean(s.chan);
  const eveHop = Math.floor(n / 2); // chỉ số 0-chẵn trong số n chặng
  const recv = chan ? null : sua ? flip : sent;
  const recvChar = recv === null ? "" : String.fromCharCode(recv);
  return {
    n,
    bytes,
    byteLen: bytes.length,
    sent,
    flip,
    recv,
    eveHop,
    eveAt: eveHop + 1,
    intermediate: n - 1,
    viewers: n + 1,
    flightMs: n * MS_PER_HOP,
    nghe,
    sua,
    chan,
    eveSeen: nghe || sua || chan,
    sentHex: hex2(sent),
    flipHex: hex2(flip),
    recvHex: recv === null ? "—" : hex2(recv),
    sentChar: String.fromCharCode(sent),
    flipChar: String.fromCharCode(flip),
    recvChar,
    recvWord: recv === null ? "" : KEYWORD.slice(0, -1) + recvChar,
    arrives: !chan,
    tampered: !chan && sua,
    intact: recv === sent,
  };
}

export const meta = {
  id: "duong-day-khong-tin-cay",
  chapter: 1,
  title: "Đường truyền không hề tin cậy",
  sub: "Gói của bạn đi qua bao nhiêu bàn tay lạ — và từng bàn tay làm được những gì",
  minutes: 7,
};

export const initialState = { n: 5, nghe: false, sua: false, chan: false };

export function controls(s) {
  return [
    { type: "range", id: "n", label: "Số chặng trên đường", min: 1, max: 12, step: 1, value: s.n, fmt: (v) => `${v} chặng` },
    { type: "toggle", id: "nghe", label: "Eve nghe trộm", value: Boolean(s.nghe) },
    { type: "toggle", id: "sua", label: "Eve sửa byte cuối", value: Boolean(s.sua) },
    { type: "toggle", id: "chan", label: "Eve chặn gói", value: Boolean(s.chan) },
    { type: "button", id: "resend", label: "Chạy lại gói" },
  ];
}

export const steps = [
  {
    id: "hanh-trinh",
    kicker: "Tình huống",
    title: "Gói của bạn nằm trong tay người khác",
    body: (st) =>
      `Alice gửi Bob ${st.byteLen} byte — từ "${KEYWORD}". Muốn tới nơi, gói phải rời máy Alice, đi qua ${st.n} chặng rồi mới chạm Bob; trừ hai đầu, còn ${st.intermediate} máy của người lạ dọc đường. Trên hình, mỗi chấm tròn là một máy tính không thuộc về ai trong hai người. Kéo thanh "Số chặng" để đổi độ dài đường đi — mô hình tính lại hết, không có số nào gõ tay.`,
  },
  {
    id: "dong-ho",
    kicker: "Cột đồng hồ",
    title: "Mỗi chặng thêm một nhịp trễ",
    body: (st) =>
      `Gói vừa chạy một mạch: mỗi chặng thêm ${MS_PER_HOP} ms xử lý và xếp hàng, tổng ${st.flightMs} ms cho ${st.n} chặng. Bộ đếm dưới đường dây nhảy tới đúng con số ${st.n} × ${MS_PER_HOP} ấy cùng nhịp gói chạm Bob. Trễ là cái giá bình thường — thứ đáng lo nằm ở các chặng kế tiếp.`,
  },
  {
    id: "nghe-trom",
    kicker: "Eve nghe",
    title: "Một bản sao lặng lẽ tách ra giữa đường",
    body: (st) =>
      st.nghe
        ? `Tại chặng ${st.eveAt} — vị trí giữa do mô hình suy ra: đếm chặng từ 0, Eve đứng ở chặng thứ Math.floor(${st.n} / 2) — một bản sao gói màu của Eve tách lên. Cô ta giữ nguyên ${st.byteLen} byte, byte cuối mã ${st.sentHex}; gói gốc vẫn đi tiếp, Bob nhận đúng, và không ai thấy gì lạ. Đọc trộm không để lại dấu vết trên đường truyền.`
        : `Trên hình chưa có bản sao vì "Eve nghe trộm" đang tắt. Bật nó lên: ở chặng ${st.eveAt}, một gói màu của Eve sẽ tách ra từ đúng chấm giữa đường, còn gói gốc vẫn đi tới Bob.`,
  },
  {
    id: "sua-byte",
    kicker: "Eve sửa",
    title: "Lật một bit, đổi một chữ",
    body: (st) =>
      st.sua
        ? `Eve không cần hiểu nội dung. Tại chặng ${st.eveAt} cô ta lật đúng một bit của byte cuối: ${st.sentHex} ("${st.sentChar}") thành ${st.recvHex} ("${st.recvChar}"). Chữ trong gói đổi ngay giữa đường và ô "Bob nhận" đổi theo — vẫn ${st.byteLen} byte, vẫn là chữ cái bình thường, Bob không có lấy một dấu hiệu. Với mô hình không kiểm tra toàn vẹn, sửa xong là trót lọt.`
        : `Byte cuối vẫn nguyên ${st.sentHex} vì "Eve sửa byte cuối" đang tắt. Bật lên: ngay tại chặng ${st.eveAt}, mã ${st.sentHex} ("${st.sentChar}") sẽ bị lật một bit thành ${st.flipHex} ("${st.flipChar}") — cùng độ dài, khác nội dung.`,
  },
  {
    id: "chan-goi",
    kicker: "Eve chặn",
    title: "Gói tắt ở chặng giữa",
    body: (st) =>
      st.chan
        ? `Lần này gói không tới Bob: nó tan biến ngay tại chặng ${st.eveAt}, chỗ Eve đứng — dấu chéo đỏ trên hình đánh đúng chỗ đứt. Ô "Bob nhận" trống, và Alice không được báo gì; muốn biết gói mất hay tới phải có cơ chế xác nhận riêng. Mật mã không chống nổi việc đường bị cắt — đó là chuyện của giao thức khác.`
        : `Gói vẫn tới Bob vì "Eve chặn gói" đang tắt. Bật lên để xem kịch bản đau nhất: gói tan giữa chặng ${st.eveAt}, Bob không nhận được gì, và không có bản mã nào để mà giải.`,
  },
  {
    id: "kiem-ke",
    kicker: "Kiểm kê",
    title: "Đếm bàn tay đã cầm gói",
    body: (st) =>
      `Đếm lại một lượt: gói đi qua ${st.n} chặng, trừ hai đầu còn ${st.intermediate} máy lạ cầm gói, tính cả Alice và Bob thành ${st.viewers} bên đọc được nội dung. Chuỗi vòng sáng vừa chạy từ Alice tới Bob — mỗi vòng là một bên vừa cầm gói. Danh sách dài ra theo phép đếm, không theo cảm giác, và chỉ có một cách rút gọn: mã hóa từ đầu tới đích.`,
  },
  {
    id: "ket-luan",
    kicker: "Kết luận",
    title: "Ba điều đường truyền không tự giữ được",
    body: (st) => {
      const ve = st.chan
        ? `Ngay bây giờ gói đang mất ở chặng ${st.eveAt}`
        : st.sua
          ? `Ngay bây giờ gói tới nơi nhưng byte cuối đã thành ${st.recvHex} thay vì ${st.sentHex}`
          : `Ngay bây giờ gói đang đi nguyên vẹn — hãy tắt từng ô bật lên để thấy cả ba kiểu hỏng`;
      return `Đường truyền không tự giữ được điều gì: bị đọc là chuyện bí mật, bị sửa là chuyện toàn vẹn, bị chặn là chuyện tới nơi. ${ve}. Các bài sau vá từng lỗ một — hàm băm cho toàn vẹn, mã xác thực cho cả người gửi, rồi TLS cho cả ba. Trước khi tin một thuật toán mã hóa, hãy nhìn thẳng vào chỗ hỏng: nó nằm ở đường truyền, không nằm ở phép toán.`;
    },
  },
];

// ---------------------------------------------------------------- vẽ

export function create(host) {
  const { stage } = host;
  let s = initialState;
  let step = 0;
  let cancels = [];
  // Lời hẹn vẽ cũng phải bị hủy khi vẽ lại — nếu không, lời của lần trước vẫn chạy,
  // thả thêm gói mồ côi đè lên gói hiện tại.
  let timers = [];
  const flush = () => {
    for (const c of cancels) c.cancel();
    cancels = [];
    for (const h of timers) clearTimeout(h);
    timers = [];
  };
  // Mọi tween đi qua T để được ghi sổ và hủy sạch khi render lại hoặc destroy.
  const T = (opts) => {
    const h = tween(opts);
    cancels.push(h);
    return h;
  };

  const layer = {};
  let boxes = null;

  function person(at, name, tone) {
    const grp = el("g", { transform: `translate(${at.x} ${at.y})` });
    grp.append(
      el("circle", { r: 21, class: `head ${tone}` }),
      el("path", { d: "M-31 46 C-31 22 31 22 31 46", class: `body ${tone}` }),
      text(name, { y: 70, "text-anchor": "middle", class: "name" }),
    );
    return grp;
  }

  // Chữ trong SVG không tự xuống dòng: ngắt tay theo từ để câu dài vẫn nằm trong khung.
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
    const lines = wrapWords(str, 86);
    const t = el("text", { x: W / 2, y: NOTE_Y, "text-anchor": "middle", class: warn ? "note warn" : "note" });
    lines.forEach((ln, i) => t.appendChild(el("tspan", { x: W / 2, dy: i === 0 ? 0 : 20 }, ln)));
    layer.note.appendChild(t);
    fade(t, { dur: 260 });
    if (sub) {
      layer.note.appendChild(
        text(sub, { x: W / 2, y: NOTE_Y + lines.length * 20 + 8, "text-anchor": "middle", class: "note sub" }),
      );
    }
  }

  function mailBox(cx, tone, caption) {
    const g = el("g", { transform: `translate(${cx} 412)`, class: `packet ${tone}` });
    g.append(
      el("rect", { x: -104, y: -16, width: 208, height: 62, rx: 10 }),
      text(caption, { y: -26, "text-anchor": "middle", class: "cap" }),
    );
    const word = text("", { y: 4, "text-anchor": "middle", class: "packet-label" });
    const hexline = text("", { y: 26, "text-anchor": "middle", class: "cap" });
    g.append(word, hexline);
    layer.boxes.appendChild(g);
    return { word, hexline };
  }

  function build() {
    clear(stage);
    stage.setAttribute("viewBox", `0 0 ${W} ${H}`);
    stage.setAttribute("role", "img");

    layer.net = el("g", {});
    layer.actors = el("g", {});
    layer.eve = el("g", {});
    layer.eveCopy = el("g", {});
    layer.boxes = el("g", {});
    layer.fx = el("g", {});
    layer.packets = el("g", {});
    layer.note = el("g", {});
    stage.append(layer.net, layer.actors, layer.eve, layer.eveCopy, layer.boxes, layer.fx, layer.packets, layer.note);

    layer.net.append(
      el("path", { d: `M${ALICE.x + 40} ${WIRE_Y} H${BOB.x - 40}`, class: "wire" }),
      text("đường truyền công cộng — ai cắm vào cũng đọc được", { x: W / 2, y: 306, "text-anchor": "middle", class: "cap" }),
    );
    layer.routers = el("g", {});
    layer.net.appendChild(layer.routers);

    layer.actors.append(person(ALICE, "Alice", "alice"), person(BOB, "Bob", "bob"));
    boxes = { a: mailBox(205, "alice", "Alice gửi"), b: mailBox(755, "bob", "Bob nhận") };
  }

  function paintBoxes(st, pending) {
    boxes.a.word.textContent = KEYWORD;
    boxes.a.word.style.fill = "";
    boxes.a.hexline.textContent = `byte cuối: ${st.sentHex} ("${st.sentChar}")`;
    boxes.a.hexline.style.fill = "";
    if (pending) {
      boxes.b.word.textContent = "· đang đi ·";
      boxes.b.word.style.fill = "var(--ink-2)";
      boxes.b.hexline.textContent = "chưa tới Bob";
      boxes.b.hexline.style.fill = "var(--ink-2)";
      return;
    }
    if (st.chan) {
      boxes.b.word.textContent = "— trống —";
      boxes.b.word.style.fill = "var(--eve)";
      boxes.b.hexline.textContent = `mất ở chặng ${st.eveAt}`;
      boxes.b.hexline.style.fill = "var(--eve)";
    } else {
      boxes.b.word.textContent = st.sua ? st.recvWord : KEYWORD;
      boxes.b.word.style.fill = st.sua ? "var(--eve)" : "";
      boxes.b.hexline.textContent = st.sua
        ? `byte cuối: ${st.recvHex} ≠ ${st.sentHex}`
        : `byte cuối: ${st.recvHex}`;
      boxes.b.hexline.style.fill = st.sua ? "var(--eve)" : "";
    }
  }

  function ripple(x) {
    const c = el("circle", { cx: x, cy: WIRE_Y, r: 12, style: "fill: none; stroke: var(--gold); stroke-width: 2" });
    layer.fx.appendChild(c);
    T({
      from: 0, to: 1, dur: 430, ease: easeOut,
      step: (v) => { c.setAttribute("r", String(12 + 16 * v)); c.style.opacity = String(1 - v); },
      done: () => c.remove(),
    });
  }

  function crossAt(x) {
    layer.fx.append(
      el("path", { d: `M${x - 8} ${WIRE_Y - 8} l16 16 M${x - 8} ${WIRE_Y + 8} l16 -16`, class: "slash" }),
    );
  }

  // Bản sao gói màu của Eve: dùng lúc chạy (bay từ đường dây lên) và lúc đứng yên.
  function placeCopy(x, word, animateFrom) {
    const w = 24 + word.length * 9;
    const g = el("g", { class: "packet eve" });
    g.append(
      el("rect", { x: -w / 2, y: -12, width: w, height: 24, rx: 8, style: "stroke: var(--eve)" }),
      text(word, { y: 4, "text-anchor": "middle", class: "packet-label", style: "fill: var(--eve)" }),
    );
    g.setAttribute("transform", `translate(${x} ${animateFrom ?? CHIP_Y})`);
    layer.eveCopy.appendChild(g);
    if (animateFrom !== undefined) {
      T({ from: animateFrom, to: CHIP_Y, dur: 430, ease: easeOut, step: (v) => g.setAttribute("transform", `translate(${x} ${v})`) });
    }
    return g;
  }

  function clockRun(totalMs, st) {
    const c = text("", { x: W / 2, y: 336, "text-anchor": "middle", class: "cap big" });
    layer.fx.appendChild(c);
    T({ from: 0, to: st.flightMs, dur: totalMs, step: (v) => { c.textContent = `đã bay ${Math.round(v)} ms`; } });
  }

  // Một lượt gói bay, chia hai chặng: chỗ Alice rời đi → chặng của Eve, rồi Eve → Bob
  // (Eve chặn thì chặng thứ hai không tồn tại). Vòng sáng, bản sao, lật bit, dấu chéo
  // đều gắn đúng thời điểm gói chạm vị trí — tính ngược từ tọa độ và đường cong easing,
  // đổi n là lịch chạy tính lại, không có mốc thời gian gõ tay.
  function flight(st, flags) {
    const x0 = ALICE.x + 46;
    const x1 = BOB.x - 46;
    const eveX = routerX(st.eveHop, st.n);
    const total = Math.min(900, Math.max(470, st.n * 78));
    const leg1 = flags.block ? total : Math.max(200, Math.round(total * ((eveX - x0) / (x1 - x0))));
    const leg2 = Math.max(160, total - leg1);

    const w = 26 + KEYWORD.length * 9;
    const g = el("g", { class: "packet alice" });
    const rect = el("rect", { x: -w / 2, y: -14, width: w, height: 28, rx: 9 });
    const lbl = text(KEYWORD, { y: 5, "text-anchor": "middle", class: "packet-label" });
    g.append(rect, lbl);
    g.setAttribute("transform", `translate(${x0} ${WIRE_Y})`);
    layer.packets.appendChild(g);

    const walk = (from, to, dur, done) => T({
      from, to, dur, ease: easeInOut,
      step: (v) => g.setAttribute("transform", `translate(${v} ${WIRE_Y})`),
      done,
    });

    for (let i = 0; i < st.n; i += 1) {
      const rx = routerX(i, st.n);
      if (rx <= eveX + 1) {
        const f = eveX > x0 ? easeInOut((rx - x0) / (eveX - x0)) : 1;
        timers.push(setTimeout(() => ripple(rx), Math.round(leg1 * f)));
      } else if (!flags.block) {
        const f = x1 > eveX ? easeInOut((rx - eveX) / (x1 - eveX)) : 1;
        timers.push(setTimeout(() => ripple(rx), leg1 + Math.round(leg2 * f)));
      }
    }

    walk(x0, eveX, leg1, () => {
      const word = flags.mutate ? st.recvWord : KEYWORD;
      if (flags.mutate) {
        lbl.textContent = word;
        lbl.style.fill = "var(--eve)";
        rect.style.stroke = "var(--eve)";
      }
      if (flags.copy) placeCopy(eveX, word, WIRE_Y);
      if (flags.block) {
        crossAt(eveX);
        fade(g, { from: 1, to: 0, dur: 280 });
        timers.push(setTimeout(() => g.remove(), 420));
        return;
      }
      walk(eveX, x1, leg2, () => {
        paintBoxes(st, false);
        fade(g, { from: 1, to: 0, dur: 220 });
        timers.push(setTimeout(() => g.remove(), 360));
      });
    });

    if (flags.clock) clockRun(flags.block ? leg1 : leg1 + leg2, st);
  }

  function ariaFor(st) {
    const trang = st.chan
      ? `gói bị chặn tại chặng ${st.eveAt}, Bob không nhận được gì`
      : st.sua
        ? `byte cuối bị sửa từ ${st.sentHex} thành ${st.recvHex}, Bob nhận gói không toàn vẹn`
        : "gói tới nơi nguyên vẹn";
    const eve = st.eveSeen ? `Eve đứng chặng ${st.eveAt}; ${trang}` : `chưa bật Eve; ${trang}`;
    return `Đường truyền ${st.n} chặng từ Alice tới Bob, ${st.viewers} bên đọc được gói, thời gian bay ${st.flightMs} ms. ${eve}.`;
  }

  function render(animate = true) {
    flush();
    clear(layer.routers);
    clear(layer.eve);
    clear(layer.eveCopy);
    clear(layer.fx);
    clear(layer.packets);
    clear(layer.note);
    const st = stateOf(s);

    const late = (fn, ms) => {
      if (!animate || reducedMotion()) { fn(); return null; }
      const h = setTimeout(() => { timers = timers.filter((t) => t !== h); fn(); }, ms);
      timers.push(h);
      return h;
    };

    // Sơ đồ chặng dựng lại từ n: chấm nào cũng đọc vị trí từ routerX.
    for (let i = 0; i < st.n; i += 1) {
      const x = routerX(i, st.n);
      layer.routers.append(
        el("circle", { cx: x, cy: WIRE_Y, r: 12, style: "fill: var(--panel); stroke: var(--ink-2); stroke-width: 1.5" }),
        text(String(i + 1), { x, y: 284, "text-anchor": "middle", class: "tick-label" }),
      );
    }

    const eveX = routerX(st.eveHop, st.n);
    if (st.eveSeen || step >= 2) {
      layer.eve.append(
        el("line", { x1: eveX, y1: EVE_Y + 14, x2: eveX, y2: WIRE_Y - 13, class: "tap-line" }),
        el("circle", { cx: eveX, cy: EVE_Y, r: 14, class: "head eve" }),
        text("E", { x: eveX, y: EVE_Y + 4, "text-anchor": "middle", class: "name eve" }),
        text("Eve", { x: eveX, y: 96, "text-anchor": "middle", class: "name eve" }),
      );
    }
    if (st.nghe && step >= 2) placeCopy(eveX, st.sua && step >= 3 ? st.recvWord : KEYWORD);
    if (st.chan) crossAt(eveX);

    paintBoxes(st, false);
    stage.setAttribute("aria-label", ariaFor(st));

    const running = animate && !reducedMotion();
    if (running && step !== 5) {
      paintBoxes(st, true);
      flight(st, {
        copy: step >= 2 && st.nghe,
        mutate: (step === 3 || step === 6) && st.sua,
        block: (step === 4 || step === 6) && st.chan,
        clock: step === 1 || step === 6,
      });
    } else if (running && step === 5) {
      for (let i = 0; i < st.n; i += 1) late(() => ripple(routerX(i, st.n)), 120 + i * 90);
      const c = text("", { x: W / 2, y: 336, "text-anchor": "middle", class: "cap big" });
      layer.fx.appendChild(c);
      T({ from: 0, to: st.viewers, dur: 620, ease: easeOut, step: (v) => { c.textContent = `${Math.round(v)} bên cầm gói`; } });
    }

    if (step === 0) note(`${st.n} chặng · ${st.intermediate} máy lạ · ${st.viewers} bên chạm được vào gói — chưa mã hóa, chưa kiểm tra gì cả`);
    else if (step === 1) note(`thời gian bay = ${st.n} × ${MS_PER_HOP} ms = ${st.flightMs} ms`);
    else if (step === 2) note(st.nghe
      ? `chặng ${st.eveAt}: Eve giữ một bản sao ${st.byteLen} byte — gói gốc đi tiếp, không ai thấy`
      : `bật "Eve nghe trộm" để bản sao tách ra tại chặng ${st.eveAt}`);
    else if (step === 3) note(st.sua
      ? `trên dây: ${st.sentHex} → ${st.recvHex}; Bob nhận "${st.recvWord}" mà tưởng "${KEYWORD}"`
      : `bật "Eve sửa byte cuối" để xem ${st.sentHex} lật một bit thành ${st.flipHex}`, { warn: st.sua });
    else if (step === 4) note(st.chan
      ? `gói tắt ở chặng ${st.eveAt} — Bob không nhận gì, Alice không được báo`
      : `bật "Eve chặn gói" để gói chết giữa chặng ${st.eveAt}`, { warn: st.chan });
    else if (step === 5) note(`trung gian: ${st.intermediate} máy · bên đọc được: ${st.viewers} — tăng theo từng chặng, không phải theo cảm giác`);
    else note(st.chan
      ? `mất ở chặng ${st.eveAt} · toàn vẹn: hỏng · bí mật: lộ · tới nơi: không`
      : `toàn vẹn: ${st.sua ? "lệch một byte" : "đủ"} · bí mật: ${st.nghe ? "đã lộ" : "chưa ai đọc"} · thời gian bay ${st.flightMs} ms`);

    return st;
  }

  function telemetry() {
    const st = stateOf(s);
    return [
      { k: "số chặng", v: st.n, tone: "" },
      { k: "chặng trung gian (n − 1)", v: st.intermediate, tone: "" },
      { k: "bên nhìn thấy gói (n + 1)", v: st.viewers, tone: "" },
      { k: "Eve đứng chặng", v: `${st.eveAt} / ${st.n}`, tone: "" },
      { k: "byte gửi", v: `${st.sentHex} ("${st.sentChar}")`, tone: "" },
      { k: "byte nhận", v: st.chan ? "—" : `${st.recvHex} ("${st.recvChar}")`, tone: st.tampered || st.chan ? "bad" : "" },
      { k: "toàn vẹn", v: st.intact ? "nguyên vẹn" : st.chan ? "mất gói" : `lệch 1 byte (${st.sentHex} → ${st.recvHex})`, tone: st.intact ? "ok" : "bad" },
      { k: "gói tới nơi", v: st.arrives ? "có" : `không — chặng ${st.eveAt}`, tone: st.arrives ? "ok" : "bad" },
      { k: "thời gian bay", v: `${st.flightMs} ms`, tone: "" },
    ];
  }

  build();
  render(false);

  // Nút "Chạy lại gói" không có id đặc biệt nên main.js không tự nối: bài tự bắt
  // cú nhấp trên chính nút của nó và chạy lại lượt bay. listener gỡ ở destroy().
  function onDocClick(e) {
    const t = e.target;
    if (t && t.closest && t.closest('[data-id="resend"]')) render(true);
  }
  document.addEventListener("click", onDocClick);

  return {
    setStep(i, { animate = true } = {}) {
      step = Math.max(0, Math.min(steps.length - 1, i));
      render(animate);
    },
    setParams(patch) {
      s = { ...s, ...patch };
      return render(true);
    },
    get state() { return { ...s }; },
    get derived() { return stateOf(s); },
    telemetry,
    render,
    step: () => step,
    destroy() {
      document.removeEventListener("click", onDocClick);
      flush();
      clear(stage);
    },
  };
}
