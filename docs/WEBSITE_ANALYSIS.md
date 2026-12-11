# Phân tích website tham chiếu

Nguồn bằng chứng: chạy Playwright (chromium headless shell) tải `https://well-kept-secrets.vercel.app/` và bài `#/key-exchange`, lưu tại `_tools/wks-vi/ref/` (`probe.json`, `lesson-probe.json`, `sitemap.json`, `bundle.js`, ảnh chụp `ref/lesson/vp-*.png`). Ảnh chụp chỉ dùng nội bộ, **không commit**.

## 1. Công nghệ (đã xác minh qua mạng tải)

| Thành phần | Quan sát | Mức tin |
|---|---|---|
| Kiểu triển khai | SPA một trang, định tuyến theo hash `#/slug/<step>` | Đã xác minh |
| Bundler | Dấu vết Vite: `/assets/index-<hash>.js`, `/assets/index-<hash>.css` | Đã xác minh |
| JavaScript | 1 tệp, **1.485 KB** ( uncompressed as served) | Đã xác minh |
| CSS | 1 tệp, **56,7 KB** | Đã xác minh |
| Font | JetBrains Mono variable, tự host, 2 tệp woff2 (39,5 KB + 14,8 KB) — subset `latin` và `latin-ext` | Đã xác minh |
| Đồ hoạ | SVG trong DOM: 168 phần tử `svg` ở một bước của bài, 12 node `text` trong SVG; **0** phần tử `canvas` | Đã xác minh |
| Đa ngôn ngữ | 22 locale, lưu `localStorage` khoá `wks:lang`, `wks:scheme`; `?lang=` ghi đè; RTL cho ar/he | Đã xác minh |
| Nền sáng/tối | `document.documentElement.dataset.theme = "dark"` đặt trước khi vẽ để không loá | Đã xác minh |
| Bố cục thích ứng | `dataset.layout` = `desktop` (≥1200×560) / `tablet` (≥960×600) / `stack` | Đã xác minh |

## 2. Tổ chức nội dung

- Trang chủ là **mục lục khoá học**: 9 chương đánh số `01.`–`09.`, mỗi chương có bộ đếm tiến độ `0/N`.
- 80 bài (đếm `a[href^="#/"]` duy nhất). Xem `SITEMAP.md`.
- Mỗi bài có nhiều **bước** (step) — URL mang số bước (`#/key-exchange/4`), điều hướng bằng phím mũi tên, và mỗi bước đổi nội dung + đổi hình.
- Ngoài "Học" còn ba khu vực: **Thử thách**, **Sandbox**, **Hồ sơ vụ việc**.

## 3. Cơ chế dẫn dắt (suy luận từ hành vi quan sát)

- Một bài = chuỗi bước tuyến tính; văn bản ngắn (~1.000–3.600 ký tự hiển thị mỗi bước), hình SVG chiếm phần lớn màn hình.
- Số phần tử có `transition` (208) áp đảo số phần tử có `@keyframes` (20) → chuyển cảnh chủ yếu bằng **tween thuộc tính** (transform/opacity/màu) hơn là animation CSS thuần.
- Ở cỡ ≤1024 chiều rộng, lượng chữ hiển thị giảm mạnh (3.563 → ~1.100 ký tự): bản hẹp **giấu bớt khung phụ** chứ không co all-canvas; đây là quyết định thiết kế đáng học.

## 4. Những gì KHÔNG quan sát được

- Mã nguồn, cấu trúc thư mục, thư viện hoạt ảnh cụ thể (GSAP/Framer Motion?) — chỉ có bundle đã gom lại.
- Cách tác giả tổ chức dữ liệu nội dung (JSON nhúng trong bundle hay module).
- Hành vi của Thử thách/Sandbox ở mọi trạng thái (khảo sát chưa đầy đủ — xem `INTERACTION_INVENTORY.md`).

## 5. Bài học cho bản độc lập

Giữ: mô hình "bước truyện + hình SVG + số liệu sống", điều hướng bàn phím, nền giấy/mực, font đơn rộng cho chữ số, layout ba tầng desktop/tablet/stack, tiến độ học lưu localStorage.
Không giữ: văn bản, hình vẽ, tên riêng của tác phẩm gốc.
