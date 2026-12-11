# Kế hoạch tái dựng

## 1. Quyết định kiến trúc (và lý do lệch khỏi mặc định Vite + React)

Master prompt ưu tiên Vite + React + TypeScript nếu không có ràng buộc. Ở đây **có** ràng buộc:

1. Sản phẩm phải chạy trên GitHub Pages cho sinh viên Việt Nam, không có backend, không CDN phụ thuộc.
2. Máy cục bộ không có `node_modules` cho dự án này; mỗi lần cài thêm là thêm ~200 MB và một chuỗi cung ứng phải rà soát.
3. Bài học là **SVG thuần + logic mô phỏng thuần** — không có trạng thái ứng dụng phức tạp tới mức cần React.
4. Các site Pages khác của bộ môn (NetLab, CryptoLab…) đang phục vụ tệp tĩnh trực tiếp từ nhánh `main`; một quy ước vận hành thống nhất dễ bảo trì hơn hai.

**Chọn:** tệp tĩnh ES modules, không bước build. `index.html` + `src/*.js` + `assets/*.css`, định tuyến hash (như trang gốc), `.nojekyll`, Pages phục vụ từ nhánh `main`. Có kèm `.github/workflows/qa.yml` chạy kiểm tự động (liên kết nội bộ, ký tự CJK, chuỗi English sót, dung lượng) — workflow **không** cần build nên không có bước `npm ci` giả.

Nếu sau này cần JSX/TS thật, chuyển sang Vite mà không đổi cấu trúc dữ liệu bài học: `src/lessons/*.js` đã tách nội dung khỏi sơ khai.

## 2. Cấu trúc đã dựng

```
well-kept-secrets-vi/
├── index.html
├── .nojekyll
├── robots.txt
├── assets/styles.css
├── src/main.js              khởi động, định tuyến hash, nền, tiến độ
├── src/data/course.js       chương + bài + trạng thái dựng
├── src/i18n/vi.js           nhãn giao diện
├── src/lib/stage.js         vòng lặp rAF, tween, prefers-reduced-motion
├── src/lib/modmath.js       modPow, log-rời-rạc brute, số nguyên lớn
├── src/lessons/trao-doi-khoa.js   bài mẫu 7 bước
├── scripts/qa.mjs           cổng kiểm tĩnh + Playwright
├── docs/*.md
├── README.md  ATTRIBUTION.md  THIRD_PARTY_NOTICES.md  LICENSE
└── .github/workflows/qa.yml
```

## 3. Tiến độ theo bước của master prompt

| Bước master prompt | Trạng thái | Ghi chú |
|---|---|---|
| 1 Khảo sát + tìm repo | Xong | `SOURCE_AND_LICENSE_AUDIT.md` |
| 2 Giấy phép + chiến lược | Xong | Chiến lược B (độc lập) |
| 3 Sitemap + inventory | Xong | 80 slug, `SITEMAP.md`, `CONTENT_INVENTORY.md` |
| 4 Phân tích giao diện + hoạt ảnh | Xong | `WEBSITE_ANALYSIS.md`, `DESIGN_SYSTEM.md`, `ANIMATION_INVENTORY.md`, `INTERACTION_INVENTORY.md` |
| 5 Kiến trúc dự án | Xong | mục 2 ở trên |
| 6 Dựng 1 bài đại diện | **Xong** | `trao-doi-khoa` (Diffie–Hellman), 7 bước |
| 7 Kiểm độ trung thực bài đại diện | Xong một phần | QA tự động + đo render; **chờ thầy duyệt mẫu** |
| 8 Mở rộng toàn bộ chủ đề | **Chờ duyệt** | ~79 bài — không tự batch |
| 9 Việt hóa + hiệu đính | Đang | thuật ngữ trong `VIETNAMESE_GLOSSARY.md` |
| 10 Kiểm giao diện/hoạt ảnh/tương tác | Xong cho bài mẫu | Playwright 6 cỡ màn hình |
| 11 Tối ưu hiệu năng | Đang | một vòng rAF, không layout thrashing; Lighthouse sẽ đo sau khi có URL |
| 12 Cấu hình GitHub Pages | Sẵn sàng | **chờ duyệt tạo repo public** |
| 13 Tài liệu + attribution | Xong | `ATTRIBUTION.md`, `THIRD_PARTY_NOTICES.md` |
| 14 Build + kiểm production | Không có bước build | tệp tĩnh là production; QA chạy trên chính tệp sẽ phục vụ |
| 15 Triển khai | **Chờ thầy** | tạo repo `ktzung/well-kept-secrets-vi` là hành động không rút lại được |

## 4. Tiêu chí nghiệm thu bài mẫu

- [x] Mô phỏng đúng toán: `modPow` BigInt, kiểm `A^b ≡ B^a (mod p)` bằng thuật toán khác (log rời rạc brute trên p nhỏ).
- [x] Mọi số trong lời giảng sinh từ mô hình, không gõ tay.
- [x] Không nút giả; mỗi control có hành vi và được bấm thật trong QA.
- [x] Responsive 6 cỡ, `scrollWidth == innerWidth` ở mọi cỡ.
- [x] `prefers-reduced-motion`: bỏ tween, giữ nguyên trạng thái cuối.
- [x] Bàn phím: ← →, số 1–7, `r` chơi lại; có `:focus-visible`.
- [x] 0 lỗi console, 0 tài nguyên ngoài (font tự host), 0 ký tự CJK.
- [ ] Điểm Lighthouse ≥ 90/95/95/90 — đo sau khi có URL thật.
- [ ] Đủ 80 bài — chưa làm, chờ duyệt phạm vi.

## 5. Rủi ro đã biết

- **Trùng lặp giá trị**: bản gốc đã có tiếng Việt miễn phí. Sản phẩm này chỉ có giá trị khi khác biệt: tự host, không phụ thuộc Vercel, nhúng được vào học liệu CSE122, và nội dung viết theo chương trình của thầy.
- **Khối lượng**: 80 bài hoạt ảnh là hàng trăm giờ thiết kế; cần chốt danh mục ưu tiên (đề xuất 12 bài đầu khớp chương trình CSE122) trước khi batch.
- **Giấy phép nội dung**: đề xuất mã MIT, nội dung CC BY-NC-SA 4.0 — thầy là chủ dự án, cần thầy xác nhận.
