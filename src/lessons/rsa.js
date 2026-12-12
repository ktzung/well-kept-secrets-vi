// Bài: RSA từng bước (chương 03).
// Mọi con số trên hình, trong lời giảng và trong bảng số liệu đều dẫn xuất từ mô hình BigInt
// dưới đây TẠI THỜI ĐIỂM VẼ — không có kết quả nào gõ tay. Bốn hằng số khai báo một lần ở đầu
// tệp và được nói rõ bản chất: OPS_PER_SEC (tốc độ máy GIẢ ĐỊNH), REAL_BITS (cỡ khóa thật để đối
// chiếu), AGE_SECONDS (thước vật lý làm mốc so sánh), BAND_LO/HI (bảng mã ASCII cho bản rõ).

import { el, text, tween, clear, ringPoint, easeOut, easeInOut, reducedMotion } from "../lib/stage.js";
import { modPow, bits, bruteSeconds, humanSeconds } from "../lib/modmath.js";

// ---------------------------------------------------------------- dữ liệu thô
const PRIMES = [5, 7, 11, 13, 17, 19, 23]; // p và q chỉ được lấy từ danh sách này
const E_CAND = [3n, 5n, 7n, 17n, 65537n];  // ứng viên e: từng ứng viên đều bị kiểm bằng gcd
const DEF_E = 17n;                         // e mặc định của bài
const BAND_LO = 32;                        // mã ASCII in được đầu tiên
const BAND_HI = 126;                       // mã ASCII in được cuối cùng
const MASK = "•••";                        // ô bị che ở chế độ "chỉ nhìn thấy khóa công khai"

const OPS_PER_SEC = 1e8;                   // phép/giây — giả định, nói thẳng trong lời giảng
const REAL_BITS = 2048;                    // cỡ modulus RSA thật đang dùng
const YEAR_SECONDS = 365.25 * 24 * 3600;
const AGE_SECONDS = 13.8e9 * YEAR_SECONDS; // chỉ dùng làm thước so sánh

const W = 960;
const H = 700;
const NOTE_Y = 588;                        // dòng chú thích dưới hình
const PROBE_Y = 540;                       // dải dành riêng cho kết quả bấm "Thử phân tích n"
const ALICE = { x: 130, y: 195 };
const BOB = { x: 820, y: 195 };
const EVE = { x: 100, y: 135 };
const RING = { cx: 330, cy: 340, r: 140 };
const GRID = { cx: 330, cy: 330 };
const LANEA = 195;                         // dải mã hóa
const LANEB = 420;                         // dải giải mã
const SCALE = { base: 420, top: 150, left: 190, right: 760 };

const N = (v) => Number(v);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const OPS_LOG = Math.log10(OPS_PER_SEC);
const opsTxt = `10^${Math.round(OPS_LOG)}`;

// ---------------------------------------------------------------- số học tự viết
// gcd viết tay: ứng viên e, điểm trên vòng và ước số đều sàng qua đây.
function gcd(a, b) {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y > 0n) { const t = x % y; x = y; y = t; }
  return x;
}

const mod = (a, m) => ((a % m) + m) % m;

// Căn bậc hai nguyên của BigInt — vạch dừng thật của phép thử chia hết.
function isqrt(x) {
  if (x < 2n) return x;
  let lo = 1n, hi = x;
  while (lo < hi) {
    const mid = (lo + hi + 1n) >> 1n;
    if (mid * mid <= x) lo = mid; else hi = mid - 1n;
  }
  return lo;
}

// Euclid mở rộng, GIỮ LẠI TỪNG HÀNG chia để vẽ thành bảng. Mỗi hàng thỏa s·a + t·b = r.
function extGcd(a, b) {
  const rows = [{ div: null, q: null, r: a, s: 1n, t: 0n }];
  let r0 = a, r1 = b;
  let s0 = 1n, s1 = 0n;
  let t0 = 0n, t1 = 1n;
  while (r1 > 0n) {
    const q = r0 / r1;
    const r2 = r0 - q * r1;
    const s2 = s0 - q * s1;
    const t2 = t0 - q * t1;
    rows.push({ div: `${r0} = ${q} · ${r1} + ${r2}`, q, r: r2, s: s2, t: t2 });
    r0 = r1; r1 = r2;
    s0 = s1; s1 = s2;
    t0 = t1; t1 = t2;
  }
  return { rows, g: r0, s: s0, t: t0 };
}

// ---------------------------------------------------------------- mô hình sinh số
function model(s) {
  const pIdx = clamp(Math.round(N(s.pIdx) || 0), 0, PRIMES.length - 3);
  const qIdx = clamp(Math.round(N(s.qIdx) || 0), pIdx + 1, PRIMES.length - 1);
  const p = BigInt(PRIMES[pIdx]);
  const q = BigInt(PRIMES[qIdx]);
  const n = p * q;
  const phi = (p - 1n) * (q - 1n);
  const pubOnly = Boolean(s.pubOnly);

  // Sàng ứng viên e: lẻ, nằm trong (1, φ), nguyên tố cùng nhau với φ. Lý do loại cũng dẫn xuất.
  const screen = E_CAND.map((e) => {
    const odd = (e & 1n) === 1n;
    const inRange = e > 1n && e < phi;
    const g = gcd(e, phi);
    let why = "dùng được";
    if (!odd) why = "chẵn";
    else if (!inRange) why = e >= phi ? `vượt φ ${pubOnly ? MASK : `= ${phi}`}` : "không lớn hơn 1";
    else if (g !== 1n) why = `gcd = ${g}`;
    return { e, odd, inRange, g, ok: odd && inRange && g === 1n, why };
  });
  const usable = screen.filter((r) => r.ok).map((r) => r.e);
  const eIdx = clamp(Math.round(N(s.eIdx) || 0), 0, E_CAND.length - 1);
  const chosen = E_CAND[eIdx];
  const chosenRow = screen[eIdx];
  // Ứng viên được chọn phải qua sàng; không qua thì mô hình nói thẳng và quay về e hợp lệ.
  const e = usable.includes(chosen) ? chosen
    : usable.includes(DEF_E) ? DEF_E
      : usable.length ? usable[usable.length - 1] : phi - 1n;
  const fell = e !== chosen;

  const ge = gcd(e, phi);
  const eg = extGcd(phi, e);
  const d = mod(eg.t, phi);
  const edCheck = mod(e * d, phi);
  const dOk = ge === 1n && edCheck === 1n && d > 1n && d < phi;
  // Hàng quyết định là hàng có dư bằng 1: bảng phải thật sự có nó thì d mới có nghĩa.
  const pivot = eg.rows.find((r) => r.r === 1n && r.div !== null) || null;

  // Bản rõ: một mã ASCII trong dải in được, và bắt buộc nhỏ hơn n.
  const hiCode = Math.min(BAND_HI, N(n) - 1); // mã cuối cùng còn nhét vừa một khối
  const mIdx = clamp(Math.round(N(s.mIdx) || 0), 0, Math.max(0, hiCode - BAND_LO));
  const code = BAND_LO + mIdx;
  const m = BigInt(code);
  const mChar = String.fromCharCode(code);
  const mOk = m < n;

  const c = modPow(m, e, n);
  const m2 = modPow(c, d, n);
  const match = m2 === m;
  const mg = gcd(m, n);

  // Đếm TRỰC TIẾP số k trong [1, n) nguyên tố cùng nhau với n — phải khớp công thức φ.
  const ring = [];
  let coprime = 0n;
  for (let k = 1n; k < n; k += 1n) {
    const cp = gcd(k, n) === 1n;
    if (cp) coprime += 1n;
    ring.push({ k, cp });
  }
  const coprimeOk = coprime === phi;

  // Ô lưới p × q: mảng điểm mà hình vẽ dùng thẳng, độ dài là n.
  const cell = Math.max(9, Math.min(24, Math.floor(Math.min(430 / N(q), 300 / N(p)))));
  const dots = [];
  for (let i = 0; i < N(p); i += 1) for (let j = 0; j < N(q); j += 1) dots.push({ i, j });
  const grid = {
    cell,
    w: N(q) * cell,
    h: N(p) * cell,
    x0: GRID.cx - (N(q) * cell) / 2,
    y0: GRID.cy - (N(p) * cell) / 2,
    dots,
  };
  const dotOk = dots.length === N(n);

  // Hai cái cổng của kẻ tấn công, tính từ mô hình.
  const sqrtN = isqrt(n);
  const trials = sqrtN > 1n ? sqrtN - 1n : 0n;      // thử 2, 3, ..., ⌊√n⌋
  const divisors = [];
  for (let k = 2n; k <= sqrtN; k += 1n) divisors.push({ k, hits: n % k === 0n });
  const secFactor = bruteSeconds(trials, OPS_PER_SEC);
  const dSweep = phi > 0n ? phi - 1n : 0n;          // ứng viên d nếu đã biết φ
  const secD = bruteSeconds(dSweep, OPS_PER_SEC);

  // Ngoài suy ra cỡ khóa thật: 2^1024 tràn số học, nên đi đường log10.
  const realTrialsLog = (REAL_BITS / 2) * Math.log10(2);
  const realSecLog = realTrialsLog - OPS_LOG;
  const realSec = 10 ** realSecLog;
  const ageLog = Math.log2(AGE_SECONDS * OPS_PER_SEC); // số phép làm nổi trong tuổi vũ trụ
  const overAgeLog = realSecLog - Math.log10(AGE_SECONDS);
  const lgTrials = trials > 0n ? bits(trials) - 1 : 0;
  const lgReal = REAL_BITS / 2;
  const axisTop = lgReal + 90;
  const bytesPerBlock = Math.floor(bits(n) / 8);
  const realBytes = Math.floor(REAL_BITS / 8);
  const ageLabel = `${(AGE_SECONDS / YEAR_SECONDS / 1e9).toFixed(1).replace(".", ",")} tỉ năm`;

  return {
    pIdx, qIdx, p, q, n, phi, pubOnly, bitsN: bits(n),
    screen, usable, eIdx, chosen, chosenRow, e, fell,
    ge, eg, d, edCheck, dOk, pivot,
    hiCode, mIdx, code, m, mChar, mOk,
    c, m2, match, mg,
    ring, coprime, coprimeOk,
    grid, dotOk,
    sqrtN, trials, divisors, secFactor, dSweep, secD,
    realTrialsLog, realSecLog, realSec, ageLog, overAgeLog,
    lgTrials, lgReal, axisTop, bytesPerBlock, realBytes, ageLabel,
  };
}

