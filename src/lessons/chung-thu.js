// Bài: Chứng thư và cơ quan cấp.
// Mô hình sinh số nằm trọn trong tệp này: hàm trộn FNV-1a 64 bit tự viết + trộn lại cuối,
// chữ ký chứng thư là kết quả trộn thật, việc kiểm là phép so sánh thật chạy mỗi lần vẽ.
// Không có số gõ tay: độ rộng dấu đếm từ mặt nạ, khóa và serial dẫn xuất từ tên, ngày suy từ
// mốc hôm nay của mô hình, không gian giả mạo suy từ 2^độ rộng. Chỉ dùng API của stage.js.

import { el, text, tween, fade, clear, easeInOut, reducedMotion } from "../lib/stage.js";
import { bits, bruteSeconds, humanSeconds } from "../lib/modmath.js";

// ------------------------------------------------------------------ hàm trộn tự viết
const MASK = 0xFFFFFFFFFFFFFFFFn;   // trạng thái dồn vào đúng ô bit này
const WIDTH = Number(bits(MASK));   // 64 — đếm từ mặt nạ, không gõ tay
const HEXW = WIDTH / 4;             // số chữ số hex của một dấu trộn
const SPACE = MASK + 1n;            // 2^WIDTH giá trị đầu ra
const FNV_PRIME = 0x100000001b3n;
const FNV_OFFSET = 0xcbf29ce484222325n;
// Trộn lại lần cuối để một ký tự đổi là gần nửa số bit lật (con số lật đo bằng popcount thật).
const AV_A = 0xff51afd7ed558ccdn;
const AV_B = 0xc4ceb9fe1a85ec53n;
// Một lượt giả mạo phải chạy hết trong trình duyệt nên chỉ nhắm 1/8 chiều rộng; các mức
// rộng hơn là ƯỚC LỢY dẫn xuất từ chính độ rộng (2^(WIDTH/4), 2^WIDTH), không phải số gõ tay.
const FORGE_BITS = WIDTH / 8;
const FORGE_HEXW = FORGE_BITS / 4;
const FORGE_SPACE = 2n ** BigInt(FORGE_BITS);
const FORGE_MASK = FORGE_SPACE - 1n;
const FORGE_CAP = Number(FORGE_SPACE) * 8;          // trần phép thử của một lượt bấm
const MID_BITS = WIDTH / 4;                         // mức đối chiếu trên bảng số liệu
const REF_WIDTH = 256;                              // cỡ dấu trộn thật dùng, để đối chiếu
const OPS_PER_SEC = 1e9;                            // tốc độ giả định, nói rõ là giả định

// ------------------------------------------------------------------ kịch bản
const SITE = "khohangviet.vn";
// Bản gần giống: đổi đúng một chữ o thành số 0, vị trí sai do charDiff đo lại.
const LOOKALIKE = SITE.replace("o", "0");
const EVE_NAME = "ke-chan-giua";
const ROOT_NAME = "goc.noidam";
const caName = (i) => `tg${i}.noidam`;
// Mấy khóa gốc khác cùng nằm trong máy — số lượng đếm từ danh sách này.
const STORE = [ROOT_NAME, "goc.giangta", "goc.nenmong", "goc.lienket"];
const TODAY = Math.floor(Date.UTC(2026, 2, 1) / 86400000);   // "hôm nay" của mô hình
const LIFE = { root: 9125, ca: 2190, leaf: 397 };            // số ngày mỗi loại sống
const LEFT = { root: 3650, ca: 1200 };                       // còn bao nhiêu ngày thì tới mốc ấy
const DAY_RANGE = { min: -120, max: 300, step: 5 };
const DEPTH_MAX = 3;
// Những chứng thư khác cũng có tên trong danh sách thu hồi.
const OTHER = ["kho.vattu", "nongsan.mien", "ruaxe.gia", "dichvu.muon", "baogia.sieuthi"];

// ------------------------------------------------------------------ khung vẽ
const W = 960;
const H = 700;
const BW = 130;      // rộng một khối chứng thư
const PITCH = 176;   // khe 46 px giữa hai khối để nhãn "bằng khóa …" không đè chữ khối
const CH = { y: 108, h: 128 };
const PY = 258;      // bảng của bước hiện tại: PY .. PY + PH
const PH = 250;
const LEG_Y = 536;
const NY = 590;
const NOTE_MAX = 3;
const NOTE_WRAP = 94;

// CSS var chỉ đọc được trong thuộc tính style, không đọc được trong fill=...
const CARD = "fill:var(--panel);stroke:var(--rule);stroke-width:1.5";
const CARD_OK = "fill:var(--panel);stroke:var(--alice);stroke-width:2";
const CARD_BAD = "fill:var(--panel);stroke:var(--eve);stroke-width:2";
const CARD_GOLD = "fill:color-mix(in srgb, var(--gold) 13%, var(--panel));stroke:var(--gold);stroke-width:2";
const CARD_EVE = "fill:color-mix(in srgb, var(--eve) 11%, var(--panel));stroke:var(--eve);stroke-width:2";
const CARD_OFF = "fill:none;stroke:var(--rule);stroke-width:1.4;stroke-dasharray:6 4";
const CARD_BOB = "fill:color-mix(in srgb, var(--bob) 11%, var(--panel));stroke:var(--bob);stroke-width:2";
const LINE = "stroke:var(--ink-2);stroke-width:1.4;fill:none";
const RULE = "stroke:var(--rule);stroke-width:1.2;fill:none";
const WIRE = "stroke:var(--ink-2);stroke-width:1.4;fill:none;stroke-dasharray:7 5";
const INK = "var(--ink)";
const SUB = "var(--ink-2)";
const OKC = "var(--alice)";
const BADC = "var(--eve)";
const GOLD = "var(--gold)";

const N = (v) => Number(v);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = (v) => Math.round(v).toLocaleString("vi-VN");

function utf8Bytes(str) {
  const out = [];
  for (const ch of String(str)) {
    const cp = ch.codePointAt(0);
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f));
  }
  return out;
}

// Mỗi byte: trộn từng bit vào trạng thái rồi nhân, mặt nạ chặn kết quả về đúng WIDTH bit.
function roll(h, b) {
  return ((h ^ BigInt(b)) * FNV_PRIME) & MASK;
}

function mixInto(h, str) {
  let x = h;
  for (const b of utf8Bytes(str)) x = roll(x, b);
  return x;
}

function avalanche(h) {
  let x = ((h ^ (h >> 33n)) * AV_A) & MASK;
  x = ((x ^ (x >> 33n)) * AV_B) & MASK;
  return (x ^ (x >> 29n)) & MASK;
}

const mix = (str) => avalanche(mixInto(FNV_OFFSET, str));

const hexPad = (v, w) => v.toString(16).padStart(w, "0");
const digestHex = (v) => hexPad(v, HEXW);

function popcount(v) {
  let x = v;
  let n = 0;
  while (x) { n += Number(x & 1n); x >>= 1n; }
  return n;
}

// Khóa công khai, tên khóa, serial — tất cả dẫn xuất từ tên subject.
const pub = (subject) => mix(`${subject}|khoa-cong-khai`);
const pubHex = (subject) => digestHex(pub(subject));
const keyTag = (subject) => `kh-${pubHex(subject).slice(0, 4)}`;
const serialOf = (subject) => hexPad(mix(`${subject}|${pubHex(subject)}|lo`) & 0xffffffffn, 8);

// Thân chứng thư gồm sáu trường; chữ ký = trộn(thân + khóa công khai của bên ký).
const bodyOf = (c) => [c.subject, c.issuer, c.serial, c.notBefore, c.notAfter, c.pub].join("|");
const signHex = (body, issuerPubHex) => digestHex(mix(`${body}#${issuerPubHex}`));

function dayLabel(day) {
  const d = new Date(day * 86400000);
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
}

function charDiff(a, b) {
  const at = [];
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) if (a[i] !== b[i]) at.push(i);
  return { at, count: at.length };
}

const disp = (name) => (name.length > 11 ? `${name.slice(0, 10)}…` : name);
const roleOf = (i, last) => (i === 0 ? "gốc tự ký" : i === last ? "chứng thư lá" : `trung gian ${i}`);

