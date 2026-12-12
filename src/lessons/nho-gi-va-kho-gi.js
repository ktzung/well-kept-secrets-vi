// Bài: Những bài toán người ta đánh cược vào.
// Mật mã khóa công khai đặt cược vào ba giả định "khó". Bài này ĐO cả ba bằng một mô hình
// duy nhất: mọi con số trong lời giảng, trên hình và trong bảng đều dẫn xuất từ mô hình tại
// thời điểm vẽ. Chỉ hai số viết thẳng, và cả hai đều được dán nhãn rõ:
//   AGE_OF_UNIVERSE_SECONDS — hằng số vật lý dùng làm thước so sánh;
//   DEFEATED_AT            — dữ liệu lịch sử, KHÔNG phải kết quả mô hình.

import { el, text, tween, clear, easeOut, easeInOut, reducedMotion } from "../lib/stage.js";
import { modPow, discreteLog, bruteSeconds, humanSeconds, bits } from "../lib/modmath.js";

// ---------------------------------------------------------------- hằng số
const YEAR_SECONDS = 365.25 * 24 * 3600;
const AGE_OF_UNIVERSE_SECONDS = 13.8e9 * YEAR_SECONDS;
// Dữ liệu lịch sử, không sinh ra từ mô hình: cách phá hệ cái túi của Merkle–Hellman (1982).
const DEFEATED_AT = 1982;
const REAL_WORLD_BITS = 2048; // cỡ khóa công khai thật đang dùng, để đối chiếu lời giảng
const BRUTE_CAP = 200000n;    // trần phép thử cho một lần bấm "Đếm thử" — trang không được đơ
const BAG_MAX = 12;           // số phần tử của bộ số vẽ được trên hình
const SIZE_MIN = 8;
const SIZE_MAX = 48;          // chặn trên: cỡ nhỏ để mọi phép đổi còn chạy tức thì trên máy bạn

// Dữ liệu vào cho nút "Đếm thử": p là số nguyên tố đầu tiên ≥ 2^(bit − 1), g là phần tử sinh
// nhỏ nhất của nhóm (chu kỳ đúng bằng p − 1). Đã kiểm tra tính nguyên tố và bậc của g khi lập
// bảng. Đây là tham số chọn trước, không phải kết quả cần dấu.
const GROUPS = [
  { p: 131n, g: 2n },
  { p: 521n, g: 3n },
  { p: 2053n, g: 2n },
  { p: 8209n, g: 7n },
  { p: 32771n, g: 2n },
  { p: 131101n, g: 17n },
  { p: 524309n, g: 2n },
  { p: 2097169n, g: 47n },
  { p: 8388617n, g: 3n },
  { p: 33554467n, g: 2n },
  { p: 134217757n, g: 5n },
  { p: 536870923n, g: 3n },
  { p: 2147483659n, g: 2n },
  { p: 8589934609n, g: 19n },
  { p: 34359738421n, g: 2n },
  { p: 137438953481n, g: 3n },
  { p: 549755813911n, g: 3n },
  { p: 2199023255579n, g: 2n },
  { p: 8796093022237n, g: 5n },
  { p: 35184372088891n, g: 3n },
  { p: 140737488355333n, g: 6n },
];

const W = 960;
const H = 700;
const PL = 100;             // mép trái vùng cột
const PR = 700;             // mép phải vùng cột
const BASE = 452;           // chân cột
const TOP = 96;             // đỉnh vùng vẽ cột
const BAND = BASE - TOP;
const CX = [175, 325, 475, 625]; // tâm bốn cột
const BARW = 88;
const LEX = 728;            // khối chú giải
const BAG_Y = 530;          // dải minh họa bài toán cái túi, ô cao 26
const MIDX = (PL + PR) / 2 + 60; // trục giữa của vùng chú thích dưới

const N = (v) => Number(v);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ---------------------------------------------------------------- mô hình sinh số
// Mỗi hàng rào là một HÀM CHI PHÍ, trả về BigInt số phép thử phải làm.
const costFactor = (size) => 2n ** BigInt(Math.floor(size / 2)); // quét tới căn bậc hai của n
const costLog = (size) => 2n ** BigInt(size);                    // vét cạn số mũ của nhóm
const costBag = (size) => 2n ** BigInt(size);                    // liệt kê mọi tập con

// Số mũ riêng cho nhóm trình diễn: trộn tất định từ cỡ số. Giá trị tùy ý nhưng tái lập được.
function deriveX(size, p) {
  const h = (BigInt(size) * 6364136223846793005n + 1442695040888963407n) % (p - 3n);
  return h + 2n;
}

// Bộ số của bài toán cái túi, sinh tất định từ cỡ số. Giá trị phân biệt để không có va chạm
// tầm thường kiểu "hai số giống nhau"; dải giá trị bị nén để số tập con nhiều hơn số tổng.
function bagItems(size) {
  const L = Math.min(size, BAG_MAX);
  const hi = Math.min(99, Math.max(9, Math.floor(2 ** L / (L * 2.2))));
  let seed = BigInt(size) * 1103515245n + 12345n;
  const out = [];
  for (let guard = 0; out.length < L && guard < 4000; guard += 1) {
    seed = (seed * 6364136223846793005n + 1442695040888963407n) & ((1n << 64n) - 1n);
    const v = 3 + Number(seed >> 33n) % (hi - 2);
    if (!out.includes(v)) out.push(v);
  }
  return out;
}

const sumOf = (mask, items) => items.reduce((t, v, i) => (((mask >> i) & 1) ? t + v : t), 0);
const pick = (mask, items) => items.filter((_, i) => ((mask >> i) & 1));

