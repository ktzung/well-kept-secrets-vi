// Cổng kiểm tĩnh cho "Bí Mật Giữ Gìn": chạy `node scripts/qa.mjs` từ gốc dự án.
// Mọi phép đo đều đọc tệp thật trên đĩa, không tin lời báo cáo của người viết code.
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative, extname } from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = join(import.meta.dirname, "..");
const TEXT_EXT = new Set([".html", ".css", ".js", ".mjs", ".md", ".txt"]);
const SKIP_DIR = new Set([".git", "node_modules", ".github"]);
// Bỏ qua chính cổng kiểm và văn bản giấy phép: chúng chứa chuỗi cấm một cách cố ý.
const SKIP_NAME = new Set(["qa.mjs", "manifest.json", "OFL-jetbrainsmono.txt", "OFL-bevietnampro.txt"]);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (!SKIP_DIR.has(name)) walk(p, out);
    } else if (TEXT_EXT.has(extname(name)) && !SKIP_NAME.has(name)) out.push(p);
  }
  return out;
}

const files = walk(ROOT).map((p) => ({ path: p, rel: relative(ROOT, p), text: readFileSync(p, "utf8") }));
const byRel = new Map(files.map((f) => [f.rel, f]));
const results = [];
function check(name, detail, bad) {
  results.push({ name, detail, ok: bad.length === 0, bad });
}

// 1) Ký tự CJK lẫn vào văn bản tiếng Việt — lỗi hệ thống khi sinh văn bản tự động.
// So theo codepoint thay vì regex chứa glyph CJK: chính tệp nguồn viết ra glyph
// là rủi ro (dễ bị sửa nhầm/ẩn đi), còn dãy số thì đọc được bằng mắt.
const CJK_RANGES = [[0x3000, 0x303f], [0x3400, 0x4dbf], [0x4e00, 0x9fff], [0xac00, 0xd7af], [0xf900, 0xfaff], [0xff00, 0xffef]];
const isCJK = (cp) => CJK_RANGES.some(([lo, hi]) => cp >= lo && cp <= hi);
const cjkHits = [];
for (const f of files) {
  f.text.split("\n").forEach((line, i) => {
    [...line].forEach((ch, col) => {
      const cp = ch.codePointAt(0);
      if (isCJK(cp)) cjkHits.push(`${f.rel}:${i + 1}:${col + 1} “${ch}” U+${cp.toString(16).toUpperCase()} · ${line.trim().slice(0, 60)}`);
    });
  });
}
check("Không lẫn ký tự CJK", `${files.length} tệp, ${cjkHits.length} vị trí`, cjkHits);

