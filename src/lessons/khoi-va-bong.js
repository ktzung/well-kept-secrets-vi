// Bài: Mã khối và cái bóng của bản rõ (ECB so với CBC).
// Nội dung do dự án tự viết. Không có ảnh nạp từ ngoài: "bức tranh" là lưới 16×16 ô
// sinh bằng một hàm hình học, mọi con số trên hình và trong lời giảng đều do mô hình
// trong tệp này tính lại tại thời điểm vẽ.

import { el, text, tween, clear, easeOut, easeInOut, reducedMotion } from "../lib/stage.js";

const W = 960;
const H = 700;

// ---- tham số mô hình (khai báo một lần, dẫn xuất tất cả số liệu) ----
const SIDE = 16;                 // lưới 16 × 16 ô
const CELL = 20;                 // px cho một ô
const BSIZE = 4;                 // khối 4 × 4 ô
const NBLK = (SIDE / BSIZE) * (SIDE / BSIZE);   // 16 khối
const GRID = SIDE * CELL;        // 320 px
const BLK = BSIZE * CELL;        // 80 px một ô khối
const MOD = 7;                   // họa tiết nền: (x*x + y*y) mod MOD < THR
const THR = 2;
const R0 = -1;                   // R của nấc độ lặp đầu tiên
const RD = 1.5;                  // mỗi nấc độ lặp mở rộng tam giác thêm RD ô
const REP_MIN = 1;
const REP_MAX = 8;
const KEY_SPACE = 256;           // khóa 8 bit → 256 giá trị phải thử
const CAP_BLOCKS = 900;          // bản ghi giả định Eve chụp được (khối)
const PAIR_CAP = 200000;         // trần phép so sánh cho phép đếm thô
const PLAIN = { x: 96, y: 132 };
const CIPHER = { x: 544, y: 132 };
const TAPE_Y = 464;
const NOTE_Y = 566;
const TONE = ["var(--rule)", "var(--alice)", "var(--bob)", "var(--eve)"];
const NOTE_LINE = 20;
const NOTE_MAX = 4;

const N = (v) => Number(v);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(N(v))));
const hex = (v) => "0x" + (v & 0xffff).toString(16).toUpperCase().padStart(4, "0");
const grp = (v) => (v || 0).toLocaleString("vi-VN");
const dec = (v) => N(v).toFixed(1).replace(".", ",");

// Khóa 8 bit trên slider → dòng khóa 16 bit đúng bằng độ dài một khối.
const keyMask = (k) => (((clamp(k, 0, 255) << 8) | ((clamp(k, 0, 255) * 37 + 11) & 255)) & 0xffff);
// IV cũng dài đúng một khối: 8 bit slider nhân đôi thành 16 bit.
const ivMask = (v) => ((clamp(v, 0, 255) << 8) | clamp(v, 0, 255)) & 0xffff;
const radiusOf = (rep) => R0 + RD * (clamp(rep, REP_MIN, REP_MAX) - 1);

function rot(v, n) {
  const m = n & 15;
  return ((v << m) | (v >>> (16 - m))) & 0xffff;
}

// Mật mã khối minh họa. Ba bước đều đảo ngược được nên nó là một hoán vị trên
// 65536 giá trị: khối rõ bằng nhau ⇒ khối mã bằng nhau, và ngược lại.
function xorBlock(b, key) {
  return ((((rot(b, 3) ^ key) + key) & 0xffff) ^ 0x5a5a) & 0xffff;
}

// Hàm hình sinh bản rõ: tam giác trơn ở giữa, họa tiết mod ở phần còn lại.
function cellOn(x, y, R) {
  if (Math.abs(x - 7.5) - (y - 7.5) < R) return true;
  return ((x * x + y * y) % MOD) < THR;
}

// Đọc một khối 4×4 thành số nguyên 16 bit; chuỗi nhị phân là khóa để gom nhóm.
function bitString(v) {
  let out = "";
  for (let i = 0; i < 16; i += 1) out += ((v >> (15 - i)) & 1) ? "1" : "0";
  return out;
}

// Gom nhóm theo chính chuỗi bit của khối — Map đếm, không gõ tay kết quả.
function groupOf(list) {
  const first = new Map();
  const owner = [];
  const sizes = [];
  for (let i = 0; i < list.length; i += 1) {
    const v = list[i];
    if (!first.has(v)) { first.set(v, sizes.length); sizes.push(0); }
    const g = first.get(v);
    owner.push(g);
    sizes[g] += 1;
  }
  const letter = new Map();
  sizes.forEach((n, g) => { if (n > 1 && letter.size < 26) letter.set(g, String.fromCharCode(65 + letter.size)); });
  let pairs = 0;
  let max = 1;
  for (const n of sizes) { pairs += (n * (n - 1)) / 2; if (n > max) max = n; }
  return { owner, sizes, letter, distinct: sizes.length, max, pairs, extras: list.length - sizes.length };
}

// Chuỗi khối cho một khóa cho trước, theo chế độ đang bật.
function chainOf(plain, key, iv, cbc) {
  if (!cbc) return plain.map((b) => xorBlock(b, key));
  const out = [];
  let prev = iv;
  for (const p of plain) { prev = xorBlock(p ^ prev, key); out.push(prev); }
  return out;
}

