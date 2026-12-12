// Bài: Ngẫu nhiên thật và ngẫu nhiên giả.
// Mô hình sinh số là máy cộng đồng tuyến tính (LCG) chạy bằng BigInt. Mọi con số trong
// lời giảng, trên hình và trong bảng số liệu đều do mô hình tính tại thời điểm vẽ —
// không có ô nào gõ tay. Hằng số chỉ được khai báo một lần ở khối dưới.

import { el, text, tween, fade, clear, ringPoint, easeOut, easeInOut, reducedMotion } from "../lib/stage.js";
import { bits, bruteSeconds, humanSeconds } from "../lib/modmath.js";

// ---------------------------------------------------------------- hằng số mô hình

const M = 2n ** 16n;      // 65536 trạng thái có thể: toàn bộ số học mod 2^16
const ENTROPY_IDEAL = 16; // số bit bất ngờ tối đa mà một giá trị 16 bit mang được
const CYCLE_CAP = 20000;  // trần bước của detectCycle, để trình duyệt không treo
const SHOW_TERMS = 12;    // số hạng tử in ra trên bảng
const GUESS_TERMS = 4;    // số hạng tử lộ ra cho người học đoán tiếp
const TINY_SEED = 1;      // hạt giống "nhỏ" dùng để đối chiếu ở bước cấu trúc
const CLASSES_CAP = 200000; // chốt an toàn cho vòng liệt kê mọi hạt giống
const SEED_BITS = 12;     // hạt giống lấy từ đồng hồ: 12 bit thì liệt kê hết được
const WEAK_BITS = 15;     // vụ mất khóa thật ngoài đời: chuỗi chỉ mang 15 bit bất ngờ
const CASE_YEARS = [2008, 2013]; // mốc lịch sử, không phải kết quả của mô hình
const RATE_PER_SEC = 1e8; // tốc độ thử ứng viên giả định — nói rõ là giả định
const PLOT_CAP = 220;     // trần số điểm vẽ trên vòng
const HOP_CAP = 220;      // trần số cú nhảy trong diễn hoạ
const GAP_CAP = 4096;     // vượt mức này thì không đo khoảng cách giữa các ô nữa

const W = 960;
const H = 700;
const RING = { cx: 296, cy: 330, r: 164 };
const RING2 = { cx: 296, cy: 330, r: 92 };
const EVE = { x: 838, y: 92 };
const COL = { x: 556, y: 182, cw: 84, ch: 34, gx: 4, gy: 10, cols: 4 };

const N = (v) => Number(v);
// Đổi tốc độ giả định sang dạng 10^k cho dễ đọc trong câu văn tiếng Việt.
const pow10 = (v) => `10^${Math.round(Math.log10(v))}`;

// ---------------------------------------------------------------- mô hình sinh số

// Một bước của dây chuyền: hàm duy nhất sinh ra toàn bộ chuỗi.
const advance = (x, a, c, m = M) => (((a % m) * x) + (c % m)) % m;

// Chạy LCG, lưu Map(giá trị -> chỉ số). Thấy lại một giá trị nghĩa là chu kỳ đã khép:
// mu = độ dài đuôi trước vòng, lambda = độ dài vòng. Có trần bước, và chạm trần thì
// trả capped = true để lời giảng nói thẳng là chưa đo được chứ không đoán mò.
export function detectCycle(x0, a, c, m = M, cap = CYCLE_CAP) {
  const seen = new Map();
  const path = [];
  let x = ((x0 % m) + m) % m;
  for (let i = 0; i < cap; i += 1) {
    if (seen.has(x)) {
      const mu = seen.get(x);
      return { mu, lambda: i - mu, capped: false, steps: i, path };
    }
    seen.set(x, i);
    path.push(x);
    x = advance(x, a, c, m);
  }
  return { mu: null, lambda: null, capped: true, steps: cap, path };
}

