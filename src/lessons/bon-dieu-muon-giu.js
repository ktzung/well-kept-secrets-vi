// Bài: Bốn điều ta thực sự muốn giữ — bí mật, toàn vẹn, xác thực, không phủ nhận.
// Mô hình: cơ chế KHÔNG khai báo danh sách mục tiêu. Mỗi cơ chế chỉ khai ba năng lực thô
// (che nội dung / gắn dấu kiểm / ràng buộc người gửi) + cách giữ khóa. Tập mục tiêu và độ
// mạnh của từng ô ma trận suy ra từ QUY TẮC trong supplies()/cellState(). Muốn biết con số
// nào đúng thì truy vấn st = derive(s) — không có số nào gõ tay trong tệp.

import { el, text, tween, fade, clear, easeOut, easeInOut, reducedMotion } from "../lib/stage.js";

const N = (v) => Number(v);

const W = 960;
const H = 700;

// Lưới: 4 hàng = mục tiêu, 4 cột = cơ chế.
const GX = 262;
const GY = 140;
const COLW = 146;
const ROWH = 80;
const CELLW = 132;
const CELLH = 68;
const LAMP_Y = 64;
const SPINE_TOP = 132;
const GRID_BOTTOM = GY + 3 * ROWH + CELLH;
const BAND_Y = 470;
const PANEL = { x: 56, y: 496, w: 848, h: 106 };
const NOTE_Y = 624;

// Dải đậu cho chip "bản rõ → bản mã". Chữ 11.5px có hộp cao ~15 đơn vị, giơ 7,6 lên trên
// và 7,5 xuống dưới gốc toạ độ chip, nên gốc y phải nằm trong (138, 157): dưới khối tiêu đề
// cột (chữ "khóa chung" kết thúc ở y ≈ 128) và trên chữ trạng thái của ô (chữ "đủ" bắt đầu
// ở y ≈ 166). Hai mốc dưới đây nằm giữa dải ấy, tính từ GY để còn bám theo hình.
const PKT_Y0 = GY + 8;
const PKT_Y1 = GY + 11;
const PKT_X0 = (i) => GX + i * COLW + 30;

// ---------------------------------------------------------------- bốn mục tiêu
const GOALS = [
  {
    id: "bi-mat", name: "bí mật",
    sub: ["không ai khác đọc được", "bản rõ"],
    leak: "toàn bộ bản rõ nằm lộ trên đường dây",
  },
  {
    id: "toan-ven", name: "toàn vẹn",
    sub: ["một dấu chấm cũng không", "đổi được lặng lẽ"],
    leak: "gói bị sửa vẫn đi tới nơi mà không bên nào hay",
  },
  {
    id: "xac-thuc", name: "xác thực",
    sub: ["đúng tay người gửi,", "không phải kẻ khác"],
    leak: "ai cũng dựng được một bức trông y hệt của người gửi",
  },
  {
    id: "khong-phu-nhan", name: "không phủ nhận",
    sub: ["người gửi không chối", "được là mình đã gửi"],
    leak: "người gửi lật lời và bên kia chẳng còn gì làm bằng chứng",
  },
];
const GOAL_BY = Object.fromEntries(GOALS.map((g) => [g.id, g]));
const gname = (id) => (GOAL_BY[id] ? GOAL_BY[id].name : id);
const allGoalIds = GOALS.map((g) => g.id);
const goalList = (ids) => ids.map((id) => gname(id)).join(", ");

// ---------------------------------------------------------------- quy tắc cấp mục tiêu
// Bảng ĐẶC TÍNH: mỗi cơ chế chỉ khai năng lực thô và cách quản lý khóa.
const MECHANISMS = [
  { id: "mahoa", name: ["Mã hóa", "đối xứng"], prose: "mã hóa đối xứng", keyMode: "shared",
    conceals: true, seals: false, binds: false },
  { id: "bam", name: ["Hàm băm", "một chiều"], prose: "hàm băm", keyMode: "none",
    conceals: false, seals: true, binds: false },
  { id: "mac", name: ["MAC", "mã xác thực"], prose: "MAC", keyMode: "shared",
    conceals: false, seals: true, binds: true },
  { id: "chuky", name: ["Chữ ký số", "ký trên hàm băm"], prose: "chữ ký số", keyMode: "private",
    conceals: false, seals: true, binds: true },
];
const MECH_BY = Object.fromEntries(MECHANISMS.map((m) => [m.id, m]));
const proseOf = (id) => MECH_BY[id].prose;

// Câu chữ sinh từ đặc tính, không từ tên cơ chế: nói về khóa trước rồi mới tới tên.
const KEYRULE = {
  none: { tag: "không khóa", phrase: "dấu kiểm không khóa, ai cũng tính lại được", object: "một dấu kiểm mở không ràng buộc ai" },
  shared: { tag: "khóa chung", phrase: "khóa chung mà cả hai phía cùng cầm", object: "đúng khóa chung K mà hai bên đang dùng" },
  private: { tag: "khóa riêng", phrase: "khóa riêng chỉ một mình người giữ cầm được", object: "khóa riêng không ai khác có" },
};

// QUY TẮC 1: năng lực + cách giữ khóa ⇒ mục tiêu được CẤP, kèm độ mạnh.
function supplies(m) {
  const out = {};
  if (m.conceals) out["bi-mat"] = "full";
  // Dấu kiểm chỉ chống được sửa cố ý khi người ngoài không tái tạo nổi nó.
  if (m.seals) out["toan-ven"] = m.keyMode === "none" ? "weak" : "full";
  // Ràng buộc người gửi cần một khóa mà bên thứ ba không có.
  if (m.binds && m.keyMode !== "none") {
    out["xac-thuc"] = "full";
    // Khóa chung thì ai cầm khóa cũng ký thay được ⇒ không có bằng chứng chống chối.
    if (m.keyMode === "private") out["khong-phu-nhan"] = "full";
  }
  return out;
}
// QUY TẮC 2: mục tiêu mà cơ chế CHẠM TỚI (nên được vẽ ô mờ "chạm") dù không cấp được.
function touches(m) {
  const aimed = { "bi-mat": m.conceals, "toan-ven": m.seals, "xac-thuc": m.binds, "khong-phu-nhan": m.binds };
  return allGoalIds.filter((id) => aimed[id]);
}
const keyPhrase = (m) => KEYRULE[m.keyMode].phrase;
const keyObject = (m) => KEYRULE[m.keyMode].object;
// Vì sao một ô chỉ mờ: đọc từ chính cách cơ chế giữ khóa.
const weakWhy = (m) => keyPhrase(m);