export const meta = {
  id: "rsa",
  chapter: 3,
  title: "RSA từng bước",
  sub: "Đúc hai khóa từ một ô lưới, rồi xem cái gì khiến chiều ngược lại đắt đến thế",
  minutes: 10,
};

export const initialState = { pIdx: 2, qIdx: 5, eIdx: 3, mIdx: 33, pubOnly: false };

export function controls(s) {
  const st = model(s);
  return [
    {
      type: "range", id: "pIdx", label: "Số nguyên tố p",
      min: 0, max: PRIMES.length - 3, step: 1, value: st.pIdx,
      fmt: (v) => String(PRIMES[clamp(Math.round(N(v)), 0, PRIMES.length - 3)]),
    },
    {
      type: "range", id: "qIdx", label: "Số nguyên tố q (luôn lớn hơn p)",
      min: st.pIdx + 1, max: PRIMES.length - 1, step: 1, value: st.qIdx,
      fmt: (v) => String(PRIMES[clamp(Math.round(N(v)), 0, PRIMES.length - 1)]),
    },
    {
      type: "range", id: "eIdx", label: "Ứng viên số mũ e",
      min: 0, max: E_CAND.length - 1, step: 1, value: st.eIdx,
      fmt: (v) => {
        const row = st.screen[clamp(Math.round(N(v)), 0, E_CAND.length - 1)];
        return row.ok ? String(row.e) : `${row.e} (loại)`;
      },
    },
    {
      type: "range", id: "mIdx", label: "Vị trí ký tự bản rõ trong dải ASCII",
      min: 0, max: Math.max(0, st.hiCode - BAND_LO), step: 1, value: st.mIdx,
      fmt: (v) => {
        const code = BAND_LO + clamp(Math.round(N(v)), 0, Math.max(0, st.hiCode - BAND_LO));
        return `${code} “${String.fromCharCode(code)}”`;
      },
    },
    { type: "toggle", id: "pubOnly", label: "Chỉ nhìn thấy khóa công khai", value: st.pubOnly },
    { type: "button", id: "brute", label: "Thử phân tích n" },
  ];
}

export const steps = [
  {
    id: "hai-khoa",
    kicker: "Hai khóa",
    title: "Một khóa dán lên tường, một khóa không rời máy",
    body: (st) =>
      `RSA cho các bạn hai khóa chứ không phải một. Khóa công khai (n, e) = (${st.n}, ${st.e}) gửi cho cả thế giới — đó là thẻ sáng bên trái. Khóa riêng d = ${st.d} nằm lại trong máy người nhận và chưa từng đi trên đường dây. Chuyện cần giải thích nằm ở chỗ này: d không phải một số ngẫu nhiên khác, nó được đúc ra từ chính n và e, nhưng đi ngược từ (n, e) về d là một việc khác hẳn. Bốn bước sau dựng từng mảnh: ô lưới p × q, vòng đếm φ, bảng Euclid, rồi một bản rõ bay qua phép luỹ thừa.`,
  },
  {
    id: "luoi",
    kicker: "Bước 1",
    title: "Ô lưới p × q: n là số điểm đếm được",
    body: (st) =>
      `Người làm khóa lấy hai số nguyên tố p = ${st.p} và q = ${st.q}, trải thành ô lưới ${st.p} hàng × ${st.q} cột. Đếm từng điểm một: ${st.grid.dots.length} điểm, đúng bằng n = p × q = ${st.n} — hình vừa kiểm bằng cách đếm thật chứ không tin phép nhân. n dài ${st.bitsN} bit, và đó là con số duy nhất ở bước này lộ ra ngoài. Muốn lấy lại p và q, kẻ phá phải cắt lại cái lưới mà không biết đường cắt nằm đâu; toàn bộ canh bạc RSA đặt ở chỗ đó.`,
  },
  {
    id: "vong-phi",
    kicker: "Bước 2",
    title: "Vòng n điểm, và những điểm sáng vì nguyên tố cùng nhau",
    body: (st) =>
      `Vòng trên hình có ${st.n - 1n} điểm, đánh số từ 1. Điểm nào nguyên tố cùng nhau với n = ${st.n} thì sáng màu vàng, và mô hình vừa đếm trực tiếp được ${st.coprime} điểm — khớp từng một với công thức φ = (${st.p} − 1)(${st.q} − 1) = ${st.phi}. φ là khoảng mà số mũ sống trong đó, nên e phải nguyên tố cùng nhau với φ: bảng sàng bên phải ghi rõ từng ứng viên ${E_CAND.join(", ")} đạt hay bị loại vì lý do gì. Ứng viên đang chọn là ${st.chosen}: ${st.chosenRow.ok ? `đạt vì gcd = ${st.chosenRow.g}` : `bị loại vì ${st.chosenRow.why}`}, nên ${st.fell ? `mô hình quay về e = ${st.e}` : `đang dùng e = ${st.e}`}.`,
  },
  {
    id: "euclid",
    kicker: "Bước 3",
    title: "Euclid mở rộng: từng hàng chia để dư, nghịch đảo hiện ra",
    body: (st) =>
      `Bảng bên trái là Euclid mở rộng chạy trên (φ, e) = (${st.phi}, ${st.e}): mỗi hàng là một phép chia có dư thật, ghi cả thương lẫn dư, cộng hai hệ số s và t sao cho s·φ + t·e đúng bằng số dư của hàng ấy. Hàng có dư bằng 1 là hàng quyết định, hệ số t của nó cho nghịch đảo: d = ${st.d}. Kiểm lại bằng phép nhân thật chứ không bằng lời hứa: ${st.e} × ${st.d} mod ${st.phi} = ${st.edCheck}. Từ đây (n, e) là khóa công khai, còn p, q, φ, d là thứ phải giấu — bật "chỉ nhìn thấy khóa công khai" để dựng đúng góc nhìn của người ngoài.`,
  },
  {
    id: "luua-thua",
    kicker: "Bước 4",
    title: "Bản rõ bay vào hộp luỹ thừa, bay ra là bản mã",
    body: (st) =>
      `Bản rõ ở đây là một mã ASCII: ký tự “${st.mChar}” có mã m = ${st.m}, và ${st.m} < ${st.n} nên nó nhét vừa một khối — khối to hơn n là mất chữ. Mã hóa chỉ là một phép luỹ thừa: c = m^e mod n = ${st.c}, và gói c này đi ra đường dây công cộng. Người nhận tính m′ = c^d mod n = ${st.m2}, hình so sánh hai số bằng phép so sánh thật: ${st.match ? `m′ khớp m = ${st.m}` : "m′ lệch m — mô hình đang sai"}. gcd(m, n) = ${st.mg}: ngay cả khi m không nguyên tố cùng nhau với n thì cặp phép vẫn trả đúng bản rõ.`,
  },
  {
    id: "hai-cong",
    kicker: "Vì sao không suy ra d",
    title: "Từ (n, e) muốn có d phải qua hai cái cổng",
    body: (st) =>
      `Eve chụp được đúng (n, e) = (${st.n}, ${st.e}). Muốn có d thì phải có φ, mà muốn có φ thì phải tách n ra hai thừa số: cổng thứ nhất bắt cô ta thử chia hết từng số từ 2 tới căn bậc hai ${st.sqrtN} của n, tức ${st.trials} phép — bấm "Thử phân tích n" để chạy thật và đếm thật từng bước dò. Cổng thứ hai: nếu φ đã nằm trong tay thì chẳng còn gì để phân tích, chỉ việc quét ${st.dSweep} ứng viên d trong khoảng từ 1 tới φ. Ở cỡ này cả hai cổng đều rẻ: ${humanSeconds(st.secFactor)} và ${humanSeconds(st.secD)}.`,
  },
  {
    id: "co-that",
    kicker: "Cỡ thật",
    title: "Hai cái cổng ở 2048 bit, và hai điều RSA không tự làm",
    body: (st) =>
      `Cùng thuật toán đó với n dài ${REAL_BITS} bit: căn bậc hai của n cỡ 10^${Math.round(st.realTrialsLog)}, nên phép thử chia hết cần khoảng 10^${Math.round(st.realSecLog)} giây ở ${opsTxt} phép mỗi giây — gấp 10^${Math.round(st.overAgeLog)} lần ${st.ageLabel}. Ô lưới ${st.p} × ${st.q} của các bạn thành hai số ${REAL_BITS / 2} bit, và chưa ai tìm được cách cắt rẻ hơn. Hai điều phải nói thêm để khỏi hiểu nhầm: mỗi khối chỉ nhét được ${st.bytesPerBlock} byte ở cỡ này (khóa thật ${st.realBytes} byte), nên bao giờ cũng phải bọc padding trước khi mã hóa; và phép luỹ thừa tự nó không chứng minh ai đang gửi — chuyện đó thuộc về chữ ký số.`,
  },
];

