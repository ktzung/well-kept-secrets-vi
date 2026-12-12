// Bài: Sổ danh bạ của internet bị sửa (chương 04) — DNS đệ quy, đầu độc bộ đệm, DNSSEC.
//
// Mô hình sinh số nằm trọn trong tệp này, không gọi mạng, không thư viện:
//  · bảng zone giả Việt (gốc . -> TLD .vn -> máy chủ thẩm quyền) và một hàm đi bộ thật qua
//    bảng: số chặng tra cứu = độ dài chuỗi, thời gian = số chặng x độ trễ mỗi chặng;
//  · không gian đoán = 2^16 mã giao dịch x (2^16 - 1024) cổng nguồn; số gói cần cho xác suất
//    p là nghiệm của p = 1 - (1 - 1/N)^k, giải ngược bằng Math.log1p / Math.expm1, và số gói
//    trúng trong cửa sổ được ĐẾM thật bằng vòng lặp (dãy giả ngẫu nhiên có seed cố định);
//  · DNSSEC: FNV-1a 64 bit tự viết, ký trên (tên + loại + dữ liệu) rồi trải đủ số byte của
//    khóa; chuỗi tin cậy kiểm bằng so khớp mảng byte thật nên sửa một byte là lệch ngay.
// Mọi con số trong lời giảng, ô chú ý và bảng số liệu đều đọc từ stateOf() lúc vẽ.
// Hằng số khai báo một lần: TXID_BITS, PORT_MIN, PKT_RATE, các cỡ trường DNS/DNSSEC.

import { el, text, tween, fade, clear, easeOut, easeInOut, reducedMotion } from "../lib/stage.js";
import { bits, bruteSeconds, humanSeconds } from "../lib/modmath.js";

// ---------------------------------------------------------------- bảng dữ liệu mô hình
const DOMAIN = "thuvienhoasen.vn";          // tên miền giả Việt đang xét
const PLAIN_DOMAIN = "congthongtin.vn";     // vùng giả KHÔNG ký — cột so sánh ở bước 6
const SLD = ".vn";
const A_IP = "116.108.47.19";               // địa chỉ thật trong bảng
const FAKE_IP = "103.5.63.219";             // địa chỉ kẻ tấn công muốn dán vào
const STRAY_IP = "8.8.8.8";                 // câu trả lời tùy hứng thứ ba
const PLAIN_IP = "113.161.61.99";
const TTL = 300;                            // giây bộ đệm được phép giữ đáp án
const TLD_NS = ["a.vnnic.vn", "b.vnnic.vn", "c.vnnic.vn"];
const ZONE_NS = ["ns1.thuvienhoasen.vn", "ns2.thuvienhoasen.vn"];
const PLAIN_NS = ["ns1.congthongtin.vn"];
const GLUE = ["203.113.131.71", "203.113.132.71"];

// `signed` là thuộc tính của VÙNG, không phải của bộ đệm: vùng này có chữ ký sẵn.
const A_RECORD = { name: DOMAIN, type: "A", data: A_IP, ttl: TTL, ns: ZONE_NS, signed: true };
const PLAIN_RECORD = { name: PLAIN_DOMAIN, type: "A", data: PLAIN_IP, ttl: TTL, ns: PLAIN_NS, signed: false };
// Bộ đệm nhà mạng đã giữ sẵn bản ghi này — lần sau chỉ còn một chặng.
const CACHE_STORE = { [DOMAIN]: { type: "A", data: A_IP, ttlLeft: TTL } };

// ---------------------------------------------------------------- hằng số giao thức
const TXID_BITS = 16;
const TXID_SPACE = 2 ** TXID_BITS;          // 65536 giá trị mã giao dịch
const PORT_MIN = 1024;                      // thấp hơn là dải cổng đã dành riêng
const PORT_SPACE = 2 ** 16 - PORT_MIN;      // 64512 cổng nguồn khả dụng
const PKT_RATE = 100000;                    // gói/giây máy tấn công gửi được — giả định, nói rõ trong lời giảng
const P_GOAL = 0.5;                         // mục tiêu của nút "Đoán mã giao dịch"

// Cỡ trường DNS/RRSIG/DNSKEY: byte của chuỗi cộng dồn từ đúng các trường này.
const DNS_HDR = 12;                         // phần đầu đáp ứng
const Q_FIXED = 4;                          // qtype 2 + qclass 2
const RR_FIXED = 10;                        // type 2 + class 2 + ttl 4 + rdlength 2
const RDATA_A = 4;                          // dữ liệu bản ghi A
const DNSKEY_HDR = 4;                       // flags 2 + protocol 1 + algorithm 1
const RRSIG_HDR = 18;                       // type covered, algo, labels, orig ttl, exp, inc, key tag
const DS_HDR = 4;                           // key tag 2 + algo 1 + digest type 1
const DS_DIGEST = 32;                       // dấu băm SHA-256 của DNSKEY
const KSK_BYTES = 256;                      // modulo RSA-2048
const ZSK_BYTES = 128;                      // modulo RSA-1024
const PUBEXP_BYTES = 3;                     // 65537 trải 3 byte
const UDP_CLASSIC = 512;                    // trần UDP kinh điển của DNS
const EDNS0_MAX = 1232;                     // mức vẫn an toàn khi bật EDNS0
const SIGN_MS = 4;                          // ms máy thẩm quyền ký
const VERIFY_MS = 1;                        // ms bộ đệm kiểm một chữ ký
const DNSSEC_LOOKUPS = ["DS", "DNSKEY"];    // hai chặng phải hỏi thêm khi có DNSSEC

// ---------------------------------------------------------------- sân khấu
const W = 960;
const H = 700;
const PANEL_TOP = 262;
const NOTE_Y = 576;
const NODE_Y = 136;
const LANE_ASK = 196;
const LANE_ANS = 222;
const LOG_X0 = 292;
const LOG_DY = 25;

const NODES = [
  { id: "client", name: "máy khách", role: "Alice gõ tên", cx: 136 },
  { id: "cache", name: "bộ đệm", role: "resolver đệ quy", cx: 308 },
  { id: "root", name: "gốc .", role: "referral .vn", cx: 480 },
  { id: "tld", name: "TLD .vn", role: "referral hoa-sen", cx: 652 },
  { id: "auth", name: "thẩm quyền", role: "ns1 (bản ghi A)", cx: 824 },
];

// ---------------------------------------------------------------- hàm trộn tự viết (FNV-1a 64 bit)
const MASK64 = 0xFFFFFFFFFFFFFFFFn;
const FNV64_PRIME = 0x100000001b3n;
const FNV64_OFFSET = 0xcbf29ce484222325n;
const MIX_ADD = 0x62a9d9ae72459965n;
const enc = new TextEncoder();
const byteLen = (str) => enc.encode(str).length;

function fnv1a64(str) {
  let h = FNV64_OFFSET;
  for (const b of enc.encode(str)) {
    h ^= BigInt(b);
    h = (h * FNV64_PRIME) & MASK64;
  }
  return h;
}

// Dãy giả ngẫu nhiên có seed: cùng tham số thì cùng phép đếm, bảng số liệu không nhảy lung tung.
function rng(seed) {
  let x = (BigInt(seed >>> 0) * 0x9e3779b97f4a7c15n + 0x1234567n) & MASK64;
  if (x === 0n) x = 1n;
  return () => {
    x = (x * 6364136223846793005n + 1442695040888963407n) & MASK64;
    return x;
  };
}

// Material khóa và chữ ký trong mô hình là chuỗi byte ĐÚNG cỡ khai báo, trải ra từ dấu trộn.
// Đây là chữ ký giả lập để phép kiểm khớp chạy thật, không phải RSA.
function expandBytes(seedText, n) {
  let h = fnv1a64(seedText);
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) {
    const prev = i > 0 ? BigInt(out[i - 1]) : 0x11n;
    h = ((h ^ prev) * FNV64_PRIME + MIX_ADD) & MASK64;
    out[i] = Number((h >> 33n) & 0xFFn);
  }
  return out;
}

// key tag theo RFC 4034, tính trên material thật của khóa
function keyTag(mat) {
  let ac = 0;
  for (let i = 0; i < mat.length; i += 1) ac += (i & 1) ? mat[i] : mat[i] << 8;
  ac += (ac >> 10) & 0xFFFF;
  return ac & 0xFFFF;
}

const KSK = { label: "KSK", bytes: KSK_BYTES, bits: KSK_BYTES * 8, mat: expandBytes(`ksk|${DOMAIN}|gốc`, KSK_BYTES) };
const ZSK = { label: "ZSK", bytes: ZSK_BYTES, bits: ZSK_BYTES * 8, mat: expandBytes(`zsk|${DOMAIN}`, ZSK_BYTES) };
const KSK_TAG = keyTag(KSK.mat);
const ZSK_TAG = keyTag(ZSK.mat);