// ------------------------------------------------------------------ dựng chuỗi và duyệt
function buildCerts(depth, daysOut, subject) {
  const names = [ROOT_NAME];
  for (let i = 1; i <= depth; i += 1) names.push(caName(i));
  names.push(subject);
  const list = [];
  for (let i = 0; i < names.length; i += 1) {
    const isRoot = i === 0;
    const isLeaf = i === names.length - 1;
    const issuer = isRoot ? ROOT_NAME : names[i - 1];
    const life = isLeaf ? LIFE.leaf : isRoot ? LIFE.root : LIFE.ca;
    // notAfter của lá = mốc hôm nay cộng đúng lượng thanh trượt đang chỉ.
    const notAfter = isLeaf ? TODAY + daysOut : isRoot ? TODAY + LEFT.root : TODAY + LEFT.ca - (i - 1) * 365;
    const c = {
      tier: i,
      role: roleOf(i, names.length - 1),
      subject: names[i],
      issuer,
      self: isRoot,
      isLeaf,
      serial: serialOf(names[i]),
      notBefore: notAfter - life,
      notAfter,
      pub: pubHex(names[i]),
      key: keyTag(names[i]),
    };
    c.body = bodyOf(c);
    // Gốc tự ký thì issuer chính là nó, nên công thức ký dùng chung cho mọi tầng.
    c.signature = signHex(c.body, pubHex(issuer));
    list.push(c);
  }
  return list;
}

// Duyệt chuỗi theo chiều issuer -> subject. Mỗi tầng: trộn lại thân bằng khóa của cha, SO với
// dấu đã ký (phép so sánh thật), trừ ngày hôm nay khỏi notAfter, rồi xét tên và danh sách thu hồi.
function walkChain(certs, crl, opts) {
  const checks = [];
  const levels = [];
  let digests = 0;
  let dateCompares = 0;
  let nameCompares = 0;
  let crlCompares = 0;
  for (let i = 0; i < certs.length; i += 1) {
    const c = certs[i];
    const parent = i === 0 ? c : certs[i - 1];
    const issuerPub = pubHex(parent.subject);
    const recomputed = signHex(c.body, issuerPub);
    digests += 1;
    const sigOk = recomputed === c.signature;
    checks.push({ i, tier: c.role, kind: "dấu trộn", ok: sigOk, n: digests, a: recomputed, b: c.signature, key: keyTag(parent.subject), self: i === 0, counter: "digest" });
    const daysLeft = c.notAfter - TODAY;
    dateCompares += 1;
    const dateOk = daysLeft >= 0;
    checks.push({ i, tier: c.role, kind: "hiệu lực", ok: dateOk, n: dateCompares, a: dayLabel(c.notAfter), b: String(daysLeft), key: keyTag(parent.subject), counter: "date" });
    levels.push({
      i, role: c.role, subject: c.subject, issuer: parent.subject, self: i === 0, isLeaf: c.isLeaf, key: keyTag(parent.subject),
      recomputed, stored: c.signature, sigOk, daysLeft, dateOk, serial: c.serial, revoked: false, chainBad: false, nameOk: true,
    });
  }
  const leaf = levels[levels.length - 1];
  const longest = Math.max(opts.requested.length, leaf.subject.length);
  nameCompares += longest;
  const diff = charDiff(opts.requested, leaf.subject);
  const nameOk = diff.count === 0;
  leaf.nameOk = nameOk;
  checks.push({ i: leaf.i, tier: "tên miền", kind: "khớp tên", ok: nameOk, n: nameCompares, a: opts.requested, b: leaf.subject, counter: "name" });

  let revokedIdx = -1;
  for (let i = 0; i < levels.length; i += 1) {
    crlCompares += 1;
    if (crl.indexOf(levels[i].serial) >= 0) {
      levels[i].revoked = true;
      if (revokedIdx < 0) revokedIdx = i;
    }
  }
  if (revokedIdx >= 0) {
    // Tầng bị nêu tên và mọi tầng phía dưới nó mất tác dụng.
    for (let i = revokedIdx; i < levels.length; i += 1) levels[i].chainBad = true;
    checks.push({ i: revokedIdx, tier: levels[revokedIdx].role, kind: "thu hồi", ok: false, n: crlCompares, a: levels[revokedIdx].serial, b: "có trong danh sách", counter: "crl" });
  } else {
    checks.push({ i: leaf.i, tier: "thu hồi", kind: "thu hồi", ok: true, n: crlCompares, a: leaf.serial, b: "không có", counter: "crl" });
  }

  // Khóa mà trình duyệt thật sự cầm: tên khớp thì giữ khóa của cửa hàng, tên lệch thì khóa kẻ chặn.
  const presented = nameOk ? pubHex(opts.requested) : pubHex(EVE_NAME);
  const pinned = pubHex(opts.requested);
  const pinOk = presented === pinned;
  if (opts.pin) {
    checks.push({ i: leaf.i, tier: "chốt ghim", kind: "khóa đã ghim", ok: pinOk, n: 1, a: keyTag(opts.requested), b: keyTag(EVE_NAME), counter: "pin" });
  }
  const failed = checks.filter((c) => !c.ok);
  return {
    levels, checks, digests, dateCompares, nameCompares, crlCompares, diff, nameOk, revokedIdx,
    presented, pinned, pinOk, longest,
    reason: failed.length === 0 ? "duyệt" : failed[0].kind,
    ok: failed.length === 0,
  };
}

function buildCrl(revoked, certs, caIdx) {
  const base = OTHER.slice(0, 3).map((n) => serialOf(n));
  if (!revoked) return { serials: base, struck: -1, target: null };
  const target = certs[caIdx].serial;
  return { serials: base.concat([target]), struck: base.length, target };
}

// Vét một thân chứng thư KHÁC có dấu trộn trùng FORGE_BITS bit thấp. Thân đã trộn sẵn, mỗi
// ứng viên chỉ trộn thêm số dùng một lần — phép so vẫn là dấu trộn đầy đủ của cả thân.
function forgeSearch(targetHex, baseBody, cap) {
  const want = BigInt(`0x${targetHex}`) & FORGE_MASK;
  const head = mixInto(FNV_OFFSET, baseBody);
  for (let k = 0; k < cap; k += 1) {
    if ((avalanche(mixInto(head, String(k))) & FORGE_MASK) === want) return { tries: k + 1, nonce: k, found: true };
  }
  return { tries: cap, nonce: -1, found: false };
}

function stateOf(s) {
  const depth = clamp(Math.round(N(s.depth) || 1), 1, DEPTH_MAX);
  const daysOut = clamp(Math.round(N(s.daysOut) || 0), DAY_RANGE.min, DAY_RANGE.max);
  const domainOk = s.domainOk !== false;
  const revoked = Boolean(s.revoked);
  const pin = Boolean(s.pin);
  const subject = domainOk ? SITE : LOOKALIKE;
  const certs = buildCerts(depth, daysOut, subject);
  const caIdx = depth;                     // tầng trung gian cuối: bên ký chứng thư lá
  const crl = buildCrl(revoked, certs, caIdx);
  const run = walkChain(certs, crl.serials, { requested: SITE, pin });
  const leaf = certs[certs.length - 1];
  const leafLeft = leaf.notAfter - TODAY;
  const issuerPub = pubHex(leaf.issuer);
  const forge = forgeSearch(leaf.signature, `${leaf.body}|n`, FORGE_CAP);
  const forgedHex = digestHex(mix(`${leaf.body}|n${forge.nonce >= 0 ? forge.nonce : forge.tries}`));
  const forgeBits = WIDTH - popcount(BigInt(`0x${forgedHex}`) ^ BigInt(`0x${leaf.signature}`));
  // Đổi một ký tự trong tên miền thì bao nhiêu bit của dấu lật? Đo thật bằng popcount.
  const altBody = `${leaf.body.slice(0, 3)}x${leaf.body.slice(4)}`;
  const avFlip = WIDTH - popcount(BigInt(`0x${signHex(altBody, issuerPub)}`) ^ BigInt(`0x${leaf.signature}`));
  const roots = STORE.map((n) => ({ name: n, key: keyTag(n) }));
  return {
    depth, daysOut, domainOk, revoked, pin, subject, certs, crl, run, caIdx, leaf, leafLeft,
    forge, forgedHex, forgeBits, avFlip, roots,
    levels: run.levels, checks: run.checks, digests: run.digests, dateCompares: run.dateCompares,
    nameCompares: run.nameCompares, crlCompares: run.crlCompares, diff: run.diff, revokedIdx: run.revokedIdx,
    verdict: { ok: run.ok, reason: run.reason },
    pinOk: run.pinOk, pinnedTag: keyTag(SITE), presentedTag: run.nameOk ? keyTag(SITE) : keyTag(EVE_NAME),
    pinned: run.pinned, presented: run.presented,
    evePub: pubHex(EVE_NAME), eveKey: keyTag(EVE_NAME),
    redCount: run.levels.filter((l) => l.revoked || l.chainBad || !l.sigOk || !l.dateOk || !l.nameOk).length,
    keyDiff: charDiff(pubHex(SITE), pubHex(LOOKALIKE)).count,
    bodyBytes: utf8Bytes(leaf.body).length,
    width: WIDTH,
    hexw: HEXW,
    forgeBitsTarget: FORGE_BITS,
    forgeHexw: FORGE_HEXW,
    forgeCap: FORGE_CAP,
    forgeSpaceNum: Number(FORGE_SPACE),
    midBits: MID_BITS,
    midTries: Number(2n ** BigInt(MID_BITS)),
    midSeconds: humanSeconds(bruteSeconds(2n ** BigInt(MID_BITS), OPS_PER_SEC)),
    site: SITE,
    todayLabel: dayLabel(TODAY),
    crlIssued: TODAY - 1,
    fullSeconds: humanSeconds(bruteSeconds(SPACE, OPS_PER_SEC)),
    refSeconds: humanSeconds(bruteSeconds(2n ** BigInt(REF_WIDTH), OPS_PER_SEC)),
  };
}

