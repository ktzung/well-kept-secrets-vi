// Bài: Độ dài khóa đổi lấy cái gì.
// Nội dung do dự án tự viết. Không có số liệu gõ tay: mọi con số trên hình, trong lời giảng và
// trong bảng số liệu đều dẫn xuất từ mô hình trong stateOf() tại thời điểm vẽ.
// Mô hình: khóa đối xứng n bit -> không gian 2^n; khóa Vigenère k chữ cái -> không gian 26^k.
// Thời gian phá = không gian khóa / tốc độ máy, dùng bruteSeconds()/humanSeconds() của modmath.js.

import { el, text, tween, fade, clear, easeOut, easeInOut, reducedMotion } from "../lib/stage.js";
import { bits, bruteSeconds, humanSeconds } from "../lib/modmath.js";

const W = 960;
const H = 700;

// ---- hằng số chuẩn hóa: khai báo một lần, mọi ngưỡng khác suy ra từ đây -------------
const SECONDS_PER_HOUR = 3600;
const SECONDS_PER_DAY = 86400;
const SECONDS_PER_YEAR = 31536000;
// Tuổi vũ trụ: 13,8 tỷ năm nhân nhịp giây ở trên. Đây là hằng số thiên văn, không phải số tự chọn.
const AGE_OF_UNIVERSE_YEARS = 13_800_000_000;
const AGE_OF_UNIVERSE_SECONDS = AGE_OF_UNIVERSE_YEARS * SECONDS_PER_YEAR;
// Sàn thực dụng cho lời kết: khóa bị phá gọn trong một thế kỷ thì chưa đáng gọi là an toàn.
const SAFE_FLOOR_YEARS = 100;
const SAFE_FLOOR_SECONDS = SAFE_FLOOR_YEARS * SECONDS_PER_YEAR;

const ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"; // bảng Latinh chuẩn của tabula recta
const ALPHA_LEN = BigInt(ALPHA.length); // 26 — mô hình khóa chữ dùng con số này
const VI_ALPHA_LEN = 29; // bảng chữ Việt: chỉ để đối chiếu, không dùng làm khóa
const N_BITS_MIN = 1;
const N_BITS_MAX = 64;
const K_MIN = 1;
const K_MAX = 12;
const SPEED_MIN = 6;
const SPEED_MAX = 15;

const LOG2_26 = Math.log2(Number(ALPHA_LEN)); // 4,7004... bit cho mỗi chữ cái
const LOG2_29 = Math.log2(VI_ALPHA_LEN);
const BITS_PER_DEX = Math.log2(10); // số bit phải trả để thời gian phá gấp 10 lần

// Các mốc thời gian đặt trên thước bit: bit = log2(số giây × tốc độ). Vị trí do mô hình tính.
const MARKS = [
  { sec: 1, label: "giây" },
  { sec: SECONDS_PER_HOUR, label: "giờ" },
  { sec: SECONDS_PER_DAY, label: "ngày" },
  { sec: SECONDS_PER_YEAR, label: "năm" },
  { sec: AGE_OF_UNIVERSE_SECONDS, label: "tuổi vũ trụ" },
];

// ---- hình học bản vẽ ---------------------------------------------------------------
// Dải đứng được chia thành các "vầng" không chồng nhau, mỗi vầng 18 đơn vị cho một dòng chữ:
//   128–143 nhãn mốc thời gian · 154–171 tên thanh đối xứng · 178–206 thân thanh đối xứng
//   216–231 thời gian đối xứng · 240–257 tên thanh Vigenère · 265–291 thân thanh Vigenère
//   302–317 thời gian Vigenère · 324–339 chữ số bit của trục · 348 trục · 358–373 bậc của 2
//   376–391 caption trục. Nhờ hai hàng thanh được đẩy lên cao 18 đơn vị, dòng thời gian của
//   thanh dưới không còn nằm chung vầng với chữ số bit của trục nữa.
const AXIS = { x0: 104, x1: 892, bits: 84 };
const ROW_SYM = 192; // hàng thanh khóa đối xứng
const ROW_VIG = 278; // hàng thanh khóa Vigenère
const AXIS_Y = 348;
const CELL = 30;
const DOUBLING = 8; // số ô nhân đôi trên dải đếm
const TICK_STEP = 10; // bước của vạch trục: 2^10, 2^20, ... — lời giảng lấy đúng số này
const NOTE_Y = 608;

// Gói tin bay giữa hai đầu thanh vòng ra bên phải thay vì cắt thẳng qua dải nhãn ở giữa:
// mỗi gói có một bề rộng vòng riêng nên đường bay của chúng không bao giờ trùng nhau.
const BOW = { far: 430, near: 140 };

const N = (v) => Number(v);
const fmt1 = (v) => v.toFixed(1).replace(".", ",");
const clampInt = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(v) || lo)));
const xAt = (b) => AXIS.x0 + (Math.max(0, Math.min(AXIS.bits, b)) / AXIS.bits) * (AXIS.x1 - AXIS.x0);

// Đổi BigInt sang dạng "1,8×10^19" lấy thẳng từ chuỗi chữ số, không qua số thực dấu phẩy động.
function sci(v) {
  const s = String(v);
  if (s.length <= 5) return Number(v).toLocaleString("vi-VN");
  let exp = s.length - 1;
  let m = Number(s.slice(0, 2)); // 10..99
  if (Number(s[2]) >= 5) m += 1; // tròn digit thứ ba, có thể đẩy 9,9 lên 10
  if (m >= 100) { m = 10; exp += 1; }
  return `${Math.floor(m / 10)},${m % 10}×10^${exp}`;
}

function fmtRatio(r) {
  if (!Number.isFinite(r)) return "lớn hơn mọi con số đếm nổi";
  if (r >= 1e12) return r.toExponential(1).replace(".", ",");
  return Math.round(r).toLocaleString("vi-VN");
}