function signatureFor(key, rr) {
  return expandBytes(`${rr.name}|${rr.type}|${rr.data}|${key.label}|${keyTag(key.mat)}`, key.bytes);
}
function dsDigestOf(owner, key) {
  return expandBytes(`ds|${owner}|${keyTag(key.mat)}`, DS_DIGEST);
}
const eqBytes = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
const short = (bytes, n = 10) => hex(bytes).slice(0, n);
const hex4 = (v) => (v & 0xFFFF).toString(16).toUpperCase().padStart(4, "0");

const DNSKEY_RRSET = { name: DOMAIN, type: "DNSKEY", data: `${KSK_TAG}/${ZSK_TAG}` };
const DS_STORED = dsDigestOf(DOMAIN, KSK);                  // DS in ở cha .vn
const SIGNED_DNSKEY = signatureFor(KSK, DNSKEY_RRSET);      // RRSIG của bộ DNSKEY
const SIGNED_A = signatureFor(ZSK, A_RECORD);               // RRSIG của bản ghi A

const CHAIN_PARTS = [
  { id: "ds", label: `DS ở ${SLD}`, bytes: DS_HDR + DS_DIGEST + byteLen(DOMAIN) },
  { id: "ksk", label: "DNSKEY KSK", bytes: DNSKEY_HDR + KSK.bytes + PUBEXP_BYTES },
  { id: "zsk", label: "DNSKEY ZSK", bytes: DNSKEY_HDR + ZSK.bytes + PUBEXP_BYTES },
  { id: "rk", label: "RRSIG bộ DNSKEY", bytes: RRSIG_HDR + KSK.bytes },
  { id: "ra", label: "RRSIG bản ghi A", bytes: RRSIG_HDR + ZSK.bytes },
];
const CHAIN_BYTES = CHAIN_PARTS.reduce((n, p) => n + p.bytes, 0);
const UNSIGNED_RESP = DNS_HDR + byteLen(DOMAIN) + Q_FIXED + byteLen(DOMAIN) + RR_FIXED + RDATA_A;
const SIGNED_RESP = UNSIGNED_RESP + CHAIN_BYTES;

// ---------------------------------------------------------------- chuỗi tra cứu đệ quy
// Mỗi dòng là một lần ĐỌC BẢNG: gốc đưa referral .vn, .vn đưa referral vùng, vùng đưa A.
// Đổi tên miền khác trong bảng là chuỗi đổi theo.
function queryChain(rec) {
  const sld = rec.name.slice(rec.name.lastIndexOf("."));
  return [
    {
      srv: "root", askTo: "gốc .", ask: `A? ${rec.name}`,
      read: { owner: sld, type: "NS", data: TLD_NS },
      got: `NS ${sld} = ${TLD_NS[0]}`,
    },
    {
      srv: "tld", askTo: `TLD ${sld}`, ask: `NS? ${rec.name}`,
      read: { owner: rec.name, type: "NS", data: rec.ns, glue: GLUE },
      got: `NS = ${rec.ns[0]} + glue ${GLUE[0]}`,
    },
    {
      srv: "auth", askTo: "thẩm quyền", ask: `A? ${rec.name}`,
      read: { owner: rec.name, type: rec.type, data: rec.data, ttl: rec.ttl },
      got: `A = ${rec.data} (TTL ${rec.ttl})`,
    },
  ];
}
function dnssecChain(rec) {
  const sld = rec.name.slice(rec.name.lastIndexOf("."));
  return [
    { srv: "tld", askTo: `TLD ${sld}`, ask: `DS? ${rec.name}`, got: `DS ${short(DS_STORED, 8)} (KSK ${KSK_TAG})` },
    { srv: "auth", askTo: "thẩm quyền", ask: `DNSKEY? ${rec.name}`, got: `KSK ${KSK_TAG} + ZSK ${ZSK_TAG}` },
  ];
}

// ---------------------------------------------------------------- xác thực DNSSEC
// Từng tầng là một phép SO KHỚT thật: giá trị lưu trong bảng vs giá trị bộ đệm tính lại
// từ những gì nó nhận được.
function validate(rec, dnssecOn) {
  const anchor = {
    k: "neo tin cậy gốc .", stored: "—", recomputed: "—",
    ok: dnssecOn ? true : null, verdict: dnssecOn ? `KSK gốc ${KSK.bits} bit, key tag ${KSK_TAG}` : "chưa dùng tới",
  };
  if (!dnssecOn) {
    const rows = [
      anchor,
      { k: `DS ở ${SLD}`, stored: "—", recomputed: "—", ok: null, verdict: "không hỏi" },
      { k: "DNSKEY do KSK ký", stored: "—", recomputed: "—", ok: null, verdict: "không hỏi" },
      { k: "RRSIG bản ghi A", stored: "—", recomputed: "—", ok: false, verdict: "đáp ứng không có trường ký" },
    ];
    return { usable: false, status: "tắt DNSSEC", rows, verified: rows.filter((r) => r.ok === true).length, forged: { ok: false, verdict: "không có gì để kiểm" } };
  }
  if (!rec.signed) {
    const rows = [
      anchor,
      { k: `DS ở ${SLD}`, stored: "—", recomputed: "—", ok: false, verdict: "cha không có bản DS" },
      { k: "DNSKEY do KSK ký", stored: "—", recomputed: "—", ok: false, verdict: "vùng không công bố khóa" },
      { k: "RRSIG bản ghi A", stored: "—", recomputed: "—", ok: false, verdict: "trường ký trống" },
    ];
    return { usable: false, status: "vùng chưa ký", rows, verified: rows.filter((r) => r.ok === true).length, forged: { ok: false, verdict: "nhận bừa" } };
  }
  const dsAgain = dsDigestOf(rec.name, KSK);
  const keyAgain = signatureFor(KSK, DNSKEY_RRSET);
  const aAgain = signatureFor(ZSK, { name: rec.name, type: rec.type, data: rec.data });
  const forgedAgain = signatureFor(ZSK, { name: rec.name, type: rec.type, data: FAKE_IP });
  const rows = [
    anchor,
    { k: `DS ở ${SLD}`, stored: short(DS_STORED), recomputed: short(dsAgain), ok: eqBytes(DS_STORED, dsAgain), verdict: `khớp ${KSK.bytes + DS_HDR}-byte DS` },
    { k: "DNSKEY do KSK ký", stored: short(SIGNED_DNSKEY), recomputed: short(keyAgain), ok: eqBytes(SIGNED_DNSKEY, keyAgain), verdict: `ZSK ${ZSK.bits} bit được KSK ${KSK.bits} bit bảo lãnh` },
    { k: "RRSIG bản ghi A", stored: short(SIGNED_A), recomputed: short(aAgain), ok: eqBytes(SIGNED_A, aAgain), verdict: `ZSK ${ZSK.bits} bit ký A` },
  ];
  return {
    usable: true, status: "xác thực được", rows,
    verified: rows.filter((r) => r.ok === true).length,
    forged: { ok: !eqBytes(SIGNED_A, forgedAgain), verdict: eqBytes(SIGNED_A, forgedAgain) ? "vẫn nhận" : `lệch ${short(forgedAgain)}` },
  };
}

// ---------------------------------------------------------------- xác suất
const logp = (N) => Math.log1p(-1 / N);
// p = 1 - (1 - 1/N)^k  =>  k = ln(1 - p) / ln(1 - 1/N)
function kForProbability(N, p) {
  if (!(N > 0) || p <= 0) return 0;
  if (p >= 1) return Infinity;
  return Math.ceil(Math.log(1 - p) / logp(N));
}
function probabilityAt(k, N) {
  if (k <= 0) return 0;
  if (!Number.isFinite(k)) return 1;
  return clamp(-Math.expm1(k * logp(N)), 0, 1);
}
// Đếm THẬT: bắn k gói, mỗi gói đoán một cặp (mã giao dịch, cổng), ghi số lần trúng.
function hunt(k, N, target, seed) {
  const r = rng(seed);
  const tried = Math.max(0, Math.floor(k));
  let hits = 0;
  let first = 0;
  for (let i = 0; i < tried; i += 1) {
    const guess = Number(r() >> 16n) % N;
    if (guess === target) {
      hits += 1;
      if (!first) first = i + 1;
    }
  }
  return { tried, hits, first };
}

// Cặp mà bộ đệm thật sự dùng cho lượt tra này — suy ra từ bảng, không gõ tay.
const TARGET_TXID = Number(fnv1a64(`${DOMAIN}|txid`) & 0xFFFFn);
const TARGET_PORT = PORT_MIN + Number(fnv1a64(`${DOMAIN}|port`) % BigInt(PORT_SPACE));

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const fmtInt = (v) => (Number.isFinite(v) ? Number(v).toLocaleString("vi-VN") : "—");
const fmt1 = (v) => v.toFixed(1).replace(".", ",");
const fmtTiny = (v) => (v < 0.01 ? v.toExponential(1).replace(".", ",") : fmt1(v));
function fmtP(p) {
  if (!(p > 0)) return "0";
  if (p < 0.001) return `1/${fmtInt(Math.round(1 / p))}`;
  return `${fmt1(p * 100)} %`;
}

let memoKey = "";
let memoVal = null;