// Liệt kê tập con cho tới khi gặp hai tập RỜI NHAU cùng tổng. Có trần vòng lặp để chắc chắn dừng.
function findCollision(items) {
  const L = items.length;
  if (L < 4) return null;
  const limit = Math.min(1 << L, 20000);
  const sum = new Int32Array(limit);
  const seen = new Map();
  for (let m = 1; m < limit; m += 1) {
    const low = m & -m;
    sum[m] = sum[m ^ low] + items[low.toString(2).length - 1];
    const prev = seen.get(sum[m]);
    if (prev === undefined) { seen.set(sum[m], m); continue; }
    const a = m & ~prev;
    const b = prev & ~m;
    if (!a || !b) continue;
    // Tự kiểm chứng: hai tập rời nhau, cùng tổng, và tổng khớp với con số mang ra giảng.
    const sa = sumOf(a, items);
    const sb = sumOf(b, items);
    return { a: pick(a, items), b: pick(b, items), total: sa, sumA: sa, sumB: sb, listed: m };
  }
  return null;
}

function model(s) {
  const size = clamp(Math.round(N(s.bits) || SIZE_MIN), SIZE_MIN, SIZE_MAX);
  const half = Math.floor(size / 2);
  const speed = clamp(Math.round(N(s.speed) || 9), 6, 15);
  const cosmic = !!s.cosmic;
  const ops = 10 ** speed;

  const tryFactor = costFactor(size);
  const tryLog = costLog(size);
  const tryBag = costBag(size);

  const secFactor = bruteSeconds(tryFactor, ops);
  const secLog = bruteSeconds(tryLog, ops);
  const secBag = bruteSeconds(tryBag, ops);

  // Thước đo: trong 13,8 tỉ năm máy này làm được bao nhiêu phép, đổi sang trục log2 để vẽ.
  const ageTries = AGE_OF_UNIVERSE_SECONDS * ops;
  const uTop = Math.log2(ageTries);
  const secTop = speed * Math.log2(10); // số phép làm được trong đúng một giây
  const top = cosmic ? Math.max(52, Math.ceil(uTop) + 4) : 52;
  const ageLabel = `${(AGE_OF_UNIVERSE_SECONDS / YEAR_SECONDS / 1e9).toFixed(1).replace(".", ",")} tỉ năm`;

  const grp = GROUPS[clamp(Math.floor((size - SIZE_MIN) / 2), 0, GROUPS.length - 1)];
  const p = grp.p;
  const g = grp.g;
  const x = deriveX(size, p);
  const secret = N(x);
  const A = modPow(g, x, p);
  const ord = p - 1n;
  const groupBits = bits(p);

  const items = bagItems(size);
  const coll = findCollision(items);
  const sumMax = items.reduce((a, b) => a + b, 0);
  // Hai cửa tự nghiệm: bảng (p, g) gõ tay phải thật sự là nhóm cấp p của đúng cỡ số đang chọn
  // (g^(p−1) ≡ 1 theo Fermat, p dài đúng `size` bit, số riêng nằm trong chu kỳ), còn cặp tập con
  // phải thật sự cùng tổng. Sai là bảng số liệu báo LỖI MÔ HÌNH ngay trên trang.
  const genOk = modPow(g, ord, p) === 1n && x > 1n && x < ord
    && (groupBits === size || groupBits === size - 1);
  const collOk = Boolean(coll) && coll.sumA === coll.sumB && coll.a.length > 0 && coll.b.length > 0
    && coll.a.every((v) => !coll.b.includes(v)) && coll.total <= sumMax;

  // Một cược "đang thắng" khi số phép cần làm vượt số phép máy này làm nổi trong tuổi vũ trụ.
  const needSize = Math.floor(uTop) + 1;

  return {
    size, half, speed, cosmic, ops,
    tryFactor, tryLog, tryBag,
    secFactor, secLog, secBag,
    ageTries, uTop, secTop, top, ageLabel,
    p, g, secret, A, ord, groupBits,
    items, coll, sumMax,
    needSize, genOk, collOk,
    lgFactor: bits(tryFactor) - 1,
    lgLog: bits(tryLog) - 1,
    lgBag: bits(tryBag) - 1,
  };
}

export const meta = {
  id: "nho-gi-va-kho-gi",
  chapter: 1,
  title: "Những bài toán người ta đánh cược vào",
  sub: "Đo độ khó của ba giả định mà khóa công khai đang gửi gắm — và xem một cái đã gục",
  minutes: 8,
};

export const initialState = { bits: 24, speed: 9, cosmic: true };

export function controls(s) {
  return [
    {
      type: "range", id: "bits", label: "Cỡ số đang xét (bit)",
      min: SIZE_MIN, max: SIZE_MAX, step: 2, value: s.bits, fmt: (v) => `${v} bit`,
    },
    {
      type: "range", id: "speed", label: "Tốc độ máy giả định",
      min: 6, max: 15, step: 1, value: s.speed, fmt: (v) => `10^${v} phép/giây`,
    },
    { type: "toggle", id: "cosmic", label: "So với tuổi vũ trụ", value: s.cosmic },
    { type: "button", id: "brute", label: "Đếm thử log rời rạc" },
  ];
}