// Khóa chữ minh hoạ suy ra từ trạng thái, không gõ tay ký tự nào.
const keyWord = (n, k) =>
  Array.from({ length: k }, (_, i) => ALPHA[(n * 7 + i * 5 + 3) % ALPHA.length]);

// Một chỗ duy nhất quyết định "đạt sàn": cả hai phía phải trụ quá SAFE_FLOOR_SECONDS.
function clearsFloor(checkPass, symSec, vigSec) {
  return checkPass && symSec >= SAFE_FLOOR_SECONDS && vigSec >= SAFE_FLOOR_SECONDS;
}

// ---------------------------------------------------------------- mô hình
function stateOf(s) {
  const n = clampInt(s.n, N_BITS_MIN, N_BITS_MAX);
  const k = clampInt(s.k, K_MIN, K_MAX);
  const exp = clampInt(s.speed, SPEED_MIN, SPEED_MAX);
  const cosmos = Boolean(s.cosmos);

  const opsPerSec = 10 ** exp;
  const symSpace = 2n ** BigInt(n); // mỗi bit thêm một câu hỏi 0 hay 1
  const vigSpace = ALPHA_LEN ** BigInt(k); // mỗi chữ cái thêm 26 nhánh

  const symSec = bruteSeconds(symSpace, opsPerSec);
  const vigSec = bruteSeconds(vigSpace, opsPerSec);
  const ratio = symSec / vigSec;

  const vigBits = Math.floor(Math.log2(Number(vigSpace))); // "số bit an toàn" của khóa chữ
  const vigBitsRoute2 = k * LOG2_26; // đường thứ hai: cộng dồn từng chữ cái
  const checkPass =
    Math.abs(vigBitsRoute2 - Math.log2(Number(vigSpace))) < 0.5 &&
    bits(vigSpace) - 1 === vigBits &&
    bits(symSpace) - 1 === n;

  const symBytes = Math.ceil(n / 8);
  const vigBytes = k; // một chữ cái vẫn chiếm một byte, dù chỉ có 26 giá trị
  const lettersForN = Math.ceil(n / LOG2_26); // bao nhiêu chữ cái mới đuổi kịp n bit
  const byteGain = 8 - LOG2_26; // một byte mua nhiều hơn một chữ cái bao nhiêu bit

  const symPast = symSec >= AGE_OF_UNIVERSE_SECONDS;
  const vigPast = vigSec >= AGE_OF_UNIVERSE_SECONDS;
  // Ngưỡng bit để trụ tới tuổi vũ trụ / tới sàn thế kỷ — cả hai dịch theo tốc độ máy.
  const universeBits = Math.log2(AGE_OF_UNIVERSE_SECONDS * opsPerSec);
  const floorBits = Math.log2(SAFE_FLOOR_SECONDS * opsPerSec);
  const symGap = Math.max(0, Math.ceil(universeBits - n));
  const vigGap = Math.max(0, Math.ceil(universeBits - vigBits));

  const weak = vigBits <= n ? "khóa chữ" : "khóa đối xứng";
  const weakBits = Math.min(n, vigBits);

  return {
    n, k, exp, cosmos, opsPerSec,
    symSpace, vigSpace, extraSpace: symSpace * 2n, symSec, vigSec, ratio,
    symHuman: humanSeconds(symSec), vigHuman: humanSeconds(vigSec),
    vigBits, vigBitsRoute2, checkPass,
    symBytes, vigBytes, lettersForN, byteGain,
    symPast, vigPast, universeBits, floorBits, symGap, vigGap,
    weak, weakBits, verdict: clearsFloor(checkPass, symSec, vigSec),
    marks: MARKS.map((m) => ({ ...m, bits: Math.log2(m.sec * opsPerSec) })),
    word: keyWord(n, k),
    perLetterBits: LOG2_26,
    perDexBits: 1 / BITS_PER_DEX,
  };
}

export const meta = {
  id: "do-dai-khoa",
  chapter: 2,
  title: "Độ dài khóa đổi lấy cái gì",
  sub: "Thêm một bit là gấp đôi số khóa — nhưng bit được mua bằng gì và cái giá nằm ở đâu",
  minutes: 8,
};

export const initialState = { n: 24, k: 5, speed: 9, cosmos: false };

export function controls(s) {
  return [
    { type: "range", id: "n", label: "Độ dài khóa đối xứng", min: N_BITS_MIN, max: N_BITS_MAX, step: 1, value: s.n, fmt: (v) => `${v} bit` },
    { type: "range", id: "k", label: "Độ dài khóa chữ (Vigenère)", min: K_MIN, max: K_MAX, step: 1, value: s.k, fmt: (v) => `${v} ký tự` },
    { type: "range", id: "speed", label: "Tốc độ máy của Eve", min: SPEED_MIN, max: SPEED_MAX, step: 1, value: s.speed, fmt: (v) => `10^${v} phép/giây` },
    { type: "toggle", id: "cosmos", label: "So với tuổi vũ trụ", value: s.cosmos },
  ];
}

