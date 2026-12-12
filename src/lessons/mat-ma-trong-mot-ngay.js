// Bài: Mật mã nằm đâu trong một ngày của bạn (chương 01).
// Mô hình sinh số: tám mốc khai báo trong MOC, mỗi mốc tự khai giờ (`gi`), nhóm điều khiển
// (`nhom`) và tập cơ chế (`coChe`, chỉ dùng bốn chữ bí mật / toàn vẹn / xác thực / không phủ
// nhận). Vị trí trên trục, tổng số phiên, số lần bắt tay khóa, số mục tiêu đạt hay bỏ trống,
// danh sách mốc lộ bản rõ — tất cả dẫn xuất từ MOC + trạng thái điều khiển trong stateOf().
// Không có kết quả gõ tay: đổi điều khiển là hình đổi và từng con số đổi theo.

import { el, text, tween, fade, clear, easeOut, easeInOut, reducedMotion } from "../lib/stage.js";

const W = 960;
const H = 700;

// ---- hình học bản vẽ ----------------------------------------------------------------
const AX0 = 88;                  // đầu trái của trục thời gian
const AX1 = 872;                 // đầu phải
const T0 = 6;                    // giờ mở đầu thước
const T1 = 23;                   // giờ khép lại thước
const AXIS_Y = 330;              // sợi dây của một ngày
const HALO_R = 21;               // vòng nối dây quanh một mốc
const CAP_Y = 46;                // dòng tiêu đề nhỏ trên hình
const HINT_Y = 68;               // dòng giải thích nhãn
const SUM_Y = 90;                // dòng số liệu sống, đổi theo điều khiển
const GOAL_Y = 118;              // bốn ô mục tiêu
const ROW_T = { far: 190, near: 246 }; // dòng giờ của nhãn: hai tầng so le
const LOCK_Y = 470;              // tâm cụm khóa của mỗi nhóm
const NOTE_Y = 600;              // dòng chú ý đáy sân khấu
const SO_GIO_NGAY = 24;          // hằng số: một ngày dài bao nhiêu giờ

// ---- bảng thuật ngữ: bốn điều muốn giữ ----------------------------------------------
const MUC_TIEU = [
  { k: "bi-mat", label: "bí mật" },
  { k: "toan-ven", label: "toàn vẹn" },
  { k: "xac-thuc", label: "xác thực" },
  { k: "khong-phu-nhan", label: "không phủ nhận" },
];

// Ba nhóm = ba công tắc. Màu lấy đúng token đã phát hành.
const NHOM = [
  { k: "diLai", label: "đi lại", colour: "var(--alice)" },
  { k: "tienBac", label: "tiền bạc", colour: "var(--bob)" },
  { k: "phanMem", label: "phần mềm", colour: "var(--focus)" },
];

// ---- dữ liệu: tám việc làm hôm nay ---------------------------------------------------
// `coChe` luôn lấy từ bốn chữ ở MUC_TIEU. `matKhiKhongCo` là thứ mất đi khi bỏ cơ chế đó
// khỏi mô hình — lời giảng đọc thẳng ra đây thay vì viết lại lần thứ hai.
const MOC = [
  {
    id: "van-tay", nhom: "diLai", gi: "06:15", thuc: "mở khóa điện thoại bằng vân tay", ngan: "vân tay",
    coChe: ["bi-mat", "xac-thuc"],
    matKhiKhongCo: "ai cầm máy cũng đọc được ảnh, tin nhắn và ví, kể cả khi màn hình đang khóa",
  },
  {
    id: "wifi-san-bay", nhom: "diLai", gi: "09:40", thuc: "vào WiFi sân bay", ngan: "WiFi sân bay",
    coChe: ["bi-mat", "toan-ven"],
    matKhiKhongCo: "mọi gói tin đi qua điểm phát sóng đều mở toang, người ngồi cạnh đọc được cả mật khẩu",
  },
  {
    id: "nhan-tin", nhom: "diLai", gi: "11:50", thuc: "nhắn tin cho người nhà", ngan: "nhắn tin",
    coChe: ["bi-mat", "toan-ven", "xac-thuc"],
    matKhiKhongCo: "tin nhắn nằm lộ trên máy chủ trung gian và bị sửa đi mà đầu nhận không hay",
  },
  {
    id: "chuyen-khoan", nhom: "tienBac", gi: "13:40", thuc: "chuyển khoản ngân hàng", ngan: "chuyển khoản",
    coChe: ["bi-mat", "toan-ven", "xac-thuc", "khong-phu-nhan"],
    matKhiKhongCo: "lệnh chi vẫn đứng tên bạn nhưng không còn chứng cứ buộc bạn nhận mình đã ký",
  },
  {
    id: "ky-so", nhom: "tienBac", gi: "16:40", thuc: "ký số trên hóa đơn điện tử", ngan: "ký số",
    coChe: ["xac-thuc", "toan-ven", "khong-phu-nhan"],
    matKhiKhongCo: "dấu triện chứng nhận người ký nhưng không hề gói kín nội dung hóa đơn",
  },
  {
    id: "cap-nhat", nhom: "phanMem", gi: "18:50", thuc: "cập nhật ứng dụng", ngan: "cập nhật",
    coChe: ["toan-ven", "xac-thuc"],
    matKhiKhongCo: "một bản cài đặt đã bị chèn mã độc vẫn vào được máy vì không ai kiểm dấu của nhà sản xuất",
  },
  {
    id: "ma-qr", nhom: "tienBac", gi: "20:40", thuc: "quét mã QR thanh toán", ngan: "mã QR",
    coChe: ["bi-mat", "toan-ven", "xac-thuc"],
    matKhiKhongCo: "tấm mã QR dán đè lên mã thật, tiền đi tới túi người khác mà không ai phát hiện",
  },
  {
    id: "http", nhom: "phanMem", gi: "22:30", thuc: "một trang HTTP không có ổ khóa", ngan: "HTTP",
    coChe: [],
    matKhiKhongCo: "toàn bộ những gì bạn gõ hiện nguyên văn trên mọi thiết bị trung gian",
  },
];

const N = (v) => Number(v);
const clampInt = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(v) || lo)));
const nhomCua = (id) => MOC.find((n) => n.id === id);
const labelCua = (k) => (MUC_TIEU.find((g) => g.k === k) || {}).label || k;

