// Bài: Vì sao phân tích số lớn lại khó (chương 03 · Khóa công khai).
//
// Mô hình số của bài này CHẠY THẬT trên BigInt, cùng một n cho cả ba phương pháp:
//   · chia thử    — vòng lặp thử số chia 2, 3, 5, ... tới ⌊√p⌋, đếm từng phép chia;
//   · Fermat      — vòng lặp nâng a từ ⌈√n⌉ lên từng đơn vị, tìm a sao cho a² − n là số chính phương;
//   · rho Pollard — vòng lặp rùa/thỏ thật sự trên dãy x → (x² + c) mod n, tính gcd mỗi bước.
// Số bước lấy từ biến đếm của chính vòng lặp. Vòng lặp nhỏ còn được đối chiếu với dạng đóng
// của nó (hàng "kiểm tra mô hình" trong bảng số liệu nói rõ khớp hay lệch).
//
// Những con số viết thẳng đều là hằng số được dán nhãn, khai báo một lần ở đây:
//   OPS_PER_SEC  — tốc độ máy giả định, dùng để đổi số phép sang giây;
//   FERMAX/RHOMAX — trần vòng lặp để trình duyệt không treo, vượt trần thì báo "chưa xong";
//   RSA_* / FIPS_MARGIN — cỡ khóa và ngưỡng chuẩn FIPS 186-5 (dữ liệu chuẩn, không phải kết quả);
//   YEAR_SECONDS — hằng đổi năm; RHO_CONST — hệ số kỳ vọng birthday của rho.
// Ngoài ra không có ô nào gõ tay: mọi số trên hình, trong lời giảng và trong bảng đều dẫn xuất
// từ stateOf()/simOf() tại thời điểm vẽ.

import { el, text, tween, fade, clear, ringPoint, easeOut, easeInOut, reducedMotion } from "../lib/stage.js";
import { bits, bruteSeconds, humanSeconds } from "../lib/modmath.js";

const W = 960;
const H = 700;

const OPS_PER_SEC = 1e8;              // phép thử mỗi giây: giả định, nói rõ trong lời giảng
const YEAR_SECONDS = 365.25 * 24 * 3600;
const FERMAX = 400000;                // trần vòng Fermat cho một lần mô phỏng
const RHOMAX = 2500;                  // trần vòng rho cho một lần mô phỏng
const SAMPLE_MAX = 9;                 // số dòng lấy ra từ vòng lặp dài để vẽ
const RHO_DRAW = 240;                 // số điểm nhiều nhất vẽ thành vết đường
const RSA_SMALL_BITS = 512;           // cỡ modulus sàng trường số tổng quát đã phá (1999)
const RSA_NOW_BITS = 2048;            // cỡ khóa công khai phổ biến hôm nay
const FIPS_MARGIN = 100;              // FIPS 186-5: |p − q| > 2^(n/2 − 100)
const RHO_CONST = Math.sqrt(Math.PI / 2); // kỳ vọng của rho là RHO_CONST·√p

// Bảng số nguyên tố mẫu: tầng dưới dày để trượt "độ lệch" mượt, tầng trên thưa để đẩy n lên
// cỡ 10^11 mà mỗi vòng lặp vẫn chạy xong trong một nhịp vẽ. Tất cả đã kiểm nguyên tố.
const PRIMES = [
  2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71,
  73, 79, 83, 89, 97, 101, 103, 107, 109, 113, 127, 131, 137, 139, 149, 151, 157, 163, 167, 173,
  179, 181, 191, 193, 197, 199, 211, 223, 227, 229, 233, 239, 241, 251, 257, 269, 271, 277, 281, 283,
  293, 307, 311, 313, 317, 331, 337, 347, 353, 359, 367, 373, 379, 383, 389, 397, 401, 409, 419, 421,
  431, 433, 439, 443, 449, 457, 461, 463, 467, 479, 487, 491, 499, 503, 509, 521,
  1021, 2039, 4093, 8191, 16381, 32749, 65521, 89101, 159979, 160001, 269987, 270001,
  319993, 320009, 511997, 512009, 519997, 520019, 539993, 599999,
];
const IDX = new Map(PRIMES.map((p, i) => [p, i]));
const LAST = PRIMES.length - 1;
const iOf = (v) => Math.max(0, IDX.get(v) ?? 0);
const MAX_C = 5;

const N = (v) => Number(v);
const NF = new Intl.NumberFormat("vi-VN");
const fmt = (v) => {
  const x = N(v);
  if (!Number.isFinite(x)) return "vô hạn";
  return NF.format(Math.round(x));
};
const fix = (v, d = 1) => {
  const x = N(v);
  if (!Number.isFinite(x)) return "—";
  return x.toFixed(d).replace(".", ",");
};
// Số vượt tầm dấu phẩy động: nói bằng log10, dẫn xuất chứ không gõ tay.
const sci = (v) => {
  if (!Number.isFinite(v)) return "10^∞";
  if (Math.abs(v) < 1e6) return fmt(Math.round(v));
  const e = Math.floor(Math.log10(Math.abs(v)));
  return `${fix(v / 10 ** e, 1)}·10^${e}`;
};
const clampInt = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(v) || 0)));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function isqrt(n) {
  if (n < 2n) return n;
  let x = 1n << BigInt((bits(n) + 1) >> 1);
  for (;;) {
    const y = (x + n / x) >> 1n;
    if (y >= x) return x;
    x = y;
  }
}
function gcd(a, b) {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y) { const t = x % y; x = y; y = t; }
  return x;
}
// Dạng đóng của số ứng viên chia thử (2 rồi các số lẻ) tới `limit`. Được đối chiếu với vòng
// lặp thật ở telemetry; nhờ đó cỡ 512 bit vẫn nói được chi phí dù không ai chạy vòng lặp.
const candidatesTo = (limit) => {
  const x = Math.floor(N(limit));
  return x < 2 ? 0 : Math.floor((x + 1) / 2);
};
// Dạng đóng của số vòng Fermat: (p+q)/2 − ⌈√n⌉ + 1. Chỉ dùng để KIỂM vòng đếm thật và để chọn
// cặp đối chứng trong bảng, không bao giờ thay số đếm bằng số đoán.
function fermatClosed(p, q) {
  const n = BigInt(p) * BigInt(q);
  let a = isqrt(n);
  if (a * a < n) a += 1n;
  return N(((BigInt(p) + BigInt(q)) / 2n) - a) + 1;
}

// Lấy mẫu trong một vòng lặp dài: giữ tối đa cap phần tử, khoảng cách giữa các mẫu tự nới đôi
// khi tràn. Nhờ vậy một vòng vài trăm nghìn bước vẫn vẽ được mà không phải đoán số bước.
function sampler(cap) {
  let items = [];
  let stride = 1;
  let seen = 0;
  return {
    add(make) {
      if (seen % stride === 0) {
        items.push(make());
        if (items.length > cap) {
          items = items.filter((_, i) => i % 2 === 0);
          stride *= 2;
        }
      }
      seen += 1;
    },
    get total() { return seen; },
    list() { return items; },
  };
}

// ------------------------------------------------------------ ba phương pháp, ba vòng lặp thật
function runTrial(n, p) {
  const pBig = BigInt(p);
  const rootP = isqrt(pBig);
  const s = sampler(SAMPLE_MAX);
  let tries = 0;
  let factor = null;
  let d = 2;
  let last = 2;
  for (;;) {
    const db = BigInt(d);
    if (db * db > pBig) break;
    tries += 1;
    last = d;
    s.add(() => d);
    if (n % db === 0n) { factor = d; break; }
    d += d === 2 ? 1 : 2;
  }
  if (factor === null) factor = p; // chẳng lẻ nào chia hết tới √p ⇒ p nguyên tố, p chính là thừa số
  return {
    tries, factor, last,
    rootP: N(rootP),
    divisors: s.list(),
    matches: tries === candidatesTo(rootP),
  };
}

function runFermat(n) {
  // Điều kiện cần: một số viết được dưới dạng hiệu hai bình phương khi nó lẻ hoặc chia hết cho 4.
  const blocked = n % 4n === 2n;
  let a = isqrt(n);
  if (a * a < n) a += 1n;
  const start = N(a);
  if (blocked) return { tries: 0, start, hit: null, rows: [], capped: false, blocked: true };
  const s = sampler(SAMPLE_MAX);
  let i = 0;
  let hit = null;
  for (;;) {
    i += 1;
    const d = a * a - n;
    const b = isqrt(d);
    const exact = b * b === d;
    s.add(() => ({ a: N(a), d: N(d), b: N(b), exact }));
    if (exact) { hit = { a: N(a), d: N(d), b: N(b) }; break; }
    a += 1n;
    if (i >= FERMAX) break;
  }
  return { tries: i, start, hit, rows: s.list(), capped: hit === null, blocked: false };
}

