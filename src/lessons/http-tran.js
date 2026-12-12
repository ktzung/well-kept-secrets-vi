// Bài: HTTP đi trần (chương 04 — Web an toàn).
// Mô hình sinh số — không có con số nào gõ tay:
//   * Dựng MỘT yêu cầu HTTP thật thành mảng chuỗi trong code (phương thức, đường dẫn, Host,
//     User-Agent, Content-Type, Cookie, thân POST). Số byte lộ = độ dài UTF-8 của chính chuỗi đó,
//     đếm bằng TextEncoder.
//   * Không gian đoán cookie phiên = 16^(số nibip hex) → bits = 4*hex, đối chiếu bằng bits() của
//     modmath.js. Chi phí dò = bruteSeconds(16^hex, RATE) rồi humanSeconds.
//   * Số phiên bị nghe trong LISTEN_WINDOW giây = tốc độ gói * LISTEN_WINDOW.
//   * Kẻ nghe chỉ lấy phần nằm trong dải byte của nó: bật "Eve cùng mạng WiFi" thì nguyên văn toàn
//     bộ; đứng ở bộ định tuyến trung gian thì chỉ giữ N dòng đầu — số trường lộ ĐẾM bằng cách so vị
//     trí dòng của từng trường với dải bị chặn.
//   * Đáp ứng bị sửa: hai chuỗi HTML thật; số byte chênh = hiệu độ dài UTF-8, phần thay thế tìm by
//     hiệu chỉnh tiền tố/hậu tố chung.

import { el, text, tween, fade, clear, easeOut, easeInOut, reducedMotion } from "../lib/stage.js";
import { bits, bruteSeconds, humanSeconds } from "../lib/modmath.js";

// ---------- hằng số khai báo một lần; mọi số khác dẫn xuất từ đây
const RATE = 1e8;            // phép thử mỗi giây Eve làm được — giả định, nêu rõ trong lời giảng
const LISTEN_WINDOW = 900;   // giây cửa sổ nghe (15 phút ngồi trên đường truyền)
const BLOCK = 16;            // byte mỗi khối khi mã hoá theo khối
const BRUTE_CAP = 200000;    // trần phép thử thật chạy trong trình duyệt khi bấm nút
const SCAN_MS = 760;         // thời lượng một lượt quét bảng kiểm kê

const HOSTNAME = "sieuthi-nha-xinh.vn";
const METHOD = "POST";
const PATH = "/don-hang/2871-le-thi-hop";
const VER = "HTTP/1.1";
const UA = "Mozilla/5.0 (Phone; Android 14) Mobile/15E148";
const CTYPE = "application/x-www-form-urlencoded";
const LOGIN = "lethihop";
const PASS = "S2m@2026!hop";
const MEMO = "nhắn giao trước";
const PAGE_A = '<div class="hoa-don">Tổng cộng: ';
const PAGE_B = ' đồng — đơn 2871 sẽ giao trong hai ngày.</div>';
const PAGE_C = '<button class="nut">Xác nhận đơn</button>';
const AMOUNT_OLD = "299.000";
const AMOUNT_NEW = "1.290.000";
const FAKE = '<div class="khung-gia"><a href="khung-toan-gia.xyz/thanh-toan">Phải trả thêm: 990.000</a></div>';

const HEXD = "0123456789abcdef";
const MINNIB = 4;
const MAXNIB = 28;

const ENC = new TextEncoder();
const B = (str) => ENC.encode(String(str)).length;
const CH = (str) => [...String(str)].length;
const N = (v) => Number(v);
const clampI = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(N(v) || lo)));
const groupVi = (str) => String(str).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
// Đổi số nguyên lớn thành dạng mũ lấy thẳng từ dãy chữ số của nó, không gõ tay.
function sciOf(value) {
  const d = String(value);
  if (d.length <= 9) return groupVi(d);
  return `${d[0]},${d.slice(1, 3)} × 10^${d.length - 1}`;
}

// Chuỗi hex phiên deterministic, dài đúng số nibip được chọn, sinh bằng bộ trộn tuyến tính.
function hexOf(len) {
  let acc = 0x9e3779b9;
  let out = "";
  for (let i = 0; i < len; i += 1) {
    acc = (Math.imul(acc, 1103515245) + 12345) | 0;
    out += HEXD[(acc >>> 16) & 0x0f];
  }
  return out;
}

// Phần khác nhau thật sự giữa hai chuỗi nằm giữa tiền tố và hậu tố chung.
function diffInfo(a, c) {
  const s1 = [...String(a)];
  const s2 = [...String(c)];
  let p = 0;
  while (p < s1.length && p < s2.length && s1[p] === s2[p]) p += 1;
  let q = 0;
  while (q < s1.length - p && q < s2.length - p && s1[s1.length - 1 - q] === s2[s2.length - 1 - q]) q += 1;
  const gone = s1.slice(p, s1.length - q).join("");
  const added = s2.slice(p, s2.length - q).join("");
  return { goneBytes: B(gone), addedBytes: B(added), net: B(c) - B(a), origBytes: B(a), newBytes: B(c) };
}

// ---------- mô hình: dựng yêu cầu thật
function requestOf(nib) {
  const sid = hexOf(nib);
  const cookie = `sid=${sid}`;
  const body = `user=${LOGIN}&pass=${PASS}&loi_nhan=${MEMO}`;
  const lines = [
    `${METHOD} ${PATH} ${VER}`,
    `Host: ${HOSTNAME}`,
    `User-Agent: ${UA}`,
    `Content-Type: ${CTYPE}`,
    `Cookie: ${cookie}`,
    "",
    body,
  ];
  const fields = [
    { label: "đường dẫn riêng tư", line: 0, token: PATH, hot: true },
    { label: "tên miền", line: 1, token: HOSTNAME, hot: false },
    { label: "thiết bị gửi đi", line: 2, token: UA, hot: false },
    { label: "định dạng thân", line: 3, token: CTYPE, hot: false },
    { label: "cookie phiên", line: 4, token: cookie, hot: true },
    { label: "tên đăng nhập", line: 6, token: `user=${LOGIN}`, hot: true },
    { label: "mật khẩu", line: 6, token: `pass=${PASS}`, hot: true },
    { label: "lời nhắn", line: 6, token: `loi_nhan=${MEMO}`, hot: false },
  ];
  return { lines, fields, sid, cookie, body, lineBytes: lines.map(B) };
}

