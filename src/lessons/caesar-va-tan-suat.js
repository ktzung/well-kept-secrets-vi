// Bài: Dịch chữ — Caesar và điểm yếu tần suất.
// Mọi chữ số trên hình, trong lời giảng và trong bảng số liệu đều sinh ra từ mô hình dưới
// đây tại thời điểm vẽ: bản mã do shift(), tần suất do freq(), bảng điểm do crack() quét
// từng khóa. Hai chuỗi PLAIN_FULL và VN_REF là DỮ LIỆU VÀO (đoạn văn bản rõ và bảng tần
// suất tiếng Việt tham khảo), không phải kết quả.

import { el, text, tween, fade, clear, easeOut, easeInOut, reducedMotion } from "../lib/stage.js";
import { bruteSeconds, humanSeconds } from "../lib/modmath.js";

const W = 960;
const H = 700;

// ------------------------------------------------------------ dữ liệu vào

const ALPHA = "abcdefghijklmnopqrstuvwxyzăâđêôơư";
const N = ALPHA.length;
const LETTERS = [...ALPHA];
const POS = new Map(LETTERS.map((ch, i) => [ch, i]));
const KEYS = N - 1; // k = 0 là "không dịch", không được tính là khóa

// Tốc độ kiểm khóa giả định dùng cho câu ước lượng thời gian — khai báo một lần ở đây.
const OPS_PER_SEC = 1e8;

// Đoạn văn bản rõ (tiếng Việt không dấu). Dữ liệu vào cho mô hình.
const PLAIN_FULL = [
  "Hom qua toi viet cho mot nguoi ban o xa ba dong chu khong dau. Toi viet lien tay,",
  "khong xoa, vi moi chu bi xoa di se lam noi dung lech sang mot huong khac. Luc nhan duoc,",
  "ban ay cuoi thay va goi lai ngay: co thay khong, ba dong ay nhu viet cho minh minh toi.",
  "That ra dieu giu bi mat khong nam o noi dung, ma o thoi quen cua nguoi viet.",
  "Cang viet theo khuon thi nguoi doc cang doan duoc phan con lai; moi lan dung lai mot kieu",
  "doi chu nhu the la them mot lan de ke nghe tron dem duoc chu mau va goi ra khoa.",
].join(" ");

const LEN_MIN = 20;
const LEN_MAX = PLAIN_FULL.length;
const WIN = 30; // số ký tự vẽ trên mỗi hàng dải chữ
const BAR_N = 12; // số cột tần suất cao nhất
const TRIAL_CHARS = 11; // độ dài mảnh bản rõ hiện ra trong mỗi ô của bảng vét cạn

// Bảng tần suất chữ cái tiếng Việt — DỮ LIỆU THAM KHẢO về ngôn ngữ, lấy từ kho văn bản
// phổ thông, tổng chưa cần bằng 100 vì REF bên dưới chuẩn hóa lại bằng code.
const VN_REF = {
  a: 10.9, "\u0103": 1.1, "\u00e2": 4.1, b: 1.9, c: 4.4, d: 2.9, "\u0111": 3.5,
  e: 8.2, "\u00ea": 2.9, f: 0.2, g: 1.9, h: 3.3, i: 6.1, j: 0.05, k: 0.8, l: 2.8,
  m: 2.2, n: 9.1, o: 3.9, "\u00f4": 5.2, "\u01a1": 1.0, p: 1.4, q: 0.9, r: 3.2,
  s: 3.4, t: 6.9, u: 2.5, "\u01b0": 2.1, v: 2.2, w: 0.1, x: 0.8, y: 1.2, z: 0.1,
};
const REF_SUM = LETTERS.reduce((a, ch) => a + (VN_REF[ch] || 0), 0);
const REF = LETTERS.map((ch) => (VN_REF[ch] || 0) / REF_SUM);
const REF_PCT = REF.map((v) => v * 100);
// Chữ nặng nhất trong bảng chuẩn, lấy bằng code chứ không gõ tên chữ.
const TOP_REF = LETTERS[REF.indexOf(Math.max(...REF))];

// "Cùng điểm": hai khoảng cách lệch nhau dưới mức này thì không khóa nào thực sự thắng,
// và bài phải nói thẳng như vậy thay vì chọn bừa một ô.
const TIE_REL = 0.02;

// ------------------------------------------------------------ mô hình

function shift(str, k) {
  const r = ((k % N) + N) % N;
  let out = "";
  for (const ch of str) {
    const i = POS.get(ch);
    out += i === undefined ? ch : LETTERS[(i + r) % N];
  }
  return out;
}

function counts(str) {
  const c = new Array(N).fill(0);
  for (const ch of str) {
    const i = POS.get(ch);
    if (i !== undefined) c[i] += 1;
  }
  return c;
}

function outsideChars(str) {
  const out = [];
  for (const ch of str) if (POS.get(ch) === undefined) out.push(ch);
  return out;
}

// Mảng {ch, count, pct} sắp giảm dần — đếm bằng code trên đúng chuỗi đưa vào.
function freq(str) {
  const c = counts(str);
  const total = c.reduce((a, b) => a + b, 0) || 1;
  return LETTERS
    .map((ch, i) => ({ ch, count: c[i], pct: (c[i] / total) * 100 }))
    .sort((a, b) => b.count - a.count || (a.ch < b.ch ? -1 : 1));
}

// Điểm của một giả thuyết khóa: tổng bình phương chênh lệch giữa tần suất đo được sau khi
// giải mã theo k và tần suất tham khảo. Điểm càng nhỏ càng giống tiếng Việt.
function scoreOf(cn, k) {
  const total = cn.reduce((a, b) => a + b, 0) || 1;
  let sum = 0;
  for (let i = 0; i < N; i += 1) {
    const d = cn[(i + k) % N] / total - REF[i];
    sum += d * d;
  }
  return sum;
}