export const meta = {
  id: "chung-thu",
  chapter: 4,
  title: "Chứng thư và cơ quan cấp",
  sub: "Vì sao một khóa công khai cần con dấu, và con dấu ấy chỉ đáng tin tới danh sách gốc trong máy bạn",
  minutes: 10,
};

export const initialState = { daysOut: 210, depth: 1, domainOk: true, revoked: false, pin: false };

export function controls(s) {
  const days = clamp(Math.round(N(s.daysOut)), DAY_RANGE.min, DAY_RANGE.max);
  return [
    {
      type: "range", id: "daysOut", label: "Ngày hết hạn của chứng thư lá so với hôm nay",
      min: DAY_RANGE.min, max: DAY_RANGE.max, step: DAY_RANGE.step, value: days,
      fmt: (v) => (v >= 0 ? `còn ${v} ngày` : `hết hạn ${-v} ngày trước`),
    },
    {
      type: "range", id: "depth", label: "Số tầng trung gian", min: 1, max: DEPTH_MAX, step: 1,
      value: clamp(Math.round(N(s.depth) || 1), 1, DEPTH_MAX), fmt: (v) => `${v} tầng · ${v + 2} khối`,
    },
    { type: "toggle", id: "domainOk", label: "Tên miền khớp", value: s.domainOk !== false },
    { type: "toggle", id: "revoked", label: "Serial bị thu hồi", value: Boolean(s.revoked) },
    { type: "toggle", id: "pin", label: "Ghim khóa của máy chủ này", value: Boolean(s.pin) },
    { type: "button", id: "brute", label: "Giả một chứng thư hợp lệ" },
  ];
}

export const steps = [
  {
    id: "tran",
    kicker: "Khóa trần",
    title: "Một khóa công khai không tự chứng minh gì",
    body: (st) =>
      `Máy chủ gửi khóa công khai ${st.pinnedTag} sang trình duyệt, và gói ấy đi trần: ai cũng đọc được, ai cũng sửa được. Kẻ chặn giữa nhặt gói lên, bỏ khóa thật, đưa khóa ${st.eveKey} của nó vào — ${st.keyDiff} trên ${st.hexw} ký tự hex đổi hết, không còn chỗ nào lệch để mà nhìn ra. Hai bên vẫn mã hóa bình thường và tưởng đang nói chuyện với nhau. Phép toán ở bài trước vẫn đúng; cái thiếu là một câu hỏi khác: làm sao biết khóa này thật của đúng máy chủ?`,
  },
  {
    id: "ky",
    kicker: "Con dấu",
    title: "Cơ quan cấp trộn cả thân chứng thư thành một dấu",
    body: (st) =>
      `Thân chứng thư lá gồm sáu trường — ${st.subject}, ${st.leaf.issuer}, serial ${st.leaf.serial}, hai mốc ngày, và ${st.leaf.pub.slice(0, 8)}… — tất cả ${st.bodyBytes} byte. Các bạn xem từng trường rơi vào hộp trộn: hàm trộn nén hết về ${st.width} bit, ra dấu ${st.leaf.signature}, rồi cơ quan cấp dán dấu đó vào chính chứng thư. Đổi một ký tự trong tên miền là ${st.avFlip} trên ${st.width} bit của dấu lật theo, nên kẻ sửa lén không giữ nổi dấu cũ — và cũng không ký lại được, vì thiếu khóa riêng của cơ quan cấp.`,
  },
  {
    id: "chuoi",
    kicker: "Chuỗi",
    title: "Ba tầng dựng dần từ gốc xuống lá",
    body: (st) =>
      `Khối đầu tiên là gốc ${disp(st.levels[0].subject)}: nó tự ký cho chính mình, hai trường issuer và subject trùng nhau nên không cần ai tin trước. Từ đó chuỗi dựng lên ${st.certs.length} khối, mỗi khối do khối trên ký, và mỗi mũi tên ghi đúng tên khóa đã dùng để kiểm: ${st.levels.slice(1).map((l) => l.key).join(", ")}. Tin khóa của cửa hàng vì vậy quy về tin ${st.roots.length} khóa gốc cài sẵn trong máy. ${st.certs.length} serial của các khối đôi một khác nhau, nên khi cần thu hồi người ta chỉ việc nêu đúng một serial.`,
  },
  {
    id: "kiem",
    kicker: "Kiểm từng tầng",
    title: "Trình duyệt tính lại dấu trộn rồi so từng tầng",
    body: (st) =>
      `Tầng đầu: trình duyệt trộn lại ${st.bodyBytes} byte thân khối ${st.levels[0].role} bằng khóa ${st.levels[0].key} rồi so với dấu đã ký — hai chuỗi ${st.hexw} ký tự hex trùng nhau đến từng chữ số. Tầng giữa kiểm bằng ${st.levels[1] ? st.levels[1].key : st.levels[0].key}, khối lá kiểm bằng ${st.levels[st.levels.length - 1].key}. Thế là ${st.digests} phép so, ${st.digests} dấu, và cả ${st.digests} đều khớp thật. Lượt tìm thân giả vừa chạy xong trong trang này: ${num(st.forge.tries)} phép trộn thì ra một thân khác khớp ${st.forgeBitsTarget} bit thấp, tức trúng 1 trên ${num(st.forgeSpaceNum)} dấu. Nhắm ${st.midBits} bit phải tới ${num(st.midTries)} phép, nhắm đủ ${st.width} bit thì ${st.fullSeconds} ở tốc độ giả định 10^9 phép mỗi giây — bấm "Giả một chứng thư hợp lệ" để chạy lại.`,
  },
  {
    id: "hu",
    kicker: "Hỏng",
    title: "Hết hạn và sai tên miền là hai chuyện khác nhau",
    body: (st) =>
      `Cột trái đo ngày: hôm nay của mô hình là ${st.todayLabel}, còn chứng thư lá hết hạn ${dayLabel(st.leaf.notAfter)} — ${st.leafLeft >= 0 ? `các nhau ${st.leafLeft} ngày, tính bằng phép trừ trên ${st.dateCompares} mốc` : `đã qua ${-st.leafLeft} ngày, tính bằng phép trừ trên ${st.dateCompares} mốc`}. Cột phải so tên: ${st.site} với ${st.subject}, trình duyệt đi hết ${st.nameCompares} ô${st.diff.count === 0 ? ", không ô nào lệch" : `, lệch ngay ô ${st.diff.at[0] + 1}: "${st.site[st.diff.at[0]]}" so với "${st.subject[st.diff.at[0]]}"`}. Hai tình huống hỏng ở hai ô khác nhau và vì hai lý do khác nhau, còn ${st.leaf.signature.slice(0, 8)}… thì vẫn khớp nguyên. Kéo thanh trượt ngày rồi tắt "Tên miền khớp" để thấy cả hai.`,
  },
  {
    id: "thuhoi",
    kicker: "Thu hồi",
    title: "Một serial bị gạch, cả chuỗi đổi đỏ theo tầng",
    body: (st) =>
      `Danh sách thu hồi phát hành ${dayLabel(st.crlIssued)} có ${st.crl.serials.length} serial, trình duyệt so ${st.crlCompares} lần, và ${st.revoked ? `${st.crl.target} vừa bị gạch — đó là serial của tầng ${st.levels[st.caIdx].role}, nên ${st.redCount} khối thành đỏ: khối bị nêu và mọi khối phía dưới nó` : `chưa serial nào trong ${st.crl.serials.length} serial bị nêu, nên cả ${st.certs.length} khối vẫn giữ màu`}. Cách thứ hai là hỏi trực tiếp: trạng thái của ${st.levels[st.caIdx].serial} trả về "${st.revoked ? "đã thu hồi" : "còn hiệu lực"}". Cả hai đều không đụng tới chữ ký — dấu vẫn khớp, chỉ là người ta không chịu nhận nó nữa. Bật tắt "Serial bị thu hồi" rồi để ý ${st.digests} phép so dấu trộn: ${st.run.levels.every((l) => l.sigOk) ? `${st.digests} phép vẫn khớp — thu hồi không làm hỏng chữ ký, nó chỉ khiến người ta không dùng chữ ký ấy nữa` : "vài phép đã lệch vì chuỗi đang hỏng chỗ khác"}.`,
  },
  {
    id: "goc",
    kicker: "Gốc",
    title: "Ai đã cài gốc vào máy bạn",
    body: (st) =>
      `Máy bạn đang chứa ${st.roots.length} khóa gốc, và bất kỳ khóa nào trong số đó cũng ký được cho ${st.site} mà cửa hàng không hề biết. Một cơ quan cấp bị lạm dụng kéo theo ${st.certs.length} khối trong chuỗi mất giá trị, vì tất cả chỉ tựa vào ${st.levels[0].self ? "một gốc tự ký ở đáy" : "gốc ở đáy"}. ${st.pin ? `Chốt ghim đang bật: đã ghim ${st.pinnedTag}, khóa đang trình bày ${st.presentedTag} → ${st.pinOk ? "khớp nên cho qua" : "lệch nên chặn lại"}` : `Chốt ghim đang tắt: bật lên thì trình duyệt còn so ${st.pinnedTag} đã thấy lần đầu với ${st.presentedTag} vừa nhận`}. Đây chỉ là giảm thiệt hại: nó vô dụng với trang bạn chưa từng ghé, và vẫn mở nếu kẻ lạm dụng xin được dấu cho đúng khóa đã ghim.`,
  },
];