function stateOf(s) {
  const nib = clampI(s.nib, MINNIB, MAXNIB);
  const pps = clampI(s.pps, 1, 2000);
  const wifi = Boolean(s.wifi);
  const tamperOn = Boolean(s.tamper);
  const req = requestOf(nib);
  const nLines = req.lines.length;
  const capRaw = clampI(s.cap, 1, nLines);
  const capLines = wifi ? nLines : capRaw;

  const reqBytes = req.lineBytes.reduce((a, x) => a + x + 2, 0); // mỗi dòng kèm cặp ký tự xuống dòng
  const capturedBytes = req.lines.slice(0, capLines).reduce((a, x) => a + B(x) + 2, 0);
  const leakFields = req.fields.filter((f) => f.line < capLines);
  const leakBytes = leakFields.reduce((a, f) => a + B(f.token), 0);
  const hotLeak = leakFields.filter((f) => f.hot).length;
  const hotTotal = req.fields.filter((f) => f.hot).length;

  const sessionBits = 4 * nib;
  const tries = 16n ** BigInt(nib);
  const bitsCheck = bits(tries - 1n) === sessionBits;
  const estSec = bruteSeconds(tries, RATE);
  const estTime = humanSeconds(estSec);
  const sessions = pps * LISTEN_WINDOW;

  const pageOrig = PAGE_A + AMOUNT_OLD + PAGE_B + PAGE_C;
  const pageNew = tamperOn ? PAGE_A + AMOUNT_NEW + FAKE + PAGE_B + PAGE_C : pageOrig;
  const diff = diffInfo(pageOrig, pageNew);
  const blocks = Math.ceil(reqBytes / BLOCK);
  const padBytes = blocks * BLOCK - reqBytes;
  const redirectLines = [`GET / ${VER}`, `Host: ${HOSTNAME}`, `HTTP/1.1 301`, `Location: https://${HOSTNAME}/dang-nhap`];
  const redirectBytes = redirectLines.reduce((a, x) => a + B(x) + 2, 0);

  return {
    nib, pps, wifi, tamperOn, req, nLines, capRaw, capLines, reqBytes, capturedBytes,
    leakFields, leakBytes, hotLeak, hotTotal, fieldCount: req.fields.length, sessionBits, tries,
    bitsCheck, estSec, estTime, sessions, pageOrig, pageNew, diff, blocks, padBytes,
    redirectLines, redirectBytes, pathBytes: B(PATH), pathChars: CH(PATH),
    cookieBytes: B(req.cookie), passBytes: B(PASS),
  };
}

export const meta = {
  id: "http-tran",
  chapter: 4,
  title: "HTTP đi trần",
  sub: "Một yêu cầu đăng nhập đi trần trên mạng — từng byte lộ những gì",
  minutes: 9,
};

export const initialState = { pps: 120, nib: 12, cap: 4, wifi: false, tamper: true };

export function controls(s) {
  const total = requestOf(MINNIB).lines.length;
  return [
    { type: "range", id: "pps", label: "Tốc độ gói Eve nghe được (gói mỗi giây)", min: 1, max: 2000, step: 1, value: s.pps, fmt: (v) => `${groupVi(v)} gói/giây` },
    { type: "range", id: "nib", label: "Độ dài cookie phiên (nibip hex)", min: MINNIB, max: MAXNIB, step: 2, value: s.nib, fmt: (v) => `${v} nibip = ${4 * v} bit` },
    { type: "range", id: "cap", label: "Bộ định tuyến giữ lại N dòng đầu", min: 1, max: total, step: 1, value: s.cap, fmt: (v) => `${v}/${total} dòng` },
    { type: "toggle", id: "wifi", label: "Eve cùng mạng WiFi với bạn", value: Boolean(s.wifi) },
    { type: "toggle", id: "tamper", label: "Sửa nội dung đang về", value: Boolean(s.tamper) },
    { type: "button", id: "brute", label: "Dò cookie phiên" },
  ];
}

export const steps = [
  {
    id: "soan",
    kicker: "Trình duyệt soạn",
    title: "Bảy dòng chữ, chưa có lớp nào che",
    body: (st) =>
      `Alice bấm gửi trên trang đăng nhập. Trước khi một byte nào rời máy, trình duyệt đã viết xong ${st.nLines} dòng văn bản thuần: phương thức kèm ${PATH}, rồi Host, User-Agent, Content-Type, Cookie, một dòng trống và thân POST mang cả tên đăng nhập lẫn mật khẩu. Đếm bằng bộ mã UTF-8 thì chuỗi đó dài ${st.reqBytes} byte, không một ký tự nào bị biến đổi hình dạng. Các bạn đang nhìn thấy đúng thứ mà bất kỳ ai đứng giữa cũng nhìn thấy.`,
  },
  {
    id: "roi-may",
    kicker: "Rời máy",
    title: "Gói lăn ra mạng, nhãn ghi rõ: bản rõ",
    body: (st) =>
      `Chuỗi ${st.reqBytes} byte được đẩy ra khỏi máy. Dải ô trong ống dẫn là ${st.nLines} dòng thật, bề rộng mỗi ô tỉ lệ đúng số byte của dòng ấy, và chiếc gói đang chạy mang nhãn không có gì che. Không có ô nào viền đỏ cả, vì tới phút này mới chỉ có chữ của Alice đi trên dây — chưa có ai chặn lại để đọc.`,
  },
  {
    id: "eo-sao",
    kicker: "Kẻ nghe giữa đường",
    title: "Một bản sao nguyên văn tách ra, gói gốc vẫn đi tiếp",
    body: (st) =>
      st.wifi
        ? `Eve đang ở cùng mạng WiFi với Alice, nên cô ta thấy trọn ${st.nLines} dòng: ${st.capturedBytes} byte, không thiếu dòng nào. Trên hình hai bản chạy song song trên hai làn khác nhau — gói gốc tiếp tục tới máy chủ, bản sao của Eve rẽ xuống làn dưới và giữ nguyên từng ký tự. Đọc trộm bản rõ không làm hỏng gói, không đổi một byte nào, nên không ai rung chuông cả.`
        : `Eve đứng ở bộ định tuyến trung gian, chỉ giữ lại ${st.capLines}/${st.nLines} dòng đầu tức ${st.capturedBytes} byte — đúng phần nằm trong dải mà vị trí của cô ta cho phép nhìn thấy. Hai bản vẫn chạy song song trên hai làn: gói gốc đi trọn tới máy chủ, bản sao dừng lại ở chỗ Eve cắt. Bật "Eve cùng mạng WiFi" để xem kịch bản không che gì cả.`,
  },
  {
    id: "bang-lo",
    kicker: "Kiểm kê",
    title: "Đếm từng ô: những gì nằm lộ trong yêu cầu",
    body: (st) =>
      `Bảng bên trái liệt kê ${st.fieldCount} trường lấy ra từ chính chuỗi vừa chạy qua ống, mỗi ô ghi độ dài thật: đường dẫn riêng tư ${st.pathBytes} byte, cookie phiên ${st.cookieBytes} byte, mật khẩu ${st.passBytes} byte. Viền đỏ đánh đúng những trường nằm trong dải Eve giữ: ${st.leakFields.length}/${st.fieldCount} trường, ${st.leakBytes} byte, trong đó ${st.hotLeak} trường thuộc loại nhạy cảm. Kéo thanh "bộ định tuyến giữ lại N dòng đầu" thì số ô đỏ đổi ngay — mức lộ là hàm của vị trí kẻ nghe, không phải của may mắn.`,
  },
  {
    id: "phien-gia",
    kicker: "Cookie bị dùng lại",
    title: "Không cần mật khẩu, chỉ cần đoạn sid vừa nhặt",
    body: (st) =>
      `Máy chủ không biết ai đang gõ; nó chỉ nhìn đoạn ${st.req.cookie} rồi gật đầu. Eve dựng gói thứ hai mang đúng ${st.cookieBytes} byte sid đó cùng tên miền và đường dẫn — không một byte mật khẩu nào, mà phiên vẫn mở. Hình xác thực màu vàng sáng lên là trạng thái đã vào bằng danh tính người khác. Trong ${LISTEN_WINDOW / 60} phút ngồi nghe ở tốc độ ${groupVi(st.pps)} gói mỗi giây, cô ta tích được ${groupVi(st.sessions)} phiên sống.`,
  },
  {
    id: "dua-ve",
    kicker: "Sửa nội dung đang về",
    title: "Chèn một khối thanh toán giả vào đáp ứng",
    body: (st) =>
      st.tamperOn
        ? `Đáp ứng của máy chủ dài ${st.diff.origBytes} byte. Trên đường về, Eve cắt phần "${AMOUNT_OLD}" (${st.diff.goneBytes} byte) và chèn "${AMOUNT_NEW}" cùng một khối thanh toán giả: ${st.diff.addedBytes} byte, làm trang dài thêm ${st.diff.net} byte. Cột trái là bản gốc, cột phải là bản tới màn hình — chữ gần như nhau nên mắt không tìm ra chỗ khác, chỉ số byte là đổi. HTTP không có chữ ký nào để máy khách đối chiếu, nên nội dung sửa giữa đường thành nội dung chính thức.`
        : `Đáp ứng ${st.diff.origBytes} byte về tới máy nguyên vẹn vì "Sửa nội dung đang về" đang tắt. Bật lên: Eve cắt phần "${AMOUNT_OLD}" rồi chèn thêm một khối thanh toán giả, số byte chênh hiện ra ngay trên hình. Hai cột chữ sẽ gần như giống hệt nhau — thứ khác duy nhất là độ dài.`,
  },
  {
    id: "https",
    kicker: "HTTPS khác ở đâu",
    title: "Cùng dải byte, đổi thành khối không đọc được",
    body: (st) =>
      `Vẫn đúng yêu cầu ${st.reqBytes} byte ấy, nhưng dưới HTTPS cả dải biến thành ${st.blocks} khối ${BLOCK} byte: mật mã không làm mất dữ liệu, nó làm mất khả năng đọc. Eve vẫn đếm được ${st.capturedBytes} byte nhưng không ô nào còn nhận ra hình dạng dòng cũ, chỉ thừa ra ${st.padBytes} byte đệm do làm tròn khối. Chú ý chỗ thành thật của biểu đồ: ngay trước khi lớp mã hoá bật lên, trình duyệt vẫn gửi ${st.redirectBytes} byte rõ mang tên miền ${HOSTNAME} — HTTPS che ${PATH} và đoạn cookie, chứ không che việc bạn đang gõ cửa nhà nào.`,
  },
];