// Giờ "HH:MM" -> số thập phân -> vị trí trên trục. Toạ độ mốc do dữ liệu sinh, không gõ tay.
const gioCua = (gi) => Number(gi.slice(0, 2)) + Number(gi.slice(3, 5)) / 60;
const xCua = (gi) => AX0 + ((gioCua(gi) - T0) / (T1 - T0)) * (AX1 - AX0);

const GEO = MOC.map((n) => ({ x: xCua(n.gi) }));

// Tâm chiếc khóa của một nhóm = trung bình vị trí các mốc thuộc nhóm đó, cũng suy ra từ dữ liệu.
const KHOA_X = {};
for (const g of NHOM) {
  const xs = MOC.filter((n) => n.nhom === g.k).map((n) => GEO[MOC.indexOf(n)].x);
  KHOA_X[g.k] = xs.reduce((a, b) => a + b, 0) / xs.length;
}
const MAU_CUA = NHOM.reduce((o, g) => ({ ...o, [g.k]: g.colour }), {});
// Eve ngồi ở kẽ hở rộng nhất giữa hai mốc quanh tâm trục.
const EVE_X = (GEO[3].x + GEO[4].x) / 2;

// ---- mô hình --------------------------------------------------------------------------
// evaluate(s, strip) dựng một kịch bản: strip = true là cắt mọi cơ chế khỏi cùng một ngày.
function evaluate(s, strip) {
  const phien = clampInt(s.phien, 1, 40);
  const rows = MOC.map((n, i) => {
    const bat = Boolean(s[n.nhom]);
    const che = bat && !strip ? n.coChe.slice() : [];
    const coBiMat = che.indexOf("bi-mat") >= 0;
    return {
      ...n, i, bat, che, coBiMat,
      lo: bat && !coBiMat,
      soPhien: bat ? phien : 0,
      mau: MAU_CUA[n.nhom],
    };
  });
  const bat = rows.filter((r) => r.bat);
  const soMoc = bat.length;
  const soChe = bat.filter((r) => r.che.length > 0).length;
  const soBiMat = bat.filter((r) => r.coBiMat).length;
  const lo = bat.filter((r) => r.lo);
  const dat = MUC_TIEU.filter((g) => bat.some((r) => r.che.indexOf(g.k) >= 0));
  const boTrong = MUC_TIEU.filter((g) => dat.indexOf(g) < 0);
  const nhom = NHOM.map((g) => {
    const ds = rows.filter((r) => r.nhom === g.k);
    const on = Boolean(s[g.k]);
    return {
      ...g,
      bat: on,
      so: on ? ds.length : 0,
      phien: phien * (on ? ds.length : 0),
      handshake: phien * ds.filter((r) => r.bat && r.coBiMat).length,
    };
  });
  const dem = (k) => rows.filter((r) => r.che.indexOf(k) >= 0).length;
  return {
    phien, rows, bat, soMoc, soChe, soBiMat, lo,
    dat: dat.map((g) => g.k),
    boTrong: boTrong.map((g) => g.k),
    tongPhien: phien * soMoc,
    handshake: phien * soBiMat,
    phienLo: phien * lo.length,
    dem,
    nhom,
  };
}

function stateOf(s) {
  const strip = Boolean(s.den);
  const now = evaluate(s, strip);
  const co = evaluate(s, false);
  return {
    ...now,
    den: strip,
    tongMoc: MOC.length,
    soNhom: NHOM.length,
    soMucTieu: MUC_TIEU.length,
    dau: MOC[0],
    cuoi: MOC[MOC.length - 1],
    wifi: nhomCua("wifi-san-bay"),
    loCoChe: now.lo.filter((r) => r.che.length > 0).length,
    co,
    khong: evaluate(s, true),
    nhatQuan: now.handshake <= now.tongPhien
      && now.dat.length + now.boTrong.length === MUC_TIEU.length
      && now.phienLo <= now.tongPhien,
  };
}

export const meta = {
  id: "mat-ma-trong-mot-ngay",
  chapter: 1,
  title: "Mật mã nằm đâu trong một ngày của bạn",
  sub: "Việc nào trong ngày hôm nay được mật mã giữ hộ, việc nào đang đi trần trước kẻ nghe",
};

export const initialState = { diLai: true, tienBac: true, phanMem: true, phien: 12, den: false };

export function controls(s) {
  return [
    { type: "toggle", id: "diLai", label: "Nhóm đi lại: vân tay, WiFi sân bay, nhắn tin", value: Boolean(s.diLai) },
    { type: "toggle", id: "tienBac", label: "Nhóm tiền bạc: chuyển khoản, ký số, mã QR", value: Boolean(s.tienBac) },
    { type: "toggle", id: "phanMem", label: "Nhóm phần mềm: cập nhật ứng dụng, trang HTTP", value: Boolean(s.phanMem) },
    {
      type: "range", id: "phien", label: "Số phiên kết nối mỗi ngày cho một mốc",
      min: 1, max: 40, step: 1, value: clampInt(s.phien, 1, 40), fmt: (v) => `${clampInt(v, 1, 40)} phiên`,
    },
    // main.js chỉ nối đúng một nút bấm vào engine.brute(); brute() ở đây dựng "ngày không mật mã".
    { type: "button", id: "brute", label: "Xem một ngày không có mật mã" },
  ];
}