export const steps = [
  {
    id: "mot-bit",
    kicker: "Một bit",
    title: "Thêm một bit thì điều gì tăng gấp đôi",
    body: (st) =>
      `Khóa ${N(st.n)} bit là ${N(st.n)} câu hỏi "bit này là 0 hay 1", nên số khóa có thể nhiều đúng bằng 2^${N(st.n)} = ${sci(st.symSpace)}. Thêm một bit thì con số ấy nhân đôi chứ không cộng thêm một: ${sci(st.symSpace)} thành ${sci(st.extraSpace)}. Các bạn phải trả ${fmt1(st.perDexBits)} bit để làm kẻ tấn công chậm đi 10 lần — đó là toàn bộ tỉ giá của bài này.`,
  },
  {
    id: "thuc-log",
    kicker: "Thước đo",
    title: "Trục log: vì sao 4 bit và 64 bit nằm vừa một khung",
    body: (st) =>
      `Dải ô phía trên đếm 2^1, 2^2, ... tới 2^${DOUBLING}: mới sang bậc ${DOUBLING} đã ${sci(2n ** BigInt(DOUBLING))} khóa, nên kiểu đếm "vài nghìn" vỡ trận từ rất sớm. Các vạch ${[1, 2, 3].map((i) => `2^${i * TICK_STEP}`).join(", ")} … dưới đây do một vòng lặp sinh ra theo bậc của 2, mỗi vạch gấp vạch trước ${sci(2n ** BigInt(TICK_STEP))} lần. Nhờ thế thanh ${N(st.n)} bit và thanh ${N(N_BITS_MAX)} bit cách nhau đúng một khoảng dài bằng nhau trên hình.`,
  },
  {
    id: "keo-n",
    kicker: "Bên phía bit",
    title: "Kéo thanh trượt n, nhìn các mốc thời gian trôi qua đầu thanh",
    body: (st) =>
      `Thanh trên là khóa đối xứng ${N(st.n)} bit, tức ${sci(st.symSpace)} khả năng. Máy của Eve thử 10^${N(st.exp)} khóa mỗi giây nên vét cạn xong trong ${st.symHuman}. Kéo n lên từng bit một: đầu thanh chạy qua các vạch "giây / giờ / ngày / năm", và cả đám vạch nhảy sang vị trí mới ngay khi đổi tốc độ máy, vì vị trí của chúng là log của (số giây × tốc độ).`,
  },
  {
    id: "keo-k",
    kicker: "Bên phía chữ",
    title: "Mỗi chữ cái đội thêm 4,7 bit, không phải 8",
    body: (st) =>
      `Khóa Vigenère "${st.word.join("")}" có ${N(st.k)} chữ cái, mỗi chữ cái tự do chọn trong ${N(ALPHA_LEN)} ô nên đội thêm ${fmt1(st.perLetterBits)} bit. Cả khóa có ${sci(st.vigSpace)} khả năng, tương đương ${N(st.vigBits)} bit an toàn, phá hết trong ${st.vigHuman}. Lưới ô dưới đây là ${N(st.k)} bảng chữ chồng lệch nhau: chữ cái thứ hai không che giấu được gì, nó chỉ mở thêm ${N(ALPHA_LEN)} nhánh.`,
  },
  {
    id: "song-song",
    kicker: "Song song",
    title: "Hai loại khóa đặt trên cùng một thước",
    body: (st) =>
      `Cùng một tốc độ máy: khóa đối xứng ${N(st.n)} bit trụ được ${st.symHuman}, khóa chữ ${N(st.k)} ký tự trụ được ${st.vigHuman}, chênh nhau ${fmtRatio(st.ratio)} lần. Muốn khóa chữ đuổi kịp ${N(st.n)} bit thì phải dùng ${N(st.lettersForN)} chữ cái, mà thanh trượt chỉ tới ${N(K_MAX)}. Bảng ở đây là ${N(ALPHA_LEN)} chữ Latinh chứ không phải ${N(VI_ALPHA_LEN)} chữ tiếng Việt: dấu mũ và dấu thanh không phải lựa chọn độc lập khi tra bảng, cố đưa vào thì mỗi chữ cái cũng chỉ thêm ${fmt1(LOG2_29 - LOG2_26)} bit.`,
  },
  {
    id: "cai-gia",
    kicker: "Cái giá",
    title: "Bit khóa dài thêm thì khóa phải cất ở đâu",
    body: (st) =>
      `Đếm bằng số byte phải giữ: ${N(st.n)} bit chiếm ${N(st.symBytes)} byte, còn ${N(st.k)} chữ cái chiếm ${N(st.vigBytes)} byte dù mỗi chữ cái chỉ mang ${fmt1(st.perLetterBits)} bit. Một byte mua được 8 bit, nhiều hơn một chữ cái ${fmt1(st.byteGain)} bit — đó là chỗ đánh đổi thật, không ai cho không độ dài. Khóa còn phải gõ, phải nhớ, phải nằm trong một tệp nào đó, và một tấm ảnh màn hình lấy được nó nhanh hơn mọi cuộc vét cạn.`,
  },
  {
    id: "ket-luan",
    kicker: "Kết luận",
    title: "Độ dài khóa chỉ có nghĩa khi đặt cạnh tốc độ kẻ tấn công",
    body: (st) =>
      `Ở 10^${N(st.exp)} phép/giây, mốc "vượt tuổi vũ trụ" nằm tại ${Math.round(N(st.universeBits))} bit; khóa ${N(st.n)} bit hiện tại ${st.symPast ? "đã vượt mốc đó" : `còn thiếu ${N(st.symGap)} bit nữa`}. Mắt xích yếu của bộ đôi là bên ${st.weak} với ${N(st.weakBits)} bit an toàn, trong khi sàn ${SAFE_FLOOR_YEARS} năm ở tốc độ này đòi ${Math.round(N(st.floorBits))} bit. ${st.cosmos
        ? `Vạch đỏ đang bật: khóa chữ ${N(st.k)} ký tự ${st.vigPast ? "vượt" : "chưa vượt"} tuổi vũ trụ, thiếu ${N(st.vigGap)} bit.`
        : `Bật "So với tuổi vũ trụ" để thấy vạch mốc dịch theo tốc độ máy: khóa ${N(N_BITS_MAX)} bit ở 10^${SPEED_MIN} phép/giây trụ ${humanSeconds(bruteSeconds(2n ** BigInt(N_BITS_MAX), 10 ** SPEED_MIN))}, ở 10^${SPEED_MAX} chỉ còn ${humanSeconds(bruteSeconds(2n ** BigInt(N_BITS_MAX), 10 ** SPEED_MAX))}.`}`,
  },
];