function stateOf(s) {
  const key = JSON.stringify(s);
  if (key === memoKey) return memoVal;

  const latency = clamp(Math.round(Number(s.latency) || 24), 1, 200);
  const windowMs = clamp(Math.round(Number(s.window) || 12), 1, 500);
  const dnssec = Boolean(s.dnssec);
  const randPort = s.randPort === undefined ? true : Boolean(s.randPort);

  // Lần tra đầu tiên: khách -> bộ đệm, rồi bộ đệm hỏi gốc, TLD, thẩm quyền (+2 chặng DNSSEC).
  const baseChain = queryChain(A_RECORD);
  const extraChain = dnssec ? dnssecChain(A_RECORD) : [];
  const lookups = baseChain.length + extraChain.length;
  const hops = 1 + lookups;
  const cached = Boolean(CACHE_STORE[DOMAIN]);
  const workMs = dnssec ? SIGN_MS + VERIFY_MS : 0;
  const coldMs = hops * latency + workMs;
  const warmHops = cached ? 1 : hops;
  const warmMs = warmHops * latency;
  const savedMs = Math.max(0, coldMs - warmMs);
  const coldMsPlain = (1 + baseChain.length) * latency;
  const coldMsSigned = (1 + baseChain.length + DNSSEC_LOOKUPS.length) * latency + SIGN_MS + VERIFY_MS;

  const portSpace = randPort ? PORT_SPACE : 1;
  const N = TXID_SPACE * portSpace;
  // Không gian nếu BẬT/ĐOẠI công tắc cổng nguồn ngược lại: lời giảng nói được cái giá của
  // một chiều duy nhất thay vì phải đoán mò.
  const NOther = TXID_SPACE * (randPort ? 1 : PORT_SPACE);
  const spaceBits = bits(BigInt(N));
  const target = randPort ? TARGET_TXID * PORT_SPACE + (TARGET_PORT - PORT_MIN) : TARGET_TXID;
  const pktsFit = Math.floor((windowMs / 1000) * PKT_RATE);
  const widePkts = Math.floor((coldMs / 1000) * PKT_RATE);
  const kGoal = kForProbability(N, P_GOAL);
  const kAll = kForProbability(N, 0.95);
  const pFit = probabilityAt(pktsFit, N);
  const pOther = probabilityAt(pktsFit, NOther);
  const pWide = probabilityAt(widePkts, N);
  const windowsNeeded = pktsFit > 0 ? Math.ceil(kGoal / pktsFit) : Infinity;
  const forgeSeconds = bruteSeconds(BigInt(kGoal), PKT_RATE);
  const sim = hunt(pktsFit, N, target, 0xd5e3 + windowMs * 31 + (randPort ? 7 : 13));
  const expectedHits = pktsFit / N;
  const huntCap = Math.min(400000, Math.max(kGoal, 1000));
  const huntRun = hunt(huntCap, N, target, 0xb0ba + windowMs * 17 + (randPort ? 3 : 91));

  const out = {
    latency, windowMs, dnssec, randPort, cached,
    baseChain, extraChain, lookups, hops, warmHops,
    coldMs, warmMs, savedMs, coldMsPlain, coldMsSigned, workMs,
    txidSpace: TXID_SPACE, portSpace, N, NOther, spaceBits,
    targetTxid: TARGET_TXID, targetPort: TARGET_PORT,
    pktsFit, widePkts, kGoal, kAll, pFit, pOther, pWide, windowsNeeded, forgeSeconds, sim, expectedHits, huntRun, huntCap,
    dns: validate(A_RECORD, dnssec),
    dnsOn: validate(A_RECORD, true),
    plain: validate(PLAIN_RECORD, true),
    chainBytes: CHAIN_BYTES, chainParts: CHAIN_PARTS,
    unsignedResp: UNSIGNED_RESP, signedResp: SIGNED_RESP,
    kskTag: KSK_TAG, zskTag: ZSK_TAG, kskBits: KSK.bits, zskBits: ZSK.bits, zskBytes: ZSK.bytes,
    sigA: SIGNED_A, ds: DS_STORED, ttl: TTL,
    signMs: SIGN_MS, verifyMs: VERIFY_MS, extraLookups: DNSSEC_LOOKUPS.length,
    visible: hops,
  };
  memoKey = key;
  memoVal = out;
  return out;
}

export const meta = {
  id: "dns",
  chapter: 4,
  title: "Sổ danh bạ của internet bị sửa",
  sub: "Bộ đệm tin ai trả lời trước — và DNSSEC buộc nó phải đòi bằng chứng",
  minutes: 11,
};

export const initialState = { latency: 24, window: 12, dnssec: false, randPort: true };

export function controls(s) {
  return [
    { type: "range", id: "latency", label: "Độ trễ mỗi chặng (ms)", min: 4, max: 120, step: 1, value: s.latency, fmt: (v) => `${v} ms` },
    { type: "range", id: "window", label: "Cửa sổ chấp nhận (ms)", min: 1, max: 500, step: 1, value: s.window, fmt: (v) => `${v} ms` },
    { type: "toggle", id: "randPort", label: "Cổng nguồn ngẫu nhiên", value: s.randPort === undefined ? true : Boolean(s.randPort) },
    { type: "toggle", id: "dnssec", label: "Bật DNSSEC", value: Boolean(s.dnssec) },
    { type: "button", id: "brute", label: "Đoán mã giao dịch" },
  ];
}

