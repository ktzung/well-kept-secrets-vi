// Bài: Chữ ký số — cùng phép luỹ thừa RSA nhưng chạy NGƯỢC CHIỀU: khóa riêng sinh dấu,
// khóa công khai xóa dấu, nên ai cũng kiểm được mà không ai giả được.
// Mô hình sinh số nằm trọn trong tệp này: hàm băm FNV–1a 64 bit tự viết (không nhập từ bài khác),
// số học mod bằng BigInt qua modmath.js. Không có kết quả nào gõ tay: mọi lời giảng và mọi ô
// bảng số liệu đọc ra từ stateOf() tại thời điểm vẽ; p, q và bảng tài liệu là ĐẦU VÀO đã chọn.

import { el, text, tween, fade, clear, easeOut, easeInOut, reducedMotion } from "../lib/stage.js";
import { modPow, bits, bruteSeconds, humanSeconds } from "../lib/modmath.js";

// ---------------------------------------------------------------- hằng số gốc
const MASK = 0xFFFFFFFFFFFFFFFFn;          // trạng thái băm dồn vào đúng ô bit này
const WIDTH = Number(bits(MASK));          // 64 — đếm bit của mặt nạ, không gõ tay
const HEXN = WIDTH / 4;                    // 16 ô hex
const FNV_PRIME = 0x00000100000001B3n;     // số nguyên tố FNV chuẩn 64 bit
const FNV_OFFSET = 0xCBF43926EF5757EDn;    // giá trị khởi đầu
const HASH_SPACE = 2n ** BigInt(WIDTH);    // 2^64 dấu vân tay khác nhau
const OPS_PER_SEC = 1e9;                   // giả định: một máy thử 10^9 ứng viên mỗi giây
const REAL_HASH_BITS = 256;                // cỡ dấu vân tay thật (SHA-256) để đối chiếu
const BRUTE_CAP = 40000;                   // trần ứng viên thật cho nút "Giả" — bấm phải xong ngay

// Bốn cặp số nguyên tố mẫu, tích đều lớn hơn 2^64 nên dấu vân tay 64 bit luôn lọt vào trường số.
// Chỉ p, q là chọn sẵn; n, φ, e, d tính lại hết.
const KEYSETS = [
  { p: 4294967311n, q: 4294977311n },
  { p: 17179869209n, q: 17179879201n },
  { p: 68719476767n, q: 68719486769n },
  { p: 1099511627791n, q: 1099511637823n },
];
const E_CANDIDATES = [65537n, 5n, 17n, 257n, 3n];

// Bảng tài liệu mẫu: văn bản Việt ngắn; đổi một ký tự là cả dải hex lật theo.
const DOCS = [
  { tag: "hợp đồng", text: "Hợp đồng số 17: giao 40 tấn gạo, ngày 5/9." },
  { tag: "quỹ lớp", text: "Biên bản họp: quỹ lớp còn 1.240.000 đồng." },
  { tag: "lệnh chuyển", text: "Lệnh chuyển 250.000.000 đồng tới số 113220." },
  { tag: "giấy xác nhận", text: "Giấy xác nhận: điểm trung bình 3.28, hạng khá." },
  { tag: "danh sách thi", text: "Danh sách thi học kỳ: phòng 114, 36 thí sinh." },
];

// Kẻ gian chỉ sửa MỘT ký tự. Quy tắc lật ký tự là hàm tất định, in ra được trên hình.
const FLIP = { ".": ",", ",": ";", ";": ".", ":": ",", "-": ".", "_": ".", " ": "." };

// ---------------------------------------------------------------- bản vẽ
const W = 960;
const H = 700;
const HEAD_Y = 58;
const CHIP = { y: 70, h: 42, a: { x: 56, w: 406 }, b: { x: 498, w: 406 } };
const DOC = { x: 56, y: 122, w: 406, h: 116, lx: 66, lineY: 176, lineGap: 26 };
const CROWD = { cx: 701, headY: 186, capY: 152, noteY: 236 };
const EVE = { x: 480, y: 188 };
const LANE_Y = 252;                        // hành lang duy nhất cho gói bay ngang
const STRIP = { x: 285, cw: 24, ch: 28, gap: 2, y1: 268, y2: 414 };
const BOX = { y: 310, h: 90, sign: { x: 56, w: 274 }, sig: { x: 350, w: 170 }, ver: { x: 540, w: 364 } };
const BITROW = { x: 56, y: 452, cw: 5.7, gap: 0.5, lblY: 486 };
const STAMP = { x: 498, y: 444, w: 406, h: 84 };
const CAV = { y: 528, h: 44, a: { x: 56, w: 414 }, b: { x: 490, w: 414 } };
const NOTE_Y = 596;
const NOTE_MAX = 3;
// Dải hành lang 20px giữa đáy dải ô hex (296) và mép trên các hộp máy (310): nơi duy nhất
// còn trống chữ để gói bay ngang. Cống vào máy ký đặt ở 246 để không đè nhãn dải bên trái.
const BAND_Y = STRIP.y1 + STRIP.ch + 16;
const DOCK_SIGN = BOX.sign.x + 180;
const GUT_X = 470;                         // khe giữa thẻ tài liệu và ô khóa công khai

// CSS var chỉ đọc được trong thuộc tính style, không đọc được trong fill="…".
const CARD = "fill:var(--panel);stroke:var(--rule);stroke-width:1.4";
const CARD_ALICE = "fill:var(--panel);stroke:var(--alice);stroke-width:1.6";
const CARD_GOLD = "fill:color-mix(in srgb, var(--gold) 10%, var(--panel));stroke:var(--gold);stroke-width:1.6";
const CARD_EVE = "fill:color-mix(in srgb, var(--eve) 10%, var(--panel));stroke:var(--eve);stroke-width:1.6";
const CELL_OK = "fill:var(--panel);stroke:var(--rule);stroke-width:1.3";
const CELL_RAW = "fill:color-mix(in srgb, var(--gold) 22%, var(--panel));stroke:var(--gold);stroke-width:1.4";
const CELL_BAD = "fill:var(--eve);stroke:var(--eve);stroke-width:1.5";
const TXT_HEX = "font-size:13px;font-weight:700;fill:var(--ink)";
const TXT_HEX_BAD = "font-size:13px;font-weight:700;fill:var(--panel)";
const BIT_ONE = "fill:var(--eve);stroke:none";
const BIT_ZERO = "fill:var(--panel);stroke:var(--rule);stroke-width:0.8";
const LINE_ALICE = "stroke:var(--alice);stroke-width:1.6;fill:none;stroke-dasharray:5 4";
const LINE_BOB = "stroke:var(--bob);stroke-width:1.6;fill:none;stroke-dasharray:5 4";
const LINE_EVE = "stroke:var(--eve);stroke-width:1.4;fill:none;stroke-dasharray:3 4";
const F_HEX = "font-size:11px";
const F_SMALL = "font-size:10.5px;font-weight:700";
const TONE_STROKE = { alice: "var(--alice)", bob: "var(--bob)", eve: "var(--eve)", gold: "var(--gold)" };

// ---------------------------------------------------------------- số học tự viết
function gcd(a, b) {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) { [x, y] = [y, x % y]; }
  return x;
}

