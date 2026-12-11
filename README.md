# Bí Mật Giữ Gìn — học mật mã bằng hình động, tiếng Việt

Trang tĩnh thuần (HTML + CSS + ES modules), không build, không bundler, không CDN,
chạy trực tiếp trên GitHub Pages. Mỗi bài học là một sơ đồ SVG động mà người học
tự bước qua từng trạng thái và tự đổi tham số — số liệu trên hình và lời giảng
đều do mô hình toán tính lại tại thời điểm xem.

## 1. Sản phẩm này là gì, và không phải gì

Dự án tái tạo **hình thức** trình bày của
[Well-Kept Secrets](https://well-kept-secrets.vercel.app/) (Dilum Sanjaya) cho bối
cảnh lớp học: một bài = một chuỗi bước có sơ đồ động. Trang gốc **không công khai
mã nguồn và không có giấy phép tái sử dụng**, đồng thời **đã có bản tiếng Việt
chính thức miễn phí**. Vì vậy đây **không phải bản dịch hay bản sao**: toàn bộ lời
giảng, sơ đồ, mô hình và lộ trình do dự án tự viết. Căn cứ chi tiết:
`docs/SOURCE_AND_LICENSE_AUDIT.md`, `ATTRIBUTION.md`.

Lý do bản này tồn tại: chạy trên GitHub Pages của học phần, không phụ thuộc host
người khác, nhúng được vào học liệu, văn phong theo mạch lớp (xưng hô "các bạn").

## 2. Phân tích trang gốc (Phase 1)

Tám tài liệu phân tích, đo từ trang thật bằng Playwright + đọc bundle:

| Tệp | Nội dung |
|---|---|
| `docs/WEBSITE_ANALYSIS.md` | Kiến trúc Vite SPA, hash routing, bundle 1,485 MB |
| `docs/SITEMAP.md` | 80 slug quan sát được, gom theo chương |
| `docs/DESIGN_SYSTEM.md` | Nền chữ, lưới, nhịp 4px, bảng màu nhân vật |
| `docs/ANIMATION_INVENTORY.md` | 208 transition vs 20 keyframe → suy ra tween theo trạng thái |
| `docs/INTERACTION_INVENTORY.md` | Điều khiển, phím tắt, cơ chế bước |
| `docs/CONTENT_INVENTORY.md` | Cấu trúc lời giảng từng bước |
| `docs/RECONSTRUCTION_PLAN.md` | Vì sao chọn ES modules tĩnh thay vì Vite + React |
| `docs/VIETNAMESE_GLOSSARY.md` | Bảng thuật ngữ bắt buộc dùng thống nhất |

## 3. Quyết định kiến trúc

| Lựa chọn | Quyết định | Vì sao |
|---|---|---|
| Build | Không có | Trang phải mở được bằng `file://` và phục vụ nguyên trạng; thêm bước build là thêm chỗ hỏng |
| Module | ES modules thuần có import map-free | Trình duyệt hiện đại hỗ trợ trực tiếp; không cần bundler cho ~8 tệp |
| Routing | Hash (`#/bai/buoc`) | GitHub Pages không hỗ trợ rewrite; hash hoạt động cả khi mở tệp local |
| Vẽ | SVG thuần + một vòng `requestAnimationFrame` chung | Không nạp Three.js/D3; sơ đồ cần chính xác từng ký hiệu, SVG cắt lớp phù hợp hơn canvas |
| Trạng thái | Mô hình số học là nguồn sự thật duy nhất | Lời giảng sinh từ hàm, không gõ tay con số → hết lệch số |
| Font | Tự chứa woff2 subset latin + vietnamese | Phụ thuộc CDN là lỗi phải sửa |
| Nền sáng/tối | `data-theme` + `localStorage`, quyết định trước khi vẽ | Tránh loá trắng |

## 4. Cấu trúc tệp

```
index.html              khung trang: nav, nút đêm/giấy, <main id="content">
assets/styles.css       tokens + bố cục ba cỡ màn hình + kiểu cho SVG
assets/fonts/           8 tệp woff2 OFL + manifest.json + 2 văn bản OFL.txt
src/main.js             router, dựng trang, điều khiển, phím tắt, huỷ bài cũ
src/lib/stage.js        sân khấu SVG: el/text/tween/fade, một rAF, tôn trọng reduced-motion
src/lib/modmath.js      modPow, discreteLog, order, powerCycle, bits, bruteSeconds, humanSeconds
src/data/course.js      6 chương × lộ trình bài học (built: true mới có liên kết)
src/i18n/vi.js          nhãn giao diện tiếng Việt
src/lessons/trao-doi-khoa.js   bài đã dựng: 7 bước, 6 điều khiển, bảng số liệu
scripts/qa.mjs          cổng kiểm 8 mục
docs/                   9 tài liệu phân tích + thiết kế
.github/workflows/qa.yml      chạy cổng kiểm khi push
```

## 5. Hệ thống thiết kế

Hai bảng màu phát hành (`Giấy` và `Đêm`) dùng đúng token trong `assets/styles.css`:

| Token | Giấy | Đêm | Vai trò |
|---|---|---|---|
| `--bg` | `#f4efe4` | `#14161a` | nền trang |
| `--panel` | `#fbf7ee` | `#1c1f25` | bảng, khung hình |
| `--ink` | `#22252b` | `#e8e4d9` | chữ thân bài |
| `--ink-2` | `#6a6255` | `#a9a294` | chữ phụ, nhãn |
| `--rule` | `#d9cfba` | `#313640` | viền, vạch |
| `--alice` | `#2f6f5e` | `#6fc2a8` | nhân vật Alice |
| `--bob` | `#9a5b2f` | `#e0a06a` | nhân vật Bob |
| `--eve` | `#8c2f39` | `#e0798a` | nhân vật Eve |
| `--gold` | `#8a6d1f` | `#d8b451` | khóa chung, điểm nhấn |
| `--focus` | `#1b5fa8` | `#7ab6ff` | vòng focus bàn phím |

Chữ: Be Vietnam Pro cho thân bài, JetBrains Mono cho số và nhãn sơ đồ. Nhịp dọc
4px. Ba cỡ bố cục theo `@media`: ≥1200px hai cột, 720–1199px xếp chồng (hình
trên, chữ dưới), <720px một cột gọn.

## 6. Engine hoạt hình

`src/lib/stage.js` chạy **một** vòng `requestAnimationFrame` cho cả trang:

- `tween({from,to,dur,ease,step,done})` — nội suy thuộc tính; `dur = 0` hoặc
  `prefers-reduced-motion: reduce` thì nhảy thẳng trạng thái cuối.
- Vòng lặp tự dừng khi `jobs` rỗng, và dừng hẳn khi tab ẩn
  (`visibilitychange`) — không đốt pin nền.
- `cancelAll()` và `destroy()` của bài học dọn việc dở khi rời trang.
- Nhịp diễn hoạ: nhảy mũ 70–620 ms/bước tuỳ số bước, gói bay 900 ms, mờ dần 420 ms.
  Đủ chậm để mắt theo từng chấm trên ảnh dải 100 ms nhưng không trễ nhịp đọc.

Không dùng keyframe CSS cho diễn hoạ logic; CSS chỉ có transition nhỏ cho nút.

## 7. Nội dung đã dựng

**Trao đổi khóa** (Diffie–Hellman), 7 bước:

1. Hai người chưa từng gặp nhau — đặt vấn đề.
2. p và g công khai, không ai phải giấu — vòng số học mod p xuất hiện.
3. Mỗi người giữ một số mũ — chiều thuận/nghịch của bài toán.
4. Bí mật nhân với công khai — Alice và Bob nhảy mũ trên vòng, ghim A và B.
5. A và B đi qua đường hở — gói bay hai chiều, Eve chụp được A, B nhưng không có a, b.
6. Hai phép tính khác nhau, một kết quả — `g^(ab) mod p` khớp nhau.
7. Eve chịu khó đếm — nút "Đếm thử như Eve" chạy `discreteLog` thật; bật "Eve chặn
   giữa" để xem hai kênh giả mạo cho hai khóa khác nhau.

Số liệu thật: `p ∈ {11,17,23,29,37,47}` đổi bằng slider, `g`, `a`, `b` đổi được,
chu kỳ của `g` tính bằng `order()`, số lần nhảy của Eve lấy từ `discreteLog` có
trần 200.000 phép thử và báo thẳng khi chạm trần. Bảng "Số liệu đang chạy" luôn
chạy `modPow` hai phía và in `khớp`/`LỖI MÔ HÌNH` — không có số gõ tay.

24 bài còn lại trong lộ trình hiển thị dưới dạng dòng chữ trần kèm nhãn
"trong lộ trình", **không** là nút bấm giả.

## 8. Quốc tế hoá

Toàn bộ chữ giao diện tập trung ở `src/i18n/vi.js`; lời giảng nằm trong từng bài.
Trang chỉ có tiếng Việt (`<html lang="vi">`) — không làm 22 locale như bản gốc vì
đối dùng là một lớp. Thuật ngữ theo `docs/VIETNAMESE_GLOSSARY.md`; cổng kiểm số 1
và 2 của `scripts/qa.mjs` chặn ký tự CJK lẫn vào và chữ Anh sót trong lời Việt.

## 9. Accessibility — WCAG 2.2 AA

- Tỷ lệ tương phản đo bằng chính cổng kiểm (mục 6), ngưỡng AA: 4.5:1 cho chữ
  thường, 3:1 cho nhãn lớn/đồ hoạ và vòng focus.
- `<a class="skip">` bỏ qua tới nội dung chính; landmark `header/nav/main/footer`.
- Mọi nút có `aria-label`; sơ đồ SVG là `role="img"` với `aria-label` sinh từ
  trạng thái: `"Sơ đồ trao đổi khóa Diffie–Hellman với p=23, g=5. Alice công bố 9,
  Bob công bố 8, khóa chung 13."`
- Bảng số liệu là `<table>` thật, đọc được theo hàng.
- Focus-visible 2px `--focus`, offset 2px; không khoá outline ở trạng thái chuột.
- Phím điều hướng: `←` `→` lần bước, số `1`–`9` nhảy bước, `R` chơi lại; tắt khi
  con trỏ đang ở trong `input` để không cướp phím của slider.
- `prefers-reduced-motion`: toàn bộ tween nhảy thẳng trạng thái cuối, không fade.
- Cỡ chữ thân bài không khoá tuyệt đối; tiêu đề co giãn qua `clamp()`.
- Vùng bấm chấm điều hướng 24×24 theo WCAG 2.2.2; chấm nhìn vẫn 10 px, phần mở rộng
  là hộp vô hình. Lighthouse accessibility 100 cả desktop lẫn mobile (mục 11).

## 10. Kiểm thử

```bash
node scripts/qa.mjs              # 8 cổng tĩnh
node ../_tools/wks-vi/qa-site.mjs    # đo trang thật bằng Playwright (bên ngoài repo)
node ../_tools/wks-vi/qa-type.mjs    # chữ tràn khung / đè nhau trên hình SVG
node ../_tools/wks-vi/live-check.mjs # xác minh bản đã publish trên GitHub Pages
```

Cổng tĩnh: CJK, chữ Anh sót, liên kết nội bộ khớp `course.js`, không CDN, đủ tệp
bắt buộc, tương phản, không chữ giả/`{{`, tổng tải < 400 KB.

Đo động (6 cỡ 1440×900, 1280×800, 1024×768, 768×1024, 390×844, 360×800): lỗi
console, `scrollWidth == innerWidth` (không tràn ngang), mỗi nút đổi được trạng
thái, slider kéo làm số vạch vòng đổi, bật Eve tách khoá, và dải 12 khung cắt theo
vùng dây thật — chuyển động khẳng định bằng Δ pixel đo trên chính dải chứa vật bay
(không phải nhìn bằng mắt).

Cổng chữ SVG lấy 8 mẫu dọc lượt hoạt hình cho từng bước, so hộp chữ với khung
`#stage` và với nhau: bắt được hai lỗi mà ảnh tĩnh không thấy — gói B→A dùng inset
một chiều nên bay ra ngoài mép, và hẹn giờ của lần vẽ trước không bị hủy nên sinh
gói mồ côi đè chữ.

Regression hình ảnh: ba ảnh chuẩn (trang mở đầu, bước 4, bước 7 có Eve) chụp ở
`reduced-motion` cho kết quả tất định, lưu trong `_tools/wks-vi/baseline/`, mỗi lần
chạy sau so từng pixel với dung sai 8/kênh. Lần gần nhất: 0,0% khác trên cả ba ảnh.

## 11. Hiệu năng

Lighthouse 12 chạy trên Chrome thật, đo `#/trao-doi-khoa/1`, cache tắt (2026-12-11):

| Cấu hình | Performance | Accessibility | Best Practices | SEO | FCP | LCP | CLS |
|---|---|---|---|---|---|---|---|
| Desktop | 100 | 100 | 100 | 100 | 0,2 s | 0,5 s | 0,05 |
| Mobile (mô phỏng, CPU 4×) | 97–99 | 100 | 100 | 100 | 0,9 s | 0,9–2,0 s | 0–0,11 |

Ba lần chạy mobile cho CLS 0,108 / 0 / 0,108: dao động là thật, không phải số lẻ —
nó phụ thuộc việc JS kịp vẽ trước nhịp đầu tiên hay không. Đã sửa hai nguồn nhảy
bố cục lớn (`#stage` giữ chỗ theo `aspect-ratio`, khung chờ giữ chiều cao cột lời
giảng và `main` giữ một màn hình chỗ); phần còn lại thuộc bản chất trang dựng bằng JS.

Tải trang thực đo: xem kết quả mục 8 của `node scripts/qa.mjs` (in KB từng tệp).
Không có ảnh raster, không video, không font icon; font chỉ nạp subset latin +
vietnamese (~90 KB). HTML/CSS/JS ≈ 60 KB chưa nén. Một request CSS, một request
module gốc, các module khác nạp theo cây import; riêng bài học nạp bằng
`import()` động khi mở bài.

Lighthouse còn gợi ý nén CSS/JS (≈2 + 5 KiB) và đặt cache header (≈129 KiB): dự án
cố ý không có bước build nên không nén; còn cache header do GitHub Pages cấp, không
nằm trong tệp repo — server local dùng để đo không gửi header nào nên con số đó là
của chỗ đo, không phải của bản publish.

## 12. Triển khai GitHub Pages — đã live

- Địa chỉ: **https://ktzung.github.io/well-kept-secrets-vi/** — repo công khai
  `ktzung/well-kept-secrets-vi`, nhánh `main`, nguồn **Deploy from a branch**
  (`build_type: legacy`) → `/ (root)`, **không bật Jekyll** (`.nojekyll` đã có sẵn;
  nếu bật, mọi trang 404 vì Jekyll render cả `.md` trong `docs/`).
- Base path `/well-kept-secrets-vi/`: không cần sửa gì — mọi đường dẫn CSS, font,
  module đều tương đối, routing dùng hash nên không cần rewrite.
- Actions chỉ chạy cổng kiểm (`qa.yml`), **không** deploy bằng workflow: Pages lấy
  trực tiếp từ nhánh để tránh thêm chỗ hỏng. Lần push đầu đẩy cả `qa.yml` nên
  credential phải có scope `workflow`; token gh cấu hình cho `gh --push` không có
  scope này, phải `git push` thẳng để dùng credential trong keychain.
- Xác minh sau khi push (2026-12-12): build `status: built`, commit `8ecad73`
  đúng HEAD; tải từng tệp publish với `?cb=<random>` bypass cache rồi so md5 —
  **36/36 tệp Pages phục vụ khớp từng byte**, không lệch nào. Tệp thứ 37 là
  `.github/workflows/qa.yml`: nằm trong `.github/` nên Pages không publish, nhưng
  có trong repo (`gh api .../contents/.github/workflows/qa.yml` → 316 B) và Actions
  đã chạy xanh (`Cổng kiểm trang` 8 s, `pages build and deployment` 1 m 6 s).
- Xác minh bằng trình duyệt thật trên bản live (`node ../_tools/wks-vi/live-check.mjs`):
  hai cỡ 1440×900 và 390×844 — 0 lỗi console, 0 request ngoài host (14 request đều
  thuộc Pages), 2 gói bay ở bước 5, bật Eve tách khóa `2` → `1 / 22`, font
  `Be Vietnam Pro` trạng thái `loaded`, `scrollWidth == innerWidth`, và ba tuyến
  `#/`, `#/gioi-thieu`, `#/chua-co-bai` đều dựng đúng tiêu đề.
- Đọc `/pages/deployments` có thể 404 tuỳ token nên không lấy đó làm bằng chứng.

## 13. Chạy local

```bash
cd well-kept-secrets-vi
python3 -m http.server 8080     # rồi mở http://127.0.0.1:8080/
```

Dùng server vì ES modules cần origin hợp lệ; mở trực tiếp `file://` sẽ bị chặn
import động.

## 14. Việc dở, nói thẳng

- 24 bài trong lộ trình **chưa dựng** — cần chốt khung nội dung từng bài trước khi batch.
- Điều kiện **NC** trong giấy phép nội dung (CC BY-NC-SA 4.0) còn chờ giảng viên
  phụ trách chốt; đổi sang CC BY 4.0 chỉ cần sửa 4 chỗ đã ghi trong `LICENSE`.
- Chưa bật HTTP caching/compression tự chứa nào ngoài mặc định Pages.
- Ảnh chụp trang gốc không nằm trong repo công khai (xem `.gitignore`).

## 15. Đóng góp

Sửa nội dung: đổi tệp bài học trong `src/lessons/`, giữ bất biến "số trong lời
giảng phải sinh từ mô hình". Thêm bài: khai trong `src/data/course.js` với
`built: true`, đăng ký loader trong `LESSONS` của `src/main.js`, rồi chạy
`node scripts/qa.mjs` trước khi commit.

## 16. Nhật ký

- 2026-12-11 — Phase 0–1: audit nguồn/giấy phép, 8 tài liệu phân tích. Phase 2–5:
  khung trang, tokens, engine tween, bài "Trao đổi khóa" 7 bước. Font OFL tự chứa.
  Cổng kiểm `scripts/qa.mjs` 8 mục.
- 2026-12-11 — nghiệm thu bằng trình duyệt thật: 6 cỡ màn hình sạch lỗi, không request
  ngoài; sửa ba lỗi chỉ lộ ra khi dựng hình (chip truyền wrapper thay vì nhóm SVG,
  sơ đồ đọc `s.p` trong khi state thô chỉ có `pIdx` nên ra NaN, lời giảng nhận state thô
  thay vì state dẫn xuất). Sau đó thêm cổng đo chữ SVG, sửa inset theo chiều bay và hủy
  hẹn giờ khi vẽ lại — hai gói giờ đi hai làn nên không đè chữ nhau.
- 2026-12-12 — Phase 6–7: repo công khai `ktzung/well-kept-secrets-vi`, Pages
  `build_type: legacy` từ nhánh `main`, `.nojekyll` có hiệu lực (md5 `README.md` bản
  publish khớp bản local). Nghiệm thu bản live: 36/36 tệp khớp md5, cổng Actions
  xanh, trình duyệt thật 0 lỗi console và 0 request ngoài host trên hai cỡ màn hình.