export const steps = [
  {
    id: "truc",
    kicker: "Toàn cảnh",
    title: "Một ngày trên một sợi dây",
    body: (st) =>
      `Ngày của các bạn mở màn lúc ${st.dau.gi} bằng ${st.dau.thuc} và khép lại lúc ${st.cuoi.gi} với ${st.cuoi.thuc.toLowerCase()}; giữa hai đầu ấy là ${st.tongMoc - 2} việc nữa. Cả ${st.tongMoc} đều đi qua những đoạn dây mà các bạn không kiểm soát được lấy một mét nào. Gói sáng chạy dọc trục để nói đúng điều đó: mật mã không nằm ở một màn hình cài đặt nào đó, nó là lớp lót bên trong ${st.co.soChe} trong ${st.tongMoc} việc vừa kể.`,
  },
  {
    id: "bon-muc-tieu",
    kicker: "Bốn điều muốn giữ",
    title: "Mỗi việc chỉ gánh được vài điều",
    body: (st) => {
      const dems = MUC_TIEU.map((g) => ({ label: g.label, n: st.dem(g.k) }));
      const mong = dems.reduce((a, b) => (b.n < a.n ? b : a), dems[0]);
      return `${st.soMucTieu} ô nhãn trên hình là toàn bộ những gì ta cố giữ, và mỗi ô ghi số mốc đang gánh cho nó: ${dems.map((d) => `${d.label} ${d.n}`).join(", ")}. Với ${st.soMoc} mốc đang bật, ${st.dat.length}/${st.soMucTieu} mục tiêu có người giữ, ${st.boTrong.length} mục tiêu bỏ trống. Mỏng nhất là ${mong.label} với ${mong.n} mốc, và ${st.lo.length} mốc đang bật vẫn để lộ bản rõ (${st.lo.map((r) => r.ngan).join(", ") || "không có"}).`;
    },
  },
  {
    id: "ba-nhom",
    kicker: "Ba nhóm",
    title: "Bật một nhóm, dây nối tới một chiếc khóa",
    body: (st) =>
      `${st.soNhom} công tắc gom ${st.tongMoc} mốc thành ${st.soNhom} nhóm việc. Khi một nhóm bật, từng mốc của nó nối dây xuống một chiếc khóa và chiếc khóa ấy ghi đúng những gì nhóm đó đang chạy: ${st.nhom.map((g) => `${g.label} ${g.so} mốc, ${g.phien} phiên`).join(" · ")}. Tắt một nhóm thì dây đứt, khóa mở và ${st.soMucTieu} ô mục tiêu tụt số ngay${st.boTrong.length ? `: đang trống ${st.boTrong.map(labelCua).join(", ")}` : ""}. Kéo thanh "số phiên" để thấy mọi con số khác lớn theo, chỉ một thứ không đổi: bao nhiêu mốc đang bật thì vẫn là bấy nhiêu mốc.`,
  },
  {
    id: "eve",
    kicker: "Nghe trộm",
    title: "Eve ngồi giữa trục, ngay chỗ WiFi sân bay",
    body: (st) =>
      `Eve không bẻ khóa; cô ta chỉ ngồi chờ ở đoạn dây hở, và ${st.wifi.thuc.toLowerCase()} là chỗ hở nhất trong ngày. Chấm đỏ giữa trục là cô ta, vòng đỏ khoanh lấy mốc ${st.wifi.gi}, đoạn dây nét đứt giữa hai điểm ấy đang bị đọc lại. ${st.lo.length} mốc bị gạch chéo gửi đi thứ mà ai nghe được cũng hiểu: ở ${st.phien} phiên mỗi mốc thì đó là ${st.phienLo}/${st.tongPhien} phiên lộ bản rõ mỗi ngày. Điều mất ở mốc này là ${st.wifi.matKhiKhongCo}.`,
  },
  {
    id: "bat-tay",
    kicker: "Bắt tay khóa",
    title: "Mỗi phiên đổi một khóa phiên",
    body: (st) =>
      `Mốc có ${labelCua("bi-mat")} không dùng mãi một khóa: trước khi nói, hai đầu phải bắt tay để lập một khóa phiên mới, đúng cơ chế của bài Trao đổi khóa. Hôm nay các bạn bắt tay ${st.handshake} lần, bằng ${st.phien} phiên nhân với ${st.soBiMat} mốc có che bản rõ. Hai chấm chạy ngược chiều trên cùng một sợi dây là hai lượt của một lần bắt tay; ${st.handshake} lần ấy diễn ra âm thầm trước khi các bạn đọc xong câu này.`,
  },
  {
    id: "cho-ho",
    kicker: "Chỗ hở",
    title: "Những việc vẫn đi trần dù đã bật đủ",
    body: (st) => {
      const danh = st.lo.length ? st.lo.map((r) => `${r.ngan} (${r.matKhiKhongCo})`).join("; ") : "không còn mốc nào lộ";
      return `Đang bật ${st.nhom.filter((g) => g.bat).length}/${st.soNhom} nhóm mà vẫn còn ${st.lo.length} mốc bị gạch chéo: ${danh}. ${st.loCoChe} trong số đó không phải tai nạn: dấu triện và bản cập nhật chỉ cần chứng minh được rằng chúng nguyên vẹn và đúng nguồn, nên chúng không gói kín nội dung. Còn ${nhomCua("http").thuc.toLowerCase()} thì đúng như tên gọi — tắt hết công tắc hay bật hết, nó vẫn trần.`;
    },
  },
  {
    id: "hai-cot",
    kicker: "So sánh",
    title: "Một ngày có mật mã và một ngày không",
    body: (st) =>
      `Hai cột dưới cùng dựng từ đúng một mô hình, chỉ khác nhau ở biến "có hay không lớp mật mã". Cột trái: ${st.co.soChe}/${st.co.soMoc} mốc được che, ${st.co.handshake} lần bắt tay, ${st.co.dat.length}/${st.soMucTieu} mục tiêu đạt, ${st.co.phienLo} phiên lộ; cột phải: ${st.khong.soChe}/${st.khong.soMoc} mốc được che, ${st.khong.handshake} lần bắt tay, ${st.khong.dat.length}/${st.soMucTieu} mục tiêu, ${st.khong.phienLo} phiên lộ. Số phiên chạy thì y hệt nhau — ${st.tongPhien} phiên — vì một ngày vẫn dài ${SO_GIO_NGAY} giờ và các bạn vẫn làm đúng ${st.tongMoc} việc; cái duy nhất thay đổi là bao nhiêu trong số đó rơi vào tay người khác. ${st.den ? "Bạn đang đứng ở cột phải: bấm lại nút \"Xem một ngày không có mật mã\" để trả lớp mật mã về chỗ cũ." : "Bấm nút \"Xem một ngày không có mật mã\" để cả hình rơi về cột phải."}`,
  },
];

// ---------------------------------------------------------------- vẽ

// Chữ trong SVG không tự xuống dòng, nên ngắt tay theo từ để mọi nhãn nằm gọn trong khung.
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

// Điểm trên đường cong Bezier bậc ba, để chấm chạy đúng theo sợi dây đã vẽ.
function bez3(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return { x: a * p0.x + b * p1.x + c * p2.x + d * p3.x, y: a * p0.y + b * p1.y + c * p2.y + d * p3.y };
}