export const steps = [
  {
    id: "cacao",
    kicker: "Canh bạc",
    title: "Không có gì được giấu, trừ thời gian",
    body: (st) =>
      `Mật mã khóa công khai không xin các bạn tin rằng thuật toán được giấu kín — thuật toán in công khai, ai cũng đọc được. Thứ nó cần là ba bài toán mà chưa ai giải nổi nhanh: phân tích một số ra thừa số, log rời rạc, và bài toán cái túi (knapsack). Bốn cột trên hình là ba hàng rào đó cộng một cột dành cho kẻ đã thua. Chiều cao của chúng không phải lời hứa: kéo thanh "cỡ số" là thấy nó đổi ngay, đang ở ${st.size} bit. Cỡ số ở đây chỉ chạy từ ${SIZE_MIN} tới ${SIZE_MAX} bit — nhỏ hơn khóa thật rất nhiều, đánh đổi để mọi phép đếm và đổi đơn vị hiện ra tức thì trên máy bạn; quy luật thì giữ nguyên khi phóng to.`,
  },
  {
    id: "phantich",
    kicker: "Hàng rào thứ nhất",
    title: "Phân tích ra thừa số: chỉ phải quét tới căn bậc hai",
    body: (st) =>
      `Số cần phân tích có ${st.size} bit, nên một ước không tầm thường phải nằm dưới căn bậc hai của nó, tức cỡ 2^${st.lgFactor}. Quét từng số từ 2 lên tới vạch đó là ${fmtBig(st.tryFactor)} ứng viên — cột vàng bên trái. Ô viền nét đứt phía sau cột đó là toàn bộ không gian 2^${st.lgLog}, và hàng rào thật chỉ cao đúng nửa nó trên trục log. Đây là điểm các bạn phải nhớ: tăng khóa thêm 2 bit chỉ dời vạch quét lên 1 bậc hai, ${st.size} bit mua được ${st.lgFactor} bậc hai độ khó.`,
  },
  {
    id: "logroiri",
    kicker: "Hàng rào thứ hai",
    title: "Log rời rạc: đếm được thật, nhưng đếm tới bao giờ",
    body: (st) =>
      `Nhóm trình diễn có p = ${fmtBig(st.p)} (${st.groupBits} bit) và cơ số g = ${N(st.g)} với chu kỳ trọn ${fmtBig(st.ord)} bước, nên số mũ nằm đâu đó trong không gian 2^${st.lgLog}: trên trục log cột này cao gấp đôi cột phân tích. Eve không có mẹo nào ngoài liệt kê từng số mũ, và trần cho một lần bấm ở đây là ${fmtBig(BRUTE_CAP)} phép. Các bạn kéo cỡ số xuống ${SIZE_MIN} bit rồi bấm "Đếm thử log rời rạc" — cô ta đếm xong thật. Đẩy lên ${SIZE_MAX} bit: cô ta chạm trần giữa chừng và trang báo thẳng, không đoán mò.`,
  },
  {
    id: "caitui",
    kicker: "Hàng rào thứ ba",
    title: "Bài toán cái túi: hai tập hợp khác nhau, cùng một tổng",
    body: (st) =>
      st.coll
        ? `Dưới trục cột là ${st.items.length} số mô hình vừa sinh: {${st.items.join(", ")}}. Có ${fmtBig(2n ** BigInt(st.items.length))} cách chọn tập con nhưng tổng chỉ chạy tới ${st.sumMax}, nên va chạm chắc chắn tồn tại: mô hình liệt kê ${fmtBig(st.coll.listed)} tập con thì tìm ra cặp ${setTxt(st.coll.a)} và ${setTxt(st.coll.b)}, cùng bằng ${st.coll.total}. Merkle–Hellman đánh cược rằng ở ${st.size} số thì không ai liệt kê nổi ${fmtBig(st.tryBag)} tập con.`
        : `Dưới trục cột là ${st.items.length} số mô hình vừa sinh: {${st.items.join(", ")}}. Mô hình đã liệt kê hết ${fmtBig(2n ** BigInt(st.items.length))} tập con mà chưa thấy hai tập cùng tổng. Bài thật có ${st.size} số, tức ${fmtBig(st.tryBag)} tập con — chỗ mà Merkle–Hellman đặt cược.`,
  },
  {
    id: "do",
    kicker: "Đo",
    title: "Độ khó là một tỉ lệ, không phải một tính chất",
    body: (st) =>
      `Vạch vàng ngang là "một giây": mỗi lần nó nhảy lên một bậc hai là cỗ máy các bạn đang giả định nhanh gấp đôi. Ở cỡ ${st.size} bit, vét cạn ${fmtBig(st.tryFactor)} ứng viên phân tích mất ${humanSeconds(st.secFactor)}, còn không gian 2^${st.lgLog} mất ${humanSeconds(st.secLog)}. Kéo thanh tốc độ và nhìn vạch vàng trườn lên, ba cột lùn đi tương đối — cùng một bài toán, hai cái máy, hai đáp án. Nói "khó" mà không nói khó so với ai, trong bao lâu, thì đó chưa phải là đo.`,
  },
  {
    id: "vuutru",
    kicker: "Thước dài nhất",
    title: "Vạch 13,8 tỉ năm",
    body: (st) =>
      st.cosmic
        ? `Vạch đỏ là ${st.ageLabel}: ${fmtOps(st.ageTries)} phép tính liên tục ở ${fmtOps(st.ops)} mỗi giây, cao tới bậc 2^${Math.floor(st.uTop)} — nên thang đo bị kéo giãn và ba cột co lại sát đáy. Đây là phép thử thật: ở ${st.size} bit, chưa bài nào đáng đặt cược. Muốn hàng rào log rời rạc vượt vạch đó thì cỡ số phải tới khoảng ${st.needSize} bit; thế giới thật đang dùng ${REAL_WORLD_BITS} bit, gấp ${Math.round(REAL_WORLD_BITS / st.size)} lần cỡ đang vẽ.`
        : `Bật "so với tuổi vũ trụ" để kéo thang đo ra tới một thước mà mật mã vẫn dùng để tự trấn an: ${st.ageLabel}, tức ${fmtOps(st.ageTries)} phép liên tục ở ${fmtOps(st.ops)} mỗi giây. Ở ${st.size} bit thì cả ba hàng rào đều nằm dưới vạch đó — muốn vượt vạch, log rời rạc cần cỡ ${st.needSize} bit. Khóa thật dài ${REAL_WORLD_BITS} bit, gấp ${Math.round(REAL_WORLD_BITS / st.size)} lần cỡ đang vẽ.`,
  },
  {
    id: "sup",
    kicker: "Canh bạc đã thua",
    title: "Cái túi gục mà máy không cần nhanh hơn",
    body: (st) =>
      `Cột đỏ và vạch gạch chéo là đúng hàng rào cái túi vừa nãy: vẫn ${fmtBig(st.tryBag)} tập con, không gian nghiệm không giảm lấy một chữ số. Năm ${DEFEATED_AT} người ta tìm ra cách lần lại chính cái bẫy mà Merkle–Hellman nhồi vào bộ số, nên chẳng ai phải liệt kê nữa — hàng rào sập vì con người hiểu thêm bài toán, không phải vì phần cứng tiến bộ. Các bạn hãy nhớ câu này: "chưa ai phá" và "không ai phá được" là hai câu khác nhau. Phân tích và log rời rạc vẫn đứng ở ${REAL_WORLD_BITS} bit, nhưng chưa ai chứng minh được chúng khó — đó là lý do còn nguyên một chương về máy lượng tử.`,
  },
];