// Quét toàn bộ không gian khóa, trả bảng điểm và argmin tính bằng code.
function crack(cn) {
  const scan = [];
  for (let k = 1; k <= KEYS; k += 1) scan.push({ k, score: scoreOf(cn, k) });
  let best = scan[0];
  for (const c of scan) if (c.score < best.score) best = c;
  const tol = Math.abs(best.score) * TIE_REL;
  const rivals = scan.filter((c) => Math.abs(c.score - best.score) <= tol).map((c) => c.k);
  const ranked = [...scan].sort((a, b) => a.score - b.score);
  return { key: best.k, score: best.score, scan, rivals, runner: ranked[1] };
}

// Từ độ dài nào thì kết quả quét khóa đứng vững (không đổi tới hết đoạn văn). Neo là đáp
// án đo trên toàn đoạn, nên con số này luôn nằm trong thanh trượt. Phụ thuộc khóa nên tính
// theo khóa và nhớ lại.
const stableCache = new Map();
function stableFrom(k) {
  if (stableCache.has(k)) return stableCache.get(k);
  const anchor = crack(counts(shift(PLAIN_FULL, k))).key;
  let from = LEN_MIN;
  for (let len = LEN_MAX; len >= LEN_MIN; len -= 1) {
    const cn = counts(shift(PLAIN_FULL.slice(0, len), k));
    if (crack(cn).key !== anchor) { from = len + 1; break; }
  }
  stableCache.set(k, from);
  return from;
}

const one = (v) => v.toFixed(1).replace(".", ",");
const five = (v) => v.toFixed(5).replace(".", ",");
const SPACE_NAME = " ";

// ------------------------------------------------------------ hợp đồng bài học

export const meta = {
  id: "caesar-va-tan-suat",
  chapter: 2,
  title: "Dịch chữ: Caesar và điểm yếu tần suất",
  sub: "Chẳng cần biết khóa: cứ đếm chữ cái là gọi được tên phép dịch",
  minutes: 8,
};

function stateOf(p) {
  const k = Math.max(0, Math.min(KEYS, Math.round(Number(p.k) || 0)));
  const len = Math.max(LEN_MIN, Math.min(LEN_MAX, Math.round(Number(p.len) || LEN_MIN)));
  const hide = !!p.hideFreq;

  const plain = PLAIN_FULL.slice(0, len);
  const cipher = shift(plain, k);
  const cn = counts(cipher);
  const letters = cn.reduce((a, b) => a + b, 0);
  const outs = outsideChars(plain);
  const caps = outs.filter((c) => c >= "A" && c <= "Z").length;
  const outSet = [...new Set(outs)].map((c) => (c === SPACE_NAME ? "dấu cách" : c)).sort((a, b) => (a < b ? -1 : 1));

  const fr = freq(cipher);
  const bars = fr.slice(0, BAR_N).map((b) => ({ ...b, ref: REF_PCT[POS.get(b.ch)] }));
  const topCipher = fr[0];
  const flatCount = fr.filter((b) => b.pct <= topCipher.pct / 3).length;

  const cr = crack(cn);
  const runner = cr.runner;
  const gapRel = runner ? runner.score / cr.score - 1 : 0;

  const trials = [];
  for (let kk = 1; kk <= KEYS; kk += 1) trials.push({ k: kk, head: shift(cipher, -kk).slice(0, TRIAL_CHARS) });

  return {
    k,
    len,
    hide,
    plain,
    cipher,
    plainLen: plain.length,
    letters,
    outside: outs.length,
    outsidePct: (outs.length / plain.length) * 100,
    outSet,
    caps,
    win: WIN,
    n: N,
    fr,
    bars,
    topCipher,
    topCipherPct: topCipher.pct,
    flatCount,
    topRef: TOP_REF,
    topRefImage: LETTERS[(POS.get(TOP_REF) + k) % N],
    scan: cr.scan,
    trials,
    crackKey: cr.key,
    crackScore: cr.score,
    crackScoreTxt: five(cr.score),
    runnerKey: runner ? runner.k : null,
    runnerScoreTxt: runner ? five(runner.score) : "—",
    gapTxt: one(gapRel * 100),
    rivals: cr.rivals,
    tied: cr.rivals.length > 1,
    agree: topCipher.ch === LETTERS[(POS.get(TOP_REF) + k) % N],
    tried: cr.scan.length,
    ok: cr.key === k,
    // k = 0 là "không dịch": bản mã chính là bản rõ, phép thế chưa chạy.
    raw: k === 0,
    avgTriesTxt: one((cr.scan.length + 1) / 2),
    stableFrom: stableFrom(k),
    opsTxt: OPS_PER_SEC.toLocaleString("vi-VN"),
    scanTime: humanSeconds(bruteSeconds(KEYS, OPS_PER_SEC)),
  };
}

export const initialState = { k: 7, len: LEN_MAX, hideFreq: false };

export function controls(s) {
  return [
    { type: "range", id: "k", label: "Khóa dịch (số chỗ nhảy vòng)", min: 0, max: KEYS, step: 1, value: s.k, fmt: (v) => `k = ${v}` },
    { type: "range", id: "len", label: "Độ dài đoạn văn", min: LEN_MIN, max: LEN_MAX, step: 1, value: s.len, fmt: (v) => `${v} ký tự` },
    { type: "toggle", id: "hideFreq", label: "Ẩn tần suất", value: s.hideFreq },
    { type: "button", id: "brute", label: `Thử hết ${KEYS} khóa` },
  ];
}