// Uớc chung lớn nhất bằng Euclid — dùng để nói ánh xạ bước có đảo được hay không.
function gcd(a, b) {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

// Liệt kê toàn bộ không gian hạt giống. Mỗi giá trị chỉ được phân loại một lần nên tổng
// việc là O(m); m là hằng số 65536 của mô hình, CLASSES_CAP chỉ là chốt an toàn.
function orbitClasses(a, c, m = M) {
  if (m > BigInt(CLASSES_CAP)) return null;
  const state = new Map(); // giá trị -> true nếu nằm trên vòng khép kín
  let cycles = 0;
  let longest = 0;
  let periodic = 0;
  for (let seed = 0n; seed < m; seed += 1n) {
    if (state.has(seed)) continue;
    const seg = new Map();
    let x = seed;
    while (!state.has(x) && !seg.has(x)) {
      seg.set(x, seg.size);
      x = advance(x, a, c, m);
    }
    if (seg.has(x)) {
      const start = seg.get(x);
      const len = seg.size - start;
      cycles += 1;
      periodic += len;
      if (len > longest) longest = len;
      for (const [v, i] of seg) state.set(v, i >= start);
    } else {
      const mark = state.get(x);
      for (const [v] of seg) state.set(v, mark);
    }
  }
  return { cycles, longest, periodic, tails: state.size - periodic };
}

// Khoảng cách giữa hai ô kề nhau khi xếp các ô đã thăm theo giá trị. Máy trải đều thì
// đủ loại khoảng cách; máy xấu chỉ trả về vài giá trị lặp lại — đó là cấu trúc lộ liễu.
function gapProfile(values, m = M) {
  if (!values.length || values.length > GAP_CAP) return null;
  const sorted = [...values].sort((p, q) => (p < q ? -1 : p > q ? 1 : 0));
  const kinds = new Set();
  let min = null;
  let max = null;
  for (let i = 0; i < sorted.length; i += 1) {
    const nxt = sorted[(i + 1) % sorted.length];
    let g = nxt - sorted[i];
    if (g <= 0n) g += m;
    kinds.add(g);
    if (min === null || g < min) min = g;
    if (max === null || g > max) max = g;
  }
  return { kinds: kinds.size, min: N(min), max: N(max) };
}

// ---------------------------------------------------------------- trạng thái dẫn xuất

// Bộ nhớ đệm: main.js gọi lại mô hình mỗi lần kéo slider, còn detectCycle thì đắt.
let memoKey = "";
let memoVal = null;

export function model(s) {
  const key = `${s.seed}|${s.a}|${s.c}|${s.hide}`;
  if (key === memoKey && memoVal) return memoVal;

  const x0 = BigInt(Math.round(Number(s.seed)));
  const a = BigInt(Math.round(Number(s.a)));
  const c = BigInt(Math.round(Number(s.c)));

  const series = [];
  let cur = ((x0 % M) + M) % M;
  for (let i = 0; i < SHOW_TERMS; i += 1) {
    series.push(cur);
    cur = advance(cur, a, c);
  }
  const afterShown = cur; // số hạng ngay sau bảng mười hai số

  const cycle = detectCycle(x0, a, c, M, CYCLE_CAP);
  const tiny = detectCycle(BigInt(TINY_SEED), a, c, M, CYCLE_CAP);

  // Đoán: bốn số đã lộ chốt lại trạng thái, nên số thứ năm chỉ có một khả năng.
  const predFrom = series[GUESS_TERMS - 1];
  const pred = advance(predFrom, a, c);
  const candidates = new Set([pred]).size;
  const prefixOk = pred === series[GUESS_TERMS];

  // Số vị trí thực sự được thăm, và phần mặt vòng nó chiếm.
  const distinct = cycle.capped ? cycle.steps : cycle.lambda;
  const ratioPct = Number((((N(distinct) / N(M)) * 100).toFixed(cycle.capped ? 3 : 4)));
  // Dấu phẩy thập phân theo kiểu Việt: đổi số đã tính, không đổi lại kết quả.
  const ratioTxt = `${String(ratioPct).replace(".", ",")}%`;

  const entropyBits = cycle.capped ? null : Math.floor(Math.log2(Number(cycle.lambda)));
  const deficit = entropyBits === null ? null : ENTROPY_IDEAL - entropyBits;

  const orbitVals = cycle.capped ? cycle.path : cycle.path.slice(cycle.mu);
  const gaps = gapProfile(orbitVals);

  // Hạt giống nhỏ có rơi cùng vòng với hạt giống hiện tại không? Đo bằng giao hai tập.
  let overlap = null;
  if (!cycle.capped && !tiny.capped) {
    const setA = new Set(cycle.path.slice(cycle.mu));
    let inter = 0;
    for (const v of new Set(tiny.path.slice(tiny.mu))) if (setA.has(v)) inter += 1;
    overlap = inter;
  }

  // Nghiệm Hull–Dobell cho m = 2^k: cần c lẻ và a ≡ 1 (mod 4) mới có chu kỳ đủ.
  const fullPeriod = c % 2n === 1n && (a - 1n) % 4n === 0n;
  const reversible = gcd(a, M) === 1n;

  // Tự kiểm tra mô hình: nhảy đúng lambda bước từ đầu vòng phải quay về đúng chỗ cũ.
  let closed = null;
  if (!cycle.capped) {
    let probe = cycle.path[cycle.mu];
    const anchor = probe;
    for (let i = 0; i < cycle.lambda; i += 1) probe = advance(probe, a, c);
    closed = probe === anchor;
  }

  const seedSpace = 2 ** SEED_BITS;
  const weakSpace = 2 ** WEAK_BITS;

  const st = {
    m: M,
    x0,
    a,
    c,
    series,
    afterShown,
    pred,
    predFrom,
    candidates,
    prefixOk,
    cycle,
    tiny,
    distinct,
    ratioPct,
    ratioTxt,
    entropyBits,
    deficit,
    gaps,
    overlap,
    tinyShared: overlap !== null && tiny.capped === false && overlap === tiny.lambda,
    fullPeriod,
    reversible,
    closed,
    nominalBits: bits(M - 1n),
    cap: CYCLE_CAP,
    plot: orbitVals.slice(0, PLOT_CAP),
    walk: cycle.path.slice(0, HOP_CAP),
    closing: cycle.capped ? null : cycle.path[cycle.mu],
    generated: cycle.steps,
    seedSpace,
    seedTime: humanSeconds(bruteSeconds(BigInt(seedSpace), RATE_PER_SEC)),
    weakSpace,
    weakTime: humanSeconds(bruteSeconds(BigInt(weakSpace), RATE_PER_SEC)),
    hide: Boolean(s.hide),
  };

  memoKey = key;
  memoVal = st;
  return st;
}

// ---------------------------------------------------------------- hợp đồng bài học

export const meta = {
  id: "ngau-nhien",
  chapter: 2,
  title: "Ngẫu nhiên thật và ngẫu nhiên giả",
  sub: "Máy tính chỉ có hàm tất định, nên chuỗi số mang tên ngẫu nhiên chờ bị đoán — từ hạt giống tới số tiếp theo",
  minutes: 8,
};

export const initialState = { seed: 1301, a: 255, c: 1234, hide: false };

export function controls(s) {
  const top = N(M) - 1;
  return [
    { type: "range", id: "seed", label: "Hạt giống x₀", min: 0, max: top, step: 1, value: s.seed, fmt: (v) => String(v) },
    { type: "range", id: "a", label: "Bội số a", min: 1, max: top, step: 1, value: s.a, fmt: (v) => String(v) },
    { type: "range", id: "c", label: "Số cộng c", min: 0, max: top, step: 1, value: s.c, fmt: (v) => String(v) },
    { type: "toggle", id: "hide", label: "Ẩn điểm đã thăm", value: s.hide },
    { type: "button", id: "brute", label: "Đếm chu kỳ như Eve" },
  ];
}

export const steps = [
  {
    id: "tinhhuong",
    kicker: "Tình huống",
    title: "Ba chỗ đều cần một con số",
    body: () =>
      "Một phiên mã hóa cần tới ba thứ ngẫu nhiên: khóa, vectơ khởi tạo (IV), và số dùng một lần (nonce). Hổng một trong ba là hỏng cả phiên: vectơ khởi tạo lặp lại khiến hai bản mã lộ ra mối liên hệ, số dùng một lần lặp lại thì khóa coi như đã cháy. Câu hỏi của bài này là lấy con số đó ở đâu, vì máy tính không biết tung đồng xu.",
  },
  {
    id: "tinhdong",
    kicker: "Máy tất định",
    title: "Không có xúc xắc bên trong bộ vi xử lý",
    body: (st) =>
      `Mọi hàm trong máy tính đều tất định: cùng đầu vào thì chắc chắn cùng đầu ra. Nên thứ mang tên "số ngẫu nhiên" thật ra là một chuỗi giả, sinh từ một công thức lặp lại chính nó. Mô hình ở đây là máy cộng đồng tuyến tính x′ = (${N(st.a)}·x + ${N(st.c)}) mod ${N(st.m)}, tức ${N(st.m)} trạng thái và ${st.nominalBits} bit bộ nhớ. Hạt giống x₀ = ${N(st.x0)} là thứ duy nhất bị giấu; đoán được nó là đọc được cả chuỗi.`,
  },
  {
    id: "sinhchuoi",
    kicker: "Sinh chuỗi",
    title: "Một phép nhân, mười hai số",
    body: (st) =>
      `Mỗi cú nhảy trên vòng ${N(st.m)} ô chỉ gồm một phép nhân, một phép cộng và một phép chia lấy dư. Mười hai số đầu đã in ở bảng bên phải: ${st.series.slice(0, 4).map((v) => N(v)).join(", ")} rồi ${st.series.slice(4).map((v) => N(v)).join(", ")}. Trông như rơi lung tung, nhưng không có bước nào cần tới đồng xu: cả mười hai số đã nằm sẵn trong hạt giống ${N(st.x0)} ngay từ cú nhảy đầu tiên.`,
  },
  {
    id: "chuky",
    kicker: "Chu kỳ",
    title: "Đến một lúc, chuỗi quay về chỗ cũ",
    body: (st) => {
      const head = st.cycle.capped
        ? `Phép đếm đi hết trần ${N(st.cap)} bước mà chưa gặp lại ô nào, nên chu kỳ còn dài hơn ${N(st.cap)} ô — tức hơn ${st.ratioTxt} mặt vòng ${N(st.m)} ô.`
        : `Phép đếm lưu Map(giá trị → chỉ số) và dừng ngay ở ô bị thăm lại: đuôi μ = ${N(st.cycle.mu)} bước, chu kỳ λ = ${N(st.cycle.lambda)} bước. Sau ${N(st.generated)} cú nhảy, chuỗi in lại nguyên xi những số cũ; ô mà mũi tên quay về được khoanh đỏ chính là chỗ khép vòng.`;
      const tail = `Độ dài chu kỳ tối đa lý thuyết đúng bằng ${N(st.m)} ô, vì bộ nhớ chỉ có ${st.nominalBits} bit — không tham số nào trốn nổi trần đó. Khóa rút ra từ một chuỗi như vậy chỉ an toàn tới trước cú quay đầu tiên.`;
      return `${head} ${tail}`;
    },
  },
  {
    id: "cautruc",
    kicker: "Cấu trúc",
    title: "Hạt giống nhỏ, quỹ đạo lộ hình",
    body: (st) => {
      const occ = `Bộ tham số hiện tại chỉ đi qua ${N(st.distinct)} trong ${N(st.m)} ô, tức ${st.ratioTxt} mặt vòng.`;
      const lattice = st.gaps
        ? `Xếp các ô đó theo giá trị rồi đo khoảng cách giữa hai ô kề nhau: chỉ có ${N(st.gaps.kinds)} loại khoảng cách, nhỏ nhất ${N(st.gaps.min)} ô và lớn nhất ${N(st.gaps.max)} ô, lặp đi lặp lại như vạch kẻ. Chuỗi không rải đều mà nằm trên một lưới thưa.`
        : `Chu kỳ dài tới ${N(st.distinct)} ô nên các khoảng cách giữa hai ô kề nhau không còn lặp thành vài giá trị đếm được trên hình.`;
      const tiny = st.tiny.capped
        ? `Vòng trong màu cam là hạt giống nhỏ ${N(TINY_SEED)}: ${N(st.cap)} bước vẫn chưa khép.`
        : `Vòng trong màu cam là hạt giống nhỏ ${N(TINY_SEED)}: chỉ ${N(st.tiny.lambda)} ô, ${st.tinyShared ? "nằm trọn trong tập ô của hạt giống hiện tại" : "rơi vào một vòng khác nhưng cũng chật không kém"}.`;
      const space = `Đổi hạt giống không thêm bit bất ngờ nào, nó chỉ chọn một điểm xuất phát trên cùng những vòng chật đó. Nếu hạt giống lấy từ đồng hồ với ${N(SEED_BITS)} bit, kho ứng viên chỉ còn ${N(st.seedSpace)} chuỗi — Eve thử hết ${N(st.seedSpace)} chuỗi chỉ mất ${st.seedTime}, tính ở ${pow10(RATE_PER_SEC)} phép thử mỗi giây (con số giả định).`;
      return `${occ} ${lattice} ${tiny} ${space}`;
    },
  },
  {
    id: "doantiep",
    kicker: "Đoán tiếp",
    title: "Bốn số đầu đổi lấy số thứ năm",
    body: (st) => {
      const head = st.candidates === 1
        ? `Trên hình chỉ lộ ${N(GUESS_TERMS)} số đầu: ${st.series.slice(0, GUESS_TERMS).map((v) => N(v)).join(", ")}. Bấm "Đoán số tiếp theo" ngay trong hình — mô hình in ra đúng ${N(st.pred)}, vì hàm bước chỉ có một nhánh: số ứng viên cho vị trí thứ ${N(GUESS_TERMS + 1)} là ${N(st.candidates)}.`
        : `Hàm bước trả ${N(st.candidates)} giá trị cho vị trí thứ ${N(GUESS_TERMS + 1)}.`;
      const back = st.reversible
        ? ` Đọc ngược cũng được: gcd(${N(st.a)}, ${N(st.m)}) = 1 nên mỗi số có đúng một số đứng trước, kẻ tấn công suy lại được cả quá khứ của chuỗi.`
        : ` Với a = ${N(st.a)} thì gcd(a, ${N(st.m)}) ≠ 1, một số có nhiều số đứng trước — đọc ngược không còn đáp án duy nhất, nhưng đọc tới vẫn dễ.`;
      return `${head}${back} Đây là cách các vụ mất khóa thật xảy ra: không ai phá thuật toán, người ta chỉ đoán hạt giống rồi để chuỗi tự khai.`;
    },
  },
  {
    id: "doluong",
    kicker: "Đo lường",
    title: "Độ bất ngờ thật, cân ra bằng bit",
    body: (st) => {
      const meas = st.entropyBits === null
        ? `Chu kỳ chưa khép trong trần ${N(st.cap)} bước, nên thanh đo chỉ hạ được biên dưới: ít nhất ${Math.floor(Math.log2(Number(st.cap)))} bit.`
        : `Chu kỳ λ = ${N(st.cycle.lambda)} ô nghĩa là toàn bộ chuỗi chỉ chứa ${N(st.entropyBits)} bit bất ngờ (⌊log₂ ${N(st.cycle.lambda)}⌋), trong khi một số ${st.nominalBits} bit đáng lẽ mang tới ${N(ENTROPY_IDEAL)} bit. Độ thiếu hụt tính ra ${N(st.deficit)} bit.`;
      const hull = st.fullPeriod
        ? "Bộ tham số này đã thỏa điều kiện chu kỳ đủ, và vẫn bị đoán số tiếp theo y như vừa rồi: chu kỳ dài không phải là độ bất ngờ."
        : `Muốn chu kỳ đủ thì phải sửa tham số cho đúng điều kiện (c lẻ và a ≡ 1 mod 4) — nhưng sửa xong kẻ tấn công vẫn đoán được số kế tiếp như bước vừa rồi.`;
      return `Hai vụ thật vào năm ${N(CASE_YEARS[0])} và ${N(CASE_YEARS[1])}: lỗi sinh số để lại đúng ${N(st.weakSpace)} khả năng cho khóa và số dùng một lần, tức ${N(WEAK_BITS)} bit thay vì ${N(ENTROPY_IDEAL)} bit, và vét cạn ${N(st.weakSpace)} khả năng chỉ mất ${st.weakTime}. ${meas} ${hull} Muốn có khóa thật phải lấy số từ nguồn độ bất ngờ (entropy) của hệ điều hành hoặc phần cứng — hàm sinh số an toàn mật mã — chứ không phải hàm tất định nào gọi là "ngẫu nhiên" cũng dùng được.`;
    },
  },
];

// ---------------------------------------------------------------- vẽ

export function create(host) {
  const { stage } = host;
  let s = initialState;
  let step = 0;
  let runId = 0; // thế hệ vẽ: việc dở của thế hệ trước phải chết theo
  let cancels = [];
  let timers = [];
  let guessed = false; // người học đã bấm "Đoán số tiếp theo" chưa

  const flush = () => {
    runId += 1;
    for (const c of cancels) c.cancel();
    cancels = [];
    for (const h of timers) clearTimeout(h);
    timers = [];
  };

  const layer = {};

  function build() {
    clear(stage);
    stage.setAttribute("viewBox", `0 0 ${W} ${H}`);
    stage.setAttribute("role", "img");

    layer.base = el("g", { class: "l-base" });
    layer.ring = el("g", { class: "l-ring" });
    layer.inner = el("g", { class: "l-inner" });
    layer.links = el("g", { class: "l-links" });
    layer.dots = el("g", { class: "l-dots" });
    layer.walk = el("g", { class: "l-walk" });
    layer.chips = el("g", { class: "l-chips" });
    layer.meter = el("g", { class: "l-meter" });
    layer.cta = el("g", { class: "l-cta" });
    layer.need = el("g", { class: "l-need" });
    layer.eve = el("g", { class: "l-eve" });
    layer.note = el("g", { class: "l-note" });
    stage.append(layer.base, layer.ring, layer.inner, layer.links, layer.dots, layer.walk,
      layer.chips, layer.meter, layer.cta, layer.need, layer.eve, layer.note);

    drawBase();
    drawRings();
    drawEve();
    drawNeed();
  }

  function drawBase() {
    layer.base.append(
      text(`máy cộng đồng tuyến tính · x′ = (a·x + c) mod ${N(M)}`, {
        x: RING.cx, y: 58, "text-anchor": "middle", class: "cap big",
      }),
      text(`${N(M)} trạng thái = ${bits(M - 1n)} bit bộ nhớ`, {
        x: RING.cx, y: 78, "text-anchor": "middle", class: "cap",
      }),
      text("chuỗi sinh ra", { x: COL.x, y: 166, class: "cap big" }),
    );
  }

  function drawRings() {
    clear(layer.ring);
    layer.ring.append(el("circle", { cx: RING.cx, cy: RING.cy, r: RING.r, class: "ring-line" }));
    // Vạch theo tám phần vòng; nhãn là giá trị thật suy từ m, không gõ tay.
    const part = M / 8n;
    for (let i = 0; i < 8; i += 1) {
      const frac = i / 8;
      const [x1, y1] = ringPoint(RING.cx, RING.cy, RING.r - 7, frac);
      const [x2, y2] = ringPoint(RING.cx, RING.cy, RING.r + 7, frac);
      const [lx, ly] = ringPoint(RING.cx, RING.cy, RING.r + 23, frac);
      layer.ring.append(el("line", { x1, y1, x2, y2, class: "tick" }));
      layer.ring.append(text(String(N(part) * i), {
        x: lx, y: ly + 4, "text-anchor": "middle", class: "tick-label",
      }));
    }
    layer.ring.append(text(`vòng ${N(M)} ô`, {
      x: RING.cx, y: RING.cy + RING.r + 54, "text-anchor": "middle", class: "cap",
    }));
    layer.ring.style.opacity = "0";
    layer.inner.style.opacity = "0";

    // Đường nối các ô đã thăm: để riêng trong lớp walk để không bị xóa cùng markers.
    layer.lattice = el("path", { class: "trail" });
    layer.lattice.style.opacity = "0";
    layer.trail = el("path", { class: "trail" });
    layer.hop = el("circle", { r: 8, class: "hop" });
    layer.hop.style.opacity = "0";
    layer.walk.append(layer.lattice, layer.trail, layer.hop);
  }

  function drawInnerRing() {
    clear(layer.inner);
    layer.inner.append(el("circle", { cx: RING2.cx, cy: RING2.cy, r: RING2.r, class: "ring-line" }));
  }

  function drawEve() {
    const g = el("g", { transform: `translate(${EVE.x} ${EVE.y})` });
    g.append(
      el("circle", { r: 17, class: "head eve" }),
      el("path", { d: "M-25 38 C-25 17 25 17 25 38", class: "body eve" }),
      text("Eve", { y: 58, "text-anchor": "middle", class: "name eve" }),
    );
    layer.eve.append(g, el("path", { d: `M${EVE.x - 26} ${EVE.y + 32} L${EVE.x - 78} ${COL.y - 16}`, class: "tap-line" }));
    layer.eve.style.opacity = "0";
  }

  function drawNeed() {
    clear(layer.need);
    for (const [label, y] of [["khóa phiên", 252], ["vectơ khởi tạo (IV)", 318], ["số dùng một lần", 384]]) {
      const w = 62 + label.length * 8;
      const g = el("g", { class: "packet", transform: `translate(${RING.cx} ${y})` });
      g.append(
        el("rect", { x: -w / 2, y: -19, width: w, height: 38, rx: 12, style: "stroke:var(--rule)" }),
        text(label, { x: -w / 2 + 15, y: 5, class: "packet-label" }),
        text("?", { x: w / 2 - 20, y: 6, "text-anchor": "middle", class: "packet-label", style: "fill:var(--eve)" }),
      );
      layer.need.appendChild(g);
    }
    layer.need.append(text("cả ba cần một con số mà không ai đoán được", {
      x: RING.cx, y: 436, "text-anchor": "middle", class: "cap",
    }));
  }

  // ---------------------------------------------------------------- chữ dưới hình

  function wrapWords(str, max) {
    const lines = [];
    let line = "";
    for (const w of String(str).split(" ")) {
      if (line && (line + " " + w).length > max) { lines.push(line); line = w; }
      else line = line ? `${line} ${w}` : w;
    }
    if (line) lines.push(line);
    return lines.slice(0, 4);
  }

  function note(str, { warn = false, sub = null } = {}) {
    clear(layer.note);
    const lines = wrapWords(str, 96);
    const t = el("text", { x: W / 2, y: 578, "text-anchor": "middle", class: warn ? "note warn" : "note" });
    lines.forEach((ln, i) => t.appendChild(el("tspan", { x: W / 2, dy: i === 0 ? 0 : 20 }, ln)));
    layer.note.appendChild(t);
    fade(t, { dur: 260 });
    if (sub) {
      layer.note.append(text(sub, {
        x: W / 2, y: Math.min(578 + lines.length * 20 + 10, 656), "text-anchor": "middle", class: "note sub",
      }));
    }
  }

  // ---------------------------------------------------------------- hình dẫn xuất

  const angleOf = (v) => N(v) / N(M);
  const outerPt = (v) => ringPoint(RING.cx, RING.cy, RING.r, angleOf(v));
  const innerPt = (v) => ringPoint(RING2.cx, RING2.cy, RING2.r, angleOf(v));

  function dotAt(g, pt, v, colour, r = 4.5) {
    const node = el("circle", { cx: pt[0], cy: pt[1], r, "data-v": String(N(v)) });
    node.setAttribute("style", `fill:var(--${colour});stroke:var(--panel);stroke-width:1.5`);
    g.appendChild(node);
    return node;
  }

  function markRepeat(g, pt) {
    const node = el("circle", { cx: pt[0], cy: pt[1], r: 11 });
    node.setAttribute("style", "fill:none;stroke:var(--eve);stroke-width:2.5");
    g.appendChild(node);
    return node;
  }

  // Điểm tô lại ô đã thăm bằng màu của Eve: đây là chỗ chuỗi tự lặp.
  function paintVisited(v) {
    const node = layer.dots.querySelector(`[data-v="${N(v)}"]`);
    if (node) node.setAttribute("style", "fill:var(--eve);stroke:var(--panel);stroke-width:1.5");
  }

  function buildDots(st) {
    clear(layer.dots);
    layer.dotNodes = [];
    // Ở bước đoán, chỉ lộ đúng các ô của phần chuỗi đã công khai.
    const list = step === 5 ? st.walk.slice(0, GUESS_TERMS + (guessed ? 1 : 0)) : st.walk;
    for (const v of list.slice(0, PLOT_CAP)) {
      layer.dotNodes.push(dotAt(layer.dots, outerPt(v), v, "alice"));
    }
    if (st.hide) for (const node of layer.dotNodes) node.style.opacity = "0.15";
  }

  function buildInner(st) {
    drawInnerRing();
    for (const v of st.tiny.path.slice(0, PLOT_CAP)) dotAt(layer.inner, innerPt(v), v, "bob", 3.4);
    layer.inner.append(text(`hạt giống ${N(TINY_SEED)}`, {
      x: RING2.cx, y: RING2.cy + 4, "text-anchor": "middle", class: "cap",
    }));
  }

  function buildLattice(st) {
    const pts = st.plot.map(outerPt);
    if (pts.length < 2) { layer.lattice.style.opacity = "0"; return; }
    layer.lattice.setAttribute("d", `M${pts.map(([x, y]) => `${x} ${y}`).join(" L")} Z`);
    layer.lattice.setAttribute("style", "stroke:var(--gold);stroke-width:1;opacity:0.5");
  }

  function buildChips(st) {
    clear(layer.chips);
    for (let i = 0; i < SHOW_TERMS; i += 1) {
      const col = i % COL.cols;
      const row = Math.floor(i / COL.cols);
      const x = COL.x + col * (COL.cw + COL.gx);
      const y = COL.y + row * (COL.ch + COL.gy);
      const masked = step === 5 && !guessed && i >= GUESS_TERMS;
      const g = el("g", { transform: `translate(${x} ${y})`, "data-i": i });
      g.append(
        el("rect", {
          x: 0, y: 0, width: COL.cw, height: COL.ch, rx: 9,
          style: masked ? "fill:var(--bg);stroke:var(--rule);stroke-width:1.5;stroke-dasharray:4 3"
            : "fill:var(--panel);stroke:var(--rule);stroke-width:1.5",
        }),
        text(masked ? "?" : String(N(st.series[i])), {
          x: COL.cw / 2, y: COL.ch / 2 + 4, "text-anchor": "middle", class: "packet-label",
        }),
      );
      layer.chips.appendChild(g);
    }
    layer.chips.append(text(
      `đã sinh ${N(st.generated)} hạng tử · ${N(st.distinct)} vị trí khác nhau`,
      { x: COL.x, y: COL.y + 3 * (COL.ch + COL.gy) + 14, class: "cap" },
    ));
  }

  function flashChip(i) {
    const g = layer.chips.querySelector(`[data-i="${i}"]`);
    if (!g) return;
    const rect = g.querySelector("rect");
    if (!rect || rect.getAttribute("style").includes("dasharray")) return;
    rect.setAttribute("style", "fill:var(--panel);stroke:var(--gold);stroke-width:2");
    const h = setTimeout(() => {
      rect.setAttribute("style", "fill:var(--panel);stroke:var(--rule);stroke-width:1.5");
    }, 340);
    timers.push(h);
  }

  function arrow(g, from, to, colour) {
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;
    const px = -uy;
    const py = ux;
    const x1 = from[0] + ux * 13;
    const y1 = from[1] + uy * 13;
    const x2 = to[0] - ux * 13;
    const y2 = to[1] - uy * 13;
    g.append(el("path", {
      fill: "none", "stroke-width": 2, style: `stroke:var(--${colour})`,
      d: `M${x1} ${y1} L${x2} ${y2} M${x2} ${y2} L${x2 - ux * 11 + px * 5} ${y2 - uy * 11 + py * 5} M${x2} ${y2} L${x2 - ux * 11 - px * 5} ${y2 - uy * 11 - py * 5}`,
    }));
  }

  function buildCta(st) {
    clear(layer.cta);
    const cx = COL.x + 174;
    const cy = 424;
    const label = guessed ? "Đoán lại" : "Đoán số tiếp theo";
    const w = 56 + label.length * 8;
    const g = el("g", {
      transform: `translate(${cx} ${cy})`, tabindex: "0", role: "button",
      "aria-label": "In ra số mà máy sẽ sinh tiếp", style: "cursor:pointer",
    });
    g.append(
      el("rect", { x: -w / 2, y: -19, width: w, height: 38, rx: 10, style: "fill:var(--panel);stroke:var(--eve);stroke-width:1.5;stroke-dasharray:5 3" }),
      text(label, { y: 5, "text-anchor": "middle", class: "packet-label", style: "fill:var(--eve)" }),
    );
    // Nút nằm trong hình nên tự nối sự kiện; node bị xóa cùng lớp thì listener đi theo.
    const fire = () => { guessed = true; render(true); };
    g.addEventListener("click", fire);
    g.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); fire(); }
    });
    layer.cta.appendChild(g);

    if (!guessed) return;
    const ans = el("g", { transform: `translate(${cx} ${cy + 58})` });
    const txt = `= ${N(st.pred)}`;
    const w2 = 44 + txt.length * 9;
    ans.append(
      el("rect", { x: -w2 / 2, y: -19, width: w2, height: 38, rx: 10, style: "stroke:var(--eve)" }),
      text(txt, { y: 5, "text-anchor": "middle", class: "packet-label", style: "fill:var(--eve)" }),
    );
    const cap = el("g", { transform: `translate(${cx} ${cy + 100})` });
    cap.append(text(`ứng viên: ${N(st.candidates)}`, { y: 5, "text-anchor": "middle", class: "cap" }));
    layer.cta.append(ans, cap);
    arrow(layer.links, outerPt(st.predFrom), outerPt(st.pred), "eve");
  }

  function buildMeter(st) {
    clear(layer.meter);
    const x = COL.x;
    const y = 388;
    const w = 348;
    const h = 26;
    const seg = w / ENTROPY_IDEAL;
    layer.meter.append(
      text(`thang ${N(ENTROPY_IDEAL)} bit danh định`, { x, y: y - 12, class: "cap" }),
      el("rect", { x, y, width: w, height: h, rx: 6, style: "fill:var(--bg);stroke:var(--rule);stroke-width:1.5" }),
    );
    for (let i = 1; i < ENTROPY_IDEAL; i += 1) {
      layer.meter.append(el("line", {
        x1: x + seg * i, y1: y + 4, x2: x + seg * i, y2: y + h - 4,
        style: "stroke:var(--rule);stroke-width:1",
      }));
    }
    const got = st.entropyBits === null ? ENTROPY_IDEAL : st.entropyBits;
    const bar = el("rect", { x, y: y + 3, width: 0, height: h - 6, rx: 4 });
    bar.setAttribute("style", "fill:var(--gold);opacity:0.85");
    layer.meter.appendChild(bar);
    cancels.push(tween({
      from: 0, to: seg * got, dur: reducedMotion() ? 0 : 700, ease: easeOut,
      step: (v) => bar.setAttribute("width", String(Math.max(0, v))),
    }));
    if (st.entropyBits !== null) {
      for (let i = st.entropyBits; i < ENTROPY_IDEAL; i += 1) {
        const gx = x + seg * i;
        layer.meter.append(el("path", {
          d: `M${gx + 4} ${y + 5} L${gx + seg - 4} ${y + h - 5} M${gx + seg - 4} ${y + 5} L${gx + 4} ${y + h - 5}`,
          style: "stroke:var(--eve);stroke-width:1.2;opacity:0.85",
        }));
      }
    }
    const check = st.closed === null ? "chạm trần" : st.closed && st.prefixOk ? "khớp" : "lỗi mô hình";
    layer.meter.append(
      text(st.entropyBits === null
        ? `chưa đo được: chu kỳ > ${N(st.cap)} ô`
        : `đo được ${N(st.entropyBits)} bit · thiếu ${N(st.deficit)} bit`,
      { x, y: y + h + 24, class: st.entropyBits === null ? "note warn" : "note" }),
      text(st.fullPeriod ? "đã thỏa điều kiện chu kỳ đủ" : "chu kỳ đủ cần c lẻ, a ≡ 1 (mod 4)",
        { x, y: y + h + 44, class: "cap" }),
      text(`vét cạn ${N(st.weakSpace)} khóa: ${st.weakTime}`, { x, y: y + h + 64, class: "cap" }),
      text(`tốc độ thử ${pow10(RATE_PER_SEC)} phép/giây (giả định)`, { x, y: y + h + 84, class: "note sub" }),
      text(`kiểm tra mô hình: ${check}`, { x, y: y + h + 104, class: "note sub" }),
    );
  }

  // ---------------------------------------------------------------- diễn hoạ

  function hopWalk(pts, colour, onArrive, onDone) {
    if (!pts.length) { onDone && onDone(); return; }
    layer.hop.setAttribute("class", `hop ${colour}`);
    layer.hop.style.opacity = "1";
    layer.hop.setAttribute("cx", pts[0][0]);
    layer.hop.setAttribute("cy", pts[0][1]);
    layer.trail.setAttribute("style", `stroke:var(--${colour});opacity:0.7`);
    layer.trail.setAttribute("d", `M${pts[0][0]} ${pts[0][1]}`);
    const token = runId;
    let i = 0;
    const per = Math.max(55, Math.min(170, 1700 / Math.max(1, pts.length - 1)));
    const go = () => {
      if (token !== runId) return; // một lần vẽ khác đã bắt đầu: dừng hẳn chuỗi nhảy
      if (i >= pts.length - 1) { onDone && onDone(); return; }
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[i + 1];
      i += 1;
      const idx = i;
      cancels.push(tween({
        dur: per, ease: easeOut, from: 0, to: 1,
        step: (v) => {
          layer.hop.setAttribute("cx", x0 + (x1 - x0) * v);
          layer.hop.setAttribute("cy", y0 + (y1 - y0) * v);
        },
        done: () => {
          layer.trail.setAttribute("d", layer.trail.getAttribute("d") + ` L${x1} ${y1}`);
          onArrive && onArrive(idx);
          go();
        },
      }));
    };
    go();
  }

  function show(node, on) {
    node.style.opacity = on ? "1" : "0";
  }

  // ---------------------------------------------------------------- dựng hình

  function render(animate = true) {
    flush();
    const st = model(s);
    const token = runId;
    const late = (fn, ms) => {
      if (!animate || reducedMotion()) { fn(); return null; }
      const h = setTimeout(() => {
        timers = timers.filter((t) => t !== h);
        if (token === runId) fn();
      }, ms);
      timers.push(h);
      return h;
    };

    clear(layer.links);
    clear(layer.cta);
    clear(layer.meter);
    clear(layer.note);
    buildDots(st);
    buildChips(st);
    layer.lattice.style.opacity = "0";

    // Lớp tình huống chỉ dùng ở bước 1: dọn sạch để không sót khối "?" vô hình trên hình.
    if (step === 0) drawNeed(); else clear(layer.need);
    show(layer.need, step === 0);
    show(layer.ring, step >= 1);
    show(layer.inner, false);
    show(layer.chips, step >= 2);
    show(layer.dots, step >= 2);
    show(layer.links, step === 3 || step === 5);
    show(layer.eve, step >= 5);
    layer.walk.style.opacity = step >= 2 ? "1" : "0";
    layer.trail.setAttribute("d", "");
    layer.trail.style.opacity = "0";
    layer.hop.style.opacity = "0";

    stage.setAttribute("aria-label", ariaFor(st));

    const pts = st.walk.map(outerPt);
    const lightAll = () => { for (let i = 0; i < SHOW_TERMS; i += 1) flashChip(i); };

    if (step === 0) {
      note(`khóa · vectơ khởi tạo · số dùng một lần — ba chỗ cùng cần một con số`);
      const rows = layer.need.querySelectorAll("g");
      rows.forEach((g, i) => fade(g, { from: 0.2, to: 1, dur: 480, delay: reducedMotion() ? 0 : 130 * i }));
    } else if (step === 1) {
      clear(layer.dots);
      dotAt(layer.dots, outerPt(st.x0), st.x0, "gold", 7);
      note(`hạt giống x₀ = ${N(st.x0)} là thứ duy nhất bị giấu · a = ${N(st.a)} và c = ${N(st.c)} công khai`);
    } else if (step === 2) {
      note(`mười hai số đầu đã lộ · ${N(st.generated)} hạng tử đã sinh · không cú nhảy nào cần tới đồng xu`);
      if (animate) late(() => hopWalk(pts.slice(0, SHOW_TERMS + 1), "alice", (i) => flashChip(i)), 200);
      else lightAll();
    } else if (step === 3) {
      if (st.cycle.capped) {
        note(`trần ${N(st.cap)} bước mà chưa gặp lại ô nào · chu kỳ còn dài hơn ${N(st.cap)} ô`, { warn: true });
        if (animate) late(() => hopWalk(pts.slice(0, 16), "alice", (i) => flashChip(i)), 200);
        else lightAll();
      } else {
        const closePt = outerPt(st.closing);
        const mark = () => { paintVisited(st.closing); markRepeat(layer.links, closePt); };
        note(`đuôi μ = ${N(st.cycle.mu)} · chu kỳ λ = ${N(st.cycle.lambda)} · ô khép vòng tô đỏ ở giữa quỹ đạo`);
        const seq = pts.slice(0, Math.min(pts.length, st.cycle.lambda + 1));
        if (animate) late(() => hopWalk(seq.concat([closePt]), "alice", (i) => { if (i < SHOW_TERMS) flashChip(i); }, mark), 200);
        else { lightAll(); mark(); }
      }
    } else if (step === 4) {
      buildInner(st);
      buildLattice(st);
      show(layer.inner, true);
      show(layer.links, false);
      note(st.gaps
        ? `${N(st.distinct)} ô được thăm trên tổng số ${N(st.m)} · khoảng cách giữa hai ô kề nhau chỉ nhận ${N(st.gaps.kinds)} giá trị (${N(st.gaps.min)} và ${N(st.gaps.max)} ô)`
        : `${N(st.distinct)} ô được thăm trên tổng số ${N(st.m)} · chu kỳ quá dài để gom khoảng cách thành vài giá trị (${st.ratioTxt} mặt vòng)`,
      { sub: `vòng ngoài: hạt giống ${N(st.x0)} · vòng trong: hạt giống ${N(TINY_SEED)} · số ô dùng chung giữa hai vòng: ${N(st.overlap ?? 0)}` });
    } else if (step === 5) {
      buildCta(st);
      show(layer.links, true);
      note(guessed
        ? `máy in ra ${N(st.pred)} cho vị trí thứ ${N(GUESS_TERMS + 1)} · số ứng viên ${N(st.candidates)} · mũi tên đỏ là cú nhảy tất định`
        : "bấm nút đỏ trong hình — mô hình sẽ in đúng số nó sắp sinh ra",
      { warn: !guessed });
      const upto = GUESS_TERMS + (guessed ? 1 : 0);
      if (animate) late(() => hopWalk(pts.slice(0, upto), "alice", (i) => flashChip(i)), 180);
      else for (let i = 1; i < upto; i += 1) flashChip(i);
    } else {
      buildMeter(st);
      note(st.entropyBits === null
        ? `chu kỳ > ${N(st.cap)} ô · chưa khép được trong trần phép đếm`
        : `λ = ${N(st.cycle.lambda)} ô → ${N(st.entropyBits)} bit bất ngờ thật, thiếu ${N(st.deficit)} bit so với ${N(ENTROPY_IDEAL)} bit danh định`,
      { sub: "khóa thật phải lấy từ nguồn độ bất ngờ của hệ điều hành hoặc phần cứng, không từ công thức trên hình" });
    }
    return st;
  }

  function ariaFor(st) {
    const cycleTxt = st.cycle.capped
      ? `chưa khép chu kỳ sau ${N(st.cap)} bước`
      : `đuôi ${N(st.cycle.mu)} bước và chu kỳ ${N(st.cycle.lambda)} bước`;
    const ent = st.entropyBits === null ? "chưa đo được độ bất ngờ"
      : `${N(st.entropyBits)} bit bất ngờ thật trên ${N(ENTROPY_IDEAL)} bit danh định`;
    return `Vòng ${N(st.m)} ô biểu diễn máy cộng đồng tuyến tính x′ = (${N(st.a)}·x + ${N(st.c)}) mod ${N(st.m)} với hạt giống ${N(st.x0)}; ${cycleTxt}, ${ent}.`;
  }

  function telemetry() {
    const st = model(s);
    const muTxt = st.cycle.capped ? `>${N(st.cap)}` : N(st.cycle.mu);
    const lambdaTxt = st.cycle.capped ? `>${N(st.cap)}` : N(st.cycle.lambda);
    return [
      { k: "hạt giống x₀", v: N(st.x0) },
      { k: "a (bội số)", v: N(st.a) },
      { k: "c (số cộng)", v: N(st.c) },
      { k: `m = 2^${st.nominalBits}`, v: N(st.m) },
      { k: "đuôi μ", v: muTxt },
      { k: "chu kỳ λ", v: lambdaTxt, tone: st.cycle.capped ? "bad" : "ok" },
      { k: "chu kỳ tối đa lý thuyết", v: N(st.m) },
      { k: "λ / m", v: `${st.cycle.capped ? "≥" : ""}${st.ratioTxt}` },
      { k: "số hạng tử đã sinh", v: N(st.generated) },
      { k: "bit bất ngờ thật", v: st.entropyBits === null ? "chưa đo" : `${N(st.entropyBits)} bit`, tone: st.entropyBits !== null && st.entropyBits < ENTROPY_IDEAL ? "bad" : "ok" },
      { k: "độ thiếu hụt", v: st.deficit === null ? "chưa đo" : `${N(st.deficit)} bit`, tone: st.deficit > 0 ? "bad" : "ok" },
      { k: "loại khoảng cách kề nhau", v: st.gaps ? N(st.gaps.kinds) : "quá thưa" },
      { k: `ứng viên cho số thứ ${N(GUESS_TERMS + 1)}`, v: N(st.candidates), tone: st.candidates === 1 ? "bad" : "" },
      { k: "điều kiện chu kỳ đủ", v: st.fullPeriod ? "đạt" : "không đạt", tone: st.fullPeriod ? "ok" : "bad" },
      { k: "kiểm tra mô hình", v: st.closed === null ? "chạm trần" : st.closed && st.prefixOk ? "khớp" : "LỖI MÔ HÌNH", tone: st.closed === false ? "bad" : "ok" },
    ];
  }

  // Nút "Đếm chu kỳ như Eve": chạy detectCycle thật với trần CYCLE_CAP bước, rồi liệt kê
  // toàn bộ không gian hạt giống để nói Eve cần bao nhiêu lần thử thay vì đoán mò.
  function brute() {
    const st = model(s);
    const res = detectCycle(st.x0, st.a, st.c, M, CYCLE_CAP);
    const cl = orbitClasses(st.a, st.c, M);
    const head = res.capped
      ? `Đã chạy ${N(res.steps)} bước — chạm trần ${N(CYCLE_CAP)} — mà chưa gặp lại ô nào: chu kỳ còn dài hơn trần đó.`
      : `Đuôi μ = ${N(res.mu)} bước, chu kỳ λ = ${N(res.lambda)} bước, khép vòng sau ${N(res.steps)} cú nhảy.`;
    const body = cl
      ? ` Liệt kê cả ${N(M)} hạt giống: chỉ có ${N(cl.cycles)} vòng khép kín, vòng dài nhất ${N(cl.longest)} ô, ${N(cl.tails)} hạt giống có đuôi rơi xuống. Eve không thử ${N(M)} lần mà chỉ cần ${N(cl.cycles)} chuỗi.`
      : "";
    const tries = cl ? cl.cycles : N(M);
    note(`${head}${body}`, {
      warn: res.capped,
      sub: `trần phép đếm ${N(CYCLE_CAP)} bước · ${N(tries)} chuỗi ở ${pow10(RATE_PER_SEC)} phép/giây (giả định): ${humanSeconds(bruteSeconds(BigInt(tries), RATE_PER_SEC))}`,
    });
    return {
      mu: res.mu,
      lambda: res.lambda,
      capped: res.capped,
      steps: res.steps,
      cycles: cl ? cl.cycles : null,
      longest: cl ? cl.longest : null,
    };
  }

  build();
  render(false);

  return {
    setStep(i, { animate = true } = {}) {
      step = Math.max(0, Math.min(steps.length - 1, i));
      render(animate);
    },
    setParams(patch) {
      const before = `${s.seed}|${s.a}|${s.c}`;
      s = { ...s, ...patch };
      if (`${s.seed}|${s.a}|${s.c}` !== before) guessed = false; // tham số đổi thì đáp án đổi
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
