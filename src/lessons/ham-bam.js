// Bài: Hàm băm — từ đoạn văn tới dấu vân tay.
// Mô hình sinh số nằm trọn trong tệp này: FNV-1a 32 bit tự viết, không gọi mạng, không thư viện.
// Hằng số gõ tay duy nhất là mặt nạ MASK; chiều rộng 32 bit, số ô hex, mặt nạ gom ô và các
// ngưỡng sinh nhật đều dẫn xuất từ nó. Lời giảng lẫn bảng số liệu chỉ đọc từ stateOf().

import { el, text, tween, fade, clear, easeOut, easeInOut, reducedMotion } from "../lib/stage.js";
import { bits, bruteSeconds, humanSeconds } from "../lib/modmath.js";

// ------------------------------------------------------------------ mặt nạ và hằng số
const MASK = 0xFFFFFFFFn;              // FNV-1a dồn trạng thái vào đúng ô bit này
const WIDTH = Number(bits(MASK));      // 32 — đếm bit của mặt nạ, không gõ tay
const HEXW = WIDTH / 4;                // 8 chữ số hex
const SPACE = MASK + 1n;               // 2^32 giá trị đầu ra
const FNV_PRIME = 0x01000193n;
const FNV_OFFSET = 0x811c9dc5n;
const LETTERS = "abcdefghijklmnopqrstuvwxyz";
// Trần cứng cho vòng tìm xung đột: bấm nút phải xong trong vài giây, tab không được đơ.
const TRIES_MIN = 100;
const TRIES_CAP = 20000;
const TRIES_STEP = 100;
// Vòng vét cạn băm chuỗi "0", "1", ... rồi gom ô theo bit thấp. Giữ nguyên cả 32 bit thì
// trong trần 20.000 phép gần như không bao giờ đụng nhau và bức vẽ đứng im — nên gom ô thật,
// đếm cả xung đột trên đủ 32 bit làm đối chứng, và nói thẳng điều đó trong lời giảng.
const HUNT_BITS = WIDTH / 2;           // 16
const HUNT_HEXW = HUNT_BITS / 4;       // 4
// Phép dịch Bitwise trong JS chỉ rộng 32 bit: mặt nạ phải dựng bằng luỹ thừa.
const HUNT_MASK = 2 ** HUNT_BITS - 1;
const HUNT_SPACE = 2n ** BigInt(HUNT_BITS);
const BUCKETS_SHOWN = 8;               // số ô trùng vẽ trên hình
const DOTS_PER_BUCKET = 8;             // số chấm mỗi ô, vượt thì ghi thêm "x N"
const PAIR_CAP = 12;
const REPEAT = 4;                      // bản dài = thông điệp lặp lại REPEAT lần
const REAL_BITS = 256;                 // cỡ dấu vân tay thật (SHA-256) để đối chiếu
const OPS_PER_SEC = 1e9;               // tốc độ giả định cho ước lượng thời gian

const W = 960;
const H = 700;
const NOTE_Y = 584;                    // 4 dòng note + 1 dòng sub vẫn dưới mép 660
const NOTE_MAX = 4;
const STRIP = { x: 60, y: 88, w: 20, h: 22, gap: 3 };
const MUT_Y = 142;
const FUN = { left: 120, right: 840, rim: 186, throat: 300, lip: 322, t0: 452, t1: 508 };
const DIG = { x0: 242, y: 346, w: 56, h: 44, pitch: 60 };
const BIT = { y: 398, size: 12, pitch: 14, off: 1 };
const BAR = { x: 60, y: 452, w: 400, h: 18 };
const GRID = { x: 500, y: 452, w: 96, h: 46, px: 102, py: 52, cols: 4 };
const MAP = { x: 300, y: 442, w: 600, h: 112 };
const PANEL_ROW = 40;

// ------------------------------------------------------------------ màu vẽ
// CSS var chỉ đọc được trong thuộc tính style, không đọc được trong fill=...
const CELL_IDLE = "fill:var(--panel);stroke:var(--rule);stroke-width:1.5";
const CELL_HOT = "fill:var(--eve);stroke:var(--eve);stroke-width:1.5";
const TXT_IDLE = "font-size:15px;font-weight:700;fill:var(--ink)";
const TXT_HOT = "font-size:15px;font-weight:700;fill:var(--panel)";
const BIT_ONE = "fill:var(--ink);stroke:var(--ink);stroke-width:1";
const BIT_ZERO = "fill:var(--panel);stroke:var(--rule);stroke-width:1";
const BLOCK = "fill:var(--panel);stroke:var(--rule);stroke-width:1";
const BLOCK_MARK = "fill:var(--eve);stroke:var(--eve);stroke-width:1.5";

// ------------------------------------------------------------------ sáu thông điệp hằng số
// Câu gốc không dấu; năm biến thể sau mỗi cái đổi đúng MỘT ký tự, ở năm vị trí khác nhau.
// Số ký tự khác được charDiff() đo lại, nên gõ nhầm sẽ hiện ra trên bảng số liệu.
const MESSAGES = [
  "ca phe nay dang nong lam",
  "Ca phe nay dang nong lam",
  "ca che nay dang nong lam",
  "ca phe nay dang mong lam",
  "ca phe nay dang nong lan",
  "ca phe nay dang nong-lam",
];

export const meta = {
  id: "ham-bam",
  chapter: 2,
  title: "Hàm băm: từ đoạn văn tới dấu vân tay",
  sub: "Nén một trang giấy về tám ô hex, xem một chữ cái gây tuyết lở, tự tay tìm xung đột",
  minutes: 8,
};

// ------------------------------------------------------------------ hàm băm tự viết
// Mỗi byte: trộn từng bit vào trạng thái rồi nhân với số nguyên tố FNV, mặt nạ chặn kết quả về 32 bit.
function utf8Bytes(str) {
  const out = [];
  for (const ch of String(str)) {
    const cp = ch.codePointAt(0);
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
  }
  return out;
}

// Trả về số nguyên không dấu trong đoạn [0, 2^32).
function fnv1a32(str) {
  let h = FNV_OFFSET;
  for (const b of utf8Bytes(str)) {
    h ^= BigInt(b);
    h = (h * FNV_PRIME) & MASK;
  }
  return Number(h);
}

// In đủ 8 chữ số hex: chữ số 0 dẫn đầu không được mất.
function hex8(n) {
  return n.toString(16).padStart(HEXW, "0");
}

function hexPad(n, w) {
  return n.toString(16).padStart(w, "0");
}

// Mảng bit của dấu vân tay, bit cao đứng trước — đọc thẳng sang chữ số hex tương ứng.
function digestBits(n) {
  const out = [];
  for (let i = WIDTH - 1; i >= 0; i -= 1) out.push((n >>> i) & 1);
  return out;
}

// Số bit khác nhau giữa hai dấu vân tay, đếm trên từng bit một.
function hamming(a, b) {
  const ba = digestBits(a);
  const bb = digestBits(b);
  let d = 0;
  for (let i = 0; i < WIDTH; i += 1) if (ba[i] !== bb[i]) d += 1;
  return d;
}

// Căn bậc hai nguyên bằng BigInt: ngưỡng sinh nhật căn của không gian, không gõ tay.
function isqrt(v) {
  if (v < 2n) return v;
  let x = v;
  let y = (x + 1n) / 2n;
  while (y < x) {
    x = y;
    y = (x + v / x) / 2n;
  }
  return x;
}

const TH_HUNT = isqrt(HUNT_SPACE);                 // 256
const TH_FULL = isqrt(SPACE);                      // 65.536
const TH_REAL = isqrt(2n ** BigInt(REAL_BITS));    // 2^128

// ------------------------------------------------------------------ định dạng
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || lo)));
const num = (v) => Number(v).toLocaleString("vi-VN");
const dec = (v, d = 2) => v.toFixed(d).replace(".", ",");
const pct = (r) => `${(r * 100).toFixed(1).replace(".", ",")} %`;
// Tự tách nhóm ba chữ số: mấy con số này vượt phạm vi an toàn của số thực nên chuỗi là chỗ dựa.
function groupBig(b) {
  return String(b).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}