function stateOf(s) {
  const rep = clamp(s.rep, REP_MIN, REP_MAX);
  const key = clamp(s.key, 0, 255);
  const iv = clamp(s.iv, 0, 255);
  const cbc = Boolean(s.cbc);
  const R = radiusOf(rep);

  const cells = new Array(SIDE * SIDE);
  let bright = 0;
  for (let y = 0; y < SIDE; y += 1) {
    for (let x = 0; x < SIDE; x += 1) {
      const on = cellOn(x, y, R);
      cells[y * SIDE + x] = on;
      if (on) bright += 1;
    }
  }

  const plain = [];
  for (let by = 0; by < SIDE / BSIZE; by += 1) {
    for (let bx = 0; bx < SIDE / BSIZE; bx += 1) {
      let v = 0;
      for (let j = 0; j < BSIZE; j += 1) {
        for (let i = 0; i < BSIZE; i += 1) {
          if (cells[(by * BSIZE + j) * SIDE + bx * BSIZE + i]) v |= 1 << (j * BSIZE + i);
        }
      }
      plain.push(v);
    }
  }

  const K = keyMask(key);
  const IV = ivMask(iv);
  const ecb = chainOf(plain, K, IV, false);
  const cbcBlocks = chainOf(plain, K, IV, true);
  const shown = cbc ? cbcBlocks : ecb;

  const gPlain = groupOf(plain);
  const gEcb = groupOf(ecb);
  const gCbc = groupOf(cbcBlocks);
  const gShown = cbc ? gCbc : gEcb;

  return {
    rep, key, iv, cbc, R, K, IV, cells, bright, dark: SIDE * SIDE - bright,
    plain, ecb, cbcBlocks, shown,
    nBlocks: plain.length,
    gPlain, gEcb, gCbc, gShown,
    plainDup: gPlain.extras,
    ecbDup: gEcb.extras,
    cbcDup: gCbc.extras,
    shownDup: gShown.extras,
    maxGroup: gPlain.max,
    ecbKeepsShadow: gEcb.owner.join("-") === gPlain.owner.join("-"),
    pairCount: (plain.length * (plain.length - 1)) / 2,
    capPairs: (CAP_BLOCKS * (CAP_BLOCKS - 1)) / 2,
    sampleKey: ecb[0],
    samplePlain: plain[0],
  };
}

export const meta = {
  id: "khoi-va-bong",
  chapter: 2,
  title: "Mã khối và cái bóng của bản rõ",
  sub: "Cùng một khóa in lại những khối giống nhau — nhìn bản rõ rơi bóng xuống bản mã, rồi thấy CBC xóa bóng",
  minutes: 8,
};

export const initialState = { rep: 6, key: 91, iv: 200, cbc: false };

export function controls(s) {
  return [
    { type: "range", id: "rep", label: "Độ lặp của bản rõ", min: REP_MIN, max: REP_MAX, step: 1, value: s.rep, fmt: (v) => `R = ${dec(radiusOf(v))}` },
    { type: "range", id: "key", label: "Khóa (byte)", min: 0, max: 255, step: 1, value: s.key, fmt: (v) => `${v} → ${hex(keyMask(v))}` },
    { type: "range", id: "iv", label: "IV (byte)", min: 0, max: 255, step: 1, value: s.iv, fmt: (v) => `${v} → ${hex(ivMask(v))}` },
    { type: "toggle", id: "cbc", label: "Liên kết khối (CBC) thay vì ECB", value: Boolean(s.cbc) },
    { type: "button", id: "brute", label: "Đếm khối trùng" },
  ];
}

