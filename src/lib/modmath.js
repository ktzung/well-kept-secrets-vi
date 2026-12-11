// Số học mô-đn bằng BigInt — nguồn sự thật duy nhất cho bài "Trao đổi khóa".
// Mọi con số trên hình và trong lời giảng đều lấy từ các hàm dưới đây.

export function modPow(base, exp, mod) {
  if (mod === 1n) return 0n;
  let result = 1n;
  let b = ((base % mod) + mod) % mod;
  let e = exp;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % mod;
    b = (b * b) % mod;
    e >>= 1n;
  }
  return result;
}

// Log rời rạc bằng vét cạn: tìm x nhỏ nhất sao cho g^x ≡ target (mod p).
// Có trần phép thử để trình duyệt không treo khi p lớn — `capped` nói thẳng là chưa xong.
export function discreteLog(g, target, p, cap = 200000n) {
  let acc = 1n;
  const base = ((g % p) + p) % p;
  for (let x = 0n; x < cap; x += 1n) {
    if (acc === target) return { x, tries: x + 1n, capped: false };
    acc = (acc * base) % p;
  }
  return { x: null, tries: cap, capped: true };
}

// Bậc của g modulo p: số mũ nhỏ nhất k > 0 với g^k ≡ 1.
export function order(g, p, cap = 100000n) {
  let acc = 1n;
  const base = ((g % p) + p) % p;
  for (let k = 1n; k <= cap; k += 1n) {
    acc = (acc * base) % p;
    if (acc === 1n) return { k, capped: false };
  }
  return { k: null, capped: true };
}

// Chu kỳ luỹ thừa g^1, g^2, ... dùng cho vòng nhảy trên đồng hồ mod.
export function powerCycle(g, p, length) {
  const out = [];
  let acc = 1n;
  const base = ((g % p) + p) % p;
  for (let i = 0; i < length; i += 1) {
    acc = (acc * base) % p;
    out.push(acc);
  }
  return out;
}

export const bits = (n) => {
  let v = n;
  let b = 0;
  while (v > 0n) { v >>= 1n; b += 1; }
  return b;
};

// Ước lượng thời gian vét cạn: `opsPerSec` là tốc độ kiểm tra giả định, nói rõ là giả định.
export function bruteSeconds(p, opsPerSec) {
  if (!opsPerSec || opsPerSec <= 0) return Infinity;
  return Number(p) / opsPerSec;
}

export function humanSeconds(sec) {
  if (!Number.isFinite(sec)) return "dài hơn tuổi vũ trụ";
  const u = [
    [31536000, "năm"],
    [86400, "ngày"],
    [3600, "giờ"],
    [60, "phút"],
    [1, "giây"],
  ];
  for (const [k, name] of u) {
    if (sec >= k) {
      const v = sec / k;
      if (v >= 1e12) return `${(v).toExponential(1).replace(".", ",")} ${name}`;
      return `${v >= 100 ? Math.round(v).toLocaleString("vi-VN") : v.toFixed(1).replace(".", ",")} ${name}`;
    }
  }
  return "dưới một giây";
}