// ---------------------------------------------------------------- sân khấu

const W = 960;
const H = 700;
const CODE_SIZE = 11.5;
const CHARW = CODE_SIZE * 0.6;
const LX = 44;
const LW = 556;
const RX = 612;
const RW = 304;
const PANEL_TOP = 84;
const PANEL_H = 220;
const LINE_X = LX + 12;
const ROW_Y0 = 128;
const PITCH = 21;
const BAND_X = 172;
const BAND_W = 616;
const BAND_Y = 336;
const LANE_UP = 374;
const LANE_DOWN = 410;
const SRC = { x: 44, y: 312, w: 116, h: 124 };
const DST = { x: 800, y: 312, w: 116, h: 124 };
// Điểm đậu của gói trên hai làn: lùi vào trong để thân gói không đè lên khung hai máy.
const FL_A = 270;
const FL_B = 716;
const EVE = { x: 480, y: 486 };
const NOTE_Y = 580;

const TITLES = [
  ["yêu cầu đang soạn trong trình duyệt", "chưa có gì ra khỏi máy"],
  ["nguyên văn chuỗi sẽ gửi đi", "nhãn dán trên gói"],
  ["bản gốc tiếp tục đi", "bản sao rơi vào tay Eve"],
  ["bảng kiểm kê từng trường", "vì sao lộ tới đây"],
  ["gói thứ hai do Eve dựng", "máy chủ nhìn thấy gì"],
  ["đáp ứng máy chủ gửi", "đáp ứng tới màn hình"],
  ["đổi hướng: vẫn còn chữ rõ", "HTTPS: cùng byte, khác hình"],
];
const SCENE_NAMES = ["soạn yêu cầu", "gói rời máy", "Eve sao bản", "kiểm kê byte", "mượn cookie", "sửa đáp ứng", "HTTPS che gì"];