// 2) Chữ Anh sót trong lời Việt. Chỉ đo giá trị chuỗi đã dịch, không đo tên khoá JS
//    (next/prev là tên biến hợp lệ).
const EN = /\b(the|and|click|next step|previous step|step \d|secret key|chapter|lesson|coming soon)\b/gi;
const enHits = [];
for (const rel of ["index.html", "src/i18n/vi.js"]) {
  const f = byRel.get(rel);
  if (!f) { enHits.push(`thiếu tệp ${rel}`); continue; }
  const values = rel.endsWith(".js")
    ? [...f.text.matchAll(/(?::\s*|" )(("[^"]*")|(`[^`]*`))(?=[,\n}])/g)].map((m) => m[2] || m[1])
    : [...f.text.matchAll(/>([^<>]+)</g)].map((m) => m[1]);
  values.forEach((v) => {
    const clean = v.replace(/\b(Alice|Bob|Eve|MIT|SVG|CSS|HTML|OFL|GitHub|Pages|TLS|Diffie|Hellman|p|g|a|b)\b/g, " ").replace(/<[^>]*>/g, " ");
    for (const m of clean.matchAll(EN)) enHits.push(`${rel} · “${m[0]}” trong: ${clean.trim().slice(0, 60)}`);
  });
}
check("Không sót chữ Anh trong lời Việt", `${enHits.length} vị trí`, enHits);

// 3) Đường nội bộ trỏ tới nơi có thật. Bỏ mẫu chuỗi có `${` — đó là khuôn, không phải link.
const { chapters, lessonFiles } = await import(pathToFileURL(join(ROOT, "src/data/course.js")).href);
const lessonIds = new Set(chapters.flatMap((c) => c.lessons.map((l) => l.id)));
const routeNames = new Set(["gioi-thieu"]);
const linkHits = [];
for (const f of files) {
  for (const m of f.text.matchAll(/href="#\/([^"'\s]+)"/g)) {
    const target = m[1];
    if (target.includes("${")) continue;
    if (!lessonIds.has(target) && !routeNames.has(target)) linkHits.push(`${f.rel} → #/${target} (không có bài/trang này)`);
  }
}
// Mỗi bài built phải có khai báo nạp và tệp module thật trên đĩa; ngược lại không được
// có bài chưa built mà đã trỏ tệp, hoặc tệp mồ côi không ai nạp.
const builtIds = chapters.flatMap((c) => c.lessons.filter((l) => l.built).map((l) => l.id));
for (const id of builtIds) {
  const file = lessonFiles[id];
  if (!file) linkHits.push(`bài built "${id}" thiếu khai báo trong lessonFiles của course.js`);
  else if (!existsSync(join(ROOT, "src/lessons", `${file}.js`))) linkHits.push(`bài built "${id}" trỏ tới src/lessons/${file}.js chưa tồn tại`);
}
for (const id of Object.keys(lessonFiles)) {
  if (!builtIds.includes(id)) linkHits.push(`lessonFiles "${id}" trỏ tới bài chưa đánh dấu built`);
}
for (const f of files) {
  if (!f.rel.startsWith("src/lessons/")) continue;
  const id = f.rel.slice("src/lessons/".length, -3);
  if (!Object.keys(lessonFiles).includes(id)) linkHits.push(`${f.rel} là module mồ côi, không bài nào trong course.js nạp`);
}
check("Liên kết nội bộ khớp dữ liệu", `${linkHits.length} chỗ gãy`, linkHits);

// 4) Không phụ thuộc CDN. Chỉ tính tài nguyên nạp (script/link/img/url()); thẻ <a>
//    ra ngoài là liên kết tham khảo, không phải request lúc tải trang.
const cdnHits = [];
for (const f of files) {
  for (const m of f.text.matchAll(/<(script|link|img|iframe|source)\b[^>]*?(?:src|href)=["'](https?:)?\/\/[^"']+["']/g)) {
    cdnHits.push(`${f.rel} nạp ${m[0].slice(0, 90)}`);
  }
  for (const m of f.text.matchAll(/url\(\s*["']?(https?:)?\/\/[^)]+\)/g)) cdnHits.push(`${f.rel} CSS nạp ${m[0].slice(0, 90)}`);
  for (const m of f.text.matchAll(/@import\s+[^;]+/g)) cdnHits.push(`${f.rel} ${m[0].slice(0, 90)}`);
}
const css = byRel.get("assets/styles.css");
for (const m of css.text.matchAll(/url\("\.\/([^"]+)"\)/g)) {
  if (!existsSync(join(ROOT, "assets", m[1]))) cdnHits.push(`assets/styles.css trỏ tới tệp không tồn tại: ${m[1]}`);
}
const creditLinks = [...(byRel.get("index.html").text.matchAll(/<a href="(https?:\/\/[^"]+)"/g))].map((m) => m[1]);
check("Chạy tĩnh, không gọi CDN", `${cdnHits.length} request ngoài; ${creditLinks.length} liên kết tham khảo trong footer`, cdnHits);

// 5) Tệp bắt buộc cho Pages, cho giấy phép, và font phải được khai báo.
const required = [".nojekyll", ".gitignore", "index.html", "assets/styles.css", "src/main.js", "LICENSE", "README.md", "ATTRIBUTION.md", "THIRD_PARTY_NOTICES.md", "robots.txt", ".github/workflows/qa.yml"];
const missHits = required.filter((r) => !existsSync(join(ROOT, r)));
for (const name of readdirSync(join(ROOT, "assets/fonts")).filter((f) => f.endsWith(".woff2"))) {
  if (!css.text.includes(`./fonts/${name}`)) missHits.push(`font ${name} chứa trên đĩa nhưng CSS không khai báo @font-face`);
}
for (const name of ["OFL-jetbrainsmono.txt", "OFL-bevietnampro.txt"]) {
  if (!existsSync(join(ROOT, "assets/fonts", name))) missHits.push(`thiếu văn bản OFL: assets/fonts/${name}`);
}
check("Đủ tệp bắt buộc", missHits.length ? `${missHits.length} thiếu` : `${required.length} tệp + ${readdirSync(join(ROOT, "assets/fonts")).filter((f) => f.endsWith(".woff2")).length} font khai báo đủ`, missHits);

// 6) Tương phản WCAG 2.2 AA đo từ đúng cặp hex phát hành.
function toRgb(input) {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(input.trim());
  if (!m) throw new Error(`màu không hợp lệ: ${input}`);
  const digits = m[1];
  const parts = digits.length === 3 ? [...digits].map((c) => c + c) : digits.match(/../g);
  return parts.map((p) => parseInt(p, 16));
}
function lum(rgb) {
  const f = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
}
function contrast(a, b) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
function tokens(block) {
  const o = {};
  for (const m of block.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{3,6})\b/g)) o[`--${m[1]}`] = m[2];
  return o;
}
const light = tokens(/:root \{([\s\S]*?)\n\}/.exec(css.text)[1]);
const dark = tokens(/html\[data-theme="dark"\] \{([\s\S]*?)\n\}/.exec(css.text)[1]);
const pairs = [
  ["--ink", "--bg", 4.5, "chữ thân bài"],
  ["--ink-2", "--bg", 4.5, "chữ phụ"],
  ["--ink", "--panel", 4.5, "chữ trên bảng"],
  ["--ink-2", "--panel", 4.5, "nhãn trên bảng"],
  ["--gold", "--panel", 4.5, "số khóa màu vàng"],
  ["--alice", "--panel", 3, "nhãn Alice"],
  ["--bob", "--panel", 3, "nhãn Bob"],
  ["--eve", "--panel", 3, "nhãn Eve"],
  ["--focus", "--bg", 3, "vòng focus"],
];
const contrastRows = [];
const contrastFails = [];
for (const [theme, vars] of [["Giấy", light], ["Đêm", dark]]) {
  for (const [fg, bg, need, label] of pairs) {
    const c = contrast(toRgb(vars[fg]), toRgb(vars[bg]));
    contrastRows.push(`${theme} ${label} ${c.toFixed(2)}:${need}`);
    if (c < need) contrastFails.push(`${theme} · ${label} ${fg}(${vars[fg]})/${bg}(${vars[bg]}) = ${c.toFixed(2)} < ${need}`);
  }
}
check("Tương phản đạt ngưỡng WCAG", contrastRows.join("  "), contrastFails);

// 7) Chữ giả và khuôn Liquid sót. "{{" chỉ đáng ngại khi đúng là biểu thức Liquid;
//    tài liệu trong docs/ được phép nói tới chính các chuỗi cấm.
const todoHits = [];
for (const f of files) {
  if (f.rel.startsWith("docs/")) continue;
  f.text.split("\n").forEach((line, i) => {
    if (/\b(TODO|TBD|FIXME|Lorem ipsum|Chưa có nội dung)\b/.test(line)) todoHits.push(`${f.rel}:${i + 1} ${line.trim().slice(0, 70)}`);
    if (/\{\{\s*[\w.]/.test(line)) todoHits.push(`${f.rel}:${i + 1} biểu thức Liquid chưa render: ${line.trim().slice(0, 60)}`);
  });
}
check("Không có chữ giả / Liquid {{ }}", `${todoHits.length} chỗ`, todoHits);

// 8) Kích thước tải trang. Bài học nạp bằng import() động nên một lần mở trang chỉ nạp
//    khung + MỘT bài; lấy bài nặng nhất làm trường hợp xấu thay vì cộng cả kho bài.
const core = ["index.html", "assets/styles.css", "src/main.js", "src/lib/stage.js", "src/lib/modmath.js", "src/data/course.js", "src/i18n/vi.js"];
const lessonSizes = builtIds
  .map((id) => `src/lessons/${lessonFiles[id]}.js`)
  .filter((p) => existsSync(join(ROOT, p)))
  .map((p) => [p, statSync(join(ROOT, p)).size])
  .sort((a, b) => b[1] - a[1]);
const worst = lessonSizes[0] || ["(chưa có bài nào)", 0];
const sizes = [...core.map((p) => [p, statSync(join(ROOT, p)).size]), worst];
const fontFiles = readdirSync(join(ROOT, "assets/fonts")).filter((f) => f.endsWith(".woff2"));
const fonts = fontFiles.map((f) => statSync(join(ROOT, "assets/fonts", f)).size);
const prose = sizes.reduce((n, [, s]) => n + s, 0);
const total = prose + fonts.reduce((n, s) => n + s, 0);
const budget = 400 * 1024;
const fontKB = (fonts.reduce((n, s) => n + s, 0) / 1024).toFixed(1);
check("Tải một trang < 400 KB", `${(total / 1024).toFixed(1)} KB (chữ ${((total - fonts.reduce((n, s) => n + s, 0)) / 1024).toFixed(1)} + font ${fontKB}; ${lessonSizes.length} bài đã dựng, bài nặng nhất ${worst[0]} ${(worst[1] / 1024).toFixed(1)} KB)`, total > budget ? [`${(total / 1024).toFixed(0)} KB vượt ngưỡng`] : []);

const failed = results.filter((r) => !r.ok);
for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}  —  ${r.detail}`);
console.log(`\n${results.length - failed.length}/${results.length} cổng đạt.`);
if (failed.length) {
  for (const r of failed) console.log(`\n--- ${r.name}\n${r.bad.slice(0, 25).join("\n")}`);
  process.exitCode = 1;
}