export function create(host) {
  const { stage } = host;
  let s = { ...initialState };
  let step = 0;
  let cancels = [];
  // Lời hẹn vẽ cũng phải bị hủy khi vẽ lại: không thì gói của lần trước vẫn rơi xuống,
  // đè lên cảnh mới thành một chấm mồ côi.
  let timers = [];
  const flush = () => {
    for (const c of cancels) c.cancel();
    cancels = [];
    for (const h of timers) clearTimeout(h);
    timers = [];
  };

  const layer = {};
  const tag = [];
  const node = [];
  const wire = [];
  const lock = {};

  const nodePt = (i) => ({ x: GEO[i].x, y: AXIS_Y + HALO_R });
  const lockPt = (k) => ({ x: KHOA_X[k], y: LOCK_Y - 24 });
  const ctl = (i) => {
    const a = nodePt(i);
    const b = lockPt(MOC[i].nhom);
    return [{ x: a.x, y: a.y + 42 }, { x: b.x, y: b.y - 42 }];
  };

  function build() {
    clear(stage);
    stage.setAttribute("viewBox", `0 0 ${W} ${H}`);
    stage.setAttribute("role", "img");

    layer.base = el("g", { class: "l-base" });
    layer.goals = el("g", { class: "l-goals" });
    layer.wires = el("g", { class: "l-wires" });
    layer.locks = el("g", { class: "l-locks" });
    layer.axis = el("g", { class: "l-axis" });
    layer.nodes = el("g", { class: "l-nodes" });
    layer.tags = el("g", { class: "l-tags" });
    layer.eve = el("g", { class: "l-eve" });
    layer.packets = el("g", { class: "l-packets" });
    layer.tour = el("g", { class: "l-tour" });
    layer.compare = el("g", { class: "l-compare" });
    layer.note = el("g", { class: "l-note" });
    stage.append(
      layer.base, layer.goals, layer.wires, layer.locks, layer.axis, layer.nodes,
      layer.tags, layer.eve, layer.packets, layer.tour, layer.compare, layer.note,
    );

    drawBase();
    drawAxis();
    for (let i = 0; i < MOC.length; i += 1) drawNode(i);
    for (let i = 0; i < MOC.length; i += 1) drawWire(i);
    for (const g of NHOM) drawLock(g);
    drawEve();
  }

  function drawBase() {
    layer.base.append(
      text(`một ngày của bạn · ${MOC.length} mốc từ ${MOC[0].gi} đến ${MOC[MOC.length - 1].gi}`, {
        x: W / 2, y: CAP_Y, "text-anchor": "middle", class: "cap big",
      }),
      text(`nhãn dưới mỗi mốc: số phiên · số cơ chế gánh được trên ${MUC_TIEU.length}`, {
        x: W / 2, y: HINT_Y, "text-anchor": "middle", class: "cap",
      }),
    );
    layer.summary = text("", { x: W / 2, y: SUM_Y, "text-anchor": "middle", class: "cap big" });
    layer.base.appendChild(layer.summary);
  }

  function drawAxis() {
    layer.axis.append(el("path", { d: `M${AX0} ${AXIS_Y} H${AX1}`, class: "wire" }));
    for (let h = T0; h <= T1; h += 2) {
      const x = AX0 + ((h - T0) / (T1 - T0)) * (AX1 - AX0);
      layer.axis.append(el("line", { x1: x, y1: AXIS_Y - 5, x2: x, y2: AXIS_Y + 5, class: "tick" }));
    }
    // Đoạn dây đang bị nghe: phủ lên trục từ mốc WiFi tới chỗ Eve ngồi.
    layer.tapBand = el("path", {
      d: `M${GEO[1].x} ${AXIS_Y} H${EVE_X}`,
      style: "fill:none;stroke:var(--eve);stroke-width:2.5;stroke-dasharray:9 6;stroke-linecap:round",
    });
    layer.tapBand.style.opacity = "0";
    layer.axis.appendChild(layer.tapBand);
  }

  function drawNode(i) {
    const n = MOC[i];
    const x = GEO[i].x;
    const far = i % 2 === 1;

    const g = el("g", {});
    const halo = el("circle", {
      cx: x, cy: AXIS_Y, r: HALO_R, style: "fill:none;stroke-width:1.2;stroke-dasharray:4 4",
    });
    const ring = el("circle", { cx: x, cy: AXIS_Y, r: 14, style: "fill:var(--panel);stroke-width:2" });
    const dot = el("circle", { cx: x, cy: AXIS_Y, r: 4, style: "fill:var(--rule)" });
    const cross = el("path", {
      d: `M${x - 7} ${AXIS_Y - 7} l14 14 M${x + 7} ${AXIS_Y - 7} l-14 14`,
      style: "fill:none;stroke:var(--eve);stroke-width:2.4;stroke-linecap:round",
    });
    cross.style.opacity = "0";
    g.append(halo, ring, dot, cross);
    layer.nodes.appendChild(g);
    node[i] = { g, halo, ring, dot, cross, want: "1", wantHalo: "0" };

    const tg = el("g", {});
    const t = el("text", { x, "text-anchor": "middle" });
    const y0 = ROW_T[far ? "far" : "near"];
    t.appendChild(el("tspan", { x, y: y0, class: "cap" }, n.gi));
    let dy = 18;
    let yBot = y0;
    for (const ln of wrapWords(n.ngan, 13)) {
      t.appendChild(el("tspan", { x, dy, class: "cap big" }, ln));
      yBot += dy;
      dy = 16;
    }
    const count = el("tspan", { x, dy, class: "cap" }, "");
    t.appendChild(count);
    yBot += dy;
    tg.appendChild(t);
    if (far) {
      // Dây nối chỉ hạ xuống sau khi đã đi hết khối nhãn, không cắt ngang chữ.
      tg.appendChild(el("line", {
        x1: x, y1: yBot + 10, x2: x, y2: AXIS_Y - HALO_R - 3,
        style: "stroke:var(--rule);stroke-width:1;stroke-dasharray:2 4",
      }));
    }
    layer.tags.appendChild(tg);
    tag[i] = { g: tg, count, want: "1" };
  }

  function drawWire(i) {
    const a = nodePt(i);
    const b = lockPt(MOC[i].nhom);
    const c = ctl(i);
    const p = el("path", {
      d: `M${a.x} ${a.y} C${c[0].x} ${c[0].y} ${c[1].x} ${c[1].y} ${b.x} ${b.y}`,
      style: `fill:none;stroke:${MAU_CUA[MOC[i].nhom]};stroke-width:1.5`,
    });
    p.style.opacity = "0";
    layer.wires.appendChild(p);
    wire[i] = p;
  }

  function drawLock(g) {
    const x = KHOA_X[g.k];
    const grp = el("g", {});
    const shackle = el("path", {
      d: `M${x - 11} ${LOCK_Y - 6} v-10 a11 11 0 0 1 22 0 v10`,
      style: `fill:none;stroke:${g.colour};stroke-width:2.5;stroke-linecap:round`,
    });
    const body = el("rect", {
      x: x - 17, y: LOCK_Y - 7, width: 34, height: 25, rx: 3,
      style: `fill:var(--panel);stroke:${g.colour};stroke-width:2`,
    });
    const teeth = el("path", {
      d: `M${x - 8} ${LOCK_Y + 18} v7 M${x} ${LOCK_Y + 18} v7 M${x + 8} ${LOCK_Y + 18} v7`,
      style: `fill:none;stroke:${g.colour};stroke-width:2;stroke-linecap:round`,
    });
    const hole = el("circle", { cx: x, cy: LOCK_Y + 5, r: 3, style: `fill:${g.colour}` });
    const label = text(`nhóm ${g.label}`, { x, y: LOCK_Y + 48, "text-anchor": "middle", class: "cap big" });
    const c1 = text("", { x, y: LOCK_Y + 66, "text-anchor": "middle", class: "cap" });
    const c2 = text("", { x, y: LOCK_Y + 83, "text-anchor": "middle", class: "cap" });
    grp.append(shackle, body, teeth, hole, label, c1, c2);
    grp.style.opacity = "0";
    layer.locks.appendChild(grp);
    lock[g.k] = { g: grp, shackle, c1, c2 };
  }

  function drawEve() {
    const x = EVE_X;
    const y = AXIS_Y;
    layer.eve.append(
      el("circle", { cx: x, cy: y - 3, r: 13, style: "fill:var(--panel);stroke:var(--eve);stroke-width:2" }),
      el("path", {
        d: `M${x - 20} ${y + 30} C${x - 20} ${y + 11} ${x + 20} ${y + 11} ${x + 20} ${y + 30}`,
        style: "fill:none;stroke:var(--eve);stroke-width:2;stroke-linecap:round;stroke-dasharray:5 3",
      }),
      text("Eve", { x: x - 26, y: y + 38, "text-anchor": "end", class: "name eve" }),
    );
    // Vòng đỏ khoanh lấy mốc WiFi sân bay.
    layer.eveRing = el("circle", {
      cx: GEO[1].x, cy: AXIS_Y, r: HALO_R + 6,
      style: "fill:none;stroke:var(--eve);stroke-width:2.5;stroke-dasharray:7 5",
    });
    layer.eve.appendChild(layer.eveRing);
    layer.eve.style.opacity = "0";
  }

  function note(str, { warn = false, sub = null } = {}) {
    clear(layer.note);
    const lines = wrapWords(str, 92).slice(0, 3);
    const t = el("text", { x: W / 2, y: NOTE_Y, "text-anchor": "middle", class: warn ? "note warn" : "note" });
    lines.forEach((ln, i) => t.appendChild(el("tspan", { x: W / 2, dy: i === 0 ? 0 : 19 }, ln)));
    layer.note.appendChild(t);
    fade(t, { dur: 240 });
    if (sub && lines.length < 3) {
      layer.note.appendChild(
        text(sub, { x: W / 2, y: NOTE_Y + lines.length * 19 + 4, "text-anchor": "middle", class: "note sub" }),
      );
    }
  }

  function noteFor(st) {
    if (st.den) {
      return {
        warn: true,
        text: `Đang vẽ một ngày không có mật mã: ${st.soMoc} mốc vẫn diễn ra, ${st.tongPhien} phiên vẫn chạy, ${st.boTrong.length}/${st.soMucTieu} mục tiêu bỏ trống và ${st.phienLo} phiên lộ hết bản rõ. Bấm lại nút "Xem một ngày không có mật mã" hoặc chạm vào một công tắc nhóm để trả lớp mật mã về chỗ cũ.`,
      };
    }
    if (step === 0) {
      return {
        text: `${st.co.soChe}/${st.tongMoc} mốc có ít nhất một cơ chế mật mã đứng sau; ${st.tongMoc - st.co.soChe} mốc thì không. Bật tắt từng nhóm để xem trục thay đổi theo.`,
      };
    }
    if (step === 1) {
      return {
        text: `Số mốc đang gánh cho từng mục tiêu: ${MUC_TIEU.map((g) => `${g.label} ${st.dem(g.k)}`).join(" · ")}.`,
        sub: st.boTrong.length ? `Đang bỏ trống: ${st.boTrong.map(labelCua).join(", ")}.` : null,
      };
    }
    if (step === 2) {
      const bat = st.nhom.filter((g) => g.bat);
      return {
        text: bat.length
          ? bat.map((g) => `${g.label}: ${g.so} mốc nối dây, ${g.phien} phiên, ${g.handshake} lần bắt tay`).join(" · ")
          : `Không nhóm nào bật: trục đang có ${st.soMoc} mốc và ${st.boTrong.length}/${st.soMucTieu} mục tiêu bỏ trống.`,
      };
    }
    if (step === 3) {
      return {
        warn: st.lo.length > 0,
        text: `Eve ngồi ở tâm trục. Đoạn dây nét đứt chạy từ mốc ${st.wifi.gi} tới chỗ cô ta; ${st.lo.length} mốc gạch chéo cũng lộ bản rõ. Tổng cộng ${st.phienLo}/${st.tongPhien} phiên đọc được mỗi ngày.`,
      };
    }
    if (step === 4) {
      return {
        text: `${st.soBiMat} mốc có che bản rõ × ${st.phien} phiên = ${st.handshake} lần bắt tay khóa, tức ${st.handshake} khóa phiên mới trong một ngày.`,
        sub: "Hai đầu tạo ra khóa phiên ấy thế nào: xem bài \"Trao đổi khóa\".",
      };
    }
    if (step === 5) {
      return {
        warn: st.lo.length > 0,
        text: `Lộ bản rõ: ${st.lo.length ? st.lo.map((r) => `${r.ngan} ${r.gi}`).join(" · ") : "không còn mốc nào"} — ${st.phienLo}/${st.tongPhien} phiên mỗi ngày. ${nhomCua("http").thuc} vẫn ở danh sách này kể cả khi bạn bật cả ${st.soNhom} nhóm.`,
      };
    }
    return {
      text: `Cùng ${st.tongPhien} phiên: bên có mật mã lộ ${st.co.phienLo} phiên, bên không có mật mã lộ ${st.khong.phienLo} phiên; mục tiêu đạt rơi từ ${st.co.dat.length} xuống ${st.khong.dat.length}.`,
    };
  }

  function ariaFor(st) {
    return `Trục thời gian từ ${MOC[0].gi} đến ${MOC[MOC.length - 1].gi} với ${st.tongMoc} mốc; đang bật ${st.soMoc}/${st.tongMoc} mốc (${st.nhom.map((g) => `${g.label} ${g.so}`).join(", ")}); ${st.phien} phiên mỗi mốc nên ${st.tongPhien} phiên mỗi ngày; ${st.handshake} lần bắt tay khóa; ${st.dat.length}/${st.soMucTieu} mục tiêu đạt; ${st.lo.length} mốc lộ bản rõ: ${st.lo.map((r) => r.ngan).join(", ") || "không"}.${st.den ? " Đang xem kịch bản một ngày không có mật mã." : ""}`;
  }

  // ---- diễn hoạ -----------------------------------------------------------------------
  function late(fn, ms, animate) {
    if (!animate || reducedMotion()) { fn(); return null; }
    const h = setTimeout(() => { timers = timers.filter((t) => t !== h); fn(); }, ms);
    timers.push(h);
    return h;
  }

  // Nhả một mốc khi gói sáng đi tới: vòng nở, nhãn hiện.
  function popNode(i) {
    const n = node[i];
    const t = tag[i];
    if (reducedMotion()) {
      n.g.style.opacity = n.want;
      t.g.style.opacity = t.want;
      n.halo.style.opacity = n.wantHalo;
      n.ring.setAttribute("r", "14");
      return;
    }
    tween({
      from: 0, to: 1, dur: 320, ease: easeOut, step: (v) => {
        n.g.style.opacity = String(v * N(n.want));
        t.g.style.opacity = String(v * N(t.want));
        n.halo.style.opacity = String(v * N(n.wantHalo));
        n.ring.setAttribute("r", String(9 + 5 * v));
      },
    });
  }

  // Gói sáng chạy dọc trục thời gian, nhãn tuần tự hiện theo.
  function runTour(st, { colour = "var(--gold)" } = {}) {
    clear(layer.tour);
    const dot = el("circle", { r: 7, cy: AXIS_Y, style: `fill:${colour}` });
    const halo = el("circle", { r: 15, cy: AXIS_Y, style: `fill:none;stroke:${colour};stroke-width:1.5` });
    const cap = text("", { y: AXIS_Y + 42, "text-anchor": "middle", class: "cap" });
    layer.tour.append(halo, dot, cap);
    let lit = 0;
    const reach = (x) => {
      while (lit < GEO.length && GEO[lit].x <= x + 1) { popNode(lit); lit += 1; }
    };
    tween({
      from: AX0, to: AX1, dur: reducedMotion() ? 0 : 2100, step: (x) => {
        dot.setAttribute("cx", x);
        halo.setAttribute("cx", x);
        let best = 0;
        let bd = Infinity;
        for (let i = 0; i < GEO.length; i += 1) {
          const d = Math.abs(GEO[i].x - x);
          if (d < bd) { bd = d; best = i; }
        }
        cap.setAttribute("x", Math.min(Math.max(x, 150), W - 150));
        cap.textContent = `${MOC[best].gi} · ${MOC[best].ngan}`;
        reach(x);
      },
      done: () => {
        while (lit < GEO.length) { popNode(lit); lit += 1; }
        cap.textContent = "";
        fade(dot, { from: 1, to: 0, dur: 240 });
        fade(halo, { from: 0.9, to: 0, dur: 240 });
      },
    });
  }

  // Chấm chạy trên sợi dây nối mốc với khóa; reverse = chiều ngược lại, lane = lệch làn.
  function ping(i, { colour, dur = 600, delay = 0, reverse = false, lane = 0 } = {}) {
    const a = nodePt(i);
    const b = lockPt(MOC[i].nhom);
    const c = ctl(i);
    const dot = el("circle", { r: reverse ? 4 : 5, style: `fill:${colour}` });
    dot.style.opacity = "0";
    layer.packets.appendChild(dot);
    late(() => tween({
      from: 0, to: 1, dur: reducedMotion() ? 0 : dur, ease: easeInOut,
      step: (t) => {
        const p = reverse ? bez3(b, c[1], c[0], a, t) : bez3(a, c[0], c[1], b, t);
        dot.setAttribute("cx", p.x + (reverse ? lane : -lane));
        dot.setAttribute("cy", p.y);
        dot.style.opacity = String(Math.min(1, t * 7, (1 - t) * 7 + 0.15));
      },
      done: () => dot.remove(),
    }), delay, true);
  }

  function pulseLock(k) {
    const L = lock[k];
    const x = KHOA_X[k];
    if (!L || reducedMotion()) return;
    tween({
      from: 1, to: 1.1, dur: 220, ease: easeOut,
      step: (v) => L.g.setAttribute("transform", `translate(${(x * (1 - v)).toFixed(2)} ${(LOCK_Y * (1 - v)).toFixed(2)}) scale(${v})`),
      done: () => L.g.setAttribute("transform", "translate(0 0) scale(1)"),
    });
  }

  function pulseRing(i, colour) {
    const n = node[i];
    n.halo.setAttribute("stroke", colour);
    const base = N(n.wantHalo);
    if (reducedMotion()) return;
    tween({
      from: HALO_R - 5, to: HALO_R + 7, dur: 480, ease: easeOut,
      step: (v) => {
        n.halo.setAttribute("r", String(v));
        n.halo.style.opacity = String(Math.max(0, base - (v - HALO_R + 5) / 14));
      },
      done: () => {
        n.halo.setAttribute("r", String(HALO_R));
        n.halo.style.opacity = String(base);
      },
    });
  }

  // Eve bước vào giữa trục: vòng đỏ nở quanh mốc WiFi, đoạn dây nghe lén chạy nét đứt.
  function revealEve(st) {
    const wifiOn = st.rows[1].bat;
    layer.eve.style.opacity = "1";
    layer.eveRing.style.opacity = wifiOn ? "1" : "0";
    layer.tapBand.style.opacity = wifiOn ? "0.9" : "0";
    if (!wifiOn || reducedMotion()) return;
    tween({
      from: HALO_R - 7, to: HALO_R + 6, dur: 640, ease: easeOut,
      step: (v) => {
        layer.eveRing.setAttribute("r", String(v));
        layer.eveRing.style.opacity = String(0.45 + 0.55 * ((HALO_R + 6 - v) / 13));
      },
      done: () => {
        layer.eveRing.setAttribute("r", String(HALO_R + 6));
        layer.eveRing.style.opacity = "1";
      },
    });
    tween({
      from: 60, to: 0, dur: 900, ease: easeOut,
      step: (v) => layer.tapBand.setAttribute("stroke-dashoffset", String(v)),
    });
  }

  function drawChips(st, { pulse = false } = {}) {
    clear(layer.goals);
    const chips = MUC_TIEU.map((g) => {
      const n = st.dem(g.k);
      const label = `${g.label} · ${n}`;
      return { g, n, label, w: 20 + label.length * 7.1 };
    });
    const gap = 20;
    let x = W / 2 - (chips.reduce((a, c) => a + c.w, 0) + gap * (chips.length - 1)) / 2;
    for (let idx = 0; idx < chips.length; idx += 1) {
      const c = chips[idx];
      const dat = c.n > 0;
      const colour = dat ? "var(--gold)" : "var(--eve)";
      const grp = el("g", {});
      const rect = el("rect", {
        x, y: GOAL_Y - 14, width: c.w, height: 28, rx: 14,
        style: `fill:var(--panel);stroke:${colour};stroke-width:2${dat ? "" : ";stroke-dasharray:5 4"}`,
      });
      grp.append(
        rect,
        text(c.label, { x: x + c.w / 2, y: GOAL_Y + 4, "text-anchor": "middle", class: "cap big", style: `fill:${colour}` }),
      );
      if (!dat) {
        grp.append(el("line", {
          x1: x + 14, y1: GOAL_Y + 21, x2: x + c.w - 14, y2: GOAL_Y + 21,
          style: "stroke:var(--eve);stroke-width:2;stroke-linecap:round",
        }));
      }
      layer.goals.appendChild(grp);
      if (pulse) {
        late(() => tween({
          from: 2, to: 4, dur: reducedMotion() ? 0 : 240, ease: easeOut,
          step: (v) => rect.setAttribute("stroke-width", String(v)),
          done: () => rect.setAttribute("stroke-width", "2"),
        }), 110 * idx, true);
      }
      x += c.w + gap;
    }
    layer.goals.style.opacity = "1";
  }

  // Hai cột so sánh: mọi ô số lấy từ st.co và st.khong, không có giá trị gõ tay.
  function drawCompare(st, animate) {
    clear(layer.compare);
    const cols = [
      { x: 70, title: "một ngày CÓ mật mã", d: st.co, tone: "var(--gold)" },
      { x: 500, title: "một ngày KHÔNG có mật mã", d: st.khong, tone: "var(--eve)" },
    ];
    cols.forEach((c, ci) => {
      const grp = el("g", {});
      grp.append(
        el("rect", {
          x: c.x, y: 382, width: 390, height: 186, rx: 10,
          style: `fill:var(--panel);stroke:${c.tone};stroke-width:1.5`,
        }),
        text(c.title, { x: c.x + 18, y: 408, class: "cap big", style: `fill:${c.tone}` }),
      );
      const rows = [
        ["mốc được che", `${c.d.soChe}/${c.d.soMoc}`],
        ["lần bắt tay khóa", `${c.d.handshake}`],
        ["mục tiêu đạt", `${c.d.dat.length}/${MUC_TIEU.length}`],
        ["phiên lộ bản rõ", `${c.d.phienLo}`],
        ["phiên mỗi ngày", `${c.d.tongPhien}`],
      ];
      rows.forEach(([k, v], i) => {
        const y = 436 + i * 27;
        grp.append(
          text(k, { x: c.x + 18, y, class: "cap" }),
          text(v, { x: c.x + 372, y, "text-anchor": "end", class: "cap big", style: `fill:${c.tone}` }),
        );
      });
      grp.style.opacity = "0";
      layer.compare.appendChild(grp);
      late(() => fade(grp, { from: 0, to: 1, dur: 400 }), 140 * ci, animate);
    });
  }

  // ---- dựng lại cảnh theo trạng thái ----------------------------------------------------
  function render(animate = true) {
    flush();
    clear(layer.packets);
    clear(layer.tour);
    const st = stateOf(s);
    const noiDay = step >= 2 && step <= 5;   // dải dây và khóa chỉ hiện ở các bước giữa
    const eveOn = step >= 3 && step <= 5;

    layer.summary.textContent = [
      `${st.soMoc}/${st.tongMoc} mốc đang bật`,
      `${st.tongPhien} phiên mỗi ngày`,
      step >= 4 ? `${st.handshake} lần bắt tay` : null,
      step >= 3 ? `${st.lo.length} mốc lộ bản rõ` : null,
      st.den ? "đang cắt mọi cơ chế" : null,
    ].filter(Boolean).join("  ·  ");

    for (let i = 0; i < MOC.length; i += 1) {
      const r = st.rows[i];
      const n = node[i];
      const t = tag[i];
      const mau = r.bat && r.che.length ? r.mau : "var(--rule)";
      n.want = r.bat ? "1" : "0.32";
      n.wantHalo = r.bat && noiDay ? "0.7" : "0";
      t.want = r.bat ? "1" : "0.36";
      n.g.style.opacity = n.want;
      t.g.style.opacity = t.want;
      n.ring.setAttribute("style", `fill:var(--panel);stroke-width:2;stroke:${mau}`);
      n.dot.setAttribute("style", `fill:${mau}`);
      n.dot.style.opacity = r.bat && r.che.length ? "1" : "0";
      n.halo.setAttribute("stroke", r.mau);
      n.halo.style.opacity = n.wantHalo;
      n.cross.style.opacity = r.lo ? "1" : "0";
      t.count.textContent = r.bat ? `${r.soPhien} phiên · ${r.che.length}/${MUC_TIEU.length}` : "đã tắt";
      t.count.setAttribute("style", `fill:${r.lo ? "var(--eve)" : "var(--ink-2)"}`);
      wire[i].style.opacity = r.bat && noiDay ? "0.8" : "0";
    }

    if (step >= 1) drawChips(st, { pulse: animate });
    else layer.goals.style.opacity = "0";

    for (const g of st.nhom) {
      const L = lock[g.k];
      L.g.style.opacity = g.bat && noiDay ? "1" : "0.2";
      L.c1.textContent = `${g.so} mốc · ${g.phien} phiên`;
      L.c2.textContent = step >= 4 ? `${g.handshake} bắt tay` : " ";
      L.c2.setAttribute("style", `fill:${step >= 4 && g.handshake ? "var(--gold)" : "var(--ink-2)"}`);
      L.shackle.setAttribute("transform", st.den ? "translate(0 -8)" : "translate(0 0)");
    }
    layer.locks.style.opacity = noiDay ? "1" : "0";
    layer.wires.style.opacity = noiDay ? "1" : "0";

    if (eveOn) revealEve(st);
    else {
      layer.eve.style.opacity = "0";
      layer.tapBand.style.opacity = "0";
    }

    if (step === 6) {
      drawCompare(st, animate);
      layer.compare.style.opacity = "1";
    } else {
      clear(layer.compare);
    }

    if (step === 0 && animate) {
      for (const n of node) n.g.style.opacity = "0";
      for (const t of tag) t.g.style.opacity = "0";
      runTour(st);
    } else if (step === 0) {
      for (let i = 0; i < MOC.length; i += 1) popNode(i);
    }

    if (step === 1 && animate) {
      late(() => { for (const r of st.rows) if (r.che.length) pulseRing(r.i, r.mau); }, 240, true);
    }
    if (step === 2 && animate) {
      for (const r of st.rows) {
        if (!r.bat) continue;
        ping(r.i, { colour: r.mau, delay: 110 * r.i });
        late(() => pulseLock(r.nhom), 110 * r.i + 520, true);
      }
    }
    if (step === 4 && animate) {
      let k = 0;
      for (const r of st.rows) {
        if (!r.coBiMat) continue;
        ping(r.i, { colour: "var(--gold)", lane: 10, delay: 130 * k });
        ping(r.i, { colour: "var(--alice)", reverse: true, lane: 10, delay: 130 * k + 300 });
        late(() => pulseRing(r.i, "var(--gold)"), 130 * k + 140, true);
        k += 1;
      }
    }
    if (step === 5 && animate) {
      let k = 0;
      for (const r of st.rows) {
        if (!r.lo) continue;
        late(() => pulseRing(r.i, "var(--eve)"), 120 * k, true);
        k += 1;
      }
    }

    stage.setAttribute("aria-label", ariaFor(st));
    const nt = noteFor(st);
    note(nt.text, { warn: nt.warn, sub: nt.sub });
    return st;
  }

  function telemetry() {
    const st = stateOf(s);
    const rows = [
      { k: "nhóm đang bật", v: `${st.nhom.filter((g) => g.bat).length}/${st.soNhom}` },
      { k: "mốc đang bật", v: `${st.soMoc}/${st.tongMoc}`, tone: st.soMoc ? "" : "bad" },
      { k: `phiên mỗi ngày (${st.phien} × ${st.soMoc})`, v: st.tongPhien },
      { k: "mốc có che bản rõ", v: `${st.soBiMat}/${st.soMoc}` },
      { k: "lần bắt tay khóa", v: st.handshake, tone: st.handshake ? "ok" : "bad" },
    ];
    for (const g of MUC_TIEU) {
      const ok = st.dat.indexOf(g.k) >= 0;
      rows.push({ k: `mục tiêu: ${g.label}`, v: ok ? `đạt · ${st.dem(g.k)}` : "thiếu", tone: ok ? "ok" : "bad" });
    }
    rows.push({
      k: "mục tiêu bỏ trống",
      v: `${st.boTrong.length}/${st.soMucTieu}`,
      tone: st.boTrong.length ? "bad" : "ok",
    });
    rows.push({
      k: "nếu Eve nghe được",
      v: st.lo.length ? `${st.lo.map((r) => r.ngan).join(" · ")} · ${st.phienLo} phiên lộ` : "không mốc nào lộ",
      tone: st.lo.length ? "bad" : "ok",
    });
    rows.push({ k: "chế độ đang vẽ", v: st.den ? "ngày không mật mã" : "ngày bình thường", tone: st.den ? "bad" : "" });
    rows.push({ k: "kiểm tra mô hình", v: st.nhatQuan ? "khớp" : "LỖI MÔ HÌNH", tone: st.nhatQuan ? "ok" : "bad" });
    return rows;
  }

  // Nút "Xem một ngày không có mật mã": main.js nối mọi nút bấm qua engine.brute().
  function brute() {
    const batDau = !s.den;
    s = { ...s, den: batDau };
    const st = render(true);
    // Nhịp đỏ quét dọc trục: ngày vẫn chạy, chỉ khác là chẳng còn gì được che.
    if (batDau) runTour(st, { colour: "var(--eve)" });
    return {
      den: batDau,
      mucTieuDat: st.dat.length,
      boTrong: st.boTrong.length,
      batTay: st.handshake,
      phienLo: st.phienLo,
      tongPhien: st.tongPhien,
    };
  }

  build();
  render(false);

  return {
    setStep(i, { animate = true } = {}) {
      step = Math.max(0, Math.min(steps.length - 1, i));
      return render(animate);
    },
    setParams(patch) {
      const nhomDoi = NHOM.some((g) => patch[g.k] !== undefined && patch[g.k] !== s[g.k]);
      s = { ...s, ...patch };
      s.phien = clampInt(s.phien, 1, 40);
      // Người học tự quay lại chỉnh từng nhóm: trả kịch bản "không mật mã" về tắt.
      if (nhomDoi) s.den = false;
      return render(true);
    },
    get state() { return { ...s }; },
    get derived() { return stateOf(s); },
    telemetry,
    render,
    brute,
    step: () => step,
    destroy() { flush(); clear(layer.tour); clear(layer.packets); clear(stage); },
  };
}