function runRho(n, cIdx, p, q) {
  const c = BigInt(3 + cIdx);
  const f = (x) => (x * x + c) % n;
  let x = (BigInt(p + q) * 7n + 11n) % n;
  let y = x;
  let g = 1n;
  let i = 0;
  const draw = sampler(RHO_DRAW);
  draw.add(() => ({ x: N(x), y: N(y) }));
  while (g === 1n && i < RHOMAX) {
    i += 1;
    x = f(x);
    y = f(f(y));
    g = gcd(x > y ? x - y : y - x, n);
    draw.add(() => ({ x: N(x), y: N(y) }));
  }
  const win = g > 1n && g < n;
  return {
    tries: i,
    gcds: i,
    g: N(g),
    factor: win ? N(g) : null,
    dead: g === n,
    capped: g === 1n,
    c: 3 + cIdx,
    path: draw.list(),
  };
}

// ------------------------------------------------------------ mô hình cho một cặp (p, q)
const simCache = new Map();
function simOf(lo, hi, cIdx) {
  const key = `${lo}|${hi}|${cIdx}`;
  if (simCache.has(key)) return simCache.get(key);
  const p = PRIMES[lo];
  const q = PRIMES[hi];
  const n = BigInt(p) * BigInt(q);
  const rootN = isqrt(n);
  const trial = runTrial(n, p);
  const fermat = runFermat(n);
  const rho = runRho(n, cIdx, p, q);
  const wide = candidatesTo(rootN); // giá nếu thừa số nhỏ cỡ √n
  const ranked = [
    { name: "chia thử", tries: trial.tries },
    { name: "Fermat", tries: fermat.tries },
    { name: "rho", tries: rho.tries },
  ].sort((a, b) => a.tries - b.tries);
  const out = {
    lo, hi, p, q, n,
    gap: q - p,
    nbits: bits(n),
    pbits: bits(BigInt(p)),
    qbits: bits(BigInt(q)),
    rootN: N(rootN),
    trial,
    fermat,
    rho,
    wide,
    ranked,
    best: ranked[0],
    wideSeconds: bruteSeconds(BigInt(wide), OPS_PER_SEC),
    bestSeconds: Math.max(0, ranked[0].tries) / OPS_PER_SEC,
    fermatFactor: fermat.hit ? fermat.hit.a - fermat.hit.b : null,
    fermatOk: fermat.hit ? fermat.hit.a * fermat.hit.a - fermat.hit.b * fermat.hit.b === N(n) : null,
    productOk: BigInt(p) * BigInt(q) === n && trial.factor === p,
  };
  simCache.set(key, out);
  return out;
}

// Hai cặp ĐỐI CHỨNG cùng số bit: sát nhau nhất và xa nhau nhất mà bảng có. Dạng đóng chỉ dùng
// để chọn cặp; mọi số hiển thị vẫn là vòng đếm thật của vòng lặp.
const twinCache = new Map();
function twinsOf(bitlen, cIdx) {
  const key = `${bitlen}|${cIdx}`;
  if (twinCache.has(key)) return twinCache.get(key);
  let out = null;
  for (let d = 0; d <= 6 && !out; d += 1) {
    for (const b of d === 0 ? [bitlen] : [bitlen - d, bitlen + d]) {
      if (b < 3) continue;
      let near = null;
      let far = null;
      for (let i = 0; i < PRIMES.length; i += 1) {
        for (let j = i + 1; j < PRIMES.length; j += 1) {
          const p = PRIMES[i];
          const q = PRIMES[j];
          const n = BigInt(p) * BigInt(q);
          if (bits(n) !== b) continue;
          if (n % 4n === 2n) continue; // hiệu hai bình phương không tồn tại -> không so được
          const est = fermatClosed(p, q);
          if (!near || est < near.est) near = { p, q, est };
          if (!far || est > far.est) far = { p, q, est };
        }
      }
      if (near && far && near.p !== far.p) out = { near, far, bits: b };
    }
  }
  if (!out) {
    const only = simOf(iOf(269), iOf(277), cIdx);
    out = { near: only, far: only, bits: only.nbits };
  }
  const res = { bits: out.bits, near: simOf(iOf(out.near.p), iOf(out.near.q), cIdx), far: simOf(iOf(out.far.p), iOf(out.far.q), cIdx) };
  res.same = out.near === out.far;
  res.ratio = Math.max(1, res.far.fermat.tries) / Math.max(1, res.near.fermat.tries);
  twinCache.set(key, res);
  return res;
}

// ------------------------------------------------------------ hai cỡ khóa lớn: chỉ ngoại suy
const BIG = (() => {
  const half = RSA_SMALL_BITS / 2;         // p và q mỗi số 256 bit
  const lgRootP = half / 2;                // √p = 2^128
  const trialOps = 2 ** lgRootP;
  const rhoOps = RHO_CONST * 2 ** lgRootP;
  const fermatOps = 2 ** (half - 3);       // (q − p)²/(8√n) khi hai thừa số chênh cỡ p
  return { half, lgRootP, trialOps, rhoOps, fermatOps };
})();

const RSA = (() => {
  const half = RSA_NOW_BITS / 2;                 // 1024 bit mỗi thừa số
  const lgGap = half - FIPS_MARGIN;              // ngưỡng FIPS buộc |p − q| > 2^924
  const lgFermat = 2 * lgGap - 3 - half;         // vòng Fermat ngay tại ngưỡng: 2^821
  const lgRho = half / 2;                        // √p = 2^512 bước cho rho
  return { half, lgGap, lgFermat, lgRho };
})();

// Đổi số phép sang chuỗi thời gian; vượt tầm dấu phẩy động thì nói bằng log10.
function timeOfOps(ops) {
  const sec = ops / OPS_PER_SEC;
  if (Number.isFinite(sec)) return humanSeconds(sec);
  const lgYears = Math.log10(ops) - Math.log10(OPS_PER_SEC) - Math.log10(YEAR_SECONDS);
  return `10^${Math.round(lgYears)} năm`;
}
const lg2Years = (lg2) => `10^${Math.round((lg2 - Math.log2(OPS_PER_SEC)) * Math.log10(2) - Math.log10(YEAR_SECONDS))}`;

// ------------------------------------------------------------ hợp đồng module
export const meta = {
  id: "phan-tich-so-lon",
  chapter: 3,
  title: "Vì sao phân tích số lớn lại khó",
  sub: "Chạy thật chia thử, Fermat và rho Pollard trên cùng một n — rồi nhìn cái giá đổi chiều",
  minutes: 11,
};

export const initialState = { size: iOf(509), span: 3, cIdx: 0, hint: true, hideRho: false };

export function controls(s) {
  const lo = clampInt(s.size, 0, LAST - 1);
  const spanMax = Math.max(1, LAST - lo);
  const span = clampInt(s.span, 1, spanMax);
  const qAt = (v) => PRIMES[Math.min(LAST, lo + clampInt(v, 1, spanMax))];
  return [
    {
      type: "range", id: "size", label: "Cỡ thừa số nhỏ p (danh sách số nguyên tố mẫu)",
      min: 0, max: LAST - 1, step: 1, value: lo,
      fmt: (v) => {
        const p = PRIMES[Math.min(LAST, clampInt(v, 0, LAST))];
        return `${p} · ${bits(BigInt(p))} bit`;
      },
    },
    {
      type: "range", id: "span", label: "Độ lệch p → q (cách nhau bao nhiêu số nguyên tố)",
      min: 1, max: spanMax, step: 1, value: span,
      fmt: (v) => `+${clampInt(v, 1, spanMax)} → q = ${qAt(v)} · ${bits(BigInt(qAt(v)))} bit`,
    },
    {
      type: "range", id: "cIdx", label: "Hằng số c trong hàm trộn x² + c của rho",
      min: 0, max: MAX_C, step: 1, value: clampInt(s.cIdx, 0, MAX_C),
      fmt: (v) => `x² + ${3 + clampInt(v, 0, MAX_C)}`,
    },
    { type: "toggle", id: "hint", label: "Đánh dấu Fermat khi nó là cách rẻ nhất", value: Boolean(s.hint) },
    { type: "toggle", id: "hideRho", label: "Ẩn số bước của rho", value: Boolean(s.hideRho) },
    { type: "button", id: "brute", label: "Chọn phương pháp rẻ nhất" },
  ];
}