// ------------------------------------------------------------------ vẽ

export function create(host) {
  const { stage } = host;
  let s = initialState;
  let step = 0;
  let st = stateOf(s);
  let cancels = [];
  let timers = [];
  const flush = () => {
    for (const c of cancels) c.cancel();
    for (const h of timers) clearTimeout(h);
    cancels = []; timers = [];
  };
  const dur = (ms) => (reducedMotion() ? 0 : clamp(ms, 400, 900));

  const layer = {};
  let chain = [];

  function build() {
    clear(stage);
    stage.setAttribute("viewBox", `0 0 ${W} ${H}`);
    stage.setAttribute("role", "img");
    layer.head = el("g", { class: "l-head" });
    layer.chain = el("g", { class: "l-chain" });
    layer.panel = el("g", { class: "l-panel" });
    layer.packets = el("g", { class: "l-packets" });
    layer.legend = el("g", { class: "l-legend" });
    layer.note = el("g", { class: "l-note" });
    stage.append(layer.head, layer.chain, layer.panel, layer.packets, layer.legend, layer.note);
  }

  function line(node, str, x, y, { size = 10, fill = INK, anchor = "start", bold = false } = {}) {
    return node.appendChild(text(str, {
      x, y, "text-anchor": anchor,
      style: `font-size:${size}px;fill:${fill};${bold ? "font-weight:700;" : ""}`,
    }));
  }

  function card(node, x, y, w, h, style = CARD) {
    return node.appendChild(el("rect", { x, y, width: w, height: h, rx: 9, style }));
  }

  function mark(node, x, y, ok) {
    node.appendChild(el("path", {
      d: ok ? `M${x - 7} ${y} l4.6 5.4 L${x + 7} ${y - 6.4}` : `M${x - 6} ${y - 6} L${x + 6} ${y + 6} M${x + 6} ${y - 6} L${x - 6} ${y + 6}`,
      style: `stroke:var(--${ok ? "alice" : "eve"});stroke-width:2.4;fill:none;stroke-linecap:round`,
    }));
  }

  function wrapWords(str, max) {
    const lines = [];
    let cur = "";
    for (const w of String(str).split(" ")) {
      if (cur && (cur + " " + w).length > max) { lines.push(cur); cur = w; }
      else cur = cur ? `${cur} ${w}` : w;
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function note(str, { warn = false, sub = null } = {}) {
    clear(layer.note);
    const lines = wrapWords(str, NOTE_WRAP).slice(0, NOTE_MAX);
    const t = el("text", { x: W / 2, y: NY, "text-anchor": "middle", class: warn ? "note warn" : "note" });
    lines.forEach((ln, i) => t.appendChild(el("tspan", { x: W / 2, dy: i === 0 ? 0 : 20 }, ln)));
    layer.note.appendChild(t);
    fade(t, { dur: 260 });
    if (sub) {
      layer.note.appendChild(text(sub, { x: W / 2, y: NY + lines.length * 20 + 8, "text-anchor": "middle", class: "note sub" }));
    }
  }

  function headBar() {
    clear(layer.head);
    line(layer.head, `đang vào ${st.site}`, 60, 66, { size: 12, fill: INK, bold: true });
    line(layer.head, `hôm nay của mô hình: ${st.todayLabel}`, 250, 66, { size: 10, fill: SUB });
    const v = st.verdict;
    card(layer.head, 700, 44, 204, 32, v.ok ? CARD_OK : CARD_BAD);
    line(layer.head, v.ok ? "chấp nhận" : `từ chối: ${v.reason}`, 802, 66, { size: 11, fill: v.ok ? OKC : BADC, anchor: "middle", bold: true });
  }

  // Chuỗi khối: mỗi khối một chứng thư, mỗi mũi tên mang tên khóa đã dùng để kiểm khối sau.
  function drawChain() {
    clear(layer.chain);
    chain = [];
    const x0 = (W - (st.certs.length * PITCH - (PITCH - BW))) / 2;
    st.certs.forEach((c, i) => {
      const red = Boolean(c.red);
      const g = el("g", { class: "cert-block", transform: `translate(${x0 + i * PITCH} ${CH.y})` });
      const base = red ? CARD_BAD : c.isLeaf ? CARD_BOB : i === 0 ? CARD_GOLD : CARD;
      const rect = card(g, 0, 0, BW, CH.h, base);
      line(g, c.role, 8, 17, { size: 9, fill: red ? BADC : SUB, bold: true });
      line(g, disp(c.subject), 8, 34, { size: 9.5, fill: INK, bold: true });
      line(g, `issuer: ${disp(c.issuer)}`, 8, 49, { size: 8.5, fill: SUB });
      line(g, `hết hạn ${dayLabel(c.notAfter)}`, 8, 64, { size: 8.5, fill: c.daysLeft < 0 ? BADC : SUB });
      line(g, c.daysLeft >= 0 ? `còn ${c.daysLeft} ngày` : `thiếu ${-c.daysLeft} ngày`, 8, 78, { size: 8.5, fill: c.daysLeft >= 0 ? SUB : BADC });
      line(g, `serial ${c.serial}`, 8, 95, { size: 8.5, fill: red ? BADC : INK });
      const sig = line(g, c.sigHex, 8, 112, { size: 8, fill: red ? BADC : GOLD });
      line(g, c.key, 8, 124, { size: 8, fill: SUB });
      layer.chain.appendChild(g);
      chain.push({ g, rect, sig, base, i });
    });
    for (let i = 0; i < chain.length - 1; i += 1) {
      const bad = Boolean(st.certs[i + 1].red);
      const tone = bad ? "eve" : "ink-2";
      const ax = x0 + i * PITCH + BW + 1;
      const bx = x0 + (i + 1) * PITCH - 3;
      const mid = (ax + bx) / 2;
      const y = CH.y + 58;
      const g = el("g", { class: "link" });
      g.appendChild(el("path", { d: `M${ax} ${y} H${bx}`, style: `stroke:var(--${tone});stroke-width:1.6;fill:none` }));
      g.appendChild(el("path", { d: `M${bx - 6} ${y - 4.5} l6 4.5 l-6 4.5`, style: `stroke:var(--${tone});stroke-width:1.6;fill:none` }));
      line(g, "bằng", mid, y - 15, { size: 8, fill: SUB, anchor: "middle" });
      line(g, st.levels[i + 1].key, mid, y - 4, { size: 8.5, fill: INK, anchor: "middle", bold: true });
      layer.chain.appendChild(g);
      chain[i].link = g;
    }
  }

  // Tầng đang được lời giảng đọc tới thì sáng lên đúng nhịp đó.
  function pulseBlock(i) {
    const b = chain[i];
    if (!b) return;
    b.rect.setAttribute("style", CARD_GOLD);
    fade(b.sig, { from: 0.25, to: 1, dur: dur(520) });
    timers.push(setTimeout(() => b.rect.setAttribute("style", b.base), dur(560) + 140));
  }

  function packet(label, tone) {
    const w = 24 + label.length * 6.7;
    const p = el("g", { class: "packet", transform: "translate(-400 -400)" });
    p.append(
      el("rect", { x: -w / 2, y: -13, width: w, height: 26, rx: 13, style: `fill:var(--panel);stroke:var(--${tone});stroke-width:1.6` }),
      text(label, { y: 4.5, "text-anchor": "middle", class: "packet-label" }),
    );
    return p;
  }

  // ------------------------------------------------------------------ bước 1: khóa trần
  function panelBare(animate) {
    const g = layer.panel;
    const srv = { x: 60, y: 122 };
    const brw = { x: 700, y: 122 };
    const eve = { x: 384, y: 330 };
    const wireY = 252;
    card(g, srv.x, srv.y, 200, 92, CARD_BOB);
    line(g, "máy chủ cửa hàng", srv.x + 100, srv.y + 24, { size: 10.5, fill: INK, anchor: "middle", bold: true });
    line(g, `khóa ${st.pinnedTag}`, srv.x + 100, srv.y + 48, { size: 10.5, fill: OKC, anchor: "middle", bold: true });
    line(g, `${st.pinned.slice(0, 10)}…`, srv.x + 100, srv.y + 68, { size: 9, fill: SUB, anchor: "middle" });
    card(g, brw.x, brw.y, 200, 92, CARD);
    line(g, "trình duyệt", brw.x + 100, brw.y + 24, { size: 10.5, fill: INK, anchor: "middle", bold: true });
    line(g, `khóa ${st.eveKey}`, brw.x + 100, brw.y + 48, { size: 10.5, fill: BADC, anchor: "middle", bold: true });
    line(g, `${st.evePub.slice(0, 10)}…`, brw.x + 100, brw.y + 68, { size: 9, fill: SUB, anchor: "middle" });
    card(g, eve.x, eve.y, 192, 66, CARD_EVE);
    line(g, "kẻ chặn giữa đường", eve.x + 96, eve.y + 24, { size: 10.5, fill: BADC, anchor: "middle", bold: true });
    line(g, `khóa ${st.eveKey}`, eve.x + 96, eve.y + 46, { size: 10, fill: INK, anchor: "middle" });
    g.appendChild(el("path", { d: `M${srv.x + 200} ${wireY} H${brw.x}`, style: WIRE }));
    g.appendChild(el("path", { d: `M${eve.x + 96} ${eve.y} V${wireY + 6}`, style: "stroke:var(--eve);stroke-width:1.2;fill:none;stroke-dasharray:3 4" }));
    line(g, "đường truyền không ai tin cậy", (srv.x + 200 + brw.x) / 2, 300, { size: 10, fill: SUB, anchor: "middle" });
    line(g, "giá trị khóa đi qua đây không kèm theo bằng chứng nào", 480, 424, { size: 10.5, fill: INK, anchor: "middle", bold: true });
    line(g, `hai khóa lệch nhau ${st.keyDiff} ký tự hex trong ${st.hexw} ký tự — không ai nhìn ra`, 480, 448, { size: 10, fill: BADC, anchor: "middle" });
    line(g, "chưa có dấu của ai dính vào khóa, nên không có gì để kiểm", 480, 472, { size: 10, fill: SUB, anchor: "middle" });
    if (!animate) return;
    // Gói sau chỉ cất cánh khi gói trước đã mờ hẳn và bị gỡ: hai gói ngược chiều không chung
    // điểm đậu, và hành lang bay không có chữ tĩnh nào.
    const p1 = packet(`khóa ${st.pinnedTag}`, "bob");
    p1.setAttribute("transform", "translate(286 240)");
    layer.packets.appendChild(p1);
    cancels.push(tween({
      from: 286, to: 452, dur: dur(520), ease: easeInOut,
      step: (v) => p1.setAttribute("transform", `translate(${v} 240)`),
      done: () => {
        fade(p1, { from: 1, to: 0, dur: 200 });
        timers.push(setTimeout(() => {
          p1.remove();
          const p2 = packet(`khóa ${st.eveKey}`, "eve");
          p2.setAttribute("transform", "translate(508 264)");
          layer.packets.appendChild(p2);
          cancels.push(tween({
            from: 508, to: 674, dur: dur(560), ease: easeInOut,
            step: (v) => p2.setAttribute("transform", `translate(${v} 264)`),
            done: () => { fade(p2, { from: 1, to: 0, dur: 220 }); timers.push(setTimeout(() => p2.remove(), 400)); },
          }));
        }, dur(480)));
      },
    }));
  }

  // ------------------------------------------------------------------ bước 2: CA ký
  function panelSign(animate) {
    const g = layer.panel;
    const fields = [
      ["subject", disp(st.subject)],
      ["issuer", disp(st.leaf.issuer)],
      ["serial", st.leaf.serial],
      ["notBefore", dayLabel(st.leaf.notBefore)],
      ["notAfter", dayLabel(st.leaf.notAfter)],
      ["khóa công khai", `${st.leaf.pub.slice(0, 12)}…`],
    ];
    const col = { x: 60, w: 250, rh: 34 };
    const mix0 = { x: 400, y: PY + 34, w: 170, h: 150 };
    const out = { x: 660, y: PY + 62 };
    line(g, "thân chứng thư lá", col.x, PY + 20, { size: 11, fill: INK, bold: true });
    line(g, `${st.bodyBytes} byte`, col.x + col.w, PY + 20, { size: 10, fill: SUB, anchor: "end" });
    const chips = [];
    fields.forEach((f, i) => {
      const y = PY + 34 + i * col.rh;
      card(g, col.x, y, col.w, col.rh - 6, CARD);
      line(g, f[0], col.x + 10, y + 18, { size: 9.5, fill: SUB });
      line(g, f[1], col.x + col.w - 10, y + 18, { size: 9.5, fill: INK, anchor: "end", bold: true });
      chips.push({ x: col.x + col.w, y: y + 12, label: f[0] });
    });
    card(g, mix0.x, mix0.y, mix0.w, mix0.h, CARD_GOLD);
    line(g, "hộp trộn", mix0.x + mix0.w / 2, mix0.y + 26, { size: 11.5, fill: INK, anchor: "middle", bold: true });
    line(g, `${st.width} bit`, mix0.x + mix0.w / 2, mix0.y + 46, { size: 10.5, fill: GOLD, anchor: "middle", bold: true });
    line(g, "một ký tự đổi", mix0.x + mix0.w / 2, mix0.y + 88, { size: 9.5, fill: SUB, anchor: "middle" });
    line(g, `dấu lật ${st.avFlip} bit`, mix0.x + mix0.w / 2, mix0.y + 104, { size: 9.5, fill: SUB, anchor: "middle" });
    card(g, out.x, out.y, 244, 74, CARD_GOLD);
    line(g, "dấu trộn của cả thân", out.x + 122, out.y + 20, { size: 10, fill: SUB, anchor: "middle" });
    line(g, st.leaf.signature, out.x + 122, out.y + 42, { size: 11, fill: GOLD, anchor: "middle", bold: true });
    line(g, `dán vào khối ${st.certs.length} · kiểm lại bằng ${st.levels[st.levels.length - 1].key}`, out.x + 122, out.y + 60, { size: 8.5, fill: SUB, anchor: "middle" });
    g.appendChild(el("path", { d: `M${mix0.x + mix0.w} ${mix0.y + 70} H${out.x - 4}`, style: LINE }));
    g.appendChild(el("path", { d: `M${out.x - 10} ${mix0.y + 65} l6 5 l-6 5`, style: LINE }));
    line(g, "không có khóa riêng của cơ quan cấp thì không ký lại được", W / 2, PY + PH - 20, { size: 10, fill: SUB, anchor: "middle" });
    if (!animate) return;
    chips.forEach((c, k) => {
      const h = setTimeout(() => {
        timers = timers.filter((t) => t !== h);
        const p = el("rect", {
          x: -9, y: -6, width: 18, height: 12, rx: 3,
          style: "fill:var(--bob);stroke:var(--bob);stroke-width:1", transform: `translate(${c.x + 14} ${c.y})`,
        });
        layer.packets.appendChild(p);
        const tx = mix0.x + 16;
        const ty = mix0.y + 20 + k * 20;   // sáu ô đậu khác nhau trên mép trái hộp trộn
        cancels.push(tween({
          from: 0, to: 1, dur: dur(460), ease: easeInOut,
          step: (v) => p.setAttribute("transform", `translate(${c.x + 14 + (tx - c.x - 14) * v} ${c.y + (ty - c.y) * v})`),
          done: () => {
            fade(p, { from: 1, to: 0, dur: 200 });
            if (k === chips.length - 1) { pulseBlock(st.certs.length - 1); }
          },
        }));
      }, k * 130);
      timers.push(h);
    });
  }

  // ------------------------------------------------------------------ bước 3: dựng chuỗi
  function panelBuild(animate) {
    const g = layer.panel;
    line(g, "chuỗi dựng từ gốc xuống lá", 60, PY + 24, { size: 11.5, fill: INK, bold: true });
    st.levels.forEach((l, i) => {
      const y = PY + 52 + i * 40;
      const row = el("g", {});
      card(row, 60, y - 16, 840, 34, i === 0 ? CARD_GOLD : l.isLeaf ? CARD_BOB : CARD);
      line(row, l.role, 70, y + 5, { size: 9.5, fill: SUB, bold: true });
      line(row, `subject ${disp(l.subject)}`, 190, y + 5, { size: 9.5, fill: INK });
      line(row, `issuer ${disp(l.issuer)}`, 390, y + 5, { size: 9.5, fill: l.self ? GOLD : SUB });
      line(row, l.self ? "hai trường trùng nhau: tự ký" : `kiểm bằng ${l.key}`, 580, y + 5, { size: 9.5, fill: SUB });
      line(row, `serial ${l.serial}`, 770, y + 5, { size: 9, fill: INK });
      g.appendChild(row);
      row.style.opacity = animate ? "0" : "1";
      if (animate) {
        const h = setTimeout(() => {
          timers = timers.filter((t) => t !== h);
          fade(row, { from: 0, to: 1, dur: dur(500) });
        }, i * 300);
        timers.push(h);
      }
    });
    const tip = PY + 52 + st.levels.length * 40 + 12;
    line(g, `${st.certs.length} khối · ${st.certs.length - 1} mũi tên · ${st.roots.length} khóa gốc được cài sẵn`, W / 2, tip, { size: 10.5, fill: INK, anchor: "middle" });
    line(g, `serial của các khối đôi một khác: ${st.certs.map((c) => c.serial).join("  ")}`, W / 2, tip + 22, { size: 9.5, fill: SUB, anchor: "middle" });
    if (!animate) return;
    chain.forEach((b, i) => {
      b.g.style.opacity = "0";
      if (b.link) b.link.style.opacity = "0";
      const h = setTimeout(() => {
        timers = timers.filter((t) => t !== h);
        fade(b.g, { from: 0, to: 1, dur: dur(520) });
        if (b.link) fade(b.link, { from: 0, to: 1, dur: dur(440) });
        pulseBlock(i);
      }, i * 380);
      timers.push(h);
    });
  }

  // ------------------------------------------------------------------ bước 4: kiểm từng tầng
  function panelVerify(animate) {
    const g = layer.panel;
    const rows = st.checks.filter((c) => c.counter === "digest");
    line(g, "từng tầng: trộn lại thân bằng khóa của cha, rồi so", 60, PY + 20, { size: 11.5, fill: INK, bold: true });
    const counter = line(g, `đã so ${st.digests}/${rows.length} dấu trộn`, 700, PY + 20, { size: 10.5, fill: GOLD, bold: true });
    line(g, `dấu trộn rộng ${st.width} bit · lượt tìm vừa chạy ${num(st.forge.tries)} phép`, 60, PY + 40, { size: 9.5, fill: SUB });
    rows.forEach((chk, i) => {
      const y = PY + 72 + i * 42;
      const row = el("g", {});
      card(row, 60, y - 18, 840, 36, chk.ok ? CARD_OK : CARD_BAD);
      line(row, chk.tier, 70, y, { size: 9.5, fill: SUB, bold: true });
      line(row, `bằng ${chk.key}`, 200, y, { size: 9.5, fill: INK });
      line(row, chk.a, 340, y, { size: 9.5, fill: INK });
      line(row, chk.b, 480, y, { size: 9.5, fill: chk.ok ? OKC : BADC });
      mark(row, 622, y - 4, chk.ok);
      line(row, chk.ok ? "khớp" : "lệch", 642, y, { size: 10, fill: chk.ok ? OKC : BADC, bold: true });
      line(row, `lần thứ ${chk.n}`, 780, y, { size: 9.5, fill: SUB });
      g.appendChild(row);
      row.style.opacity = animate ? "0" : "1";
      if (animate) {
        const h = setTimeout(() => {
          timers = timers.filter((t) => t !== h);
          fade(row, { from: 0, to: 1, dur: dur(560) });
          pulseBlock(i);
          counter.textContent = `đã so ${chk.n}/${rows.length} dấu trộn`;
        }, i * 640);
        timers.push(h);
      }
    });
    const below = PY + 72 + rows.length * 42 + 14;
    line(g, `giả dấu: khớp ${st.forgeBitsTarget} bit thấp tốn ${num(st.forge.tries)} phép · khớp ${st.width} bit tốn ${st.fullSeconds}`, W / 2, below, { size: 10, fill: SUB, anchor: "middle" });
    line(g, `bấm "Giả một chứng thư hợp lệ" để chạy lại lượt tìm thật`, W / 2, below + 22, { size: 9.5, fill: SUB, anchor: "middle" });
  }

  // ------------------------------------------------------------------ bước 5: hết hạn / sai tên
  function panelFail(animate) {
    const g = layer.panel;
    const ax = { x: 70, w: 360, y: PY + 96 };
    const span = DAY_RANGE.max - DAY_RANGE.min;
    const pos = (d) => ax.x + ((d - DAY_RANGE.min) / span) * ax.w;
    line(g, "1. còn hiệu lực?", 60, PY + 24, { size: 11.5, fill: INK, bold: true });
    g.appendChild(el("path", { d: `M${ax.x} ${ax.y} H${ax.x + ax.w}`, style: RULE }));
    [DAY_RANGE.min, -60, 0, 120, DAY_RANGE.max].forEach((d) => {
      const x = pos(d);
      g.appendChild(el("line", { x1: x, y1: ax.y - 5, x2: x, y2: ax.y + 5, style: RULE }));
      line(g, d === 0 ? "hôm nay" : `${d > 0 ? "+" : ""}${d}`, x, ax.y + 24, { size: 9, fill: d === 0 ? INK : SUB, anchor: "middle" });
    });
    const lx = pos(clamp(st.leafLeft, DAY_RANGE.min, DAY_RANGE.max));
    g.appendChild(el("line", { x1: lx, y1: ax.y - 30, x2: lx, y2: ax.y + 6, style: `stroke:var(--${st.leafLeft >= 0 ? "alice" : "eve"});stroke-width:2.6` }));
    line(g, dayLabel(st.leaf.notAfter), lx, ax.y - 40, { size: 9.5, fill: INK, anchor: "middle", bold: true });
    card(g, 60, PY + 146, 396, 62, st.leafLeft >= 0 ? CARD_OK : CARD_BAD);
    line(g, st.leafLeft >= 0 ? `còn ${st.leafLeft} ngày` : `hết hạn ${-st.leafLeft} ngày trước`, 70, PY + 170, { size: 11, fill: st.leafLeft >= 0 ? OKC : BADC, bold: true });
    line(g, `trừ ${st.dateCompares} mốc ngày: ${st.levels.map((l) => (l.dateOk ? "còn hạn" : "hết hạn")).join(" · ")}`, 70, PY + 190, { size: 9, fill: SUB });

    const a = st.site;
    const b = st.subject;
    const cw = 22;
    const bx = 510;
    line(g, "2. đúng tên miền?", 500, PY + 24, { size: 11.5, fill: INK, bold: true });
    line(g, "bạn vào", bx - 6, PY + 62, { size: 9, fill: SUB, anchor: "end" });
    line(g, "thư ghi", bx - 6, PY + 96, { size: 9, fill: SUB, anchor: "end" });
    const badAt = new Set(st.diff.at);
    for (let k = 0; k < st.run.longest; k += 1) {
      const x = bx + k * cw;
      const miss = badAt.has(k);
      card(g, x, PY + 42, cw - 4, 26, miss ? CARD_BAD : CARD);
      line(g, a[k] || "·", x + (cw - 4) / 2, PY + 60, { size: 10.5, fill: miss ? BADC : INK, anchor: "middle", bold: true });
      card(g, x, PY + 76, cw - 4, 26, miss ? CARD_BAD : CARD);
      line(g, b[k] || "·", x + (cw - 4) / 2, PY + 94, { size: 10.5, fill: miss ? BADC : INK, anchor: "middle", bold: true });
    }
    card(g, 500, PY + 146, 400, 62, st.diff.count === 0 ? CARD_OK : CARD_BAD);
    line(g, st.diff.count === 0 ? `so ${st.nameCompares} ô, khớp hết` : `so ${st.nameCompares} ô, lệch ${st.diff.count} ô`, 510, PY + 170, { size: 11, fill: st.diff.count === 0 ? OKC : BADC, bold: true });
    line(g, st.diff.count === 0
      ? `dấu ${st.leaf.signature.slice(0, 8)}… vẫn khớp`
      : `ô ${st.diff.at[0] + 1}: "${a[st.diff.at[0]]}" ≠ "${b[st.diff.at[0]]}", dấu vẫn khớp`, 510, PY + 190, { size: 9, fill: SUB });
    if (!animate) return;
    timers.push(setTimeout(() => {
      mark(g, 462, PY + 166, st.leafLeft >= 0);
      mark(g, 906, PY + 166, st.diff.count === 0);
      if (st.leafLeft < 0 || st.diff.count > 0) pulseBlock(st.certs.length - 1);
    }, dur(600)));
  }

  // ------------------------------------------------------------------ bước 6: thu hồi
  function panelRevoke(animate) {
    const g = layer.panel;
    const crl = st.crl;
    line(g, "danh sách thu hồi", 60, PY + 24, { size: 11.5, fill: INK, bold: true });
    line(g, `phát hành ${dayLabel(st.crlIssued)} · ${crl.serials.length} serial`, 60, PY + 42, { size: 9.5, fill: SUB });
    crl.serials.forEach((sn, i) => {
      const x = 60 + (i % 2) * 152;
      const y = PY + 58 + Math.floor(i / 2) * 34;
      const struck = i === crl.struck;
      card(g, x, y, 142, 28, struck ? CARD_BAD : CARD);
      line(g, sn, x + 10, y + 18, { size: 9.5, fill: struck ? BADC : INK, bold: struck });
      if (struck) g.appendChild(el("line", { x1: x + 6, y1: y + 14, x2: x + 136, y2: y + 14, style: "stroke:var(--eve);stroke-width:1.8" }));
    });
    line(g, `serial khối ${st.caIdx + 1}: ${crl.target || "không có"}`, 60, PY + PH - 34, { size: 9.5, fill: crl.target ? BADC : SUB });

    const brw = { x: 560, y: PY + 44 };
    const rsp = { x: 820, y: PY + 44 };
    card(g, brw.x, brw.y, 120, 54, CARD);
    line(g, "trình duyệt", brw.x + 60, brw.y + 22, { size: 10, fill: INK, anchor: "middle", bold: true });
    line(g, "hỏi trực tiếp", brw.x + 60, brw.y + 40, { size: 9, fill: SUB, anchor: "middle" });
    card(g, rsp.x, rsp.y, 120, 54, CARD_GOLD);
    line(g, "nơi trả lời", rsp.x + 60, rsp.y + 22, { size: 10, fill: INK, anchor: "middle", bold: true });
    line(g, "trạng thái", rsp.x + 60, rsp.y + 40, { size: 9, fill: SUB, anchor: "middle" });
    const ask = line(g, `câu hỏi: ${st.levels[st.caIdx].serial}?`, 720, brw.y + 96, { size: 9.5, fill: SUB, anchor: "middle" });
    const ans = line(g, `trả lời: ${st.revoked ? "đã thu hồi" : "còn hiệu lực"}`, 720, brw.y + 118, { size: 10.5, fill: st.revoked ? BADC : OKC, anchor: "middle", bold: true });
    ask.style.opacity = animate ? "0" : "1";
    ans.style.opacity = animate ? "0" : "1";
    card(g, 560, PY + PH - 78, 380, 62, st.revoked ? CARD_BAD : CARD_OK);
    line(g, st.revoked ? `${st.redCount} khối đỏ: tầng bị gạch và mọi tầng dưới` : "chưa serial nào trong chuỗi bị nêu", 570, PY + PH - 54, { size: 10, fill: st.revoked ? BADC : OKC, bold: true });
    line(g, `dấu trộn vẫn khớp: thu hồi là quyết định, không phải phép toán`, 570, PY + PH - 34, { size: 9, fill: SUB });
    if (!animate) return;
    // Gói đi đậu ở nơi trả lời, gói về đậu ở trình duyệt: hai làn khác nhau và gói về chỉ
    // cất cánh sau khi gói đi đã mờ và bị gỡ.
    const q = el("rect", { x: -11, y: -7, width: 22, height: 14, rx: 4, style: "fill:var(--gold)", transform: `translate(${brw.x + 126} ${brw.y + 72})` });
    layer.packets.appendChild(q);
    cancels.push(tween({
      from: brw.x + 126, to: rsp.x - 4, dur: dur(470), ease: easeInOut,
      step: (v) => q.setAttribute("transform", `translate(${v} ${brw.y + 72})`),
      done: () => {
        ask.style.opacity = "1";
        fade(q, { from: 1, to: 0, dur: 180 });
        timers.push(setTimeout(() => {
          q.remove();
          const r = el("rect", { x: -11, y: -7, width: 22, height: 14, rx: 4, style: `fill:var(--${st.revoked ? "eve" : "alice"})`, transform: `translate(${rsp.x - 4} ${brw.y + 108})` });
          layer.packets.appendChild(r);
          cancels.push(tween({
            from: rsp.x - 4, to: brw.x + 126, dur: dur(500), ease: easeInOut,
            step: (v) => r.setAttribute("transform", `translate(${v} ${brw.y + 108})`),
            done: () => { ans.style.opacity = "1"; fade(r, { from: 1, to: 0, dur: 200 }); timers.push(setTimeout(() => r.remove(), 320)); },
          }));
        }, dur(520)));
      },
    }));
    for (let i = st.caIdx; i < chain.length; i += 1) {
      timers.push(setTimeout(() => { if (st.revoked) pulseBlock(i); }, 700 + (i - st.caIdx) * 300));
    }
  }

  // ------------------------------------------------------------------ bước 7: gốc và chốt ghim
  function panelRoots(animate) {
    const g = layer.panel;
    line(g, `danh sách gốc trong máy bạn: ${st.roots.length} khóa`, 60, PY + 24, { size: 11.5, fill: INK, bold: true });
    st.roots.forEach((r, i) => {
      const x = 60 + i * 112;
      card(g, x, PY + 40, 104, 58, r.name === ROOT_NAME ? CARD_GOLD : CARD);
      line(g, disp(r.name), x + 52, PY + 62, { size: 9, fill: INK, anchor: "middle", bold: true });
      line(g, r.key, x + 52, PY + 82, { size: 9, fill: GOLD, anchor: "middle" });
    });
    line(g, `bất kỳ khóa nào trong ${st.roots.length} khóa này cũng ký được cho ${st.site}`, 60, PY + 122, { size: 10.5, fill: BADC, bold: true });
    card(g, 60, PY + 136, 400, 62, CARD_BAD);
    line(g, `một cơ quan cấp bị lạm dụng → ${st.certs.length} khối mất giá trị`, 70, PY + 160, { size: 10.5, fill: BADC, bold: true });
    line(g, `vì cả chuỗi chỉ tựa vào ${st.levels[0].self ? "một gốc tự ký ở đáy" : "gốc ở đáy"}`, 70, PY + 180, { size: 9, fill: SUB });

    card(g, 500, PY + 40, 400, 158, st.pin ? CARD : CARD_OFF);
    line(g, "chốt ghim khóa", 510, PY + 60, { size: 10.5, fill: INK, bold: true });
    line(g, st.pin ? "đang bật" : "đang tắt", 890, PY + 60, { size: 10, fill: st.pin ? OKC : SUB, anchor: "end", bold: true });
    line(g, `đã ghim  ${st.pinnedTag}  ${st.pinned.slice(0, 8)}…`, 510, PY + 86, { size: 9.5, fill: SUB });
    line(g, `đang đưa  ${st.presentedTag}  ${st.presented.slice(0, 8)}…`, 510, PY + 106, { size: 9.5, fill: SUB });
    const verdict = line(g, st.pinOk ? "khớp: chốt ghim cho qua" : "lệch: chốt ghim chặn lại", 510, PY + 130, { size: 10.5, fill: st.pinOk ? OKC : BADC, bold: true });
    mark(g, 700, PY + 126, st.pinOk);
    line(g, "site mới tinh thì chưa có gì để ghim,", 510, PY + 160, { size: 9, fill: SUB });
    line(g, "và kẻ xin được dấu cho đúng khóa ấy vẫn lọt", 510, PY + 178, { size: 9, fill: SUB });
    if (!animate) return;
    verdict.style.opacity = "0";
    fade(verdict, { from: 0, to: 1, dur: dur(620) });
    timers.push(setTimeout(() => { pulseBlock(st.certs.length - 1); pulseBlock(0); }, dur(520)));
  }

  const PANELS = [panelBare, panelSign, panelBuild, panelVerify, panelFail, panelRevoke, panelRoots];

  function legend() {
    clear(layer.legend);
    const cap = st.verdict.ok
      ? `${st.certs.length} khối · ${st.digests} lần so dấu trộn · ${st.dateCompares} mốc ngày · ${st.nameCompares} ô tên · ${st.crlCompares} serial đối chiếu`
      : `dừng ở "${st.verdict.reason}" · ${st.digests} lần so dấu trộn vẫn khớp · ${st.redCount} khối đỏ`;
    layer.legend.appendChild(text(cap, { x: W / 2, y: LEG_Y, "text-anchor": "middle", class: "cap" }));
  }

  function noteText() {
    if (step === 0) note(`máy chủ đưa ${st.pinnedTag}, trình duyệt đang giữ ${st.eveKey}: chưa có ai ký để mà đối chiếu`, { warn: true });
    else if (step === 1) note(`thân ${st.bodyBytes} byte qua hộp trộn ${st.width} bit → dấu ${st.leaf.signature}`, { sub: `dán vào khối ${st.certs.length} · kiểm lại bằng ${st.levels[st.levels.length - 1].key}` });
    else if (step === 2) note(`gốc ${disp(st.levels[0].subject)} tự ký · ${st.certs.length - 1} tầng trung gian · lá ${disp(st.subject)}`, { sub: `khóa đã dùng cho từng mũi tên: ${st.levels.slice(1).map((l) => l.key).join(", ") || "không có"}` });
    else if (step === 3) note(`${st.certs.length} tầng, ${st.digests} phép so dấu trộn, ${st.digests} dấu và cả ${st.digests} đều khớp`, { sub: `khớp ${st.forgeBitsTarget} bit thấp: ${num(st.forge.tries)} phép · khớp ${st.width} bit: ${st.fullSeconds} ở 10^9 phép mỗi giây` });
    else if (step === 4) note(st.leafLeft < 0 ? `lệch ngày: hết hạn ${-st.leafLeft} ngày trước; ${st.diff.count} ô tên lệch — hai lý do riêng` : `còn ${st.leafLeft} ngày; ${st.diff.count === 0 ? `khớp cả ${st.nameCompares} ô tên` : `lệch ô ${st.diff.at[0] + 1}`} — dấu vẫn khớp`, { sub: `kiểm ngày ${st.dateCompares} mốc · kiểm tên ${st.nameCompares} ô` });
    else if (step === 5) note(st.revoked ? `serial ${st.crl.target} bị gạch → ${st.redCount} khối đổi đỏ, dấu trộn vẫn khớp` : `danh sách ${st.crl.serials.length} serial, chưa có serial nào của chuỗi bị nêu`, { sub: `hỏi trực tiếp: ${st.levels[st.caIdx].serial} → ${st.revoked ? "đã thu hồi" : "còn hiệu lực"}` });
    else note(`máy bạn tin ${st.roots.length} gốc; một gốc bị lạm dụng kéo ${st.certs.length} khối đi theo`, { sub: `chốt ghim ${st.pin ? "bật" : "tắt"}: ${st.pinnedTag} so với ${st.presentedTag} → ${st.pinOk ? "khớp" : "lệch"}` });
  }

  function ariaFor() {
    const v = st.verdict;
    return `Chuỗi chứng thư ${st.certs.length} khối từ ${disp(st.levels[0].subject)} tới ${disp(st.subject)}, dấu trộn ${st.width} bit, ${st.digests} lần so khớp, còn ${st.leafLeft} ngày, ${st.revoked ? "một serial bị thu hồi" : "chưa thu hồi"}: ${v.ok ? "trình duyệt chấp nhận" : `trình duyệt từ chối vì ${v.reason}`}.`;
  }

  function render(animate = true) {
    flush();
    st = stateOf(s);
    decorate();
    clear(layer.panel);
    clear(layer.packets);
    clear(layer.note);
    headBar();
    drawChain();
    layer.chain.style.opacity = step === 0 ? "0" : "1";
    (PANELS[step] || panelVerify)(animate);
    legend();
    noteText();
    stage.setAttribute("aria-label", ariaFor());
    return st;
  }

  // Gắn cờ đỏ theo kết quả duyệt thật vào từng khối trước khi vẽ chuỗi.
  function decorate() {
    st.certs.forEach((c, i) => {
      const l = st.levels[i];
      c.isLeaf = i === st.certs.length - 1;
      c.red = Boolean(l) && (l.revoked || l.chainBad || !l.sigOk || !l.dateOk || !l.nameOk);
      c.daysLeft = l ? l.daysLeft : c.notAfter - TODAY;
      c.sigHex = l ? l.stored : c.signature;
    });
  }

  function telemetry() {
    const rows = [
      { k: "đang vào", v: st.site },
      { k: "khối trong chuỗi", v: st.certs.length },
      { k: "subject (lá)", v: st.subject },
      { k: "issuer (lá)", v: st.certs[st.caIdx].subject },
      { k: "serial (lá)", v: st.leaf.serial },
      { k: "ngày còn lại", v: st.leafLeft, tone: st.leafLeft >= 0 ? "ok" : "bad" },
      { k: "độ rộng dấu trộn", v: `${st.width} bit` },
      { k: "số lần so khớp dấu trộn", v: st.digests },
    ];
    st.levels.forEach((l, i) => rows.push({
      k: `kiểm ${i === 0 ? "gốc" : l.isLeaf ? "lá" : `trung gian ${i}`}`,
      v: l.sigOk ? `khớp · ${l.key}` : "lệch", tone: l.sigOk ? "ok" : "bad",
    }));
    rows.push({ k: "tên miền", v: st.diff.count === 0 ? `khớp ${st.nameCompares} ô` : `lệch ${st.diff.count} ô`, tone: st.diff.count === 0 ? "ok" : "bad" });
    rows.push({ k: "so serial với danh sách", v: `${st.crlCompares} lần` });
    rows.push({ k: "thu hồi", v: st.revoked ? `${st.crl.target} đã gạch` : "không có", tone: st.revoked ? "bad" : "ok" });
    rows.push({ k: "chốt ghim", v: st.pin ? (st.pinOk ? "khớp khóa" : "lệch khóa") : "không dùng", tone: st.pin ? (st.pinOk ? "ok" : "bad") : "" });
    rows.push({ k: "quyết định", v: st.verdict.ok ? "chấp nhận" : `từ chối: ${st.verdict.reason}`, tone: st.verdict.ok ? "ok" : "bad" });
    rows.push({ k: `lượt tìm thật ${st.forgeBitsTarget} bit thấp`, v: `${num(st.forge.tries)} phép`, tone: st.forge.found ? "bad" : "" });
    rows.push({ k: "bit thấp trùng khi giả", v: `${st.forgeBits}/${st.width}` });
    rows.push({ k: `vét cạn ${st.width} bit`, v: st.fullSeconds, tone: "bad" });
    rows.push({ k: `vét cạn ${REF_WIDTH} bit`, v: st.refSeconds, tone: "ok" });
    return rows;
  }

  function brute() {
    const res = forgeSearch(st.leaf.signature, `${st.leaf.body}|n`, FORGE_CAP);
    const cand = digestHex(mix(`${st.leaf.body}|n${res.nonce >= 0 ? res.nonce : res.tries}`));
    const hit = WIDTH - popcount(BigInt(`0x${cand}`) ^ BigInt(`0x${st.leaf.signature}`));
    note(res.found
      ? `sau ${num(res.tries)} phép trộn thật, thân mang số dùng một lần ${res.nonce} cho dấu ${cand} — trùng ${st.forgeBitsTarget} bit thấp với ${st.leaf.signature.slice(0, st.forgeHexw)}…`
      : `đã trộn ${num(res.tries)} thân khác nhau mà chưa khớp ${st.forgeBitsTarget} bit thấp; trần của một lượt là ${num(st.forgeCap)} phép.`,
      { warn: true, sub: `dấu giả ${cand} · dấu thật ${st.leaf.signature} · trùng ${hit}/${st.width} bit · vét cạn ${st.width} bit: ${st.fullSeconds}, ${REF_WIDTH} bit: ${st.refSeconds} ở 10^9 phép mỗi giây` });
    return { found: res.found, tries: res.tries, matches: hit };
  }

  build();
  render(false);

  return {
    setStep(i, { animate = true } = {}) {
      step = clamp(i, 0, steps.length - 1);
      render(animate);
    },
    setParams(patch) {
      s = { ...s, ...patch };
      return render(true);
    },
    get state() { return { ...s }; },
    get derived() { return st; },
    telemetry,
    render,
    brute,
    step: () => step,
    destroy() { flush(); clear(stage); },
  };
}
