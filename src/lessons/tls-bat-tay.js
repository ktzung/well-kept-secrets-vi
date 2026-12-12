// Bài: Bắt tay TLS 1.3 (chương 04).
// Cái bắt tay chạy THẬT bằng BigInt: nhóm (p, g) là số nguyên tố an toàn nhỏ có thật,
// a và b do trình duyệt quay ngẫu nhiên mỗi lần đổi cỡ nhóm, khóa chung so khớp bằng phép
// so sánh BigInt, khóa phiên dẫn xuất bằng hàm trộn tự viết trong tệp này (FNV-1a 64 bit).
// Số bản ghi, số lượt, số ms và số giây phá khóa đều ĐẾM ra từ lịch trình mô hình hoá
// ở khối dưới — không ô nào gõ tay, không nút giả.

import { el, text, tween, fade, clear, easeOut, easeInOut, reducedMotion } from "../lib/stage.js";
import { modPow, bits, bruteSeconds, humanSeconds, discreteLog } from "../lib/modmath.js";

// ---------------------------------------------------------------- hằng số mô hình

// Sáu nhóm FFDH đồ chơi: p = 2q + 1 với cả p và q nguyên tố, g = h^2 mod p sinh ra nhóm
// con bậc q. Cỡ thật trong TLS là ffdhe2048 trở lên; ở đây dùng nhóm nhỏ để BigInt tính
// ra khóa trước khi mắt bạn đọc xong một câu. Cỡ nhóm chỉ được KHAI ở đây, bit đếm bằng
// bits(p) chứ không gõ.
const GROUPS = [47n, 263n, 2063n, 16487n, 131267n, 1048703n].map((p) => ({ p, g: 4n }));

const RATE = 1e4; // tốc độ dò giả định: 10^4 ứng viên mỗi giây — nói rõ là giả định
const REAL_BITS = 2048; // cỡ nhóm TLS thật đem ra đối chiếu
const SEC_PER_YEAR = 31536000; // số giây trong một năm
const LOG_CAP = 200000n; // trần phép thử của discreteLog để trình duyệt không treo
const KEY_BYTES = 16; // mỗi khóa dẫn xuất 16 byte = 32 ký số hex

// Lịch trình bản ghi của hai phiên bản. `enc` = bản ghi nằm sau chỗ khóa có hiệu lực.
// Chiều bay `dir`: cs = máy khách gửi, sc = máy chủ gửi. `leg` = lượt đi một chiều thứ k.
const PLAN13 = [
  { id: "ch", dir: "cs", leg: 0, recs: [{ n: "ClientHello", enc: false }] },
  {
    id: "sh", dir: "sc", leg: 1,
    recs: [
      { n: "ServerHello", enc: false },
      { n: "EncryptedExtensions", enc: true },
      { n: "Certificate", enc: true },
      { n: "CertificateVerify", enc: true },
      { n: "Finished", enc: true },
    ],
  },
  { id: "fin", dir: "cs", leg: 2, recs: [{ n: "Finished", enc: true }] },
  { id: "nst", dir: "sc", leg: 3, post: true, recs: [{ n: "NewSessionTicket", enc: true }] },
];
const PLAN12 = [
  { id: "ch", dir: "cs", leg: 0, recs: [{ n: "ClientHello", enc: false }] },
  {
    id: "sh", dir: "sc", leg: 1,
    recs: [
      { n: "ServerHello", enc: false },
      { n: "Certificate", enc: false },
      { n: "ServerKeyExchange", enc: false },
      { n: "ServerHelloDone", enc: false },
    ],
  },
  {
    id: "cke", dir: "cs", leg: 2,
    recs: [
      { n: "ClientKeyExchange", enc: false },
      { n: "ChangeCipherSpec", enc: false },
      { n: "Finished", enc: true },
    ],
  },
  {
    id: "sfin", dir: "sc", leg: 3,
    recs: [{ n: "ChangeCipherSpec", enc: false }, { n: "Finished", enc: true }],
  },
];

// Kế hoạch khóa dẫn xuất. 1.3 tách khóa bắt tay khỏi khóa dữ liệu và giữ một khóa cho vé
// phiên; 1.2 cắt một khối key_block duy nhất thành khóa ghi, khóa MAC và vectơ khởi tạo.
const KEYS13 = [
  { tag: "c_hs_traffic", label: "khóa bắt tay đi" },
  { tag: "s_hs_traffic", label: "khóa bắt tay về" },
  { tag: "c_ap_traffic", label: "khóa dữ liệu đi" },
  { tag: "s_ap_traffic", label: "khóa dữ liệu về" },
  { tag: "resumption_master", label: "khóa vé phiên" },
];
const KEYS12 = [
  { tag: "client_write_key", label: "khóa ghi máy khách" },
  { tag: "server_write_key", label: "khóa ghi máy chủ" },
  { tag: "client_mac_key", label: "khóa MAC máy khách" },
  { tag: "server_mac_key", label: "khóa MAC máy chủ" },
  { tag: "client_write_iv", label: "vectơ khởi tạo đi" },
  { tag: "server_write_iv", label: "vectơ khởi tạo về" },
];

const W = 960;
const H = 700;
// Khung dãy: hai đường sống, mỗi lượt đi một chiều hạ xuống thêm dy.
const SEQ = { cx: 254, sx: 706, y0: 228, dy: 56, top: 196, bot: 430 };
const ACT = { c: { x: 254, y: 96 }, s: { x: 706, y: 96 }, eve: { x: 480, y: 92 } };
// Lịch trình dạng dải thời gian cho bước 4.
const GT = { x0: 150, x1: 900, laneA: 276, laneB: 388, span: 236, bottom: 456 };
const NOTE_Y = 578;

const N = (v) => Number(v);
const toHex = (bytes) => bytes.map((b) => b.toString(16).padStart(2, "0")).join("");

// ---------------------------------------------------------------- hàm trộn tự viết
// FNV-1a 64 bit cộng bước tán xor-shift-multiply. Hàm của riêng bài này, dùng để minh hoạ
// "một bí mật chung -> nhiều khóa khác nhau"; TLS thật dùng HKDF-SHA256.

const MASK64 = (1n << 64n) - 1n;
const FNV_OFF = 14695981039346656037n;
const FNV_PRIME = 1099511628211n;

function fnv1a(bytes) {
  let h = FNV_OFF;
  for (const b of bytes) {
    h = (h ^ BigInt(b)) & MASK64;
    h = (h * FNV_PRIME) & MASK64;
  }
  return h;
}

function avalanche(x) {
  let h = x & MASK64;
  h ^= h >> 33n;
  h = (h * 0xff51afd7ed558ccdn) & MASK64;
  h ^= h >> 29n;
  h = (h * 0xc4ceb9fe1a85ec53n) & MASK64;
  h ^= h >> 32n;
  return h & MASK64;
}

function toBytes(v) {
  const out = [];
  let n = v < 0n ? -v : v;
  if (n === 0n) out.push(0);
  while (n > 0n) {
    out.push(Number(n & 0xffn));
    n >>= 8n;
  }
  return out.reverse();
}

function kdf(seedBytes, tag, len) {
  const lab = [];
  for (const ch of String(tag)) lab.push(ch.codePointAt(0) & 0xff);
  const out = [];
  for (let round = 0; out.length < len; round += 1) {
    const h = avalanche(fnv1a(seedBytes.concat(lab, [round])));
    for (let sh = 7n; sh >= 0n; sh -= 1n) out.push(Number((h >> (sh * 8n)) & 0xffn));
  }
  return out.slice(0, len);
}

// ---------------------------------------------------------------- số mũ tạm

// Số ngẫu nhiên đều trong [0, n). CSPRNG của trình duyệt; môi trường không có thì lùi về
// Math.random và lời giảng nói thẳng điều đó.
function randBelow(n) {
  const span = n <= 0n ? 1n : n;
  const need = Math.max(1, Math.ceil(bits(span) / 8));
  const buf = new Uint8Array(need);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(buf);
  else for (let i = 0; i < need; i += 1) buf[i] = Math.floor(Math.random() * 256);
  let v = 0n;
  for (const b of buf) v = (v << 8n) | BigInt(b);
  return v % span;
}