function stateOf(s) {
  const lo = clampInt(s.size, 0, LAST - 1);
  const span = clampInt(s.span, 1, Math.max(1, LAST - lo));
  const cIdx = clampInt(s.cIdx, 0, MAX_C);
  const sim = simOf(lo, lo + span, cIdx);
  const tw = twinsOf(sim.nbits, cIdx);
  return {
    ...sim,
    lo, hi: lo + span, span, cIdx,
    twinBits: tw.bits,
    twinNear: tw.near,
    twinFar: tw.far,
    twinSame: tw.same,
    twinRatio: tw.ratio,
    hint: Boolean(s.hint),
    hideRho: Boolean(s.hideRho),
    rhoLabel: s.hideRho ? "đã ẩn" : fmt(sim.rho.tries),
    rhoGuess: RHO_CONST * sim.trial.rootP,
  };
}

export const steps = [
  {
    id: "tich",
    kicker: "Bản chất",
    title: "n chỉ là một tích hai số",
    body: (st) =>
      `Trên hình là n = ${fmt(st.n)}, một số trông không có gì đặc biệt. Nhưng nó đúng bằng ${st.p} × ${st.q}, và RSA đặt cược vào một chiều duy nhất: nhân thì rẻ, tách lại thành hai thừa số thì chưa ai làm nhanh. Nhìn cái thước dưới đáy: √p = ${fix(st.trial.rootP)} nằm sát mép trái, √n = ${fmt(st.rootN)} nằm xa hơn nhiều — mọi chi phí trong bài này đo bằng hai khoảng cách đó.`,
  },
  {
    id: "chiathu",
    kicker: "Cách cũ nhất",
    title: "Chia thử: vạch quét dừng ở √p, trần thật mới là √n",
    body: (st) =>
      `Chấm vàng quét từ 2 lên phải — 2, 3, 5, rồi các số lẻ — mỗi bước nhảy là một phép chia lấy dư thật sự. ${st.trial.tries === 0
        ? `Vòng lặp không phải thử số nào: ⌊√${st.p}⌋ = ${fix(st.trial.rootP)}, ngay 2² đã vượt ${st.p}.`
        : `Nó dừng sau ${fmt(st.trial.tries)} phép vì ${st.trial.last}² đã quá p = ${st.p}: chẳng số nào chia hết, nên ${st.p} là số nguyên tố và thừa số đầu tiên vừa bị bóc ra.`} Vạch đỏ cuối trục là trần √n = ${fmt(st.rootN)}: nếu p to cỡ ấy thì phải quét ${fmt(st.wide)} ứng viên, gấp ${fix(st.wide / Math.max(1, st.trial.tries), 0)} lần, tức ${humanSeconds(st.wideSeconds)} ở ${sci(OPS_PER_SEC)} phép mỗi giây.` + (st.trial.matches ? "" : " (vòng đếm thật lệch công thức — coi như mô hình đang hỏng)"),
  },
  {
    id: "fermat",
    kicker: "Hiệu hai bình phương",
    title: "Fermat: hai bình phương tiến lại gần nhau",
    body: (st) => st.fermat.blocked
      ? `Fermat tìm a sao cho n = a² − b². Với n = ${fmt(st.n)} chẵn nhưng không chia hết cho 4, hiệu hai bình phương không tồn tại: a² − n luôn dư 2 hoặc 3 khi chia cho 4, mà số chính phương chỉ dư 0 hoặc 1. Vòng lặp vì thế quay mãi vô ích — đó chính là chỗ Fermat chết, và cũng là chỗ nó cực mạnh.`
      : st.fermat.capped
        ? `Fermat quay ${fmt(st.fermat.tries)} vòng (trần mô phỏng ${fmt(FERMAX)}) mà chưa gặp số chính phương nào. Hai thừa số đang quá xa nhau nên quảng đường từ ⌈√n⌉ = ${fmt(st.fermat.start)} tới nghiệm dài hơn mức một trình duyệt đếm nổi trong một nhịp vẽ.`
        : `Fermat viết n = a² − b² bằng cách nâng a từ ⌈√n⌉ = ${fmt(st.fermat.start)} lên từng đơn vị và hỏi a² − n có là số chính phương không. Bảng bên phải là đúng những dòng vòng lặp đi qua; tới vòng thứ ${fmt(st.fermat.tries)} thì a = ${fmt(st.fermat.hit.a)} và a² − n = ${fmt(st.fermat.hit.d)} = ${fmt(st.fermat.hit.b)}², tức p = a − b = ${fmt(st.fermatFactor)} còn q = a + b = ${fmt(st.fermat.hit.a + st.fermat.hit.b)} — khớp hẳn với ${st.p} và ${st.q}. Cái giá nằm trọn trong quảng đường từ ⌈√n⌉ tới (p+q)/2: hai thừa số càng sát nhau, quảng ấy càng ngắn.`,
  },
  {
    id: "rho",
    kicker: "Vệt xoắn",
    title: "rho Pollard: hai con chạy trong quầng modulo",
    body: (st) =>
      `Pollard không dò số chia. Ông ta thả hai con chạy trên cùng dãy x → (x² + ${st.rho.c}) mod n: con rùa đi một bước, con thỏ đi hai bước. Dãy chỉ có ${fmt(st.n)} giá trị nên sớm muộn hai con cũng đáp trùng nhau; lúc đó gcd(|x − y|, n) hết bằng 1 và bật ra một thừa số. ${st.rho.factor
        ? `Trên hình chúng gặp nhau ở bước ${st.rhoLabel}, gcd = ${fmt(st.rho.factor)} — và chỉ tốn ${fmt(st.rho.gcds)} phép gcd vì vòng lặp tính gcd mỗi bước. Kỳ vọng birthday là ${fix(RHO_CONST, 2)}·√p = ${fix(st.rhoGuess, 0)} bước, chứ không phải ${fmt(st.wide)} như chia thử.`
        : st.rho.dead
          ? `Hai vệt rơi đúng vào nhau trước khi gcd kịp nháy (gcd = n): hàm trộn lần này bị trùng vết. Đổi hằng số c sang giá trị khác là dãy nhảy đổi hình, và thường trúng ngay.`
          : `Chạy hết ${fmt(RHOMAX)} bước mà gcd vẫn bằng 1: trần mô phỏng đã chạm. Tăng cỡ p làm √p dài ra, hoặc đổi c.`} Đó là lý do rho sống khỏe tới ngày nay trong khi chia thử thì không.` + (st.hideRho ? " (Đang bật \"Ẩn số bước của rho\": cột vẫn cao thấp đúng, chỉ mất nhãn số.)" : ""),
  },
  {
    id: "soluong",
    kicker: "Cùng cỡ, khác giá",
    title: "Khoảng cách p − q đổi chi phí thế nào",
    body: (st) => st.twinSame
      ? `Bảng số nguyên tố mẫu chưa đủ cặp cùng ${st.twinBits} bit để đối chứng. Kéo thanh "cỡ p" lên các số lớn hơn để có hai tích cùng độ dài bit mà hình dạng khác nhau.`
      : `Hai cụm cột là hai tích cùng ${st.twinBits} bit${st.twinBits === st.nbits ? "" : " (lấy cỡ gần nhất có hai cặp để so)"}. Bên trái: ${st.twinNear.p} × ${st.twinNear.q}, hai thừa số sát nhau nhất bảng có — Fermat mất ${fmt(st.twinNear.fermat.tries)} vòng. Bên phải: ${st.twinFar.p} × ${st.twinFar.q}, xa nhau nhất — ${fmt(st.twinFar.fermat.tries)} vòng, gấp ${fix(st.twinRatio, 0)} lần. Nhưng nhìn hai cột kia mà xem: chia thử và rho lại rẻ hơn ở số bên phải, vì thừa số nhỏ bên đó chỉ là ${st.twinFar.p}. Cùng số bit không cùng chi phí, và ba phương pháp đo ba thứ khác nhau — đó là lý do RSA phải chặn cả ba mặt trận cùng lúc.`,
  },
  {
    id: "namtram",
    kicker: "Ngoại suy",
    title: "Nhảy lên 512 bit: không còn vòng lặp thật",
    body: (st) =>
      `Cỡ ${st.nbits} bit các bạn đang xem, mô hình còn chạy hết vòng lặp và đếm được từng bước. Với n ${RSA_SMALL_BITS} bit — p và q mỗi số ${BIG.half} bit — thì không ai chạy nổi nữa, chỉ còn công thức: chia thử phải quét tới ⌊√p⌋ = 2^${BIG.lgRootP} ≈ ${sci(BIG.trialOps)} ứng viên, rho cũng cỡ ${fix(RHO_CONST, 2)}·√p ≈ ${sci(BIG.rhoOps)} bước. Ở ${sci(OPS_PER_SEC)} phép mỗi giây, chừng đó là ${timeOfOps(BIG.rhoOps)}. Vạch dài dưới hình là ${RSA_SMALL_BITS} bit, đoạn tô là ${st.nbits} bit đang chọn — hai thế giới cách nhau vài nấc của thanh trượt.`,
  },
  {
    id: "rsa",
    kicker: "Chọn số",
    title: "Vì sao RSA buộc p và q xa nhau, và cỡ bao nhiêu",
    body: (st) => {
      const gapLg = Math.log2(Math.max(2, st.gap));
      return `Ba cột trên hình dạy đúng ba điều RSA phải tránh: Fermat chết ngay khi p và q sát nhau, chia thử và rho chết khi có một thừa số nhỏ. Khóa ${RSA_NOW_BITS} bit vì thế lấy p và q mỗi số ${RSA.half} bit, và FIPS 186-5 buộc |p − q| > 2^${RSA.lgGap}; mức chênh tối thiểu đó đẩy vòng Fermat lên cỡ 2^${RSA.lgFermat} = ${lg2Years(RSA.lgFermat)} năm, còn √p = 2^${RSA.lgRho} khiến rho cần ${lg2Years(RSA.lgRho)} năm ở cùng cỗ máy. Cặp đang chọn có |p − q| = ${fmt(st.gap)} ≈ 2^${fix(gapLg, 0)} — vạch đỏ trên trục dưới là ngưỡng chuẩn, và nó nằm tít bên phải cặp này. Hai điều cuối: trình sinh khóa còn loại các p mà p − 1 chỉ gồm thừa số nhỏ, và vì sàng trường số tổng quát (một thuật toán nhanh hơn hẳn ba cách ở đây) đã phá số 512 bit từ 1999, "đủ xa" và "đủ lớn" phải đi cùng nhau.`;
    },
  },
];