function modInv(a, m) {
  let [oldR, r] = [a, m];
  let [oldS, s] = [1n, 0n];
  while (r !== 0n) {
    const q = oldR / r;
    [oldR, r] = [r, oldR - q * r];
    [oldS, s] = [s, oldS - q * s];
  }
  if (oldR !== 1n) return null;
  return ((oldS % m) + m) % m;
}

function popcount(x) {
  let v = x < 0n ? -x : x;
  let c = 0;
  while (v > 0n) { c += Number(v & 1n); v >>= 1n; }
  return c;
}

// UTF-8 tự mã hóa: băm theo byte, không dựa vào TextEncoder.
function utf8(str) {
  const out = [];
  for (const ch of str) {
    const cp = ch.codePointAt(0);
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    else out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
  }
  return out;
}

function bytesToBig(bytes) {
  let v = 0n;
  for (const b of bytes) v = (v << 8n) | BigInt(b);
  return v;
}

// Trộn cuối xorshift–nhân–xorshift (hằng số splitmix64): FNV–1a tự nó trộn kém ở bit thấp,
// vòng trộn này làm một ký tự đổi là gần nửa số bit lật — kiểm lại bằng popcount thật.
function mix64(x) {
  let v = x & MASK;
  v = ((v ^ (v >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK;
  v = ((v ^ (v >> 27n)) * 0x94d049bb133111ebn) & MASK;
  return (v ^ (v >> 31n)) & MASK;
}

function fnv1a(str) {
  let h = FNV_OFFSET;
  for (const b of utf8(str)) h = ((h ^ BigInt(b)) * FNV_PRIME) & MASK;
  return mix64(h);
}

// Giải mã đoạn cuối chuỗi byte, bỏ phần bị cắt đôi — dùng để chỉ ra nội dung vẫn lộ khi không băm.
function decodeTail(bytes, count) {
  const tail = bytes.slice(Math.max(0, bytes.length - count));
  let i = 0;
  while (i < tail.length && (tail[i] & 0xc0) === 0x80) i += 1;
  let out = "";
  while (i < tail.length) {
    const b = tail[i];
    const len = b >= 0xf0 ? 4 : b >= 0xe0 ? 3 : b >= 0xc0 ? 2 : 1;
    if (i + len > tail.length) break;
    let cp = b & (0xff >> len);
    for (let k = 1; k < len; k += 1) cp = (cp << 6) | (tail[i + k] & 0x3f);
    out += String.fromCodePoint(cp);
    i += len;
  }
  return out;
}

const nibbleList = (v, n = HEXN) => v.toString(16).padStart(n, "0").slice(-n).split("");
const fullHex = (v, n = HEXN) => v.toString(16).padStart(n, "0");

function shortHex(v, keep = 4) {
  const hex = v.toString(16);
  return hex.length <= keep * 2 + 2 ? `0x${hex}` : `0x${hex.slice(0, keep)}…${hex.slice(-keep)}`;
}

function flipChar(c) {
  if (FLIP[c]) return FLIP[c];
  if (/^[0-9]$/.test(c)) return String((Number(c) + 1) % 10);
  const up = c.toUpperCase();
  return up === c ? c.toLowerCase() : up;
}

// Font đơn rộng nên ngắt dòng theo ký tự là an toàn; vẫn giữ chỉ số gốc để tô đúng ô bị sửa.
function layoutLines(str, max) {
  const lines = [];
  let line = "";
  let start = 0;
  let i = 0;
  while (i < str.length) {
    const j = str.indexOf(" ", i);
    const end = j === -1 ? str.length : j;
    const word = str.slice(i, end);
    if (line && line.length + 1 + word.length > max) {
      lines.push({ text: line, start });
      line = word;
      start = i;
    } else if (!line) {
      line = word;
      start = i;
    } else {
      line += ` ${word}`;
    }
    i = end + 1;
  }
  if (line) lines.push({ text: line, start });
  return lines;
}

function keyAt(i) {
  const raw = KEYSETS[((i % KEYSETS.length) + KEYSETS.length) % KEYSETS.length];
  const n = raw.p * raw.q;
  const phi = (raw.p - 1n) * (raw.q - 1n);
  const e = E_CANDIDATES.find((c) => gcd(c, phi) === 1n) || E_CANDIDATES[E_CANDIDATES.length - 1];
  return { p: raw.p, q: raw.q, n, phi, e, d: modInv(e, phi) };
}

const modn = (v, n) => ((v % n) + n) % n;
const log10i = (x) => Math.round(Math.log10(x));

// ---------------------------------------------------------------- mô hình sinh số
function stateOf(s, step) {
  const alice = keyAt(s.pairIdx);
  const bob = keyAt(s.pairIdx + 1);        // cặp kề trong danh sách: khóa của người khác
  const doc = DOCS[((s.docIdx % DOCS.length) + DOCS.length) % DOCS.length];
  const pos = Math.max(0, Math.min(s.posIdx, doc.text.length - 1));
  const from = doc.text[pos];
  const to = flipChar(from);
  const tampered = doc.text.slice(0, pos) + to + doc.text.slice(pos + 1);

  const tamperShown = step === 4;
  const shownDoc = tamperShown ? tampered : doc.text;

  const signedBytes = utf8(doc.text);
  const receivedBytes = utf8(shownDoc);
  // Bật băm: nén về 64 bit. Tắt băm: nguyên văn bản thành số, payload dài ra nhìn thấy được.
  const dig = (txt) => (s.hashFirst ? fnv1a(txt) : bytesToBig(utf8(txt)));

  const hSigned = dig(doc.text);
  const hRecv = dig(shownDoc);

  const signer = s.otherKey ? bob : alice;
  const sig = modPow(modn(hSigned, signer.n), signer.d, signer.n);

  // Máy kiểm chạy bằng khóa CÔNG KHAI của Alice, trên đúng tài liệu nó vừa nhận.
  const recovered = modPow(sig, alice.e, alice.n);
  const okAlice = recovered === modn(hRecv, alice.n);
  // Cùng chữ ký ấy mà kiểm bằng khóa của Bob thì khớp: dấu thật, nhưng của Bob — không phải Alice.
  const okBob = modPow(sig, bob.e, bob.n) === modn(hSigned, bob.n);

  const docHex = nibbleList(hSigned);
  const recvHex = nibbleList(hRecv);
  const verHex = nibbleList(recovered);

  return {
    step,
    alice, bob, signer,
    docTag: doc.tag,
    docText: doc.text,
    shownDoc,
    tamperShown,
    pos, from, to,
    chars: doc.text.length,
    bytes: signedBytes.length,
    recvBytes: receivedBytes.length,
    tail: decodeTail(receivedBytes, 8),
    hashFirst: Boolean(s.hashFirst),
    otherKey: Boolean(s.otherKey),
    hSigned, hRecv,
    payloadBits: bits(hSigned) || 1,
    payloadCells: Math.ceil((bits(hSigned) || 1) / 4),
    sig,
    recovered,
    okAlice, okBob,
    bitsDocDiff: popcount(hSigned ^ hRecv),
    bitsVerDiff: popcount(recovered ^ hRecv),
    nibbleDocDiff: docHex.filter((c, i) => c !== recvHex[i]).length,
    nibbleVerDiff: verHex.filter((c, i) => c !== recvHex[i]).length,
    docHex, recvHex, verHex,
    bitsShown: Array.from({ length: WIDTH }, (_, k) => Number(((hSigned ^ hRecv) >> BigInt(k)) & 1n)),
    forgeTries: HASH_SPACE,
    forgeSeconds: bruteSeconds(HASH_SPACE, OPS_PER_SEC),
    realSeconds: bruteSeconds(2n ** BigInt(REAL_HASH_BITS), OPS_PER_SEC),
    fits: hSigned < alice.n,
  };
}

export const meta = {
  id: "chu-ky-so",
  chapter: 3,
  title: "Chữ ký số",
  sub: "Cùng phép luỹ thừa, chạy ngược chiều: khóa riêng sinh dấu, cả thế giới kiểm dấu",
  minutes: 10,
};

export const initialState = { pairIdx: 0, docIdx: 0, posIdx: 14, hashFirst: true, otherKey: false };

export function controls(s) {
  const doc = DOCS[s.docIdx] || DOCS[0];
  return [
    {
      type: "range", id: "pairIdx", label: "Cỡ cặp số nguyên tố",
      min: 0, max: KEYSETS.length - 1, step: 1, value: s.pairIdx,
      fmt: (v) => `n rộng ${bits(keyAt(v).n)} bit`,
    },
    {
      type: "range", id: "docIdx", label: "Tài liệu mẫu",
      min: 0, max: DOCS.length - 1, step: 1, value: s.docIdx,
      fmt: (v) => (DOCS[v] || DOCS[0]).tag,
    },
    {
      type: "range", id: "posIdx", label: "Vị trí kẻ gian sửa",
      min: 0, max: Math.max(0, doc.text.length - 1), step: 1, value: Math.min(s.posIdx, doc.text.length - 1),
      fmt: (v) => {
        const c = (DOCS[s.docIdx] || DOCS[0]).text[v];
        return c === undefined ? "—" : `ô ${v}: “${c}” → “${flipChar(c)}”`;
      },
    },
    { type: "toggle", id: "hashFirst", label: "Băm trước khi ký", value: s.hashFirst },
    { type: "toggle", id: "otherKey", label: "Dùng khóa của người khác", value: s.otherKey },
    { type: "button", id: "brute", label: "Giả một chữ ký hợp lệ" },
  ];
}

export const steps = [
  {
    kicker: "Ai cầm gì",
    title: "Một tài liệu, hai khóa, hai người giữ khác nhau",
    body: (st) =>
      `Alice ký tài liệu “${st.docTag}”. Cô ấy bắt đầu từ hai số nguyên tố p = ${st.alice.p} và q = ${st.alice.q}, nhân thành n = ${st.alice.n} (${bits(st.alice.n)} bit), rồi từ φ = ${st.alice.phi} giải ra số mũ riêng d = ${st.alice.d}. Khóa công khai (n, e = ${st.alice.e}) thì máy nào cũng có bản sao. Chữ ký số đúng là mật mã khóa công khai chạy ngược: khóa RIÊNG sinh dấu, khóa CÔNG KHAI gỡ dấu, và chiều ấy quyết định ai làm được việc gì.`,
  },
  {
    kicker: "Băm trước",
    title: "Không ký trần lên tài liệu",
    body: (st) =>
      `Việc đầu tiên nén ${st.chars} ký tự (${st.bytes} byte) về đúng ${WIDTH} bit = ${HEXN} ô hex, bằng hàm băm viết tay trong bài: FNV–1a ${WIDTH} bit cộng một vòng trộn cuối. Ba lý do, đều nhìn thấy trên hình: bản đem ký luôn cố định ${WIDTH} bit dù tài liệu dài bao nhiêu; băm rẻ hơn luỹ thừa rất nhiều; và dấu vân tay không giải ngược ra câu chữ. ${st.hashFirst ? `Đang bật băm nên bản đem ký là ${shortHex(st.hSigned, 6)}.` : `Đang tắt băm nên bản đem ký là nguyên ${st.payloadBits} bit văn bản, ${st.payloadCells} ô hex — 8 byte cuối còn đọc lại ra “${st.tail}”.`}`,
  },
  {
    kicker: "Dấu vết ký",
    title: "Đường từ dấu vân tay vào hộp mũ d",
    body: (st) =>
      `Dấu vết sinh ra từ đúng một phép: s = ${shortHex(st.hSigned, 6)} mũ d = ${st.alice.d}, giảm theo n = ${st.alice.n}, được s = ${shortHex(st.sig, 6)}. Số mũ d nằm lại trong máy Alice và chưa từng rời khỏi ô khóa riêng. Thứ đi ra ngoài chỉ là s — ${bits(st.sig)} bit, tức ${Math.ceil(bits(st.sig) / 4)} ô hex, so với ${st.bytes} byte tài liệu thì chữ ký còn ngắn hơn bản gốc.`,
  },
  {
    kicker: "Kiểm công khai",
    title: "Hộp mũ e: ai cũng chạy được, không ai cần bí mật",
    body: (st) =>
      `Người nhận tự băm tài liệu mình đang có thành ${shortHex(st.hRecv, 6)}, rồi nâng chữ ký lên mũ e công khai: ${shortHex(st.sig, 6)} mũ ${st.alice.e} giảm theo n ra ${shortHex(st.recovered, 6)}. Hai dải trùng nhau ở ${HEXN - st.nibbleVerDiff}/${HEXN} ô, lệch ${st.bitsVerDiff} bit, nên tem xanh. Để ý hai luồng đi ngược nhau: khóa công khai từ ô bên phải rót xuống máy kiểm, chữ ký từ máy Alice bay sang — không luồng nào mang theo bí mật.`,
  },
  {
    kicker: "Sửa một dấu chấm",
    title: "Đổi một ký tự, tem bật đỏ",
    body: (st) =>
      `Eve sửa đúng một ký tự giữa đường: ở ô ${st.pos}, “${st.from}” thành “${st.to}”. Tài liệu vẫn dài ${st.chars} ký tự, nhưng dấu vân tay lật ${st.bitsDocDiff} trong ${WIDTH} bit và ${st.nibbleDocDiff}/${HEXN} ô hex đổi hẳn — những con số này đếm bằng XOR rồi đếm bit 1, không phải ước lượng. Máy kiểm băm bản nhận ra ${shortHex(st.hRecv, 6)} trong khi chữ ký mở ra ${shortHex(st.recovered, 6)}: lệch ${st.bitsVerDiff} bit, tem ${st.okAlice ? "vẫn xanh" : "đỏ"}. Không cần ai tố giác, chỉ cần một phép tính.`,
  },
  {
    kicker: "Khóa sai",
    title: "Vì sao màu đỏ lại chính là bằng chứng",
    body: (st) =>
      `${st.otherKey ? "Máy ký đang cầm khóa riêng của Bob" : "Bật “dùng khóa của người khác” để máy ký cầm khóa riêng của Bob"} — cặp (n = ${st.bob.n}, e = ${st.bob.e}, d = ${st.bob.d}). Không một chữ nào bị sửa, không một phép tính nào sai, mà chữ ký ${shortHex(st.sig, 6)} mở ra ${shortHex(st.recovered, 6)} thay vì ${shortHex(st.hRecv, 6)}: kiểm bằng khóa của Alice thì ${st.okAlice ? "khớp" : `lệch ${st.bitsVerDiff} bit, báo đỏ`}. Kiểm bằng đúng khóa của Bob thì ${st.okBob ? "lại khớp — dấu này thật, nhưng của Bob" : "vẫn đỏ"}. Đỏ là thứ mà kẻ không có khóa riêng không thể nào làm ra hay xóa đi được, nên nó mới là bằng chứng.`,
  },
  {
    kicker: "Giới hạn",
    title: "Chữ ký không nói giờ, không cứu được việc đọc nhầm",
    body: (st) =>
      `Chữ ký chỉ trả lời một câu: đúng khóa này đã ký lên đúng dấu vân tay này. Nó không nói ký lúc nào — giấy đã thu hồi vẫn ký hợp lệ, muốn có giờ thì cần một bên thứ ba ký chồng dấu thời gian. Nó cũng không đọc hộ bạn ${st.chars} ký tự kia: ký nhầm giấy thì tem vẫn xanh và vẫn có giá trị trước tòa. Còn muốn giả thì phải dò: ứng viên cần thử cỡ 10^${log10i(Number(HASH_SPACE))} tài liệu, ${humanSeconds(st.forgeSeconds)} ở ${Math.round(OPS_PER_SEC / 1e9)} tỉ phép mỗi giây; với dấu vân tay ${REAL_HASH_BITS} bit như thực tế, con số là 10^${log10i(st.realSeconds)} giây.`,
  },
];

// ---------------------------------------------------------------- vẽ
export function create(host) {
  const { stage } = host;
  let s = { ...initialState };
  let step = 0;
  let cancels = [];
  let timers = [];
  let bruteInfo = null;
  const D = (ms) => (reducedMotion() ? 0 : ms);
  const flush = () => {
    for (const c of cancels) c.cancel();
    cancels = [];
    for (const h of timers) clearTimeout(h);
    timers = [];
  };
  const late = (fn, ms) => {
    const d = D(ms);
    if (!d) { fn(); return null; }
    const h = setTimeout(() => { timers = timers.filter((t) => t !== h); fn(); }, d);
    timers.push(h);
    return h;
  };

  const layer = {};
  const R = {};

  function build() {
    clear(stage);
    stage.setAttribute("viewBox", `0 0 ${W} ${H}`);
    stage.setAttribute("role", "img");

    layer.frame = el("g", { class: "l-frame" });
    layer.crowd = el("g", { class: "l-crowd" });
    layer.strip = el("g", { class: "l-strip" });
    layer.machines = el("g", { class: "l-machines" });
    layer.verify = el("g", { class: "l-verify" });
    layer.caveat = el("g", { class: "l-caveat" });
    layer.packets = el("g", { class: "l-packets" });
    layer.note = el("g", { class: "l-note" });
    stage.append(layer.frame, layer.crowd, layer.strip, layer.machines, layer.verify, layer.caveat, layer.packets, layer.note);

    drawFrame();
    drawCrowd();
    drawStrips();
    drawMachines();
    drawCaveats();
  }

  function person(g, at, name, tone) {
    const grp = el("g", { transform: `translate(${at.x} ${at.y})` });
    grp.append(
      el("circle", { r: 14, class: `head ${tone}` }),
      el("path", { d: "M-21 32 C-21 15 21 15 21 32", class: `body ${tone}` }),
    );
    if (name) grp.append(text(name, { y: 48, "text-anchor": "middle", class: "name", style: "font-size:12.5px" }));
    g.appendChild(grp);
    return grp;
  }

  function drawFrame() {
    layer.frame.append(
      text("MÁY CỦA ALICE — khóa riêng không rời máy", { x: CHIP.a.x + 10, y: HEAD_Y, class: "cap", style: "font-size:11.5px;font-weight:600" }),
      text("MÁY CỦA BẤT KỲ AI — chỉ có khóa công khai", { x: CHIP.b.x + 10, y: HEAD_Y, class: "cap", style: "font-size:11.5px;font-weight:600" }),
    );

    layer.frame.append(el("rect", { x: CHIP.a.x, y: CHIP.y, width: CHIP.a.w, height: CHIP.h, rx: 10, style: CARD_GOLD }));
    R.privL1 = text("KHÓA RIÊNG — chỉ Alice có", { x: CHIP.a.x + 10, y: CHIP.y + 18, class: "cap", style: `${F_SMALL};fill:var(--gold)` });
    R.privL2 = text("", { x: CHIP.a.x + 10, y: CHIP.y + 36, class: "cap", style: `${F_HEX};fill:var(--ink)` });
    layer.frame.append(R.privL1, R.privL2);

    layer.frame.append(el("rect", { x: CHIP.b.x, y: CHIP.y, width: CHIP.b.w, height: CHIP.h, rx: 10, style: CARD_ALICE }));
    R.pubL1 = text("KHÓA CÔNG KHAI — ai cũng tải được", { x: CHIP.b.x + 10, y: CHIP.y + 18, class: "cap", style: `${F_SMALL};fill:var(--alice)` });
    R.pubL2 = text("", { x: CHIP.b.x + 10, y: CHIP.y + 36, class: "cap", style: `${F_HEX};fill:var(--ink)` });
    layer.frame.append(R.pubL1, R.pubL2);

    R.docCard = el("rect", { x: DOC.x, y: DOC.y, width: DOC.w, height: DOC.h, rx: 10, style: CARD });
    R.docTitle = text("", { x: DOC.lx, y: DOC.y + 22, class: "cap", style: F_SMALL });
    R.docLines = el("g", {});
    layer.frame.append(R.docCard, R.docTitle, R.docLines);

    R.eve = person(layer.frame, EVE, "Eve", "eve");
    R.eve.append(el("path", { d: `M${DOC.x - EVE.x + 2} ${DOC.y + 40 - EVE.y} H-24`, style: LINE_EVE }));
    R.eve.style.opacity = "0";
  }

  function drawCrowd() {
    R.crowdCap = text("ba chiếc máy bất kỳ", { x: CROWD.cx, y: CROWD.capY, "text-anchor": "middle", class: "cap", style: F_HEX });
    layer.crowd.append(R.crowdCap);
    for (let i = 0; i < 3; i += 1) person(layer.crowd, { x: CROWD.cx - 92 + i * 92, y: CROWD.headY }, null, "bob");
    R.crowdNote = text("không máy nào cần bí mật của Alice", { x: CROWD.cx, y: CROWD.noteY, "text-anchor": "middle", class: "cap", style: F_HEX });
    layer.crowd.append(R.crowdNote);
  }

  function cell(g, x, y, w, h, labelled) {
    const grp = el("g", { transform: `translate(${x} ${y})` });
    const rect = el("rect", { x: 0, y: 0, width: w, height: h, rx: 4, style: CELL_OK });
    grp.appendChild(rect);
    let txt = null;
    if (labelled) {
      txt = text("", { x: w / 2, y: h - 9, "text-anchor": "middle", style: TXT_HEX });
      grp.appendChild(txt);
    }
    g.appendChild(grp);
    return { grp, rect, txt };
  }

  function drawStrips() {
    R.s1 = [];
    R.s2 = [];
    for (let i = 0; i < HEXN; i += 1) {
      const x = STRIP.x + i * (STRIP.cw + STRIP.gap);
      R.s1.push(cell(layer.strip, x, STRIP.y1, STRIP.cw, STRIP.ch, true));
      R.s2.push(cell(layer.verify, x, STRIP.y2, STRIP.cw, STRIP.ch, true));
    }
    R.bit = [];
    for (let i = 0; i < WIDTH; i += 1) {
      R.bit.push(cell(layer.verify, BITROW.x + i * (BITROW.cw + BITROW.gap), BITROW.y, BITROW.cw, 16, false));
    }
    R.stripL1 = text("", { x: DOC.lx, y: STRIP.y1 + 10, class: "cap", style: F_SMALL });
    R.stripL2 = text("", { x: DOC.lx, y: STRIP.y1 + 28, class: "cap", style: F_HEX });
    layer.strip.append(R.stripL1, R.stripL2);
    R.verL1 = text("", { x: DOC.lx, y: STRIP.y2 + 20, class: "cap", style: F_SMALL });
    R.bitL1 = text("", { x: BITROW.x, y: BITROW.lblY, class: "cap", style: F_HEX });
    layer.verify.append(R.verL1, R.bitL1);

    R.stamp = el("rect", { x: STAMP.x, y: STAMP.y, width: STAMP.w, height: STAMP.h, rx: 12, style: CARD });
    R.stamp1 = text("", { x: STAMP.x + 12, y: STAMP.y + 26, class: "cap", style: "font-size:15px;font-weight:700" });
    R.stamp2 = text("", { x: STAMP.x + 12, y: STAMP.y + 48, class: "cap", style: F_HEX });
    R.stamp3 = text("", { x: STAMP.x + 12, y: STAMP.y + 68, class: "cap", style: F_HEX });
    layer.verify.append(R.stamp, R.stamp1, R.stamp2, R.stamp3);
  }

  function drawMachines() {
    const B = BOX;
    R.signCard = el("rect", { x: B.sign.x, y: B.y, width: B.sign.w, height: B.h, rx: 10, style: CARD_GOLD });
    R.signL1 = text("MÁY KÝ — luỹ thừa mũ d", { x: B.sign.x + 10, y: B.y + 24, class: "cap", style: `${F_SMALL};fill:var(--gold)` });
    R.signL2 = text("", { x: B.sign.x + 10, y: B.y + 48, class: "cap", style: `${F_HEX};fill:var(--ink)` });
    R.signL3 = text("", { x: B.sign.x + 10, y: B.y + 70, class: "cap", style: F_HEX });
    layer.machines.append(R.signCard, R.signL1, R.signL2, R.signL3);

    R.sigCard = el("rect", { x: B.sig.x, y: B.y, width: B.sig.w, height: B.h, rx: 10, style: CARD });
    R.sigL1 = text("CHỮ KÝ SỐ", { x: B.sig.x + B.sig.w / 2, y: B.y + 22, "text-anchor": "middle", class: "cap", style: `${F_SMALL};fill:var(--gold)` });
    R.sigL2 = text("", { x: B.sig.x + B.sig.w / 2, y: B.y + 48, "text-anchor": "middle", class: "cap", style: `${F_HEX};fill:var(--ink)` });
    R.sigL3 = text("", { x: B.sig.x + B.sig.w / 2, y: B.y + 70, "text-anchor": "middle", class: "cap", style: F_HEX });
    layer.machines.append(R.sigCard, R.sigL1, R.sigL2, R.sigL3);

    R.verCard = el("rect", { x: B.ver.x, y: B.y, width: B.ver.w, height: B.h, rx: 10, style: CARD_ALICE });
    R.verL1 = text("MÁY KIỂM — luỹ thừa mũ e", { x: B.ver.x + 10, y: B.y + 24, class: "cap", style: `${F_SMALL};fill:var(--alice)` });
    R.verL2 = text("", { x: B.ver.x + 10, y: B.y + 48, class: "cap", style: `${F_HEX};fill:var(--ink)` });
    R.verL3 = text("", { x: B.ver.x + 10, y: B.y + 70, class: "cap", style: F_HEX });
    layer.machines.append(R.verCard, R.verL1, R.verL2, R.verL3);

    R.linkIn = el("path", {
      d: `M${STRIP.x + 200} ${STRIP.y1 + STRIP.ch} V${BAND_Y} H${DOCK_SIGN} V${B.y + 10}`,
      style: LINE_ALICE,
    });
    R.linkPub = el("path", { d: `M${CHIP.b.x + CHIP.b.w - 44} ${CHIP.y + CHIP.h} V${B.y}`, style: LINE_BOB });
    layer.machines.append(R.linkIn, R.linkPub);
  }

  function drawCaveats() {
    const A = CAV.a;
    R.cavATxt = text("chữ ký không ghi lúc nào — cần dấu thời gian", { x: A.x + 48, y: CAV.y + 26, class: "cap", style: `${F_HEX};fill:var(--ink)` });
    R.cavAClock = el("g", { transform: `translate(${A.x + 26} ${CAV.y + 22})` });
    R.cavAClock.append(
      el("circle", { r: 12, style: "fill:var(--panel);stroke:var(--eve);stroke-width:1.6" }),
      el("path", { d: "M0 0 V-8 M0 0 H6", class: "clock-hand", style: "stroke:var(--eve);stroke-width:1.6;fill:none;stroke-linecap:round" }),
      el("path", { d: "M-14 14 L14 -14", style: "stroke:var(--eve);stroke-width:2;fill:none;stroke-linecap:round" }),
    );
    layer.caveat.append(el("rect", { x: A.x, y: CAV.y, width: A.w, height: CAV.h, rx: 10, style: CARD_EVE }), R.cavAClock, R.cavATxt);

    const B = CAV.b;
    R.cavBTxt = text("ký nhầm giấy vẫn ra chữ ký hợp lệ", { x: B.x + 48, y: CAV.y + 26, class: "cap", style: `${F_HEX};fill:var(--ink)` });
    R.cavBPaper = el("g", { transform: `translate(${B.x + 26} ${CAV.y + 22})` });
    R.cavBPaper.append(
      el("rect", { x: -9, y: -12, width: 18, height: 24, rx: 2, style: "fill:var(--panel);stroke:var(--eve);stroke-width:1.4" }),
      text("?", { y: 5, "text-anchor": "middle", style: "font-size:13px;font-weight:700;fill:var(--eve)" }),
    );
    layer.caveat.append(el("rect", { x: B.x, y: CAV.y, width: B.w, height: CAV.h, rx: 10, style: CARD_EVE }), R.cavBPaper, R.cavBTxt);
    layer.caveat.style.opacity = "0";
  }

  // ---------------------------------------------------------------- thẻ tài liệu
  function charBox(node, idx) {
    // Đo bằng hình học text thật của trình duyệt; font đơn rộng nên có đường dự phòng.
    try {
      return [node.getStartPositionOfChar(idx).x, node.getEndPositionOfChar(idx).x];
    } catch {
      const n = Math.max(1, (node.textContent || "").length);
      const adv = node.getComputedTextLength() / n;
      const x = Number(node.getAttribute("x")) || DOC.lx;
      return [x + idx * adv, x + (idx + 1) * adv];
    }
  }

  function drawDoc(st) {
    clear(R.docLines);
    layoutLines(st.shownDoc, 40).forEach((ln, i) => {
      const y = DOC.lineY + i * DOC.lineGap;
      const node = text(ln.text, { x: DOC.lx, y, class: "cap", style: "font-size:12.5px;fill:var(--ink)" });
      R.docLines.appendChild(node);
      const k = st.pos - ln.start;
      if (!(st.tamperShown && k >= 0 && k < ln.text.length)) return;
      const [x0, x1] = charBox(node, k);
      R.docLines.append(
        el("rect", { x: x0 - 2, y: y - 13, width: Math.max(9, x1 - x0) + 4, height: 18, rx: 3, style: "fill:color-mix(in srgb, var(--eve) 26%, transparent);stroke:var(--eve);stroke-width:1.4" }),
      );
    });
    R.docTitle.textContent = st.tamperShown
      ? `TÀI LIỆU NHẬN ĐƯỢC — ${st.chars} ký tự, ${st.recvBytes} byte`
      : `TÀI LIỆU MÀ ALICE KÝ — ${st.chars} ký tự, ${st.bytes} byte`;
    R.docTitle.setAttribute("style", `${F_SMALL};fill:${st.tamperShown ? "var(--eve)" : "var(--ink-2)"}`);
  }

  function paintCells(cells, vals, styles, txtStyles, dur, delay) {
    cells.forEach((c, i) => {
      const apply = () => {
        c.rect.setAttribute("style", styles[i]);
        if (c.txt) {
          c.txt.textContent = vals[i];
          c.txt.setAttribute("style", txtStyles[i]);
        }
        c.grp.style.opacity = "1";
      };
      if (!dur) apply();
      else late(apply, delay + (i * dur) / Math.max(1, cells.length));
    });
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
    const lines = wrapWords(str, 84).slice(0, NOTE_MAX);
    const t = el("text", { x: W / 2, y: NOTE_Y, "text-anchor": "middle", class: warn ? "note warn" : "note" });
    lines.forEach((ln, i) => t.appendChild(el("tspan", { x: W / 2, dy: i === 0 ? 0 : 22 }, ln)));
    layer.note.appendChild(t);
    fade(t, { from: 0, to: 1, dur: D(260) });
    if (sub) {
      layer.note.append(text(sub, { x: W / 2, y: NOTE_Y + lines.length * 22 + 10, "text-anchor": "middle", class: "note sub" }));
    }
  }

  // Gói bay theo đường gấp khúc, chia quãng theo độ dài đoạn nên mắt thấy nó chạy đều.
  // Transform khởi tạo phải có ngay lúc nối vào cây: thiếu nó thì một frame vẽ gói ở góc gốc.
  // Bản nhỏ (small) cao 20px: luồn được qua dải hẹp giữa hai hàng chữ mà không đè lên chữ nào.
  function packet(label, route, tone, dur, small = false) {
    const w = (small ? 14 : 20) + label.length * (small ? 7.2 : 8.2);
    const hh = small ? 10 : 14;
    const [x0, y0] = route[0];
    const g = el("g", { class: "packet", transform: `translate(${x0} ${y0})` });
    g.append(
      el("rect", { x: -w / 2, y: -hh, width: w, height: hh * 2, rx: hh, style: `stroke:${TONE_STROKE[tone] || "var(--alice)"};stroke-width:1.6` }),
      text(label, { y: small ? 3.5 : 4, "text-anchor": "middle", class: "packet-label", style: small ? "font-size:11px" : "" }),
    );
    layer.packets.appendChild(g);
    const segs = [];
    let total = 0;
    for (let i = 1; i < route.length; i += 1) {
      const len = Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]);
      segs.push(len);
      total += len;
    }
    tween({
      from: 0, to: 1, dur, ease: easeInOut,
      step: (v) => {
        let d = v * total;
        let i = 0;
        while (i < segs.length - 1 && d > segs[i]) { d -= segs[i]; i += 1; }
        const a = route[i];
        const b = route[i + 1];
        const f = segs[i] ? d / segs[i] : 1;
        g.setAttribute("transform", `translate(${a[0] + (b[0] - a[0]) * f} ${a[1] + (b[1] - a[1]) * f})`);
      },
      done: () => {
        fade(g, { from: 1, to: 0, dur: D(240) });
        late(() => g.remove(), 300);
      },
    });
  }

  function pulse(node, base, hot, dur) {
    if (!dur) return;
    node.setAttribute("style", hot);
    const job = tween({ from: 0, to: 1, dur, step: () => {}, done: () => node.setAttribute("style", base) });
    cancels.push(job);
  }

  function vis(g, on, dur) {
    if (on) fade(g, { from: Number(g.style.opacity || 0), to: 1, dur: dur || D(320) });
    else g.style.opacity = "0";
  }

  function render(animate = true) {
    flush();
    clear(layer.packets);
    clear(layer.note);
    const st = stateOf(s, step);
    const dur = animate ? D(700) : 0;

    R.privL2.textContent = `d = ${st.alice.d} — không gửi đi`;
    R.pubL2.textContent = `e = ${st.alice.e} — n = ${st.alice.n}`;

    drawDoc(st);
    R.eve.style.opacity = st.tamperShown ? "1" : "0";

    // Dải dấu vân tay của tài liệu đang kiểm, tô theo ô lệch so với dấu đã ký.
    const docSame = st.docHex.map((c, i) => c === st.recvHex[i]);
    paintCells(
      R.s1,
      st.recvHex,
      st.recvHex.map((_, i) => (docSame[i] ? (st.hashFirst ? CELL_OK : CELL_RAW) : CELL_BAD)),
      st.recvHex.map((_, i) => (docSame[i] ? TXT_HEX : TXT_HEX_BAD)),
      st.step >= 1 ? dur * 0.6 : 0,
      st.step === 1 ? 180 : 0,
    );
    if (st.step < 1) for (const c of R.s1) c.grp.style.opacity = "0";
    R.stripL1.textContent = st.hashFirst ? `DẤU VÂN TAY ${WIDTH} BIT` : `KÝ TRẦN — ${st.payloadBits} BIT`;
    R.stripL2.textContent = st.tamperShown
      ? `lệch ${st.nibbleDocDiff}/${HEXN} ô`
      : st.hashFirst ? `${st.bytes} byte nén về ${HEXN} ô` : `${st.payloadCells} ô hex, vẽ ${HEXN} ô`;

    // Máy ký và chữ ký.
    R.signCard.setAttribute("style", st.otherKey ? CARD_EVE : CARD_GOLD);
    R.signL2.textContent = `s = h^d mod n = ${shortHex(st.sig, 5)}`;
    R.signL3.textContent = st.otherKey ? `khóa riêng CỦA BOB: ${shortHex(st.bob.d, 4)}` : `d = ${shortHex(st.alice.d, 5)}`;
    R.sigCard.setAttribute("style", st.otherKey ? CARD_EVE : CARD);
    R.sigL2.textContent = shortHex(st.sig, 4);
    R.sigL3.textContent = `${bits(st.sig)} bit · ${Math.ceil(bits(st.sig) / 4)} ô`;
    vis(R.sigCard, st.step >= 2, dur);
    vis(R.sigL1, st.step >= 2, dur);
    vis(R.sigL2, st.step >= 2, dur);
    vis(R.sigL3, st.step >= 2, dur);
    R.linkIn.style.opacity = st.step >= 2 ? "1" : "0";

    // Máy kiểm, dải tái tạo, hàng bit XOR, tem.
    R.verL2.textContent = `v = s^e mod n = ${shortHex(st.recovered, 5)}`;
    R.verL3.textContent = `chỉ cần e = ${st.alice.e} và n`;
    const checked = st.step >= 3;
    const verSame = st.verHex.map((c, i) => c === st.recvHex[i]);
    paintCells(
      R.s2,
      st.verHex,
      st.verHex.map((_, i) => (verSame[i] ? CELL_OK : CELL_BAD)),
      st.verHex.map((_, i) => (verSame[i] ? TXT_HEX : TXT_HEX_BAD)),
      checked ? dur * 0.6 : 0,
      checked ? 240 : 0,
    );
    if (!checked) for (const c of R.s2) c.grp.style.opacity = "0";
    R.verL1.textContent = `v TÁI TẠO ${HEXN - st.nibbleVerDiff}/${HEXN} Ô`;
    R.verL1.setAttribute("style", `${F_SMALL};fill:${st.okAlice ? "var(--ink-2)" : "var(--eve)"}`);
    R.verL1.style.opacity = checked ? "1" : "0";
    paintCells(
      R.bit,
      null,
      st.bitsShown.map((b) => (b ? BIT_ONE : BIT_ZERO)),
      [],
      checked ? dur * 0.5 : 0,
      checked ? 420 : 0,
    );
    if (!checked) for (const c of R.bit) c.grp.style.opacity = "0";
    R.bitL1.textContent = `XOR dấu vân tay đã ký và đang nhận: ${st.bitsDocDiff}/${WIDTH} bit khác`;
    R.bitL1.style.opacity = checked ? "1" : "0";
    R.linkPub.style.opacity = st.step >= 3 ? "1" : "0";

    R.stamp.setAttribute("style", st.okAlice ? CARD_ALICE : CARD_EVE);
    const stampStyle = `font-size:15px;font-weight:700;fill:${checked ? (st.okAlice ? "var(--alice)" : "var(--eve)") : "var(--ink-2)"}`;
    R.stamp1.textContent = !checked ? "CHƯA KIỂM" : st.okAlice ? "KHỚP — đúng khóa này đã ký" : "KHÔNG KHỚP — có gì đó đã khác";
    R.stamp1.setAttribute("style", stampStyle);
    R.stamp2.textContent = checked
      ? `lệch ${st.nibbleVerDiff}/${HEXN} ô hex · ${st.bitsVerDiff} bit`
      : `chưa có gì để so — sang bước kiểm`;
    R.stamp3.textContent = st.step >= 5
      ? `kiểm bằng khóa của Bob: ${st.okBob ? "khớp, nhưng Bob ký" : "không khớp"}`
      : `dấu vân tay lọt vào trường số (h < n): ${st.fits ? "có" : "không"}`;
    vis(R.stamp3, st.step >= 3, dur);

    vis(layer.caveat, st.step === 6, dur);
    if (st.step === 6 && dur) {
      const hand = R.cavAClock.querySelector(".clock-hand");
      const job = tween({ from: -50, to: 300, dur: D(720), ease: easeOut, step: (v) => hand.setAttribute("transform", `rotate(${v})`) });
      cancels.push(job);
    }

    // Diễn hoạ riêng từng bước.
    if (st.step === 0) {
      note(`Ô vàng bên trái là khóa riêng d = ${st.alice.d}: không bao giờ rời máy Alice. Ô xanh bên phải là khóa công khai (e = ${st.alice.e}, n = ${st.alice.n}) mà ba chiếc máy dưới kia đều có bản giống hệt nhau.`);
      pulse(R.privL2, `${F_HEX};fill:var(--ink)`, `${F_HEX};fill:var(--gold);font-weight:700`, D(650));
      late(() => pulse(R.pubL2, `${F_HEX};fill:var(--ink)`, `${F_HEX};fill:var(--alice);font-weight:700`, D(650)), 300);
    } else if (st.step === 1) {
      note(st.hashFirst
        ? `${st.bytes} byte đi qua hàm băm tự viết, ra đúng ${HEXN} ô hex: ${fullHex(st.hSigned)}. Đổi một ký tự thì ${st.nibbleDocDiff}/${HEXN} ô lật, nên dấu này dùng làm bằng chứng được.`
        : `Tắt băm thì bản đem ký là nguyên ${st.payloadBits} bit, ${st.payloadCells} ô hex — dài gấp ${Math.max(1, Math.round(st.payloadCells / HEXN))} lần dấu vân tay, và ${st.tail ? `8 byte cuối vẫn giải mã ra “${st.tail}”` : "nội dung nằm lộ"}.`);
      if (dur) packet(st.hashFirst ? `${st.bytes} byte` : `${st.payloadBits} bit`, [[DOC.x + DOC.w / 2, DOC.y + DOC.h], [DOC.x + DOC.w / 2, LANE_Y], [STRIP.x + 120, LANE_Y], [STRIP.x + 120, STRIP.y1 - 16]], "alice", D(620), true);
    } else if (st.step === 2) {
      note(`Dấu vết ký: ${shortHex(st.hSigned, 5)} nâng lên mũ d rồi giảm theo n, ra ${shortHex(st.sig, 5)}. Cả phép tính chạy trong ô của Alice; khóa riêng không đi ra ngoài.`);
      if (dur) {
        packet(shortHex(st.hSigned, 2), [[STRIP.x + 200, BAND_Y], [DOCK_SIGN, BAND_Y]], "gold", D(560), true);
        late(() => pulse(R.signL2, `${F_HEX};fill:var(--ink)`, `${F_HEX};fill:var(--gold);font-weight:700`, D(500)), 520);
      }
    } else if (st.step === 3) {
      note(`Gói khóa công khai rót từ ô bên phải xuống máy kiểm, gói chữ ký bay từ máy Alice sang — hai chiều ngược nhau. ${shortHex(st.sig, 5)} mũ ${st.alice.e} giảm theo n ra ${shortHex(st.recovered, 5)}: ${st.nibbleVerDiff}/${HEXN} ô lệch.`);
      if (dur) {
        packet(`e = ${st.alice.e}`, [[CHIP.b.x + CHIP.b.w - 44, CHIP.y + CHIP.h], [CHIP.b.x + CHIP.b.w - 44, BOX.y]], "bob", D(480));
        late(() => packet(shortHex(st.sig, 2), [[DOCK_SIGN, BOX.y], [DOCK_SIGN, LANE_Y], [BOX.ver.x + 180, LANE_Y], [BOX.ver.x + 180, BOX.y]], "alice", D(760), true), 380);
      }
    } else if (st.step === 4) {
      note(`Ô ${st.pos}: “${st.from}” thành “${st.to}”. Dấu vân tay nhảy ${st.bitsDocDiff}/${WIDTH} bit, ${st.nibbleDocDiff}/${HEXN} ô hex đổi màu, còn chữ ký thì vẫn nguyên của bản cũ — tem ${st.okAlice ? "không bật đỏ, hãy thử ô khác" : "đỏ"} bằng ${st.bitsVerDiff} bit lệch đếm được.`, { warn: !st.okAlice });
      if (dur) {
        packet(`“${st.from}”→“${st.to}”`, [[EVE.x, EVE.y - 40], [DOC.x + DOC.w - 70, DOC.lineY]], "eve", D(520), true);
        late(() => pulse(R.stamp1, stampStyle, "font-size:15px;font-weight:700;fill:var(--eve)", D(600)), 420);
      }
    } else if (st.step === 5) {
      note(st.otherKey
        ? `Máy ký đang cầm khóa riêng của Bob (n = ${st.bob.n}). Chữ ký ${shortHex(st.sig, 5)} kiểm bằng khóa Alice lệch ${st.bitsVerDiff} bit, kiểm bằng khóa Bob thì ${st.okBob ? "khớp" : "không khớp"}.`
        : `Bật “dùng khóa của người khác”: dấu vết vẫn sinh ra bằng đúng một phép luỹ thừa, chỉ khác ai giữ số mũ. Kiểm bằng khóa Alice thì ${st.okAlice ? "khớp" : "đỏ"} — và chính cái đỏ ấy do người kiểm tự tính ra, không ai xóa được.`);
      if (dur) {
        packet(st.otherKey ? "d của Bob" : "d của Alice", [[CHIP.a.x + CHIP.a.w - 24, CHIP.y + CHIP.h], [GUT_X, 140], [GUT_X, LANE_Y - 2], [DOCK_SIGN, LANE_Y - 2], [DOCK_SIGN, BAND_Y]], "gold", D(620), true);
        late(() => pulse(R.verL2, `${F_HEX};fill:var(--ink)`, `${F_HEX};fill:${st.okAlice ? "var(--alice)" : "var(--eve)"};font-weight:700`, D(600)), 460);
      }
    } else {
      note(`Muốn có một chữ ký hợp lệ cho đúng tài liệu này phải dò trong không gian băm ${WIDTH} bit: cỡ 10^${log10i(Number(HASH_SPACE))} ứng viên, ${humanSeconds(st.forgeSeconds)} ở ${Math.round(OPS_PER_SEC / 1e9)} tỉ phép mỗi giây. Bấm “Giả một chữ ký hợp lệ” để chạy thật một vòng dò.`);
      if (dur) late(() => pulse(R.sigL2, `${F_HEX};fill:var(--ink)`, `${F_HEX};fill:var(--eve);font-weight:700`, D(650)), 200);
    }

    stage.setAttribute("aria-label", ariaFor(st));
    return st;
  }

  function ariaFor(st) {
    return `Chữ ký số là phép luỹ thừa chạy ngược chiều: ${st.otherKey ? "khóa riêng của Bob" : "khóa riêng của Alice"} sinh chữ ký ${shortHex(st.sig, 5)} trên dấu vân tay ${shortHex(st.hRecv, 5)} của tài liệu ${st.chars} ký tự; khóa công khai e = ${st.alice.e} tái tạo ra ${shortHex(st.recovered, 5)}, ${st.okAlice ? `khớp đủ ${HEXN} ô hex` : `lệch ${st.nibbleVerDiff}/${HEXN} ô, ${st.bitsVerDiff} bit`}${st.tamperShown ? `, Eve đã sửa ký tự ở ô ${st.pos}` : ""}.`;
  }

  function telemetry() {
    const st = stateOf(s, step);
    const rows = [
      { k: "n = p·q", v: String(st.alice.n), tone: "gold" },
      { k: "bits(n)", v: bits(st.alice.n) },
      { k: "e (công khai)", v: String(st.alice.e) },
      { k: "d (khóa riêng của Alice)", v: String(st.alice.d) },
      { k: "khóa riêng đang dùng để ký", v: st.otherKey ? `của Bob · ${shortHex(st.bob.d, 5)}` : "của Alice", tone: st.otherKey ? "eve" : "alice" },
      { k: "tài liệu", v: `${st.chars} ký tự · ${st.bytes} byte` },
      { k: "dấu vân tay đã ký", v: shortHex(st.hSigned, 6) },
      { k: "dấu vân tay đang nhận", v: shortHex(st.hRecv, 6) },
      { k: "độ dài bản đem ký", v: `${st.payloadBits} bit · ${st.payloadCells} ô hex` },
      { k: "bit lệch giữa hai dấu (XOR)", v: `${st.bitsDocDiff}/${WIDTH} · ${st.nibbleDocDiff}/${HEXN} ô`, tone: st.bitsDocDiff ? "bad" : "ok" },
      { k: "chữ ký s", v: shortHex(st.sig, 5), tone: st.otherKey ? "eve" : "gold" },
      { k: "v = s^e mod n", v: shortHex(st.recovered, 6) },
      { k: "kiểm bằng khóa của Alice", v: st.okAlice ? "KHỚP" : "KHÔNG KHỚP", tone: st.okAlice ? "ok" : "bad" },
      { k: "kiểm bằng khóa của Bob", v: st.okBob ? "KHỚP (Bob ký)" : "KHÔNG KHỚP", tone: st.okBob ? "ok" : "bad" },
      { k: "h < n (dấu không bị dồn)", v: st.fits ? "có" : "không", tone: st.fits ? "ok" : "bad" },
      { k: "ứng viên phải thử để giả", v: `~10^${log10i(Number(HASH_SPACE))} · ${humanSeconds(st.forgeSeconds)}` },
      { k: "nếu dấu vân tay 256 bit", v: `~10^${log10i(st.realSeconds)} giây` },
    ];
    if (bruteInfo) {
      rows.push({ k: "đã băm thật (nút Giả)", v: `${bruteInfo.tries.toLocaleString("vi-VN")} ứng viên / ${bruteInfo.ms} ms`, tone: bruteInfo.hit ? "ok" : "" });
      rows.push({ k: "suy ra từ tốc độ đo được", v: humanSeconds(bruteInfo.projected), tone: bruteInfo.hit ? "ok" : "bad" });
    }
    return rows;
  }

  // Tìm thật: dựng trước một chứng thư bịa, rồi săn TÀI LIỆU có dấu vân tay khớp nó — chính là
  // bài toán kẻ giả mạo phải giải. Bấm nút là chạy vòng lặp thật, có trần để tab không đơ.
  function brute() {
    const st = stateOf(s, step);
    const fakeSig = modn(st.hSigned + 1n, st.alice.n);
    const target = modPow(fakeSig, st.alice.e, st.alice.n);
    const t0 = Date.now();
    let tries = 0;
    let hit = false;
    while (tries < BRUTE_CAP) {
      tries += 1;
      if (fnv1a(`${st.docText} | ${tries}`) === target) { hit = true; break; }
    }
    const ms = Math.max(1, Date.now() - t0);
    const rate = (tries / ms) * 1000;
    bruteInfo = { tries, ms, hit, projected: Number(HASH_SPACE) / rate };
    note(
      hit
        ? `Sau ${tries.toLocaleString("vi-VN")} tài liệu thử thì gặp một bản có dấu vân tay đúng bằng chứng thư bịa ${shortHex(target, 6)}: ${st.docText} | ${tries}.`
        : `Đã băm thật ${tries.toLocaleString("vi-VN")} tài liệu trong ${ms} ms — ${Math.round(rate).toLocaleString("vi-VN")} ứng viên mỗi giây — mà chưa bản nào khớp ${shortHex(target, 6)}. Phải thử cỡ 10^${log10i(Number(HASH_SPACE))} bản, tức ${humanSeconds(bruteSeconds(HASH_SPACE, rate))}.`,
      {
        warn: true,
        sub: `Ở ${Math.round(OPS_PER_SEC / 1e9)} tỉ phép/giây: ${humanSeconds(st.forgeSeconds)}; dấu vân tay ${REAL_HASH_BITS} bit: cỡ 10^${log10i(st.realSeconds)} giây.`,
      },
    );
    return { tries, ms, hit };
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
      const doc = DOCS[s.docIdx] || DOCS[0];
      s.posIdx = Math.max(0, Math.min(s.posIdx, doc.text.length - 1));
      s.pairIdx = Math.max(0, Math.min(s.pairIdx, KEYSETS.length - 1));
      return render(true);
    },
    get state() { return { ...s }; },
    get derived() { return stateOf(s, step); },
    telemetry,
    render,
    brute,
    step: () => step,
    destroy() { flush(); clear(stage); },
  };
}