export const steps = [
  {
    id: "tinhhuong",
    kicker: "Tình huống",
    title: "Khối nào lặp lại thì in lại nguyên văn",
    body: (st) =>
      `Mật mã khối ăn dữ liệu theo miếng: bản rõ bị cắt thành các khối ${BSIZE}×${BSIZE} ô, mỗi khối được mã hóa rồi gửi đi, và ${st.nBlocks} khối của trang này đi qua đúng một khóa. Nếu chế độ mã hóa đối xử với từng khối y như nhau, hai khối giống nhau trong tệp phải cho hai khối giống nhau trên đường dây. Eve khi đó chẳng cần phá khóa: cô ta chỉ nhìn xem chỗ nào lặp lại. Đây chính là cách người ta nhận ra bức ảnh nổi tiếng mã theo ECB — cái bóng của bản rõ in hẳn sang bản mã.`,
  },
  {
    id: "banro",
    kicker: "Bản rõ",
    title: "16×16 ô, không ô nào gõ tay",
    body: (st) =>
      `Lưới gồm ${SIDE * SIDE} ô, ô nào sáng hay tối do một hàm hình học quyết định: ô (x, y) sáng nếu nó nằm trong tam giác |x − 7,5| − (y − 7,5) < R = ${dec(st.R)}, hoặc nếu (x·x + y·y) mod ${MOD} < ${THR}. Với R hiện tại có ${st.bright} ô sáng và ${st.dark} ô tối, tính bằng vòng lặp chứ không đánh máy vào. Kéo slider "độ lặp của bản rõ" là kéo R: vùng trơn phình ra, nuốt dần phần họa tiết — mô phỏng đúng cái nền trắng rộng của một bức ảnh.`,
  },
  {
    id: "chiakhoi",
    kicker: "Chia khối",
    title: "Đếm khối trùng bằng cách gom chuỗi bit",
    body: (st) =>
      `Nét đậm chia lưới thành ${st.nBlocks} khối. Đọc một khối theo hàng ta được chuỗi ${BSIZE * BSIZE} ký tự 0/1 — khối số 0 là ${bitString(st.samplePlain)} — và đem chuỗi đó làm khóa để gom nhóm: khối nào trùng chuỗi thì đứng cùng nhóm. Kết quả phép gom: ${st.plainDup} khối trùng với khối khác, nhóm lớn nhất ${st.maxGroup} khối. Các khối cùng nhóm mang cùng chữ cái, và con số này đổi ngay khi bạn kéo slider độ lặp.`,
  },
  {
    id: "ecb",
    kicker: "ECB",
    title: "Bóng đi xuyên qua lớp mã hóa",
    body: (st) =>
      st.cbc
        ? `Bảng điều khiển đang bật CBC, nên bản mã phía phải không còn khối trùng: ${st.cbcDup}. Gạt sang ECB để thấy đúng điều ta muốn xem. Vì ECB mã từng khối độc lập với đúng một khóa, nó là một hàm: đầu vào giống nhau thì đầu ra giống nhau. Nên số khối trùng trên bản mã luôn bằng đúng ${st.ecbDup} — y hệt bản rõ, không mất một khối nào.`
        : `ECB mã từng khối độc lập: khối ${bitString(st.samplePlain)} thành ${bitString(st.sampleKey)}, và khối nào trùng với nó thì cũng trùng trên bản mã. Đếm lại trên bản mã: ${st.ecbDup} khối — đúng bằng bản rõ. Các khối viền vàng nhấp nháy cùng pha vì nội dung của chúng giống hệt nhau từng bit, nên cùng một màu, cùng một nhịp; mắt bạn thấy được cái bóng trước khi số liệu kịp hiện ra.`,
  },
  {
    id: "cbc",
    kicker: "CBC",
    title: "Đẩy IV vào đầu chuỗi, bóng tắt",
    body: (st) =>
      `CBC đổi thứ tự: trước khi mã hóa, khối rõ được XOR với khối bản mã liền trước, và khối đầu tiên XOR với IV = ${hex(st.IV)} — IV dài đúng một khối. Vòng tròn chạy dọc băng khối mã cho thấy mỗi khối bây giờ nhận một đầu vào khác nhau, kể cả khi bản rõ lặp lại y nguyên. Đếm lại: bản mã còn ${st.cbcDup} khối trùng${st.cbcDup ? " — đó là mấy vụ đụng nhau ngẫu nhiên, không còn đến từ bản rõ" : ""}. Bản rõ vẫn đầy khối trùng (${st.plainDup}); thứ biến mất chỉ là cái bóng in sang bản mã.`,
  },
  {
    id: "doikhoa",
    kicker: "Đổi khóa",
    title: "Bản mã nhảy màu, cái bóng ở lại",
    body: (st) =>
      `Kéo slider khóa: ${hex(st.K)} là dòng khóa đang dùng, và chỉ một nấc cũng đủ để cả ${SIDE * SIDE} ô bản mã đổi màu. Nhưng phép đếm thì không đổi — ${st.cbc ? `CBC vẫn còn ${st.cbcDup} khối trùng` : `ECB vẫn nguyên ${st.ecbDup} khối trùng, bất kể khóa nào`}. Lý do: khối trùng nhau là tính chất của bản rõ, còn mã hóa theo khối chỉ dịch vị trí của chúng trên không gian giá trị. Đổi khóa không xóa được bóng; muốn hết bóng phải phá vỡ sự lặp lại giữa các khối, tức liên kết khối như CBC hoặc thêm giá trị dùng một lần.`,
  },
  {
    id: "tudem",
    kicker: "Tự đếm",
    title: "So từng cặp: mắt làm được, máy thì không",
    body: (st) =>
      `Bỏ phép gom nhóm thì chỉ còn cách thật thà: so khối i với mọi khối j > i. Với ${st.nBlocks} khối trên hình, đó là ${st.pairCount} phép so — mắt còn theo nổi. Một bản ghi ${CAP_BLOCKS} khối, dài gấp ${Math.round(CAP_BLOCKS / st.nBlocks)} lần trang đang vẽ, cần ${grp(st.capPairs)} phép so. Bấm "Đếm khối trùng" để chạy đúng phép đếm đó trên số liệu đang hiển thị và xem trần ${grp(PAIR_CAP)} phép nằm ở đâu.`,
  },
];

// ---------------------------------------------------------------- vẽ