export const steps = [
  {
    id: "tinhhuong",
    kicker: "Tình huống",
    title: "Ba dòng chữ viết liền tay",
    body: (st) =>
      `Alice viết liền tay ${st.plainLen} ký tự rồi gửi đi. Muốn che, cô ấy không nhét nội dung vào một hộp khóa thật lớn — cô ấy chỉ đổi chỗ từng chữ cái theo một quy tắc cố định, và quy tắc ấy có đúng ${st.tried} phiên bản. Hàng trên là ${st.win} ký tự đầu của bản rõ, hàng dưới là bản mật mã với khóa k = ${st.k}${st.raw ? " — hàng dưới đang trùng hàng trên vì k = 0 nghĩa là chưa đổi chỗ chữ nào" : ""}. Eve đứng giữa đường dây đọc được cả hai hàng; thứ cô ta chưa có là giá trị của khóa.`,
  },
  {
    id: "phepdich",
    kicker: "Phép dịch",
    title: "Cả bảng chữ cái trượt đi k chỗ",
    body: (st) =>
      `Kéo thanh trượt khóa và nhìn hàng dưới của dải ${st.n} chữ cái chạy ngang từng ô: mỗi chữ ở hàng trên đổi thành chữ đứng cách nó ${st.k} chỗ, đếm vòng hết bảng rồi nối lại đầu. '${st.topRef}' — chữ nặng nhất trong bảng tần suất tham khảo — đáp xuống '${st.topRefImage}'. Phép thế không đổi theo vị trí, chữ nào cũng nhảy cùng một số chỗ, nên toàn bộ bí mật nằm gọn trong một số duy nhất.`,
  },
  {
    id: "vetcan",
    kicker: "Vét cạn",
    title: "Liệt kê hết bảng khóa trong một nhịp",
    body: (st) =>
      st.raw
        ? `Thanh trượt khóa đang ở ${st.k}, nghĩa là chưa mã hóa gì cả: ${st.tried} dòng dưới đây toàn là chữ lẫn lộn, không dòng nào đọc được, vì đáp án thật nằm ngoài bảng. Kéo khóa lên 1 trở lên rồi quay lại bước này — ${st.tried} dòng sẽ đổi theo và mắt các bạn nhận ra ngay dòng có nghĩa.`
        : `Lưới bên dưới là ${st.tried} dòng giải mã thử, mỗi dòng một giá trị của khóa, do mô hình bấm thật chứ không ai gõ sẵn kết quả. Không dòng nào được dán nhãn đúng hay sai, vậy mà mắt các bạn nhận ra ngay dòng đọc được thành tiếng Việt. Với ${st.tried} khả năng thì việc liệt kê hết rẻ hơn mọi tranh cãi về độ khó của khóa — và đó là lý do Caesar không sống qua thời Trung cổ.`,
  },
  {
    id: "tansuat",
    kicker: "Tần suất",
    title: "Chữ hay gặp không biến mất, nó chỉ đổi chỗ",
    body: (st) =>
      `Bỏ hẳn khóa ra khỏi đầu: đếm ${st.letters} chữ cái trong bản mật mã rồi vẽ ${st.bars.length} cột cao nhất. Cột cao nhất là '${st.topCipher.ch}' chiếm ${one(st.topCipherPct)}% số chữ, trong khi ${st.flatCount} chữ khác đã rơi xuống dưới một phần ba chiều cao ấy. Phép thế dán lại nhãn cho chữ hay gặp chứ không xóa được dấu vân tay của nó. Các bạn bật "ẩn tần suất" để cất các con số, chỉ giữ lại hình dáng — công tắc ấy vẫn còn tác dụng ở bước cuối.`,
  },
  {
    id: "khuonmau",
    kicker: "Khuôn mẫu",
    title: "Đo thật rồi so với khuôn tiếng Việt",
    body: (st) =>
      `Vạch vàng sau mỗi cột là bảng tần suất tiếng Việt đưa vào làm dữ liệu tham khảo, không phải số bài này tự đo. Với mỗi khóa, lấy cột đo được trừ vạch tham khảo, bình phương rồi cộng lại thành một điểm: khóa ${st.crackKey} đạt ${st.crackScoreTxt}, á quân ${st.runnerKey} là ${st.runnerScoreTxt}, chênh ${st.gapTxt}%. Kéo "độ dài đoạn văn" xuống dưới ${st.stableFrom} ký tự thì đáp án bắt đầu nhảy ${st.tied ? "— ngay đoạn này hai ứng viên còn cùng điểm" : "— có đoạn á quân bám sát tới mức không phân định được"}.`,
  },
  {
    id: "haiconduong",
    kicker: "Hai con đường",
    title: "Đếm hết khóa và đoán khóa cùng một đích",
    body: (st) =>
      st.raw
        ? `Vòng quét vẫn chạy, nhưng với k = 0 thì bản mã chính là bản rõ: vạch thấp nhất (${st.crackKey}) chỉ đo độ vênh giữa đoạn văn không dấu và bảng chuẩn có dấu, chứ không phải một khóa thật. Kéo thanh trượt khóa lên 1 trở lên rồi bấm lại "Thử hết ${st.tried} khóa" để xem đúng kịch bản.`
        : `Bấm "Thử hết ${st.tried} khóa" để xem vòng quét chạy thật: mỗi vạch là một giá trị của khóa, vạch thấp nhất thắng và Eve dừng ngay ở đó. Trung bình phải thử ${st.avgTriesTxt} khóa; ở ${st.opsTxt} phép mỗi giây — con số bài này đặt ra — cả bảng quét hết trong ${st.scanTime}. Hai cách hoàn toàn độc lập: một bên đọc xem dòng nào có nghĩa, một bên chỉ nhìn biểu đồ tần suất, mà cùng chỉ về khóa ${st.crackKey}.`,
  },
  {
    id: "kheho",
    kicker: "Khe hở",
    title: "Phần đi trần cũng là dữ liệu",
    body: (st) =>
      `Nhìn dải vạch: ${st.outside} trong ${st.plainLen} ký tự (${one(st.outsidePct)}%) không thuộc bảng chữ cái nên đi qua nguyên vẹn — dấu cách, dấu câu và ${st.caps} chữ in hoa giữ lại cả xương sống của bản rõ. Chưa cần biết khóa, người ta đã đọc được độ dài từng từ và chỗ ngắt câu. Dải cột bên dưới là tần suất đo từ chính bản mã ấy: ${st.hide
        ? `các bạn đang ở chế độ ẩn, ${st.bars.length} con số đã cất đi mà ${st.bars.length} cái bóng vẫn nguyên hình`
        : `bật "ẩn tần suất" thì ${st.bars.length} con số biến mất, còn ${st.bars.length} cái bóng thì ở lại`}. Caesar gãy ở cả hai chỗ cùng lúc: không gian khóa ${st.tried} giá trị thì quá nhỏ để giấu, còn tần suất thì không cách nào xóa. Bài "Trao đổi khóa" nói tiếp về chỗ dựa của những hệ khóa lớn.`,
  },
];