// ---------------------------------------------------------------- định dạng số (dẫn xuất)
function sci(v) {
  if (!Number.isFinite(v)) return "lớn hơn tuổi vũ trụ";
  if (v === 0) return "0";
  const e = Math.floor(Math.log10(Math.abs(v)));
  if (e >= -2 && e < 6) return v.toLocaleString("vi-VN", { maximumFractionDigits: Math.max(0, 2 - e) });
  return `${(v / 10 ** e).toFixed(1).replace(".", ",")} × 10^${e}`;
}
const fmtBig = (bi) => sci(Number(bi));
const fmtOps = (v) => sci(v);
const setTxt = (arr) => `{${arr.join(", ")}}`;
function timeCell(sec) {
  return `${humanSeconds(sec)} · ${sci(sec / YEAR_SECONDS)} năm`;
}

// ---------------------------------------------------------------- vẽ
export function create(host) {
  const { stage } = host;
  let s = { ...initialState };
  let step = 0;
  const cancels = [];
  // Lời hẹn vẽ trễ cũng phải bị hủy khi vẽ lại, nếu không nó thả chữ mồ côi đè lên hình mới.
  let timers = [];
  const flush = () => {
    for (const c of cancels) c.cancel();
    cancels.length = 0;
    for (const h of timers) clearTimeout(h);
    timers = [];
  };
  const tw = (opts) => { cancels.push(tween(opts)); };
  const later = (fn, ms, animate) => {
    if (!animate || reducedMotion()) { fn(); return; }
    const h = setTimeout(() => { timers = timers.filter((t) => t !== h); fn(); }, ms);
    timers.push(h);
  };
  // fade của thư viện không trả tay nắm hủy, nên tự bọc qua tw(): flush() phải cắt được
  // từng đó sáng, nếu không lời hẹn mờ dần của hình cũ sẽ đè lên hình mới.
  let anim = true; // apply() bật/tắt theo lượt vẽ: vẽ tĩnh thì không có hiệu ứng nào được hẹn
  const fd = (node, dur = 320, delay = 0, animate = anim) => {
    if (!animate || reducedMotion()) { node.style.opacity = "1"; return; }
    const run = () => {
      node.style.opacity = "0";
      tw({ from: 0, to: 1, dur, ease: easeOut, step: (v) => { node.style.opacity = String(v); } });
    };
    if (delay > 0) later(run, delay, true); else run();
  };

  const layer = {};
  const barH = [0, 0, 0, 0];
  const cols = [];

  const COLDEF = [
    { tone: "var(--gold)", name: "phân tích" },
    { tone: "var(--alice)", name: "log rời rạc" },
    { tone: "var(--bob)", name: "cái túi" },
    { tone: "var(--eve)", name: "đã bị phá" },
  ];

  const yOf = (lg2, top) => BASE - (clamp(lg2, 0, top) / top) * BAND;

  function build() {
    clear(stage);
    stage.setAttribute("viewBox", `0 0 ${W} ${H}`);
    stage.setAttribute("role", "img");

    layer.frame = el("g", {});
    layer.grid = el("g", {});
    layer.bars = el("g", {});
    layer.marks = el("g", {});
    layer.bag = el("g", {});
    layer.legend = el("g", {});
    layer.note = el("g", {});
    stage.append(layer.frame, layer.grid, layer.bars, layer.marks, layer.bag, layer.legend, layer.note);

    layer.frame.append(
      text("số phép phải làm · trục log cơ số 2", { x: PL, y: 66, class: "cap big" }),
      el("line", { x1: PL, y1: BASE, x2: PR + 12, y2: BASE, style: "stroke:var(--ink-2);stroke-width:1.5" }),
      el("line", { x1: PL, y1: TOP - 14, x2: PL, y2: BASE, style: "stroke:var(--rule);stroke-width:1.5" }),
    );

    COLDEF.forEach((c, i) => {
      const ghost = el("rect", {
        x: CX[i] - BARW / 2, y: BASE, width: BARW, height: 0, rx: 3,
        style: "fill:none;stroke:var(--ink-2);stroke-width:1;stroke-dasharray:5 4",
      });
      ghost.style.opacity = "0";
      const bar = el("rect", {
        x: CX[i] - BARW / 2, y: BASE, width: BARW, height: 0, rx: 3,
        style: `fill:${c.tone}`,
      });
      const slash = el("line", { x1: CX[i] - BARW / 2 - 8, y1: BASE, x2: CX[i] + BARW / 2 + 8, y2: BASE, class: "slash" });
      slash.style.opacity = "0";
      const nm = text(c.name, { x: CX[i], y: 470, "text-anchor": "middle", class: "cap big" });
      const cnt = text("", { x: CX[i], y: 487, "text-anchor": "middle", class: "cap" });
      const tm = text("", { x: CX[i], y: 504, "text-anchor": "middle", class: "cap" });
      layer.bars.append(ghost, bar, slash, nm, cnt, tm);
      cols.push({ bar, ghost, slash, nm, cnt, tm, tone: c.tone });
    });

    layer.legend.append(
      el("rect", { x: LEX - 14, y: 120, width: 190, height: 188, rx: 12, style: "fill:none;stroke:var(--rule);stroke-width:1" }),
    );
    layer.legRows = [];
    for (let i = 0; i < 7; i += 1) {
      const t = text("", { x: LEX, y: 148 + i * 26, class: "cap" });
      t.style.opacity = "0";
      layer.legend.appendChild(t);
      layer.legRows.push(t);
    }
  }

  function drawGrid(top) {
    clear(layer.grid);
    const every = top > 72 ? 16 : 8;
    for (let k = 0; k <= top; k += every) {
      const y = yOf(k, top);
      layer.grid.append(
        el("line", { x1: PL, y1: y, x2: PR, y2: y, style: "stroke:var(--rule);stroke-width:1;stroke-dasharray:2 6" }),
        text(`2^${k}`, { x: PL - 12, y: y + 4, "text-anchor": "end", class: "cap" }),
      );
    }
  }

  function growBar(i, h, dur) {
    const c = cols[i];
    const target = clamp(h, 0, BAND);
    const apply = (v) => {
      barH[i] = v;
      c.bar.setAttribute("y", BASE - v);
      c.bar.setAttribute("height", Math.max(0, v));
    };
    tw({ from: barH[i], to: target, dur, ease: easeOut, step: apply });
  }

  function growGhost(i, lg2, top, on) {
    const c = cols[i];
    const h = (clamp(lg2, 0, top) / top) * BAND;
    c.ghost.setAttribute("y", BASE - h);
    c.ghost.setAttribute("height", h);
    c.ghost.style.opacity = on ? "0.6" : "0";
  }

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
    // Chữ trong SVG không tự xuống dòng: ngắt tay theo từ. Vùng chú thích chỉ cao tới y = 660
    // nên tối đa 3 dòng (2 dòng nếu còn dòng phụ). Nới rộng mỗi dòng chứ không bỏ bớt chữ.
    const maxLines = sub ? 2 : 3;
    let lines = wrapWords(str, 92);
    // Không cắt chữ: nếu còn tràn thì nới bề rộng dòng cho tới khi vừa số dòng cho phép.
    for (const w of [100, 108, Math.ceil(String(str).length / maxLines) + 2]) {
      if (lines.length > maxLines) lines = wrapWords(str, w);
    }
    const t = el("text", { x: MIDX, y: 604, "text-anchor": "middle", class: warn ? "note warn" : "note" });
    lines.forEach((ln, i) => t.appendChild(el("tspan", { x: MIDX, dy: i === 0 ? 0 : 18 }, ln)));
    layer.note.appendChild(t);
    fd(t, 260);
    if (sub) {
      let sl = wrapWords(sub, 96);
      if (sl.length > 1) sl = [String(sub)];
      layer.note.appendChild(text(sl[0], { x: MIDX, y: 604 + lines.length * 18 + 6, "text-anchor": "middle", class: "note sub" }));
    }
  }

  function drawRefs(st) {
    // mọi sáng dần ở đây đi qua fd() để redraw/destroy cắt được hết
    clear(layer.marks);
    const ySec = yOf(st.secTop, st.top);
    const g1 = el("g", {});
    const line = el("line", { x1: PL, y1: ySec, x2: PR, y2: ySec, style: "stroke:var(--gold);stroke-width:1.5;stroke-dasharray:7 4" });
    g1.append(line, text("một giây", { x: PL + 8, y: ySec - 8, class: "cap" }));
    g1.style.opacity = step >= 4 ? "1" : "0";
    layer.marks.appendChild(g1);
    if (step >= 4 && !reducedMotion()) {
      tw({ from: BASE, to: ySec, dur: 700, ease: easeInOut, step: (v) => {
        line.setAttribute("y1", v);
        line.setAttribute("y2", v);
      } });
    }

    if (st.cosmic) {
      const yU = yOf(st.uTop, st.top);
      const gu = el("g", {});
      gu.append(
        el("line", { x1: PL, y1: yU, x2: PR, y2: yU, style: "stroke:var(--eve);stroke-width:2;stroke-dasharray:9 5" }),
        text(`${st.ageLabel} = 2^${Math.floor(st.uTop)}`, { x: PR, y: yU - 9, "text-anchor": "end", class: "cap" }),
      );
      layer.marks.appendChild(gu);
      fd(gu, 420);
    }

    if (step === 1) {
      const yF = yOf(st.lgFactor, st.top);
      const yFull = yOf(st.lgLog, st.top);
      const mark = el("line", { x1: CX[0] - BARW / 2 - 10, y1: yFull, x2: CX[0] + BARW / 2 + 10, y2: yFull, style: "stroke:var(--ink);stroke-width:2" });
      layer.marks.append(
        mark,
        text("√n", { x: CX[0] + BARW / 2 + 14, y: yF + 5, class: "cap big" }),
        text(`không gian 2^${st.lgLog}`, { x: CX[0] - BARW / 2 - 14, y: yFull - 8, class: "cap" }),
        text("dừng ở đây", { x: CX[0] - BARW / 2 - 14, y: yF - 8, class: "cap" }),
      );
      if (!reducedMotion()) {
        tw({ from: yFull, to: yF, dur: 780, ease: easeInOut, step: (v) => {
          mark.setAttribute("y1", v);
          mark.setAttribute("y2", v);
        } });
      } else {
        mark.setAttribute("y1", yF);
        mark.setAttribute("y2", yF);
      }
    }

    if (step === 2) {
      const chip = el("g", {});
      chip.append(
        el("rect", { x: CX[1] - 82, y: 82, width: 164, height: 26, rx: 13, style: "fill:var(--panel);stroke:var(--alice);stroke-width:1.5" }),
        text(`log cơ số ${N(st.g)} của ${fmtBig(st.A)}`, { x: CX[1], y: 99, "text-anchor": "middle", class: "packet-label" }),
      );
      layer.marks.appendChild(chip);
      fd(chip, 320);
      const token = el("circle", { cx: CX[1] + BARW / 2 + 13, cy: BASE, r: 6, class: "hop" });
      token.style.opacity = "0";
      layer.marks.appendChild(token);
      const yTop = yOf(st.lgLog, st.top);
      if (reducedMotion()) { token.setAttribute("cy", yTop); token.style.opacity = "1"; }
      else {
        token.style.opacity = "1";
        tw({ from: BASE, to: yTop, dur: 820, ease: easeInOut, step: (v) => token.setAttribute("cy", v), done: () => {
          tw({ from: 1, to: 0, dur: 300, step: (v) => { token.style.opacity = String(v); } });
        } });
      }
    }

    if (step === 6) {
      const chip = el("g", {});
      chip.append(
        el("rect", { x: CX[3] - 46, y: 126, width: 92, height: 30, rx: 15, style: "fill:var(--panel);stroke:var(--eve);stroke-width:2" }),
        text(String(DEFEATED_AT), { x: CX[3], y: 146, "text-anchor": "middle", class: "packet-label" }),
      );
      layer.marks.appendChild(chip);
      fd(chip, 360);
      const arrow = el("path", {
        d: `M${CX[2] + BARW / 2 + 10} ${BASE - 40} C${CX[2] + BARW / 2 + 60} ${BASE - 150} ${CX[3] - BARW / 2 - 60} ${BASE - 150} ${CX[3] - BARW / 2 - 10} ${BASE - 60}`,
        style: "stroke:var(--eve);stroke-width:1.5;fill:none;stroke-dasharray:5 4",
      });
      layer.marks.appendChild(arrow);
      fd(arrow, 640, 220);
    }
  }

  function drawBag(st, animate) {
    clear(layer.bag);
    const on = step >= 3 && Boolean(st.coll);
    if (!on) return;
    const L = st.items.length;
    const bw = 46;
    const gap = 8;
    const total = L * (bw + gap) - gap;
    const x0 = clamp(MIDX - total / 2, 44, W - 44 - total);
    st.items.forEach((v, i) => {
      const x = x0 + i * (bw + gap);
      const inA = st.coll.a.includes(v);
      const inB = st.coll.b.includes(v);
      const tone = inA ? "var(--alice)" : inB ? "var(--bob)" : "var(--rule)";
      const grp = el("g", {});
      grp.append(
        el("rect", { x, y: BAG_Y, width: bw, height: 26, rx: 6, style: `fill:var(--panel);stroke:${tone};stroke-width:${inA || inB ? 2.5 : 1}` }),
        text(String(v), { x: x + bw / 2, y: BAG_Y + 18, "text-anchor": "middle", class: "packet-label", style: inA || inB ? `fill:${tone};font-weight:700` : null }),
      );
      if (inA || inB) {
        grp.append(text(inA ? "X" : "Y", {
          x: x + bw / 2, y: BAG_Y - 6, "text-anchor": "middle", class: "cap big", style: `fill:${tone}`,
        }));
      }
      layer.bag.appendChild(grp);
      fd(grp, 300, 60 * i, animate);
    });
    const eq = text(`${setTxt(st.coll.a)} = ${setTxt(st.coll.b)} = ${st.coll.total}`, {
      x: MIDX, y: BAG_Y + 44, "text-anchor": "middle", class: "cap big", style: "fill:var(--ink)",
    });
    layer.bag.appendChild(eq);
    fd(eq, 380, 560, animate);
  }

  function betList(st, size) {
    const b = [];
    if (Math.floor(size / 2) > st.uTop) b.push("phân tích");
    if (size > st.uTop) b.push("log rời rạc");
    return b.length ? b.join(" + ") : "không";
  }

  function apply(st, animate) {
    anim = animate && !reducedMotion();
    const dur = anim ? 620 : 0;
    drawGrid(st.top);

    const lgs = [st.lgFactor, st.lgLog, st.lgBag];
    const cnts = [`2^${st.lgFactor} phép`, `2^${st.lgLog} phép`, `2^${st.lgBag} tập`];
    const tms = [humanSeconds(st.secFactor), humanSeconds(st.secLog), humanSeconds(st.secBag)];
    const focus = { 1: 0, 2: 1, 3: 2 }[step];

    for (let i = 0; i < 3; i += 1) {
      const c = cols[i];
      const dim = focus !== undefined && focus !== i;
      const tone = step === 6 && i === 2 ? "var(--eve)" : c.tone;
      c.bar.setAttribute("style", `fill:${tone};opacity:${dim ? 0.4 : 0.85}`);
      c.cnt.textContent = cnts[i];
      c.cnt.setAttribute("style", `fill:${step === 6 && i === 2 ? "var(--eve)" : "var(--ink-2)"}`);
      c.tm.textContent = tms[i];
      c.tm.setAttribute("style", `fill:${step === 6 && i === 2 ? "var(--eve)" : "var(--ink-2)"}`);
      c.slash.style.opacity = "0";
      growGhost(i, i === 0 ? st.lgLog : 0, st.top, step === 1 && i === 0);
      // Cột cái túi ở bước cuối do khối dưới điều khiển, không để hai tween giành nhau.
      if (!(step === 6 && i === 2)) growBar(i, (lgs[i] / st.top) * BAND, dur);
    }

    // Cột thứ tư: cùng vách đá với cột ba, chỉ khác số phận — nên nó không có cột đặc.
    const c4 = cols[3];
    c4.bar.setAttribute("style", "fill:var(--eve);opacity:0");
    c4.cnt.textContent = step >= 6 ? "cái túi" : "—";
    c4.cnt.setAttribute("style", `fill:${step >= 6 ? "var(--eve)" : "var(--ink-2)"}`);
    c4.tm.textContent = step >= 6 ? "sập vì thuật toán" : "chưa sập";
    c4.tm.setAttribute("style", `fill:${step >= 6 ? "var(--eve)" : "var(--ink-2)"}`);
    c4.nm.setAttribute("style", `fill:${step >= 6 ? "var(--eve)" : "var(--ink-2)"}`);
    c4.slash.style.opacity = "0";
    growGhost(3, st.lgBag, st.top, step >= 3);
    growBar(3, 0, 0);

    if (step === 6) {
      // Hàng rào sập: cột cái túi rơi xuống, gạch chéo vẽ dần lên cột thứ tư.
      const c = cols[2];
      const s4 = cols[3].slash;
      const yTop4 = yOf(st.lgBag, st.top);
      tw({ from: barH[2], to: 5, dur: reducedMotion() ? 0 : 820, ease: easeInOut, step: (v) => {
        barH[2] = v;
        c.bar.setAttribute("y", BASE - v);
        c.bar.setAttribute("height", Math.max(2, v));
        c.bar.setAttribute("style", "fill:var(--eve);opacity:0.9");
      } });
      s4.setAttribute("x1", CX[3] - BARW / 2 - 8);
      s4.setAttribute("y1", BASE);
      s4.setAttribute("x2", CX[3] - BARW / 2 - 8);
      s4.setAttribute("y2", BASE);
      s4.style.opacity = "1";
      tw({ from: 0, to: 1, dur: reducedMotion() ? 0 : 900, ease: easeOut, step: (v) => {
        s4.setAttribute("x2", CX[3] - BARW / 2 - 8 + (BARW + 16) * v);
        s4.setAttribute("y2", BASE - (BASE - yTop4 - 20) * v);
      } });
    }

    drawRefs(st);
    drawBag(st, animate);
    setLegend([
      `cỡ số: ${st.size} bit`,
      `máy: ${fmtOps(st.ops)}/giây`,
      `√n = 2^${st.lgFactor}`,
      `nhóm: ${st.groupBits} bit`,
      `${st.ageLabel}`,
      `= 2^${Math.floor(st.uTop)} phép`,
      `cược thắng: ${betList(st, st.size)}`,
    ]);
    stage.setAttribute("aria-label", ariaFor(st));
    writeNote(st);
  }

  function setLegend(rows) {
    layer.legRows.forEach((t, i) => {
      const r = rows[i] || "";
      t.textContent = r;
      t.style.opacity = r ? "1" : "0";
    });
  }

  function writeNote(st) {
    if (step === 0) note(`kéo "cỡ số" để xem ba hàng rào lớn lên theo trục log — đang ở ${st.size} bit`);
    else if (step === 1) note(`n có ${st.size} bit → căn bậc hai của n cỡ 2^${st.lgFactor} → chỉ phải quét ${fmtBig(st.tryFactor)} ứng viên, mất ${timeCell(st.secFactor)}`);
    else if (step === 2) note(`nhóm ${st.groupBits} bit, chu kỳ của g dài ${fmtBig(st.ord)} bước · trần một lần bấm: ${fmtBig(BRUTE_CAP)} phép`);
    else if (step === 3) note(st.coll
      ? `${st.items.length} số → ${fmtBig(2n ** BigInt(st.items.length))} tập con nhét vào ${st.sumMax} giá trị tổng`
      : `${st.items.length} số → ${fmtBig(2n ** BigInt(st.items.length))} tập con, tổng tối đa ${st.sumMax}`,
      { sub: `bài thật ${st.size} số → ${fmtBig(st.tryBag)} tập con · ${timeCell(st.secBag)}` });
    else if (step === 4) note(`vạch "một giây" đang ở 2^${Math.floor(st.secTop)} phép · không gian 2^${st.lgLog} cần ${humanSeconds(st.secLog)}`, { sub: "đổi tốc độ máy: vạch trườn lên, cột lùn tương đối đi" });
    else if (step === 5) note(st.cosmic
      ? `vạch đỏ = ${fmtOps(st.ageTries)} phép trong ${st.ageLabel} · cả ba cột đều nằm dưới`
      : `bật "so với tuổi vũ trụ" để kéo thang đo ra tới ${st.ageLabel}`,
      { sub: `vượt vạch ở tốc độ này cần cỡ ${st.needSize} bit · khóa thật ${REAL_WORLD_BITS} bit` });
    else note(`cột đỏ là ${DEFEATED_AT}: không gian vẫn ${fmtBig(st.tryBag)} tập con, nhưng không ai phải liệt kê nữa`, { sub: `ở ${REAL_WORLD_BITS} bit còn ${betList(st, REAL_WORLD_BITS)} đứng vững — chưa ai chứng minh là khó`, warn: true });
  }

  function ariaFor(st) {
    return `Biểu đồ cột trên trục log cơ số 2 ở cỡ ${st.size} bit: phân tích ra thừa số cần 2^${st.lgFactor} phép, log rời rạc cần 2^${st.lgLog} phép, bài toán cái túi có 2^${st.lgBag} tập con; máy giả định làm ${fmtOps(st.ops)} phép mỗi giây, vạch so sánh ${st.ageLabel} tương ứng 2^${Math.floor(st.uTop)} phép. Bài toán cái túi đã bị phá năm ${DEFEATED_AT}.`;
  }

  function render(animate = true) {
    flush();
    const st = model(s);
    apply(st, animate);
    return st;
  }

  // Chỉ chạy khi người học bấm: discreteLog bị chặn ở BRUTE_CAP = 200.000 phép.
  function brute() {
    anim = true; // người học vừa bấm: phản hồi phải có chuyển động thật
    const st = model(s);
    const res = discreteLog(st.g, st.A, st.p, BRUTE_CAP);
    const found = res.x !== null;
    // Không khẩu thiệt: số mũ tìm được phải khớp đúng số riêng mô hình đã chọn, nếu lệch là bảng sai.
    const hit = found && N(res.x) === st.secret;
    const msg = found
      ? `Eve nhảy ${fmtBig(res.tries)} lần thì tìm ra số mũ ${N(res.x)} — ${hit ? `đúng bằng số riêng ${st.secret}` : `lệch với số riêng ${st.secret}, tức bảng nhóm đang sai`}. Nhóm có ${fmtBig(st.ord)} bước mà vét cạn gần như tức thì: ở ${st.groupBits} bit, hàng rào này không tồn tại.`
      : `p = ${fmtBig(st.p)} quá lớn cho một lần bấm: đã thử hết ${fmtBig(BRUTE_CAP)} số mũ mà chưa thấy gì — chạm trần. Phải đếm đủ ${fmtBig(st.ord)} bước mới xong, và đó là chỗ khóa công khai đặt cược.`;
    const frac = clamp(N(res.tries) / Number(st.ord), 0.02, 1);
    const yTop = yOf(st.lgLog * frac, st.top);
    // Bấm nhiều lần không được chất đống con trỏ: dọn cái của lần trước trước đã.
    for (const old of [...layer.marks.querySelectorAll(".brute-token")]) old.remove();
    const token = el("circle", { cx: CX[1] - BARW / 2 - 13, cy: BASE, r: 7, class: "hop brute-token" });
    layer.marks.appendChild(token);
    if (reducedMotion()) { token.setAttribute("cy", yTop); token.style.opacity = "1"; }
    else {
      token.style.opacity = "1";
      tw({ from: BASE, to: yTop, dur: 720, ease: easeOut, step: (v) => token.setAttribute("cy", v), done: () => {
        tw({ from: 1, to: 0, dur: 340, step: (v) => { token.style.opacity = String(v); } });
      } });
    }
    note(msg, {
      warn: true,
      sub: `cỡ đang vẽ ${st.size} bit · ${fmtOps(st.ops)} phép/giây · ngoại suy ${st.size} bit: ${humanSeconds(st.secLog)}`,
    });
    return { found, hit, tries: N(res.tries), x: res.x === null ? null : N(res.x) };
  }

  function telemetry() {
    const st = model(s);
    const now = betList(st, st.size);
    const real = betList(st, REAL_WORLD_BITS);
    return [
      { k: "cỡ số đang xét", v: `${st.size} bit` },
      { k: "tốc độ máy giả định", v: `${fmtOps(st.ops)} phép/giây` },
      { k: "phân tích · số phép", v: `2^${st.lgFactor} = ${fmtBig(st.tryFactor)}` },
      { k: "phân tích · thời gian", v: timeCell(st.secFactor) },
      { k: "log rời rạc · số phép", v: `2^${st.lgLog} = ${fmtBig(st.tryLog)}` },
      { k: "log rời rạc · thời gian", v: timeCell(st.secLog) },
      { k: "cái túi · số tập con", v: `2^${st.lgBag} = ${fmtBig(st.tryBag)}` },
      { k: "cái túi · thời gian", v: timeCell(st.secBag) },
      { k: `${st.ageLabel} · số phép`, v: fmtOps(st.ageTries) },
      { k: "cỡ số cần để vượt vạch", v: `${st.needSize} bit` },
      { k: `cược thắng ở ${st.size} bit`, v: now === "không" ? `không bài nào` : now, tone: now === "không" ? "bad" : "ok" },
      { k: `cược thắng ở ${REAL_WORLD_BITS} bit`, v: `${real} · cái túi đã sập`, tone: real === "không" ? "bad" : "ok" },
      { k: "bài đã bị phá", v: `cái túi · ${DEFEATED_AT}`, tone: "bad" },
      {
        k: "kiểm tra bảng nhóm (Fermat + đúng cỡ bit)",
        v: st.genOk ? `nhóm ${st.groupBits} bit, chu kỳ ${fmtBig(st.ord)}` : "LỖI MÔ HÌNH",
        tone: st.genOk ? "ok" : "bad",
      },
      {
        k: "kiểm tra hai tập con",
        v: st.collOk ? `${setTxt(st.coll.a)} = ${setTxt(st.coll.b)} = ${st.coll.total}` : st.coll ? "LỖI MÔ HÌNH" : "chưa gặp va chạm",
        tone: st.collOk ? "ok" : "bad",
      },
    ];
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
    get derived() { return model(s); },
    telemetry,
    render,
    brute,
    step: () => step,
    destroy() { flush(); clear(stage); },
  };
}