// Dạng khoa học suy từ số chữ số của chính con số, dùng khi chuỗi digit dài hơn chỗ trên hình.
function sci(b) {
  const str = String(b);
  if (str.length <= 6) return num(Number(str));
  return `${str[0]},${str.slice(1, 2) || "0"} x 10^${str.length - 1}`;
}

// ------------------------------------------------------------------ biến thể thông điệp
// Đổi ký tự cuối sang ký tự in được lân cận: chắc chắn khác bản gốc, chắc chắn gõ lại được.
function flipLast(str) {
  const c = str.charCodeAt(str.length - 1);
  const nx = c % 2 ? c + 1 : c - 1;
  return str.slice(0, -1) + String.fromCharCode(nx >= 32 && nx <= 126 ? nx : 33);
}

// Danh sách vị trí khác nhau giữa hai chuỗi; [-1] nghĩa là độ dài đã khác.
function charDiff(a, b) {
  if (a.length !== b.length) return [-1];
  const out = [];
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) out.push(i);
  return out;
}

// Quét mọi cách thay một chữ cái thường ở một vị trí: thống lệ tuyết lở đo ra, không ước lệ.
function sweepAll(str) {
  const base = fnv1a32(str);
  let sum = 0;
  let cases = 0;
  let lo = WIDTH;
  let hi = 0;
  for (let i = 0; i < str.length; i += 1) {
    for (const ch of LETTERS) {
      if (ch === str[i]) continue;
      const d = hamming(base, fnv1a32(str.slice(0, i) + ch + str.slice(i + 1)));
      sum += d;
      cases += 1;
      if (d < lo) lo = d;
      if (d > hi) hi = d;
    }
  }
  return { avg: sum / Math.max(1, cases), cases, lo, hi };
}

// Chỉ quét vị trí cuối — đúng phép đổi mà bức vẽ đang diễn hoạ.
function sweepTail(str) {
  const base = fnv1a32(str);
  const i = str.length - 1;
  let sum = 0;
  let cases = 0;
  for (const ch of LETTERS) {
    if (ch === str[i]) continue;
    sum += hamming(base, fnv1a32(str.slice(0, i) + ch));
    cases += 1;
  }
  return { avg: sum / Math.max(1, cases), cases };
}

const longOf = (msg) => new Array(REPEAT).fill(msg).join(" ");

// Băm chỉ phụ thuộc chuỗi vào, nên nhớ lại theo chuỗi: kéo slider không tính lại từ đầu.
const memo = new Map();
function hashStats(msg) {
  let m = memo.get(msg);
  if (!m) {
    const digest = fnv1a32(msg);
    m = {
      digest,
      bits: digestBits(digest),
      bytes: utf8Bytes(msg).length,
      sweep: sweepAll(msg),
      tail: sweepTail(msg),
    };
    memo.set(msg, m);
  }
  return m;
}

// ------------------------------------------------------------------ vòng tìm xung đột
// Vòng băm chạy một lần rồi lưu dấu vết: mỗi phép ghi lại ô gom, có trúng không, ô nào chứa.
// Nhờ đó kéo slider số phép thử chỉ đọc tiền tố của dãy, không băm lại từ đầu.
const trail = [];                   // trail[i] = { key, hit, cell, a }
const collAt = [];                  // số xung đột (ô 16 bit) sau i+1 phép
const fullAt = [];                  // số xung đột trên đủ 32 bit sau i+1 phép
const maxAt = [];                   // ô đông nhất sau i+1 phép
const seen = new Map();             // ô gom -> { n: số lần rơi vào, first: phép đầu tiên }
const fullSeen = new Map();         // digest đầy đủ -> số lần rơi vào
const slotIdx = new Map();          // ô gom -> chỉ số ô được vẽ
const slots = [];                   // { key, first } — tối đa BUCKETS_SHOWN ô
let collisions = 0;
let fullCollisions = 0;
let maxHits = 1;

function growTrailTo(target) {
  while (trail.length < target) {
    const i = trail.length;
    const d = fnv1a32(String(i));
    const key = d & HUNT_MASK;
    const rec = seen.get(key);
    let hit = false;
    let cell = -1;
    let a = -1;
    if (rec === undefined) {
      seen.set(key, { n: 1, first: i });
    } else {
      rec.n += 1;
      hit = true;
      a = rec.first;
      collisions += 1;
      if (rec.n > maxHits) maxHits = rec.n;
      let si = slotIdx.get(key);
      if (si === undefined && slots.length < BUCKETS_SHOWN) {
        si = slots.length;
        slotIdx.set(key, si);
        slots.push({ key, first: rec.first });
      }
      if (si !== undefined) cell = si;
    }
    const fd = fullSeen.get(d);
    if (fd === undefined) fullSeen.set(d, 1);
    else {
      fullSeen.set(d, fd + 1);
      fullCollisions += 1;
    }
    trail.push({ key, hit, cell, a });
    collAt.push(collisions);
    fullAt.push(fullCollisions);
    maxAt.push(maxHits);
  }
}

// Số cặp trùng mong đợi nếu đầu ra trải đều trên 2^HUNT_BITS ô: n^2 / (2 * S), tính bằng BigInt.
function idealPairs(n) {
  return Number(BigInt(n) * BigInt(n) / (2n * HUNT_SPACE));
}

// Đọc lại trạng thái vòng lặp tại lúc đã chạy n phép: danh sách ô, cặp đầu, cặp đầu tiên.
function huntAt(n) {
  growTrailTo(n);
  const found = [];
  const map = new Map();
  const pairs = [];
  let firstAt = -1;
  for (let i = 0; i < n; i += 1) {
    const e = trail[i];
    if (!e.hit) continue;
    if (firstAt < 0) firstAt = i + 1;
    if (pairs.length < PAIR_CAP) pairs.push({ a: e.a, b: i, key: e.key });
    if (e.cell < 0) continue;
    let slot = map.get(e.cell);
    if (!slot) {
      slot = { key: e.key, n: 0, first: e.a };
      map.set(e.cell, slot);
      found[e.cell] = slot;
    }
    slot.n += 1;
  }
  const shownSlots = [];
  for (let c = 0; c < BUCKETS_SHOWN; c += 1) if (found[c]) shownSlots.push(found[c]);
  return {
    tried: n,
    collisions: collAt[n - 1],
    fullCollisions: fullAt[n - 1],
    maxHits: maxAt[n - 1],
    firstAt,
    slots: shownSlots,
    pairs,
  };
}

// ------------------------------------------------------------------ hợp đồng module
export const initialState = { msgIdx: 0, tries: 5000, showBits: false };

export function controls(s) {
  const idx = clamp(s.msgIdx, 0, MESSAGES.length - 1);
  const tries = clamp(s.tries, TRIES_MIN, TRIES_CAP);
  return [
    {
      type: "range", id: "msgIdx", label: "Thông điệp (0 tới 5)", min: 0, max: MESSAGES.length - 1, step: 1, value: idx,
      fmt: (v) => {
        const i = clamp(v, 0, MESSAGES.length - 1);
        const d = charDiff(MESSAGES[i], MESSAGES[0]);
        if (d.length === 0) return "câu gốc";
        if (d[0] < 0) return "khác độ dài";
        return `khác 1 ký tự · ô ${d[0] + 1}`;
      },
    },
    {
      type: "range", id: "tries", label: "Số phép thử tìm xung đột", min: TRIES_MIN, max: TRIES_CAP, step: TRIES_STEP, value: tries,
      fmt: (v) => num(clamp(v, TRIES_MIN, TRIES_CAP)),
    },
    { type: "toggle", id: "showBits", label: "Hiện 32 bit", value: Boolean(s.showBits) },
    { type: "button", id: "brute", label: "Chạy vòng tìm xung đột" },
  ];
}