// ---------------------------------------------------------------- vẽ
export function create(host) {
  const { stage } = host;
  let s = { ...initialState };
  let step = 0;
  let cancels = [];
  let timers = [];
  let tickNodes = [];
  let markNodes = [];
  let animating = false; // render(false) thì không được để lại node ẩn

  const flush = () => {
    for (const c of cancels) c.cancel();
    cancels = [];
    for (const h of timers) clearTimeout(h);
    timers = [];
  };
  const later = (fn, ms) => {
    const h = setTimeout(() => { timers = timers.filter((x) => x !== h); fn(); }, ms);
    timers.push(h);
    return h;
  };
  const stagger = (nodes, every) => {
    // Vẽ tĩnh (animate = false) hoặc reduced-motion: dựng thẳng trạng thái cuối. Nếu không,
    // lời hẹn bên dưới bị flush() hủy và cả đám ô nằm lại ở opacity 0 — hình rỗng.
    if (!animating || reducedMotion()) return;
    nodes.forEach((node, i) => {
      node.setAttribute("opacity", "0");
      later(() => fade(node, { from: 0, to: 1, dur: 360 }), i * every);
    });
  };

  const layer = {};

  function build() {
    clear(stage);
    stage.setAttribute("viewBox", `0 0 ${W} ${H}`);
    stage.setAttribute("role", "img");

    layer.grid = el("g", { class: "l-grid" });
    layer.bars = el("g", { class: "l-bars" });
    layer.detail = el("g", { class: "l-detail" });
    layer.play = el("g", { class: "l-play" });
    layer.note = el("g", { class: "l-note" });
    stage.append(layer.grid, layer.bars, layer.detail, layer.play, layer.note);

    drawAxis();
  }

  // Trục log: các vạch 2^0, 2^10, 2^20 … sinh bằng vòng lặp theo bậc của 2, không gõ tay vị trí.
  // Hai caption dồn hết về đầu mũi tên bên phải, áp vào đúng dãy số chúng dán nhãn, nên không
  // còn chiếm chỗ của chữ số "80" hay của dòng mô tả lưới bảng chữ ở bước sau.
  function drawAxis() {
    clear(layer.grid);
    tickNodes = [];
    layer.grid.append(
      el("line", {
        x1: AXIS.x0, y1: AXIS_Y, x2: AXIS.x1 + 14, y2: AXIS_Y,
        style: "stroke:var(--ink-2);stroke-width:1.5",
      }),
      el("path", { d: `M${AXIS.x1 + 14} ${AXIS_Y} l-10 -5 l0 10 z`, style: "fill:var(--ink-2)" }),
      text("số khóa, theo bậc của 2", { x: AXIS.x1 + 14, y: AXIS_Y + 40, "text-anchor": "end", class: "cap" }),
      text("bit an toàn", { x: AXIS.x1 + 14, y: AXIS_Y - 36, "text-anchor": "end", class: "cap" }),
    );
    for (let b = 0; b <= AXIS.bits; b += TICK_STEP) {
      const x = xAt(b);
      const major = b > 0;
      const node = el("line", {
        x1: x, y1: ROW_SYM - 88, x2: x, y2: AXIS_Y,
        style: major ? "stroke:var(--rule);stroke-width:1.5" : "stroke:var(--rule);stroke-width:1",
      });
      layer.grid.appendChild(node);
      tickNodes.push({ node, b: Math.max(1, b) });
      if (!major) continue;
      layer.grid.append(
        text(`2^${b}`, { x, y: AXIS_Y + 22, "text-anchor": "middle", class: "tick-label" }),
        text(`${b}`, { x, y: AXIS_Y - 12, "text-anchor": "middle", class: "cap" }),
      );
    }
  }

  // Bước mở đầu: liệt kê hết khóa 1..4 bit, đếm bằng số ô chứ không kể suông.
  function drawKeyList(st) {
    const bitsShown = Math.min(st.n, 4);
    const count = 2 ** bitsShown;
    const cells = [];
    for (let i = 0; i < count; i += 1) {
      const x = 110 + (i % 4) * 88;
      const y = 146 + Math.floor(i / 4) * 30;
      const g = el("g", {});
      g.append(
        el("rect", {
          x, y, width: 82, height: 24, rx: 4,
          style: "fill:var(--panel);stroke:var(--rule);stroke-width:1.5",
        }),
        text(i.toString(2).padStart(bitsShown, "0"), {
          x: x + 41, y: y + 17, "text-anchor": "middle", class: "cap big",
        }),
      );
      cells.push(g);
      layer.detail.appendChild(g);
    }
    const chain = [];
    for (let i = 1; i <= 6; i += 1) {
      const v = 2n ** BigInt(i);
      const t = text(`sau ${i} bit: ${v.toString()} khóa`, {
        x: 500, y: 156 + (i - 1) * 26, "text-anchor": "start", class: "cap",
      });
      chain.push(t);
      layer.detail.appendChild(t);
    }
    layer.detail.append(
      text(`${N(st.n)} bit = ${sci(st.symSpace)} ô, không ai liệt kê xuể`, {
        x: 110, y: 320, "text-anchor": "start", class: "cap big",
      }),
    );
    if (bitsShown < st.n) {
      layer.detail.append(
        text(`hình vẽ ${N(bitsShown)} bit đầu, ${N(st.n - bitsShown)} bit sau vẫn nhân đôi`, {
          x: 500, y: 320, "text-anchor": "start", class: "cap",
        }),
      );
    }
    stagger([...cells, ...chain], 55);
  }

  // Dải ô đếm 2^1 … 2^8: chữ số phình to nhanh cỡ nào.
  function drawDoubling() {
    let g = 1n;
    const cells = [];
    for (let i = 1; i <= DOUBLING; i += 1) {
      g *= 2n;
      const x = 110 + (i - 1) * CELL;
      const cell = el("g", {});
      cell.append(
        el("rect", {
          x, y: 68, width: CELL - 4, height: 48, rx: 4,
          style: "fill:var(--panel);stroke:var(--rule);stroke-width:1.5",
        }),
        text(`2^${i}`, { x: x + (CELL - 4) / 2, y: 86, "text-anchor": "middle", class: "cap" }),
        text(sci(g), { x: x + (CELL - 4) / 2, y: 106, "text-anchor": "middle", class: "cap big" }),
      );
      cells.push(cell);
      layer.detail.appendChild(cell);
    }
    layer.detail.append(
      text("mỗi bit thêm một lần nhân đôi", { x: 110 + DOUBLING * CELL + 18, y: 88, "text-anchor": "start", class: "cap big" }),
      text(`sang ô thứ ${DOUBLING} đã là ${sci(2n ** BigInt(DOUBLING))} khóa`, {
        x: 110 + DOUBLING * CELL + 18, y: 108, "text-anchor": "start", class: "cap",
      }),
    );
    stagger(cells, 70);
  }

  // Lưới bảng chữ chồng lệch: mỗi hàng là một vị trí trong khóa Vigenère.
  function drawGrid(st) {
    const top = 402;
    const pitch = 15;
    const cw = 23;
    const rows = [];
    for (let j = 0; j < st.k; j += 1) {
      const y = top + j * pitch;
      const row = el("g", {});
      for (let r = 0; r < ALPHA.length; r += 1) {
        const on = ALPHA[r] === st.word[j];
        row.append(
          el("rect", {
            x: 200 + r * cw, y, width: cw - 2, height: pitch - 4, rx: 2,
            style: on ? "fill:var(--gold);stroke:var(--gold)" : "fill:var(--panel);stroke:var(--rule)",
          }),
        );
      }
      row.append(
        text(`chữ ${j + 1}`, { x: 192, y: y + 11, "text-anchor": "end", class: "cap" }),
        text(st.word[j], { x: 200 + ALPHA.length * cw + 12, y: y + 11, "text-anchor": "start", class: "cap big" }),
      );
      rows.push(row);
      layer.detail.appendChild(row);
    }
    layer.detail.append(
      text(`${N(st.k)} lần chọn tự do × ${N(ALPHA_LEN)} ô = ${sci(st.vigSpace)} khả năng = ${N(st.vigBits)} bit`, {
        x: 200, y: top - 12, "text-anchor": "start", class: "cap big",
      }),
    );
    stagger(rows, 60);
  }

  // Hai cột byte: cái giá thật của việc khóa dài thêm.
  function drawCost(st) {
    const y = 424;
    const cols = [
      { x: 110, count: st.symBytes, tone: "var(--alice)", gain: 8, title: "bit khóa dài thêm", note: `khóa đối xứng ${N(st.n)} bit` },
      { x: 460, count: st.vigBytes, tone: "var(--bob)", gain: st.perLetterBits, title: "khóa phải cất ở đâu", note: `khóa chữ ${N(st.k)} ký tự` },
    ];
    const groups = [];
    for (const c of cols) {
      const g = el("g", {});
      g.append(
        text(c.title, { x: c.x, y, "text-anchor": "start", class: "cap big" }),
        text(c.note, { x: c.x, y: y + 18, "text-anchor": "start", class: "cap" }),
      );
      for (let i = 0; i < c.count; i += 1) {
        g.append(
          el("rect", {
            x: c.x + i * CELL, y: y + 30, width: CELL - 4, height: 38, rx: 4,
            style: `fill:color-mix(in srgb, ${c.tone} 20%, var(--panel));stroke:${c.tone};stroke-width:1.5`,
          }),
          text(`+${fmt1(c.gain)}`, {
            x: c.x + i * CELL + (CELL - 4) / 2, y: y + 54, "text-anchor": "middle", class: "cap",
          }),
        );
      }
      g.append(
        text(`${N(c.count)} byte`, { x: c.x + c.count * CELL + 12, y: y + 54, "text-anchor": "start", class: "cap big" }),
      );
      groups.push(g);
      layer.detail.appendChild(g);
    }
    layer.detail.append(
      text(`đuổi kịp ${N(st.n)} bit cần ${N(st.lettersForN)} chữ cái · thanh trượt khóa chữ chỉ tới ${N(K_MAX)}`, {
        x: 110, y: y + 98, "text-anchor": "start", class: "cap",
      }),
      text(`một byte mua được ${N(8)} bit, một chữ cái mua được ${fmt1(st.perLetterBits)} bit`, {
        x: 110, y: y + 116, "text-anchor": "start", class: "cap",
      }),
    );
    stagger(groups, 200);
  }

  function bar(row, tone) {
    const g = el("g", {});
    const rect = el("rect", {
      x: AXIS.x0, y: row - 13, width: 2, height: 26, rx: 5,
      style: `fill:color-mix(in srgb, ${tone} 40%, var(--panel));stroke:${tone};stroke-width:1.5`,
    });
    const tip = el("circle", { cx: AXIS.x0, cy: row, r: 6, style: `fill:${tone}` });
    const lab1 = text("", { x: AXIS.x0, y: row - 24, "text-anchor": "end", class: "cap big" });
    const lab2 = text("", { x: AXIS.x0, y: row + 36, "text-anchor": "end", class: "cap" });
    g.append(rect, tip, lab1, lab2);
    layer.bars.appendChild(g);
    return { rect, tip, lab1, lab2, row };
  }

  // Đầu thanh sát mép trái thì nhãn quay sang neo đầu, nếu không chữ tràn ra ngoài khung.
  function placeTip(node, x, line1, line2) {
    const anchor = x >= 210 ? "end" : "start";
    const ox = anchor === "end" ? x - 2 : x + 12;
    for (const t of [node.lab1, node.lab2]) t.setAttribute("text-anchor", anchor);
    node.lab1.setAttribute("x", ox);
    node.lab2.setAttribute("x", ox);
    node.lab1.textContent = line1;
    node.lab2.textContent = line2;
  }

  function setBar(node, b, line1, line2, animated) {
    const x = xAt(b);
    node.tip.setAttribute("cx", x);
    placeTip(node, x, line1, line2);
    node.rect.setAttribute("width", Math.max(2, x - AXIS.x0));
    if (!animated) return;
    // Thanh mọc từ gốc tới vị trí hiện tại theo thước log: chuyển động chính của bài.
    cancels.push(tween({
      from: 0, to: b, dur: reducedMotion() ? 0 : 640, ease: easeOut,
      step: (v) => {
        const px = xAt(v);
        node.rect.setAttribute("width", Math.max(2, px - AXIS.x0));
        node.tip.setAttribute("cx", px);
      },
    }));
  }

  function drawMarks(st) {
    markNodes = [];
    for (const m of st.marks) {
      if (m.label === "tuổi vũ trụ" && !st.cosmos) continue;
      const universe = m.label === "tuổi vũ trụ";
      const x = xAt(m.bits);
      const past = universe ? st.symPast : st.symSec >= m.sec;
      const colour = universe ? "var(--eve)" : past ? "var(--gold)" : "var(--rule)";
      // Nhãn mốc ở sát mép phải thì kéo vào trong, nếu không chữ tràn khỏi khung.
      const lx = Math.min(912 - m.label.length * 3.6, Math.max(48 + m.label.length * 3.6, x));
      const node = el("g", {});
      node.append(
        el("line", {
          x1: x, y1: ROW_SYM - 44, x2: x, y2: AXIS_Y - 6,
          style: `stroke:${colour};stroke-width:${universe ? 2.5 : 1.5};stroke-dasharray:${universe ? "7 4" : "2 5"}`,
        }),
        text(m.label, {
          x: lx, y: ROW_SYM - 52, "text-anchor": "middle", class: "cap",
          style: universe ? "fill:var(--eve)" : null,
        }),
      );
      markNodes.push({ node, b: m.bits });
      layer.play.appendChild(node);
      if (universe && x >= AXIS.x1 - 1) {
        layer.play.append(
          text(`mốc này ngoài thước: ${Math.round(N(st.universeBits))} bit`, {
            x: AXIS.x1, y: ROW_SYM - 68, "text-anchor": "end", class: "cap", style: "fill:var(--eve)",
          }),
        );
      }
    }
  }

  // tween của thư viện chỉ gọi callback kết thúc ở nhánh reduced-motion, còn khi chạy
  // thật thì lời hẹn đó không bao giờ bật. Vì vậy mọi việc khép hình đều đi bằng
  // `later` và `once`: chạy đúng một lần, dù thư viện có sửa sau này cũng không gấp đôi.
  const once = (fn) => {
    let ran = false;
    return () => { if (ran) return; ran = true; fn(); };
  };

  // Vệt quét từ gốc tới đầu thanh: vạch trục và mốc thời gian sáng dần khi vệt đi qua.
  function sweepTo(b) {
    const line = el("line", {
      x1: xAt(0), y1: ROW_SYM - 46, x2: xAt(0), y2: AXIS_Y - 4,
      style: "stroke:var(--gold);stroke-width:2",
    });
    const dot = el("circle", { cx: xAt(0), cy: ROW_SYM - 46, r: 5, style: "fill:var(--gold)" });
    layer.play.append(line, dot);
    for (const t of tickNodes) t.node.setAttribute("opacity", "0.28");
    for (const m of markNodes) m.node.setAttribute("opacity", "0.28");
    const finish = once(() => {
      for (const t of tickNodes) t.node.setAttribute("opacity", "1");
      for (const m of markNodes) m.node.setAttribute("opacity", "1");
      fade(line, { from: 1, to: 0, dur: 300 });
      fade(dot, { from: 1, to: 0, dur: 300 });
      later(() => { line.remove(); dot.remove(); }, 420); // đừng để lại vệt vô hình trong lớp vẽ
    });
    cancels.push(tween({
      from: 0, to: b, dur: reducedMotion() ? 0 : 780, ease: easeInOut,
      step: (v) => {
        const x = xAt(v);
        line.setAttribute("x1", x);
        line.setAttribute("x2", x);
        dot.setAttribute("cx", x);
        for (const t of tickNodes) t.node.setAttribute("opacity", v >= t.b ? "1" : "0.28");
        for (const m of markNodes) m.node.setAttribute("opacity", v >= m.b ? "1" : "0.28");
        if (v >= b) finish();
      },
      done: finish,
    }));
    later(finish, 900);
  }

  // Gói tin bay giữa hai đầu thanh theo cung tròn. `bow` đẩy điểm điều khiển NGANG sang
  // phải: nhãn của thanh neo phía trái đầu thanh nên một cú nhảy thẳng đứng (hoặc vòng
  // sang trái) sẽ cưỡi lên nhãn, nhất là khi hai khóa gần bằng nhau và hai đầu trùng cột.
  function fly(fromX, fromY, toX, toY, label, bow, tone) {
    const w = Math.max(70, 22 + label.length * 8);
    const half = w / 2;
    // Kẹp điểm đầu/cuối vào trong vùng chữ an toàn để gói không tràn ra mép khung.
    const x0 = Math.min(Math.max(fromX, 40 + half), 920 - half);
    const x1 = Math.min(Math.max(toX, 40 + half), 920 - half);
    const cx = Math.min((x0 + x1) / 2 + bow, 920 - half);
    const cy = (fromY + toY) / 2;
    // Transform phải có TRƯỚC khi node vào cây SVG: nếu không, frame đầu tiên dựng gói ở
    // gốc tọa độ, hai gói cùng mọc tại một điểm nên đè nhau và tràn khỏi mép trên trái.
    const g = el("g", { class: `packet ${tone}`, transform: `translate(${x0} ${fromY})` });
    g.append(
      el("rect", { x: -half, y: -13, width: w, height: 26, rx: 13 }),
      text(label, { y: 5, "text-anchor": "middle", class: "packet-label" }),
    );
    layer.play.appendChild(g);
    const away = once(() => fade(g, { from: 1, to: 0, dur: 280 }));
    cancels.push(tween({
      from: 0, to: 1, dur: reducedMotion() ? 0 : 880, ease: easeInOut,
      step: (t) => {
        const a = 1 - t;
        const x = a * a * x0 + 2 * a * t * cx + t * t * x1;
        const y = a * a * fromY + 2 * a * t * cy + t * t * toY;
        g.setAttribute("transform", `translate(${x} ${y})`);
        if (t >= 1) away();
      },
      done: away,
    }));
    later(away, 900);
    later(() => g.remove(), 1250);
  }

  // Khoảng còn thiếu giữa đầu thanh và vạch tuổi vũ trụ, đo bằng chính hai vị trí trên trục.
  function drawGap(st) {
    if (!st.cosmos || st.symPast) return;
    const x1 = xAt(st.n);
    const x2 = xAt(st.universeBits);
    if (x2 - x1 < 26) return;
    const g = el("g", {});
    const mid = (x1 + x2) / 2;
    g.append(
      el("rect", {
        x: x1, y: ROW_SYM - 14, width: x2 - x1, height: 28, rx: 6,
        style: "fill:color-mix(in srgb, var(--eve) 14%, transparent);stroke:var(--eve);stroke-width:1;stroke-dasharray:4 4",
      }),
      text(`còn ${N(st.symGap)} bit nữa`, { x: mid, y: ROW_SYM + 40, "text-anchor": "middle", class: "cap", style: "fill:var(--eve)" }),
    );
    layer.play.appendChild(g);
    if (animating) fade(g, { from: 0, to: 1, dur: 420, delay: 300 }); // bản tĩnh: hiện ngay, đừng chờ hẹn giờ
  }

  // Chữ SVG không tự xuống dòng: ngắt theo từ để câu dài vẫn nằm trong khung vẽ.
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
    const lines = wrapWords(str, 84);
    const t = el("text", { x: W / 2, y: NOTE_Y, "text-anchor": "middle", class: warn ? "note warn" : "note" });
    lines.forEach((ln, i) => t.appendChild(el("tspan", { x: W / 2, dy: i === 0 ? 0 : 20 }, ln)));
    layer.note.appendChild(t);
    if (animating) fade(t, { dur: 260 }); // bản vẽ tĩnh phải hiện đủ chữ ngay, không chờ hẹn giờ
    if (sub) {
      layer.note.append(
        text(sub, { x: W / 2, y: NOTE_Y + lines.length * 20 + 8, "text-anchor": "middle", class: "note sub" }),
      );
    }
  }

  function render(animate = true) {
    flush();
    clear(layer.bars);
    clear(layer.detail);
    clear(layer.play);
    clear(layer.note);
    const st = stateOf(s);
    const run = animate && !reducedMotion();
    animating = run;
    const showBars = step >= 2;

    let symBar = null;
    let vigBar = null;
    if (showBars) {
      symBar = bar(ROW_SYM, "var(--alice)");
      if (step >= 3) vigBar = bar(ROW_VIG, "var(--bob)");
    }

    if (step === 0) drawKeyList(st);
    if (step === 1) drawDoubling();
    if (step === 3) drawGrid(st);
    if (step >= 5) drawCost(st);
    if (showBars) drawMarks(st);

    if (symBar) setBar(symBar, st.n, `đối xứng 2^${N(st.n)} · ${sci(st.symSpace)}`, st.symHuman, run);
    if (vigBar) setBar(vigBar, st.vigBits, `chữ cái ${N(ALPHA_LEN)}^${N(st.k)} · ${sci(st.vigSpace)}`, st.vigHuman, run);

    stage.setAttribute("aria-label", ariaFor(st));

    if (run) {
      if (showBars) later(() => sweepTo(st.n), 200);
      if (step === 4 && symBar && vigBar) {
        // Hai gói có chung đúng hai điểm đậu (đầu hai thanh) nên không làn ngang nào tách
        // được chúng ở đầu quỹ đạo: cho chạy tuần tự, gói sau đợi gói trước mờ hẳn và bị gỡ
        // (880 bay + 900 hẹn gom + 280 mờ) rồi mới cất cánh.
        later(() => fly(xAt(st.n), ROW_SYM, xAt(st.vigBits), ROW_VIG, `gấp ${fmtRatio(st.ratio)} lần`, 190, "alice"), 440);
        later(() => fly(xAt(st.vigBits), ROW_VIG, xAt(st.n), ROW_SYM, `${N(st.vigBits)} bit`, 430, "bob"), 1750);
      }
      if (step === 6) later(() => drawGap(st), 320);
    }
    if (step === 6 && !run) drawGap(st); // không diễn hoạ thì vẫn phải thấy khoảng thiếu

    if (step === 0) {
      note(`2^${N(st.n)} = ${sci(st.symSpace)} khóa · thêm 1 bit nữa = ${sci(st.extraSpace)} khóa`);
    } else if (step === 1) {
      note(
        `hai vạch liền nhau gấp ${sci(2n ** BigInt(TICK_STEP))} lần · ${N(st.n)} bit = ${sci(st.symSpace)}`,
        { sub: `muốn chậm đi 10 lần thì trả ${fmt1(st.perDexBits)} bit` },
      );
    } else if (step === 2) {
      note(
        `máy 10^${N(st.exp)} phép/giây · ${sci(st.symSpace)} khóa bị thử hết trong ${st.symHuman}`,
        { sub: `mốc tuổi vũ trụ nằm ở ${Math.round(N(st.universeBits))} bit, thanh này mới ${N(st.n)} bit` },
      );
    } else if (step === 3) {
      note(
        `${N(st.k)} chữ cái × ${N(ALPHA_LEN)} ô = ${sci(st.vigSpace)} = ${N(st.vigBits)} bit · phá trong ${st.vigHuman}`,
        { sub: `mỗi chữ cái thêm ${fmt1(st.perLetterBits)} bit chứ không phải 8 bit` },
      );
    } else if (step === 4) {
      note(
        `đối xứng ${N(st.n)} bit: ${st.symHuman} · khóa chữ ${N(st.k)} ký tự: ${st.vigHuman}`,
        { sub: `chênh ${fmtRatio(st.ratio)} lần; khóa chữ cần ${N(st.lettersForN)} ký tự mới đuổi kịp` },
      );
    } else if (step === 5) {
      note(
        `bit khóa dài thêm: ${N(st.symBytes)} byte · khóa phải cất ở đâu: ${N(st.vigBytes)} byte`,
        { sub: `một byte mua 8 bit, một chữ cái mua ${fmt1(st.perLetterBits)} bit` },
      );
    } else if (step === 6) {
      note(
        st.symPast
          ? `${N(st.n)} bit trụ ${st.symHuman}: vượt mốc tuổi vũ trụ ở tốc độ này`
          : `${N(st.n)} bit trụ ${st.symHuman}: còn thiếu ${N(st.symGap)} bit nữa mới tới tuổi vũ trụ`,
        {
          warn: !st.verdict,
          sub: `sàn ${SAFE_FLOOR_YEARS} năm ở tốc độ này là ${Math.round(N(st.floorBits))} bit · mắt xích yếu: bên ${st.weak} ${N(st.weakBits)} bit`,
        },
      );
    }
    return st;
  }

  function ariaFor(st) {
    // Dải mốc đọc ra từ đúng vòng lặp sinh vạch trục, không gõ tay.
    const ticks = [];
    for (let b = TICK_STEP; b <= AXIS.bits; b += TICK_STEP) ticks.push(`2^${b}`);
    const axis = `Trục ngang đo theo bậc của 2: ${ticks.join(", ")}.`;
    if (step === 0) {
      return `Danh sách toàn bộ khóa ${Math.min(N(st.n), 4)} bit, mỗi khóa một ô nhị phân. Khóa ${N(st.n)} bit có 2^${N(st.n)} = ${sci(st.symSpace)} khả năng. ${axis}`;
    }
    if (step === 1) {
      return `Dải ${DOUBLING} ô đếm 2 mũ 1 tới 2 mũ ${DOUBLING}, ô cuối là ${sci(2n ** BigInt(DOUBLING))} khóa. ${axis}`;
    }
    if (step === 3) {
      return `${N(st.k)} hàng ô, mỗi hàng ${N(ALPHA_LEN)} ô đại diện một bảng chữ chồng lệch, ô được chọn tô màu vàng. Khóa "${st.word.join("")}" tương đương ${N(st.vigBits)} bit. ${axis}`;
    }
    if (step >= 5) {
      return `${axis} Hai cột ô byte: ${N(st.symBytes)} byte cho khóa đối xứng ${N(st.n)} bit và ${N(st.vigBytes)} byte cho khóa chữ ${N(st.k)} ký tự.`;
    }
    const uni = st.cosmos
      ? ` Vạch đỏ tuổi vũ trụ ở ${Math.round(N(st.universeBits))} bit, khóa đối xứng còn thiếu ${N(st.symGap)} bit.`
      : "";
    return `${axis} Thanh khóa đối xứng ${N(st.n)} bit tương ứng ${sci(st.symSpace)} khả năng, phá hết trong ${st.symHuman}. Thanh khóa chữ ${N(st.k)} ký tự tương đương ${N(st.vigBits)} bit, phá hết trong ${st.vigHuman}. Chênh nhau ${fmtRatio(st.ratio)} lần.${uni}`;
  }

  function telemetry() {
    const st = stateOf(s);
    return [
      { k: "n — bit khóa đối xứng", v: N(st.n) },
      { k: "k — chữ cái khóa Vigenère", v: N(st.k) },
      { k: "tốc độ máy của Eve", v: `10^${N(st.exp)}/giây` },
      { k: "không gian khóa đối xứng", v: `2^${N(st.n)} = ${sci(st.symSpace)}`, tone: "alice" },
      { k: "không gian khóa Vigenère", v: `${N(ALPHA_LEN)}^${N(st.k)} = ${sci(st.vigSpace)}`, tone: "bob" },
      { k: "vét cạn khóa đối xứng", v: st.symHuman, tone: st.symSec >= SAFE_FLOOR_SECONDS ? "ok" : "bad" },
      { k: "vét cạn khóa Vigenère", v: st.vigHuman, tone: st.vigSec >= SAFE_FLOOR_SECONDS ? "ok" : "bad" },
      {
        k: "so với tuổi vũ trụ",
        v: st.symPast ? "khóa đối xứng vượt mốc" : `thiếu ${N(st.symGap)} bit (đối xứng) · ${N(st.vigGap)} bit (chữ)`,
        tone: st.symPast && st.vigPast ? "ok" : "bad",
      },
      { k: "bit an toàn của khóa chữ", v: `${N(st.vigBits)} bit` },
      { k: "byte khóa phải cất", v: `${N(st.symBytes)} / ${N(st.vigBytes)}` },
      {
        k: "kiểm tra mô hình",
        v: st.checkPass ? `${N(st.vigBits)} bit ~ ${fmt1(st.vigBitsRoute2)}` : "mâu thuẫn",
        tone: st.checkPass ? "ok" : "bad",
      },
      {
        k: "kết luận",
        v: st.verdict
          ? `cả hai trên sàn ${SAFE_FLOOR_YEARS} năm`
          : `mắt xích yếu: bên ${st.weak} ${N(st.weakBits)} bit`,
        tone: st.verdict ? "ok" : "bad",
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
    get derived() { return stateOf(s); },
    telemetry,
    render,
    step: () => step,
    destroy() { flush(); clear(stage); },
  };
}