export const steps = [
  {
    id: "chain",
    kicker: "Bốn lời hỏi đáp",
    title: "Bạn gõ một tên — ai là người đi hỏi",
    body: (st) =>
      `Alice gõ ${DOMAIN}. Máy khách không tự lội cả internet: nó gọi bộ đệm đệ quy của nhà mạng, và bộ này hỏi dây chuyền ${st.lookups} lần — gốc . giới thiệu ${SLD}, ${SLD} giới thiệu ${ZONE_NS[0]}, máy ấy mới đưa bản ghi A. Mỗi chặng ${st.latency} ms nên lượt đầu hết ${st.coldMs} ms cho ${st.hops} chặng${st.dnssec ? ` (gồm ${st.signMs + st.verifyMs} ms ký và kiểm)` : ""}. Đáp án nằm lại trong bộ đệm ${st.ttl} s nên lần sau chỉ còn ${st.warmHops} chặng, ${st.warmMs} ms — tiết kiệm ${st.savedMs} ms. Kéo thanh "Độ trễ mỗi chặng": cả bốn con số tính lại, không có số nào gõ tay.`,
  },
  {
    id: "no-proof",
    kicker: "Không bằng chứng",
    title: "Câu trả lời DNS không nói ai đã ký",
    body: (st) =>
      `Nhìn lại đáp ứng vừa nhận: tên, loại, TTL, địa chỉ IP — hết. Giao thức không có trường nào ghi ai ký, nên bất cứ máy nào gửi tới đúng mã giao dịch và đúng cổng đều bộ đệm coi là thẩm quyền. Trên hình là ba câu trả lời cho cùng một câu hỏi: thật ${A_IP}, giả ${FAKE_IP}, và một IP tùy hứng ${STRAY_IP}; ${st.dnssec ? `DNSSEC đang bật nên hai bản giả bị loại, bản thật khớp ${st.dns.verified}/${st.dns.rows.length} tầng` : "cả ba cùng chung một số phận vì chẳng có gì để đối chiếu"}. Muốn tin thì phải buộc máy chủ thẩm quyền ký vào chính bản ghi.`,
  },
  {
    id: "guess",
    kicker: "Đoán",
    title: "Mã giao dịch và cổng nguồn: hai ô phải trúng cùng lúc",
    body: (st) =>
      `Kẻ tấn công không nghe được câu hỏi, chỉ đoán. Nó phải trúng ${TXID_BITS} bit mã giao dịch (${fmtInt(st.txidSpace)} giá trị) và cổng nguồn: bật ngẫu nhiên thì có thêm ${fmtInt(st.portSpace)} lựa chọn, thành ${fmtInt(st.N)} khả năng, tức ${st.spaceBits} bit. Trong cửa sổ ${st.windowMs} ms ở tốc độ ${fmtInt(PKT_RATE)} gói mỗi giây nó bắn được ${fmtInt(st.pktsFit)} gói; chạy đúng ${fmtInt(st.sim.tried)} phép thử ấy trên hình ghi ${fmtInt(st.sim.hits)} lần trúng, kỳ vọng ${fmtTiny(st.expectedHits)} lần. ${st.randPort ? `Tắt "Cổng nguồn ngẫu nhiên" thì không gian sụp về ${fmtInt(st.NOther)} và xác suất cùng cửa sổ nhảy từ ${fmtP(st.pFit)} lên ${fmtP(st.pOther)} — đó chính là chỗ các bộ đệm cũ từng ngã.` : `Cổng nguồn đang cố định nên không gian chỉ còn ${fmtInt(st.N)}: ${fmtInt(st.pktsFit)} gói đạt ${fmtP(st.pFit)}. Bật lại thì không gian thành ${fmtInt(st.NOther)} và xác suất rớt xuống ${fmtP(st.pOther)}.`}`,
  },
  {
    id: "curve",
    kicker: "Đường cong",
    title: "Xác suất theo số gói — cửa sổ hẹp thì phải nhỏ",
    body: (st) =>
      `Đường cong vẽ đúng nghiệm của p = 1 - (1 - 1/N)^k với N = ${fmtInt(st.N)}: gửi k gói thì trúng với xác suất p. Cửa sổ hẹp ${st.windowMs} ms kịp ${fmtInt(st.pktsFit)} gói, đạt ${fmtP(st.pFit)}; cửa sổ rộng bằng trọn lượt tra ${st.coldMs} ms kịp ${fmtInt(st.widePkts)} gói, đạt ${fmtP(st.pWide)}. Muốn chạm ${fmtP(P_GOAL)} phải bắn ${fmtInt(st.kGoal)} gói, tức ${fmtInt(st.windowsNeeded)} lượt tra cứu lại, ${humanSeconds(st.forgeSeconds)} nếu gửi liên tục. Chính cái cửa sổ hẹp giữ cho bộ đệm an toàn, chứ không phải kẻ tấn công tử tế.`,
  },
  {
    id: "sign",
    kicker: "DNSSEC",
    title: "Máy thẩm quyền ký, bộ đệm tính lại từng tầng",
    body: (st) =>
      `Chữ ký ở đây do mô hình tự tính: FNV-1a 64 bit trộn (tên + loại + dữ liệu) với khóa rồi trải đủ ${st.zskBytes} byte của ZSK ${st.zskBits} bit, nên cột "tính lại" khớp chuỗi "lưu" từng byte — và chỉ cần đổi một byte trong bản ghi là lệch ngay. Chuỗi tin cậy có ${st.dnsOn.rows.length} tầng: neo gốc giữ KSK ${st.kskBits} bit (key tag ${st.kskTag}), KSK ký bộ DNSKEY để bảo lãnh ZSK ${st.zskBits} bit (key tag ${st.zskTag}), ZSK ký bản ghi A. ${st.dnssec ? `Bản ghi giả mang ${FAKE_IP} bị loại vì ${st.dns.forged.verdict}; ${st.dns.verified}/${st.dns.rows.length} tầng đang khớp.` : "DNSSEC đang tắt nên không có tầng nào được kiểm — bật \"Bật DNSSEC\" để thấy cả bốn dòng nhảy xanh."}`,
  },
  {
    id: "anchor",
    kicker: "Tới tận gốc",
    title: "Một vùng không ký làm cả dây chuyền vô nghĩa",
    body: (st) =>
      `Tầng tin cậy phải nối ngược tới tận gốc: bộ đệm cài trước khóa của gốc, gốc ký cho ${SLD}, ${SLD} đặt một bản DS báo KSK của ${DOMAIN} là ai, rồi mới tới bản ghi A. Cột trái đi hết ${st.dnsOn.rows.length} tầng và ${st.dnsOn.verified} tầng khớp thật; cột phải là ${PLAIN_DOMAIN} — vùng chưa ký, ${st.plain.rows.length - st.plain.verified} tầng trống nên bộ đệm không có gì để kiểm và xử y như bước 2. Đứt một khoen là rơi về chế độ tin bừa: xác thực là tính chất của cả dây chuyền, không phải của riêng máy chủ thẩm quyền.`,
  },
  {
    id: "price",
    kicker: "Cái giá",
    title: "Byte, mili giây — và nội dung hỏi vẫn đi trần",
    body: (st) =>
      `Chuỗi DNSSEC nặng ${fmtInt(st.chainBytes)} byte (${st.chainParts.map((p) => `${p.label} ${fmtInt(p.bytes)}`).join(" + ")}), đẩy đáp ứng từ ${fmtInt(st.unsignedResp)} lên ${fmtInt(st.signedResp)} byte — vượt trần UDP kinh điển ${UDP_CLASSIC} nên phải dựa vào EDNS0 (${EDNS0_MAX} byte). Về thời gian, cùng lượt tra đầu tiên đi từ ${st.coldMsPlain} ms lên ${st.coldMsSigned} ms: ${st.extraLookups} chặng hỏi thêm cộng ${st.signMs} ms ký và ${st.verifyMs} ms kiểm. Thứ không mua được: ${st.visible} chặng vẫn đọc trần tên "A? ${DOMAIN}". DNS-over-HTTPS che đúng cái tên ấy giữa máy khách và bộ đệm, nhưng không ký bản ghi — hai cơ chế vá hai lỗ khác nhau và cần cả hai.`,
  },
];

// ---------------------------------------------------------------- vẽ