// ---------------------------------------------------------------- vẽ
export function create(host) {
  const { stage } = host;
  let s = { ...initialState };
  let step = 0;
  let cancels = [];
  let timers = [];
  const flush = () => {
    for (const c of cancels) c.cancel();
    cancels = [];
    for (const h of timers) clearTimeout(h);
    timers = [];
  };
  const dur = (ms) => (reducedMotion() ? 0 : ms);

  const CHART = { base: 452, top: 330, h: 122, cx: [220, 480, 740], bw: 96 };
  const RING = { cx: 300, cy: 196, r: 100 };
  const NOTE_Y = 556;

  const layer = {};
  function build() {
    clear(stage);
    stage.setAttribute("viewBox", `0 0 ${W} ${H}`);
    stage.setAttribute("role", "img");
    layer.head = el("g", { class: "l-head" });
    layer.main = el("g", { class: "l-main" });
    layer.chart = el("g", { class: "l-chart" });
    layer.note = el("g", { class: "l-note" });
    stage.append(layer.head, layer.main, layer.chart, layer.note);
  }

  function wrapWords(str, max) {
    const lines = [];
    let line = "";
    for (const w of String(str).split(" ")) {
      if (line && (line + " " + w).length > max) { lines.push(line); line = w; }
      else line = line ? `${line} ${w}` : w;
    }
    if (line) lines.push(line);
    return lines.slice(0, 3);
  }

  function note(str, { warn = false, sub = null } = {}) {
    clear(layer.note);
    const lines = wrapWords(str, 90);
    const t = el("text", { x: W / 2, y: NOTE_Y, "text-anchor": "middle", class: warn ? "note warn" : "note" });
    lines.forEach((ln, i) => t.appendChild(el("tspan", { x: W / 2, dy: i === 0 ? 0 : 20 }, ln)));
    layer.note.appendChild(t);
    if (sub) {
      const sl = wrapWords(sub, 100);
      sl.forEach((ln, i) => layer.note.appendChild(
        text(ln, { x: W / 2, y: NOTE_Y + lines.length * 20 + 14 + i * 18, "text-anchor": "middle", class: "note sub" }),
      ));
    }
  }

  const line = (g, x1, y1, x2, y2, style, extra = {}) =>
    g.appendChild(el("line", { x1, y1, x2, y2, style, ...extra }));

  // ------------------------------------------------------------ băng tiêu đề
  function drawHead(st) {
    clear(layer.head);
    const sd = steps[step];
    layer.head.appendChild(
      text(`${sd.kicker}  ·  ${sd.title}`, { x: 44, y: 56, class: "cap" }),
    );
    layer.head.appendChild(
      text(`n = ${fmt(st.n)}`, { x: 916, y: 56, "text-anchor": "end", class: "cap", style: "fill:var(--gold);font-weight:700" }),
    );
    line(layer.head, 44, 66, 916, 66, "stroke:var(--rule);stroke-width:1");
  }

  // ------------------------------------------------------------ bước 1: n chỉ là một tích
  function drawProduct(st) {
    clear(layer.main);
    const g = layer.main;
    g.appendChild(text("con số công khai mà người ta phải tách ra", { x: 480, y: 100, "text-anchor": "middle", class: "cap" }));
    const big = text(fmt(st.n), {
      x: 480, y: 146, "text-anchor": "middle", class: "cap big",
      style: "font-size:34px;fill:var(--ink);font-weight:700",
    });
    g.appendChild(big);
    fade(big, { dur: dur(420) });

    const eq = text(`n = p × q = ${st.p} × ${st.q}`, { x: 480, y: 184, "text-anchor": "middle", class: "cap big" });
    g.appendChild(eq);
    if (dur(0) === 0) eq.style.opacity = "1";
    else timers.push(setTimeout(() => fade(eq, { dur: 320 }), 260));

    const chips = [];
    for (const [label, tone, xEnd] of [[`p = ${st.p}`, "alice", 330], [`q = ${st.q}`, "bob", 630]]) {
      const wpx = 30 + label.length * 8.4;
      const grp = el("g", { class: `packet ${tone}`, transform: `translate(480 232)` });
      grp.append(
        el("rect", { x: -wpx / 2, y: -15, width: wpx, height: 30, rx: 15 }),
        text(label, { y: 5, "text-anchor": "middle", class: "packet-label" }),
      );
      g.appendChild(grp);
      chips.push([grp, xEnd]);
    }
    const fly = 620;
    chips.forEach(([grp, xEnd], i) => {
      tween({ from: 480, to: xEnd, dur: dur(fly), delay: 0, ease: easeOut, step: (v) => grp.setAttribute("transform", `translate(${v} 232)`) });
    });

    // thước 0 → q với bốn mốc suy ra từ mô hình
    const scaleMax = Math.max(st.q, st.rootN, 4);
    const xOf = (v) => 120 + 760 * clamp(v / scaleMax, 0, 1);
    const axisY = 400;
    line(g, 120, axisY, 880, axisY, "stroke:var(--rule);stroke-width:1.5");
    for (const v of [0, 0.25, 0.5, 0.75, 1]) {
      const x = 120 + 760 * v;
      line(g, x, axisY - 5, x, axisY + 5, "stroke:var(--rule)");
      g.appendChild(text(fmt(v * scaleMax), { x, y: axisY + 22, "text-anchor": "middle", class: "cap" }));
    }
    const marks = [
      { x: xOf(st.trial.rootP), t: "√p", tone: "var(--gold)", up: true },
      { x: xOf(st.rootN), t: "√n", tone: "var(--eve)", up: true },
      { x: xOf(st.p), t: "p", tone: "var(--alice)", up: false },
      { x: xOf(st.q), t: "q", tone: "var(--bob)", up: false },
    ];
    for (const m of marks) {
      // Nhãn giá trị của thước chiếm lane dưới sát trục (axisY + 22), nên p, q phải nhảy
      // xuống lane sâu hơn — nếu cùng một tung độ thì chữ "p" bị số 510 đè kín.
      line(g, m.x, m.up ? axisY - 16 : axisY + 6, m.x, m.up ? axisY : axisY + 34, `stroke:${m.tone};stroke-width:2`);
      g.appendChild(text(m.t, {
        x: m.x, y: m.up ? axisY - 22 : axisY + 46, "text-anchor": "middle", class: "cap",
        style: `fill:${m.tone};font-weight:700`,
      }));
    }
    g.appendChild(
      text(`√p = ${fix(st.trial.rootP)}  ·  √n = ${fmt(st.rootN)}  ·  p = ${st.p}  ·  q = ${st.q}`, {
        x: 480, y: 476, "text-anchor": "middle", class: "cap",
      }),
    );
  }

  // ------------------------------------------------------------ bước 2: chia thử
  function drawTrial(st) {
    clear(layer.main);
    const g = layer.main;
    const y = 214;
    const x0 = 140;
    const x1 = 860;
    const top = Math.max(4, st.rootN);
    const span = Math.log(top / 2);
    const xOf = (d) => clamp(x0 + 720 * (Math.log(Math.max(2, d) / 2) / span), x0, x1);

    g.appendChild(text("số chia ứng viên, trục logarit từ 2 tới √n", { x: 500, y: 112, "text-anchor": "middle", class: "cap" }));
    const counter = text(`đã thử 0 phép chia`, { x: 500, y: 150, "text-anchor": "middle", class: "cap big", style: "fill:var(--gold)" });
    g.appendChild(counter);
    line(g, x0, y, x1, y, "stroke:var(--rule);stroke-width:1.5");

    // vùng đã quét (vàng) và trần √n (đỏ)
    const zone = el("rect", { x: xOf(2), y: y - 26, width: 0, height: 52, rx: 4, style: "fill:var(--gold);opacity:0.14" });
    g.appendChild(zone);
    line(g, x1, y - 34, x1, y + 34, "stroke:var(--eve);stroke-width:2");
    g.appendChild(text(`trần √n = ${fmt(st.rootN)} → ${fmt(st.wide)} ứng viên`, {
      x: x1, y: y - 42, "text-anchor": "end", class: "cap", style: "fill:var(--eve)",
    }));

    const divs = st.trial.divisors;
    const shown = divs.length > 22 ? divs.filter((_, i) => i % Math.ceil(divs.length / 22) === 0) : divs;
    for (const d of shown) {
      const x = xOf(d);
      line(g, x, y - 9, x, y + 9, "stroke:var(--ink-2);stroke-width:1.2");
    }
    const dot = el("circle", { cx: xOf(2), cy: y, r: 7, class: "hop" });
    g.appendChild(dot);

    const stopX = xOf(Math.max(2, st.trial.rootP));
    const hitLine = text(
      st.trial.tries === 0
        ? `2² = 4 > p = ${st.p}: không cần thử số nào, ${st.p} là thừa số`
        : `dừng ở ${st.trial.last}: ${st.trial.last}² > ${st.p} ⇒ ${st.p} nguyên tố ⇒ p = ${st.p}`,
      { x: 500, y: 272, "text-anchor": "middle", class: "cap", style: "fill:var(--alice);font-weight:600" },
    );
    g.appendChild(hitLine);

    const target = st.trial.tries;
    tween({
      from: 0, to: 1, dur: dur(760), ease: easeInOut,
      step: (v) => {
        const x = x0 + (stopX - x0) * v;
        dot.setAttribute("cx", x);
        zone.setAttribute("width", Math.max(0, x - xOf(2)));
        counter.textContent = `đã thử ${fmt(v * target)} phép chia`;
      },
      done: () => {
        counter.textContent = `đã thử ${fmt(target)} phép chia`;
        dot.setAttribute("cx", stopX);
        tween({ from: 1, to: 0, dur: dur(420), step: (w) => dot.setAttribute("r", 7 + 5 * (1 - w)) });
      },
    });
  }

  // ------------------------------------------------------------ bước 3: Fermat
  function drawFermat(st) {
    clear(layer.main);
    const g = layer.main;
    const y = 214;
    const ax = 140;
    const bx = 560;
    const f = st.fermat;
    const aEnd = f.hit ? f.hit.a : f.start + Math.max(1, f.tries);

    g.appendChild(text("quãng đường của a: từ ⌈√n⌉ tới nghiệm", { x: 350, y: 112, "text-anchor": "middle", class: "cap" }));
    g.appendChild(text(`a = ⌈√n⌉ = ${fmt(f.start)}`, { x: ax, y: 196, class: "cap" }));
    g.appendChild(text(f.blocked ? "không có nghiệm" : `a = (p+q)/2 = ${fmt(aEnd)}`, { x: bx, y: 196, "text-anchor": "end", class: "cap" }));
    line(g, ax, y, bx, y, "stroke:var(--rule);stroke-width:1.5");
    const sweep = el("rect", { x: ax, y: y - 12, width: 0, height: 24, rx: 4, style: "fill:var(--gold);opacity:0.16" });
    g.appendChild(sweep);
    const dot = el("circle", { cx: ax, cy: y, r: 7, class: "hop" });
    g.appendChild(dot);
    const badge = text(`vòng thứ ${fmt(f.tries)}`, { x: 350, y: 262, "text-anchor": "middle", class: "cap big", style: "fill:var(--gold)" });
    g.appendChild(badge);

    // bảng a | a² − n | b — toàn bộ dòng lấy từ vòng lặp thật
    const rows = f.rows.slice(0, 6);
    const cx = [664, 800, 900];
    g.appendChild(text("a", { x: cx[0], y: 116, "text-anchor": "end", class: "cap", style: "fill:var(--ink)" }));
    g.appendChild(text("a² − n", { x: cx[1], y: 116, "text-anchor": "end", class: "cap", style: "fill:var(--ink)" }));
    g.appendChild(text("√(a² − n)", { x: cx[2], y: 116, "text-anchor": "end", class: "cap", style: "fill:var(--ink)" }));
    line(g, 588, 124, 906, 124, "stroke:var(--rule)");
    rows.forEach((r, i) => {
      const yy = 146 + i * 26;
      const grp = el("g", { style: "opacity:0" });
      grp.append(
        text(fmt(r.a), { x: cx[0], y: yy, "text-anchor": "end", class: "cap", style: "fill:var(--ink)" }),
        text(fmt(r.d), { x: cx[1], y: yy, "text-anchor": "end", class: "cap" }),
        text(r.exact ? fmt(r.b) : fix(Math.sqrt(r.d), 2), {
          x: cx[2], y: yy, "text-anchor": "end", class: "cap",
          style: r.exact ? "fill:var(--alice);font-weight:700" : "fill:var(--ink-2)",
        }),
      );
      g.appendChild(grp);
      if (dur(0) === 0) grp.style.opacity = "1";
      else timers.push(setTimeout(() => fade(grp, { dur: 240 }), 120 + i * 110));
    });

    const verdict = f.blocked
      ? `n ≡ 2 (mod 4) ⇒ a² − n không bao giờ là số chính phương`
      : f.capped
        ? `chưa gặp bình phương sau ${fmt(FERMAX)} vòng`
        : `p = a − b = ${fmt(st.fermatFactor)}  ·  q = a + b = ${fmt(st.fermat.hit.a + st.fermat.hit.b)}`;
    g.appendChild(text(verdict, { x: 350, y: 292, "text-anchor": "middle", class: "cap", style: `fill:${f.hit ? "var(--alice)" : "var(--eve)"};font-weight:600` }));

    tween({
      from: 0, to: 1, dur: dur(720), ease: easeInOut,
      step: (v) => {
        const x = ax + (bx - ax) * v;
        dot.setAttribute("cx", x);
        sweep.setAttribute("width", Math.max(0, x - ax));
        badge.textContent = `vòng thứ ${fmt(v * f.tries)}`;
      },
      done: () => {
        badge.textContent = `vòng thứ ${fmt(f.tries)}`;
        if (f.hit) {
          tween({ from: 9, to: 4, dur: dur(420), step: (r) => dot.setAttribute("r", r), done: () => dot.setAttribute("r", 6) });
          dot.setAttribute("class", "hop alice");
        } else {
          dot.setAttribute("class", "hop");
        }
      },
    });
  }

  // ------------------------------------------------------------ bước 4: rho Pollard
  function drawRho(st) {
    clear(layer.main);
    const g = layer.main;
    const { cx, cy, r } = RING;
    const nF = Number(st.n);
    g.appendChild(el("circle", { cx, cy, r, class: "ring-line" }));
    for (let k = 0; k < 24; k += 1) {
      const [x1, y1] = ringPoint(cx, cy, r - 6, k / 24);
      const [x2, y2] = ringPoint(cx, cy, r + 6, k / 24);
      g.appendChild(el("line", { x1, y1, x2, y2, class: "tick" }));
    }
    g.appendChild(text("vòng residues", { x: cx, y: cy - 8, "text-anchor": "middle", class: "cap" }));
    g.appendChild(text(`mod ${fmt(st.n)}`, { x: cx, y: cy + 14, "text-anchor": "middle", class: "cap", style: "fill:var(--ink)" }));

    const path = st.rho.path;
    // Rùa chạy trên vòng ngoài, thỏ trên vòng trong: hai vệt không trùng nhau ở từng đầu
    // quỹ đạo, mắt vẫn tách được hai con khi chúng đeo bám nhau.
    const ptT = (v) => ringPoint(cx, cy, r, (v % nF) / nF);
    const ptH = (v) => ringPoint(cx, cy, r - 17, (v % nF) / nF);
    const trailT = el("path", { class: "trail", d: "", style: "stroke:var(--alice)" });
    const trailH = el("path", { class: "trail", d: "", style: "stroke:var(--bob)" });
    g.append(trailT, trailH);
    const [sx, sy] = ptT(path[0].x);
    const [shx, shy] = ptH(path[0].y);
    const tort = el("circle", { r: 8, class: "hop alice", transform: `translate(${sx} ${sy})` });
    const hare = el("circle", { r: 6, class: "hop bob", transform: `translate(${shx} ${shy})` });
    g.append(tort, hare);

    const info = [
      ["hàm trộn", `x → (x² + ${st.rho.c}) mod n`, "var(--ink)"],
      ["đang ở bước", st.hideRho ? "đã ẩn" : "0", "var(--gold)"],
      ["gcd( |x − y| , n )", "1", "var(--ink-2)"],
      ["kỳ vọng", `${fix(RHO_CONST, 2)}·√p = ${fix(st.rhoGuess, 0)} bước`, "var(--ink-2)"],
    ];
    const refs = [];
    info.forEach(([k, v, colour], i) => {
      const yy = 122 + i * 30;
      g.appendChild(text(k, { x: 560, y: yy, class: "cap" }));
      const t = text(v, { x: 560, y: yy + 15, class: "cap", style: `fill:${colour};font-weight:600` });
      g.appendChild(t);
      refs.push(t);
    });
    const flash = el("circle", { cx: sx, cy: sy, r: 16, style: "fill:none;stroke:var(--eve);stroke-width:3;opacity:0" });
    g.appendChild(flash);

    let drawn = 0;
    let dT = `M${sx} ${sy}`;
    let dH = `M${shx} ${shy}`;
    trailT.setAttribute("d", dT);
    trailH.setAttribute("d", dH);
    const total = Math.max(1, path.length - 1);
    tween({
      from: 0, to: total, dur: dur(820), ease: easeInOut,
      step: (v) => {
        const i = Math.min(path.length - 1, Math.floor(v));
        const w = v - Math.floor(v);
        const a = path[i];
        const b = path[Math.min(i + 1, path.length - 1)];
        const [ax, ay] = ptT(a.x);
        const [bx, by] = ptT(b.x);
        const [hax, hay] = ptH(a.y);
        const [hbx, hby] = ptH(b.y);
        tort.setAttribute("transform", `translate(${ax + (bx - ax) * w} ${ay + (by - ay) * w})`);
        hare.setAttribute("transform", `translate(${hax + (hbx - hax) * w} ${hay + (hby - hay) * w})`);
        while (drawn < i) {
          drawn += 1;
          const [px, py] = ptT(path[drawn].x);
          const [qx, qy] = ptH(path[drawn].y);
          dT += ` L${px} ${py}`;
          dH += ` L${qx} ${qy}`;
        }
        trailT.setAttribute("d", dT);
        trailH.setAttribute("d", dH);
        if (!st.hideRho) refs[1].textContent = `bước ${fmt(v * (st.rho.tries / total))}`;
      },
      done: () => {
        if (!st.hideRho) refs[1].textContent = `bước ${fmt(st.rho.tries)}`;
        refs[2].textContent = st.rho.factor ? `= ${fmt(st.rho.factor)} (thừa số!)` : st.rho.dead ? "= n (hai vệt trùng khít)" : "= 1 (chưa ra)";
        refs[2].setAttribute("style", `fill:${st.rho.factor ? "var(--eve)" : "var(--ink-2)"};font-weight:700`);
        const last = path[path.length - 1];
        const [fx, fy] = ptT(last.x);
        flash.setAttribute("cx", fx);
        flash.setAttribute("cy", fy);
        if (st.rho.factor) {
          flash.style.opacity = "0.9";
          tween({ from: 26, to: 11, dur: dur(520), ease: easeOut, step: (rr) => flash.setAttribute("r", rr), done: () => { flash.style.opacity = "0.35"; } });
        }
      },
    });
  }

  // ------------------------------------------------------------ bước 5: hai tích cùng số bit
  function miniBars(g, x0, x1, sim, maxLog, title, hideRho) {
    const base = 272;
    const hmax = 96;
    const cx = [x0 + (x1 - x0) * 0.18, x0 + (x1 - x0) * 0.5, x0 + (x1 - x0) * 0.82];
    g.appendChild(text(title, { x: (x0 + x1) / 2, y: 122, "text-anchor": "middle", class: "cap big" }));
    g.appendChild(text(`${sim.p} × ${sim.q}`, { x: (x0 + x1) / 2, y: 144, "text-anchor": "middle", class: "cap" }));
    const names = ["chia thử", "Fermat", "rho"];
    const vals = [sim.trial.tries, sim.fermat.tries, sim.rho.tries];
    vals.forEach((v, i) => {
      const hgt = hmax * clamp(Math.log10(v + 1) / maxLog, 0.02, 1);
      const bw = (x1 - x0) * 0.2;
      const bar = el("rect", { x: cx[i] - bw / 2, y: base, width: bw, height: 0, rx: 4, style: "fill:var(--rule);stroke:var(--ink-2);stroke-width:1" });
      g.appendChild(bar);
      const lab = text(i === 2 && hideRho ? "ẩn" : fmt(v), { x: cx[i], y: base - 12, "text-anchor": "middle", class: "cap", style: "fill:var(--ink);font-weight:700" });
      g.appendChild(lab);
      g.appendChild(text(names[i], { x: cx[i], y: base + 18, "text-anchor": "middle", class: "cap" }));
      tween({ from: 0, to: hgt, dur: dur(520), ease: easeOut, step: (cur) => {
        bar.setAttribute("y", base - cur);
        bar.setAttribute("height", cur);
        lab.setAttribute("y", base - cur - 8);
      }, done: () => { if (i === 1) bar.setAttribute("style", "fill:var(--gold);opacity:0.45;stroke:var(--gold)"); } });
    });
  }

  function drawTwins(st) {
    clear(layer.main);
    const g = layer.main;
    const maxLog = Math.max(
      1,
      Math.log10(st.twinNear.fermat.tries + 1),
      Math.log10(st.twinFar.fermat.tries + 1),
      Math.log10(st.twinNear.trial.tries + 1),
      Math.log10(st.twinFar.trial.tries + 1),
      Math.log10(st.twinNear.rho.tries + 1),
      Math.log10(st.twinFar.rho.tries + 1),
    );
    const label = st.twinBits === st.nbits ? `cùng ${st.twinBits} bit` : `cỡ ${st.twinBits} bit gần nhất`;
    if (st.twinSame) {
      g.appendChild(text(`${label}: bảng mẫu chưa có hai cặp khác nhau để đối chứng`, { x: 480, y: 200, "text-anchor": "middle", class: "cap" }));
      return;
    }
    line(g, 480, 96, 480, 300, "stroke:var(--rule);stroke-dasharray:4 5");
    miniBars(g, 120, 456, st.twinNear, maxLog, `${label} · sát nhau`, st.hideRho);
    miniBars(g, 504, 840, st.twinFar, maxLog, `${label} · xa nhau`, st.hideRho);
  }

  // ------------------------------------------------------------ bước 6: 512 bit
  function drawBig(st) {
    clear(layer.main);
    const g = layer.main;
    const rows = [
      [`n ${RSA_SMALL_BITS} bit = p (${BIG.half} bit) × q (${BIG.half} bit)`, "var(--ink)"],
      [`chia thử tới ⌊√p⌋ = 2^${BIG.lgRootP} ≈ ${sci(BIG.trialOps)} ứng viên`, "var(--ink)"],
      [`rho ≈ ${fix(RHO_CONST, 2)}·√p ≈ ${sci(BIG.rhoOps)} bước · ${fmt(BIG.rhoOps / 1000)} nghìn giây mỗi tỷ bước`, "var(--ink-2)"],
      [`÷ ${sci(OPS_PER_SEC)} phép/giây = ${timeOfOps(BIG.rhoOps)}`, "var(--eve)"],
    ];
    rows.forEach(([v, colour], i) => {
      const t = text(v, { x: 480, y: 124 + i * 34, "text-anchor": "middle", class: "cap big", style: `fill:${colour}` });
      g.appendChild(t);
      fade(t, { dur: dur(400 + i * 90) });
    });
    g.appendChild(text(`thước so: đoạn tô là cỡ đang chọn (${st.nbits} bit), cả vạch là ${RSA_SMALL_BITS} bit`, {
      x: 480, y: 256, "text-anchor": "middle", class: "cap",
    }));
    line(g, 140, 282, 860, 282, "stroke:var(--rule);stroke-width:6");
    const seg = el("rect", { x: 140, y: 274, width: 0, height: 16, rx: 3, style: "fill:var(--gold)" });
    g.appendChild(seg);
    const want = 720 * clamp(st.nbits / RSA_SMALL_BITS, 0.004, 1);
    tween({ from: 0, to: want, dur: dur(620), ease: easeOut, step: (w) => seg.setAttribute("width", Math.max(2, w)) });
    g.appendChild(text(`${RSA_SMALL_BITS} bit`, { x: 860, y: 300, "text-anchor": "end", class: "cap" }));
    g.appendChild(text(`${st.nbits} bit`, { x: 140, y: 300, class: "cap", style: "fill:var(--gold);font-weight:700" }));
  }

  // ------------------------------------------------------------ bước 7: RSA chọn số
  function drawRsa(st) {
    clear(layer.main);
    const g = layer.main;
    const rows = [
      [`khóa ${RSA_NOW_BITS} bit: p và q mỗi số ${RSA.half} bit`, "var(--ink)"],
      [`FIPS 186-5 buộc |p − q| > 2^${RSA.lgGap}`, "var(--gold)"],
      [`ngay tại ngưỡng: Fermat ≈ 2^${RSA.lgFermat} vòng = ${lg2Years(RSA.lgFermat)} năm`, "var(--eve)"],
      [`rho cùng hàm trộn x² + ${st.rho.c}: √p = 2^${RSA.lgRho} ⇒ ≈ ${lg2Years(RSA.lgRho)} năm ở ${sci(OPS_PER_SEC)} phép/giây`, "var(--eve)"],
    ];
    rows.forEach(([v, colour], i) => {
      const t = text(v, { x: 480, y: 122 + i * 32, "text-anchor": "middle", class: "cap big", style: `fill:${colour}` });
      g.appendChild(t);
      fade(t, { dur: dur(380 + i * 90) });
    });
    // trục log2|p − q| với vùng bị loại
    const ax = 200;
    const bx = 760;
    const y = 262;
    const xOf = (lg) => ax + (bx - ax) * clamp(lg / RSA.half, 0, 1);
    line(g, ax, y, bx, y, "stroke:var(--rule);stroke-width:1.5");
    const zoneW = xOf(RSA.lgGap) - ax;
    const zone = el("rect", { x: ax, y: y - 16, width: 0, height: 32, rx: 3, style: "fill:var(--eve);opacity:0.16" });
    g.appendChild(zone);
    g.appendChild(text("vùng chuẩn loại: p, q quá sát nhau", { x: ax + 4, y: y - 16, class: "cap", style: "fill:var(--eve)" }));
    g.appendChild(text("log₂ |p − q| →", { x: bx, y: y - 16, "text-anchor": "end", class: "cap" }));
    line(g, xOf(RSA.lgGap), y - 22, xOf(RSA.lgGap), y + 22, "stroke:var(--gold);stroke-width:2");
    const myLg = Math.log2(Math.max(2, st.gap));
    const mk = el("circle", { cx: xOf(myLg), cy: y, r: 6, class: "hop alice" });
    g.appendChild(mk);
    g.appendChild(text(`ngưỡng 2^${RSA.lgGap}`, { x: xOf(RSA.lgGap), y: y + 22, "text-anchor": "middle", class: "cap", style: "fill:var(--gold);font-weight:700" }));
    g.appendChild(text(`|p − q| đang chọn ≈ 2^${fix(myLg, 0)}`, {
      x: Math.max(300, xOf(myLg)), y: y + 22, "text-anchor": "middle", class: "cap", style: "fill:var(--alice);font-weight:700",
    }));
    tween({ from: 0, to: zoneW, dur: dur(620), ease: easeOut, step: (w) => zone.setAttribute("width", Math.max(0, w)) });
  }

  // ------------------------------------------------------------ biểu đồ cột chung
  function drawChart(st) {
    clear(layer.chart);
    if (step === 0) return;
    const g = layer.chart;
    const { base, top, h, cx, bw } = CHART;
    const vals = [st.trial.tries, st.fermat.tries, st.rho.tries];
    const names = ["chia thử", "Fermat", "rho"];
    const maxT = Math.max(1, ...vals);
    const maxLog = Math.log10(maxT + 1);
    const active = step === 1 ? 0 : step === 2 ? 1 : step === 3 ? 2 : -1;
    line(g, 120, base, 860, base, "stroke:var(--ink-2);stroke-width:1.5");
    g.appendChild(text("0", { x: 112, y: base + 4, "text-anchor": "end", class: "cap" }));
    g.appendChild(text(sci(maxT), { x: 112, y: top + 2, "text-anchor": "end", class: "cap" }));
    line(g, 120, top, 860, top, "stroke:var(--rule);stroke-dasharray:3 6");
    vals.forEach((v, i) => {
      const hidden = st.hideRho && i === 2;
      const hh = h * clamp(Math.log10(v + 1) / maxLog, 0.02, 1);
      const on = i === active;
      const bar = el("rect", {
        x: cx[i] - bw / 2, y: base, width: bw, height: 0, rx: 5,
        style: on
          ? "fill:var(--gold);opacity:0.45;stroke:var(--gold);stroke-width:2"
          : "fill:var(--rule);stroke:var(--ink-2);stroke-width:1",
      });
      g.appendChild(bar);
      const lab = text(hidden ? "ẩn" : fmt(v), {
        x: cx[i], y: base - 12, "text-anchor": "middle", class: "cap",
        style: `fill:${on ? "var(--gold)" : "var(--ink)"};font-weight:700`,
      });
      g.appendChild(lab);
      g.appendChild(text(`${names[i]} · vòng`, { x: cx[i], y: base + 20, "text-anchor": "middle", class: "cap" }));
      tween({ from: 0, to: hh, dur: dur(520), ease: easeOut, step: (cur) => {
        bar.setAttribute("y", base - cur);
        bar.setAttribute("height", cur);
        lab.setAttribute("y", base - cur - 8);
      } });
    });
    const bestIdx = ["chia thử", "Fermat", "rho"].indexOf(st.best.name);
    const cheapFermat = st.hint && st.best.name === "Fermat";
    g.appendChild(text("số vòng đếm thật của ba phương pháp trên cùng một n · thang logarit", {
      x: 480, y: 512, "text-anchor": "middle", class: "cap",
    }));
    if (st.hint) {
      g.appendChild(text(`rẻ nhất: ${st.best.name} — ${fmt(st.best.tries)} vòng`, {
        x: cx[bestIdx], y: 488, "text-anchor": "middle", class: "cap",
        style: `fill:${cheapFermat ? "var(--gold)" : "var(--alice)"};font-weight:700`,
      }));
    }
  }

  // ------------------------------------------------------------ điều phối
  function noteFor(st) {
    if (step === 0) {
      return { text: `nhân hai số là một phép nhân; tìm lại hai số đó là việc chưa ai làm nhanh được`, sub: `n = ${fmt(st.n)} · ${st.nbits} bit · p = ${st.p} · q = ${st.q}` };
    }
    if (step === 1) {
      return {
        text: `chia thử: ${fmt(st.trial.tries)} phép chia thật cho p = ${st.p}; nếu p cỡ √n thì ${fmt(st.wide)} phép`,
        sub: `${sci(OPS_PER_SEC)} phép/giây ⇒ ${humanSeconds(bruteSeconds(BigInt(st.wide), OPS_PER_SEC))} cho trường hợp xấu · vệt vàng = quảng đã quét, vạch đỏ = trần √n`,
      };
    }
    if (step === 2) {
      const lastA = st.fermat.hit ? st.fermat.hit.a : st.fermat.start + st.fermat.tries;
      return {
        text: st.fermat.blocked
          ? `Fermat không áp dụng được cho n = ${fmt(st.n)}: nó ≡ 2 (mod 4)`
          : st.fermat.capped
            ? `vòng ${fmt(st.fermat.tries)}: a đã đi tới ${fmt(lastA)} mà chưa gặp bình phương — trần mô phỏng ${fmt(FERMAX)}`
            : `vòng ${fmt(st.fermat.tries)}: a = ${fmt(lastA)} → a² − n = ${fmt(st.fermat.hit.d)} = ${fmt(st.fermat.hit.b)}²`,
        sub: st.fermat.blocked
          ? "đổi cỡ p hoặc độ lệch để có n lẻ — Fermat sẽ chạy được"
          : `quãng a phải đi = (p+q)/2 − ⌈√n⌉ = ${fmt(Math.max(0, (st.p + st.q) / 2 - st.fermat.start))} · chia Fermat cho ${sci(OPS_PER_SEC)} = ${humanSeconds(st.fermat.tries / OPS_PER_SEC)}`,
      };
    }
    if (step === 3) {
      return {
        text: st.rho.factor
          ? `rho: ${st.hideRho ? "đã ẩn số bước" : `${fmt(st.rho.tries)} bước`} · ${fmt(st.rho.gcds)} phép gcd · trúng ${fmt(st.rho.factor)}`
          : st.rho.dead ? `rho: ${fmt(st.rho.tries)} bước rồi hai vệt trùng khít (gcd = n) — đổi c` : `rho: ${fmt(st.rho.tries)} bước, gcd vẫn bằng 1 — chạm trần mô phỏng ${fmt(RHOMAX)}`,
        warn: !st.rho.factor,
        sub: `kỳ vọng ${fix(RHO_CONST, 2)}·√p = ${fix(st.rhoGuess, 0)} bước · chia số bước thật cho ${sci(OPS_PER_SEC)} = ${humanSeconds(st.rho.tries / OPS_PER_SEC)}`,
      };
    }
    if (step === 4) {
      return st.twinSame
        ? { text: `cỡ ${st.twinBits} bit chưa có hai cặp để so`, sub: "kéo thanh cỡ p lên các số lớn hơn" }
        : {
          text: `cùng ${st.twinBits} bit: Fermat ${fmt(st.twinNear.fermat.tries)} vòng (sát nhau) ↔ ${fmt(st.twinFar.fermat.tries)} vòng (xa nhau), gấp ${fix(st.twinRatio, 0)} lần`,
          sub: `còn chia thử thì ngược: ${fmt(st.twinNear.trial.tries)} ↔ ${fmt(st.twinFar.trial.tries)} vòng — vì thừa số nhỏ bên phải chỉ là ${st.twinFar.p}`,
        };
    }
    if (step === 5) {
      return {
        text: `ngoại suy chứ không đếm: ${sci(BIG.trialOps)} ứng viên chia thử, ${sci(BIG.rhoOps)} bước rho`,
        sub: `${sci(OPS_PER_SEC)} phép/giây ⇒ ${timeOfOps(BIG.rhoOps)} — và đây mới là cỡ từng bị coi là an toàn`,
      };
    }
    return {
      text: `RSA ${RSA_NOW_BITS} bit: p, q mỗi số ${RSA.half} bit và |p − q| > 2^${RSA.lgGap} ⇒ Fermat ≈ 2^${RSA.lgFermat} vòng`,
      sub: `đó là lý do chuẩn không chỉ đòi số to mà còn đòi hai thừa số không sát nhau · vòng rho thật vừa đếm trên n = ${fmt(st.n)} với c = ${st.rho.c}: ${fmt(st.rho.tries)} bước`,
    };
  }

  function ariaFor(st) {
    const ways = `chia thử ${fmt(st.trial.tries)}, Fermat ${st.fermat.blocked ? "không áp dụng" : fmt(st.fermat.tries)}, rho ${st.hideRho ? "ẩn" : fmt(st.rho.tries)}`;
    return `Sơ đồ phân tích số lớn: n = ${fmt(st.n)} bằng ${st.p} nhân ${st.q}, ${st.nbits} bit. Số vòng đếm thật — ${ways}. Cách rẻ nhất là ${st.best.name}.`;
  }

  function render(animate = true) {
    flush();
    const st = stateOf(s);
    drawHead(st);
    if (step === 0) drawProduct(st);
    else if (step === 1) drawTrial(st);
    else if (step === 2) drawFermat(st);
    else if (step === 3) drawRho(st);
    else if (step === 4) drawTwins(st);
    else if (step === 5) drawBig(st);
    else drawRsa(st);
    drawChart(st);
    const nn = noteFor(st);
    note(nn.text, { warn: Boolean(nn.warn), sub: nn.sub });
    stage.setAttribute("aria-label", ariaFor(st));
    return st;
  }

  function telemetry() {
    const st = stateOf(s);
    const f = st.fermat;
    const modelOk = st.productOk && st.trial.matches
      && (f.hit ? st.fermatOk && st.fermatFactor === st.p : f.blocked || f.capped)
      && (st.rho.factor ? st.n % BigInt(st.rho.factor) === 0n : true);
    const rows = [
      { k: "n", v: fmt(st.n) },
      { k: "bits(n)", v: st.nbits },
      { k: "p", v: `${st.p} (${st.pbits} bit)`, tone: "alice" },
      { k: "q", v: `${st.q} (${st.qbits} bit)`, tone: "bob" },
      { k: "|p − q|", v: fmt(st.gap) },
      { k: "⌊√p⌋", v: fix(st.trial.rootP) },
      { k: "⌈√n⌉", v: fmt(st.rootN) },
      { k: "vòng chia thử", v: fmt(st.trial.tries) },
      { k: "vòng chia thử nếu p cỡ √n", v: fmt(st.wide), tone: "eve" },
      { k: "vòng Fermat", v: f.blocked ? "n ≡ 2 (mod 4)" : `${fmt(f.tries)}${f.capped ? " (chạm trần)" : ""}`, tone: f.hit ? "" : "eve" },
      { k: "nghiệm Fermat", v: f.hit ? `a=${fmt(f.hit.a)}, b=${fmt(f.hit.b)}` : "—", tone: f.hit ? "gold" : "eve" },
      { k: "vòng rho", v: st.hideRho ? "đã ẩn" : fmt(st.rho.tries) },
      { k: "số gcd đã tính", v: fmt(st.rho.gcds) },
      { k: "rho bật ra", v: st.rho.factor ? fmt(st.rho.factor) : st.rho.dead ? "gcd = n" : "chưa ra", tone: st.rho.factor ? "ok" : "bad" },
      { k: "ước lượng giây (cách rẻ nhất)", v: humanSeconds(st.best.tries / OPS_PER_SEC), tone: "gold" },
      { k: "ước lượng giây (chia thử tới √n)", v: humanSeconds(st.wideSeconds), tone: "bad" },
      {
        k: "kiểm tra mô hình",
        v: modelOk
          ? "vòng đếm khớp công thức"
          : `lệch: chia thử ${fmt(st.trial.tries)}/${fmt(candidatesTo(BigInt(st.trial.rootP)))}, Fermat ${fmt(f.tries)}/${fmt(fermatClosed(st.p, st.q))}`,
        tone: modelOk ? "ok" : "bad",
      },
    ];
    if (!st.twinSame) {
      rows.splice(12, 0,
        { k: `cùng ${st.twinBits} bit · Fermat sát nhau`, v: fmt(st.twinNear.fermat.tries), tone: "ok" },
        { k: `cùng ${st.twinBits} bit · Fermat xa nhau`, v: fmt(st.twinFar.fermat.tries), tone: "bad" },
      );
    }
    return rows;
  }

  function brute() {
    const st = stateOf(s);
    const order = st.ranked;
    const win = order[0];
    const worst = order[order.length - 1];
    const secs = win.tries / OPS_PER_SEC;
    const detail = win.name === "chia thử"
      ? `chia thử ${fmt(st.trial.tries)} phép chia, tìm ra ${st.trial.factor}`
      : win.name === "Fermat"
        ? `Fermat ${fmt(st.fermat.tries)} vòng nâng a, gặp ${st.fermat.hit ? `b = ${fmt(st.fermat.hit.b)}` : "chưa gặp bình phương"}`
        : `rho ${fmt(st.rho.tries)} bước, ${fmt(st.rho.gcds)} phép gcd, bật ra ${st.rho.factor ? fmt(st.rho.factor) : "không"}`;
    note(`Rẻ nhất cho n = ${fmt(st.n)} là ${win.name}: ${detail}.`, {
      warn: true,
      sub: `ba cách đếm thật: ${order.map((r) => `${r.name} ${fmt(r.tries)}`).join(" · ")}. Đắt nhất là ${worst.name} (${fmt(worst.tries)} vòng). Ở ${sci(OPS_PER_SEC)} phép/giây: ${humanSeconds(secs)}.`,
    });
    return { method: win.name, tries: win.tries, seconds: secs, factor: st.trial.factor };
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
      s.size = clampInt(s.size, 0, LAST - 1);
      s.span = clampInt(s.span, 1, Math.max(1, LAST - s.size));
      s.cIdx = clampInt(s.cIdx, 0, MAX_C);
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