// Quay một lần cho mỗi cỡ nhóm rồi giữ nguyên: hai lời gọi model() trong cùng một lượt vẽ
// phải trả về đúng một bộ số, nếu không bảng số liệu và lời giảng sẽ mâu thuẫn.
let ephem = { key: -1, a: 2n, b: 2n };
function drawSecrets(idx, q) {
  if (ephem.key !== idx) {
    const room = q > 4n ? q - 3n : 1n;
    ephem = { key: idx, a: 2n + randBelow(room), b: 2n + randBelow(room) };
  }
  return ephem;
}

// ---------------------------------------------------------------- lịch trình

// leg = một lượt đi một chiều, τ = RTT/2. readyLeg đếm từ chiều bay của các bản ghi: lượt
// mà máy khách đã nhận đủ những gì nó buộc phải chờ, tức lúc bắt đầu gửi dữ liệu được.
function schedule(v12, early) {
  const flights = (v12 ? PLAN12 : PLAN13).map((f) => ({ ...f, recs: f.recs.map((r) => ({ ...r })) }));
  let earlyRecord = false;
  if (early && !v12) {
    flights[0].recs.push({ n: "early_data", enc: true });
    earlyRecord = true;
  }
  const blocking = flights.filter((f) => !f.post);
  const readyLeg = Math.max(...blocking.filter((f) => f.dir === "sc").map((f) => f.leg + 1));
  const legs = Math.max(...blocking.map((f) => f.leg + 1));
  const msgs = blocking.reduce((n, f) => n + f.recs.length, 0);
  const all = flights.flatMap((f) => f.recs);
  const firstEnc = all.findIndex((r) => r.enc);
  return {
    v12,
    flights,
    readyLeg,
    legs,
    msgs,
    flightsCount: blocking.length,
    rttCount: readyLeg / 2,
    earlyRecord,
    earlyLeg: earlyRecord ? 1 : null,
    firstEnc,
    totalRecs: all.length,
  };
}

// Tên dài dùng cho gói bay, tên gọn dùng cho dải thời gian — cùng suy ra từ mảng recs.
const flightName = (f) => {
  const head = f.recs[0].n;
  if (f.recs.some((r) => r.n === "early_data")) return `${head} + dữ liệu sớm`;
  const extra = f.recs.length - 1;
  return extra > 0 ? `${head} + ${extra} bản ghi` : head;
};

const flightTag = (f) => {
  const extra = f.recs.length - 1 - (f.recs.some((r) => r.n === "early_data") ? 1 : 0);
  const early = f.recs.some((r) => r.n === "early_data");
  return `${f.recs[0].n}${early ? " + sớm" : ""}${extra > 0 ? ` +${extra}` : ""}`;
};

// ---------------------------------------------------------------- trạng thái dẫn xuất

function model(s) {
  const idx = Math.max(0, Math.min(GROUPS.length - 1, Math.round(Number(s.gIdx))));
  const p = GROUPS[idx].p;
  const g = GROUPS[idx].g;
  const q = (p - 1n) / 2n;
  const { a, b } = drawSecrets(idx, q);
  const A = modPow(g, a, p);
  const B = modPow(g, b, p);
  const sAlice = modPow(B, a, p);
  const sBob = modPow(A, b, p);
  const match = sAlice === sBob;
  const groupGenOk = g !== 1n && modPow(g, q, p) === 1n;

  const rttMs = Math.max(2, Number(s.rtt) || 2);
  const v12 = Boolean(s.v12);
  const wantEarly = Boolean(s.early);
  const sched13 = schedule(false, wantEarly);
  const sched12 = schedule(true, wantEarly);
  const sched = v12 ? sched12 : sched13;
  const ms = (leg) => (leg * rttMs) / 2;

  const plan = v12 ? KEYS12 : KEYS13;
  const seed = toBytes(BigInt(sched.msgs)).concat(toBytes(sBob));
  const keys = plan.map((k) => ({ ...k, hex: toHex(kdf(seed, k.tag, KEY_BYTES)) }));
  const uniq = new Set(keys.map((k) => k.hex)).size;
  // Tự kiểm tra: cùng nhãn, cùng seed thì hàm trộn phải cho ra đúng xâu hex đang hiển thị.
  const probe = keys.find((k) => k.tag === (v12 ? KEYS12[0].tag : KEYS13[2].tag));
  const chainOk = !!probe && toHex(kdf(seed, probe.tag, KEY_BYTES)) === probe.hex;

  return {
    idx, p, g, q, a, b, A, B,
    shared: sBob,
    sharedCheck: sAlice,
    match,
    groupGenOk,
    groupBits: bits(p),
    subBits: bits(q),
    keyBits: bits(sBob),
    hexShared: toHex(toBytes(sBob)).padStart(8, "0"),
    groupList: GROUPS.map((x) => `${bits(x.p)} bit`),
    v12,
    wantEarly,
    earlyOn: sched.earlyRecord,
    earlyIgnored: wantEarly && v12,
    version: v12 ? "1.2" : "1.3",
    sched, sched13, sched12,
    rttMs,
    ms,
    totalMs: ms(sched.readyLeg),
    rtt13Ms: ms(sched13.readyLeg),
    rtt12Ms: ms(sched12.readyLeg),
    earlyMs: sched.earlyRecord ? rttMs / 2 : null,
    savedMs: ms(sched12.readyLeg) - ms(sched13.readyLeg),
    keys,
    keyCount: keys.length,
    keysUnique: uniq,
    chainOk,
    hexLen: KEY_BYTES * 2,
    candidates: q,
    bruteTxt: humanSeconds(bruteSeconds(q, RATE)),
    realLogYears: Math.round(REAL_BITS * Math.log10(2) - Math.log10(RATE) - Math.log10(SEC_PER_YEAR)),
    rateTxt: `10^${Math.round(Math.log10(RATE))}`,
    logCap: LOG_CAP,
    realBits: REAL_BITS,
  };
}

// ---------------------------------------------------------------- hợp đồng bài học

export const meta = {
  id: "tls-bat-tay",
  chapter: 4,
  title: "Bắt tay TLS 1.3",
  sub: "Hai máy chưa từng quen thoả thuận bí mật, dựng khóa, rồi vứt khóa đi — đếm từng lượt trên đường dây",
  minutes: 10,
};

export const initialState = { rtt: 30, v12: false, early: true, gIdx: 3 };

export function controls(s) {
  return [
    {
      type: "range", id: "rtt", label: "RTT một vòng (ms)", min: 2, max: 200, step: 2,
      value: s.rtt, fmt: (v) => `${v} ms`,
    },
    { type: "toggle", id: "v12", label: "TLS 1.2 thay vì 1.3", value: Boolean(s.v12) },
    { type: "toggle", id: "early", label: "Bật 0-RTT", value: Boolean(s.early) },
    {
      type: "range", id: "gIdx", label: "Cỡ nhóm DH", min: 0, max: GROUPS.length - 1, step: 1,
      value: s.gIdx,
      fmt: (v) => `${bits(GROUPS[Math.max(0, Math.min(GROUPS.length - 1, Math.round(Number(v))))].p)} bit`,
    },
    { type: "button", id: "brute", label: "Tính lại khóa tạm sau khi khóa dài hạn lộ" },
  ];
}