// Toàn bộ số liệu của lời giảng và bảng dẫn xuất từ đây.
function stateOf(s) {
  const idx = clamp(s.msgIdx, 0, MESSAGES.length - 1);
  const msg = MESSAGES[idx];
  const m = hashStats(msg);
  const mut = flipLast(msg);
  const digestMut = fnv1a32(mut);
  const bitMut = digestBits(digestMut);
  const dist = hamming(m.digest, digestMut);
  const long = longOf(msg);
  const longDigest = fnv1a32(long);
  const longBytes = utf8Bytes(long).length;
  const tries = clamp(s.tries, TRIES_MIN, TRIES_CAP);
  const hunt = huntAt(tries);
  const diff = charDiff(msg, MESSAGES[0]);
  const list = MESSAGES.map((raw) => {
    const digest = fnv1a32(raw);
    return { raw, digest, hex: hex8(digest), bits: digestBits(digest), diff: charDiff(raw, MESSAGES[0]).length };
  });
  const distinct = new Set(list.map((x) => x.digest)).size;
  const worstDiff = list.reduce((n, x) => Math.max(n, x.diff), 0);
  return {
    idx,
    msg,
    mut,
    tail: mut.slice(-1),
    tailOld: msg.slice(-1),
    diffCount: diff.length,
    diffPos: diff.length === 0 ? -1 : diff[0],
    bytes: m.bytes,
    digest: m.digest,
    hex: hex8(m.digest),
    bitA: m.bits,
    digestMut,
    hexMut: hex8(digestMut),
    bitB: bitMut,
    dist,
    ratio: dist / WIDTH,
    sweep: m.sweep,
    tailSweep: m.tail,
    long,
    longBytes,
    repeat: REPEAT,
    longDigest,
    longBits: digestBits(longDigest),
    longHex: hex8(longDigest),
    longRatio: longBytes / m.bytes,
    list,
    distinct,
    worstDiff,
    width: WIDTH,
    hexw: HEXW,
    huntBits: HUNT_BITS,
    tries,
    capped: tries >= TRIES_CAP,
    hunt,
    // Cùng số phép, đầu ra ngẫu nhiên lý tưởng mong đợi bao nhiêu cặp: suy ra từ hằng số,
    // không gõ tay.
    idealColl: idealPairs(hunt.tried),
    thHunt: Number(TH_HUNT),
    thHuntStr: groupBig(TH_HUNT),
    thFull: Number(TH_FULL),
    thFullStr: groupBig(TH_FULL),
    spaceStr: groupBig(SPACE),
    realStr: sci(TH_REAL),
    fullSeconds: humanSeconds(bruteSeconds(TH_FULL, OPS_PER_SEC)),
    realSeconds: humanSeconds(bruteSeconds(TH_REAL, OPS_PER_SEC)),
    showBits: Boolean(s.showBits),
  };
}

export const steps = [
  {
    id: "nen",
    kicker: "Nén",
    title: "Đoạn văn chui qua cái phễu",
    body: (s) =>
      `Trên hình là thông điệp #${s.idx}: "${s.msg}" — ${s.bytes} byte, vẽ thành ${s.bytes} ô nhỏ. Mỗi byte được trộn vào trạng thái theo từng bit rồi bị một phép nhân xáo đi, mặt nạ chặn kết quả lại trong đúng ${s.width} bit, nên đáy phễu luôn còn ${s.hexw} chữ số hex. Các bạn kéo thanh trượt thông điệp: bản rõ đổi, dấu vân tay đổi theo, còn kích thước đầu ra thì không bao giờ đổi.`,
  },
  {
    id: "codinh",
    kicker: "Cố định",
    title: "Hai độ dài, một cỡ đầu ra",
    body: (s) =>
      `Thả một bản dài hơn vào cùng cái phễu: lặp thông điệp ${s.repeat} lần thành ${s.longBytes} byte, gấp ${dec(s.longRatio, 1)} lần bản ngắn. Đầu ra vẫn dài đúng ${s.hexw} chữ số hex — ${s.bytes} byte cho ra ${s.hex}, ${s.longBytes} byte cho ra ${s.longHex}. Hàm băm không nén theo tỉ lệ như gói tin; nó ép mọi thứ về một cỡ định trước, và đó là lý do nó hợp vai dấu vân tay.`,
  },
  {
    id: "doichu",
    kicker: "Một chữ cái",
    title: "Sửa chữ cuối, đổi cả dấu vân tay",
    body: (s) =>
      `Hai dải ô trên hình chỉ khác nhau đúng một ô: chữ "${s.tailOld}" cuối cùng thành "${s.tail}". Băm lại bằng đúng hàm ban đầu, ta được ${s.hexMut} thay vì ${s.hex}. Không có ô nào "gần giống" ô cũ — các chữ số nhảy hết, trông như hai số ngẫu nhiên. Đây là tính chất người ta dùng để kiểm tra toàn vẹn: kẻ sửa lén một chữ không giữ lại được dấu cũ.`,
  },
  {
    id: "tuyetlo",
    kicker: "Tuyết lở",
    title: "Có bao nhiêu bit lật?",
    body: (s) =>
      `Đếm từng bit: ${s.dist} trên ${s.width} bit đổi, tức ${pct(s.ratio)}. Lưới dưới vẽ đủ ${s.width} ô và lật lần lượt từng ô một, tám ô hex phía trên đổi màu đúng theo nhịp lật đó. Quét cả ${num(s.sweep.cases)} cách thay một chữ cái thường trong câu thì trung bình ${dec(s.sweep.avg)} bit lật — sát một nửa, tức là hiệu ứng tuyết lở. Nhưng riêng chữ cái cuối chỉ trung bình ${dec(s.tailSweep.avg)} bit, vì nó chỉ còn một phép nhân trộn vào trạng thái: cùng một hàm, vị trí khác nhau trộn mạnh yếu khác nhau.`,
  },
  {
    id: "longchim",
    kicker: "Tất yếu",
    title: "Xung đột tồn tại, kể cả khi chưa ai tìm ra",
    body: (s) =>
      `Đầu ra chỉ chứa được ${s.spaceStr} giá trị, còn đoạn văn thì nhiều hơn thế: nhồi nhiều vật vào ít chỗ hơn thì chắc chắn có hai vật cùng chỗ. Sáu thông điệp trong danh sách đang cho ${s.distinct} dấu vân tay, mỗi chấm trên bản đồ đáp xuống vị trí lấy từ chính các bit của dấu vân tay đó. Chưa đụng nhau không có nghĩa là khó đụng — vấn đề chỉ là số phép thử, các bạn xem bước sau.`,
  },
  {
    id: "sinhnhat",
    kicker: "Sinh nhật",
    title: "Ngưỡng sinh nhật đến sớm hơn 2^32 rất nhiều",
    body: (s) =>
      `Các bạn bấm "Chạy vòng tìm xung đột" để băm thật các chuỗi 0, 1, 2, ... và ghi số lần mỗi ô được rơi vào. Lý thuyết nói cần cỡ căn bậc hai của không gian: với ${s.width} bit là ${s.thFullStr} phép, đã vượt trần ${num(TRIES_CAP)} phép của vòng này, và đúng là trên đủ ${s.width} bit thì ${s.hunt.fullCollisions === 0 ? `sau ${num(s.hunt.tried)} phép vẫn chưa thấy cặp nào` : `sau ${num(s.hunt.tried)} phép thấy ${num(s.hunt.fullCollisions)} cặp`}. Nên bức vẽ gom ô theo ${s.huntBits} bit thấp: ngưỡng chỉ còn ${s.thHuntStr} phép, ${s.hunt.firstAt > 0 ? `cặp đầu tiên lộ diện ở phép thứ ${num(s.hunt.firstAt)}` : `đến ${num(s.hunt.tried)} phép vẫn chưa gặp cặp nào`}, và cả vòng đang có ${num(s.hunt.collisions)} cặp trùng. Cùng số phép ấy, một đầu ra trải đều hoàn hảo chỉ mong đợi ${num(s.idealColl)} cặp — lệch vì các chuỗi số đếm chia sẻ phần đầu, ${s.huntBits} bit thấp dàn đều hơn mức tình cờ. Ngưỡng căn bậc hai là mốc ước lượng, không phải lời hứa của một hàm băm cụ thể.`,
  },
  {
    id: "hequa",
    kicker: "Hệ quả",
    title: "Cỡ dấu vân tay mua được cái gì",
    body: (s) =>
      `Ba thanh dưới vẽ trên trục log10 số phép thử: gom ${s.huntBits} bit vỡ ở ${s.thHuntStr} phép, ${s.width} bit của bài này ở ${s.thFullStr} phép — chạy ngay trong trình duyệt hết ${s.fullSeconds} ở tốc độ giả định 10^9 phép mỗi giây. Đẩy lên dấu vân tay ${REAL_BITS} bit thì ngưỡng thành ${s.realStr} phép, tương đương ${s.realSeconds}. Hai bài học: đừng coi ${s.width} bit là an toàn cho việc gì quan trọng, và đừng tự chế hàm băm — FNV-1a trộn khá ở bit cao nhưng lộ chỗ yếu ngay ở byte cuối, như con số ${dec(s.tailSweep.avg)} bit phía trên.`,
  },
];