export function create(host) {
  const { stage } = host;
  let s = { ...initialState };
  let step = 0;
  let cancels = [];
  // Lời hẹn vẽ cũng phải bị hủy khi vẽ lại, nếu không gói của lượt trước vẫn bay,
  // thả thêm gói mồ côi đè lên chữ của bước mới.
  let timers = [];
  let bruteNote = null;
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

  function boxRect(g, x, y, w, h, stroke, fill = "var(--panel)") {
    g.appendChild(el("rect", { x, y, width: w, height: h, rx: 11, style: `fill: ${fill}; stroke: ${stroke}; stroke-width: 1.2` }));
  }

  function codeRow(str, x, y, opts = {}) {
    const node = text(str, {
      x, y,
      "text-anchor": opts.anchor || "start",
      style: `font-size: ${opts.size || CODE_SIZE}px; fill: ${opts.fill || "var(--ink)"}`,
    });
    if (opts.cls) node.setAttribute("class", opts.cls);
    return node;
  }

  function build() {
    clear(stage);
    stage.setAttribute("viewBox", `0 0 ${W} ${H}`);
    stage.setAttribute("role", "img");

    layer.frame = el("g", {});
    layer.top = el("g", {});
    layer.panel = el("g", {});
    layer.pipe = el("g", {});
    layer.eve = el("g", {});
    layer.fx = el("g", {});
    layer.note = el("g", {});
    stage.append(layer.frame, layer.eve, layer.pipe, layer.panel, layer.top, layer.fx, layer.note);

    // Ống dẫn có hai làn riêng: chiều đi và chiều về không chung điểm đậu.
    layer.frame.append(
      el("line", { x1: SRC.x + SRC.w, y1: LANE_UP, x2: DST.x, y2: LANE_UP, class: "wire" }),
      el("line", { x1: SRC.x + SRC.w, y1: LANE_DOWN, x2: DST.x, y2: LANE_DOWN, class: "wire" }),
      codeRow("đi →", BAND_X + 2, LANE_UP - 12, { size: 9.5, fill: "var(--ink-2)" }),
      codeRow("về ←", BAND_X + 2, LANE_DOWN + 26, { size: 9.5, fill: "var(--ink-2)" }),
    );
    for (const [box, name, sub, tone] of [
      [SRC, "máy của bạn", "trình duyệt", "alice"],
      [DST, "máy chủ", HOSTNAME, "bob"],
    ]) {
      const g = el("g", {});
      g.append(
        el("rect", { x: box.x, y: box.y, width: box.w, height: box.h, rx: 12, style: `fill: var(--panel); stroke: var(--${tone}); stroke-width: 1.6` }),
        el("rect", { x: box.x + 16, y: box.y + 16, width: box.w - 32, height: 34, rx: 5, style: "fill: none; stroke: var(--ink-2); stroke-width: 1.2" }),
        el("line", { x1: box.x + 16, y1: box.y + 60, x2: box.x + box.w - 16, y2: box.y + 60, style: "stroke: var(--ink-2); stroke-width: 1.2" }),
        codeRow(name, box.x + box.w / 2, box.y + 88, { anchor: "middle", size: 11.5, fill: "var(--ink)" }),
      );
      const subNode = codeRow(sub, box.x + box.w / 2, box.y + 106, { anchor: "middle", size: CH(sub) * 6.9 > box.w - 16 ? 8.2 : 10, fill: "var(--ink-2)" });
      g.appendChild(subNode);
      layer.frame.appendChild(g);
    }

    layer.eve.append(
      el("line", { x1: EVE.x, y1: BAND_Y + 14, x2: EVE.x, y2: EVE.y - 20, class: "tap-line" }),
      el("circle", { cx: EVE.x, cy: EVE.y, r: 18, class: "head eve" }),
      el("path", { d: `M${EVE.x - 26} ${EVE.y + 38} C${EVE.x - 26} ${EVE.y + 20} ${EVE.x + 26} ${EVE.y + 20} ${EVE.x + 26} ${EVE.y + 38}`, class: "body eve" }),
      codeRow("E", EVE.x, EVE.y + 5, { anchor: "middle", size: 14, fill: "var(--eve)" }),
      codeRow("Eve — kẻ nghe giữa đường", EVE.x, EVE.y + 58, { anchor: "middle", size: 10.5, fill: "var(--eve)" }),
    );
    layer.eve.style.opacity = "0";
  }

  function wrapWords(str, max) {
    const out = [];
    let line = "";
    for (const w of String(str).split(" ")) {
      if (line && (line + " " + w).length > max) { out.push(line); line = w; }
      else line = line ? `${line} ${w}` : w;
    }
    if (line) out.push(line);
    return out;
  }

  function note(str, { warn = false, sub = null } = {}) {
    clear(layer.note);
    const lines = wrapWords(str, 92).slice(0, 3);
    const t = el("text", { x: W / 2, y: NOTE_Y, "text-anchor": "middle", class: warn ? "note warn" : "note" });
    lines.forEach((ln, i) => t.appendChild(el("tspan", { x: W / 2, dy: i === 0 ? 0 : 20 }, ln)));
    layer.note.appendChild(t);
    fade(t, { dur: 260 });
    if (sub) {
      const y = NOTE_Y + lines.length * 20 + 4;
      wrapWords(sub, 104).slice(0, 2).forEach((ln, i) => {
        layer.note.appendChild(codeRow(ln, W / 2, y + i * 17, { anchor: "middle", size: 11.5, fill: "var(--ink-2)", cls: "note sub" }));
      });
    }
  }

  function panels() {
    const t = TITLES[step] || TITLES[0];
    boxRect(layer.panel, LX, PANEL_TOP, LW, PANEL_H, "var(--rule)");
    boxRect(layer.panel, RX, PANEL_TOP, RW, PANEL_H, "var(--rule)");
    layer.panel.append(
      codeRow(t[0], LINE_X, 106, { size: 11, fill: "var(--ink)" }),
      codeRow(t[1], RX + 12, 106, { size: 11, fill: "var(--ink)" }),
    );
  }

  // Dải byte: bề rộng mỗi ô tỉ lệ với số byte thật của dòng tương ứng.
  function drawBand(g, st, y, { scramble = false, x0 = BAND_X, w = BAND_W, dim = false } = {}) {
    const gap = 3;
    const bodyBytes = Math.max(1, st.reqBytes - 2 * st.nLines);
    const scale = (w - gap * (st.nLines - 1)) / bodyBytes;
    let x = x0;
    const cells = [];
    st.req.lines.forEach((ln, i) => {
      const bw = Math.max(5, (B(ln) - 2) * scale);
      const inside = st.wifi || i < st.capLines;
      const stroke = inside && !scramble ? "var(--eve)" : "var(--rule)";
      const cell = el("g", { transform: `translate(${x} ${y})` });
      cell.append(
        el("rect", {
          x: 0, y: -13, width: bw, height: 26, rx: 3,
          style: `fill: ${inside && !scramble ? "color-mix(in srgb, var(--eve) 12%, var(--panel))" : "var(--panel)"}; stroke: ${stroke}; stroke-width: 1.4; opacity: ${dim ? 0.55 : 1}`,
        }),
      );
      if (scramble) {
        const nb = Math.max(1, Math.floor(bw / 9));
        for (let k = 0; k < nb; k += 1) {
          const hh = 5 + ((k * 7 + i * 5) % 6) * 1.7;
          cell.append(el("rect", {
            x: 2 + k * 9, y: -hh / 2, width: 5, height: hh, rx: 1,
            style: "fill: var(--gold); opacity: 0.55",
          }));
        }
      } else if (bw / CHARW > 12) {
        const shown = ln.slice(0, Math.floor(bw / CHARW) - 1);
        cell.append(codeRow(shown || "(trống)", 4, 4, { size: 9, fill: inside ? "var(--eve)" : "var(--ink-2)" }));
      }
      cells.push({ node: cell, x, w: bw });
      x += bw + gap;
    });
    return { cells, end: x - gap };
  }

  function chip(label, x, y, tone) {
    const w = 24 + CH(label) * (CODE_SIZE * 0.62);
    const g = el("g", { class: `packet ${tone}`, transform: `translate(${x} ${y})` });
    g.append(
      el("rect", { x: -w / 2, y: -14, width: w, height: 28, rx: 9, style: `stroke: var(--${tone})` }),
      codeRow(label, -w / 2 + 11, 4, { size: 10.5, fill: `var(--${tone})` }),
    );
    layer.fx.appendChild(g);
    return g;
  }

  function ring(x, y, colour) {
    const c = el("circle", { cx: x, cy: y, r: 12, style: `fill: none; stroke: ${colour}; stroke-width: 2` });
    layer.fx.appendChild(c);
    T({ from: 0, to: 1, dur: 460, ease: easeOut, step: (v) => {
      c.setAttribute("r", String(12 + 24 * v));
      c.style.opacity = String(1 - v);
    }, done: () => c.remove() });
  }

  // Bộ đếm đặt ở góc trên phải, nơi không có chữ nào khác.
  function counter(to, fmt, dur) {
    const target = codeRow("", W - 48, 60, { anchor: "end", size: 11.5, fill: "var(--gold)" });
    layer.top.appendChild(target);
    T({ from: 0, to, dur: reducedMotion() ? 0 : dur, ease: easeOut, step: (v) => { target.textContent = fmt(Math.round(v)); } });
    return target;
  }

  function leakCounter(st) {
    counter(st.leakBytes, (v) => `${groupVi(v)} byte lộ · ${st.leakFields.length}/${st.fieldCount} trường`, 700);
  }

  function ariaFor(st) {
    const mode = st.wifi
      ? `Eve ở cùng mạng WiFi nên lấy nguyên văn cả ${st.nLines} dòng`
      : `Eve ở bộ định tuyến trung gian, chỉ giữ ${st.capLines}/${st.nLines} dòng đầu`;
    return [
      `Yêu cầu HTTP chưa mã hóa ${st.reqBytes} byte từ trình duyệt của bạn tới máy chủ ${HOSTNAME}.`,
      `${mode}: ${st.capturedBytes} byte, ${st.leakFields.length} trên ${st.fieldCount} trường lộ, gồm ${st.hotLeak} trường nhạy cảm.`,
      `Cookie phiên ${st.nib} nibip tức ${st.sessionBits} bit, vét cạn ${sciOf(st.tries)} khả năng ước ${st.estTime}.`,
      st.tamperOn ? `Đáp ứng bị chèn thêm ${st.diff.net} byte.` : "Đáp ứng chưa bị sửa.",
    ].join(" ");
  }

  // ---------- bảy cảnh
  function sceneCompose(st, animate) {
    panels();
    const nodes = st.req.lines.map((ln, i) => {
      const node = codeRow(ln || "(dòng trống)", LINE_X, ROW_Y0 + i * PITCH, { fill: "var(--ink)" });
      layer.panel.appendChild(node);
      return node;
    });
    const facts = [
      ["phương thức", METHOD],
      ["số dòng", String(st.nLines)],
      ["byte UTF-8", String(st.reqBytes)],
      ["byte đã mã hoá", "0"],
      ["chữ ký toàn vẹn", "không có"],
      ["nội dung", "bản rõ"],
    ];
    facts.forEach(([k, v], i) => {
      layer.panel.append(
        codeRow(k, RX + 12, ROW_Y0 + i * 19, { size: 10.5, fill: "var(--ink-2)" }),
        codeRow(v, RX + RW - 12, ROW_Y0 + i * 19, { anchor: "end", size: 10.5, fill: "var(--eve)" }),
      );
    });
    const band = drawBand(layer.pipe, st, BAND_Y);
    band.cells.forEach((c) => { c.node.style.opacity = "0.25"; });

    const revealAll = () => {
      nodes.forEach((n) => { n.style.opacity = "1"; });
      band.cells.forEach((c) => { c.node.style.opacity = "1"; });
    };
    if (!animate || reducedMotion()) {
      revealAll();
      counter(st.reqBytes, (v) => `${groupVi(v)} byte`, 500);
    } else {
      nodes.forEach((node, i) => {
        timers.push(setTimeout(() => T({ from: 0, to: 1, dur: 260, step: (v) => { node.style.opacity = String(v); } }), i * 95));
        timers.push(setTimeout(() => T({ from: 0.25, to: 1, dur: 300, step: (v) => { band.cells[i].node.style.opacity = String(v); } }), i * 95));
      });
      timers.push(setTimeout(() => counter(st.reqBytes, (v) => `${groupVi(v)} byte`, 620), 120));
    }
    note(`chuỗi ${st.reqBytes} byte đang nằm nguyên trong trình duyệt: ${st.nLines} dòng văn bản thuần, chưa một lớp nào che`, { sub: "kéo thanh cookie phiên để thấy dòng Cookie dài ra, số byte đổi theo" });
  }

  function sceneDepart(st, animate) {
    panels();
    st.req.lines.forEach((ln, i) => {
      layer.panel.appendChild(codeRow(ln || "(dòng trống)", LINE_X, ROW_Y0 + i * PITCH, { fill: "var(--ink)" }));
    });
    const tags = [
      ["lớp che đang bật", "không có"],
      ["nội dung trên dây", "bản rõ"],
      ["byte ra khỏi máy", String(st.reqBytes)],
      ["dòng đi đầu tiên", "1"],
      ["nhãn dán trên gói", "không có gì che"],
    ];
    tags.forEach(([k, v], i) => {
      layer.panel.append(
        codeRow(k, RX + 12, ROW_Y0 + i * 21, { size: 10.5, fill: "var(--ink-2)" }),
        codeRow(v, RX + RW - 12, ROW_Y0 + i * 21, { anchor: "end", size: 10.5, fill: i === 4 ? "var(--eve)" : "var(--ink)" }),
      );
    });
    layer.eve.style.opacity = "0.35";
    const band = drawBand(layer.pipe, st, BAND_Y);
    const g = chip(`HTTP · ${st.reqBytes} byte`, FL_A, LANE_UP, "alice");

    const finish = () => {
      g.setAttribute("transform", `translate(${FL_B} ${LANE_UP})`);
      g.style.opacity = "1";
      band.cells.forEach((c) => c.node.style.opacity = "1");
    };
    if (!animate || reducedMotion()) {
      finish();
    } else {
      band.cells.forEach((c, i) => {
        timers.push(setTimeout(() => T({ from: 0.35, to: 1, dur: 300, step: (v) => { c.node.style.opacity = String(v); } }), i * 90));
      });
      T({
        from: FL_A, to: FL_B, dur: 880, ease: easeInOut,
        step: (v) => g.setAttribute("transform", `translate(${v} ${LANE_UP})`),
      });
    }
    note(`gói ${st.reqBytes} byte rời máy Alice; ${st.nLines} ô trong ống dẫn vẽ theo đúng tỉ lệ số byte thật`, { sub: "nhãn gói ghi thẳng: không có gì che — tiêu đề không có từ nào nói là đã mã hoá" });
  }

  function sceneTap(st, animate) {
    panels();
    st.req.lines.forEach((ln, i) => {
      const inside = st.wifi || i < st.capLines;
      layer.panel.append(
        el("rect", {
          x: LINE_X - 6, y: ROW_Y0 + i * PITCH - 13, width: Math.max(28, CH(ln || "(dòng trống)") * CHARW + 10), height: 18, rx: 3,
          style: `fill: none; stroke: ${inside ? "var(--eve)" : "var(--rule)"}; stroke-width: 1.3`,
        }),
        codeRow(ln || "(dòng trống)", LINE_X, ROW_Y0 + i * PITCH, { fill: inside ? "var(--eve)" : "var(--ink)" }),
      );
    });
    layer.panel.append(codeRow(`Eve giữ ${st.capturedBytes} byte, chép nguyên văn:`, RX + 12, ROW_Y0, { size: 10.5, fill: "var(--eve)" }));
    const copyRows = st.leakFields.map((f, i) => {
      const shown = f.token.length > 34 ? `${f.token.slice(0, 33)}…` : f.token;
      const node = codeRow(shown, RX + 12, ROW_Y0 + 22 + i * 19, { size: 9.5, fill: "var(--eve)" });
      layer.panel.append(node, codeRow(`${B(f.token)}b`, RX + RW - 12, ROW_Y0 + 22 + i * 19, { anchor: "end", size: 9.5, fill: "var(--ink-2)" }));
      return node;
    });
    layer.eve.style.opacity = "1";
    drawBand(layer.pipe, st, BAND_Y);

    const up = chip(`bản gốc ${st.reqBytes} byte`, FL_A, LANE_UP, "alice");
    const copy = chip(`bản sao ${st.capturedBytes} byte`, FL_A, LANE_DOWN, "eve");
    const endCopy = EVE.x;
    if (!animate || reducedMotion()) {
      up.setAttribute("transform", `translate(${FL_B} ${LANE_UP})`);
      copy.setAttribute("transform", `translate(${endCopy} ${LANE_DOWN})`);
    } else {
      copy.style.opacity = "0";
      T({
        from: FL_A, to: FL_B, dur: 820, ease: easeInOut,
        step: (v) => up.setAttribute("transform", `translate(${v} ${LANE_UP})`),
        done: () => { fade(up, { from: 1, to: 0, dur: 260 }); timers.push(setTimeout(() => up.remove(), 400)); },
      });
      timers.push(setTimeout(() => {
        copy.style.opacity = "1";
        T({
          from: FL_A, to: endCopy, dur: 700, ease: easeOut,
          step: (v) => copy.setAttribute("transform", `translate(${v} ${LANE_DOWN})`),
          done: () => {
            ring(EVE.x, LANE_DOWN, "var(--eve)");
            copyRows.forEach((node, i) => {
              timers.push(setTimeout(() => T({ from: 0, to: 1, dur: 240, step: (v) => { node.style.opacity = String(v); } }), i * 90));
            });
          },
        });
      }, 300));
    }
    note(st.wifi
      ? `cùng mạng WiFi: bản sao ${st.capturedBytes} byte chép đúng nguyên văn ${st.nLines} dòng, gói gốc vẫn tới máy chủ`
      : `bộ định tuyến trung gian: chỉ ${st.capLines}/${st.nLines} dòng nằm trong dải bị chặn (${st.capturedBytes} byte), phần còn lại đi qua`, { warn: st.wifi, sub: "hai bản chạy hai làn khác nhau, bản sao đậu lại ở Eve còn bản gốc đậu ở máy chủ" });
  }

  function sceneTable(st, animate) {
    const colLabel = LINE_X;
    const colBytes = LINE_X + 268;
    const colSee = LX + LW - 12;
    boxRect(layer.panel, LX, PANEL_TOP, LW, PANEL_H, "var(--rule)");
    boxRect(layer.panel, RX, PANEL_TOP, RW, PANEL_H, "var(--rule)");
    layer.panel.append(
      codeRow("trường lộ trong yêu cầu", colLabel, 106, { size: 11, fill: "var(--ink)" }),
      codeRow("suy ra từ đâu", RX + 12, 106, { size: 11, fill: "var(--ink)" }),
    );
    st.req.fields.forEach((f, i) => {
      const y = 132 + i * 21;
      const inside = f.line < st.capLines;
      layer.panel.append(
        el("rect", { x: LINE_X - 8, y: y - 14, width: LW - 24, height: 19, rx: 4, style: `fill: none; stroke: ${inside ? "var(--eve)" : "var(--rule)"}; stroke-width: ${inside ? 1.8 : 1}` }),
        codeRow(f.label, colLabel, y, { size: 10.5, fill: inside ? "var(--eve)" : "var(--ink-2)" }),
        codeRow(`${B(f.token)} byte`, colBytes, y, { anchor: "end", size: 10.5, fill: inside ? "var(--eve)" : "var(--ink-2)" }),
        codeRow(inside ? "lộ" : "an toàn", colSee, y, { anchor: "end", size: 10.5, fill: inside ? "var(--eve)" : "var(--gold)" }),
      );
    });
    const why = [
      ["dòng Eve chặn", String(st.capLines)],
      ["byte trong dải", String(st.capturedBytes)],
      ["trường lộ", String(st.leakFields.length)],
      ["trường nhạy cảm", `${st.hotLeak}/${st.hotTotal}`],
      ["đường dẫn", `${st.pathBytes} byte`],
      ["vị trí kẻ nghe", st.wifi ? "cùng WiFi" : "bộ định tuyến"],
    ];
    why.forEach(([k, v], i) => {
      layer.panel.append(
        codeRow(k, RX + 12, 132 + i * 21, { size: 10.5, fill: "var(--ink-2)" }),
        codeRow(v, RX + RW - 12, 132 + i * 21, { anchor: "end", size: 10.5, fill: i < 4 ? "var(--eve)" : "var(--ink)" }),
      );
    });
    layer.eve.style.opacity = "1";
    drawBand(layer.pipe, st, BAND_Y);

    const last = 132 + (st.req.fields.length - 1) * 21;
    const sweep = el("line", { x1: LINE_X - 10, y1: 118, x2: LX + LW - 14, y2: 118, style: "stroke: var(--gold); stroke-width: 1.8" });
    layer.fx.appendChild(sweep);
    if (animate && !reducedMotion()) {
      T({ from: 118, to: last, dur: SCAN_MS, ease: easeInOut, step: (v) => {
        sweep.setAttribute("y1", String(v));
        sweep.setAttribute("y2", String(v));
        sweep.style.opacity = String(1 - ((v - 118) / Math.max(1, last - 118)) * 0.65);
      }, done: () => { sweep.remove(); } });
      leakCounter(st);
    } else {
      sweep.remove();
      leakCounter(st);
    }
    note(`quét hết ${st.reqBytes} byte: ${st.leakFields.length}/${st.fieldCount} trường lộ, ${st.leakBytes} byte, trong đó ${st.hotLeak} trường nhạy cảm`, { sub: "kéo thanh N dòng đầu để thấy số ô đỏ đổi theo vị trí kẻ nghe" });
  }

  function sceneReplay(st, animate) {
    panels();
    const forged = [`POST ${PATH} ${VER}`, `Host: ${HOSTNAME}`, `Cookie: ${st.req.cookie}`, "(không kèm mật khẩu)"];
    forged.forEach((ln, i) => {
      const hot = i === 2;
      layer.panel.append(
        el("rect", { x: LINE_X - 6, y: ROW_Y0 + i * PITCH - 13, width: Math.max(28, CH(ln) * CHARW + 10), height: 18, rx: 3, style: `fill: none; stroke: ${hot ? "var(--eve)" : "var(--rule)"}; stroke-width: 1.4` }),
        codeRow(ln, LINE_X, ROW_Y0 + i * PITCH, { fill: hot ? "var(--eve)" : "var(--ink-2)" }),
      );
    });
    layer.panel.append(
      codeRow(`mượn lại đúng ${st.cookieBytes} byte sid`, LINE_X, ROW_Y0 + 4 * PITCH + 8, { size: 10.5, fill: "var(--ink-2)" }),
      codeRow(`không cần ${st.passBytes} byte mật khẩu`, LINE_X, ROW_Y0 + 5 * PITCH + 8, { size: 10.5, fill: "var(--eve)" }),
      codeRow(`${groupVi(st.sessions)} phiên đang sống`, LINE_X, ROW_Y0 + 6 * PITCH + 8, { size: 10.5, fill: "var(--eve)" }),
    );
    const badge = el("g", { transform: `translate(${RX + RW / 2} ${ROW_Y0 + 40})` });
    badge.append(
      el("circle", { cx: 0, cy: 0, r: 26, style: "fill: color-mix(in srgb, var(--gold) 16%, var(--panel)); stroke: var(--gold); stroke-width: 2.4" }),
      el("path", { d: "M-11 1 l8 9 l14 -17", style: "fill: none; stroke: var(--gold); stroke-width: 3; stroke-linecap: round" }),
      codeRow("máy chủ đã gật đầu", 0, 46, { anchor: "middle", size: 10.5, fill: "var(--gold)" }),
      codeRow(`danh tính: ${LOGIN}`, 0, 64, { anchor: "middle", size: 10, fill: "var(--ink-2)" }),
    );
    layer.panel.appendChild(badge);
    layer.eve.style.opacity = "1";
    drawBand(layer.pipe, st, BAND_Y);

    const g = chip(`mượn sid · ${st.cookieBytes} byte`, FL_A, LANE_DOWN, "eve");
    if (!animate || reducedMotion()) {
      g.setAttribute("transform", `translate(${FL_B} ${LANE_DOWN})`);
      badge.style.opacity = "1";
    } else {
      badge.style.opacity = "0.18";
      T({
        from: FL_A, to: FL_B, dur: 840, ease: easeInOut,
        step: (v) => g.setAttribute("transform", `translate(${v} ${LANE_DOWN})`),
        done: () => {
          ring(DST.x + DST.w / 2, LANE_DOWN, "var(--gold)");
          T({ from: 0.18, to: 1, dur: 420, ease: easeOut, step: (v) => { badge.style.opacity = String(v); } });
          timers.push(setTimeout(() => { fade(g, { from: 1, to: 0, dur: 260 }); timers.push(setTimeout(() => g.remove(), 400)); }, 260));
        },
      });
    }
    note(`Eve gửi lại ${st.leakBytes} byte cô ta nhặt ở bước trước — phiên mở mà không một byte mật khẩu nào đi qua`, { warn: true, sub: `${st.nib} nibip = ${st.sessionBits} bit · ${groupVi(st.sessions)} phiên đang nghe được` });
  }

  function sceneEdit(st, animate) {
    panels();
    const orig = wrapWords(st.pageOrig, 66);
    const nw = wrapWords(st.pageNew, 48);
    orig.forEach((ln, i) => layer.panel.appendChild(codeRow(ln, LINE_X, ROW_Y0 + i * 21 + 10, { size: 10, fill: "var(--ink-2)" })));
    layer.panel.append(
      codeRow(`đáp ứng gốc: ${groupVi(st.diff.origBytes)} byte`, LINE_X, ROW_Y0 + orig.length * 21 + 22, { size: 10.5, fill: "var(--ink)" }),
      codeRow(`phần bị cắt: ${st.diff.goneBytes} byte`, LINE_X, ROW_Y0 + orig.length * 21 + 42, { size: 10.5, fill: st.tamperOn ? "var(--eve)" : "var(--ink-2)" }),
    );
    nw.forEach((ln, i) => {
      const fake = st.tamperOn && (ln.includes("khung-gia") || ln.includes("khung-toan-gia") || ln.includes("Phải") || ln.includes(AMOUNT_NEW));
      layer.panel.appendChild(codeRow(ln, RX + 12, ROW_Y0 + i * 21 + 10, { size: 9, fill: fake ? "var(--eve)" : "var(--ink-2)" }));
    });
    layer.panel.append(
      codeRow(`tới màn hình: ${groupVi(st.diff.newBytes)} byte`, RX + 12, ROW_Y0 + Math.min(nw.length, 7) * 21 + 12, { size: 10.5, fill: st.tamperOn ? "var(--eve)" : "var(--ink)" }),
      codeRow(`chênh ${st.diff.net >= 0 ? "+" : ""}${st.diff.net} byte`, RX + 12, ROW_Y0 + Math.min(nw.length, 7) * 21 + 32, { size: 10.5, fill: st.tamperOn ? "var(--eve)" : "var(--ink-2)" }),
    );
    layer.eve.style.opacity = "1";
    drawBand(layer.pipe, st, BAND_Y);

    const g = chip(`đáp ứng ${groupVi(st.diff.origBytes)} byte`, FL_B, LANE_DOWN, "bob");
    const inject = el("g", { transform: `translate(${FL_B} ${LANE_DOWN - 32})`, style: "opacity: 0" });
    inject.append(
      el("rect", { x: -80, y: -12, width: 160, height: 24, rx: 6, style: "fill: color-mix(in srgb, var(--eve) 16%, var(--panel)); stroke: var(--eve); stroke-width: 1.6" }),
      codeRow(`khung giả +${st.diff.addedBytes} byte`, 0, 4, { anchor: "middle", size: 9.5, fill: "var(--eve)" }),
    );
    layer.fx.appendChild(inject);
    const place = (x) => {
      g.setAttribute("transform", `translate(${x} ${LANE_DOWN})`);
      inject.setAttribute("transform", `translate(${x - 4} ${LANE_DOWN - 32})`);
    };
    if (!animate || reducedMotion()) {
      place(FL_A);
      inject.style.opacity = st.tamperOn ? "1" : "0";
      if (!st.tamperOn) inject.remove();
      leakCounter(st);
    } else {
      const x0 = FL_B;
      const x1 = FL_A;
      T({ from: x0, to: x1, dur: 860, ease: easeInOut, step: (v) => place(v), done: () => {
        fade(g, { from: 1, to: 0, dur: 240 });
        timers.push(setTimeout(() => g.remove(), 400));
      } });
      if (st.tamperOn) {
        timers.push(setTimeout(() => {
          T({ from: 0, to: 1, dur: 420, ease: easeOut, step: (v) => { inject.style.opacity = String(v); } });
          ring((x0 + x1) / 2, LANE_DOWN - 32, "var(--eve)");
        }, 380));
        timers.push(setTimeout(() => leakCounter(st), 720));
      } else {
        inject.remove();
        leakCounter(st);
      }
    }
    note(st.tamperOn
      ? `đang về trên đường bị cắt ${st.diff.goneBytes} byte rồi chèn ${st.diff.addedBytes} byte: "${AMOUNT_OLD}" thành "${AMOUNT_NEW}" kèm một khối thanh toán giả`
      : `đáp ứng ${groupVi(st.diff.origBytes)} byte về tới nơi nguyên vẹn vì chưa bật "sửa nội dung đang về"`, { warn: st.tamperOn, sub: `hai cột chữ dài ${st.diff.newBytes} byte, không có dấu nào để so — toàn vẹn vỡ mà im lặng` });
  }

  function sceneHttps(st, animate) {
    panels();
    st.redirectLines.forEach((ln, i) => {
      const cleartext = i !== 2;
      layer.panel.append(
        el("rect", { x: LINE_X - 6, y: ROW_Y0 + i * PITCH - 13, width: Math.max(28, CH(ln) * CHARW + 10), height: 18, rx: 3, style: `fill: none; stroke: ${cleartext ? "var(--eve)" : "var(--rule)"}; stroke-width: 1.4` }),
        codeRow(ln, LINE_X, ROW_Y0 + i * PITCH, { fill: cleartext ? "var(--eve)" : "var(--ink-2)" }),
      );
    });
    layer.panel.append(
      codeRow(`${st.redirectBytes} byte rõ đi trước khi lớp mã hoá bật`, LINE_X, ROW_Y0 + 4 * PITCH + 8, { size: 10.5, fill: "var(--ink-2)" }),
      codeRow(`tên miền ${HOSTNAME} lộ: ${B(HOSTNAME)} byte`, LINE_X, ROW_Y0 + 5 * PITCH + 8, { size: 10.5, fill: "var(--eve)" }),
      codeRow(`đường dẫn ${PATH} được che từ đây`, LINE_X, ROW_Y0 + 6 * PITCH + 8, { size: 10.5, fill: "var(--gold)" }),
    );
    const facts = [
      ["byte vẫn là", String(st.reqBytes)],
      ["khối mã hoá", `${st.blocks} × ${BLOCK}`],
      ["byte đệm", String(st.padBytes)],
      ["dòng đọc được", "0"],
      ["bits phiên", String(st.sessionBits)],
      ["phép thử sid", sciOf(st.tries)],
    ];
    facts.forEach(([k, v], i) => {
      layer.panel.append(
        codeRow(k, RX + 12, ROW_Y0 + i * 21, { size: 10.5, fill: "var(--ink-2)" }),
        codeRow(v, RX + RW - 12, ROW_Y0 + i * 21, { anchor: "end", size: 10.5, fill: i === 3 || i === 4 ? "var(--gold)" : "var(--ink)" }),
      );
    });
    layer.eve.style.opacity = "1";
    drawBand(layer.pipe, st, BAND_Y, { dim: true });
    layer.pipe.append(
      codeRow("bản rõ HTTP", BAND_X + BAND_W, BAND_Y + 30, { anchor: "end", size: 10, fill: "var(--eve)" }),
      codeRow("khối HTTPS", BAND_X + BAND_W, LANE_UP + 26, { anchor: "end", size: 10, fill: "var(--gold)" }),
    );
    const enc = el("g", {});
    drawBand(enc, st, LANE_UP, { scramble: true });
    layer.pipe.appendChild(enc);
    enc.childNodes.forEach((cell, i) => {
      if (!animate || reducedMotion()) { cell.style.opacity = "1"; return; }
      cell.style.opacity = "0";
      timers.push(setTimeout(() => T({ from: 0, to: 1, dur: 340, step: (v) => { cell.style.opacity = String(v); } }), 140 + i * 78));
    });
    note(`HTTPS: vẫn ${st.reqBytes} byte ấy nhưng ${st.blocks} khối, Eve giữ ${groupVi(st.capturedBytes)} byte vô nghĩa, ${st.padBytes} byte thừa do làm tròn khối`, { sub: `cái giá thật: một lần đổi hướng ${st.redirectBytes} byte và tên miền vẫn rõ ngay trước đó` });
  }

  const SCENES = [sceneCompose, sceneDepart, sceneTap, sceneTable, sceneReplay, sceneEdit, sceneHttps];

  function render(animate = true) {
    flush();
    clear(layer.panel);
    clear(layer.top);
    clear(layer.pipe);
    clear(layer.fx);
    clear(layer.note);
    const st = stateOf(s);
    layer.top.append(codeRow(SCENE_NAMES[step] || "", 48, 60, { size: 11.5, fill: "var(--ink-2)" }));
    stage.setAttribute("aria-label", ariaFor(st));
    (SCENES[step] || sceneCompose)(st, animate);
    if (bruteNote) note(bruteNote.msg, { warn: true, sub: bruteNote.sub });
    return st;
  }

  function telemetry() {
    const st = stateOf(s);
    return [
      { k: "byte yêu cầu (UTF-8)", v: groupVi(st.reqBytes), tone: "" },
      { k: "dải Eve giữ", v: `${st.capLines}/${st.nLines} dòng · ${groupVi(st.capturedBytes)} byte`, tone: st.capturedBytes ? "bad" : "ok" },
      { k: "tổng byte lộ mỗi phiên", v: groupVi(st.leakBytes), tone: st.leakBytes ? "bad" : "ok" },
      { k: "số trường lộ", v: `${st.leakFields.length}/${st.fieldCount} (${st.hotLeak} nhạy cảm)`, tone: st.hotLeak ? "bad" : "ok" },
      { k: "bits phiên = 4 · hex", v: st.sessionBits, tone: "" },
      { k: "số phép thử (16^hex)", v: sciOf(st.tries), tone: "" },
      { k: "giây ước lượng", v: st.estTime, tone: "" },
      { k: `phiên bị nghe/${LISTEN_WINDOW / 60} phút`, v: groupVi(st.sessions), tone: st.sessions > 1000 ? "bad" : "" },
      { k: "đáp ứng sau sửa", v: st.tamperOn ? `${groupVi(st.diff.origBytes)} → ${groupVi(st.diff.newBytes)} (${st.diff.net >= 0 ? "+" : ""}${st.diff.net} byte)` : "nguyên vẹn", tone: st.tamperOn ? "bad" : "ok" },
      { k: "khối mã hoá khi bật HTTPS", v: `${st.blocks} × ${BLOCK} byte (+${st.padBytes} đệm)`, tone: "" },
      { k: "kiểm tra bits ≡ 4·hex", v: st.bitsCheck ? "khớp" : "LỖI MÔ HÌNH", tone: st.bitsCheck ? "ok" : "bad" },
    ];
  }

  function brute() {
    const st = stateOf(s);
    const t0 = performance.now();
    let tries = 0n;
    let found = null;
    for (let k = 0n; k < BigInt(BRUTE_CAP); k += 1n) {
      tries = k + 1n;
      if (k.toString(16).padStart(st.nib, "0") === st.req.sid) { found = k; break; }
    }
    const ms = Math.max(1, Math.round(performance.now() - t0));
    const pct = 100 * Number(tries) / Number(st.tries);
    const pctTxt = pct < 0.001 ? "0,0000001" : pct.toFixed(3).replace(".", ",");
    const msg = found === null
      ? `Đã thử thật ${groupVi(tries)} giá trị sid trong ${ms} ms — bằng ${pctTxt}% không gian ${sciOf(st.tries)} khả năng. Với ${st.nib} nibip, chuyện dò hết nằm ngoài tầm một đời máy.`
      : `Qua ${groupVi(tries)} phép thử thì trúng: sid = ${found.toString(16).padStart(st.nib, "0")} — đúng bản đang chạy trên đường truyền. ${st.nib} nibip tức ${st.sessionBits} bit thì ngắn tới mức đếm hết được.`;
    const sub = `giả định ${groupVi(Math.round(RATE))} phép/giây · ${sciOf(st.tries)} khả năng · vét cạn ước ${st.estTime} · ${groupVi(st.sessions)} phiên bị nghe trong ${LISTEN_WINDOW / 60} phút`;
    bruteNote = { msg, sub };
    note(msg, { warn: true, sub });
    return { found: found !== null, tries: N(tries), ms };
  }

  build();
  render(false);

  return {
    setStep(i, { animate = true } = {}) {
      step = Math.max(0, Math.min(steps.length - 1, i));
      bruteNote = null;
      render(animate);
    },
    setParams(patch) {
      s = { ...s, ...patch };
      bruteNote = null;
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