export const steps = [
  {
    id: "clienthello",
    kicker: "Gói đầu tiên",
    title: "ClientHello: liệt kê nhóm và chìa một key_share tạm",
    body: (st) =>
      `Máy khách mở kết nối và gửi ngay gói ClientHello. Trong gói ấy có danh sách nhóm mà nó biết dùng (${st.groupList.join(", ")}) kèm một key_share tạm: A = ${N(st.g)}^a mod ${N(st.p)} = ${N(st.A)}, với a = ${N(st.a)} vừa được trình duyệt quay ngẫu nhiên và không rời máy. Gọi là tạm vì giá trị đó thật nhưng chưa gắn với danh tính nào — chưa chữ ký, chưa chứng thư. Ngoài a ra thì chưa có gì bí mật: Eve chụp gói đầu tiên cũng chỉ đọc được những con số ai cũng đọc được, và phải chờ ${N(st.ms(1))} ms mới tới nơi.`,
  },
  {
    id: "serverhello",
    kicker: "Trả lời",
    title: "ServerHello: chọn nhóm, gửi key_share và chứng thư",
    body: (st) =>
      `Máy chủ đáp một gói dày hơn hẳn: ServerHello chốt nhóm ${st.groupBits} bit và đưa B = ${N(st.g)}^b mod ${N(st.p)} = ${N(st.B)}, kèm Certificate, CertificateVerify, Finished — ${N(st.sched.flights[1].recs.length)} bản ghi dồn vào một lượt. CertificateVerify là bằng chứng người ở đầu dây bên kia thật sự giữ khóa riêng của chứng thư, thứ mà gói đầu tiên còn thiếu. ${st.v12 ? "Ở TLS 1.2 cả bốn bản ghi này vẫn đi sáng rõ; khóa chỉ có hiệu lực từ ChangeCipherSpec lượt thứ ba." : "Từ ServerHello trở đi mọi bản ghi đều đã được mã hoá, nên Eve chỉ còn đếm được thời gian."} Gói hạ cánh sau ${N(st.ms(2))} ms với RTT bạn đang đặt ${N(st.rttMs)} ms.`,
  },
  {
    id: "khoachung",
    kicker: "Tự tính",
    title: "Hai đầu cùng dựng một thanh khóa",
    body: (st) =>
      `Không ai gửi khóa đi. Máy khách nâng B của máy chủ lên lũy thừa a, máy chủ nâng A của máy khách lên lũy thừa b, và hai kết quả phải bằng nhau: ${N(st.sharedCheck)} với ${N(st.shared)} — phép so sánh trong mô hình trả về "${st.match ? "khớp" : "LỖI MÔ HÌNH"}". Thanh khóa trên hình mọc từ hai phía và nối làm một chính là giá trị đó: ${N(st.keyBits)} bit, hex ${st.hexShared}. Đây vẫn là Diffie–Hellman thuần túy; điều bài này quan tâm là nó nằm ở đâu trong cái bắt tay và ai phải chờ nó.`,
  },
  {
    id: "litchinh",
    kicker: "Lịch trình",
    title: "Đếm lượt: 1.3 hết bao nhiêu RTT, 1.2 hết bao nhiêu",
    body: (st) =>
      `Giá của một cái bắt tay là số lượt chuyển nhân với RTT, và lượt thì đếm được từ lịch trình bản ghi. Đang mô phỏng ${st.version}: ${N(st.sched.msgs)} bản ghi dồn trong ${N(st.sched.flightsCount)} chuyến, máy khách đủ khóa sau ${N(st.sched.readyLeg)} lượt một chiều tức ${st.sched.rttCount} RTT = ${N(st.totalMs)} ms. Chạy song để so: 1.3 hết ${N(st.rtt13Ms)} ms (${st.sched13.rttCount} RTT), 1.2 hết ${N(st.rtt12Ms)} ms (${st.sched12.rttCount} RTT), chênh ${N(st.savedMs)} ms. 1.3 bỏ hẳn lượt đổi thông số riêng và cho máy chủ gửi khóa ngay cùng chứng thư, nên cắt được đúng một vòng.`,
  },
  {
    id: "khoaphien",
    kicker: "Dẫn xuất",
    title: "Một bí mật chung tách thành nhiều khóa có nhãn",
    body: (st) =>
      `Thanh khóa ${N(st.keyBits)} bit không được dùng thẳng. Từ nó mô hình trộn ra ${N(st.keyCount)} khóa đôi một khác nhau, mỗi khóa ${N(st.hexLen)} ký số hex (${KEY_BYTES} byte), bằng FNV-1a 64 bit tự viết trong bài cùng nhãn ASCII của từng khóa — TLS thật dùng HKDF-SHA256. Nhãn nào việc nấy: ${st.keys.map((k) => k.label).join(", ")}. ${st.v12 ? "TLS 1.2 cắt một khối key_block duy nhất nên số khóa nhiều hơn và phải chia cả vectơ khởi tạo." : "TLS 1.3 tách khóa bắt tay khỏi khóa dữ liệu ứng dụng: lấy được khóa bắt tay cũng không đọc được nội dung."} Trên hình ${N(st.keysUnique)} trên ${N(st.keyCount)} khóa khác nhau — đó là phép tự kiểm tra của mô hình.`,
  },
  {
    id: "vutkho",
    kicker: "Vứt đi",
    title: "Khóa tạm bị xoá, và cái giá khi khóa dài hạn lộ sau này",
    body: (st) =>
      `Hết phiên, a và b bị xoá — các node mang chúng trên hình biến mất thật khỏi cây SVG. Giả dụ Eve đã ghi lại cả buổi: trong tay cô ta chỉ còn p, g, A, B và chứng thư, muốn mở lại quá khứ thì phải dò lại số mũ tạm. Nhóm ${st.groupBits} bit của mô hình có ${N(st.candidates)} ứng viên, hết ${st.bruteTxt} ở ${st.rateTxt} phép/giây (con số giả định); cùng phép đếm ấy với nhóm ${N(st.realBits)} bit cho cỡ 10^${N(st.realLogYears)} năm. Đó là bí mật hướng trước: khóa dài hạn của máy chủ có lộ vào năm sau thì buổi hôm nay vẫn an toàn, vì bí mật tạm đã bị vứt và không có đường nào từ khóa dài hạn quay ngược về nó.`,
  },
  {
    id: "zerortt",
    kicker: "0-RTT",
    title: "Dữ liệu sớm đi kèm ClientHello — và bị phát lại",
    body: (st) =>
      st.earlyIgnored
        ? `Bạn đang bật TLS 1.2, mà 1.2 không có 0-RTT: công tắc "Bật 0-RTT" chỉ để lại một chỗ trống có nét đứt trên hình chứ không thêm bản ghi nào. Lịch trình vẫn là ${N(st.sched.msgs)} bản ghi, ${st.sched.rttCount} RTT, ${N(st.totalMs)} ms. Muốn thấy dữ liệu sớm thì tắt 1.2.`
        : `TLS 1.3 cho phép gửi dữ liệu ngay trong gói đầu tiên, không chờ bắt tay. ${st.wantEarly ? `Dữ liệu sớm tới máy chủ sau ${N(st.earlyMs)} ms — nửa vòng RTT, thay vì ${N(st.totalMs)} ms như gói bình thường.` : "Công tắc 0-RTT đang tắt nên dữ liệu đầu tiên chỉ đi sau ${N(st.totalMs)} ms."} Cái giá: gói early không chứa số dùng một lần do máy chủ chọn, nên Eve giữ bản rồi gửi lại y nguyên được — trên hình là hai bản giống hệt nhau hạ xuống hai thời điểm khác nhau. Máy chủ không có cách nào phân biệt hai bản đó với hai yêu cầu thật, nên ứng dụng phải tự chống phát lại cho những request có hiệu lực.`,
  },
];

// ---------------------------------------------------------------- vẽ