// ---------------------------------------------------------------- kịch bản tấn công
// Kịch bản khai kẻ gây chuyện + Eve có cầm khóa chung hay không. Mục tiêu bị đòi lấy từ
// bảng DEMAND theo kiểu tấn công — nhận xét sau này tra tập hợp chứ không viết sẵn.
const DEMAND = {
  read: ["bi-mat"],
  tamper: ["toan-ven"],
  forge: ["xac-thuc"],
  repudiate: ["khong-phu-nhan"],
  "stolen-key": ["bi-mat", "xac-thuc"],
};
const SCENARIOS = [
  { id: "doc-len", label: "Eve đọc lén", attack: "read", deliberate: false, eveKey: false,
    who: "Eve", scene: "Eve nằm nghe trên đường dây và chụp từng gói." },
  { id: "sua-goi", label: "Eve sửa gói", attack: "tamper", deliberate: true, eveKey: false,
    who: "Eve", scene: "Eve chặn gói, đổi nội dung rồi gửi tiếp đi." },
  { id: "gia-mao", label: "Eve giả mạo người gửi", attack: "forge", deliberate: true, eveKey: false,
    who: "Eve", scene: "Eve tự dựng một bức đứng tên người khác." },
  { id: "boi", label: "Bob chối đã gửi", attack: "repudiate", deliberate: true, eveKey: false,
    who: "Bob", scene: "Lần này Bob là người gửi: anh ta lật lời, nói mình chưa từng gửi bức đó." },
  { id: "lot-khoa", label: "Eve có khóa chung", attack: "stolen-key", deliberate: true, eveKey: true,
    who: "Eve", scene: "Eve không nghe lén nữa — cô ta lấy được cả khóa mà hai bên đang dùng." },
];
const scAt = (i) => SCENARIOS[Math.max(0, Math.min(SCENARIOS.length - 1, N(i)))];
// Từ vựng tiếng Việt cho trạng thái ô: lời giảng không bao giờ in tên khóa nội bộ.
const STATEWORD = { full: "đủ", weak: "mờ", shallow: "chạm", dead: "mất", none: "trống", off: "tắt" };
const stateWord = (v) => STATEWORD[v] || v;
const joinNames = (list) => {
  const names = list.map((x) => x.prose);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} và ${names[names.length - 1]}` : names.join("");
};

// ---------------------------------------------------------------- mô hình dẫn xuất
function derive(raw) {
  const sc = scAt(raw.sc);
  const demand = DEMAND[sc.attack];
  const on = MECHANISMS.filter((m) => raw[m.id]);
  const cell = {};
  for (const m of MECHANISMS) {
    const sup = supplies(m);
    const aim = touches(m);
    for (const g of GOALS) {
      let v = "off";
      if (raw[m.id]) {
        if (!sup[g.id]) v = aim.includes(g.id) ? "shallow" : "none";
        else if (sc.eveKey && m.keyMode === "shared") v = "dead";
        else v = sup[g.id] === "weak" ? "weak" : "full";
      }
      cell[`${m.id}|${g.id}`] = v;
    }
  }
  const at = (mid, gid) => cell[`${mid}|${gid}`];
  const achieved = GOALS.filter((g) => on.some((m) => at(m.id, g.id) === "full")).map((g) => g.id);
  const missing = allGoalIds.filter((id) => !achieved.includes(id));
  // Cứu được = một cơ chế đơn lẻ đáp ứng đủ mọi mục tiêu kịch bản đòi, ở mức chắc.
  const saviors = on.filter((m) => demand.every((gid) => at(m.id, gid) === "full"));
  const helpers = on.filter((m) => !saviors.includes(m) && demand.some((gid) => at(m.id, gid) === "full"));
  const shallow = on.filter((m) => !saviors.includes(m) && demand.some((gid) => at(m.id, gid) === "weak"));
  const doomed = on.filter((m) => sc.eveKey && m.keyMode === "shared");
  const lit = Object.keys(cell).filter((k) => ["full", "weak", "dead"].includes(cell[k]));
  const fulls = Object.keys(cell).filter((k) => cell[k] === "full");
  const st = {
    sc, demand, on, onCount: on.length, cell, achieved, achievedCount: achieved.length,
    missing, firstMissing: missing.length ? gname(missing[0]) : "—",
    saviors, helpers, shallow, doomed, litCells: lit, fullCells: fulls,
    complete: missing.length === 0,
  };
  st.verdict = verdictOf(st);
  return st;
}

// Câu nhận xét sinh bằng cách tra tập hợp — không có nhánh nào theo tên kịch bản.
// Viết thường ở đầu câu vì nơi dựng câu (panel, lời giảng) luôn đặt nhãn kịch bản phía trước.
function verdictOf(st) {
  const need = goalList(st.demand);
  const parts = [];
  if (st.doomed.length) parts.push(`${joinNames(st.doomed)} mất tác dụng vì chỉ cần ${keyObject(st.doomed[0])}`);
  if (st.shallow.length) parts.push(`${joinNames(st.shallow)} chỉ chạm tới “${need}” ở mức mờ: ${weakWhy(st.shallow[0])}`);
  if (st.helpers.length) parts.push(`${joinNames(st.helpers)} đáp ứng một phần “${need}” nhưng chưa đủ cả bộ`);
  const head = st.saviors.length
    ? `cần “${need}” — cứu được bằng ${joinNames(st.saviors)}, cơ chế duy nhất đang bật đáp ứng đủ cả bộ ở mức chắc`
    : `cần “${need}” — chưa cơ chế nào đang bật cứu được`;
  return parts.length ? `${head}; ${parts.join("; ")}` : head;
}

export const meta = {
  id: "bon-dieu-muon-giu",
  chapter: 1,
  title: "Bốn điều ta thực sự muốn: bí mật, toàn vẹn, xác thực, không phủ nhận",
  sub: "Ma trận 16 ô cho thấy mã hóa chỉ che được đúng một ô, và ô cuối cùng bắt buộc phải dùng khóa riêng",
  minutes: 8,
};

export const initialState = { mahoa: false, bam: false, mac: false, chuky: false, sc: 0 };

export function controls(s) {
  return [
    { type: "toggle", id: "mahoa", label: "Mã hóa đối xứng (khóa chung)", value: Boolean(s.mahoa) },
    { type: "toggle", id: "bam", label: "Hàm băm không khóa (dấu vân tay)", value: Boolean(s.bam) },
    { type: "toggle", id: "mac", label: "MAC — mã xác thực (khóa chung)", value: Boolean(s.mac) },
    { type: "toggle", id: "chuky", label: "Chữ ký số (khóa riêng)", value: Boolean(s.chuky) },
    { type: "range", id: "sc", label: "Kịch bản tấn công", min: 0, max: SCENARIOS.length - 1, step: 1, value: N(s.sc), fmt: (v) => scAt(v).label },
    // main.js chỉ nối đúng một nút (id "brute") vào engine, nên nút "Bật tất cả" mượn móc
    // nối đó; nhãn in trên nút nói rõ việc nó làm.
    { type: "button", id: "brute", label: "Bật tất cả bốn cơ chế" },
  ];
}

const CELL_TOTAL = GOALS.length * MECHANISMS.length;

export const steps = [
  {
    id: "nhamlan",
    kicker: "Nhận nhầm",
    title: "“Mã hóa rồi, thế là xong”",
    preset: { mahoa: true, bam: false, mac: false, chuky: false, sc: 0 },
    body: (st) =>
      `Chuyện lặp lại ở khắp nơi: một bản tin đi trên đường dây mà ai cũng nghe được, và người ta bảo “mã hóa xong rồi”. Trên hình là bảng ${GOALS.length} hàng × ${MECHANISMS.length} cột = ${CELL_TOTAL} ô: hàng nào cũng có kẻ muốn xâm, cột nào cũng có người rao rằng mình chữa được. Với ${st.onCount} cơ chế đang bật, mô hình cấp ${st.fullCells.length} ô chắc và ${st.achievedCount}/${GOALS.length} mục tiêu đạt — ${st.missing.length ? `còn thiếu ${goalList(st.missing)}` : "chưa thiếu mục tiêu nào"}. Số đó đọc ra từ quy tắc, không phải từ một bảng ký sẵn.`,
  },
  {
    id: "bonhang",
    kicker: "Bốn hàng",
    title: "Bốn mục tiêu, bốn kiểu kẻ gây chuyện",
    preset: { mahoa: false, bam: false, mac: false, chuky: false, sc: 0 },
    body: (st) =>
      `Bốn hàng dưới đây không cùng một loại rủi ro: ${allGoalIds.map((id) => `“${gname(id)}”`).join(", ")} — mỗi hàng một kiểu kẻ gây chuyện. Slider “Kịch bản tấn công” đang ở “${st.sc.label}”: ${st.sc.scene} Tình huống ấy chỉ đòi ${st.demand.length === 1 ? `một mục tiêu là “${goalList(st.demand)}”` : `${st.demand.length} mục tiêu (${goalList(st.demand)})`}, nên ${GOALS.length - st.demand.length} hàng còn lại bị phủ mờ — an toàn là chuyện theo tình huống, không theo cảm giác. Với ${st.onCount} cơ chế đang bật thì ${st.achievedCount}/${GOALS.length} mục tiêu đạt${st.missing.length ? `, đang thiếu ${goalList(st.missing)}` : ""}.`,
  },
  {
    id: "mahoa",
    kicker: "Cột 1",
    title: "Mã hóa đối xứng che nội dung, không che dấu vết",
    preset: { mahoa: true, bam: false, mac: false, chuky: false, sc: 0 },
    body: (st) =>
      `Cột đầu tiên, ${proseOf("mahoa")}, khai đúng một năng lực — che bản rõ — nên quy tắc cấp cho nó duy nhất ô “${gname("bi-mat")}”, và đường nối từ bóng đèn rơi thẳng xuống ô ấy. Điểm tựa là ${keyPhrase(MECH_BY.mahoa)}: hai bên chỉ cần nhớ một số, nhanh và rẻ. Kịch bản “${st.sc.label}” đòi “${goalList(st.demand)}” nên cột này ${st.saviors.some((m) => m.id === "mahoa") ? "được chấm là cứu được" : "chưa cứu được gì"}. ${st.missing.length ? `Còn ${st.missing.length} hàng trắng: ${st.missing.map((id) => `“${gname(id)}” — ${GOAL_BY[id].leak}`).join("; ")}.` : "Bảng đang kín cả bốn hàng — tắt bớt công tắc khác để soi lại từng ô."}`,
  },
  {
    id: "hambam",
    kicker: "Cột 2",
    title: "Hàm băm một mình: ô toàn vẹn chỉ xanh mờ",
    preset: { mahoa: false, bam: true, mac: false, chuky: false, sc: 1 },
    body: (st) =>
      `Tắt hết, chỉ bật ${proseOf("bam")}: hàm băm nén cả bức tin thành một dấu vân tay cố định, không che được một ký tự nào, nên ô “${gname("toan-ven")}” sáng lên. Nhưng nó mờ chứ không đặc, vì ${weakWhy(MECH_BY.bam)} — Eve đổi nội dung rồi tính lại dấu vân tay, và bức đã sửa khớp hoàn hảo. Kịch bản “${st.sc.label}” đòi “${goalList(st.demand)}”, kết quả ${st.saviors.length ? `cứu được bằng ${joinNames(st.saviors)}` : "là không cơ chế nào cứu được"}: ô này chỉ bắt được hư hại tình cờ. Muốn chắc thì dấu kiểm phải gắn vào một khóa.`,
  },
  {
    id: "mac",
    kicker: "Cột 3",
    title: "MAC lấp hai ô cùng lúc",
    preset: { mahoa: true, bam: false, mac: true, chuky: false, sc: 2 },
    body: (st) =>
      `Gắn thêm ${proseOf("mac")}: vẫn là dấu kiểm, nhưng lần này tính ra từ ${keyPhrase(MECH_BY.mac)}. Ô “${gname("toan-ven")}” vì thế ${st.cell["mac|toan-ven"] === "full" ? "đặc hẳn, không còn mờ" : "vẫn mờ"}, và đường nối từ cột này rẽ sang cả ô “${gname("xac-thuc")}” — Eve không có K thì không dựng nổi bức nào có dấu kiểm hợp lệ. Kịch bản “${st.sc.label}” đòi “${goalList(st.demand)}”: ${st.saviors.length ? `${joinNames(st.saviors)} chặn được` : "chưa cơ chế nào chặn được"}. Ô “${gname("khong-phu-nhan")}” ở cột này ${st.cell["mac|khong-phu-nhan"] === "shallow" ? "chỉ mờ: chạm tới chứ chưa cấp được" : "vẫn trắng"} — Bob cũng cầm đúng K nên ký thay Alice dễ như trở bàn tay.`,
  },
  {
    id: "khoaday",
    kicker: "Giới hạn",
    title: "Khóa chung không đủ khi Eve cầm đúng khóa ấy",
    preset: { mahoa: true, bam: false, mac: true, chuky: false, sc: 4 },
    body: (st) =>
      `Kéo slider tới “${st.sc.label}”: ${st.sc.scene} Thuật toán không bị phá chút nào — thứ bị lấy là ${keyObject(MECH_BY.mac)}, và đó chính là chỗ dựa của ${MECHANISMS.filter((m) => m.keyMode === "shared").map((m) => m.prose).join(" và ")}. ${st.doomed.length ? `${st.doomed.length} cột bị gạch đỏ: ${joinNames(st.doomed)}.` : `Chưa cột nào bị gạch đỏ vì ${st.onCount ? joinNames(st.on) : "chưa cơ chế nào"} đang bật — bật mã hóa đối xứng hoặc MAC rồi nhìn lại.`} Đọc ngược từ ma trận — ${st.verdict}. ${st.achievedCount}/${GOALS.length} mục tiêu đạt: thiếu là thiếu thật, không ai bù nổi bằng cách mã hóa hai lần.`,
  },
  {
    id: "dubon",
    kicker: "Đủ bốn",
    title: "Chữ ký số là ô cuối cùng của bảng",
    preset: { mahoa: true, bam: true, mac: true, chuky: true, sc: 3 },
    body: (st) =>
      `Cột cuối — ${proseOf("chuky")} — khai hai năng lực giống hệt MAC, chỉ khác đúng một chỗ: ${keyPhrase(MECH_BY.chuky)}. Vì khóa ký không ai khác có, dấu kiểm vừa chứng minh nguồn gốc vừa dùng làm bằng chứng trước tòa, nên ô “${gname("khong-phu-nhan")}” kín — đó là ô duy nhất trong bảng mà khóa chung không với tới. Với kịch bản “${st.sc.label}”, ${st.verdict}. Bảng bây giờ ${st.litCells.length}/${CELL_TOTAL} ô được tô, ${st.achievedCount}/${GOALS.length} mục tiêu đạt${st.complete ? " — hàng nào cũng có ít nhất một ô “đủ”" : `, còn thiếu ${goalList(st.missing)}`}.`,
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
  const anim = (o) => { cancels.push(tween(o)); };
  const colX = (i) => GX + i * COLW;
  const colC = (i) => colX(i) + CELLW / 2;
  const rowY = (j) => GY + j * ROWH;
  const rowC = (j) => rowY(j) + CELLH / 2;
  const TONE = ["alice", "gold", "bob", "alice"];

  const layer = {};
  const cols = [];
  const rows = [];
  const cellNode = {};

  // Chữ trong SVG không tự xuống dòng: ngắt theo từ để không tràn mép bản vẽ.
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

  function build() {
    clear(stage);
    stage.setAttribute("viewBox", `0 0 ${W} ${H}`);
    stage.setAttribute("role", "img");

    layer.head = el("g", {});
    layer.dim = el("g", {});
    layer.grid = el("g", {});
    layer.rowsG = el("g", {});
    layer.fx = el("g", {});
    layer.band = el("g", {});
    layer.panel = el("g", {});
    layer.note = el("g", {});
    stage.append(layer.head, layer.dim, layer.grid, layer.rowsG, layer.fx, layer.band, layer.panel, layer.note);

    layer.head.append(
      text("BỐN MỤC TIÊU × BỐN CƠ CHẾ", { x: 56, y: 40, class: "cap big" }),
      text("mỗi ô tô hay để trống đều là hệ quả của quy tắc cấp mục tiêu", { x: 904, y: 40, "text-anchor": "end", class: "cap" }),
      text("đủ: cấp chắc · mờ: chỉ chống sửa tai nạn · chạm: chưa cấp · mất: lộ khóa", { x: 904, y: BAND_Y + 4, "text-anchor": "end", style: "font-size:10.5px;fill:var(--ink-2)" }),
    );

    for (let j = 0; j < GOALS.length; j += 1) {
      layer.grid.appendChild(el("line", { x1: 44, y1: rowY(j) + CELLH + 6, x2: 848, y2: rowY(j) + CELLH + 6, style: "stroke:var(--rule);stroke-width:1;stroke-dasharray:2 5" }));
    }
    layer.grid.appendChild(el("line", { x1: GX - 10, y1: SPINE_TOP, x2: GX - 10, y2: GRID_BOTTOM + 6, style: "stroke:var(--rule);stroke-width:1" }));

    // Lớp phủ mờ: hàng không thuộc kịch bản, cột chưa bật.
    layer.dimRows = GOALS.map((g, j) => {
      const r = el("rect", { x: 40, y: rowY(j) - 7, width: 812, height: CELLH + 14, rx: 10, style: "fill:var(--panel);stroke:none" });
      r.style.opacity = "0";
      layer.dim.appendChild(r);
      return r;
    });
    layer.dimCols = MECHANISMS.map((m, i) => {
      const r = el("rect", { x: colX(i) - 7, y: 54, width: CELLW + 14, height: GRID_BOTTOM - 48, rx: 12, style: "fill:var(--panel);stroke:none" });
      r.style.opacity = "0";
      layer.dim.appendChild(r);
      return r;
    });

    GOALS.forEach((g, j) => {
      const dot = el("circle", { cx: 60, cy: rowC(j), r: 8 });
      const label = text(g.name, { x: 248, y: rowC(j) - 2, "text-anchor": "end", style: "font-size:13px;font-weight:700;fill:var(--ink)" });
      layer.rowsG.append(
        dot, label,
        text(g.sub[0], { x: 248, y: rowC(j) + 16, "text-anchor": "end", class: "cap" }),
        text(g.sub[1], { x: 248, y: rowC(j) + 30, "text-anchor": "end", class: "cap" }),
      );
      rows.push({ dot, label });
    });

    MECHANISMS.forEach((m, i) => {
      const tone = TONE[i];
      const grp = el("g", {});
      const glow = el("rect", { x: colX(i) - 7, y: 54, width: CELLW + 14, height: GRID_BOTTOM - 48, rx: 12, style: `fill:color-mix(in srgb, var(--${tone}) 7%, var(--panel));stroke:none` });
      const spine = el("path", { d: `M${colC(i)} ${SPINE_TOP} L${colC(i)} ${SPINE_TOP}`, style: `fill:none;stroke:var(--${tone});stroke-width:1.6` });
      const lamp = el("circle", { cx: colC(i), cy: LAMP_Y, r: 8 });
      grp.append(
        glow, spine, lamp,
        text(m.name[0], { x: colC(i), y: 92, "text-anchor": "middle", style: "font-size:13px;font-weight:700;fill:var(--ink)" }),
        text(m.name[1], { x: colC(i), y: 110, "text-anchor": "middle", class: "cap" }),
        text(KEYRULE[m.keyMode].tag, { x: colC(i), y: 125, "text-anchor": "middle", style: "font-size:10.5px;fill:var(--gold)" }),
      );
      const cells = GOALS.map((g, j) => {
        const rect = el("rect", { x: colX(i), y: rowY(j), width: CELLW, height: CELLH, rx: 9 });
        const word = text("—", { x: colC(i), y: rowC(j) + 5, "text-anchor": "middle", style: "font-size:12.5px;font-weight:700;fill:var(--ink-2)" });
        grp.append(rect, word);
        const node = { rect, word };
        cellNode[`${m.id}|${g.id}`] = node;
        return node;
      });
      layer.grid.appendChild(grp);
      cols.push({ grp, glow, spine, lamp, cells, tone, m, i });
    });
  }

  // ---- hiệu ứng
  function burst(x, y, tone, done) {
    const r = el("circle", { cx: x, cy: y, r: 9, style: `fill:none;stroke:var(--${tone});stroke-width:2` });
    layer.fx.appendChild(r);
    anim({ from: 9, to: 44, dur: 440, ease: easeOut, step: (v) => {
      r.setAttribute("r", String(v));
      r.style.opacity = String(Math.max(0, 1 - (v - 9) / 35));
    }, done: () => { r.remove(); if (done) done(); } });
  }

  // Đường nối sáng: hạt chạy dọc cột từ bóng đèn xuống ô mục tiêu rồi lan vòng.
  function beam(i, j, tone) {
    const x = colC(i);
    const dot = el("circle", { cx: x, cy: SPINE_TOP, r: 5, style: `fill:var(--${tone});stroke:none` });
    layer.fx.appendChild(dot);
    anim({ from: SPINE_TOP, to: rowC(j), dur: 460, ease: easeOut, step: (v) => dot.setAttribute("cy", String(v)),
      done: () => burst(x, rowC(j), tone, () => dot.remove()) });
  }

  // Gói bản rõ hiện ra ngay miệng ô đích, trượt tới giữa ô rồi tắt thành bản mã tại chỗ.
  // Chip đi trong dải PKT_Y0..PKT_Y1 chứ không dọc theo cột: chạy dọc cột thì nhãn bay
  // đè lên khối tiêu đề ("khóa chung") và lên chữ trạng thái của ô — người học đọc thành
  // một bãi chữ lẫn nhau. Việc "cột cấp cho ô" đã có spine + beam + burst lo, ở đây chỉ
  // cần nói bản rõ biến thành bản mã đúng chỗ ô sáng.
  function payload(i, fromLabel, toLabel, tone) {
    const xEnd = colC(i);
    const x0 = PKT_X0(i);
    const wdt = 16 + fromLabel.length * 7;
    const g = el("g", { transform: `translate(${x0} ${PKT_Y0})` });
    g.append(
      el("rect", { x: -wdt / 2, y: -10, width: wdt, height: 20, rx: 10, style: `fill:var(--panel);stroke:var(--${tone});stroke-width:1.5` }),
      text(fromLabel, { y: 4, "text-anchor": "middle", style: "font-size:11.5px;font-weight:700;fill:var(--ink)" }),
    );
    g.style.opacity = "0";
    layer.fx.appendChild(g);
    anim({ from: 0, to: 1, dur: 220, step: (v) => { g.style.opacity = String(v); } });
    anim({ from: x0, to: xEnd, dur: 560, ease: easeOut, step: (v) => {
      const k = (v - x0) / (xEnd - x0);
      g.setAttribute("transform", `translate(${v} ${PKT_Y0 + (PKT_Y1 - PKT_Y0) * k})`);
    }, done: () => {
      g.remove();
      const out = text(toLabel, { x: xEnd, y: PKT_Y1 + 4, "text-anchor": "middle", style: `font-size:11.5px;font-weight:700;fill:var(--${tone})` });
      layer.fx.appendChild(out);
      anim({ from: 0, to: 1, dur: 200, ease: easeOut, step: (v) => { out.style.opacity = String(v); },
        done: () => anim({ from: 1, to: 0, dur: 420, step: (v) => { out.style.opacity = String(v); }, done: () => out.remove() }) });
    } });
  }

  function note(str, { warn = false, sub = null } = {}) {
    clear(layer.note);
    let lines = wrapWords(str, 100);
    if (sub) lines = lines.slice(0, 1);
    else lines = lines.slice(0, 2);
    const t = el("text", { x: W / 2, y: NOTE_Y, "text-anchor": "middle", class: warn ? "note warn" : "note" });
    lines.forEach((ln, k) => t.appendChild(el("tspan", { x: W / 2, dy: k === 0 ? 0 : 19 }, ln)));
    layer.note.appendChild(t);
    fade(t, { dur: 240 });
    if (sub) layer.note.appendChild(text(sub, { x: W / 2, y: NOTE_Y + 25, "text-anchor": "middle", class: "note sub" }));
  }

  function paintPanel(st) {
    clear(layer.panel);
    const p = PANEL;
    const idx = SCENARIOS.indexOf(st.sc) + 1;
    layer.panel.append(
      el("rect", { x: p.x, y: p.y, width: p.w, height: p.h, rx: 12, style: `fill:var(--bg);stroke:var(--${st.saviors.length ? "alice" : "eve"})` }),
      text(`kịch bản ${idx}/${SCENARIOS.length} — ${st.sc.label}`, { x: p.x + 16, y: p.y + 24, class: "cap big" }),
      text(`đòi “${goalList(st.demand)}” · ${st.sc.scene}`, { x: p.x + 16, y: p.y + 44, class: "cap" }),
    );
    wrapWords(`${st.verdict}.`, 112).slice(0, 2).forEach((ln, k) => layer.panel.appendChild(
      text(ln, { x: p.x + 16, y: p.y + 66 + k * 18, style: "font-size:11.5px;fill:var(--ink-2)" }),
    ));
    const tail = `${st.achievedCount}/${GOALS.length} mục tiêu đạt · ${st.litCells.length}/${CELL_TOTAL} ô được tô · ${st.onCount}/${MECHANISMS.length} cơ chế bật`;
    layer.panel.appendChild(text(tail, { x: p.x + p.w - 16, y: p.y + p.h - 10, "text-anchor": "end", class: "note sub" }));
  }

  // Dải Eve: chỉ vẽ khi kịch bản đặt khóa chung vào tay cô ta.
  function paintBand(st, animate) {
    clear(layer.band);
    const shared = MECHANISMS.map((m, i) => ({ m, i })).filter(({ m }) => m.keyMode === "shared" && s[m.id]);
    if (!st.sc.eveKey || !shared.length) return;
    const ex = 84;
    const reach = Math.max(...shared.map(({ i }) => colC(i)));
    layer.band.append(
      el("circle", { cx: ex, cy: BAND_Y, r: 15, style: "fill:var(--panel);stroke:var(--eve);stroke-width:2" }),
      text("K", { x: ex, y: BAND_Y + 5, "text-anchor": "middle", style: "font-size:12.5px;font-weight:700;fill:var(--eve)" }),
      text("Eve cầm khóa chung", { x: ex + 26, y: BAND_Y - 2, style: "font-size:12px;font-weight:700;fill:var(--eve)" }),
      text("đúng K mà MAC và mã hóa đang dùng", { x: ex + 26, y: BAND_Y + 14, class: "cap" }),
    );
    const wire = el("path", { d: `M${ex + 18} ${BAND_Y} L${reach} ${BAND_Y}`, class: "tap-line" });
    layer.band.appendChild(wire);
    for (const { i } of shared) {
      layer.band.append(
        el("path", { d: `M${colC(i)} ${BAND_Y} L${colC(i)} ${GRID_BOTTOM + 4}`, class: "tap-line" }),
        el("path", { d: `M${colX(i) + 46} ${GRID_BOTTOM + 10} l16 20 M${colX(i) + 62} ${GRID_BOTTOM + 10} l-16 20`, class: "slash" }),
      );
    }
    const travel = () => {
      const dot = el("circle", { cx: ex + 18, cy: BAND_Y, r: 4.5, style: "fill:var(--eve);stroke:none" });
      layer.band.appendChild(dot);
      anim({ from: ex + 18, to: reach, dur: 640, ease: easeInOut, step: (v) => dot.setAttribute("cx", String(v)),
        done: () => { dot.remove(); for (const { i } of shared) burst(colC(i), GRID_BOTTOM + 16, "eve"); } });
    };
    if (animate) travel();
    else for (const { i } of shared) layer.band.appendChild(el("circle", { cx: colC(i), cy: GRID_BOTTOM + 16, r: 5, style: "fill:var(--eve);stroke:none" }));
  }

  function ariaFor(st) {
    const rowsDesc = GOALS.map((g) => `${g.name}: ${st.achieved.includes(g.id) ? "đạt" : st.demand.includes(g.id) ? "thiếu, đúng cái kịch bản đang đòi" : "chưa có gì cấp"}`).join("; ");
    return `Ma trận ${GOALS.length} hàng mục tiêu nhân ${MECHANISMS.length} cột cơ chế. Đang bật ${st.onCount}/${MECHANISMS.length}: ${joinNames(st.on) || "chưa cơ chế nào"}. `
      + `${st.achievedCount}/${GOALS.length} mục tiêu đạt, thiếu ${goalList(st.missing) || "không mục tiêu nào"}. `
      + `Kịch bản ${st.sc.label} đòi ${goalList(st.demand)}; cơ chế cứu được: ${joinNames(st.saviors) || "không có"}. ${rowsDesc}.`;
  }

  const CELLSTYLE = {
    full: { rect: () => "fill:color-mix(in srgb, var(--alice) 24%, var(--panel));stroke:var(--alice)", word: "đủ", tint: "var(--alice)" },
    weak: { rect: () => "fill:color-mix(in srgb, var(--alice) 8%, var(--panel));stroke:var(--alice);stroke-dasharray:5 4", word: "mờ", tint: "var(--gold)" },
    shallow: { rect: () => "fill:color-mix(in srgb, var(--ink-2) 8%, var(--panel));stroke:var(--rule);stroke-dasharray:2 4", word: "chạm", tint: "var(--ink-2)" },
    dead: { rect: () => "fill:color-mix(in srgb, var(--eve) 12%, var(--panel));stroke:var(--eve);stroke-dasharray:5 4", word: "mất", tint: "var(--eve)" },
    none: { rect: () => "fill:var(--panel);stroke:var(--rule)", word: "—", tint: "var(--ink-2)" },
    off: { rect: () => "fill:var(--panel);stroke:var(--rule);stroke-dasharray:2 4", word: "", tint: "var(--ink-2)" },
  };

  function paintCells(st) {
    for (const m of MECHANISMS) {
      for (const g of GOALS) {
        const node = cellNode[`${m.id}|${g.id}`];
        const v = st.cell[`${m.id}|${g.id}`];
        const cs = CELLSTYLE[v] || CELLSTYLE.none;
        node.rect.setAttribute("style", cs.rect());
        node.rect.style.opacity = v === "off" ? "0.45" : "1";
        node.word.textContent = cs.word;
        node.word.style.fill = cs.tint;
        node.word.style.opacity = v === "none" ? "0.45" : "1";
      }
    }
  }

  function render(animate = true) {
    flush();
    clear(layer.fx);
    const st = derive(s);
    const late = (fn, ms) => {
      if (!animate || reducedMotion()) { fn(); return null; }
      const h = setTimeout(() => { timers = timers.filter((t) => t !== h); fn(); }, ms);
      timers.push(h);
      return h;
    };

    cols.forEach((c, i) => {
      const on = Boolean(s[c.m.id]);
      c.grp.style.opacity = on ? "1" : "0.55";
      c.glow.style.opacity = on ? "1" : "0";
      c.lamp.setAttribute("style", on
        ? `fill:var(--${c.tone});stroke:var(--${c.tone});stroke-width:2`
        : "fill:var(--panel);stroke:var(--rule);stroke-width:2;stroke-dasharray:3 3");
      const aimed = GOALS.map((g, j) => ({ g, j })).filter(({ g }) => st.cell[`${c.m.id}|${g.id}`] === "full" || st.cell[`${c.m.id}|${g.id}`] === "weak");
      if (!aimed.length) {
        c.spine.setAttribute("d", `M${colC(i)} ${SPINE_TOP} L${colC(i)} ${SPINE_TOP}`);
      } else {
        const depth = rowC(aimed[aimed.length - 1].j);
        if (animate) {
          c.spine.setAttribute("d", `M${colC(i)} ${SPINE_TOP} L${colC(i)} ${SPINE_TOP}`);
          anim({ from: SPINE_TOP, to: depth, dur: 520, ease: easeInOut, step: (v) => c.spine.setAttribute("d", `M${colC(i)} ${SPINE_TOP} L${colC(i)} ${v}`) });
        } else {
          c.spine.setAttribute("d", `M${colC(i)} ${SPINE_TOP} L${colC(i)} ${depth}`);
        }
        for (const { j } of aimed) layer.fx.appendChild(
          el("circle", { cx: colC(i), cy: rowC(j), r: 3.5, style: `fill:var(--panel);stroke:var(--${c.tone});stroke-width:1.5` }),
        );
      }
    });

    paintCells(st);

    rows.forEach((r, j) => {
      const g = GOALS[j];
      const ok = st.achieved.includes(g.id);
      const need = st.demand.includes(g.id);
      r.dot.setAttribute("style", ok
        ? "fill:var(--alice);stroke:var(--alice);stroke-width:2"
        : need
          ? "fill:var(--panel);stroke:var(--eve);stroke-width:2;stroke-dasharray:3 3"
          : "fill:var(--panel);stroke:var(--rule);stroke-width:2");
      r.label.style.fill = need ? "var(--gold)" : "var(--ink)";
      layer.dimRows[j].style.opacity = step >= 1 && !need ? "0.66" : "0";
    });
    MECHANISMS.forEach((m, i) => {
      layer.dimCols[i].style.opacity = step >= 1 && !s[m.id] ? "0.66" : "0";
    });

    paintPanel(st);
    paintBand(st, animate);
    stage.setAttribute("aria-label", ariaFor(st));

    // Hạt chạy trên đường nối của mọi cột đang bật — diễn hoạ thật cho việc "cột sáng".
    if (animate && step >= 2) {
      let k = 0;
      for (const key of st.litCells) {
        const [mid, gid] = key.split("|");
        const i = MECHANISMS.findIndex((m) => m.id === mid);
        const j = GOALS.findIndex((g) => g.id === gid);
        late(() => beam(i, j, st.cell[key] === "dead" ? "eve" : TONE[i]), 200 + k * 190);
        k += 1;
      }
    }

    // Bước mở: gói bản rõ vẫn hiện ở ô của cột mã hóa để nói "ai cũng tưởng thế là xong".
    if (animate && step === 0 && s.mahoa) late(() => payload(0, "bản rõ", "bản mã", "alice"), 300);

    // Bước bốn hàng: chưa cột nào bật, nên diễn hoạ là dải quét lần lượt từng hàng.
    if (animate && step === 1) {
      GOALS.forEach((g, j) => {
        const r = el("rect", { x: 44, y: rowY(j) - 4, width: 140, height: CELLH + 8, rx: 10, style: "fill:color-mix(in srgb, var(--gold) 12%, var(--panel));stroke:var(--gold)" });
        r.style.opacity = "0";
        layer.fx.appendChild(r);
        late(() => anim({ from: 0, to: 1, dur: 340, ease: easeOut, step: (v) => {
          r.style.opacity = String(0.85 * v);
          r.setAttribute("width", String(140 + 672 * v));
        }, done: () => anim({ from: 0.85, to: 0, dur: 260, step: (v) => { r.style.opacity = String(v); }, done: () => r.remove() }) }), j * 330);
      });
    }

    if (step === 0) {
      note(`bảng ${GOALS.length} × ${MECHANISMS.length}: ${st.onCount} cơ chế bật, ${st.achievedCount}/${GOALS.length} mục tiêu đạt`, {
        sub: `còn thiếu ${st.missing.length} hàng — ${goalList(st.missing) || "hàng nào cũng đã có người cấp"}`,
      });
    } else if (step === 1) {
      note(`kịch bản “${st.sc.label}” chỉ đòi “${goalList(st.demand)}”, mấy hàng kia bị phủ mờ`, {
        sub: "kéo slider để đổi tình huống: bảng đổi kết luận theo tập hợp, không theo trí nhớ của người viết",
      });
    } else if (step === 2) {
      note(st.saviors.length
        ? `${proseOf("mahoa")} chặn được “${st.sc.label}”: ô “${gname("bi-mat")}” đặc vì nó dựa trên ${keyPhrase(MECH_BY.mahoa)}`
        : `${proseOf("mahoa")} không chặn được “${st.sc.label}”: ô “${gname("bi-mat")}” đang ở mức ${stateWord(st.cell["mahoa|bi-mat"])}`, {
        sub: `${st.missing.length} hàng kia vẫn trắng — ${st.missing.map((id) => `“${gname(id)}”`).join(", ")} nằm ngoài năng lực mà cột này khai`,
      });
      if (animate && s.mahoa) late(() => payload(0, "bản rõ", "bản mã", "alice"), 240);
    } else if (step === 3) {
      note(`ô toàn vẹn chỉ xanh mờ vì ${weakWhy(MECH_BY.bam)}: phát hiện sửa đổi tình cờ, không chống được cố ý`, { warn: true });
    } else if (step === 4) {
      note(`${proseOf("mac")} lấp “${gname("toan-ven")}” ở mức ${stateWord(st.cell["mac|toan-ven"])} và thêm “${gname("xac-thuc")}” ở mức ${stateWord(st.cell["mac|xac-thuc"])}`, {
        sub: `ô “${gname("khong-phu-nhan")}” cột này ${st.cell["mac|khong-phu-nhan"] === "shallow" ? "chỉ chạm tới: Bob cũng cầm K nên ký thay được" : "vẫn trống"}, mà MAC đắt gấp vài lần mã hóa cho cùng một việc`,
      });
    } else if (step === 5) {
      note(st.doomed.length
        ? `${joinNames(st.doomed)} gãy: Eve không phá thuật toán, cô ta cầm đúng ${keyPhrase(MECH_BY.mac)}`
        : `chưa cột khóa chung nào bật nên chưa thấy gãy — bật ${proseOf("mac")} rồi nhìn lại dải đỏ`, { warn: true });
    } else {
      note(st.complete
        ? `bảng kín: ${st.achievedCount}/${GOALS.length} mục tiêu đạt, ô “${gname("khong-phu-nhan")}” chỉ do ${proseOf("chuky")} cấp`
        : `bảng chưa kín: ${st.achievedCount}/${GOALS.length} đạt, thiếu ${goalList(st.missing)} — bấm “Bật tất cả bốn cơ chế”`, { warn: !st.complete });
    }
    return st;
  }

  // main.js đọc tham số từ DOM, nên mỗi khi mô hình tự đổi trạng thái phải ghi ngược lại.
  function syncControls() {
    const box = document.getElementById("controls");
    if (!box) return null;
    for (const m of MECHANISMS) {
      const cb = box.querySelector(`input[data-id="${m.id}"]`);
      if (cb) cb.checked = Boolean(s[m.id]);
    }
    const rg = box.querySelector('input[data-id="sc"]');
    if (rg) {
      rg.value = String(N(s.sc));
      const out = box.querySelector('[data-out="sc"]');
      if (out) out.textContent = scAt(s.sc).label;
    }
    return box;
  }

  build();
  render(false);

  return {
    setStep(i, { animate = true } = {}) {
      step = Math.max(0, Math.min(steps.length - 1, i));
      if (steps[step].preset) s = { ...s, ...steps[step].preset };
      syncControls();
      return render(animate);
    },
    setParams(patch) {
      s = { ...s, ...patch };
      s.sc = N(s.sc);
      return render(true);
    },
    get state() { return { ...s }; },
    get derived() { return derive(s); },
    step: () => step,
    telemetry() {
      const st = derive(s);
      return [
        { k: "cơ chế đang bật", v: `${st.onCount}/${MECHANISMS.length}` },
        { k: "ô được tô", v: `${st.litCells.length}/${CELL_TOTAL}` },
        { k: "mục tiêu đạt", v: `${st.achievedCount}/${GOALS.length}` },
        { k: "mục tiêu thiếu đầu tiên", v: st.firstMissing, tone: st.missing.length ? "bad" : "ok" },
        { k: "kịch bản hiện tại", v: st.sc.label },
        { k: "cơ chế cứu được", v: st.saviors.length ? joinNames(st.saviors) : "không có", tone: st.saviors.length ? "ok" : "bad" },
        { k: "vô hiệu vì lộ khóa", v: st.doomed.length ? joinNames(st.doomed) : "không", tone: st.doomed.length ? "bad" : "" },
        { k: "kết luận", v: st.complete ? "đủ cả bốn mục tiêu" : `chưa đủ: thiếu ${goalList(st.missing)}`, tone: st.complete ? "ok" : "bad" },
      ];
    },
    // Nút "Bật tất cả bốn cơ chế": main.js chỉ nối engine.brute() cho một nút duy nhất.
    brute() {
      for (const m of MECHANISMS) s = { ...s, [m.id]: true };
      const box = syncControls();
      if (box) box.dispatchEvent(new Event("input"));
      else render(true);
      const st = derive(s);
      return { on: st.onCount, goals: st.achievedCount, lit: st.litCells.length };
    },
    render,
    destroy() { flush(); clear(stage); },
  };
}