export function create(host) {
  const { stage } = host;
  let s = { ...initialState };
  let step = 0;
  let cancels = [];
  let timers = [];
  let pulseTargets = [];
  let pulseJob = null;
  let pulseOn = false;
  let walkJob = null;
  let sweepJob = null;
  let flashJob = null;
  let lastKey = null;

  function stopPulse() {
    pulseOn = false;
    if (pulseJob) { pulseJob.cancel(); pulseJob = null; }
  }
  function stopWalk() { if (walkJob) { walkJob.cancel(); walkJob = null; } }
  function stopSweep() { if (sweepJob) { sweepJob.cancel(); sweepJob = null; } }
  function stopFlash() { if (flashJob) { flashJob.cancel(); flashJob = null; } }
  function flush() {
    for (const c of cancels) c.cancel();
    cancels = [];
    for (const h of timers) clearTimeout(h);
    timers = [];
    stopPulse();
    stopWalk();
    stopSweep();
    stopFlash();
  }

  const layer = {};
  const plainCells = [];
  const cipherCells = [];
  const latRects = [];
  const plainMarks = [];
  const cipherMarks = [];
  const plainChips = [];
  const cipherChips = [];
  const chainLinks = [];

  function blockXY(i, origin) {
    const bx = i % (SIDE / BSIZE);
    const by = Math.floor(i / (SIDE / BSIZE));
    return [origin.x + bx * BLK, origin.y + by * BLK];
  }

  function build() {
    clear(stage);
    stage.setAttribute("viewBox", `0 0 ${W} ${H}`);
    stage.setAttribute("role", "img");

    layer.head = el("g", { class: "l-head" });
    layer.plain = el("g", { class: "l-plain" });
    layer.cipher = el("g", { class: "l-cipher" });
    layer.lattice = el("g", { class: "l-lattice" });
    layer.marks = el("g", { class: "l-marks" });
    layer.tape = el("g", { class: "l-tape" });
    layer.chain = el("g", { class: "l-chain" });
    layer.note = el("g", { class: "l-note" });
    stage.append(layer.head, layer.plain, layer.cipher, layer.lattice, layer.marks, layer.tape, layer.chain, layer.note);

    drawHead();
    drawGrids();
    drawLattice();
    drawMarks();
    drawTape();
    drawChain();
  }

  function drawHead() {
    layer.head.append(
      text(`khối ${BSIZE}×${BSIZE} ô · mã hóa tất định, cùng một khóa`, { x: 44, y: 66, class: "cap" }),
      text("bản rõ · lưới 16×16", { x: PLAIN.x + GRID / 2, y: 114, "text-anchor": "middle", class: "cap big" }),
      text("bản mã · cùng khóa", { x: CIPHER.x + GRID / 2, y: 114, "text-anchor": "middle", class: "cap big" }),
    );
    layer.stat = text("", { x: 920, y: 66, "text-anchor": "end", class: "cap" });
    layer.head.appendChild(layer.stat);

    // Mũi tên chế độ nằm giữa hai lưới.
    layer.arrow = el("g", {});
    layer.arrow.append(
      el("path", { d: `M${PLAIN.x + GRID + 12} 292 H${CIPHER.x - 18}`, style: "fill:none;stroke:var(--ink-2);stroke-width:1.5;stroke-dasharray:7 5" }),
      el("path", { d: `M${CIPHER.x - 24} 286 l8 6 l-8 6`, style: "fill:none;stroke:var(--ink-2);stroke-width:1.5;stroke-linecap:round" }),
    );
    layer.modeCap = text("ECB", { x: 480, y: 278, "text-anchor": "middle", class: "cap big" });
    layer.modeSub = text("từng khối riêng lẻ", { x: 480, y: 316, "text-anchor": "middle", class: "cap" });
    layer.arrow.append(layer.modeCap, layer.modeSub);
    layer.head.appendChild(layer.arrow);
  }

  function drawCells(g, origin, store, pitch) {
    for (let y = 0; y < SIDE; y += 1) {
      for (let x = 0; x < SIDE; x += 1) {
        const r = el("rect", {
          x: origin.x + x * CELL, y: origin.y + y * CELL, width: pitch, height: pitch, rx: 2,
          style: "fill:var(--panel)",
        });
        g.appendChild(r);
        store.push(r);
      }
    }
    g.appendChild(el("rect", {
      x: origin.x - 2, y: origin.y - 2, width: GRID + 3, height: GRID + 3, rx: 4,
      style: "fill:none;stroke:var(--rule);stroke-width:1.5",
    }));
  }

  function drawGrids() {
    drawCells(layer.plain, PLAIN, plainCells, CELL - 1);
    drawCells(layer.cipher, CIPHER, cipherCells, CELL - 1);
    layer.plainCap = text("", { x: PLAIN.x + GRID / 2, y: TAPE_Y + 40, "text-anchor": "middle", class: "cap" });
    layer.cipherCap = text("", { x: CIPHER.x + GRID / 2, y: TAPE_Y + 40, "text-anchor": "middle", class: "cap" });
    layer.head.append(layer.plainCap, layer.cipherCap);

    // Bảng so sánh hai chế độ, luôn cập nhật từ mô hình.
    layer.ecbScore = text("", { x: 330, y: TAPE_Y + 68, "text-anchor": "middle", class: "cap big" });
    layer.cbcScore = text("", { x: 630, y: TAPE_Y + 68, "text-anchor": "middle", class: "cap big" });
    layer.head.append(layer.ecbScore, layer.cbcScore);
  }

  function drawLattice() {
    for (const origin of [PLAIN, CIPHER]) {
      for (let i = 0; i < NBLK; i += 1) {
        const [x, y] = blockXY(i, origin);
        const r = el("rect", {
          x: x + 0.5, y: y + 0.5, width: BLK - 1, height: BLK - 1,
          style: "fill:none;stroke:var(--ink-2);stroke-width:1",
        });
        r.style.opacity = "0";
        layer.lattice.appendChild(r);
        latRects.push(r);
      }
    }
  }

  function makeMark(g, i, origin) {
    const [x, y] = blockXY(i, origin);
    const grpNode = el("g", {});
    const box = el("rect", {
      x: x + 2, y: y + 2, width: BLK - 4, height: BLK - 4, rx: 4,
      style: "fill:none;stroke:var(--gold);stroke-width:3",
    });
    const chip = el("rect", {
      x: x + 4, y: y + 4, width: 17, height: 15, rx: 3,
      style: "fill:var(--gold);stroke:none",
    });
    const label = text("", { x: x + 12.5, y: y + 15.5, "text-anchor": "middle", style: "font-size:10.5px;font-weight:700;fill:var(--panel)" });
    grpNode.append(box, chip, label);
    grpNode.style.opacity = "0";
    g.appendChild(grpNode);
    return { node: grpNode, label };
  }

  function drawMarks() {
    for (let i = 0; i < NBLK; i += 1) {
      plainMarks.push(makeMark(layer.marks, i, PLAIN));
      cipherMarks.push(makeMark(layer.marks, i, CIPHER));
    }
  }

  function makeChip(g, i, origin) {
    const x = origin.x + 4 + i * CELL;
    const c = el("g", {});
    const box = el("rect", { x, y: TAPE_Y, width: 12, height: 12, rx: 2, style: "fill:var(--panel);stroke:var(--rule);stroke-width:1" });
    const label = text(String(i), { x: x + 6, y: TAPE_Y - 4, "text-anchor": "middle", style: "font-size:8.5px;fill:var(--ink-2)" });
    const letter = text("", { x: x + 6, y: TAPE_Y + 9.5, "text-anchor": "middle", style: "font-size:8px;font-weight:700;fill:var(--panel)" });
    c.append(box, letter, label);
    g.appendChild(c);
    letter.setAttribute("opacity", "0");
    label.setAttribute("opacity", "0");
    return { box, label, letter, x };
  }

  function drawTape() {
    for (let i = 0; i < NBLK; i += 1) {
      plainChips.push(makeChip(layer.tape, i, PLAIN));
      cipherChips.push(makeChip(layer.tape, i, CIPHER));
    }
    layer.tape.style.opacity = "0";
  }

  function drawChain() {
    // Các mũi tên nối khối i → khối i+1 trên băng khối mã.
    for (let i = 0; i < NBLK - 1; i += 1) {
      const x0 = CIPHER.x + 4 + i * CELL + 12;
      const x1 = CIPHER.x + 4 + (i + 1) * CELL;
      const y = TAPE_Y + 6;
      const a = el("path", { d: `M${x0} ${y} H${x1 - 3} m2.4 -2 l2.6 2 l-2.6 2`, style: "fill:none;stroke:var(--ink-2);stroke-width:1" });
      a.style.opacity = "0";
      layer.chain.appendChild(a);
      chainLinks.push(a);
    }
    layer.path = el("path", { style: "fill:none;stroke:var(--gold);stroke-width:2;stroke-linecap:round" });
    layer.path.style.opacity = "0";
    layer.chain.appendChild(layer.path);
    // Vòng tròn mang dấu cộng: đi tới đâu nói rõ khối đó vừa bị trộn với khối trước.
    layer.headGrp = el("g", { transform: "translate(0 0)" });
    layer.headGrp.append(
      el("circle", { r: 8, style: "fill:var(--panel);stroke:var(--gold);stroke-width:2" }),
      el("path", { d: "M-3.6 0 H3.6 M0 -3.6 V3.6", style: "fill:none;stroke:var(--gold);stroke-width:1.8;stroke-linecap:round" }),
    );
    layer.headGrp.style.opacity = "0";
    layer.chain.appendChild(layer.headGrp);

    // Viên IV đứng trước khối đầu của băng khối mã, trong khoảng giữa hai lưới.
    layer.iv = el("g", {});
    layer.iv.append(
      el("rect", { x: 466, y: TAPE_Y - 4, width: 74, height: 20, rx: 10, style: "fill:var(--panel);stroke:var(--eve);stroke-width:1.5" }),
      text("IV", { x: 478, y: TAPE_Y + 10, style: "font-size:10px;font-weight:700;fill:var(--eve)" }),
    );
    layer.ivVal = text("", { x: 496, y: TAPE_Y + 10, style: "font-size:10px;font-weight:700;fill:var(--ink)" });
    layer.iv.appendChild(layer.ivVal);
    layer.iv.style.opacity = "0";
    layer.chain.appendChild(layer.iv);
  }

  // Điểm giữa ô khối thứ i trên băng khối mã — chỗ vòng tròn dấu cộng đi qua.
  function tapePoint(i) {
    return [CIPHER.x + 4 + i * CELL + 6, TAPE_Y + 6];
  }

  function wrapWords(str, max) {
    const lines = [];
    let line = "";
    for (const w of String(str).split(" ")) {
      if (line && (line + " " + w).length > max) { lines.push(line); line = w; }
      else line = line ? `${line} ${w}` : w;
    }
    if (line) lines.push(line);
    return lines.slice(0, NOTE_MAX);
  }

  function note(str, { warn = false, sub = null } = {}) {
    clear(layer.note);
    const lines = wrapWords(str, 92);
    const t = el("text", { x: W / 2, y: NOTE_Y, "text-anchor": "middle", class: warn ? "note warn" : "note" });
    lines.forEach((ln, i) => t.appendChild(el("tspan", { x: W / 2, dy: i === 0 ? 0 : NOTE_LINE }, ln)));
    layer.note.appendChild(t);
    fadeIn(t, 1, 260);
    if (sub) {
      // Dòng phụ phải nằm trong mép dưới 660: đầu càng dài thì phụ càng ngắn lại.
      const room = Math.max(1, Math.floor((660 - (NOTE_Y + lines.length * NOTE_LINE + 10)) / 16) + 1);
      const subLines = wrapWords(sub, 104).slice(0, room);
      const st2 = el("text", { x: W / 2, y: NOTE_Y + lines.length * NOTE_LINE + 10, "text-anchor": "middle", class: "note sub" });
      subLines.forEach((ln, i) => st2.appendChild(el("tspan", { x: W / 2, dy: i === 0 ? 0 : 16 }, ln)));
      layer.note.appendChild(st2);
    }
  }

  // Một tween chung cho mọi viền trùng → chúng nhấp nháy cùng pha.
  function applyPulse(v) {
    for (const m of pulseTargets) m.node.style.opacity = String(v);
  }
  function startPulse() {
    stopPulse();
    pulseOn = true;
    if (reducedMotion()) { applyPulse(1); return; }
    const cycle = () => {
      pulseJob = tween({
        from: 0, to: 1, dur: 900, ease: easeInOut,
        step: (t) => applyPulse(0.18 + 0.82 * (0.5 - 0.5 * Math.cos(t * Math.PI * 2))),
        done: () => { pulseJob = null; if (pulseOn) cycle(); },
      });
    };
    cycle();
  }

  // Vòng tròn dấu cộng chạy dọc băng khối mã, để lại dấu chuỗi liên kết.
  // strength < 1: mới bày cấu trúc chứ CBC chưa bật, nên đi nửa độ đậm.
  function chainWalk(delay, animate, strength = 1) {
    stopWalk();
    const pts = [];
    for (let i = 0; i < NBLK; i += 1) pts.push(tapePoint(i));
    const full = `M${pts[0][0]} ${pts[0][1]} ` + pts.slice(1).map((p) => `L${p[0]} ${p[1]}`).join(" ");
    const settle = () => {
      layer.path.setAttribute("d", full);
      layer.path.style.opacity = String(0.75 * strength);
      layer.headGrp.setAttribute("transform", `translate(${pts[pts.length - 1][0]} ${pts[pts.length - 1][1]})`);
      layer.headGrp.style.opacity = String(strength);
    };
    if (!animate || reducedMotion()) { settle(); return; }
    layer.path.setAttribute("d", `M${pts[0][0]} ${pts[0][1]}`);
    layer.path.style.opacity = String(0.75 * strength);
    layer.headGrp.style.opacity = String(strength);
    let i = 0;
    const hop = () => {
      if (i >= pts.length - 1) { walkJob = null; return; }
      i += 1;
      const [x, y] = pts[i];
      const [px, py] = pts[i - 1];
      layer.path.setAttribute("d", layer.path.getAttribute("d") + ` L${x} ${y}`);
      walkJob = tween({ dur: 62, ease: easeOut, from: 0, to: 1, step: (v) => {
        layer.headGrp.setAttribute("transform", `translate(${px + (x - px) * v} ${py + (y - py) * v})`);
      }, done: hop });
    };
    layer.headGrp.setAttribute("transform", `translate(${pts[0][0] - 52} ${pts[0][1]})`);
    const h = setTimeout(() => { timers = timers.filter((t) => t !== h); hop(); }, delay);
    timers.push(h);
    cancels.push({ cancel: () => { i = pts.length; clearTimeout(h); } });
  }

  // Quét ngang chia lưới thành các khối.
  function sweepRows(animate) {
    stopSweep();
    if (!animate || reducedMotion()) {
      for (const r of latRects) r.style.opacity = "1";
      layer.tape.style.opacity = "1";
      return;
    }
    const line = el("line", { x1: PLAIN.x - 6, x2: PLAIN.x + GRID + 6, y1: PLAIN.y, y2: PLAIN.y, style: "stroke:var(--gold);stroke-width:2" });
    layer.lattice.appendChild(line);
    const rows = [];
    for (let by = 0; by < SIDE / BSIZE; by += 1) rows.push([]);
    for (let i = 0; i < latRects.length; i += 1) rows[Math.floor((i % NBLK) / (SIDE / BSIZE))].push(latRects[i]);
    for (const r of latRects) r.style.opacity = "0";
    layer.tape.style.opacity = "0";
    let shown = 0;
    sweepJob = tween({ from: 0, to: 1, dur: 760, ease: easeInOut, step: (v) => {
      const y = PLAIN.y + GRID * v;
      line.setAttribute("y1", y);
      line.setAttribute("y2", y);
      const want = Math.min(rows.length, Math.floor(v * rows.length) + 1);
      while (shown < want) { for (const r of rows[shown]) fadeIn(r, 1, 200); shown += 1; }
    }, done: () => {
      for (const r of latRects) r.style.opacity = "1";
      sweepJob = null;
      line.remove();
      layer.tape.style.opacity = "0";
      fadeIn(layer.tape, 1, 260);
    } });
    cancels.push({ cancel: () => { line.remove(); } });
  }

  function flashCipher() {
    stopFlash();
    if (reducedMotion()) { layer.cipher.style.opacity = "1"; return; }
    flashJob = tween({ from: 0, to: 1, dur: 460, ease: easeOut, step: (v) => {
      layer.cipher.style.opacity = String(0.2 + 0.8 * v);
    }, done: () => { flashJob = null; layer.cipher.style.opacity = "1"; } });
  }

  function paintPlains(st) {
    for (let i = 0; i < st.cells.length; i += 1) {
      plainCells[i].style.fill = st.cells[i] ? "var(--ink)" : "var(--panel)";
    }
  }

  function paintCipher(st) {
    for (let by = 0; by < SIDE / BSIZE; by += 1) {
      for (let bx = 0; bx < SIDE / BSIZE; bx += 1) {
        const v = st.shown[by * (SIDE / BSIZE) + bx];
        for (let j = 0; j < BSIZE; j += 1) {
          for (let i = 0; i < BSIZE; i += 1) {
            const idx = (by * BSIZE + j) * SIDE + bx * BSIZE + i;
            const local = j * BSIZE + i;
            const a = (v >> local) & 1;
            const b = (v >> ((local + 7) & 15)) & 1;
            cipherCells[idx].style.fill = TONE[(a << 1) | b];
          }
        }
      }
    }
  }

  function paintGroups(st) {
    pulseTargets = [];
    const plainOn = step >= 2 && st.plainDup > 0;
    // Viền trùng trên bản mã chỉ có nghĩa khi đang vẽ ECB: CBC đã phá quan hệ bằng nhau.
    const cipherOn = step >= 3 && !st.cbc && st.ecbDup > 0;
    const blink = cipherOn;
    for (let i = 0; i < NBLK; i += 1) {
      const gp = st.gPlain.owner[i];
      const dupP = plainOn && st.gPlain.sizes[gp] > 1;
      const letterP = dupP ? st.gPlain.letter.get(gp) : "";
      plainMarks[i].label.textContent = letterP;
      plainMarks[i].node.style.opacity = dupP ? "1" : "0";
      if (dupP && blink) pulseTargets.push(plainMarks[i]);
      plainChips[i].box.style.fill = dupP ? "var(--gold)" : "var(--panel)";
      plainChips[i].box.style.stroke = dupP ? "var(--gold)" : "var(--rule)";
      plainChips[i].letter.textContent = letterP;
      plainChips[i].letter.setAttribute("opacity", dupP ? "1" : "0");
      plainChips[i].label.setAttribute("opacity", step >= 2 ? "1" : "0");

      const gc = st.gShown.owner[i];
      const dupC = cipherOn && st.gShown.sizes[gc] > 1;
      const letterC = dupC ? st.gShown.letter.get(gc) : "";
      cipherMarks[i].label.textContent = letterC;
      cipherMarks[i].node.style.opacity = dupC ? "1" : "0";
      if (dupC) pulseTargets.push(cipherMarks[i]);
      cipherChips[i].box.style.fill = dupC ? "var(--gold)" : "var(--panel)";
      cipherChips[i].box.style.stroke = dupC ? "var(--gold)" : "var(--rule)";
      cipherChips[i].letter.textContent = letterC;
      cipherChips[i].letter.setAttribute("opacity", dupC ? "1" : "0");
      cipherChips[i].label.setAttribute("opacity", step >= 2 ? "1" : "0");
    }
    if (blink && pulseTargets.length) startPulse();
    else stopPulse();
  }

  // fade() của stage.js không trả tay nắm hủy; bọc lại bằng tween để flush() cắt được,
  // tránh hai vòng mờ đè nhau trên cùng một node khi kéo slider liên tục.
  function fadeIn(node, to = 1, dur = 300) {
    const from = N(node.style.opacity || 0);
    node.style.opacity = String(from);
    if (dur <= 0 || reducedMotion()) { node.style.opacity = String(to); return; }
    const job = tween({ from, to, dur, ease: easeOut, step: (v) => { node.style.opacity = String(v); } });
    cancels.push(job);
  }

  function show(node, on, dur = 300, level = 1) {
    if (on) {
      if (dur === 0 || reducedMotion()) { node.style.opacity = String(level); return; }
      fadeIn(node, level, dur);
    } else {
      node.style.opacity = "0";
    }
  }

  function render(animate = true) {
    flush();
    clear(layer.note);
    const st = stateOf(s);

    layer.cipher.style.opacity = "1";
    paintPlains(st);
    paintCipher(st);

    layer.stat.textContent = `R = ${dec(st.R)} · ${st.bright}/${SIDE * SIDE} ô sáng · ${BSIZE * BSIZE} bit/khối`;
    layer.modeCap.textContent = st.cbc ? "CBC" : "ECB";
    layer.modeSub.textContent = st.cbc ? "theo chuỗi" : "riêng lẻ";
    layer.modeCap.style.fill = st.cbc ? "var(--alice)" : "var(--eve)";
    layer.ecbScore.textContent = `ECB · ${st.ecbDup} khối trùng`;
    layer.ecbScore.style.fill = st.ecbDup ? "var(--eve)" : "var(--alice)";
    layer.cbcScore.textContent = `CBC · ${st.cbcDup} khối trùng`;
    layer.cbcScore.style.fill = st.cbcDup <= 1 ? "var(--alice)" : "var(--eve)";
    layer.plainCap.textContent = st.cbc ? "bản rõ vẫn trùng" : "viền vàng = khối trùng nhau";
    layer.cipherCap.textContent = st.cbc ? "mỗi khối nhận khối trước" : "màu ô = 2 bit khối mã";
    layer.ivVal.textContent = hex(st.IV);

    // Từ bước 4 bày sẵn cấu trúc chuỗi: đang ở ECB thì mũi tên chỉ mờ (IV chờ chứ chưa trộn),
    // bật CBC lên thì cả chuỗi sáng và dữ liệu thật sự chảy theo nó.
    const chainShown = step >= 4;
    const chainOn = chainShown && st.cbc;
    for (const r of latRects) r.style.opacity = step >= 2 ? "1" : "0";
    for (const a of chainLinks) a.style.opacity = chainShown ? (chainOn ? "1" : "0.28") : "0";
    show(layer.iv, chainShown, 300, chainOn ? 1 : 0.45);
    layer.tape.style.opacity = step >= 2 ? "1" : "0";

    paintGroups(st);

    const keyChanged = lastKey !== null && lastKey !== st.key;
    lastKey = st.key;
    if (keyChanged && animate && step >= 3) { flashCipher(); }

    if (chainShown) chainWalk(step === 4 ? 240 : 0, step === 4 ? animate : false, chainOn ? 1 : 0.45);
    else {
      show(layer.path, false);
      show(layer.headGrp, false);
      layer.path.setAttribute("d", "");
      stopWalk();
    }

    stage.setAttribute("aria-label", ariaFor(st));

    if (step === 0) {
      note("câu hỏi của bài: bản rõ lặp lại thì bản mã lặp lại theo — làm sao nhìn thấy mà không cần phá khóa?");
    } else if (step === 1) {
      note(`ô (x,y) sáng khi |x − 7,5| − (y − 7,5) < ${dec(st.R)}  ·  hoặc (x·x + y·y) mod ${MOD} < ${THR}`, {
        sub: `vùng trơn hình tam giác rộng dần theo slider độ lặp: ${st.bright} ô sáng`,
      });
    } else if (step === 2) {
      note(`gom chuỗi bit: ${st.nBlocks} khối · ${st.gPlain.distinct} chuỗi khác nhau · ${st.plainDup} khối trùng`, {
        sub: st.plainDup ? `nhóm lớn nhất ${st.maxGroup} khối` : "độ lặp đang thấp — kéo slider lên để khối trùng xuất hiện",
      });
      sweepRows(animate);
    } else if (step === 3) {
      note(st.cbc
        ? `CBC đang bật: bản mã chỉ còn ${st.cbcDup} khối trùng. Gạt sang ECB để xem bóng hiện lại.`
        : `ECB: ${st.ecbDup} khối trùng trên bản mã, đúng bằng ${st.plainDup} khối trùng trên bản rõ — từng viền vàng nhấp nháy cùng pha là một cặp khối nguyên văn như nhau.`, {
        sub: st.ecbKeepsShadow ? "kiểm tra bằng mã: phép gom nhóm của bản mã trùng khớp hoàn toàn với bản rõ" : "cảnh báo: mô hình đã lệch, hai phép gom không khớp nhau",
      });
    } else if (step === 4) {
      note(st.cbc
        ? `IV ${hex(st.IV)} vào đầu chuỗi · mỗi khối XOR khối bản mã trước · bản mã còn ${st.cbcDup} khối trùng.`
        : `Cấu trúc chuỗi đã bày ra: IV ${hex(st.IV)} chờ ở đầu băng, mũi tên nối khối nọ sang khối kia. Nhưng đang bật ECB nên không khối nào trộn với IV — bản rõ vẫn còn ${st.plainDup} khối trùng.`, {
        sub: st.cbc ? `số khối trùng rơi từ ${st.plainDup} (bản rõ) xuống ${st.cbcDup}` : "mũi tên còn mờ: gạt sang \"Liên kết khối (CBC)\" để chuỗi chạy thật",
      });
    } else if (step === 5) {
      note(`khóa ${st.key} → dòng khóa ${hex(st.K)} · ${st.cbc ? `CBC giữ ${st.cbcDup} khối trùng` : `ECB giữ nguyên ${st.ecbDup} khối trùng, không đổi theo khóa`}`);
    } else if (step === 6) {
      note(`${st.nBlocks} khối = ${st.pairCount} phép so, mắt đếm được. Bản ghi ${CAP_BLOCKS} khối = ${grp(st.capPairs)} phép so.`);
    }
    return st;
  }

  function ariaFor(st) {
    return `Lưới bản rõ ${SIDE}×${SIDE} ô với ${st.bright} ô sáng, R = ${dec(st.R)}, chia thành ${st.nBlocks} khối ${BSIZE}×${BSIZE}; phép gom chuỗi bit cho ${st.plainDup} khối trùng, nhóm lớn nhất ${st.maxGroup} khối. Bản mã theo ${st.cbc ? "CBC với IV " + hex(st.IV) : "ECB với khóa " + hex(st.K)} còn ${st.shownDup} khối trùng.`;
  }

  function telemetry() {
    const st = stateOf(s);
    const verdictTone = st.shownDup <= 1 ? "ok" : "bad";
    const verdict = st.shownDup === 0
      ? "sạch bóng"
      : st.shownDup <= 1 ? "còn 1 khối trùng" : `còn ${st.shownDup} khối trùng`;
    return [
      { k: "ô sáng / ô lưới", v: `${st.bright}/${SIDE * SIDE}` },
      { k: `khối ${BSIZE}×${BSIZE} (16 bit)`, v: st.nBlocks },
      { k: "khối trùng · bản rõ", v: st.plainDup, tone: st.plainDup ? "bad" : "ok" },
      { k: "nhóm trùng lớn nhất", v: st.maxGroup, tone: st.maxGroup > 1 ? "gold" : "" },
      { k: "khối trùng · ECB", v: st.ecbDup, tone: st.ecbDup ? "bad" : "ok" },
      { k: "khối trùng · CBC", v: st.cbcDup, tone: st.cbcDup <= 1 ? "ok" : "bad" },
      { k: "IV đang dùng", v: hex(st.IV) },
      { k: "chế độ đang vẽ", v: st.cbc ? "CBC" : "ECB" },
      { k: "ECB có giữ nguyên nhóm?", v: st.ecbKeepsShadow ? "khớp bản rõ" : "LỖI MÔ HÌNH", tone: st.ecbKeepsShadow ? "ok" : "bad" },
      { k: "kết luận", v: verdict, tone: verdictTone },
    ];
  }

  function brute() {
    const st = stateOf(s);
    const page = st.shown;

    // 1) So từng cặp trên đúng số khối đang vẽ.
    let pagePairs = 0;
    let pageTries = 0;
    for (let i = 0; i < page.length; i += 1) {
      for (let j = i + 1; j < page.length; j += 1) {
        pageTries += 1;
        if (page[i] === page[j]) pagePairs += 1;
      }
    }

    // 2) Vét cả không gian khóa: bóng có phụ thuộc khóa không?
    let keyTries = 0;
    let sameCount = 0;
    for (let k = 0; k < KEY_SPACE; k += 1) {
      const bs = chainOf(st.plain, keyMask(k), st.IV, st.cbc);
      let p = 0;
      for (let i = 0; i < bs.length; i += 1) {
        for (let j = i + 1; j < bs.length; j += 1) {
          keyTries += 1;
          if (bs[i] === bs[j]) p += 1;
        }
      }
      if (p === pagePairs) sameCount += 1;
    }

    // 3) Cùng phép đếm nhưng trên một bản ghi dài — chạm trần thì dừng và nói thẳng.
    const long = [];
    if (page.length) {
      while (long.length < CAP_BLOCKS) long.push(page[long.length % page.length]);
    }
    let capTries = 0;
    let capPairs = 0;
    let scanned = 0;
    let capped = false;
    for (let i = 0; i < long.length && !capped; i += 1) {
      for (let j = i + 1; j < long.length; j += 1) {
        capTries += 1;
        if (capTries > PAIR_CAP) { capped = true; break; }
        if (long[i] === long[j]) capPairs += 1;
      }
      scanned = i + 1;
    }

    const cross = pagePairs === (st.cbc ? st.gCbc : st.gEcb).pairs;
    const total = pageTries + keyTries + capTries;
    const head = `Trên ${page.length} khối đang vẽ: ${pageTries} phép so tìm ra ${pagePairs} cặp trùng (${st.shownDup} khối trùng), khớp phép gom nhóm. Quét cả ${KEY_SPACE} giá trị khóa: ${sameCount}/${KEY_SPACE} khóa cho cùng con số.`;
    const tail = capped
      ? `Bản ghi ${CAP_BLOCKS} khối cần ${grp(st.capPairs)} phép so; trần ${grp(PAIR_CAP)} phép của trình duyệt bị chạm khi mới quét xong ${scanned} khối, thấy ${grp(capPairs)} cặp.`
      : `Bản ghi ${CAP_BLOCKS} khối cần ${grp(st.capPairs)} phép so; quét hết thấy ${grp(capPairs)} cặp.`;
    note(`${head} ${tail}`, {
      warn: capped,
      sub: `tổng ${grp(total)} phép so · ${st.cbc ? "CBC" : "ECB"} · gom nhóm bằng bảng tra chỉ cần ${page.length} phép · đổi khóa ${KEY_SPACE} lần không xóa được bóng`,
    });
    return { pagePairs, pageTries, keyTries, capTries, capped, cross, sameCount };
  }

  build();
  render(false);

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
    brute,
    step: () => step,
    destroy() { flush(); clear(stage); },
  };
}