export function create(host) {
  const { stage } = host;
  let s = initialState;
  let step = 0;
  let runId = 0;
  let cancels = [];
  let timers = [];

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
    layer.top = el("g", { class: "l-top" });
    layer.mid = el("g", { class: "l-mid" });
    layer.low = el("g", { class: "l-low" });
    layer.hot = el("g", { class: "l-hot" });
    layer.note = el("g", { class: "l-note" });
    stage.append(layer.top, layer.mid, layer.low, layer.hot, layer.note);
  }

  function caption(line1, line2) {
    // Hai dòng nhãn nằm trên đỉnh đầu nhân vật (đầu Eve cao tới y = 71), nên mốc y phải
    // gọn trong dải 44/62 — lùi xuống 8 px là chữ cắt ngang vòng tròn.
    layer.top.append(text(line1, { x: W / 2, y: 44, "text-anchor": "middle", class: "cap big" }));
    if (line2) layer.top.append(text(line2, { x: W / 2, y: 62, "text-anchor": "middle", class: "cap" }));
  }

  function person(at, name, role, tone) {
    const grp = el("g", { transform: `translate(${at.x} ${at.y})` });
    grp.append(
      el("circle", { r: 21, class: `head ${tone}` }),
      el("path", { d: "M-31 46 C-31 22 31 22 31 46", class: `body ${tone}` }),
      text(name, { y: 70, "text-anchor": "middle", class: `name ${tone}` }),
      text(role, { y: 88, "text-anchor": "middle", class: "cap" }),
    );
    layer.top.appendChild(grp);
    return grp;
  }

  function actors(showEve) {
    person(ACT.c, "Alice", "trình duyệt", "alice");
    person(ACT.s, "Bob", "máy chủ", "bob");
    if (showEve) person(ACT.eve, "Eve", "ghi lại hết", "eve");
  }

  // Thước thời gian bên trái + hai đường sống. Mỗi lượt một chiều là một dòng nhãn mới,
  // nên nhãn lượt và nhãn gói đậu cách nhau 22 px — không đè nhau.
  function seqFrame(st, maxLeg, showEve) {
    actors(Boolean(showEve));
    for (const x of [SEQ.cx, SEQ.sx]) {
      layer.mid.append(el("path", { d: `M${x} ${SEQ.top} L${x} ${SEQ.bot}`, class: "wire" }));
    }
    for (let l = 0; l <= maxLeg; l += 1) {
      const y = SEQ.y0 + l * SEQ.dy;
      layer.mid.append(el("path", {
        d: `M${SEQ.cx - 8} ${y} L${SEQ.sx + 8} ${y}`,
        style: "stroke:var(--rule);stroke-width:1;opacity:0.5",
      }));
      layer.low.append(text(`lượt ${N(l)} · ${N(ms2ms(st, l))} ms`, { x: 46, y: y + 4, class: "cap" }));
    }
  }

  const ms2ms = (st, leg) => (leg * st.rttMs) / 2;

  function arrowHead(x, y, dir, tone) {
    return el("path", {
      d: `M${x} ${y} l${-14 * dir} -7 M${x} ${y} l${-14 * dir} 7`,
      style: `stroke:var(--${tone});stroke-width:2;fill:none`,
    });
  }

  // Vẽ mũi tên của một lượt bay, trả về bốn tọa độ để gói chạy theo. Lùi vào trong theo
  // chiều bay để hộp gói không bao giờ chạm mép hay chạm nhãn ở lề.
  function guide(f) {
    const x0 = f.dir === "cs" ? SEQ.cx : SEQ.sx;
    const x1 = f.dir === "cs" ? SEQ.sx : SEQ.cx;
    const dir = x1 > x0 ? 1 : -1;
    const y0 = SEQ.y0 + f.leg * SEQ.dy;
    const y1 = SEQ.y0 + (f.leg + 1) * SEQ.dy;
    const tone = f.dir === "cs" ? "alice" : "bob";
    layer.mid.append(
      el("path", { d: `M${x0} ${y0} L${x1} ${y1}`, style: `stroke:var(--${tone});stroke-width:1.2;opacity:0.4;fill:none` }),
      arrowHead(x1, y1, dir, tone),
    );
    return [x0, y0, x1, y1];
  }

  // Gói bay. Bất biến 10: transform khởi tạo phải nằm TRONG el() trước khi node vào cây.
  // Bất biến 11: mỗi lượt bay một mức y riêng, nên không hai gói nào chung điểm đậu.
  function fly(at, label, tone, opts = {}, onDone) {
    const { stack = 0, dur = 760, wide = 0 } = opts;
    const [x0, y0, x1, y1] = at;
    const w = 26 + label.length * 8 + wide;
    const g = el("g", { class: `packet ${tone}`, transform: `translate(${x0} ${y0})` });
    for (let i = stack; i >= 1; i -= 1) {
      g.append(el("rect", {
        x: -w / 2 + 7, y: -13 - i * 7, width: w - 14, height: 26, rx: 12,
        style: "fill:var(--bg);stroke:var(--rule);stroke-width:1",
      }));
    }
    g.append(
      el("rect", { x: -w / 2, y: -13, width: w, height: 26, rx: 12 }),
      text(label, { y: 5, "text-anchor": "middle", class: "packet-label" }),
    );
    layer.hot.appendChild(g);
    cancels.push(tween({
      from: 0, to: 1, dur: reducedMotion() ? 0 : dur, ease: easeInOut,
      step: (v) => g.setAttribute("transform", `translate(${x0 + (x1 - x0) * v} ${y0 + (y1 - y0) * v})`),
      done: () => {
        fade(g, { from: 1, to: 0, dur: reducedMotion() ? 0 : 300 });
        const h = setTimeout(() => { g.remove(); if (onDone) onDone(); }, reducedMotion() ? 0 : 340);
        timers.push(h);
      },
    }));
    return g;
  }

  // Nhãn đậu ở lề: "c" = lề trái (chỗ đường sống máy khách), "s" = lề phải.
  function stamp(side, y, label, tone) {
    const left = side === "c";
    const node = text(label, {
      x: left ? 46 : W - 46, y, "text-anchor": left ? "start" : "end", class: "cap",
    });
    node.setAttribute("style", `fill:var(--${tone})`);
    layer.low.appendChild(node);
    fade(node, { from: 0, to: 1, dur: reducedMotion() ? 0 : 300 });
    return node;
  }

  function chipAt(x, y, label, tone, opts = {}) {
    const { dashed = false, fill = "var(--panel)", parent = layer.mid } = opts;
    const w = 22 + label.length * 8;
    const g = el("g", { transform: `translate(${x} ${y})` });
    g.append(
      el("rect", {
        x: -w / 2, y: -14, width: w, height: 28, rx: 11,
        style: `fill:${fill};stroke:var(--${tone});stroke-width:1.5${dashed ? ";stroke-dasharray:5 4" : ""}`,
      }),
      text(label, { y: 5, "text-anchor": "middle", class: "packet-label" }),
    );
    parent.appendChild(g);
    return g;
  }

  // Dải bản ghi dưới hình: xếp từ mảng recs, tự ngắt dòng theo bề rộng 840. Trả về vị trí
  // từng chip để nơi gọi dán nhãn "mã hoá từ đây" đúng chỗ.
  function manifest(recs, yStart, firstEncIndex) {
    const gap = 12;
    const rows = [];
    let row = [];
    let w = 0;
    const placed = [];
    for (const r of recs) {
      const cw = 24 + r.n.length * 8;
      if (row.length && w + gap + cw > 840) { rows.push(row); row = []; w = 0; }
      row.push({ r, cw });
      w += cw + gap;
    }
    if (row.length) rows.push(row);
    rows.forEach((rw, ri) => {
      const total = rw.reduce((n, x) => n + x.cw, 0) + gap * (rw.length - 1);
      let x = (W - total) / 2;
      for (const item of rw) {
        const cx = x + item.cw / 2;
        x += item.cw + gap;
        const y = yStart + ri * 34;
        const g = el("g", { transform: `translate(${cx} ${y})` });
        g.append(
          el("rect", {
            x: -item.cw / 2, y: -13, width: item.cw, height: 26, rx: 9,
            style: item.r.enc
              ? "fill:var(--panel);stroke:var(--gold);stroke-width:1.5"
              : "fill:var(--bg);stroke:var(--rule);stroke-width:1.5;stroke-dasharray:5 4",
          }),
          text(item.r.n, { y: 4, "text-anchor": "middle", class: "packet-label" }),
        );
        layer.low.appendChild(g);
        fade(g, { from: 0, to: 1, dur: reducedMotion() ? 0 : 340 });
        placed.push({ x: cx, y, node: g, enc: item.r.enc, first: item.r.enc && recs.indexOf(item.r) === firstEncIndex });
      }
    });
    return { rows: rows.length, placed, bottom: yStart + (rows.length - 1) * 34 };
  }

  function wrapWords(str, max) {
    const lines = [];
    let ln = "";
    for (const word of String(str).split(" ")) {
      if (ln && (ln + " " + word).length > max) { lines.push(ln); ln = word; }
      else ln = ln ? `${ln} ${word}` : word;
    }
    if (ln) lines.push(ln);
    return lines.slice(0, 3);
  }

  function note(str, opts = {}) {
    const { warn = false, sub = null } = opts;
    clear(layer.note);
    const lines = wrapWords(str, 86);
    const t = el("text", { x: W / 2, y: NOTE_Y, "text-anchor": "middle", class: warn ? "note warn" : "note" });
    lines.forEach((ln, i) => t.appendChild(el("tspan", { x: W / 2, dy: i === 0 ? 0 : 20 }, ln)));
    layer.note.appendChild(t);
    fade(t, { dur: reducedMotion() ? 0 : 260 });
    if (sub) {
      layer.note.append(text(sub, {
        x: W / 2, y: Math.min(NOTE_Y + lines.length * 20 + 12, 652), "text-anchor": "middle", class: "note sub",
      }));
    }
  }

  // ---------------------------------------------------------------- bước 1, 2: gói bay

  function stepClientHello(st, animate, late) {
    caption("bước 1 — gói đầu tiên đi trần", `nhóm hỗ trợ: ${st.groupList.join(" · ")}`);
    seqFrame(st, 1, false);
    const ch = st.sched.flights[0];
    const at = guide(ch);
    const go = () => fly(at, flightName(ch), "alice", { dur: 780 }, () => {
      stamp("s", SEQ.dy + SEQ.y0 + 22, `đã tới máy chủ sau ${N(st.ms(1))} ms`, "bob");
    });
    if (animate) late(go, 220); else go();
    manifest([
      { n: "supported_groups", enc: false },
      { n: "key_share: A tạm", enc: false },
      { n: "cipher_suites", enc: false },
    ], 466, -1);
    layer.low.append(
      text(`A = ${N(st.g)}^${N(st.a)} mod ${N(st.p)} = ${N(st.A)}`, { x: W / 2, y: 514, "text-anchor": "middle", class: "cap big" }),
      text(`a = ${N(st.a)} nằm lại trong máy, chưa từng lên mạng`, { x: W / 2, y: 536, "text-anchor": "middle", class: "cap" }),
    );
    note(`trên dây lúc này mới có ${N(st.sched.flights[0].recs.length)} bản ghi, ${N(st.ms(1))} ms nữa mới tới máy chủ`, {
      sub: `nhóm trên hình là nhóm đồ chơi ${st.groupBits} bit để ra số ngay; TLS thật dùng nhóm từ ${N(st.realBits)} bit`,
    });
  }

  function stepServerHello(st, animate, late) {
    const v13 = !st.v12;
    caption(
      v13 ? "bước 2 — một gói dày, và mã hoá bắt đầu từ giữa gói" : "bước 2 — TLS 1.2: cũng những bản ghi ấy nhưng đi sáng rõ",
      `máy chủ chốt nhóm ${st.groupBits} bit · B = ${N(st.B)}`,
    );
    seqFrame(st, 2, false);
    const shown = st.sched.flights.filter((f) => f.leg <= 1);
    const ch = shown[0];
    const sh = shown[1];
    guide(ch);
    stamp("s", SEQ.y0 + SEQ.dy + 22, flightName(ch), "alice");
    const at = guide(sh);
    const firstEncInFlight = sh.recs.findIndex((r) => r.enc);
    const go = () => fly(at, flightName(sh), "bob", { stack: 4, dur: 820, wide: 34 }, () => {
      const m = manifest(sh.recs, 466, firstEncInFlight);
      const bracket = m.placed.find((q) => q.first);
      if (bracket) {
        layer.low.append(
          el("path", {
            d: `M${bracket.x - 4} ${bracket.y - 20} L${bracket.x - 4} ${bracket.y - 34} L${bracket.x + 120} ${bracket.y - 34}`,
            style: "stroke:var(--gold);stroke-width:1.5;fill:none",
          }),
          text("mã hoá từ đây", { x: bracket.x + 6, y: bracket.y - 42, class: "cap", style: "fill:var(--gold)" }),
        );
        stamp("c", SEQ.y0 + 2 * SEQ.dy + 22, `đủ khóa sau ${N(st.ms(2))} ms`, "gold");
      } else {
        stamp("c", SEQ.y0 + 2 * SEQ.dy + 22, "1.2: chưa mã hoá bản ghi nào trong gói này", "eve");
      }
    });
    if (animate) late(go, 260); else go();
    const encCount = sh.recs.filter((r) => r.enc).length;
    note(
      v13
        ? `ServerHello vẫn sáng rõ, ${N(encCount)} bản ghi sau nó đã mã hoá — từ đây Eve chỉ đếm được thời gian`
        : `1.2 để lộ cả Certificate lẫn ServerKeyExchange; ${N(encCount)} trên ${N(st.sched.msgs)} bản ghi là có mã hoá`,
      { sub: `tổng cộng ${N(st.sched.msgs)} bản ghi, ${N(st.sched.legs)} lượt một chiều, ${N(st.totalMs)} ms cho tới lúc gửi dữ liệu` },
    );
  }

  // ---------------------------------------------------------------- bước 3: thanh khóa

  function stepSharedKey(st, animate, late) {
    caption("bước 3 — không ai gửi khóa đi, hai đầu cùng dựng một khóa", `nhóm ${st.groupBits} bit · p = ${N(st.p)} · g = ${N(st.g)}`);
    actors(false);
    const cards = [
      { x: SEQ.cx, tone: "alice", head: "máy khách", lines: [`nhận B = ${N(st.B)}`, `giữ kín a = ${N(st.a)}`, `tính B^a mod p`] },
      { x: SEQ.sx, tone: "bob", head: "máy chủ", lines: [`nhận A = ${N(st.A)}`, `giữ kín b = ${N(st.b)}`, `tính A^b mod p`] },
    ];
    for (const c of cards) {
      layer.top.append(text(c.head, { x: c.x, y: 206, "text-anchor": "middle", class: "cap big", style: `fill:var(--${c.tone})` }));
      c.lines.forEach((ln, i) => layer.top.append(
        text(ln, { x: c.x, y: 236 + i * 22, "text-anchor": "middle", class: "cap" }),
      ));
      layer.mid.append(el("path", { d: `M${c.x - 96} ${SEQ.y0 - 12} L${c.x + 96} ${SEQ.y0 - 12}`, style: "stroke:var(--rule);stroke-width:1" }));
    }
    const barY = 312;
    const half = (SEQ.sx - SEQ.cx) / 2;
    const left = el("rect", { x: SEQ.cx, y: barY, width: 0, height: 26, rx: 6 });
    left.setAttribute("style", "fill:var(--alice);opacity:0.85");
    const right = el("rect", { x: SEQ.sx, y: barY, width: 0, height: 26, rx: 6 });
    right.setAttribute("style", "fill:var(--bob);opacity:0.85");
    layer.mid.append(left, right);
    const finish = () => {
      left.setAttribute("width", String(half));
      right.setAttribute("x", String(SEQ.sx - half));
      right.setAttribute("width", String(half));
      layer.low.append(
        text(`0x${st.hexShared}`, { x: W / 2, y: 366, "text-anchor": "middle", class: "cap big" }),
        text(`khóa chung s = ${N(st.shared)} · ${N(st.keyBits)} bit`, { x: W / 2, y: 388, "text-anchor": "middle", class: "cap" }),
      );
      const badge = chipAt(W / 2, 424, st.match ? "khớp" : "LỖI MÔ HÌNH", st.match ? "alice" : "eve");
      badge.append(el("path", {
        d: "M-48 0 l6 8 l13 -17", style: `stroke:var(--${st.match ? "alice" : "eve"});stroke-width:2.5;fill:none`,
      }));
      layer.low.append(
        text(`phép so sánh thật: B^a ≡ A^b (mod ${N(st.p)}) → ${st.match ? "đúng" : "sai"}`, {
          x: W / 2, y: 470, "text-anchor": "middle", class: "cap",
        }),
        text(`khóa chưa từng nằm trên đường dây, chỉ có A và B đi qua`, { x: W / 2, y: 494, "text-anchor": "middle", class: "note sub" }),
      );
    };
    if (animate) {
      cancels.push(tween({
        from: 0, to: half, dur: reducedMotion() ? 0 : 720, ease: easeOut,
        step: (v) => {
          const w = Math.max(0, v);
          left.setAttribute("width", String(w));
          right.setAttribute("x", String(SEQ.sx - w));
          right.setAttribute("width", String(w));
        },
        done: () => late(finish, 60),
      }));
    } else finish();
    note(`thanh khóa mọc từ hai phía và nối làm một tại ${N(st.shared)}`, {
      sub: `a và b do trình duyệt quay khi bạn đổi cỡ nhóm; TLS thật lấy ngẫu nhiên từ hệ điều hành`,
    });
  }

  // ---------------------------------------------------------------- bước 4: hai làn lịch trình

  function stepSchedule(st, animate) {
    caption(
      "bước 4 — hai lịch trình trên cùng một thước thời gian",
      `RTT một vòng ${N(st.rttMs)} ms · một lượt đi một chiều ${N(st.rttMs / 2)} ms`,
    );
    const lanes = [
      { key: "1.3", sched: st.sched13, top: GT.laneA, tone: "alice", on: !st.v12 },
      { key: "1.2", sched: st.sched12, top: GT.laneB, tone: "bob", on: st.v12 },
    ];
    const span = Math.max(...lanes.map((l) => l.sched.flights[l.sched.flights.length - 1].leg + 1));
    const legW = (GT.x1 - GT.x0) / span;
    const xAt = (leg) => GT.x0 + leg * legW;

    for (let l = 0; l <= span / 2; l += 1) {
      const x = xAt(l * 2);
      layer.mid.append(el("path", {
        d: `M${x} ${GT.span} L${x} ${GT.bottom}`, style: "stroke:var(--rule);stroke-width:1;stroke-dasharray:4 5",
      }));
      const anchor = l === 0 ? "start" : x > GT.x1 - 90 ? "end" : "middle";
      layer.top.append(text(
        l === 0 ? `${N(st.ms(0))} ms` : `${N(l)} RTT · ${N(l * st.rttMs)} ms`,
        { x: anchor === "end" ? GT.x1 : x, y: 230, "text-anchor": anchor, class: "cap" },
      ));
    }

    const tracked = [];
    for (const lane of lanes) {
      layer.top.append(text(`TLS ${lane.key}${lane.on ? " — đang mô phỏng" : ""}`, {
        x: 46, y: lane.top - 26, class: "cap big", style: lane.on ? "fill:var(--ink)" : "fill:var(--ink-2)",
      }));
      const sum = text("", { x: 46, y: lane.top + 38, class: "cap" });
      layer.top.append(sum);
      const items = [];
      for (const f of lane.sched.flights) {
        const x = xAt(f.leg);
        const w = legW - 10;
        const bar = el("rect", { x, y: lane.top, width: 0, height: 20, rx: 6 });
        bar.setAttribute("style", f.post
          ? "fill:var(--bg);stroke:var(--rule);stroke-width:1.5;stroke-dasharray:5 4"
          : `fill:var(--${lane.tone});opacity:${lane.on ? 0.85 : 0.35}`);
        layer.mid.appendChild(bar);
        const nm = text(flightTag(f), { x: x + w / 2, y: lane.top - 6, "text-anchor": "middle", class: "cap" });
        nm.style.opacity = "0";
        layer.top.appendChild(nm);
        items.push({ f, bar, nm, x, w });
      }
      const rx = xAt(lane.sched.readyLeg);
      layer.low.append(
        el("path", { d: `M${rx} ${lane.top + 22} L${rx} ${lane.top + 32}`, style: "stroke:var(--gold);stroke-width:2" }),
      );
      const readyAnchor = rx > GT.x1 - 130 ? "end" : "middle";
      const tick = text(`đủ khóa gửi dữ liệu: ${N(ms2ms(st, lane.sched.readyLeg))} ms`, {
        x: readyAnchor === "end" ? GT.x1 : rx, y: lane.top + 58, "text-anchor": readyAnchor, class: "cap",
      });
      tick.style.opacity = "0";
      layer.low.append(tick);
      if (lane.key === "1.3" && st.earlyOn) {
        layer.low.append(text(`dữ liệu sớm tới: ${N(st.earlyMs)} ms`, {
          x: xAt(1), y: lane.top + 58, "text-anchor": "middle", class: "cap", style: "fill:var(--eve)",
        }));
      }
      tracked.push({ lane, items, sum, tick });
    }

    const marker = el("g", { transform: `translate(${GT.x0} 0)` });
    marker.append(
      el("path", { d: `M0 ${GT.span} L0 ${GT.bottom}`, style: "stroke:var(--gold);stroke-width:1.5" }),
      el("circle", { cy: GT.span - 6, r: 5, style: "fill:var(--gold)" }),
    );
    layer.hot.appendChild(marker);

    const paint = (T) => {
      for (const tr of tracked) {
        for (const it of tr.items) {
          const k = Math.max(0, Math.min(1, T - it.f.leg));
          it.bar.setAttribute("width", String(Math.max(0, it.w * k)));
          if (k > 0.1) it.nm.style.opacity = "1";
        }
        const seen = Math.min(T, tr.lane.sched.readyLeg);
        tr.sum.textContent = `${N(tr.lane.sched.msgs)} bản ghi · ${N(seen / 2)} RTT · ${N(ms2ms(st, seen))} ms`;
      }
    };
    const finish = () => {
      paint(span);
      for (const tr of tracked) {
        tr.sum.textContent = `${N(tr.lane.sched.msgs)} bản ghi · ${tr.lane.sched.rttCount} RTT · ${N(ms2ms(st, tr.lane.sched.readyLeg))} ms`;
        tr.tick.style.opacity = "1";
      }
      layer.low.append(text(
        `1.3 cắt được ${N(st.savedMs)} ms: ${N(st.sched12.flightsCount)} chuyến rút còn ${N(st.sched13.flightsCount)}`,
        { x: W / 2, y: 486, "text-anchor": "middle", class: "cap big", style: "fill:var(--gold)" },
      ));
    };
    if (animate) {
      cancels.push(tween({
        from: 0, to: span, dur: reducedMotion() ? 0 : 820, ease: easeInOut,
        step: (T) => {
          marker.setAttribute("transform", `translate(${xAt(Math.min(T, span))} 0)`);
          paint(T);
        },
        done: finish,
      }));
    } else finish();
    note(
      st.v12
        ? `đang mô phỏng 1.2: ${N(st.sched12.msgs)} bản ghi, ${st.sched12.rttCount} RTT = ${N(st.rtt12Ms)} ms`
        : `đang mô phỏng 1.3: ${N(st.sched13.msgs)} bản ghi, ${st.sched13.rttCount} RTT = ${N(st.rtt13Ms)} ms`,
      { sub: "kéo thanh RTT và hai con số cùng trôi — cả hai đều đếm từ lịch trình bản ghi, không gõ tay" },
    );
  }

  // ---------------------------------------------------------------- bước 5: khóa dẫn xuất

  function stepKeys(st, animate, late) {
    caption(
      st.v12 ? "bước 5 — 1.2 cắt một khối thành khóa ghi, MAC và vectơ khởi tạo" : "bước 5 — khóa bắt tay và khóa dữ liệu đi hai đường riêng",
      `hàm trộn của bài: FNV-1a 64 bit tự viết · TLS thật: HKDF-SHA256`,
    );
    const parentY = 116;
    const bar = el("rect", { x: W / 2 - 190, y: parentY, width: 380, height: 28, rx: 8 });
    bar.setAttribute("style", "fill:var(--gold);opacity:0.85");
    layer.mid.append(bar);
    layer.top.append(text(
      `bí mật chung ${N(st.keyBits)} bit · 0x${st.hexShared}`,
      { x: W / 2, y: parentY + 50, "text-anchor": "middle", class: "cap big" },
    ));
    const dy = st.v12 ? 46 : 54;
    const y0 = parentY + 96;
    st.keys.forEach((k, i) => {
      const y = y0 + i * dy;
      layer.mid.append(el("path", {
        d: `M${W / 2 - 160 + i * 66} ${parentY + 30} L${456} ${y - 6}`,
        style: "stroke:var(--rule);stroke-width:1;opacity:0.6",
      }));
      const row = el("g", { transform: `translate(0 ${y})` });
      const fill = el("rect", { x: 460, y: -15, width: 0, height: 24, rx: 5 });
      fill.setAttribute("style", "fill:var(--bg);stroke:var(--rule);stroke-width:1");
      row.append(
        fill,
        text(k.label, { x: 170, y: 0, class: "cap" }),
        text(k.tag, { x: 170, y: 18, class: "note sub" }),
        text(k.hex, { x: 470, y: 2, class: "cap", style: "fill:var(--gold)" }),
      );
      row.style.opacity = "0";
      layer.mid.appendChild(row);
      const reveal = () => {
        row.style.opacity = "1";
        cancels.push(tween({
          from: 0, to: 252, dur: reducedMotion() ? 0 : 420, ease: easeOut,
          step: (v) => fill.setAttribute("width", String(Math.max(0, v))),
        }));
      };
      if (animate) late(reveal, 140 + i * 130); else reveal();
    });
    layer.low.append(text(
      `${N(st.keysUnique)} trên ${N(st.keyCount)} khóa khác nhau đôi một · kiểm tra hàm trộn: ${st.chainOk ? "ổn định" : "LỖI MÔ HÌNH"}`,
      { x: W / 2, y: Math.min(y0 + st.keys.length * dy + 12, 552), "text-anchor": "middle", class: "cap" },
    ));
    note(
      `cùng một bí mật chung, ${N(st.keyCount)} khóa mang nhãn, ${N(st.hexLen)} ký số hex mỗi khóa`,
      {
        sub: st.v12
          ? "1.2 trộn hai chiều trong một khối: tách sai là hai bên không đọc được nhau"
          : "khóa bắt tay không mở được dữ liệu ứng dụng, khóa dữ liệu không mở được vé phiên",
      },
    );
  }

  // ---------------------------------------------------------------- bước 6: vứt khóa tạm

  function stepDiscard(st, animate, late) {
    caption("bước 6 — hết phiên, vứt số mũ tạm", `nhóm ${st.groupBits} bit · mỗi số mũ có ${N(st.q)} ứng viên`);
    actors(true);
    const chips = [
      { n: `a = ${N(st.a)}`, tone: "alice" },
      { n: `b = ${N(st.b)}`, tone: "bob" },
      { n: `s = ${N(st.shared)}`, tone: "gold" },
    ];
    const nodes = chips.map((c, i) => chipAt(128 + i * 122, 220, c.n, c.tone));
    const wipe = () => {
      for (const nd of nodes) {
        fade(nd, { from: 1, to: 0, dur: reducedMotion() ? 0 : 460 });
        const h = setTimeout(() => nd.remove(), reducedMotion() ? 0 : 500);
        timers.push(h);
      }
      const h2 = setTimeout(() => {
        layer.mid.append(
          el("path", { d: "M60 220 L372 220", style: "stroke:var(--eve);stroke-width:2;stroke-dasharray:6 5" }),
          text("đã xoá khỏi bộ nhớ", { x: 216, y: 246, "text-anchor": "middle", class: "cap", style: "fill:var(--eve)" }),
        );
      }, reducedMotion() ? 0 : 520);
      timers.push(h2);
    };
    if (animate) late(wipe, 320); else wipe();

    layer.top.append(
      text("Eve giữ lại", { x: 640, y: 206, "text-anchor": "middle", class: "cap big" }),
      text(`p · g · A · B · chứng thư · ${st.v12 ? "cả bản mã sáng rõ" : "bản mã đã khóa"}`, {
        x: 640, y: 228, "text-anchor": "middle", class: "cap",
      }),
      text("không có a và b", { x: 640, y: 250, "text-anchor": "middle", class: "cap", style: "fill:var(--alice)" }),
    );
    layer.low.append(
      text(`khóa dài hạn của máy chủ (${st.v12 ? "dùng để ký và trao đổi" : "chỉ dùng để ký ở CertificateVerify"}) lộ sau này cũng không đủ`, {
        x: W / 2, y: 300, "text-anchor": "middle", class: "cap",
      }),
      text(`còn phải dò số mũ tạm: ${N(st.candidates)} ứng viên → ${st.bruteTxt} ở ${st.rateTxt} phép/giây (giả định)`, {
        x: W / 2, y: 326, "text-anchor": "middle", class: "cap big", style: "fill:var(--eve)",
      }),
      text(`nhóm đồ chơi ${st.groupBits} bit thì trong tầm tay; nhóm ${N(st.realBits)} bit của TLS thật: cỡ 10^${N(st.realLogYears)} năm`, {
        x: W / 2, y: 352, "text-anchor": "middle", class: "cap",
      }),
    );
    const verdict = chipAt(W / 2, 400, "buổi cũ vẫn an toàn → bí mật hướng trước", "alice");
    verdict.style.opacity = "0";
    if (animate) late(() => fade(verdict, { from: 0, to: 1, dur: reducedMotion() ? 0 : 360 }), 640);
    else verdict.style.opacity = "1";
    layer.low.append(text(
      `kiểm tra mô hình: g cấp ${N(st.q)} trong nhóm mod ${N(st.p)} → ${st.groupGenOk ? "đúng" : "sai"}`,
      { x: W / 2, y: 446, "text-anchor": "middle", class: "note sub" },
    ));
    note(
      `các node mang a, b, s vừa bị gỡ thật khỏi sơ đồ — đúng như máy khách vứt chúng lúc đóng phiên`,
      { sub: `bấm "Tính lại khóa tạm" để chạy phép vét cạn thật trên nhóm đang chọn` },
    );
  }

  // ---------------------------------------------------------------- bước 7: 0-RTT và phát lại

  function stepZeroRtt(st, animate, late) {
    const v13 = !st.v12;
    caption(
      "bước 7 — 0-RTT: gửi dữ liệu trước khi bắt tay xong",
      st.wantEarly && v13
        ? `dữ liệu sớm tới sau ${N(st.earlyMs)} ms · bắt tay hoàn tất sau ${N(st.rtt13Ms)} ms`
        : `dữ liệu đầu tiên chỉ đi sau ${N(st.totalMs)} ms`,
    );
    const visible = st.sched.flights.filter((f) => !f.post && f.leg <= 2 && f.leg > 0);
    seqFrame(st, 2, true);
    visible.forEach((f) => guide(f));
    const first = st.sched.flights[0];
    const at = guide(first);

    const replay = () => {
      if (!(st.wantEarly && v13)) {
        stamp(v13 ? "s" : "c", SEQ.y0 + SEQ.dy + 22, v13 ? "0-RTT đang tắt" : "1.2 không có dữ liệu sớm", "eve");
        return;
      }
      layer.mid.append(
        el("path", {
          d: `M${ACT.eve.x} ${ACT.eve.y + 96} L${ACT.eve.x} ${SEQ.y0 + SEQ.dy / 2}`,
          style: "stroke:var(--eve);stroke-width:1.2;stroke-dasharray:3 4;fill:none",
        }),
      );
      const levels = [SEQ.y0 + SEQ.dy + 12, SEQ.y0 + 2 * SEQ.dy + 12];
      const send = (i) => {
        if (i >= levels.length) {
          layer.low.append(text(
            `máy chủ nhận ${N(levels.length)} bản giống hệt nhau, cùng số dùng một lần`,
            { x: W / 2, y: 470, "text-anchor": "middle", class: "cap", style: "fill:var(--eve)" },
          ));
          return;
        }
        fly([ACT.eve.x, levels[i] - 26, SEQ.sx - 30, levels[i]], `early — bản ${N(i + 1)}`, "eve", { dur: 620 }, () => {
          stamp("s", levels[i] + 34, `phát lại lần ${N(i + 1)}`, "eve");
          send(i + 1);
        });
      };
      send(0);
    };

    const go = () => fly(at, flightName(first), "alice", { dur: 780, wide: st.wantEarly && v13 ? 100 : 0 }, () => {
      stamp("s", SEQ.y0 + SEQ.dy + 22, st.wantEarly && v13 ? "dữ liệu sớm đã tới máy chủ" : "đã tới máy chủ", "bob");
      if (st.earlyIgnored) {
        const ghost = chipAt(ACT.eve.x, SEQ.y0 + SEQ.dy / 2, "chỗ trống của dữ liệu sớm", "eve", { dashed: true, fill: "var(--bg)" });
        ghost.style.opacity = "0.95";
      }
      replay();
    });
    if (animate) late(go, 220); else go();
    note(
      st.wantEarly && v13
        ? "đánh đổi: nhanh hơn nửa vòng RTT, đổi lại gói early có thể bị Eve giữ rồi gửi lại"
        : `0-RTT ${st.wantEarly ? "bật nhưng TLS 1.2 không hỗ trợ" : "đang tắt"}: lịch trình vẫn ${N(st.sched.msgs)} bản ghi`,
      {
        warn: st.wantEarly && v13,
        sub: `đếm từ lịch trình: ${N(st.sched.legs)} lượt một chiều, ${st.sched.rttCount} RTT, ${N(st.totalMs)} ms · chống phát lại là việc của ứng dụng`,
      },
    );
  }

  // ---------------------------------------------------------------- dựng hình

  function render(animate = true) {
    flush();
    const st = model(s);
    const token = runId;
    const late = (fn, delay) => {
      if (!animate || reducedMotion()) { fn(); return null; }
      const h = setTimeout(() => {
        timers = timers.filter((t) => t !== h);
        if (token === runId) fn();
      }, delay);
      timers.push(h);
      return h;
    };
    clear(layer.top);
    clear(layer.mid);
    clear(layer.low);
    clear(layer.hot);
    clear(layer.note);
    stage.setAttribute("aria-label", ariaFor(st));
    if (step === 0) stepClientHello(st, animate, late);
    else if (step === 1) stepServerHello(st, animate, late);
    else if (step === 2) stepSharedKey(st, animate, late);
    else if (step === 3) stepSchedule(st, animate);
    else if (step === 4) stepKeys(st, animate, late);
    else if (step === 5) stepDiscard(st, animate, late);
    else stepZeroRtt(st, animate, late);
    return st;
  }

  function ariaFor(st) {
    const head = `Bắt tay TLS ${st.version} với nhóm ${st.groupBits} bit, p=${N(st.p)}, g=${N(st.g)}: máy khách đưa A=${N(st.A)}, máy chủ đưa B=${N(st.B)}`;
    if (step === 0) return `${head}. Gói ClientHello đang bay từ máy khách tới máy chủ, chưa có bản ghi nào được mã hoá.`;
    if (step === 1) return `${head}. Máy chủ trả ${flightName(st.sched.flights[1])}; mã hoá bắt đầu từ bản ghi thứ ${N(st.sched.firstEnc + 1)} trong lịch trình.`;
    if (step === 2) return `${head}. Hai phía cùng dựng khóa chung ${N(st.shared)} (${N(st.keyBits)} bit), phép so sánh trả về ${st.match ? "khớp" : "lỗi mô hình"}.`;
    if (step === 3) return `So sánh lịch trình với RTT ${N(st.rttMs)} ms: TLS 1.3 hết ${st.sched13.rttCount} RTT (${N(st.rtt13Ms)} ms, ${N(st.sched13.msgs)} bản ghi), TLS 1.2 hết ${st.sched12.rttCount} RTT (${N(st.rtt12Ms)} ms, ${N(st.sched12.msgs)} bản ghi).`;
    if (step === 4) return `${head}. Bí mật chung dẫn xuất thành ${N(st.keyCount)} khóa mang nhãn, mỗi khóa ${N(st.hexLen)} ký số hex, ${N(st.keysUnique)} khóa khác nhau.`;
    if (step === 5) return `${head}. Số mũ tạm và khóa chung bị xoá khỏi sơ đồ; Eve còn p, g, A, B và phải dò ${N(st.candidates)} ứng viên, ước ${st.bruteTxt} ở ${st.rateTxt} phép mỗi giây.`;
    return `${head}. 0-RTT ${st.wantEarly && !st.v12 ? `đang bật: dữ liệu sớm tới sau ${N(st.earlyMs)} ms và Eve phát lại hai bản giống hệt nhau` : "đang không có tác dụng"}; bắt tay ${N(st.totalMs)} ms.`;
  }

  function telemetry() {
    const st = model(s);
    return [
      { k: "phiên bản", v: `TLS ${st.version}` },
      { k: "cỡ nhóm", v: `${N(st.groupBits)} bit`, tone: "bad" },
      { k: "p (công khai)", v: N(st.p) },
      { k: "g (công khai)", v: N(st.g) },
      { k: "A = g^a mod p", v: N(st.A), tone: "alice" },
      { k: "B = g^b mod p", v: N(st.B), tone: "bob" },
      { k: "khóa chung", v: N(st.shared), tone: "gold" },
      { k: "bit khóa chung", v: N(st.keyBits) },
      { k: "kiểm tra B^a ≡ A^b", v: st.match ? "khớp" : "LỖI MÔ HÌNH", tone: st.match ? "ok" : "bad" },
      { k: "bản ghi bắt tay", v: N(st.sched.msgs) },
      { k: "chuyến đi", v: N(st.sched.flightsCount) },
      { k: "lượt một chiều", v: N(st.sched.legs) },
      { k: "số RTT", v: `${st.sched.rttCount} RTT` },
      { k: "RTT đặt trước", v: `${N(st.rttMs)} ms` },
      { k: "tổng thời gian bắt tay", v: `${N(st.totalMs)} ms` },
      { k: "1.3 / 1.2 cùng RTT", v: `${N(st.rtt13Ms)} · ${N(st.rtt12Ms)} ms`, tone: st.rtt13Ms === st.rtt12Ms ? "bad" : "ok" },
      { k: "dữ liệu sớm tới máy chủ", v: st.earlyMs === null ? "không có" : `${N(st.earlyMs)} ms`, tone: st.earlyMs === null ? "" : "ok" },
      { k: "khóa dẫn xuất", v: `${N(st.keyCount)} · ${N(st.hexLen)} hex`, tone: st.keysUnique === st.keyCount ? "ok" : "bad" },
      { k: "ứng viên số mũ tạm", v: N(st.candidates) },
      { k: `dò hết nhóm ở ${st.rateTxt}/s`, v: st.bruteTxt, tone: "bad" },
      { k: `nhóm ${N(st.realBits)} bit`, v: `~10^${N(st.realLogYears)} năm`, tone: "ok" },
    ];
  }

  // Nút "Tính lại khóa tạm sau khi khóa dài hạn lộ": chạy discreteLog thật trên nhóm đang
  // chọn. Chạm trần LOG_CAP thì nói thẳng là chưa ra — không đoán kết quả.
  function brute() {
    const st = model(s);
    const res = discreteLog(st.g, st.A, st.p, LOG_CAP);
    const found = res.x !== null;
    const head = found
      ? `Vét cạn ${N(res.tries)} bước thì tìm ra số mũ tạm: a = ${N(res.x)}, đúng bằng ${N(st.a)} máy khách đang giữ. Khóa dài hạn lộ cộng thêm ${N(res.tries)} phép thử này nghĩa là cả buổi cũ mở ra.`
      : `Nhóm ${st.groupBits} bit: đã thử ${N(res.tries)} số mũ mà chưa thấy, trần phép đếm của trình duyệt là ${N(LOG_CAP)}. Phải vét tới ${N(st.q)} ứng viên — và đó chính là chỗ bí mật hướng trước đứng.`;
    note(head, {
      warn: true,
      sub: `p = ${N(st.p)} · q = ${N(st.q)} · ${st.rateTxt} phép/giây (giả định): ${st.bruteTxt} · nhóm ${N(st.realBits)} bit: cỡ 10^${N(st.realLogYears)} năm`,
    });
    return { found, tries: N(res.tries), x: res.x === null ? null : N(res.x), q: N(st.q) };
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