// ------------------------------------------------------------ vẽ

const MSG = { x0: 100, cw: 27, boxW: 24, plainY: 70, cipherY: 120, cellH: 26 };
const TAPE = { x0: 84, cw: 24, frameY: 184, frameH: 84, topY: 214, botY: 252 };
const MID = { capY: 296, top: 306 };
const NOTE_Y = 520;
// Dải tần suất ở bước cuối, đặt vào khoảng trống giữa dòng chú thích cuối của khung xương
// (y 414) và dòng note (y 520): cột cao tối đa maxH ô, nhãn nằm ngay dưới đáy cột.
const FOOT = { capY: 434, x0: 90, slot: 62, barW: 42, base: 478, maxH: 38, labY: 493 };

export function create(host) {
  const { stage } = host;
  let s = { ...initialState };
  let step = 0;
  let cancels = [];
  let timers = [];
  let tapeTx = 0;
  let scanLive = false;
  let scanCursor = -1;
  let forceScan = false;
  let liveLine = "";
  let bruteMsg = null;
  let grow = false;

  const flush = () => {
    for (const c of cancels) c.cancel();
    cancels = [];
    for (const h of timers) clearTimeout(h);
    timers = [];
  };
  const late = (fn, ms) => {
    if (!ms) { fn(); return null; }
    const h = setTimeout(() => { timers = timers.filter((t) => t !== h); fn(); }, ms);
    timers.push(h);
    return h;
  };

  const layer = {};
  let cells = { plain: [], cipher: [] };

  function box(x, y, w, h, stroke, fill = "var(--panel)") {
    return el("rect", { x, y, width: w, height: h, rx: 5, style: `fill:${fill};stroke:${stroke}`, "stroke-width": 1.2 });
  }
  function glyph(str, x, y, fill, size = 14, anchor = "middle") {
    return text(str, { x, y, "text-anchor": anchor, style: `font-size:${size}px;fill:${fill}` });
  }

  function build() {
    clear(stage);
    stage.setAttribute("viewBox", `0 0 ${W} ${H}`);
    stage.setAttribute("role", "img");

    const defs = el("defs");
    const clip = el("clipPath", { id: "wks-caesar-tape" });
    clip.appendChild(el("rect", { x: TAPE.x0, y: TAPE.frameY, width: N * TAPE.cw, height: TAPE.frameH }));
    defs.appendChild(clip);
    stage.appendChild(defs);

    layer.msg = el("g", { class: "l-msg" });
    layer.tape = el("g", { class: "l-tape" });
    layer.mid = el("g", { class: "l-mid" });
    layer.note = el("g", { class: "l-note" });
    stage.append(layer.msg, layer.tape, layer.mid, layer.note);

    buildRibbon();
    buildTape();
  }

  // Hai hàng chữ cái: hàng trên bản rõ, hàng dưới bản mật mã.
  function buildRibbon() {
    clear(layer.msg);
    cells = { plain: [], cipher: [] };
    layer.msg.append(
      text("bản rõ", { x: MSG.x0, y: 60, class: "cap" }),
      text("bản mật mã", { x: MSG.x0, y: 110, class: "cap" }),
    );
    for (let i = 0; i < WIN; i += 1) {
      const x = MSG.x0 + i * MSG.cw;
      for (const [row, y, tone] of [["plain", MSG.plainY, "var(--ink)"], ["cipher", MSG.cipherY, "var(--alice)"]]) {
        const g = el("g", {});
        const r = box(x, y, MSG.boxW, MSG.cellH, "var(--rule)");
        const t = glyph("", x + MSG.boxW / 2, y + 18, tone, 14);
        g.append(r, t);
        layer.msg.appendChild(g);
        cells[row].push({ g, t, r });
      }
    }
  }

  function buildTape() {
    clear(layer.tape);
    layer.tape.append(
      text(`bảng ${N} chữ cái — hàng dưới là ảnh của hàng trên qua phép dịch`, { x: MSG.x0, y: 176, class: "cap" }),
    );
    layer.map = text("", { x: 920, y: 176, "text-anchor": "end", class: "cap" });
    layer.tape.appendChild(layer.map);
    layer.tape.appendChild(
      el("rect", {
        x: TAPE.x0 - 6, y: TAPE.frameY, width: N * TAPE.cw + 12, height: TAPE.frameH, rx: 10,
        style: "fill:none;stroke:var(--rule)", "stroke-width": 1.2,
      }),
    );
    layer.band = el("rect", { x: TAPE.x0, y: TAPE.frameY + 4, width: TAPE.cw, height: TAPE.frameH - 8, style: "fill:var(--gold)", opacity: 0.16 });
    layer.tape.appendChild(layer.band);

    for (let i = 0; i < N; i += 1) {
      layer.tape.appendChild(glyph(LETTERS[i], TAPE.x0 + i * TAPE.cw + TAPE.cw / 2, TAPE.topY, "var(--ink)", 13));
    }
    const wrap = el("g", { "clip-path": "url(#wks-caesar-tape)" });
    layer.slide = el("g", { transform: "translate(0 0)" });
    for (let i = 0; i < 2 * N; i += 1) {
      layer.slide.appendChild(glyph(LETTERS[i % N], TAPE.x0 + i * TAPE.cw + TAPE.cw / 2, TAPE.botY, "var(--alice)", 13));
    }
    wrap.appendChild(layer.slide);
    layer.tape.appendChild(wrap);

    layer.arrow = el("path", { d: "M0 0 L0 0", style: "stroke:var(--gold);fill:none", "stroke-width": 2 });
    layer.tape.appendChild(layer.arrow);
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
    const lines = wrapWords(str, 86);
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

  // Một tween duy nhất điều phối nhiều phần tử, mỗi phần tử chờ tới lượt theo tỉ lệ chỉ số:
  // hiệu ứng chạy lần lượt mà không cần hẹn giờ cho từng ô.
  function stagger(items, dur, apply) {
    if (!dur) { items.forEach((_, i) => apply(i, 1)); return; }
    cancels.push(tween({
      from: 0, to: 1, dur, ease: easeInOut,
      step: (p) => {
        for (let i = 0; i < items.length; i += 1) {
          const t0 = (i / Math.max(1, items.length)) * 0.5;
          const local = Math.max(0, Math.min(1, (p - t0) / (1 - t0)));
          apply(i, easeOut(local));
        }
      },
    }));
  }

  function syncRibbon(st, animate) {
    const dur = reducedMotion() ? 0 : (animate ? 480 : 0);
    for (let i = 0; i < WIN; i += 1) {
      const pc = st.plain[i];
      const cc = st.cipher[i];
      const known = pc !== undefined && POS.get(pc) !== undefined;
      const pCell = cells.plain[i];
      const cCell = cells.cipher[i];
      if (pc === undefined) {
        pCell.g.style.opacity = "0";
        cCell.g.style.opacity = "0";
        continue;
      }
      pCell.g.style.opacity = "1";
      pCell.t.textContent = pc === SPACE_NAME ? "·" : pc;
      pCell.t.setAttribute("style", `font-size:14px;fill:${known ? "var(--ink)" : "var(--eve)"}`);
      pCell.r.setAttribute("style", `fill:var(--panel);stroke:${known ? "var(--rule)" : "var(--eve)"}`);
      cCell.g.style.opacity = "1";
      cCell.t.textContent = cc === SPACE_NAME ? "·" : cc;
      cCell.r.setAttribute("style", "fill:var(--panel);stroke:var(--alice)");
    }
    const paint = (i, v) => {
      const g = cells.cipher[i];
      if (!g) return;
      g.g.setAttribute("transform", `translate(${(1 - v) * -MSG.cw} 0)`);
      g.g.style.opacity = String(v);
    };
    if (dur) stagger(cells.cipher, dur, paint);
    else cells.cipher.forEach((_, i) => paint(i, 1));
  }

  function syncTape(st, animate) {
    const target = -st.k * TAPE.cw;
    layer.map.textContent = `${st.topRef} → ${st.topRefImage}   ·   ${st.tried} khóa`;
    const col = POS.get(st.topRef);
    layer.band.setAttribute("x", TAPE.x0 + col * TAPE.cw);
    const fromX = TAPE.x0 + col * TAPE.cw + TAPE.cw / 2;
    layer.arrow.setAttribute("d", `M${fromX} ${TAPE.topY + 6} L${fromX} ${TAPE.botY - 16}`);
    layer.arrow.style.opacity = step === 1 ? "1" : "0";
    // Cột đang tô sáng nhịp lên ở bước phép dịch: hàng dưới trượt, cột nối hai hàng sáng lên.
    if (step === 1) {
      if (grow && !reducedMotion()) {
        cancels.push(tween({
          from: 0.16, to: 0.55, dur: 520, ease: easeInOut,
          step: (v) => layer.band.setAttribute("opacity", String(v)),
          done: () => layer.band.setAttribute("opacity", "0.3"),
        }));
      } else layer.band.setAttribute("opacity", "0.3");
    } else {
      layer.band.setAttribute("opacity", "0.16");
    }
    const dist = Math.abs(target - tapeTx);
    if (!animate || reducedMotion() || dist < 0.5) {
      tapeTx = target;
      layer.slide.setAttribute("transform", `translate(${target} 0)`);
      return;
    }
    const from = tapeTx;
    cancels.push(tween({
      from, to: target, dur: Math.min(900, 260 + dist * 6), ease: easeOut,
      step: (v) => { tapeTx = v; layer.slide.setAttribute("transform", `translate(${v} 0)`); },
    }));
  }

  function modeFor() {
    if (forceScan) return "scan";
    if (step === 2) return "grid";
    if (step === 3 || step === 4) return "bars";
    if (step === 5) return "scan";
    if (step === 6) return "evidence";
    return "idle";
  }

  function drawGrid(st) {
    const cols = 8;
    const cw = 105;
    const chh = 44;
    const x0 = 60;
    const y0 = MID.top - 6;
    layer.mid.appendChild(
      text(`${st.tried} dòng giải mã thử — mỗi dòng một khóa, do mô hình tính`, { x: x0, y: MID.capY, class: "cap" }),
    );
    const groups = [];
    st.trials.forEach((tr, idx) => {
      const x = x0 + (idx % cols) * cw;
      const y = y0 + Math.floor(idx / cols) * chh;
      const real = tr.k === st.k;
      const picked = tr.k === st.crackKey;
      const tone = picked ? "var(--alice)" : real ? "var(--gold)" : "var(--rule)";
      const g = el("g", { transform: `translate(${x} ${y})`, opacity: 0 });
      g.append(
        box(0, 0, cw - 6, chh - 6, tone, picked ? "color-mix(in srgb, var(--alice) 12%, var(--panel))" : "var(--panel)"),
        glyph(`k=${tr.k}`, 8, 15, picked || real ? tone : "var(--ink-2)", 10, "start"),
        glyph(tr.head, 8, 31, real || picked ? "var(--ink)" : "var(--ink-2)", 11, "start"),
      );
      layer.mid.appendChild(g);
      groups.push(g);
    });
    const show = (i, v) => { groups[i].setAttribute("opacity", String(v)); };
    if (grow) stagger(groups, 700, show);
    else groups.forEach((_, i) => show(i, 1));
  }

  function drawBars(st) {
    const x0 = 144;
    const slot = 56;
    const barW = 40;
    const base = 424;
    const maxH = 118;
    const withRef = step >= 4 && !st.hide;
    layer.mid.appendChild(
      text(withRef ? "cột đỏ: đo từ bản mã · vạch vàng: bảng tần suất tham khảo" : "cột đỏ: tần suất đo từ bản mật mã", {
        x: x0, y: MID.capY, class: "cap",
      }),
    );
    layer.mid.appendChild(el("line", { x1: x0 - 8, y1: base, x2: x0 + BAR_N * slot - 8, y2: base, style: "stroke:var(--rule)" }));
    const peak = Math.max(st.bars[0].pct, withRef ? Math.max(...st.bars.map((b) => b.ref)) : 0, 1);
    const bars = [];
    st.bars.forEach((b, i) => {
      const x = x0 + i * slot;
      const h = (b.pct / peak) * maxH;
      if (withRef) {
        const rh = (b.ref / peak) * maxH;
        layer.mid.appendChild(
          el("rect", { x, y: base - rh, width: barW, height: rh, rx: 3, style: "fill:none;stroke:var(--gold);stroke-dasharray:3 3", opacity: 0.85 }),
        );
      }
      const r = el("rect", { x, y: base, width: barW, height: 0, rx: 3, style: "fill:var(--eve)", opacity: i === 0 ? 1 : 0.8 });
      layer.mid.appendChild(r);
      bars.push({ r, h });
      layer.mid.appendChild(glyph(b.ch, x + barW / 2, base + 18, i === 0 ? "var(--eve)" : "var(--ink-2)", 14));
      if (!st.hide) layer.mid.appendChild(glyph(`${one(b.pct)}%`, x + barW / 2, base + 36, "var(--ink-2)", 10.5));
    });
    const show = (i, v) => {
      const b = bars[i];
      b.r.setAttribute("y", base - b.h * v);
      b.r.setAttribute("height", Math.max(0, b.h * v));
    };
    if (grow) stagger(bars, 640, show);
    else bars.forEach((_, i) => show(i, 1));
  }

  function drawScan(st) {
    const x0 = 96;
    const slot = 24;
    const barW = 17;
    const base = 440;
    const maxH = 128;
    layer.mid.appendChild(
      text("điểm khớp của từng khóa — vạch thấp nhất là đáp án", { x: x0, y: MID.capY, class: "cap" }),
    );
    layer.mid.appendChild(el("line", { x1: x0 - 6, y1: base, x2: x0 + st.scan.length * slot, y2: base, style: "stroke:var(--rule)" }));
    const upto = scanLive ? scanCursor : st.scan.length - 1;
    const peak = Math.max(...st.scan.map((c) => c.score), 1e-9);
    const done = st.scan.slice(0, upto + 1);
    let bestSoFar = null;
    for (const c of done) if (!bestSoFar || c.score < bestSoFar.score) bestSoFar = c;

    const bars = [];
    st.scan.forEach((c, i) => {
      const x = x0 + i * slot;
      const h = (c.score / peak) * maxH;
      const isBest = i <= upto && bestSoFar && c.k === bestSoFar.k;
      const isTrue = i <= upto && c.k === st.k;
      const shown = i <= upto;
      const r = el("rect", {
        x, y: shown ? base - h : base, width: barW, height: 0, rx: 2,
        style: `fill:${isBest ? "var(--gold)" : isTrue ? "var(--alice)" : "var(--eve)"}`,
        opacity: shown ? (isBest || isTrue ? 1 : 0.62) : 0,
      });
      layer.mid.appendChild(r);
      if (shown) bars.push({ r, h });
      layer.mid.appendChild(glyph(String(c.k), x + barW / 2, base + 16, isBest ? "var(--gold)" : "var(--ink-2)", 9.5));
      if (isBest) {
        layer.mid.appendChild(glyph(five(c.score), x + barW / 2, base - h - 8, "var(--gold)", 10.5));
      }
    });
    // Khi bước vừa bật sang chế độ quét thì dựng cả dải vạch từ đáy lên; còn khi Eve đang
    // quét thật thì mỗi vạch mọc đúng vào lượt thử của nó, không làm lại cả dải.
    const rise = (i, v) => {
      const b = bars[i];
      b.r.setAttribute("y", base - b.h * v);
      b.r.setAttribute("height", Math.max(0, b.h * v));
    };
    if (grow && !scanLive) stagger(bars, 620, rise);
    else bars.forEach((_, i) => rise(i, 1));
    const line = scanLive && liveLine ? liveLine : `đã quét ${done.length}/${st.scan.length} khóa · thấp nhất k = ${bestSoFar ? bestSoFar.k : "—"} · đáp án ${st.crackKey}`;
    layer.mid.appendChild(glyph(line, x0, base + 34, scanLive ? "var(--eve)" : "var(--ink-2)", 11.5, "start"));
  }

  function drawEvidence(st) {
    const x0 = 90;
    const avail = 780;
    const pitch = Math.min(3.4, avail / Math.max(1, st.plainLen));
    layer.mid.appendChild(text("khung xương bản rõ: vạch đỏ là ký tự ngoài bảng chữ cái", { x: 60, y: MID.capY, class: "cap" }));
    const marks = [];
    for (let i = 0; i < st.plainLen; i += 1) {
      const ch = st.plain[i];
      const known = POS.get(ch) !== undefined;
      const h = known ? 16 : 34;
      const r = el("rect", {
        x: x0 + i * pitch, y: 360 - h, width: Math.max(1, pitch * 0.62), height: h,
        style: `fill:${known ? "var(--ink-2)" : "var(--eve)"}`, opacity: known ? 0.35 : 0.9,
      });
      layer.mid.appendChild(r);
      if (!known) marks.push(r);
    }
    layer.mid.appendChild(el("line", { x1: x0 - 10, y1: 362, x2: x0 + avail, y2: 362, style: "stroke:var(--rule)" }));
    layer.mid.appendChild(
      text(`${st.outside}/${st.plainLen} ký tự (${one(st.outsidePct)}%) đi qua nguyên vẹn — chúng giữ nguyên vị trí, nên độ dài từ và chỗ ngắt câu vẫn nhìn thấy`, {
        x: 60, y: 392, class: "cap",
      }),
    );
    layer.mid.appendChild(text(`ký tự giữ nguyên: ${st.outSet.join(" · ")}`, { x: 60, y: 414, class: "cap" }));
    if (grow) stagger(marks, 560, (i, v) => { marks[i].setAttribute("opacity", String(0.9 * v)); });

    // Dấu vân tay tần suất: công tắc "ẩn tần suất" phải còn tác dụng ở chính bước này.
    // Bật lên thì mọi con số bị cất, hình dáng cột vẫn vẽ từ cùng một phép đếm — đúng điều
    // bước muốn nói: tần suất không xóa được, chỉ che được nhãn.
    layer.mid.appendChild(
      text(
        st.hide
          ? `dấu vân tay tần suất của ${st.letters} chữ cái trong bản mã — đã cất con số, còn lại hình dáng`
          : `dấu vân tay tần suất của ${st.letters} chữ cái trong bản mã — ${st.bars.length} cột cao nhất`,
        { x: 60, y: FOOT.capY, class: "cap" },
      ),
    );
    layer.mid.appendChild(
      el("line", {
        x1: FOOT.x0 - 8, y1: FOOT.base, x2: FOOT.x0 + st.bars.length * FOOT.slot - 8, y2: FOOT.base,
        style: "stroke:var(--rule)",
      }),
    );
    const fpeak = Math.max(st.bars[0].pct, 1e-9);
    const cols = [];
    st.bars.forEach((b, i) => {
      const x = FOOT.x0 + i * FOOT.slot;
      const h = (b.pct / fpeak) * FOOT.maxH;
      const r = el("rect", {
        x, y: FOOT.base, width: FOOT.barW, height: 0, rx: 3,
        style: "fill:var(--eve)", opacity: i === 0 ? 0.9 : 0.5,
      });
      layer.mid.appendChild(r);
      cols.push({ r, h });
      layer.mid.appendChild(
        glyph(st.hide ? b.ch : `${b.ch} ${one(b.pct)}%`, x + FOOT.barW / 2, FOOT.labY, "var(--ink-2)", 11),
      );
    });
    const rise = (i, v) => {
      const c = cols[i];
      c.r.setAttribute("y", FOOT.base - c.h * v);
      c.r.setAttribute("height", Math.max(0, c.h * v));
    };
    if (grow) stagger(cols, 620, rise);
    else cols.forEach((_, i) => rise(i, 1));
  }

  function drawIdle(st) {
    layer.mid.append(
      text("chưa có gì để đo — kéo thanh trượt khóa để hai hàng chữ chạy trước đã", { x: 60, y: MID.capY, class: "cap" }),
      text(`bản rõ ${st.plainLen} ký tự · ${st.letters} chữ cái thuộc bảng · ${st.outside} ký tự ngoài bảng`, {
        x: 60, y: 340, class: "cap big",
      }),
      text(
        st.raw
          ? "k = 0: phép dịch chưa chạy, hai hàng chữ trùng nhau — kéo khóa lên 1 để tách chúng ra"
          : `mỗi chữ cái đổi thành chữ cách nó ${st.k} chỗ, quay vòng qua ${st.n} chữ`,
        { x: 60, y: 366, class: "cap" },
      ),
    );
  }

  function drawMiddle(st) {
    clear(layer.mid);
    const mode = modeFor();
    if (mode === "grid") drawGrid(st);
    else if (mode === "bars") drawBars(st);
    else if (mode === "scan") drawScan(st);
    else if (mode === "evidence") drawEvidence(st);
    else drawIdle(st);
  }

  function paintScan(st) {
    clear(layer.mid);
    drawScan(st);
  }

  function show(node, on) {
    if (on) fade(node, { from: Number(node.style.opacity || 0), to: 1, dur: 300 });
    else node.style.opacity = "0";
  }

  function writeNote(st) {
    if (bruteMsg) {
      note(bruteMsg.main, { warn: bruteMsg.warn, sub: bruteMsg.sub });
      return;
    }
    if (step === 0) note(`k = ${st.k} · ${st.plainLen} ký tự gửi đi trần truồng · cả đoạn chỉ đổi chỗ chữ cái`);
    else if (step === 1) note(`${st.topRef} → ${st.topRefImage} với k = ${st.k} · hàng dưới chạy đúng ${st.k} ô`);
    else if (step === 2) note(`đọc thử ${st.tried} dòng: dòng có nghĩa tố cáo khóa, không cần làm phép tính nào`);
    else if (step === 3) {
      note(
        `chữ cao nhất ở bản mã là '${st.topCipher.ch}' (${one(st.topCipherPct)}%) · '${st.topRef}' trong bảng chuẩn dịch thành '${st.topRefImage}'`,
        {
          sub: st.hide
            ? "đang ẩn nhãn số — chỉ còn hình dáng biểu đồ"
            : st.agree
              ? "đỉnh cao nhất đúng là ảnh của chữ nặng nhất bản rõ"
              : "đỉnh cao nhất không phải ảnh của chữ nặng nhất: phải so cả hình dáng, không so mỗi đỉnh",
        },
      );
    } else if (step === 4) {
      note(
        `điểm thấp nhất: k = ${st.crackKey} (${st.crackScoreTxt}) · á quân k = ${st.runnerKey} (${st.runnerScoreTxt}) · chênh ${st.gapTxt}%`,
        { warn: st.tied, sub: st.tied ? `${st.rivals.length} ứng viên cùng điểm (${st.rivals.join(", ")}): đoạn văn quá ngắn` : `đoạn ≥ ${st.stableFrom} ký tự thì thứ tự này đứng vững` },
      );
    } else if (step === 5) {
      note(
        st.raw
          ? `k = ${st.k}: chưa phép dịch nào chạy, ${st.tried} vạch chỉ là nhiễu giữa hai bảng tần suất`
          : `Eve quét ${st.tried} khóa, dừng ở k = ${st.crackKey} · khóa thật k = ${st.k}`,
        { warn: st.raw ? true : st.tied || !st.ok, sub: `ước lượng ở ${st.opsTxt} phép/giây: ${st.scanTime}` },
      );
    } else {
      note(`${st.outside}/${st.plainLen} ký tự không bị mã hóa (${one(st.outsidePct)}%) · ${st.caps} chữ in hoa đi trần`, {
        warn: true,
        sub: st.hide
          ? `đỉnh bản mã là '${st.topCipher.ch}' — con số đang bị công tắc "ẩn tần suất" cất đi, hình dáng thì không`
          : `đỉnh bản mã là '${st.topCipher.ch}' (${one(st.topCipherPct)}%) · ${st.flatCount} chữ rơi dưới một phần ba chiều cao ấy`,
      });
    }
  }

  function ariaFor(st) {
    const freq = st.hide
      ? `Công tắc "ẩn tần suất" đang bật: ${st.bars.length} con số tần suất bị cất, chỉ còn hình dáng ${st.bars.length} cột.`
      : `Chữ hay gặp nhất trong bản mật mã là ${st.topCipher.ch} chiếm ${one(st.topCipherPct)}%, vẽ ${st.bars.length} cột tần suất cao nhất.`;
    return `Mã Caesar trên bảng ${st.n} chữ cái, khóa đang dùng k=${st.k}. Đoạn văn ${st.plainLen} ký tự, ${st.outside} ký tự ngoài bảng giữ nguyên. ${freq} Quét tần suất theo bảng tiếng Việt cho khóa ${st.crackKey}, ${st.ok ? "trùng" : "không trùng"} với khóa thật.`;
  }

  function render(animate = true) {
    flush();
    const st = stateOf(s);
    stage.setAttribute("aria-label", ariaFor(st));
    show(layer.msg, true);
    show(layer.tape, step >= 1);
    syncTape(st, animate);
    syncRibbon(st, animate);
    drawMiddle(st);
    writeNote(st);
    grow = false;
    return st;
  }

  function brute() {
    const st = stateOf(s);
    forceScan = true;
    scanLive = true;
    grow = false;
    bruteMsg = null;
    scanCursor = -1;
    liveLine = "Eve bắt đầu quét: không khóa nào bị bỏ qua";
    render(true);

    const per = reducedMotion() ? 0 : 80;
    st.scan.forEach((c, i) => {
      const run = () => {
        scanCursor = i;
        liveLine = `thử k = ${c.k} · điểm ${five(c.score)}`;
        paintScan(st);
      };
      if (!per) run();
      else late(run, per * (i + 1));
    });

    const finish = () => {
      scanLive = false;
      scanCursor = st.scan.length - 1;
      const found = st.crackKey;
      s = { ...s, k: found };
      bruteMsg = st.tied
        ? {
            warn: true,
            main: `${st.rivals.length} ứng viên cùng điểm thấp nhất: k = ${st.rivals.join(", ")}. Đoạn ${st.plainLen} ký tự chưa đủ chữ để phân định.`,
            sub: `điểm tốt nhất ${five(st.crackScore)} · khóa thật k = ${st.k}`,
          }
        : found === st.k
          ? {
              warn: false,
              main: `Eve dừng ở k = ${found}: điểm ${five(st.crackScore)} thấp nhất trong ${st.tried} khóa, trùng khóa thật — mà cô ta chưa từng đọc nghĩa bản rõ.`,
              sub: `á quân k = ${st.runnerKey} (${st.runnerScoreTxt}), chênh ${st.gapTxt}% · cả bảng quét trong ${st.scanTime}`,
            }
          : {
              warn: true,
              main: `Eve chọn k = ${found} nhưng khóa thật là k = ${st.k}: ${st.plainLen} ký tự chưa đủ để tần suất lên tiếng.`,
              sub: `đoạn ≥ ${st.stableFrom} ký tự thì phép đoán đứng vững ở mọi độ dài`,
            };
      render(true);
    };
    if (per) late(finish, per * (st.scan.length + 1) + 260);
    else finish();
    return { key: st.crackKey, tried: st.tried, tied: st.tied, ok: st.crackKey === st.k };
  }

  function telemetry() {
    const st = stateOf(s);
    return [
      { k: "khóa đang dùng k", v: String(st.k), tone: "" },
      { k: "bảng chữ cái / không gian khóa", v: `${st.n} chữ · ${st.tried} khóa`, tone: "" },
      { k: "đoạn văn đang soi", v: `${st.plainLen} ký tự · ${st.letters} chữ cái`, tone: "" },
      { k: "ký tự ngoài bảng (giữ nguyên)", v: `${st.outside} (${one(st.outsidePct)}%)`, tone: st.outside ? "bad" : "ok" },
      { k: "chữ hay gặp nhất trong bản mã", v: st.hide ? "đã ẩn" : `${st.topCipher.ch} · ${one(st.topCipherPct)}%`, tone: "" },
      { k: "tần suất trên hình", v: st.hide ? `đã cất con số · còn ${st.bars.length} cột` : `đang hiện con số · ${st.bars.length} cột`, tone: "" },
      { k: "khóa tần suất phá ra", v: st.raw ? `${st.crackKey} (k = 0: chưa mã hóa)` : String(st.crackKey), tone: st.raw ? "" : st.ok ? "ok" : "bad" },
      { k: "số khóa đã quét", v: String(st.tried), tone: "" },
      { k: "phép thử trung bình tới đáp án", v: st.avgTriesTxt, tone: "" },
      { k: `điểm ${st.crackKey} / á quân ${st.runnerKey}`, v: `${st.crackScoreTxt} / ${st.runnerScoreTxt}`, tone: st.tied ? "bad" : st.raw ? "" : "ok" },
      { k: `quét hết bảng ở ${st.opsTxt} phép/giây`, v: st.scanTime, tone: "ok" },
      { k: "đoạn dài tối thiểu để đáp án ổn định", v: `${st.stableFrom} ký tự`, tone: "" },
    ];
  }

  build();
  render(false);

  return {
    setStep(i, { animate = true } = {}) {
      const next = Math.max(0, Math.min(steps.length - 1, i));
      if (next !== step) { bruteMsg = null; forceScan = false; scanLive = false; }
      // Đổi bước thì vùng giữa vẽ lại kèm diễn hoạ; đổi tham số thì chỉ cập nhật số tại chỗ,
      // không thì đang kéo thanh trượt mà biểu đồ cứ mọc lại từ đầu.
      grow = animate && !reducedMotion();
      step = next;
      return render(animate);
    },
    setParams(patch) {
      s = { ...s, ...patch };
      bruteMsg = null;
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