export function create(host) {
  const { stage } = host;
  let s = initialState;
  let step = 0;
  let cancels = [];
  // Lời hẹn vẽ cũng phải bị hủy khi vẽ lại, nếu không lời của lần trước vẫn chạy và thả
  // thêm gói mồ côi đè lên hình hiện tại.
  let timers = [];
  const flush = () => {
    for (const c of cancels) c.cancel();
    cancels = [];
    for (const h of timers) clearTimeout(h);
    timers = [];
  };
  const T = (opts) => {
    const h = tween(opts);
    cancels.push(h);
    return h;
  };

  const layer = {};
  let box = {};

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
    const lines = wrapWords(str, 92).slice(0, 3);
    const t = el("text", { x: W / 2, y: NOTE_Y, "text-anchor": "middle", class: warn ? "note warn" : "note" });
    lines.forEach((ln, i) => t.appendChild(el("tspan", { x: W / 2, dy: i === 0 ? 0 : 20 }, ln)));
    layer.note.appendChild(t);
    fade(t, { dur: 240 });
    if (sub) {
      layer.note.appendChild(
        text(sub, { x: W / 2, y: NOTE_Y + lines.length * 20 + 10, "text-anchor": "middle", class: "note sub" }),
      );
    }
  }

  function head(str, right = null) {
    layer.panel.appendChild(text(str, { x: 60, y: PANEL_TOP, class: "cap big" }));
    if (right) layer.panel.appendChild(text(right, { x: 900, y: PANEL_TOP, "text-anchor": "end", class: "cap" }));
  }

  function stamp(ok, x, y) {
    const colour = ok === null ? "var(--ink-2)" : ok ? "var(--alice)" : "var(--eve)";
    const g = el("g", { transform: `translate(${x} ${y})` });
    g.append(
      el("circle", { r: 9, style: `fill: var(--panel); stroke: ${colour}; stroke-width: 2` }),
      ok === null
        ? el("line", { x1: -4, y1: 0, x2: 4, y2: 0, style: `stroke: ${colour}; stroke-width: 2` })
        : el("path", {
          d: ok ? "M-4 0.5 L-1 4 L4.5 -3.5" : "M-4 -4 L4 4 M-4 4 L4 -4",
          style: `fill: none; stroke: ${colour}; stroke-width: 2; stroke-linecap: round`,
        }),
    );
    layer.panel.appendChild(g);
    return g;
  }

  function buildNodes() {
    clear(layer.nodes);
    box = {};
    layer.nodes.appendChild(
      el("path", { d: `M${NODES[1].cx + 78} ${NODE_Y} H${NODES[4].cx - 78}`, class: "wire" }),
    );
    for (const nd of NODES) {
      const g = el("g", { transform: `translate(${nd.cx} ${NODE_Y})` });
      const rect = el("rect", {
        x: -75, y: -28, width: 150, height: 56, rx: 10,
        style: "fill: var(--panel); stroke: var(--rule); stroke-width: 1.5",
      });
      g.append(
        rect,
        text(nd.name, { y: -5, "text-anchor": "middle", class: "cap big" }),
        text(nd.role, { y: 14, "text-anchor": "middle", class: "cap" }),
      );
      layer.nodes.appendChild(g);
      box[nd.id] = { g, rect };
    }
  }

  function glow(id, on, colour = "var(--gold)") {
    const b = box[id];
    if (!b) return;
    b.rect.style.stroke = on ? colour : "var(--rule)";
    b.rect.style.strokeWidth = on ? "2.5" : "1.5";
  }
  function glowAll(on) {
    for (const nd of NODES) glow(nd.id, on);
  }
  function cxOf(id) {
    const nd = NODES.find((n) => n.id === id);
    return nd ? nd.cx : 0;
  }

  // Gói hỏi: vật DI CHUYỂN duy nhất của một trao đổi. Đáp án vẽ bằng đường sáng dần tại chỗ,
  // nên không tồn tại hai vật bay ngược chiều chung điểm đậu.
  function ask(fromCx, toCx, label, tone, done) {
    const dir = toCx > fromCx ? 1 : -1;
    const x0 = fromCx + 42 * dir;
    const x1 = toCx - 48 * dir;
    const w = 20 + label.length * 7;
    const g = el("g", { class: `packet ${tone}`, transform: `translate(${x0} ${LANE_ASK})` });
    g.append(
      el("rect", { x: -w / 2, y: -12, width: w, height: 24, rx: 8 }),
      text(label, { y: 4, "text-anchor": "middle", class: "packet-label", style: "font-size: 11px" }),
    );
    layer.packets.appendChild(g);
    T({
      from: x0, to: x1, dur: reducedMotion() ? 0 : 260, ease: easeOut,
      step: (v) => g.setAttribute("transform", `translate(${v} ${LANE_ASK})`),
      done: () => {
        T({ from: 1, to: 0, dur: reducedMotion() ? 0 : 110, step: (o) => { g.style.opacity = String(o); }, done: () => g.remove() });
        done && done();
      },
    });
  }

  function reply(fromCx, toCx, label, done) {
    const dir = toCx > fromCx ? 1 : -1;
    const x0 = fromCx - 40 * dir;
    const x1 = toCx + 40 * dir;
    const len = Math.abs(x1 - x0);
    const line = el("path", {
      d: `M${x0} ${LANE_ANS} L${x1} ${LANE_ANS}`,
      style: "fill: none; stroke: var(--gold); stroke-width: 2",
    });
    line.style.strokeDasharray = String(len);
    line.style.strokeDashoffset = String(len);
    layer.fx.appendChild(line);
    const lab = text(label, { x: (x0 + x1) / 2, y: LANE_ANS + 20, "text-anchor": "middle", class: "cap" });
    lab.style.opacity = "0";
    layer.fx.appendChild(lab);
    T({
      from: len, to: 0, dur: reducedMotion() ? 0 : 220, ease: easeInOut,
      step: (v) => { line.style.strokeDashoffset = String(v); },
      done: () => {
        lab.style.opacity = "1";
        timers.push(setTimeout(() => { line.remove(); lab.remove(); }, 200));
        done && done();
      },
    });
    if (reducedMotion()) lab.style.opacity = "1";
  }

  function ripple(x, y, colour = "var(--gold)") {
    const c = el("circle", { cx: x, cy: y, r: 10, style: `fill: none; stroke: ${colour}; stroke-width: 2` });
    layer.fx.appendChild(c);
    T({
      from: 0, to: 1, dur: reducedMotion() ? 0 : 380, ease: easeOut,
      step: (v) => { c.setAttribute("r", String(10 + 14 * v)); c.style.opacity = String(1 - v); },
      done: () => c.remove(),
    });
  }

  function barRect(x, y, w, h, style) {
    const r = el("rect", { x, y: y - h / 2, width: Math.max(1, w), height: h, rx: 4, style });
    layer.panel.appendChild(r);
    return r;
  }

  // ------------------------------------------------------------ bước 1: chuỗi tra cứu
  function panel1(st, animate) {
    head(`lần tra đầu tiên: ${st.hops} chặng, mỗi chặng ${st.latency} ms`);
    const rows = [
      {
        srv: "cache", askTo: "bộ đệm", ask: `A? ${DOMAIN}`,
        got: st.cached ? `lần sau: A = ${CACHE_STORE[DOMAIN].data} còn ${CACHE_STORE[DOMAIN].ttlLeft} s` : "trống",
        ms: st.latency,
      },
      ...st.baseChain.map((r) => ({ ...r, ms: st.latency })),
      ...st.extraChain.map((r) => ({ ...r, ms: st.latency })),
    ];
    if (st.dnssec) rows.push({ srv: "auth", askTo: "hai đầu", ask: "ký và kiểm", got: `${st.signMs} ms + ${st.verifyMs} ms`, ms: st.workMs });

    rows.forEach((r, i) => {
      const y = LOG_X0 + i * LOG_DY;
      const g = el("g", {});
      g.append(
        text(String(i + 1), { x: 60, y, class: "tick-label" }),
        text(`${r.askTo} · ${r.ask}`, { x: 88, y, class: "cap" }),
        text(r.got, { x: 470, y, class: "cap" }),
        text(`${r.ms} ms`, { x: 900, y, "text-anchor": "end", class: "cap" }),
      );
      layer.panel.appendChild(g);
      if (animate && !reducedMotion()) {
        g.style.opacity = "0";
        timers.push(setTimeout(() => {
          g.style.opacity = "1";
          ripple(cxOf(r.srv), LANE_ANS);
        }, 110 + i * 150));
      }
    });

    const clock = text("0 ms", { x: 900, y: PANEL_TOP - 0, "text-anchor": "end", class: "cap big" });
    layer.panel.appendChild(clock);
    if (animate && !reducedMotion()) {
      const dur = 240 + rows.length * 150;
      T({ from: 0, to: st.coldMs, dur, step: (v) => { clock.textContent = `${Math.round(v)} ms`; } });
    } else {
      clock.textContent = `${st.coldMs} ms`;
    }

    const maxMs = Math.max(st.coldMs, st.warmMs, 1);
    const msBar = (y, label, ms, colour) => {
      const w = (600 * ms) / maxMs;
      layer.panel.append(
        text(label, { x: 190, y, "text-anchor": "end", class: "cap" }),
        text(`${ms} ms`, { x: 208 + w, y, class: "cap big" }),
      );
      barRect(200, y - 5, w, 18, `fill: ${colour}; opacity: 0.9`);
    };
    msBar(470, "lần đầu", st.coldMs, "var(--eve)");
    msBar(500, "có cache", st.warmMs, "var(--alice)");

    if (animate && !reducedMotion()) {
      const seq = [["client", "cache", "hỏi bộ đệm", `chưa có gì`]];
      for (const r of st.baseChain) seq.push(["cache", r.srv, `hỏi ${r.askTo}`, r.srv === "auth" ? `A = ${A_IP}` : "referral"]);
      if (st.dnssec) seq.push(["cache", "tld", "hỏi DS", "DS khớp"], ["cache", "auth", "hỏi DNSKEY", "hai khóa"]);
      let t = 40;
      for (const [a, b, lab, ans] of seq) {
        const fa = cxOf(a);
        const fb = cxOf(b);
        timers.push(setTimeout(() => { glow(a, true, "var(--alice)"); ask(fa, fb, lab, "alice"); }, t));
        timers.push(setTimeout(() => { glow(b, true); reply(fb, fa, ans); }, t + 300));
        t += 400;
      }
      timers.push(setTimeout(() => {
        clear(layer.packets);
        clear(layer.fx);
        glowAll(false);
        ask(cxOf("client"), cxOf("cache"), "hỏi lại", "alice");
        timers.push(setTimeout(() => {
          reply(cxOf("cache"), cxOf("client"), `cache: ${st.warmMs} ms`);
          glow("cache", true, "var(--alice)");
        }, 300));
      }, t + 260));
      return;
    }
    glow("cache", true, "var(--alice)");
  }

  // ------------------------------------------------------------ bước 2: không bằng chứng
  function panel2(st) {
    const senders = [
      { who: ZONE_NS[0], ip: A_IP, real: true },
      { who: "máy lạ cùng mạng", ip: FAKE_IP, real: false },
      { who: "kẻ gửi sớm hơn", ip: STRAY_IP, real: false },
    ];
    head(`cùng một câu hỏi A? ${DOMAIN} — ba đáp ứng bay về bộ đệm`, `trường chữ ký: ${st.dnssec ? "có, và được kiểm" : "không tồn tại trong DNS trần"}`);
    senders.forEach((sd, i) => {
      const cx = 200 + i * 280;
      const accepted = st.dnssec ? sd.real : true;
      const g = el("g", { transform: `translate(${cx} 296)` });
      g.append(
        el("rect", { x: -112, y: 0, width: 224, height: 138, rx: 10, style: `fill: var(--panel); stroke: ${sd.real ? "var(--alice)" : "var(--eve)"}; stroke-width: 1.5` }),
        text(`từ ${sd.who}`, { y: 26, "text-anchor": "middle", class: "cap", style: "font-size: 11px" }),
        text("nói là A =", { y: 56, "text-anchor": "middle", class: "cap" }),
        text(sd.ip, { y: 80, "text-anchor": "middle", class: "cap big", style: `fill: ${sd.real ? "var(--alice)" : "var(--eve)"}` }),
        text(st.dnssec ? `RRSIG ${short(st.sigA, 10)}` : "chữ ký: — không có", { y: 108, "text-anchor": "middle", class: "cap" }),
      );
      layer.panel.appendChild(g);
      layer.panel.appendChild(
        text(accepted ? "bộ đệm nhận" : "bộ đệm loại", { x: cx, y: 470, "text-anchor": "middle", class: "cap big", style: `fill: ${accepted ? "var(--alice)" : "var(--eve)"}` }),
      );
      if (!accepted) {
        layer.panel.appendChild(el("path", { d: `M${cx - 20} 434 L${cx + 20} 460 M${cx - 20} 460 L${cx + 20} 434`, class: "slash" }));
      }
    });
    layer.panel.appendChild(
      text(st.dnssec ? "có chữ ký thì hai bản giả chết ở cửa kiểm" : "không có bằng chứng thì ba dòng kia ngang nhau", { x: 480, y: 512, "text-anchor": "middle", class: "cap" }),
    );
    glow("cache", true, "var(--eve)");
    if (!reducedMotion()) timers.push(setTimeout(() => ripple(cxOf("cache"), LANE_ANS, "var(--eve)"), 200));
  }

  // ------------------------------------------------------------ bước 3: đoán cặp
  function panel3(st, animate) {
    head(`cửa sổ chấp nhận ${st.windowMs} ms: gói giả phải tới trước đáp án thật`, `${fmtInt(PKT_RATE)} gói/giây`);
    const x0 = 150;
    const x1 = 810;
    const wpx = x1 - x0;
    barRect(x0, 306, wpx, 18, "fill: var(--panel); stroke: var(--rule); stroke-width: 1.5");
    layer.panel.append(
      text("0", { x: x0, y: 336, "text-anchor": "middle", class: "tick-label" }),
      text(`${st.windowMs} ms`, { x: x1, y: 336, "text-anchor": "end", class: "tick-label" }),
    );
    const ticks = Math.min(26, st.pktsFit);
    for (let i = 0; i < ticks; i += 1) {
      const x = x0 + ((i + 0.5) / Math.max(1, ticks)) * wpx;
      layer.panel.appendChild(el("line", { x1: x, y1: 293, x2: x, y2: 319, class: "tick" }));
    }
    if (ticks < st.pktsFit) {
      layer.panel.appendChild(text(`vẽ ${fmtInt(ticks)}/${fmtInt(st.pktsFit)} gói`, { x: x1, y: 286, "text-anchor": "end", class: "tick-label" }));
    }
    layer.panel.append(
      text(`cặp đích: mã giao dịch ${hex4(st.targetTxid)} · cổng ${st.targetPort}`, { x: 480, y: 372, "text-anchor": "middle", class: "cap big" }),
      text(`không gian đoán ${fmtInt(st.N)} = ${fmtInt(st.txidSpace)} x ${fmtInt(st.portSpace)} · ${st.spaceBits} bit`, { x: 480, y: 398, "text-anchor": "middle", class: "cap" }),
    );
    const counter = text("", { x: 480, y: 436, "text-anchor": "middle", class: "cap big" });
    const verdict = text("", { x: 480, y: 464, "text-anchor": "middle", class: "cap" });
    layer.panel.append(
      counter, verdict,
      text(`xác suất trúng cho một cửa sổ: ${fmtP(st.pFit)}`, { x: 480, y: 492, "text-anchor": "middle", class: "cap", style: "fill: var(--eve)" }),
    );
    const write = (k) => {
      counter.textContent = `đã gửi ${fmtInt(k)} gói`;
      verdict.textContent = `mô phỏng ${fmtInt(k)} phép thử: ${fmtInt(st.sim.hits)} trúng · kỳ vọng ${fmtTiny(st.expectedHits)}`;
    };
    if (animate && !reducedMotion()) {
      write(0);
      const chip = el("g", { class: "packet eve", transform: `translate(${x0} ${LANE_ANS})` });
      const chipLabel = text(hex4(st.targetTxid), { y: 4, "text-anchor": "middle", class: "packet-label", style: "font-size: 11px; fill: var(--eve)" });
      chip.append(
        el("rect", { x: -30, y: -11, width: 60, height: 22, rx: 8, style: "stroke: var(--eve)" }),
        chipLabel,
      );
      layer.packets.appendChild(chip);
      T({
        from: 0, to: st.pktsFit, dur: 760, ease: easeInOut,
        step: (v) => {
          const k = Math.round(v);
          write(k);
          chip.setAttribute("transform", `translate(${x0 + ((k % 9) / 9) * wpx} ${LANE_ANS})`);
          chipLabel.textContent = hex4((st.targetTxid + k * 7919) & 0xFFFF);
        },
        done: () => {
          write(st.pktsFit);
          T({ from: 1, to: 0, dur: 200, step: (o) => { chip.style.opacity = String(o); }, done: () => chip.remove() });
        },
      });
    } else {
      write(st.pktsFit);
    }
    glow("cache", true, "var(--eve)");
  }

  // ------------------------------------------------------------ bước 4: đường cong
  function panel4(st) {
    const CH = { x: 210, y: 286, w: 600, h: 150 };
    const base = CH.y + CH.h;
    head(`p(k) = 1 - (1 - 1/N)^k với N = ${fmtInt(st.N)}`, "trục hoành theo log10 số gói");
    const E = Math.max(1, Math.ceil(Math.log10(st.N)));
    const xAt = (k) => CH.x + (CH.w * clamp(Math.log10(Math.max(1, k)), 0, E)) / E;
    const yAt = (p) => base - CH.h * clamp(p, 0, 1);

    for (const p of [0, 0.25, 0.5, 0.75, 1]) {
      layer.panel.append(
        el("line", { x1: CH.x, y1: yAt(p), x2: CH.x + CH.w, y2: yAt(p), style: "stroke: var(--rule); stroke-width: 1; stroke-dasharray: 3 6" }),
        text(`${Math.round(p * 100)} %`, { x: CH.x - 12, y: yAt(p) + 4, "text-anchor": "end", class: "tick-label" }),
      );
    }
    layer.panel.append(
      el("line", { x1: CH.x, y1: CH.y, x2: CH.x, y2: base, class: "tick" }),
      el("line", { x1: CH.x, y1: base, x2: CH.x + CH.w, y2: base, class: "tick" }),
    );
    const stepE = Math.max(1, Math.ceil(E / 6));
    for (let e = 0; e <= E; e += stepE) {
      const x = CH.x + (CH.w * e) / E;
      layer.panel.append(
        el("line", { x1: x, y1: base, x2: x, y2: base + 5, class: "tick" }),
        text(`10^${e}`, { x, y: base + 19, "text-anchor": "middle", class: "tick-label" }),
      );
    }
    const pts = [];
    const SAMPLES = 90;
    for (let i = 0; i <= SAMPLES; i += 1) {
      const k = Math.round(10 ** ((i / SAMPLES) * E));
      pts.push(`${xAt(k).toFixed(1)} ${yAt(probabilityAt(k, st.N)).toFixed(1)}`);
    }
    layer.panel.appendChild(el("path", { d: `M${pts.join(" L")}`, style: "fill: none; stroke: var(--gold); stroke-width: 2.5" }));

    const marks = [
      { k: st.pktsFit, label: "hẹp", colour: "var(--eve)" },
      { k: st.widePkts, label: "rộng", colour: "var(--bob)" },
      { k: st.kGoal, label: "50 %", colour: "var(--alice)" },
    ];
    const placed = [];
    marks.forEach((m) => {
      if (!Number.isFinite(m.k) || m.k < 1) return;
      const x = xAt(Math.min(m.k, 10 ** E));
      const y = yAt(probabilityAt(m.k, st.N));
      layer.panel.append(
        el("line", { x1: x, y1: CH.y, x2: x, y2: base, style: `stroke: ${m.colour}; stroke-width: 1.2; stroke-dasharray: 4 4` }),
        el("circle", { cx: x, cy: y, r: 4, style: `fill: ${m.colour}` }),
      );
      // Nhãn dưới mốc: dời lên một dòng nếu mốc khác đã chiếm chỗ gần đó.
      let ly = base - 8;
      for (const px of placed) if (Math.abs(px - x) < 34) ly -= 17;
      placed.push(x);
      layer.panel.appendChild(text(m.label, { x, y: ly, "text-anchor": "middle", class: "tick-label", style: `fill: ${m.colour}` }));
    });
    layer.panel.append(
      text(`hẹp ${st.windowMs} ms: ${fmtInt(st.pktsFit)} gói -> ${fmtP(st.pFit)}`, { x: 60, y: base + 46, class: "cap" }),
      text(`rộng ${st.coldMs} ms: ${fmtInt(st.widePkts)} gói -> ${fmtP(st.pWide)}`, { x: 900, y: base + 46, "text-anchor": "end", class: "cap" }),
      text(`chạm ${fmtP(P_GOAL)} cần ${fmtInt(st.kGoal)} gói = ${fmtInt(st.windowsNeeded)} lượt tra lại = ${humanSeconds(st.forgeSeconds)}`, { x: 480, y: base + 74, "text-anchor": "middle", class: "cap", style: "fill: var(--eve)" }),
    );
    glow("cache", true, "var(--eve)");
  }

  // ------------------------------------------------------------ bước 5: ký và kiểm
  function panel5(st) {
    head(st.dnssec ? "máy thẩm quyền ký, bộ đệm tính lại từng tầng" : "DNSSEC đang tắt: đáp ứng không có trường ký nào", `chuỗi ${st.dnsOn.rows.length} tầng · ${fmtInt(st.chainBytes)} byte`);
    layer.panel.append(
      text("mục", { x: 60, y: 292, class: "tick-label" }),
      text("lưu", { x: 336, y: 292, class: "tick-label" }),
      text("tính lại", { x: 456, y: 292, class: "tick-label" }),
      text("kết quả", { x: 610, y: 292, class: "tick-label" }),
    );
    layer.panel.appendChild(el("line", { x1: 46, y1: 300, x2: 46, y2: 300 + st.dns.rows.length * 34 + 60, class: "wire" }));
    st.dns.rows.forEach((r, i) => {
      const y = 320 + i * 34;
      layer.panel.append(
        text(r.k, { x: 60, y, class: "cap" }),
        text(r.stored, { x: 336, y, class: "cap" }),
        text(r.recomputed, { x: 456, y, class: "cap" }),
        text(r.verdict, { x: 610, y, class: "cap", style: `fill: ${r.ok ? "var(--alice)" : "var(--eve)"}` }),
      );
      stamp(r.ok, 590, y - 4);
    });
    const fy = 320 + st.dns.rows.length * 34 + 24;
    const forgedAgain = st.dnssec ? short(signatureFor(ZSK, { name: DOMAIN, type: "A", data: FAKE_IP })) : "—";
    layer.panel.append(
      text(`A giả = ${FAKE_IP}`, { x: 60, y: fy, class: "cap", style: "fill: var(--eve)" }),
      text(st.dnssec ? short(st.sigA) : "—", { x: 336, y: fy, class: "cap" }),
      text(forgedAgain, { x: 456, y: fy, class: "cap" }),
      text(st.dnssec ? st.dns.forged.verdict : "nhận bừa như bước 2", { x: 610, y: fy, class: "cap", style: `fill: ${st.dnssec ? "var(--alice)" : "var(--eve)"}` }),
    );
    stamp(st.dnssec ? st.dns.forged.ok : false, 590, fy - 4);
    layer.panel.appendChild(
      text(`chuỗi: ${st.chainParts.map((p) => `${p.label} ${fmtInt(p.bytes)}`).join(" + ")} = ${fmtInt(st.chainBytes)} byte`, { x: 60, y: fy + 40, class: "cap" }),
    );
    glow("auth", st.dnssec, "var(--alice)");
    glow("cache", true, st.dnssec ? "var(--alice)" : "var(--eve)");
    if (!reducedMotion()) timers.push(setTimeout(() => ripple(cxOf("auth"), LANE_ANS, st.dnssec ? "var(--alice)" : "var(--eve)"), 180));
  }

  // ------------------------------------------------------------ bước 6: hai cột so sánh
  function panel6(st) {
    head("chuỗi tin cậy phải đi tới gốc: thiếu một khoen là về chế độ tin bừa", `bộ đệm ${st.dnssec ? "đang kiểm" : "đang bỏ qua việc kiểm"}`);
    const cols = [
      { cx: 288, name: DOMAIN, sub: "vùng có DNSSEC", chain: st.dnsOn, tone: "var(--alice)" },
      { cx: 672, name: PLAIN_DOMAIN, sub: "vùng chưa ký", chain: st.plain, tone: "var(--eve)" },
    ];
    layer.panel.appendChild(el("line", { x1: 480, y1: 288, x2: 480, y2: 528, style: "stroke: var(--rule); stroke-width: 1; stroke-dasharray: 4 6" }));
    const labels = ["gốc . -> referral", `DS ở ${SLD}`, "DNSKEY do KSK ký", "RRSIG bản ghi A"];
    cols.forEach((c) => {
      layer.panel.append(
        text(c.name, { x: c.cx, y: 300, "text-anchor": "middle", class: "cap big" }),
        text(c.sub, { x: c.cx, y: 320, "text-anchor": "middle", class: "cap", style: `fill: ${c.tone}` }),
      );
      c.chain.rows.forEach((r, i) => {
        const y = 352 + i * 34;
        stamp(r.ok, c.cx - 118, y - 4);
        layer.panel.append(
          text(labels[i], { x: c.cx - 98, y, class: "cap" }),
          text(r.ok ? "khớp" : r.ok === null ? "chưa dùng" : "trống", { x: c.cx + 96, y, "text-anchor": "end", class: "cap", style: `fill: ${r.ok ? "var(--alice)" : "var(--eve)"}` }),
        );
      });
      const good = c.chain.usable;
      layer.panel.append(
        el("rect", { x: c.cx - 130, y: 494, width: 260, height: 32, rx: 8, style: `fill: var(--panel); stroke: ${good ? "var(--alice)" : "var(--eve)"}; stroke-width: 1.5` }),
        text(`${c.chain.verified}/${c.chain.rows.length} tầng khớp — ${c.chain.status}`, { x: c.cx, y: 514, "text-anchor": "middle", class: "cap", style: `fill: ${good ? "var(--alice)" : "var(--eve)"}` }),
      );
    });
    glow("root", true);
    glow("tld", true, "var(--alice)");
  }

  // ------------------------------------------------------------ bước 7: cái giá
  function panel7(st) {
    head("DNSSEC mua bằng byte và mili giây — không mua được sự kín đáo", `đang ${st.dnssec ? "bật" : "tắt"}`);
    const maxB = Math.max(st.signedResp, EDNS0_MAX);
    const byteRow = (y, label, v, colour, on) => {
      const w = (560 * v) / maxB;
      layer.panel.append(
        text(label, { x: 190, y, "text-anchor": "end", class: "cap" }),
        text(`${fmtInt(v)} byte`, { x: 208 + w, y, class: "cap big" }),
      );
      barRect(200, y - 5, w, 18, `fill: ${colour}; opacity: ${on ? 0.9 : 0.45}`);
    };
    byteRow(306, "chưa ký", st.unsignedResp, "var(--ink-2)", !st.dnssec);
    byteRow(334, "có DNSSEC", st.signedResp, "var(--gold)", st.dnssec);
    for (const lim of [UDP_CLASSIC, EDNS0_MAX]) {
      const x = 200 + (560 * lim) / maxB;
      layer.panel.append(
        el("line", { x1: x, y1: 288, x2: x, y2: 354, style: "stroke: var(--eve); stroke-width: 1.2; stroke-dasharray: 3 3" }),
        text(String(lim), { x, y: 368, "text-anchor": "middle", class: "tick-label", style: "fill: var(--eve)" }),
      );
    }
    const maxMs = Math.max(st.coldMsSigned, st.warmMs, 1);
    const msRow = (y, label, v, colour, on) => {
      const w = (560 * v) / maxMs;
      layer.panel.append(
        text(label, { x: 190, y, "text-anchor": "end", class: "cap" }),
        text(`${v} ms`, { x: 208 + w, y, class: "cap big" }),
      );
      barRect(200, y - 5, w, 18, `fill: ${colour}; opacity: ${on ? 0.9 : 0.45}`);
    };
    msRow(410, "tra lần đầu", st.coldMsPlain, "var(--ink-2)", !st.dnssec);
    msRow(438, "+ DNSSEC", st.coldMsSigned, "var(--gold)", st.dnssec);
    msRow(466, "có cache", st.warmMs, "var(--alice)", true);
    layer.panel.append(
      text(`nội dung hỏi vẫn đi trần: ${st.visible} chặng đọc được "A? ${DOMAIN}"`, { x: 60, y: 500, class: "cap", style: "fill: var(--eve)" }),
      text("DNS-over-HTTPS che tên đó, nhưng không ký bản ghi", { x: 900, y: 500, "text-anchor": "end", class: "cap" }),
    );
    glow("cache", true);
    if (!reducedMotion()) timers.push(setTimeout(() => ripple(cxOf("auth"), LANE_ANS, "var(--gold)"), 160));
  }

  function ariaFor(st) {
    return [
      `Chuỗi tra cứu ${DOMAIN}: ${st.hops} chặng x ${st.latency} ms = ${st.coldMs} ms lần đầu, còn ${st.warmMs} ms khi bộ đệm đã giữ đáp án ${st.ttl} s.`,
      `Đáp ứng DNS không có trường chữ ký; ${st.dnssec ? `DNSSEC đang bật nên ${FAKE_IP} và ${STRAY_IP} bị loại, bản thật khớp ${st.dns.verified}/${st.dns.rows.length} tầng` : "DNSSEC đang tắt nên ba câu trả lời khác nhau cùng được nhận"}.`,
      `Không gian đoán ${fmtInt(st.N)} cặp mã giao dịch và cổng (${st.spaceBits} bit); cửa sổ ${st.windowMs} ms gửi kịp ${fmtInt(st.pktsFit)} gói, mô phỏng đếm ${fmtInt(st.sim.tried)} phép và ${fmtInt(st.sim.hits)} lần trúng, xác suất ${fmtP(st.pFit)}.`,
      `Đường cong p = 1 - (1 - 1/N)^k: cửa sổ hẹp ${fmtP(st.pFit)}, cửa sổ rộng ${fmtP(st.pWide)}, đạt 50 phần trăm cần ${fmtInt(st.kGoal)} gói tương đương ${humanSeconds(st.forgeSeconds)}.`,
      `Chuỗi DNSSEC ${st.dns.rows.length} tầng, ${st.dns.verified} tầng khớp thật, nặng ${fmtInt(st.chainBytes)} byte; bản ghi giả ${FAKE_IP} ${st.dnssec ? "bị loại" : "vẫn được nhận"}.`,
      `So sánh ${DOMAIN} với ${st.dnsOn.verified}/${st.dnsOn.rows.length} tầng khớp và ${PLAIN_DOMAIN} vùng chưa ký với ${st.plain.verified}/${st.plain.rows.length}: cột phải không có DS lẫn RRSIG.`,
      `Cái giá: đáp ứng ${fmtInt(st.unsignedResp)} byte lên ${fmtInt(st.signedResp)} byte, lượt tra ${st.coldMsPlain} ms lên ${st.coldMsSigned} ms, và ${st.visible} chặng vẫn đọc trần tên miền.`,
    ][step] || "";
  }

  function render(animate = true) {
    flush();
    clear(layer.panel);
    clear(layer.packets);
    clear(layer.fx);
    clear(layer.note);
    const st = stateOf(s);
    stage.setAttribute("aria-label", ariaFor(st));
    glowAll(false);

    if (step === 0) {
      panel1(st, animate);
      note(`${st.hops} chặng x ${st.latency} ms = ${st.coldMs} ms cho lượt đầu; bộ đệm giữ ${st.ttl} s nên lượt sau còn ${st.warmMs} ms.`, { sub: "mỗi dòng trong danh sách là một lần đọc bảng zone, không có số gõ tay" });
    } else if (step === 1) {
      panel2(st);
      note("Trường ký không tồn tại trong DNS trần: ai gõ đúng mã giao dịch và đúng cổng cũng là thẩm quyền.", {
        warn: !st.dnssec,
        sub: st.dnssec ? `DNSSEC đang bật — ${st.dns.verified}/${st.dns.rows.length} tầng khớp` : "không bật DNSSEC thì cả ba đáp ứng cùng được nhận, bất kể cổng nguồn",
      });
    } else if (step === 2) {
      panel3(st, animate);
      note(`${st.spaceBits} bit phải trúng trong ${st.windowMs} ms: ${fmtInt(st.pktsFit)} gói kịp bay, xác suất ${fmtP(st.pFit)}.`, {
        warn: true,
        sub: st.randPort ? "tắt \"Cổng nguồn ngẫu nhiên\" để xem không gian sụp về " + fmtInt(st.txidSpace) : "cổng cố định — bật lại để thấy không gian " + fmtInt(TXID_SPACE * PORT_SPACE),
      });
    } else if (step === 3) {
      panel4(st);
      note(`cửa sổ hẹp ${st.windowMs} ms: ${fmtP(st.pFit)} · cửa sổ rộng ${st.coldMs} ms: ${fmtP(st.pWide)}.`, {
        warn: st.pWide > 0.1,
        sub: "mọi điểm trên đường cong tính từ công thức, hai mốc vẽ theo đúng số gói kịp gửi",
      });
    } else if (step === 4) {
      panel5(st);
      note(st.dnssec ? `${st.dns.verified}/${st.dns.rows.length} tầng khớp; bản ghi giả ${FAKE_IP} bị loại.` : "chưa bật DNSSEC: không có chữ ký nào để kiểm.", {
        warn: !st.dnssec,
        sub: st.dnssec ? `chuỗi ${fmtInt(st.chainBytes)} byte, lượt tra ${st.coldMs} ms` : `bật để ký: thêm ${fmtInt(st.chainBytes)} byte và ${st.coldMsSigned - st.coldMsPlain} ms`,
      });
    } else if (step === 5) {
      panel6(st);
      note(`${DOMAIN} khớp ${st.dnsOn.verified}/${st.dnsOn.rows.length} tầng; ${PLAIN_DOMAIN} chỉ ${st.plain.verified}/${st.plain.rows.length}.`, {
        warn: true,
        sub: "một vùng chưa ký trả bộ đệm về đúng chế độ của bước 2",
      });
    } else {
      panel7(st);
      note(`+${fmtInt(st.chainBytes)} byte, +${st.coldMsSigned - st.coldMsPlain} ms — vẫn ${st.visible} chặng đọc trần tên miền bạn hỏi.`, {
        sub: "DNS-over-HTTPS che nội dung tra cứu, DNSSEC xác thực nội dung tra cứu: hai việc khác nhau",
      });
    }
    return st;
  }

  function telemetry() {
    const st = stateOf(s);
    return [
      { k: "chặng tra lần đầu", v: `${st.hops} (1 khách->bộ đệm + ${st.lookups} hỏi tiếp)`, tone: "" },
      { k: "không cache", v: `${st.coldMs} ms`, tone: "bad" },
      { k: "có cache", v: `${st.warmMs} ms`, tone: "ok" },
      { k: "bộ đệm giữ đáp án", v: `${st.ttl} s`, tone: "" },
      { k: "không gian đoán", v: `${fmtInt(st.N)} = ${fmtInt(st.txidSpace)} x ${fmtInt(st.portSpace)}`, tone: st.randPort ? "ok" : "bad" },
      { k: "bit phải trúng", v: `${st.spaceBits} bit`, tone: "" },
      { k: "gói kịp trong cửa sổ", v: fmtInt(st.pktsFit), tone: "" },
      { k: "xác suất một cửa sổ", v: fmtP(st.pFit), tone: st.pFit >= 0.1 ? "bad" : "ok" },
      { k: "gói cần cho 50 %", v: fmtInt(st.kGoal), tone: "" },
      { k: "lượt tra phải đánh lại", v: Number.isFinite(st.windowsNeeded) ? fmtInt(st.windowsNeeded) : "—", tone: st.windowsNeeded <= 100 ? "bad" : "ok" },
      { k: "giây để giả bản ghi", v: humanSeconds(st.forgeSeconds), tone: "" },
      { k: "mô phỏng đếm thật", v: `${fmtInt(st.sim.tried)} gói, ${fmtInt(st.sim.hits)} trúng`, tone: "" },
      { k: "byte chuỗi DNSSEC", v: st.dnssec ? `${fmtInt(st.chainBytes)} byte` : "0 (chưa ký)", tone: st.dnssec ? "ok" : "bad" },
      { k: "kiểm chuỗi tin cậy", v: st.dnssec ? `${st.dns.verified}/${st.dns.rows.length} khớp` : "tắt", tone: st.dnssec && st.dns.verified === st.dns.rows.length ? "ok" : "bad" },
      { k: "vùng chưa ký", v: `${st.plain.verified}/${st.plain.rows.length} khớp`, tone: "bad" },
    ];
  }

  function brute() {
    const st = stateOf(s);
    const r = st.huntRun;
    const headMsg = r.first
      ? `Bắn thật ${fmtInt(r.first)} gói thì trúng cặp (mã ${hex4(st.targetTxid)}, cổng ${st.targetPort}): bộ đệm nhận bản ghi giả ${FAKE_IP} và giữ nó ${st.ttl} s.`
      : `Đã bắn ${fmtInt(r.tried)} gói liên tục mà chưa trúng: không gian ${fmtInt(st.N)} khả năng (${st.spaceBits} bit) lớn hơn hẳn số gói một cửa sổ chứa nổi.`;
    note(headMsg, {
      warn: true,
      sub: `50 % cần ${fmtInt(st.kGoal)} gói, 95 % cần ${fmtInt(st.kAll)} — ${humanSeconds(st.forgeSeconds)} ở ${fmtInt(PKT_RATE)} gói/giây; cửa sổ ${st.windowMs} ms chỉ kịp ${fmtInt(st.pktsFit)}.`,
    });
    if (!reducedMotion()) {
      clear(layer.packets);
      const xa = cxOf("cache") - 44;
      const xb = cxOf("client") + 44;
      for (let i = 0; i < 6; i += 1) {
        timers.push(setTimeout(() => {
          const lane = LANE_ANS + 26 + i * 13;
          const g = el("g", { class: "packet eve", transform: `translate(${xb} ${lane})` });
          g.append(
            el("rect", { x: -28, y: -11, width: 56, height: 22, rx: 8, style: "stroke: var(--eve)" }),
            text(hex4((st.targetTxid + i * 7919) & 0xFFFF), { y: 4, "text-anchor": "middle", class: "packet-label", style: "font-size: 11px; fill: var(--eve)" }),
          );
          layer.packets.appendChild(g);
          T({
            from: xb, to: xa, dur: 300, ease: easeOut,
            step: (v) => g.setAttribute("transform", `translate(${v} ${lane})`),
            done: () => T({ from: 1, to: 0, dur: 180, step: (o) => { g.style.opacity = String(o); }, done: () => g.remove() }),
          });
        }, i * 110));
      }
    }
    return { tried: r.tried, hits: r.hits, first: r.first, kGoal: st.kGoal, kAll: st.kAll };
  }

  function build() {
    clear(stage);
    stage.setAttribute("viewBox", `0 0 ${W} ${H}`);
    stage.setAttribute("role", "img");
    layer.nodes = el("g", {});
    layer.panel = el("g", {});
    layer.fx = el("g", {});
    layer.packets = el("g", {});
    layer.note = el("g", {});
    stage.append(layer.nodes, layer.panel, layer.fx, layer.packets, layer.note);
    buildNodes();
  }

  build();
  render(false);

  return {
    setStep(i, { animate = true } = {}) {
      step = clamp(Math.round(Number(i) || 0), 0, steps.length - 1);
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
    destroy() {
      flush();
      clear(stage);
    },
  };
}