// ------------------------------------------------------------------ vẽ
export function create(host) {
  const { stage } = host;
  let s = { ...initialState };
  let step = 0;
  let cancels = [];
  // Lời hẹn vẽ cũng phải bị hủy khi vẽ lại, nếu không đợt trước vẫn chạy và thả ô mồ côi
  // đè lên đợt sau.
  let timers = [];
  let live = digestBits(0);            // mảng bit đang thực sự hiển thị
  let shownCells = HEXW;               // số ô hex đã lộ
  const hotCells = new Set();          // ô hex đang tô màu vì có bit lật
  let bruteRun = null;                 // { n, target, collisions, fullCollisions, slots, done, match }
  let bruteReport = null;              // kết quả lần chạy thật gần nhất, để đối chiếu bảng số
  let hv = null;                       // node của bảng tìm xung đột
  let animFlag = false;

  const flush = () => {
    for (const c of cancels) c.cancel();
    cancels = [];
    for (const h of timers) clearTimeout(h);
    timers = [];
  };
  const late = (fn, ms) => {
    if (!animFlag || reducedMotion()) { fn(); return null; }
    const h = setTimeout(() => { timers = timers.filter((t) => t !== h); fn(); }, ms);
    timers.push(h);
    return h;
  };
  const st = () => stateOf(s);
  const cells = [];
  const bitCells = [];
  const layer = {};

  function build() {
    clear(stage);
    stage.setAttribute("viewBox", `0 0 ${W} ${H}`);
    stage.setAttribute("role", "img");

    layer.chrome = el("g", { class: "l-chrome" });
    layer.strip = el("g", { class: "l-strip" });
    layer.stream = el("g", { class: "l-stream" });
    layer.digest = el("g", { class: "l-digest" });
    layer.bits = el("g", { class: "l-bits" });
    layer.panel = el("g", { class: "l-panel" });
    layer.note = el("g", { class: "l-note" });
    stage.append(layer.chrome, layer.strip, layer.stream, layer.digest, layer.bits, layer.panel, layer.note);

    drawChrome();
    buildCells();
  }

  function drawChrome() {
    clear(layer.chrome);
    layer.chrome.append(
      el("path", {
        d: `M${FUN.left} ${FUN.rim} L${FUN.t0} ${FUN.throat} L${FUN.t0} ${FUN.lip} L${FUN.t1} ${FUN.lip} L${FUN.t1} ${FUN.throat} L${FUN.right} ${FUN.rim}`,
        style: "fill:var(--bg);stroke:var(--rule);stroke-width:1.5;stroke-linejoin:round",
      }),
      el("path", { d: `M${FUN.left} ${FUN.rim} H${FUN.right}`, style: "fill:none;stroke:var(--rule);stroke-width:1;stroke-dasharray:5 5" }),
      text("đầu vào: bản rõ dài tuỳ ý", { x: FUN.left, y: FUN.rim - 12, class: "cap" }),
      text(`đầu ra: cố định ${HEXW} chữ số hex = ${WIDTH} bit`, { x: FUN.right, y: FUN.rim - 12, "text-anchor": "end", class: "cap" }),
      text("phễu nén", { x: FUN.left + 48, y: 250, class: "cap" }),
      text(`mặt nạ ${WIDTH} bit`, { x: FUN.t1 + 14, y: FUN.lip + 4, class: "cap" }),
      text("dấu vân tay", { x: DIG.x0 - 10, y: DIG.y + 28, "text-anchor": "end", class: "cap" }),
      text(`${WIDTH} bit`, { x: DIG.x0 - 10, y: BIT.y + 10, "text-anchor": "end", class: "cap" }),
    );
  }

  // Tám ô hex và 32 ô bit dựng một lần; mỗi lần vẽ chỉ đổi chữ và màu, không nối DOM lại.
  function buildCells() {
    cells.length = 0;
    bitCells.length = 0;
    clear(layer.digest);
    clear(layer.bits);
    for (let j = 0; j < HEXW; j += 1) {
      const x = DIG.x0 + j * DIG.pitch;
      const r = el("rect", { x, y: DIG.y, width: DIG.w, height: DIG.h, rx: 4, style: CELL_IDLE });
      const t = text("", { x: x + DIG.w / 2, y: DIG.y + 28, "text-anchor": "middle", style: TXT_IDLE });
      const g = el("g", {}, [r, t]);
      layer.digest.appendChild(g);
      cells.push({ g, r, t, x, cx: x + DIG.w / 2 });
    }
    for (let i = 0; i < WIDTH; i += 1) {
      const j = Math.floor(i / 4);
      const x = DIG.x0 + j * DIG.pitch + BIT.off + (i % 4) * BIT.pitch;
      const r = el("rect", { x, y: BIT.y, width: BIT.size, height: BIT.size, rx: 2, style: BIT_ZERO });
      const f = el("rect", {
        x: x - 2.5, y: BIT.y - 2.5, width: BIT.size + 5, height: BIT.size + 5, rx: 3,
        style: "fill:none;stroke:var(--gold);stroke-width:2.5",
      });
      f.style.opacity = "0";
      layer.bits.append(r, f);
      bitCells.push({ r, f });
    }
  }

  function paintCell(j) {
    let v = 0;
    for (let k = 0; k < 4; k += 1) v = v * 2 + live[j * 4 + k];
    const c = cells[j];
    c.t.textContent = v.toString(16);
    const hot = hotCells.has(j);
    c.r.setAttribute("style", hot ? CELL_HOT : CELL_IDLE);
    c.t.setAttribute("style", hot ? TXT_HOT : TXT_IDLE);
    c.g.style.opacity = j < shownCells ? "1" : "0";
  }

  function paintBit(i) {
    bitCells[i].r.setAttribute("style", live[i] ? BIT_ONE : BIT_ZERO);
  }

  function paintCells() {
    for (let j = 0; j < HEXW; j += 1) paintCell(j);
  }

  function paintBits() {
    for (let i = 0; i < WIDTH; i += 1) paintBit(i);
  }

  function setLive(bitsArr, flipped = null) {
    live = bitsArr.slice();
    hotCells.clear();
    if (flipped) for (const i of flipped) hotCells.add(Math.floor(i / 4));
    shownCells = HEXW;
    paintCells();
    paintBits();
  }

  const differIdx = (a, b) => {
    const out = [];
    for (let i = 0; i < WIDTH; i += 1) if (a[i] !== b[i]) out.push(i);
    return out;
  };

  // Chữ trong SVG không tự xuống dòng: ngắt tay theo từ để câu dài vẫn nằm trong bản vẽ.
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
    const lines = wrapWords(str, 92).slice(0, NOTE_MAX);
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

  // Một byte rơi qua phễu: từ dải ô vào miệng phễu, khép về giữa rồi đáp xuống ô đích.
  function drop(fromX, y0, tx, ty, tone, onLand) {
    // Cùng lỗi với gói bay: chưa kịp transform thì byte vẽ tại góc gốc một frame.
    const p = el("rect", {
      x: -4, y: -4, width: 8, height: 8, rx: 2,
      style: `fill:var(--${tone})`, transform: `translate(${fromX} ${y0})`,
    });
    layer.stream.appendChild(p);
    const midY = (FUN.throat + FUN.lip) / 2;
    const handle = tween({
      from: 0, to: 1, dur: reducedMotion() ? 0 : 520, ease: easeInOut,
      step: (v) => {
        let x;
        let y;
        if (v < 0.62) {
          const u = v / 0.62;
          x = fromX + (W / 2 - fromX) * u;
          y = y0 + (midY - y0) * u;
        } else {
          const u = (v - 0.62) / 0.38;
          x = W / 2 + (tx - W / 2) * u;
          y = midY + (ty - midY) * u;
        }
        p.setAttribute("transform", `translate(${x} ${y})`);
      },
      done: () => {
        onLand && onLand();
        fade(p, { from: 1, to: 0, dur: 200 });
        const h = setTimeout(() => { timers = timers.filter((t) => t !== h); p.remove(); }, 420);
        timers.push(h);
      },
    });
    cancels.push(handle);
  }

  // Dải ô biểu diễn bản rõ: thin = vẽ mảnh để nhét được cả trăm byte.
  function drawStrip(g, str, y, marks, thin) {
    const pitch = thin ? 6 : STRIP.w + STRIP.gap;
    const bw = thin ? 4 : STRIP.w;
    const bh = thin ? 14 : STRIP.h;
    const limit = thin ? 132 : str.length;
    const n = Math.min(str.length, limit);
    for (let i = 0; i < n; i += 1) {
      const x = STRIP.x + i * pitch;
      const on = marks && marks.has(i);
      g.appendChild(el("rect", { x, y, width: bw, height: bh, rx: 2, style: on ? BLOCK_MARK : BLOCK }));
      if (!thin) {
        g.appendChild(text(str[i] === " " ? "·" : str[i], {
          x: x + STRIP.w / 2, y: y + 15, "text-anchor": "middle",
          style: `font-size:11px;fill:${on ? "var(--panel)" : "var(--ink)"}`,
        }));
      }
    }
    if (n < str.length) {
      g.appendChild(text(`còn ${str.length - n} byte nữa`, { x: STRIP.x + n * pitch + 10, y: y + 11, class: "cap" }));
    }
    return n;
  }

  function cap(g, str, y, cls = "cap") {
    g.appendChild(text(str, { x: STRIP.x, y, class: cls }));
  }

  const rowY = (i) => BAR.y + 6 + i * PANEL_ROW;

  // ------------------------------------------------ bảng tìm xung đột
  function buildHuntView() {
    clear(layer.panel);
    hv = { cells: [] };
    hv.title = text("vòng tìm xung đột", { x: BAR.x, y: BAR.y - 12, class: "cap big" });
    hv.bg = el("rect", { x: BAR.x, y: BAR.y, width: BAR.w, height: BAR.h, rx: 4, style: "fill:var(--bg);stroke:var(--rule);stroke-width:1" });
    hv.fill = el("rect", { x: BAR.x, y: BAR.y, width: 0, height: BAR.h, rx: 4, style: "fill:var(--gold);stroke:none" });
    hv.tried = text("", { x: BAR.x, y: BAR.y + 38, class: "cap" });
    hv.coll = text("", { x: BAR.x, y: BAR.y + 58, class: "cap" });
    hv.th = text("", { x: BAR.x, y: BAR.y + 78, class: "cap" });
    hv.tick = el("line", { x1: BAR.x, y1: BAR.y - 6, x2: BAR.x, y2: BAR.y + BAR.h + 6, style: "stroke:var(--eve);stroke-width:2" });
    hv.tick.style.opacity = "0";
    // Nhảy lên trên dòng tiêu đề: neo sát mép dưới nhãn bit "32 bit" của chrome sẽ đè chữ "vòng tìm xung đột".
    hv.tickLab = text(`ngưỡng ${groupBig(TH_HUNT)}`, { x: BAR.x, y: BAR.y - 40, class: "cap" });
    hv.tickLab.style.opacity = "0";
    hv.gridCap = text("ô gom trùng nhau - mỗi chấm là một lần đụng", { x: GRID.x + (GRID.cols * GRID.px - GRID.px) / 2 + GRID.w / 2, y: GRID.y - 12, "text-anchor": "middle", class: "cap" });
    layer.panel.append(hv.title, hv.bg, hv.fill, hv.tick, hv.tickLab, hv.tried, hv.coll, hv.th, hv.gridCap);
    for (let c = 0; c < BUCKETS_SHOWN; c += 1) {
      const col = c % GRID.cols;
      const row = Math.floor(c / GRID.cols);
      const x = GRID.x + col * GRID.px;
      const y = GRID.y + row * GRID.py;
      const r = el("rect", { x, y, width: GRID.w, height: GRID.h, rx: 4, style: "fill:var(--panel);stroke:var(--eve);stroke-width:1.5" });
      const hex = text("", { x: x + 6, y: y + 15, style: "font-size:11px;font-weight:700;fill:var(--eve)" });
      const cnt = text("", { x: x + GRID.w - 6, y: y + 15, "text-anchor": "end", style: "font-size:11px;fill:var(--ink-2)" });
      const g = el("g", {}, [r, hex, cnt]);
      const dots = [];
      for (let k = 0; k < DOTS_PER_BUCKET; k += 1) {
        const dx = x + 12 + (k % 4) * 24;
        const dy = y + 30 + Math.floor(k / 4) * 11;
        const d = el("circle", { cx: dx, cy: dy, r: 4.5, style: "fill:var(--eve);stroke:none" });
        d.style.opacity = "0";
        dots.push({ node: d, cx: dx, cy: dy });
        g.appendChild(d);
      }
      g.style.opacity = "0";
      layer.panel.appendChild(g);
      hv.cells.push({ g, r, hex, cnt, dots, drawn: 0 });
    }
  }

  // Tô lại bảng từ một nguồn số liệu: tiền tố đã băm sẵn, hoặc vòng đang chạy thật.
  function paintHunt(src, animateDots) {
    if (!hv) buildHuntView();
    const total = bruteRun ? bruteRun.target : st().tries;
    const frac = total > 0 ? Math.min(1, src.tried / total) : 0;
    hv.fill.setAttribute("width", String(BAR.w * frac));
    hv.tried.textContent = `đã thử ${num(src.tried)} / ${num(total)} phép`;
    hv.coll.textContent = `xung đột: ${num(src.collisions)} cặp ở ô ${HUNT_BITS} bit · ${num(src.fullCollisions)} cặp ở đủ ${WIDTH} bit`;
    hv.th.textContent = src.firstAt > 0
      ? `cặp đầu ở phép thứ ${num(src.firstAt)} · ô đầy nhất ${num(src.maxHits)} chuỗi`
      : `chưa gặp cặp nào sau ${num(src.tried)} phép`;
    const th = Number(TH_HUNT);
    if (th <= total) {
      const x = BAR.x + BAR.w * (th / total);
      hv.tick.setAttribute("x1", String(x));
      hv.tick.setAttribute("x2", String(x));
      hv.tickLab.setAttribute("x", String(Math.max(BAR.x, x - 34)));
      hv.tick.style.opacity = "1";
      hv.tickLab.style.opacity = "1";
    } else {
      hv.tick.style.opacity = "0";
      hv.tickLab.style.opacity = "0";
    }
    const list = src.slots || [];
    for (let c = 0; c < hv.cells.length; c += 1) {
      const cell = hv.cells[c];
      const rec = list[c];
      if (!rec) {
        cell.g.style.opacity = "0";
        cell.drawn = 0;
        for (const d of cell.dots) d.node.style.opacity = "0";
        continue;
      }
      cell.g.style.opacity = "1";
      cell.hex.textContent = hexPad(rec.key, HUNT_HEXW);
      cell.cnt.textContent = rec.n > DOTS_PER_BUCKET ? `x ${num(rec.n)}` : "";
      const want = Math.min(DOTS_PER_BUCKET, rec.n);
      for (let k = cell.drawn; k < want; k += 1) {
        const dot = cell.dots[k];
        dot.node.style.opacity = "1";
        if (animateDots && !reducedMotion()) {
          cancels.push(tween({
            from: GRID.y - 60, to: 0, dur: 300, ease: easeOut,
            step: (v) => dot.node.setAttribute("transform", `translate(0 ${v})`),
            done: () => dot.node.setAttribute("transform", "translate(0 0)"),
          }));
        } else {
          dot.node.setAttribute("transform", "translate(0 0)");
        }
      }
      for (let k = want; k < cell.dots.length; k += 1) cell.dots[k].node.style.opacity = "0";
      cell.drawn = want;
    }
  }

  function buildLenPanel(x) {
    clear(layer.panel);
    const rows = [
      [`bản ngắn · ${x.bytes} byte`, x.hex],
      [`bản dài · ${x.longBytes} byte`, x.longHex],
    ];
    rows.forEach((r, i) => {
      layer.panel.append(
        text(r[0], { x: STRIP.x, y: rowY(i), class: "cap big" }),
        text("dấu vân tay", { x: 400, y: rowY(i), class: "cap" }),
        text(r[1], { x: 520, y: rowY(i), style: "font-size:15px;font-weight:700;fill:var(--gold)" }),
      );
    });
    layer.panel.append(
      text(`độ dài vào ${x.bytes} rồi ${x.longBytes} byte - độ dài ra vẫn ${x.hexw} chữ số hex = ${x.width} bit`, {
        x: STRIP.x, y: rowY(2) + 22, class: "cap",
      }),
    );
  }

  function buildPigeon(x, animate) {
    clear(layer.panel);
    layer.panel.append(
      el("rect", { x: MAP.x, y: MAP.y, width: MAP.w, height: MAP.h, rx: 6, style: "fill:var(--bg);stroke:var(--rule);stroke-width:1;stroke-dasharray:4 4" }),
      text(`${x.spaceStr} ô - mỗi chấm là một dấu vân tay`, { x: MAP.x + MAP.w / 2, y: MAP.y + 20, "text-anchor": "middle", class: "cap" }),
      text("đầu vào: vô hạn", { x: STRIP.x, y: MAP.y + 12, class: "cap big" }),
      text(`đầu ra: ${sci(SPACE)} ô`, { x: STRIP.x, y: MAP.y + 34, class: "cap" }),
      text(`${x.list.length} vào, ${x.distinct} ra`, { x: STRIP.x, y: MAP.y + 58, class: "cap" }),
      text("trùng nhau là tất yếu", { x: STRIP.x, y: MAP.y + 78, class: "cap" }),
    );
    x.list.forEach((m, i) => {
      const sx = STRIP.x + 210;
      const sy = 80 + i * 15;
      const tx = MAP.x + 18 + m.digest % (MAP.w - 36);
      const ty = MAP.y + 36 + (Math.floor(m.digest / 977) % (MAP.h - 48));
      const d = el("circle", { cx: tx, cy: ty, r: 5.5, style: `fill:var(--${i === x.idx ? "gold" : "alice"});stroke:none` });
      layer.panel.appendChild(d);
      const label = () => layer.panel.appendChild(text(`#${i}`, { x: tx + 9, y: ty + 4, style: "font-size:10px;fill:var(--ink-2)" }));
      if (animate && !reducedMotion()) {
        d.style.opacity = "0";
        late(() => {
          d.style.opacity = "1";
          cancels.push(tween({
            from: 0, to: 1, dur: 440, ease: easeOut,
            step: (v) => {
              d.setAttribute("cx", String(sx + (tx - sx) * v));
              d.setAttribute("cy", String(sy + (ty - sy) * v));
            },
            done: () => {
              d.setAttribute("cx", String(tx));
              d.setAttribute("cy", String(ty));
              label();
            },
          }));
        }, 120 + i * 88);
      } else {
        label();
      }
    });
  }

  function buildScale(x, animate) {
    clear(layer.panel);
    const rows = [
      [`gom ${x.huntBits} bit`, TH_HUNT],
      [`đủ ${x.width} bit`, TH_FULL],
      [`${REAL_BITS} bit`, TH_REAL],
    ];
    const maxLog = Math.log10(Number(TH_REAL));
    const barX = 300;
    const barW = 420;
    layer.panel.append(
      text("số phép thử cho một nửa cơ hội thấy xung đột - trục log10", { x: STRIP.x, y: BAR.y - 12, class: "cap big" }),
    );
    rows.forEach((r, i) => {
      const y = rowY(i);
      const target = Math.max(6, barW * (Math.log10(Number(r[1])) / maxLog));
      const lab = text(r[0], { x: STRIP.x, y, class: "cap big" });
      const bg = el("rect", { x: barX, y: y - 13, width: barW, height: 15, rx: 3, style: "fill:var(--bg);stroke:var(--rule);stroke-width:1" });
      const bar = el("rect", { x: barX, y: y - 13, width: animate && !reducedMotion() ? 0 : target, height: 15, rx: 3, style: "fill:var(--gold);stroke:none" });
      const val = text(sci(r[1]), { x: barX + barW + 14, y, style: "font-size:12.5px;font-weight:700;fill:var(--ink)" });
      layer.panel.append(lab, bg, bar, val);
      if (animate && !reducedMotion()) {
        late(() => {
          cancels.push(tween({ from: 0, to: target, dur: 600, ease: easeOut, step: (v) => bar.setAttribute("width", String(v)) }));
        }, 140 + i * 170);
      }
    });
    layer.panel.append(
      text(`ở 10^9 phép mỗi giây: ${x.width} bit xong trong ${x.fullSeconds}, ${REAL_BITS} bit cần ${x.realSeconds}`, {
        x: STRIP.x, y: rowY(2) + 22, class: "cap",
      }),
    );
  }

  // ------------------------------------------------ bảy bước
  function render(animate = true) {
    flush();
    animFlag = animate;
    const x = st();
    clear(layer.strip);
    clear(layer.stream);
    clear(layer.panel);
    clear(layer.note);
    hv = null;
    stage.setAttribute("aria-label", ariaFor(x));
    showBitsGrid(x.showBits || step === 2 || step === 3);

    if (step === 0) sceneNen(x, animate);
    else if (step === 1) sceneCodinh(x, animate);
    else if (step === 2) sceneDoichu(x, animate);
    else if (step === 3) sceneTuyetlo(x, animate);
    else if (step === 4) sceneLongchim(x, animate);
    else if (step === 5 || bruteRun) sceneSinhnhat(x, animate);
    else sceneHequa(x, animate);
    return x;
  }

  function sceneNen(x, animate) {
    cap(layer.strip, `thông điệp #${x.idx} · ${x.bytes} byte · mỗi ô là một byte`, 76);
    drawStrip(layer.strip, x.msg, STRIP.y, null, false);
    if (!animate || reducedMotion()) {
      setLive(x.bitA);
      note(`vào ${x.bytes} byte, ra ${x.hexw} chữ số hex: ${x.hex}`);
      return;
    }
    live = x.bitA.slice();
    hotCells.clear();
    shownCells = 0;
    paintCells();
    paintBits();
    for (let j = 0; j < HEXW; j += 1) {
      late(() => {
        const i = Math.round((j / (HEXW - 1)) * (x.msg.length - 1));
        drop(STRIP.x + i * (STRIP.w + STRIP.gap) + STRIP.w / 2, STRIP.y + STRIP.h + 8, cells[j].cx, DIG.y + DIG.h / 2, "gold", () => {
          shownCells = Math.max(shownCells, j + 1);
          paintCells();
        });
      }, 220 + j * 62);
    }
    late(() => note(`vào ${x.bytes} byte, ra ${x.hexw} chữ số hex: ${x.hex}`), 220 + HEXW * 62 + 540);
  }

  function sceneCodinh(x, animate) {
    cap(layer.strip, `bản ngắn · ${x.bytes} byte`, 76);
    drawStrip(layer.strip, x.msg, STRIP.y, null, false);
    cap(layer.strip, `bản dài · ${x.longBytes} byte · lặp lại ${REPEAT} lần`, MUT_Y - 14);
    const n = drawStrip(layer.strip, x.long, MUT_Y, null, true);
    buildLenPanel(x);
    if (!animate || reducedMotion()) {
      setLive(x.longBits);
      note(`đổi độ dài bản rõ thì dấu vân tay đổi giá trị, không đổi kích thước`);
      return;
    }
    live = x.longBits.slice();
    hotCells.clear();
    shownCells = 0;
    paintCells();
    paintBits();
    for (let j = 0; j < HEXW; j += 1) {
      late(() => {
        const i = Math.round((j / (HEXW - 1)) * (n - 1));
        drop(STRIP.x + i * 6 + 2, MUT_Y + 24, cells[j].cx, DIG.y + DIG.h / 2, "gold", () => {
          shownCells = Math.max(shownCells, j + 1);
          paintCells();
        });
      }, 200 + j * 58);
    }
    late(() => note(`${x.longBytes} byte cũng chỉ ra ${x.hexw} chữ số hex: ${x.longHex}`), 200 + HEXW * 58 + 540);
  }

  function sceneDoichu(x, animate) {
    cap(layer.strip, `gốc · ${x.bytes} byte · ${x.hex}`, 76);
    drawStrip(layer.strip, x.msg, STRIP.y, null, false);
    cap(layer.strip, `đổi 1 ký tự ở ô ${x.msg.length}: "${x.tailOld}" thành "${x.tail}"`, MUT_Y - 14);
    drawStrip(layer.strip, x.mut, MUT_Y, new Set([x.msg.length - 1]), false);
    if (!animate || reducedMotion()) {
      setLive(x.bitB, differIdx(x.bitA, x.bitB));
      note(`cùng một hàm, chỉ khác một ký tự: ${x.hex} thành ${x.hexMut}`);
      return;
    }
    setLive(x.bitA);
    for (let j = 0; j < HEXW; j += 1) {
      late(() => {
        const i = Math.round((j / (HEXW - 1)) * (x.msg.length - 1));
        drop(STRIP.x + i * (STRIP.w + STRIP.gap) + STRIP.w / 2, MUT_Y + STRIP.h + 8, cells[j].cx, DIG.y + DIG.h / 2, "eve", () => {
          for (let k = 0; k < 4; k += 1) live[j * 4 + k] = x.bitB[j * 4 + k];
          hotCells.add(j);
          paintCell(j);
          for (let k = 0; k < 4; k += 1) paintBit(j * 4 + k);
        });
      }, 240 + j * 62);
    }
    late(() => note(`cùng một hàm, chỉ khác một ký tự: ${x.hex} thành ${x.hexMut}`), 240 + HEXW * 62 + 540);
  }

  function sceneTuyetlo(x, animate) {
    cap(layer.strip, `đếm bit khác nhau: ${x.dist} / ${x.width} = ${pct(x.ratio)}`, 76);
    drawStrip(layer.strip, x.msg, STRIP.y, null, false);
    drawStrip(layer.strip, x.mut, MUT_Y, new Set([x.msg.length - 1]), false);
    showBitsGrid(true);
    if (!animate || reducedMotion()) {
      setLive(x.bitB, differIdx(x.bitA, x.bitB));
      note(`đổi một chữ ở cuối: ${x.dist} bit lật = ${pct(x.ratio)} · quét mọi vị trí trung bình ${dec(x.sweep.avg)} bit`);
      return;
    }
    setLive(x.bitA);
    const idxs = differIdx(x.bitA, x.bitB);
    idxs.forEach((i, k) => {
      late(() => {
        live[i] = x.bitB[i];
        hotCells.add(Math.floor(i / 4));
        paintBit(i);
        paintCell(Math.floor(i / 4));
        fade(bitCells[i].f, { from: 0.95, to: 0, dur: 300 });
      }, 240 + k * 18);
    });
    late(
      () => note(`đổi một chữ ở cuối: ${x.dist} bit lật = ${pct(x.ratio)} · quét mọi vị trí trung bình ${dec(x.sweep.avg)} bit`),
      240 + idxs.length * 18 + 340,
    );
  }

  function sceneLongchim(x, animate) {
    setLive(x.bitA);
    x.list.forEach((m, i) => {
      const y = 84 + i * 15;
      layer.strip.append(
        text(`#${i}${i === x.idx ? " đang chọn" : ""}`, { x: STRIP.x, y, style: `font-size:10.5px;fill:var(--${i === x.idx ? "gold" : "ink-2"})` }),
        text(m.raw, { x: STRIP.x + 100, y, style: `font-size:10.5px;fill:var(--${i === x.idx ? "ink" : "ink-2"})` }),
        text(m.hex, { x: STRIP.x + 340, y, style: `font-size:10.5px;fill:var(--alice)` }),
      );
    });
    buildPigeon(x, animate);
    note(`băm ${x.list.length} đoạn văn khác nhau thu được ${x.distinct} dấu vân tay - nhưng ${x.spaceStr} ô là hữu hạn, nên xung đột chắc chắn tồn tại`);
  }

  function sceneSinhnhat(x, animate) {
    cap(layer.strip, `dãy thử: băm thật các chuỗi "0", "1", "2", ... tới "${num(x.tries - 1)}"`, 76);
    ["0", "1", "2"].forEach((c, i) => {
      layer.strip.append(text(c, { x: STRIP.x + i * 26, y: 110, style: "font-size:15px;font-weight:700;fill:var(--ink)" }));
    });
    layer.strip.append(
      text(`... ${num(x.tries - 1)}`, { x: STRIP.x + 86, y: 110, style: "font-size:13px;fill:var(--ink-2)" }),
      text(`mỗi chuỗi đi qua phễu, rơi vào một ô gom ${HUNT_BITS} bit`, { x: STRIP.x + 240, y: 110, class: "cap" }),
    );
    setLive(x.bitA);
    buildHuntView();
    paintHunt(x.hunt, false);
    if (bruteRun) {
      if (bruteRun.done) finishBruteNote();
      else note(`vòng đang chạy: ${num(bruteRun.n)} / ${num(bruteRun.target)} phép thử`, { warn: true });
      return;
    }
    note(
      x.capped
        ? `Đang chạm trần ${num(TRIES_CAP)} phép. Vòng lặp dừng ở đó để trình duyệt không đơ; muốn qua ngưỡng ${x.thFullStr} phép của ${x.width} bit phải chạy chương trình khác.`
        : `Mô hình đã băm sẵn ${num(x.hunt.tried)} phép khi các bạn kéo thanh trượt. Bấm "Chạy vòng tìm xung đột" để xem vòng lặp chạy thật từng lát một.`,
      {
        warn: x.capped,
        sub: `ngưỡng ${x.thHuntStr} phép cho ô ${x.huntBits} bit · ${x.thFullStr} cho đủ ${x.width} bit · đo ${num(x.hunt.collisions)} / ngẫu nhiên ${num(x.idealColl)} cặp`,
      },
    );
  }

  function sceneHequa(x, animate) {
    cap(layer.strip, `cùng một hàm băm, ba cỡ dấu vân tay, ba cái giá khác nhau`, 76);
    drawStrip(layer.strip, x.msg, STRIP.y, null, false);
    setLive(x.bitA);
    buildScale(x, animate);
    note(`${x.width} bit vỡ ở ${x.thFullStr} phép thử; ${REAL_BITS} bit phải tới ${x.realStr} phép - gấp ${sci(TH_REAL / TH_FULL)} lần`);
  }

  function ariaFor(x) {
    return `Sơ đồ hàm băm FNV tự viết, ${x.width} bit. Thông điệp "${x.msg}" dài ${x.bytes} byte cho dấu vân tay ${x.hex}. Đổi ký tự cuối làm ${x.dist} trên ${x.width} bit lật, tức ${pct(x.ratio)}. Vòng tìm xung đột đã chạy ${num(x.hunt.tried)} phép thử, tìm thấy ${num(x.hunt.collisions)} cặp trùng ở ô ${x.huntBits} bit, so với ${num(x.idealColl)} cặp của phân bố ngẫu nhiên, và ${num(x.hunt.fullCollisions)} cặp trên đủ ${x.width} bit.`;
  }

  // ---------------------------------------------------------------- nút đếm thử
  const BATCH = Math.max(200, Math.round(TRIES_CAP / 50));   // ~50 lát cho cả trần
  const TICK_MS = 60;

  function brute() {
    flush();
    animFlag = true;
    const target = clamp(s.tries, TRIES_MIN, TRIES_CAP);
    bruteRun = {
      n: 0, target, collisions: 0, fullCollisions: 0, maxHits: 1, firstAt: -1,
      slots: [], seen: new Map(), fullSeen: new Map(), done: false, match: null,
    };
    render(true);
    pump();
    return { tries: target, capped: target >= TRIES_CAP };
  }

  // Chạy lại đúng vòng băm của mô hình, chia từng lát, để hình nhích thật chứ không đọc
  // số có sẵn.
  function pump() {
    const run = bruteRun;
    if (!run || run.done) return;
    const upto = Math.min(run.target, run.n + BATCH);
    let lastDigest = null;
    for (let i = run.n; i < upto; i += 1) {
      const d = fnv1a32(String(i));
      lastDigest = d;
      const key = d & HUNT_MASK;
      const rec = run.seen.get(key);
      if (rec === undefined) {
        run.seen.set(key, { n: 1, first: i });
      } else {
        rec.n += 1;
        run.collisions += 1;
        if (rec.n > run.maxHits) run.maxHits = rec.n;
        if (run.firstAt < 0) run.firstAt = i + 1;
        let slot = -1;
        for (let c = 0; c < run.slots.length; c += 1) if (run.slots[c].key === key) { slot = c; break; }
        if (slot < 0 && run.slots.length < BUCKETS_SHOWN) {
          run.slots.push({ key, n: 1, first: i });
          slot = run.slots.length - 1;
        }
        if (slot >= 0) run.slots[slot].n += 1;
      }
      const fd = run.fullSeen.get(d);
      if (fd === undefined) run.fullSeen.set(d, 1);
      else {
        run.fullSeen.set(d, fd + 1);
        run.fullCollisions += 1;
      }
    }
    run.n = upto;
    if (lastDigest !== null) {
      live = digestBits(lastDigest);
      hotCells.clear();
      shownCells = HEXW;
      paintCells();
      paintBits();
    }
    paintHunt({
      tried: run.n,
      collisions: run.collisions,
      fullCollisions: run.fullCollisions,
      maxHits: run.maxHits,
      firstAt: run.firstAt,
      slots: run.slots,
    }, true);
    if (run.n < run.target) {
      const h = setTimeout(() => { timers = timers.filter((t) => t !== h); pump(); }, reducedMotion() ? 0 : TICK_MS);
      timers.push(h);
    } else {
      run.done = true;
      finishBruteNote();
    }
  }

  function finishBruteNote() {
    const run = bruteRun;
    if (!run) return;
    const snap = huntAt(run.target);
    run.match = snap.collisions === run.collisions && snap.fullCollisions === run.fullCollisions;
    bruteReport = {
      tries: run.target, collisions: run.collisions, fullCollisions: run.fullCollisions,
      firstAt: run.firstAt, match: run.match,
    };
    note(
      `Đã chạy thật ${num(run.n)} phép băm ngay trong trình duyệt: ${num(run.collisions)} cặp trùng trên ô ${HUNT_BITS} bit, ${num(run.fullCollisions)} cặp trên đủ ${WIDTH} bit.`
      + (run.target >= TRIES_CAP
        ? ` Vòng đã chạm trần ${num(TRIES_CAP)} phép, chưa tới ngưỡng ${groupBig(TH_FULL)} phép của ${WIDTH} bit.`
        : ` Kéo thanh trượt số phép thử lên trần ${num(TRIES_CAP)} để xem số cặp lớn nhanh hơn tốc độ tăng của số phép.`),
      {
        warn: run.target >= TRIES_CAP,
        sub: `đối chiếu mô hình: vòng chạy thật ${run.match ? "trùng khớp bảng số liệu" : "LỆCH MÔ HÌNH - không khớp bảng số liệu"} · phân bố ngẫu nhiên mong đợi ${num(idealPairs(run.n))} cặp`,
      },
    );
  }

  function showBitsGrid(on) {
    layer.bits.style.opacity = on ? "1" : "0";
  }

  // ---------------------------------------------------------------- bảng số liệu
  function telemetry() {
    const x = st();
    const tried = bruteRun ? bruteRun.n : x.hunt.tried;
    const coll = bruteRun ? bruteRun.collisions : x.hunt.collisions;
    const full = bruteRun ? bruteRun.fullCollisions : x.hunt.fullCollisions;
    return [
      { k: "thông điệp", v: `#${x.idx} · ${x.bytes} byte` },
      { k: `dấu vân tay ${WIDTH} bit`, v: x.hex, tone: "ok" },
      { k: "bản đổi chữ cuối", v: x.hexMut, tone: "bad" },
      { k: "bit khác nhau", v: `${x.dist} / ${x.width}` },
      { k: "tỉ lệ lật", v: pct(x.ratio) },
      { k: `quét ${num(x.sweep.cases)} cách đổi 1 chữ`, v: `trung bình ${dec(x.sweep.avg)} bit` },
      { k: "riêng chữ cái cuối", v: `trung bình ${dec(x.tailSweep.avg)} bit` },
      { k: "ký tự khác câu gốc", v: x.diffCount === 0 ? "0 (câu gốc)" : `${x.diffCount} · ô ${x.diffPos + 1}`, tone: x.worstDiff <= 1 ? "ok" : "bad" },
      { k: "phép thử đã chạy", v: num(tried) },
      { k: `xung đột (${HUNT_BITS} bit)`, v: num(coll), tone: coll > 0 ? "bad" : "ok" },
      { k: "cùng số phép, ngẫu nhiên", v: `${num(idealPairs(tried))} cặp` },
      { k: `xung đột (đủ ${WIDTH} bit)`, v: num(full), tone: full > 0 ? "bad" : "ok" },
      { k: `ngưỡng sinh nhật ${HUNT_BITS} bit`, v: groupBig(TH_HUNT) },
      { k: `ngưỡng sinh nhật ${WIDTH} bit`, v: groupBig(TH_FULL) },
      { k: `ngưỡng ${REAL_BITS} bit`, v: sci(TH_REAL) },
      { k: "trần vòng lặp", v: `${num(TRIES_CAP)} phép`, tone: x.tries >= TRIES_CAP ? "bad" : "" },
      {
        k: "kiểm tra vòng brute",
        v: bruteReport ? (bruteReport.match ? "khớp mô hình" : "LỆCH MÔ HÌNH") : "chưa chạy",
        tone: bruteReport ? (bruteReport.match ? "ok" : "bad") : "",
      },
    ];
  }

  build();
  render(false);

  return {
    setStep(i, { animate = true } = {}) {
      step = Math.max(0, Math.min(steps.length - 1, i));
      bruteRun = null;
      render(animate);
    },
    setParams(patch) {
      s = { ...s, ...patch };
      s.msgIdx = clamp(s.msgIdx, 0, MESSAGES.length - 1);
      s.tries = clamp(s.tries, TRIES_MIN, TRIES_CAP);
      s.showBits = Boolean(s.showBits);
      return render(true);
    },
    get state() { return { ...s }; },
    get derived() { return st(); },
    telemetry,
    render,
    brute,
    step: () => step,
    destroy() { flush(); bruteRun = null; clear(stage); },
  };
}