// ---------------------------------------------------------------- vẽ
export function create(host) {
  const { stage } = host;
  let s = { ...initialState };
  let step = 0;
  let anim = true;
  let cancels = [];
  // Lời hẹn vẽ trễ cũng phải bị hủy khi vẽ lại, nếu không nó thả chữ mồ côi đè lên hình mới.
  let timers = [];
  let probe = null;     // kết quả một lần chạy thật của phép thử chia hết
  let probeKey = "";

  const flush = () => {
    for (const c of cancels) c.cancel();
    cancels.length = 0;
    for (const h of timers) clearTimeout(h);
    timers = [];
  };
  const tw = (opts) => { cancels.push(tween(opts)); };
  const later = (fn, ms) => {
    if (!anim || reducedMotion()) { fn(); return; }
    const h = setTimeout(() => { timers = timers.filter((t) => t !== h); fn(); }, ms);
    timers.push(h);
  };
  // fade() của thư viện không trả tay nắm hủy nên bọc qua tw(): flush() cắt được mọi lời hẹn
  // sáng dần, nếu không chữ của hình cũ vẫn hiện khi hình mới đã vẽ.
  const fd = (node, dur = 300, delay = 0) => {
    if (!anim || reducedMotion()) { node.style.opacity = "1"; return; }
    const run = () => {
      node.style.opacity = "0";
      tw({ from: 0, to: 1, dur, ease: easeOut, step: (v) => { node.style.opacity = String(v); } });
    };
    if (delay > 0) later(run, delay); else run();
  };
  // p, q, φ, d là phần khóa riêng của mô hình: tắt/che theo toggle.
  const pv = (st, v) => (st.pubOnly ? MASK : String(v));
  const ringFrac = (frac, r = RING.r) => ringPoint(RING.cx, RING.cy, r, frac);

  const layer = {};

  function build() {
    clear(stage);
    stage.setAttribute("viewBox", `0 0 ${W} ${H}`);
    stage.setAttribute("role", "img");
    layer.chain = el("g", { class: "l-chain" });
    layer.figure = el("g", { class: "l-figure" });
    layer.packets = el("g", { class: "l-packets" });
    layer.probe = el("g", { class: "l-probe" });
    layer.note = el("g", { class: "l-note" });
    stage.append(layer.chain, layer.figure, layer.packets, layer.probe, layer.note);
  }

  const charW = (str, px) => String(str).length * px * 0.62;

  function line(g, x1, y1, x2, y2, tone, dash = "6 5", wdt = 1.4) {
    g.appendChild(el("path", {
      d: `M${x1} ${y1} L${x2} ${y2}`,
      style: `stroke:${tone};stroke-width:${wdt};fill:none;stroke-dasharray:${dash}`,
    }));
  }

  function arrowHead(g, x, y, dir, tone) {
    g.appendChild(el("path", { d: `M${x} ${y} l${-10 * dir} -5 l0 10 z`, style: `fill:${tone}` }));
  }

  function person(g, at, name, tone) {
    const grp = el("g", { transform: `translate(${at.x} ${at.y})` });
    grp.append(
      el("circle", { r: 21, class: `head ${tone}` }),
      el("path", { d: "M-31 46 C-31 22 31 22 31 46", class: `body ${tone}` }),
      text(name, { y: 70, "text-anchor": "middle", class: `name ${tone}` }),
    );
    g.appendChild(grp);
    return grp;
  }

  function wrapWords(str, max) {
    const out = [];
    let cur = "";
    for (const w of String(str).split(" ")) {
      if (cur && (cur + " " + w).length > max) { out.push(cur); cur = w; }
      else cur = cur ? `${cur} ${w}` : w;
    }
    if (cur) out.push(cur);
    return out;
  }

  function note(str, { warn = false, sub = null } = {}) {
    clear(layer.note);
    const maxLines = sub ? 2 : 3;
    let lines = wrapWords(str, 92);
    // Không cắt chữ: overflow thì nới bề rộng dòng, vì chữ tràn ra mép là hỏng khung.
    for (const wd of [100, 110, Math.ceil(String(str).length / maxLines) + 2]) {
      if (lines.length > maxLines) lines = wrapWords(str, wd);
    }
    const t = el("text", { x: W / 2, y: NOTE_Y, "text-anchor": "middle", class: warn ? "note warn" : "note" });
    lines.forEach((ln, i) => t.appendChild(el("tspan", { x: W / 2, dy: i === 0 ? 0 : 18 }, ln)));
    layer.note.appendChild(t);
    fd(t, 260);
    if (sub) {
      layer.note.appendChild(
        text(sub, { x: W / 2, y: NOTE_Y + lines.length * 18 + 8, "text-anchor": "middle", class: "note sub" }),
      );
    }
  }

  // Gói bay từ (x0,y0) tới (x1,y1). Không hai gói nào chung cả điểm cất lẫn điểm đậu, và gói
  // sau chỉ cất cánh sau khi gói trước mờ hẳn và bị gỡ.
  function packet(x0, y0, x1, y1, label, tone, dur = 620, delay = 0) {
    const launch = () => {
      const w = charW(label, 12.5) + 22;
      // Transform khởi tạo phải có NGAY KHI NỐI VÀO CÂY: tween chỉ dời node ở frame kế tiếp,
      // thiếu nó thì một frame vẽ gói ở góc gốc và mắt thấy loé ở mép trên trái.
      const g = el("g", { class: "packet", transform: `translate(${x0} ${y0})` });
      g.append(
        el("rect", {
          x: -w / 2, y: -13, width: w, height: 26, rx: 13,
          style: `fill:var(--panel);stroke:${tone};stroke-width:1.8`,
        }),
        text(label, { y: 5, "text-anchor": "middle", class: "packet-label" }),
      );
      layer.packets.appendChild(g);
      tw({
        from: 0, to: 1, dur: anim && !reducedMotion() ? dur : 0, ease: easeInOut,
        step: (v) => g.setAttribute("transform", `translate(${x0 + (x1 - x0) * v} ${y0 + (y1 - y0) * v})`),
        done: () => {
          tw({ from: 1, to: 0, dur: 220, step: (v) => { g.style.opacity = String(v); }, done: () => g.remove() });
        },
      });
    };
    if (delay > 0) later(launch, delay); else launch();
  }

  function pulse(node) {
    const rect = node.querySelector("rect");
    if (!rect || !anim || reducedMotion()) return;
    tw({ from: 1.6, to: 4.6, dur: 240, ease: easeOut, step: (v) => rect.setAttribute("stroke-width", v), done: () => {
      tw({ from: 4.6, to: 2.1, dur: 420, ease: easeInOut, step: (v) => rect.setAttribute("stroke-width", v) });
    } });
  }

  // ---------------------------------------------------------- dải khóa trên đầu
  const CHAINDEF = [
    { key: "p", priv: true }, { key: "q", priv: true }, { key: "n", priv: false },
    { key: "φ", priv: true }, { key: "e", priv: false }, { key: "d", priv: true },
    { key: "m", priv: false }, { key: "c", priv: false }, { key: "m′", priv: false },
  ];
  // Mỗi bước chỉ soi sáng những đại lượng lời giảng đang đọc tới.
  const LIVE = [
    ["n", "e", "d"],
    ["p", "q", "n"],
    ["n", "φ", "e"],
    ["φ", "e", "d"],
    ["e", "d", "m", "c", "m′"],
    ["n", "e", "d", "φ"],
    ["p", "q", "n", "φ", "e", "d"],
  ];

  function drawChain(st) {
    clear(layer.chain);
    const vals = {
      p: pv(st, st.p), q: pv(st, st.q), n: String(st.n),
      "φ": pv(st, st.phi), e: String(st.e), d: pv(st, st.d),
      m: String(st.m), c: String(st.c), "m′": String(st.m2),
    };
    const live = new Set(LIVE[clamp(step, 0, LIVE.length - 1)]);
    const items = CHAINDEF.map((d) => {
      const str = `${d.key} = ${vals[d.key]}`;
      return { ...d, str, w: charW(str, 12.5) + 20 };
    });
    const gap = 9;
    const total = items.reduce((a, b) => a + b.w + gap, 0) - gap;
    let x = clamp((W - total) / 2, 44, W - 44 - total);
    for (const it of items) {
      const on = live.has(it.key);
      const tone = it.priv ? "var(--eve)" : "var(--gold)";
      const g = el("g", {});
      g.append(
        el("rect", {
          x, y: 46, width: it.w, height: 28, rx: 8,
          style: `fill:var(--panel);stroke:${on ? tone : "var(--rule)"};stroke-width:${on ? 1.8 : 1}`,
        }),
        text(it.str, {
          x: x + it.w / 2, y: 64, "text-anchor": "middle", class: "packet-label",
          style: `fill:${on ? (it.priv ? "var(--eve)" : "var(--ink)") : "var(--ink-2)"}`,
        }),
      );
      g.style.opacity = on ? "1" : "0.45";
      layer.chain.appendChild(g);
      x += it.w + gap;
    }
    layer.chain.appendChild(
      text(
        st.pubOnly ? "chế độ người ngoài: chỉ (n, e) lộ thiên" : "chế độ toàn mô hình: mọi đại lượng hiện đủ",
        { x: 480, y: 96, "text-anchor": "middle", class: "cap", style: `fill:${st.pubOnly ? "var(--eve)" : "var(--ink-2)"}` },
      ),
    );
  }

  // ---------------------------------------------------------- bước 1: hai khóa
  function drawKeys(st) {
    const g = layer.figure;
    person(g, ALICE, "Alice", "alice");
    person(g, BOB, "Bob", "bob");
    line(g, ALICE.x + 60, 235, BOB.x - 60, 235, "var(--ink-2)");
    g.appendChild(text("đường dây công cộng", { x: 480, y: 288, "text-anchor": "middle", class: "cap" }));

    const pub = el("g", {});
    pub.append(
      el("rect", { x: 220, y: 320, width: 260, height: 78, rx: 12, style: "fill:var(--panel);stroke:var(--gold);stroke-width:1.6" }),
      text("khóa công khai (n, e)", { x: 350, y: 348, "text-anchor": "middle", class: "cap big" }),
      text(`(${st.n}, ${st.e}) — gửi cho cả thế giới`, { x: 350, y: 374, "text-anchor": "middle", class: "cap" }),
    );
    pub.style.opacity = "0";
    g.appendChild(pub);

    const priv = el("g", {});
    priv.append(
      el("rect", { x: 220, y: 424, width: 260, height: 78, rx: 12, style: "fill:var(--panel);stroke:var(--eve);stroke-width:1.6" }),
      text("khóa riêng d", { x: 350, y: 452, "text-anchor": "middle", class: "cap big", style: "fill:var(--eve)" }),
      text(`${pv(st, st.d)} — không rời máy người nhận`, { x: 350, y: 478, "text-anchor": "middle", class: "cap" }),
    );
    priv.style.opacity = "0";
    g.appendChild(priv);

    fd(pub, 320, 200);
    later(() => packet(490, 359, 700, 359, `(${st.n}, ${st.e})`, "var(--gold)", 700), 650);
    later(() => { fd(priv, 320); pulse(pub); pulse(priv); }, 1700);
  }

  // ---------------------------------------------------------- bước 2: ô lưới
  function drawGrid(st) {
    const g = layer.figure;
    const { cell, x0, y0, w, h } = st.grid;
    g.appendChild(text(`ô lưới ${num0(st, st.p)} hàng × ${num0(st, st.q)} cột`, { x: 480, y: 130, "text-anchor": "middle", class: "cap big" }));

    const rows = [];
    for (let i = 0; i < N(st.p); i += 1) {
      const row = el("g", {});
      for (let j = 0; j < N(st.q); j += 1) {
        row.appendChild(el("circle", {
          cx: x0 + j * cell + cell / 2,
          cy: y0 + i * cell + cell / 2,
          r: Math.max(1.8, cell * 0.19),
          style: "fill:var(--gold)",
        }));
      }
      row.style.opacity = "0";
      rows.push(row);
    }
    const frame = el("g", {});
    frame.append(
      el("rect", { x: x0 - 4, y: y0 - 4, width: w + 8, height: h + 8, rx: 6, style: "fill:none;stroke:var(--rule);stroke-width:1.2" }),
      ...rows,
    );
    g.appendChild(frame);
    g.append(
      text(`${num0(st, st.p)} hàng`, { x: x0 - 14, y: y0 + h / 2 + 4, "text-anchor": "end", class: "cap" }),
      text(`${num0(st, st.q)} cột`, { x: x0 + w / 2, y: y0 - 16, "text-anchor": "middle", class: "cap" }),
    );

    const panel = el("g", {});
    panel.append(
      text("đếm điểm thật trên hình", { x: 640, y: 200, class: "cap" }),
      text("số điểm đã dựng", { x: 640, y: 240, class: "cap" }),
    );
    const counter = text("0", { x: 640, y: 300, class: "cap big", style: "fill:var(--gold);font-size:34px" });
    const okLine = text("", { x: 640, y: 356, class: "cap" });
    panel.append(
      counter,
      text(`n = p × q = ${st.n}`, { x: 640, y: 400, class: "cap big" }),
      okLine,
      text(`${st.bitsN} bit trên máy`, { x: 640, y: 452, class: "cap" }),
    );
    g.appendChild(panel);

    const per = anim && !reducedMotion() ? Math.min(70, 620 / Math.max(1, rows.length)) : 0;
    rows.forEach((r, i) => fd(r, 260, per * i));
    const target = st.grid.dots.length;
    if (anim && !reducedMotion()) {
      tw({ from: 0, to: target, dur: 700, ease: easeOut, step: (v) => { counter.textContent = String(Math.round(v)); } });
    } else {
      counter.textContent = String(target);
    }
    later(() => {
      const ok = target === N(st.n);
      okLine.textContent = ok ? `đếm được ${target} = n` : `LỖI MÔ HÌNH: đếm được ${target}`;
      okLine.setAttribute("style", `fill:${ok ? "var(--alice)" : "var(--eve)"}`);
    }, 720);
  }

  const num0 = (st, v) => (st.pubOnly ? MASK : String(v));

  // ---------------------------------------------------------- bước 3: vòng φ
  function drawRing(st) {
    const g = layer.figure;
    g.append(
      el("circle", { cx: RING.cx, cy: RING.cy, r: RING.r, class: "ring-line" }),
      text(`vòng ${st.n - 1n} điểm · n = ${st.n}`, { x: 480, y: 130, "text-anchor": "middle", class: "cap big" }),
    );
    const dotsG = el("g", {});
    const pts = [];
    st.ring.forEach((pt, i) => {
      const [x, y] = ringFrac(i / st.ring.length);
      const dot = el("circle", {
        cx: x, cy: y, r: pt.cp ? 3.1 : 1.9,
        style: `fill:${pt.cp ? "var(--gold)" : "var(--rule)"}`,
      });
      dot.style.opacity = pt.cp ? "0" : "0.5";
      dotsG.appendChild(dot);
      pts.push({ node: dot, cp: pt.cp });
    });
    g.appendChild(dotsG);
    g.append(
      text(`${st.n - 1n} điểm`, { x: RING.cx, y: RING.cy - 8, "text-anchor": "middle", class: "cap big" }),
      text("đếm từ 1", { x: RING.cx, y: RING.cy + 16, "text-anchor": "middle", class: "cap" }),
    );

    const every = Math.max(1, Math.ceil(st.ring.length / 12));
    st.ring.forEach((pt, i) => {
      if ((i + 1) % every !== 0) return;
      const [x, y] = ringFrac(i / st.ring.length, RING.r + 22);
      g.appendChild(text(String(pt.k), { x, y: y + 4, "text-anchor": "middle", class: "tick-label" }));
    });

    const sweep = el("circle", { cx: RING.cx, cy: RING.cy - RING.r, r: 7, class: "hop" });
    sweep.style.opacity = "0";
    g.appendChild(sweep);

    const panel = el("g", {});
    panel.append(
      text(`φ = (${num0(st, st.p)} − 1)(${num0(st, st.q)} − 1)`, { x: 620, y: 168, class: "cap" }),
      text(`= ${num0(st, st.phi)}`, { x: 620, y: 206, class: "cap big", style: "fill:var(--gold);font-size:26px" }),
      text(`đếm trực tiếp: ${num0(st, st.coprime)}`, { x: 620, y: 250, class: "cap" }),
      text(st.pubOnly ? "đang ẩn" : st.coprimeOk ? "khớp công thức" : "LỖI MÔ HÌNH", { x: 800, y: 250, class: "cap", style: `fill:${!st.pubOnly && st.coprimeOk ? "var(--alice)" : "var(--eve)"}` }),
    );
    g.appendChild(panel);

    const scr = el("g", {});
    scr.appendChild(text("sàng ứng viên e theo φ", { x: 620, y: 302, class: "cap big" }));
    st.screen.forEach((r, i) => {
      const y = 340 + i * 34;
      const tone = r.ok ? (r.e === st.e ? "var(--gold)" : "var(--alice)") : "var(--eve)";
      scr.append(
        el("rect", { x: 620, y: y - 15, width: 296, height: 27, rx: 8, style: `fill:var(--panel);stroke:${tone};stroke-width:${r.e === st.e ? 2.2 : 1.2}` }),
        text(`e = ${r.e} · ${r.why}`, { x: 632, y: y + 4, class: "cap", style: `fill:${tone}` }),
      );
    });
    g.appendChild(scr);

    panel.style.opacity = "0";
    fd(panel, 300, 140);
    scr.style.opacity = "0";
    fd(scr, 320, 620);

    if (!anim || reducedMotion()) {
      pts.forEach((d) => { if (d.cp) d.node.style.opacity = "1"; });
      return;
    }
    sweep.style.opacity = "1";
    tw({ from: 0, to: 1, dur: 860, ease: easeInOut, step: (v) => {
      const [x, y] = ringFrac(v);
      sweep.setAttribute("cx", x);
      sweep.setAttribute("cy", y);
      const upto = Math.min(pts.length - 1, Math.floor(v * pts.length));
      for (let i = 0; i <= upto; i += 1) {
        if (pts[i].cp) pts[i].node.style.opacity = "1";
      }
    }, done: () => {
      tw({ from: 1, to: 0, dur: 320, step: (v) => { sweep.style.opacity = String(v); } });
    } });
  }

  // ---------------------------------------------------------- bước 4: bảng Euclid
  function drawEuclid(st) {
    const g = layer.figure;
    g.appendChild(text(`Euclid mở rộng trên (φ, e) = (${num0(st, st.phi)}, ${st.e})`, { x: 330, y: 140, "text-anchor": "middle", class: "cap big" }));
    if (st.pubOnly) {
      const lock = el("g", {});
      lock.append(
        el("rect", { x: 210, y: 200, width: 240, height: 130, rx: 12, style: "fill:none;stroke:var(--eve);stroke-width:2;stroke-dasharray:7 6" }),
        text(`${num0(st, st.phi)} = ?`, { x: 330, y: 258, "text-anchor": "middle", class: "cap big" }),
        text(`${st.eg.rows.length} hàng chia bị che`, { x: 330, y: 296, "text-anchor": "middle", class: "cap" }),
        text("không có φ thì không có bảng này", { x: 330, y: 368, "text-anchor": "middle", class: "cap", style: "fill:var(--eve)" }),
      );
      g.appendChild(lock);
      fd(lock, 320, 160);
      drawEuclidPanel(st, true);
      return;
    }

    const rows = st.eg.rows;
    const rowH = Math.min(38, 300 / Math.max(1, rows.length + 1));
    const top = 178;
    g.append(
      text("phép chia", { x: 100, y: top, class: "cap" }),
      text("dư r", { x: 352, y: top, class: "cap" }),
      text("hệ số s", { x: 430, y: top, class: "cap" }),
      text("hệ số t", { x: 512, y: top, class: "cap" }),
      el("line", { x1: 96, y1: top + 10, x2: 578, y2: top + 10, style: "stroke:var(--rule);stroke-width:1.2" }),
    );
    const rowNodes = [];
    rows.forEach((r, i) => {
      const y = top + 34 + i * rowH;
      const decide = r.div !== null && r.r === 1n;
      const stop = r.r === 0n;
      const grp = el("g", {});
      if (decide) {
        grp.appendChild(el("rect", { x: 94, y: y - 17, width: 484, height: 26, rx: 6, style: "fill:var(--panel);stroke:var(--gold);stroke-width:1.4" }));
      }
      grp.append(
        text(r.div === null ? `${r.r} = 1 · ${r.r} + 0 · ${st.e}` : r.div, { x: 104, y, class: "cap", style: stop ? "fill:var(--ink-2)" : null }),
        text(String(r.r), { x: 352, y, class: "cap big", style: `fill:${decide ? "var(--gold)" : "var(--ink)"}` }),
        text(r.div === null ? "1" : String(r.s), { x: 430, y, class: "cap" }),
        text(r.div === null ? "0" : String(r.t), { x: 512, y, class: "cap", style: decide ? "fill:var(--gold);font-weight:700" : null }),
      );
      grp.style.opacity = "0";
      g.appendChild(grp);
      rowNodes.push(grp);
    });
    const per = anim && !reducedMotion() ? Math.min(150, 820 / Math.max(1, rowNodes.length)) : 0;
    rowNodes.forEach((r, i) => fd(r, 260, per * i));
    drawEuclidPanel(st, false);
  }

  function drawEuclidPanel(st, hidden) {
    const g = layer.figure;
    const panel = el("g", {});
    panel.append(
      text("nghịch đảo của e theo φ", { x: 640, y: 168, class: "cap" }),
      text(`d = ${pv(st, st.d)}`, { x: 640, y: 216, class: "cap big", style: "fill:var(--gold);font-size:28px" }),
      text(hidden ? `${st.e} × ? mod ${num0(st, st.phi)} = ?` : `${st.e} × ${st.d} mod ${num0(st, st.phi)} = ${st.edCheck}`, { x: 640, y: 264, class: "cap" }),
      text(hidden ? "không kiểm được từ (n, e)" : st.dOk && st.pivot ? "e·d trả về 1: hợp lệ" : "LỖI MÔ HÌNH", {
        x: 640, y: 306, class: "cap", style: `fill:${!hidden && st.dOk && st.pivot ? "var(--alice)" : "var(--eve)"}`,
      }),
      text(hidden ? `${st.eg.rows.length} hàng chia đang bị che` : `${st.eg.rows.length} hàng chia, hàng dư 1 là chốt`, { x: 640, y: 348, class: "cap" }),
      text("d nhỏ hơn φ và chưa từng gửi đi", { x: 640, y: 390, class: "cap" }),
    );
    g.appendChild(panel);
    panel.style.opacity = "0";
    fd(panel, 320, anim && !reducedMotion() ? 880 : 0);
  }

  // ---------------------------------------------------------- bước 5: đường ống
  function drawPipe(st) {
    const g = layer.figure;
    const shells = el("g", {});
    const shell = (x, lane, label, tone) => {
      shells.append(
        el("rect", { x, y: lane - 20, width: 110, height: 50, rx: 10, style: `fill:var(--panel);stroke:${tone};stroke-width:1.4` }),
        text(label, { x: x + 55, y: lane - 28, "text-anchor": "middle", class: "cap" }),
      );
    };
    shell(90, LANEA, "bản rõ m", "var(--alice)");
    shell(655, LANEA, "bản mã c", "var(--gold)");
    shell(90, LANEB, "bản rõ suy ra m′", "var(--alice)");
    g.appendChild(shells);
    line(g, 200, LANEA, 340, LANEA, "var(--ink-2)");
    line(g, 560, LANEA, 655, LANEA, "var(--ink-2)");
    line(g, 710, 225, 710, LANEB, "var(--ink-2)");
    line(g, 710, LANEB, 560, LANEB, "var(--ink-2)");
    line(g, 340, LANEB, 200, LANEB, "var(--ink-2)");
    for (const [x, y, dir] of [[340, LANEA, 1], [655, LANEA, 1], [560, LANEB, -1], [200, LANEB, -1]]) arrowHead(g, x, y, dir, "var(--ink-2)");
    g.append(
      text("mã hóa bằng khóa công khai", { x: 450, y: LANEA - 63, "text-anchor": "middle", class: "cap" }),
      text("giải mã bằng khóa riêng", { x: 450, y: LANEB - 63, "text-anchor": "middle", class: "cap" }),
      text("đường dây công cộng — Eve đọc được c", { x: 450, y: 300, "text-anchor": "middle", class: "cap" }),
    );

    const box = (grp, lane, tone) => {
      const rect = el("rect", { x: 340, y: lane - 55, width: 220, height: 110, rx: 12, style: `fill:var(--panel);stroke:${tone};stroke-width:1.6` });
      const f1 = text("", { x: 450, y: lane - 14, "text-anchor": "middle", class: "cap big" });
      const f2 = text("", { x: 450, y: lane + 16, "text-anchor": "middle", class: "cap" });
      grp.append(rect, f1, f2);
      return { rect, f1, f2 };
    };
    const boxA = el("g", {});
    const boxB = el("g", {});
    const A = box(boxA, LANEA, "var(--gold)");
    const B = box(boxB, LANEB, "var(--eve)");
    g.append(boxA, boxB);
    A.f1.textContent = "c = m^e mod n";
    A.f2.textContent = `e = ${st.e}`;
    B.f1.textContent = "m′ = c^d mod n";
    B.f2.textContent = `d = ${pv(st, st.d)}`;

    const badge = text("", { x: 450, y: 500, "text-anchor": "middle", class: "cap big" });
    g.appendChild(badge);

    later(() => packet(240, LANEA, 330, LANEA, `m = ${st.m} “${st.mChar}”`, "var(--alice)", 620), 250);
    later(() => {
      A.f2.textContent = `${st.m}^${st.e} mod ${st.n} = ${st.c}`;
      pulse(boxA);
    }, 1000);
    later(() => packet(570, LANEA, 660, LANEA, `c = ${st.c}`, "var(--gold)", 600), 1300);
    later(() => packet(710, 240, 710, LANEB - 25, `c = ${st.c}`, "var(--gold)", 620), 2150);
    later(() => packet(660, LANEB, 575, LANEB, `c = ${st.c}`, "var(--gold)", 560), 2950);
    later(() => {
      B.f2.textContent = `${st.c}^${pv(st, st.d)} mod ${st.n} = ${st.m2}`;
      pulse(boxB);
    }, 3550);
    later(() => packet(330, LANEB, 215, LANEB, `m′ = ${st.m2}`, "var(--alice)", 620), 3750);
    later(() => {
      badge.textContent = st.match
        ? `m′ = ${st.m2} khớp m = ${st.m} → “${st.mChar}”`
        : `m′ = ${st.m2} lệch m = ${st.m} — mô hình sai`;
      badge.setAttribute("style", `fill:${st.match ? "var(--alice)" : "var(--eve)"}`);
    }, 4450);
  }

  // ---------------------------------------------------------- bước 6: hai cái cổng
  function drawEve(st) {
    const g = layer.figure;
    person(g, EVE, "Eve", "eve");
    const sees = el("g", {});
    sees.append(
      el("rect", { x: 210, y: 128, width: 220, height: 34, rx: 9, style: "fill:var(--panel);stroke:var(--gold);stroke-width:1.8" }),
      text(`(n, e) = (${st.n}, ${st.e})`, { x: 320, y: 150, "text-anchor": "middle", class: "packet-label" }),
      text("Eve chụp được", { x: 320, y: 118, "text-anchor": "middle", class: "cap" }),
    );
    const hide = el("g", {});
    hide.append(
      el("rect", { x: 580, y: 128, width: 220, height: 34, rx: 9, style: "fill:var(--panel);stroke:var(--eve);stroke-width:1.8" }),
      text(`p, q, φ, d = ${pv(st, st.d)}`, { x: 690, y: 150, "text-anchor": "middle", class: "packet-label", style: "fill:var(--eve)" }),
      text("Eve không có", { x: 690, y: 118, "text-anchor": "middle", class: "cap" }),
    );
    g.append(sees, hide);
    g.append(
      text(`cổng 1 · thử chia hết từ 2 tới √n = ${st.sqrtN}`, { x: 300, y: 210, "text-anchor": "middle", class: "cap big" }),
      text(`cổng 2 · nếu có φ = ${num0(st, st.phi)} thì quét d`, { x: 720, y: 210, "text-anchor": "middle", class: "cap big" }),
    );

    const cell = Math.min(38, 400 / Math.max(1, st.divisors.length));
    const x0 = 300 - (st.divisors.length * cell) / 2;
    const chips = el("g", {});
    const marks = [];
    st.divisors.forEach((dv, i) => {
      const cx = x0 + i * cell + cell / 2;
      const rect = el("rect", { x: cx - cell / 2 + 2, y: 226, width: cell - 4, height: 26, rx: 5, style: "fill:var(--panel);stroke:var(--rule);stroke-width:1" });
      chips.append(rect, text(String(dv.k), { x: cx, y: 244, "text-anchor": "middle", class: "cap" }));
      marks.push({ rect, dv });
    });
    chips.style.opacity = "0";
    g.appendChild(chips);
    const gateLine = text(`phải thử ${st.trials} ứng viên thì chạm ${num0(st, st.p)}`, { x: 300, y: 284, "text-anchor": "middle", class: "cap" });
    g.appendChild(gateLine);

    const barX = 560, barW = 340, barY = 226, barH = 26;
    const barFill = el("rect", { x: barX, y: barY, width: 0, height: barH, rx: 5, style: "fill:var(--eve);opacity:0.75" });
    g.append(
      el("rect", { x: barX, y: barY, width: barW, height: barH, rx: 5, style: "fill:none;stroke:var(--rule);stroke-width:1" }),
      barFill,
      text(st.pubOnly ? `${MASK} ứng viên d · cần φ trước` : `${st.dSweep} ứng viên d · ${humanSeconds(st.secD)}`, { x: 720, y: 284, "text-anchor": "middle", class: "cap" }),
    );

    g.append(
      text(`cùng cổng 1 với n dài ${REAL_BITS} bit: cỡ 10^${Math.round(st.realTrialsLog)} phép chia`, { x: 480, y: 340, "text-anchor": "middle", class: "cap big" }),
      text(`= ${humanSeconds(st.realSec)} ở ${opsTxt} phép mỗi giây`, { x: 480, y: 374, "text-anchor": "middle", class: "cap" }),
      text(`ở ${st.bitsN} bit như thế này thì ${humanSeconds(st.secFactor)} — rẻ vì lưới chỉ ${num0(st, st.p)} × ${num0(st, st.q)}`, { x: 480, y: 408, "text-anchor": "middle", class: "cap" }),
    );
    const punch = text("bấm “Thử phân tích n” để chạy thật phép dò này", { x: 480, y: 462, "text-anchor": "middle", class: "cap", style: "fill:var(--eve)" });
    g.appendChild(punch);

    fd(chips, 260, 120);
    if (anim && !reducedMotion()) {
      const per = Math.min(60, 780 / Math.max(1, marks.length));
      marks.forEach((mk, i) => later(() => {
        mk.rect.setAttribute("style", mk.dv.hits
          ? "fill:color-mix(in srgb, var(--alice) 30%, var(--panel));stroke:var(--alice);stroke-width:2"
          : "fill:color-mix(in srgb, var(--eve) 12%, var(--panel));stroke:var(--rule);stroke-width:1.4");
        gateLine.textContent = `đã thử ${i + 1}/${marks.length}${mk.dv.hits ? ` — ${mk.dv.k} chia hết ${st.n}` : ""}`;
      }, 220 + per * i));
      tw({ from: 0, to: barW, dur: 700, ease: easeInOut, step: (v) => barFill.setAttribute("width", v) });
    } else {
      marks.forEach((mk) => {
        mk.rect.setAttribute("style", mk.dv.hits
          ? "fill:color-mix(in srgb, var(--alice) 30%, var(--panel));stroke:var(--alice);stroke-width:2"
          : "fill:var(--panel);stroke:var(--rule);stroke-width:1.4");
      });
      barFill.setAttribute("width", barW);
    }
  }

  // ---------------------------------------------------------- bước 7: hai thế giới
  function drawScale(st) {
    const g = layer.figure;
    const { base, top, left, right } = SCALE;
    const band = base - top;
    const yOf = (lg) => base - (clamp(lg, 0, st.axisTop) / st.axisTop) * band;
    g.append(
      text("số phép thử chia hết phải làm · trục log cơ số 2", { x: left, y: 132, class: "cap big" }),
      el("line", { x1: left, y1: base, x2: right, y2: base, style: "stroke:var(--ink-2);stroke-width:1.5" }),
      el("line", { x1: left, y1: top - 12, x2: left, y2: base, style: "stroke:var(--rule);stroke-width:1.2" }),
    );
    for (const k of [0, 256, 512, 768, 1024]) {
      const y = yOf(k);
      g.append(
        el("line", { x1: left, y1: y, x2: right, y2: y, style: "stroke:var(--rule);stroke-width:1;stroke-dasharray:2 6" }),
        text(`2^${k}`, { x: left - 8, y: y + 4, "text-anchor": "end", class: "cap" }),
      );
    }
    const bars = [
      { x: 250, lg: st.lgTrials, tone: "var(--gold)", cap1: `n = ${st.n} (${st.bitsN} bit)`, cap2: `${st.trials} phép chia ≤ √n`, time: humanSeconds(st.secFactor) },
      { x: 570, lg: st.lgReal, tone: "var(--eve)", cap1: `n = ${REAL_BITS} bit (khóa thật)`, cap2: `≈ 10^${Math.round(st.realTrialsLog)} phép chia`, time: humanSeconds(st.realSec) },
    ];
    for (const b of bars) {
      const h = Math.max(5, base - yOf(b.lg));
      const rect = el("rect", { x: b.x, y: base, width: 110, height: 0, rx: 4, style: `fill:${b.tone};opacity:0.85` });
      g.append(
        rect,
        text(b.cap2, { x: b.x + 55, y: base - h - 22, "text-anchor": "middle", class: "cap big", style: `fill:${b.tone}` }),
        text(b.cap1, { x: b.x + 55, y: base + 22, "text-anchor": "middle", class: "cap" }),
        text(b.time, { x: b.x + 55, y: base + 44, "text-anchor": "middle", class: "cap" }),
      );
      if (anim && !reducedMotion()) {
        tw({ from: 0, to: h, dur: 780, ease: easeOut, step: (v) => {
          rect.setAttribute("y", base - v);
          rect.setAttribute("height", v);
        } });
      } else {
        rect.setAttribute("y", base - h);
        rect.setAttribute("height", h);
      }
    }
    const yAge = yOf(st.ageLog);
    const ceiling = el("g", {});
    ceiling.append(
      el("line", { x1: left, y1: yAge, x2: right, y2: yAge, style: "stroke:var(--alice);stroke-width:1.8;stroke-dasharray:9 5" }),
      text(`${st.ageLabel} ở ${opsTxt}/giây = 2^${Math.floor(st.ageLog)} phép`, { x: right, y: yAge - 10, "text-anchor": "end", class: "cap", style: "fill:var(--alice)" }),
    );
    ceiling.style.opacity = "0";
    g.appendChild(ceiling);
    fd(ceiling, 320, 760);
    g.append(
      text(`một khối nhét được ${st.bytesPerBlock} byte ở cỡ này, ${st.realBytes} byte với khóa ${REAL_BITS} bit`, { x: 480, y: 492, "text-anchor": "middle", class: "cap" }),
      text(`phép chia hết rẻ hơn cắt lưới? Không: chưa ai tìm được cách nào rẻ hơn quét từng ước`, { x: 480, y: 516, "text-anchor": "middle", class: "cap", style: "fill:var(--ink)" }),
    );
  }

  // ---------------------------------------------------------- driver
  const DRAW = [drawKeys, drawGrid, drawRing, drawEuclid, drawPipe, drawEve, drawScale];

  function writeNote(st) {
    if (step === 0) note(`(n, e) = (${st.n}, ${st.e}) là khóa công khai · d = ${pv(st, st.d)} là khóa riêng`);
    else if (step === 1) note(`đếm ô lưới: ${st.grid.dots.length} điểm = n = ${st.n} · ${st.bitsN} bit`, {
      sub: `p = ${num0(st, st.p)}, q = ${num0(st, st.q)} — hai đường cắt này không bao giờ gửi đi`,
    });
    else if (step === 2) note(`điểm vàng = nguyên tố cùng nhau với ${st.n}: đếm được ${num0(st, st.coprime)}, công thức cho ${num0(st, st.phi)}`, {
      sub: st.coprimeOk ? "hai cách đếm khớp nhau · e phải nguyên tố cùng nhau với φ" : "HAI CÁCH ĐẾM KHÔNG KHỚP — mô hình sai",
    });
    else if (step === 3) note(st.pubOnly
      ? `bảng Euclid chạy trên φ = ${MASK}: không có φ thì không dựng lại được d`
      : `${st.eg.rows.length} hàng chia · hàng dư 1 chốt lại d = ${pv(st, st.d)}`, {
      sub: st.pubOnly
        ? `kiểm tra từ (n, e) thôi thì vô vọng: ${st.e} × ${MASK} mod ${MASK} = ?`
        : `kiểm tra thật: ${st.e} × ${pv(st, st.d)} mod ${num0(st, st.phi)} = ${st.edCheck}${st.dOk ? " → nghịch đảo hợp lệ" : " → LỖI"}`,
    });
    else if (step === 4) note(`m = ${st.m} “${st.mChar}” → c = ${st.c} → m′ = ${st.m2}`, {
      sub: st.match
        ? `m′ khớp m (gcd(m, n) = ${st.mg}) — hai phép luỹ thừa là hai chiều ngược nhau`
        : "m′ LỆCH m — mô hình sai, không phải lỗi bản vẽ",
    });
    else if (step === 5) note(`cổng 1: ${st.trials} phép chia ≤ √n = ${st.sqrtN} · cổng 2: ${num0(st, st.dSweep)} ứng viên d`, {
      sub: `ở ${opsTxt} phép/giây: ${humanSeconds(st.secFactor)} và ${humanSeconds(st.secD)} — rẻ vì n mới ${st.bitsN} bit`,
    });
    else note(`hai thế giới của cùng một thuật toán: ${st.trials} phép chia so với cỡ 10^${Math.round(st.realTrialsLog)} phép ở ${REAL_BITS} bit`, {
      sub: `cần ${humanSeconds(st.realSec)} · ${st.bytesPerBlock} byte mỗi khối nên bắt buộc phải có padding`,
    });
  }

  function ariaFor(st) {
    const figs = [
      `hai thẻ khóa: công khai (${st.n}, ${st.e}) và khóa riêng d = ${pv(st, st.d)}`,
      `ô lưới ${num0(st, st.p)} × ${num0(st, st.q)} điểm, đếm được ${st.grid.dots.length}, n = ${st.n}, ${st.bitsN} bit`,
      `vòng ${st.n - 1n} điểm với ${num0(st, st.coprime)} điểm vàng nguyên tố cùng nhau, φ = ${num0(st, st.phi)}`,
      `bảng Euclid ${st.pubOnly ? "đang bị che" : `${st.eg.rows.length} hàng`} trên (φ, e) = (${num0(st, st.phi)}, ${st.e}), d = ${pv(st, st.d)}`,
      `đường ống mã hóa: m = ${st.m} thành c = ${st.c} rồi thành m′ = ${st.m2}, ${st.match ? "khớp nhau" : "lệch nhau"}`,
      `hai cổng công phá: ${st.trials} phép chia tới √n = ${st.sqrtN} và ${num0(st, st.dSweep)} ứng viên d`,
      `hai cột trên trục log: ${st.trials} phép ở ${st.bitsN} bit so với cỡ 10^${Math.round(st.realTrialsLog)} phép ở ${REAL_BITS} bit`,
    ];
    return `Sơ đồ RSA, ${figs[clamp(step, 0, figs.length - 1)]}. ${st.pubOnly ? "Đang ở chế độ chỉ nhìn thấy khóa công khai." : "Đang hiển thị toàn bộ mô hình."}`;
  }

  function render(animate = true) {
    flush();
    clear(layer.figure);
    clear(layer.packets);
    clear(layer.probe);
    clear(layer.note);
    anim = animate && !reducedMotion();
    const st = model(s);
    drawChain(st);
    DRAW[clamp(step, 0, DRAW.length - 1)](st);
    writeNote(st);
    if (probe && probeKey === keyOf(st)) drawProbe(probe);
    stage.setAttribute("aria-label", ariaFor(st));
    return st;
  }

  const keyOf = (st) => `${st.p}x${st.q}x${st.e}`;

  // ---------------------------------------------------------- dải kết quả của nút bấm
  function drawProbe(res) {
    clear(layer.probe);
    const g = el("g", {});
    const cell = Math.min(34, 640 / Math.max(1, res.list.length));
    const x0 = 480 - (res.list.length * cell) / 2;
    const marks = [];
    res.list.forEach((dv, i) => {
      const cx = x0 + i * cell + cell / 2;
      const rect = el("rect", { x: cx - cell / 2 + 2, y: PROBE_Y - 14, width: cell - 4, height: 24, rx: 5, style: "fill:var(--panel);stroke:var(--rule);stroke-width:1" });
      g.append(rect, text(String(dv.k), { x: cx, y: PROBE_Y + 3, "text-anchor": "middle", class: "cap" }));
      marks.push({ rect, dv });
    });
    const out = text("", { x: 480, y: PROBE_Y + 28, "text-anchor": "middle", class: "cap", style: "fill:var(--eve)" });
    const final = res.factor
      ? `đã chạy thật · ${res.triedMax} phép chia · gặp ước ${res.factor}`
      : `đã chạy thật · ${res.triedMax} phép chia · chưa gặp ước nào`;
    g.appendChild(out);
    out.textContent = final;
    layer.probe.appendChild(g);
    if (!anim || reducedMotion()) return;
    out.textContent = `đã thử 0/${res.triedMax} ứng viên`;
    const per = Math.min(60, 820 / Math.max(1, marks.length));
    marks.forEach((mk, i) => later(() => {
      mk.rect.setAttribute("style", mk.dv.hits
        ? "fill:color-mix(in srgb, var(--alice) 30%, var(--panel));stroke:var(--alice);stroke-width:2.4"
        : "fill:color-mix(in srgb, var(--eve) 12%, var(--panel));stroke:var(--rule);stroke-width:1.4");
      out.textContent = `đã thử ${i + 1}/${res.triedMax}${mk.dv.hits ? ` — gặp ước ${mk.dv.k}` : ""}`;
    }, per * i));
    later(() => { out.textContent = final; }, per * marks.length + 140);
  }

  function brute() {
    anim = true; // người học vừa bấm: phản hồi phải có chuyển động thật
    const st = model(s);
    // Chạy THẬT phép thử chia hết, đếm từng bước, không lấy số từ lời giảng.
    let tried = 0n;
    let factor = null;
    const list = [];
    for (let k = 2n; k <= st.sqrtN; k += 1n) {
      tried += 1n;
      const hits = st.n % k === 0n;
      list.push({ k, hits });
      if (hits && factor === null) { factor = k; break; }
    }
    const found = factor !== null && st.n % factor === 0n;
    const other = found ? st.n / factor : null;
    const msg = found
      ? `${tried} phép chia thì gặp ${factor}: n = ${factor} × ${other}, vậy φ = ${st.phi} và d = ${st.d} nằm trong tầm tay.`
      : `${tried} phép chia tới √n = ${st.sqrtN} mà chưa gặp ước nào.`;
    probe = { tried: N(tried), triedMax: N(tried), factor: factor === null ? null : N(factor), list, line: msg };
    probeKey = keyOf(st);
    drawProbe(probe);
    note(msg, {
      warn: true,
      sub: `${N(tried)} bước dò vừa chạy · ${humanSeconds(bruteSeconds(tried, OPS_PER_SEC))} ở ${opsTxt} phép/giây · cổng 2 nếu có φ: ${N(st.dSweep)} ứng viên d, ${humanSeconds(st.secD)} · ở ${REAL_BITS} bit: ${humanSeconds(st.realSec)}`,
    });
    return { found, tries: N(tried), factor: factor === null ? null : N(factor), dSweep: N(st.dSweep) };
  }

  // ---------------------------------------------------------- bảng số liệu
  function telemetry() {
    const st = model(s);
    const ran = probe && probeKey === keyOf(st) ? probe : null;
    return [
      { k: "p × q", v: `${num0(st, st.p)} × ${num0(st, st.q)}` },
      { k: "n = p·q", v: N(st.n) },
      { k: "bits(n)", v: st.bitsN },
      { k: "φ = (p−1)(q−1)", v: num0(st, st.phi) },
      { k: "đếm điểm nguyên tố cùng nhau", v: num0(st, st.coprime), tone: st.pubOnly ? "" : (st.coprimeOk ? "ok" : "bad") },
      { k: "đếm điểm trên ô lưới", v: String(st.grid.dots.length), tone: st.dotOk ? "ok" : "bad" },
      { k: "ứng viên e đã chọn", v: `${N(st.chosen)} · ${st.chosenRow.why}`, tone: st.pubOnly ? "" : (st.chosenRow.ok ? "ok" : "bad") },
      { k: "e đang dùng", v: st.fell ? `${N(st.e)} (thay cho ${N(st.chosen)})` : N(st.e), tone: st.fell ? "bad" : "" },
      { k: "gcd(e, φ)", v: num0(st, st.ge), tone: st.pubOnly ? "" : (st.ge === 1n ? "ok" : "bad") },
      { k: "hàng Euclid", v: st.pubOnly ? "đang che" : String(st.eg.rows.length) },
      { k: "d = nghịch đảo của e theo φ", v: num0(st, st.d), tone: st.dOk && st.pivot ? "ok" : "bad" },
      { k: "e·d mod φ", v: st.pubOnly ? "?" : N(st.edCheck), tone: st.edCheck === 1n ? "ok" : "bad" },
      { k: "bản rõ m", v: `${N(st.m)} “${st.mChar}”` },
      { k: "m < n", v: st.mOk ? `đúng (${N(st.m)} < ${N(st.n)})` : "KHÔNG — khối vượt n", tone: st.mOk ? "ok" : "bad" },
      { k: "c = m^e mod n", v: N(st.c) },
      { k: "m′ = c^d mod n", v: N(st.m2) },
      { k: "m′ so với m", v: st.match ? "khớp" : "KHÔNG KHỚP", tone: st.match ? "ok" : "bad" },
      { k: "gcd(m, n)", v: N(st.mg) },
      { k: "cổng 1 · quét ước số tới √n", v: `${N(st.trials)} phép · ${humanSeconds(st.secFactor)}` },
      { k: "cổng 2 · quét d khi biết φ", v: st.pubOnly ? "chưa có φ nên chưa có cửa này" : `${N(st.dSweep)} ứng viên · ${humanSeconds(st.secD)}` },
      { k: `ước lượng công phá ở ${REAL_BITS} bit`, v: `10^${Math.round(st.realTrialsLog)} phép · ${humanSeconds(st.realSec)}` },
      { k: "dò tới ước đầu tiên", v: `${num0(st, st.p)} sau ${st.p - 1n} phép chia`, tone: ran ? (ran.tried === N(st.p - 1n) && ran.factor === N(st.p) ? "ok" : "bad") : "" },
      { k: "chế độ nhìn", v: st.pubOnly ? "chỉ khóa công khai" : "toàn bộ mô hình", tone: st.pubOnly ? "bad" : "" },
    ];
  }

  build();
  render(false);

  return {
    setStep(i, { animate = true } = {}) {
      step = clamp(Math.round(N(i)), 0, steps.length - 1);
      render(animate);
    },
    setParams(patch) {
      s = { ...s, ...patch };
      return render(true);
    },
    get state() { return { ...s }; },
    get derived() { return model(s); },
    telemetry,
    render,
    brute,
    step: () => step,
    destroy() { flush(); clear(stage); },
  };
}
