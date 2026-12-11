# Kiểm kê hoạt ảnh của trang gốc

Đo trên bài `#/key-exchange` tại bước 4, viewport 1440×900 (`_tools/wks-vi/ref/lesson-probe.json`).

## 1. Số liệu đo được

| Chỉ số | Giá trị | Cách đo |
|---|---|---|
| Phần tử `svg` trong DOM | 168 | `querySelectorAll('svg').length` |
| Node `text` trong SVG | 12 | nhãn trên hình |
| Phần tử có `animation-name ≠ none` | 20 | `getComputedStyle` |
| Phần tử có `transition-property ≠ none/all` | 208 | `getComputedStyle` |
| Phần tử `canvas` | 0 | — |
| Ký tự hiển thị mỗi bước | ~3.563 | `body.innerText.length` |

**Suy luận (có căn cứ):** tỉ lệ 208 transition / 20 keyframe cho thấy chuyển cảnh chủ yếu là **đổi trạng thái thuộc tính có easing** (opacity/transform/màu) do mã điều khiển, không phải chuỗi `@keyframes` dài. Đây là mô hình "state → style" rẻ để bảo trì và dễ tôn trọng `prefers-reduced-motion`.

## 2. Loại chuyển động quan sát khi lần bước (mũi tên phải ×3)

- Hình đổi theo bước: mỗi lần sang bước, cụm SVG thay đổi (số phần tử svg/text đổi), văn bản đổi theo → **cảnh được dựng lại theo bước**, không cuộn trang.
- Không có cuộn ngang ở mọi cỡ (scrollWidth == innerWidth tại 6 viewport).
- Ở 1024×768 và nhỏ hơn, lượng chữ giảm ~70% → cột phụ bị **ẩn**, hình giữ nguyên.

## 3. Danh mục kỹ thuật cần cho bản Việt

| Cơ chế | Dùng cho | Cách triển khai trong `src/lib/stage.js` |
|---|---|---|
| Fade + trượt nhẹ | xuất hiện nhãn, bảng số | `transition: opacity .32s, transform .32s` với `cubic-bezier(.22,.61,.36,1)` |
| Tween số | bộ đếm, số mũ | `requestAnimationFrame` nội suy, làm tròn theo bước |
| Path travel | gói tin chạy trên kênh | `transform: translate()` theo tham số `t` của đường Bezier bậc 2 |
| Ring hop | nhảy luỹ thừa trên vòng số học mod | xoay marker theo góc `2π·k/p`, có đàn hồi khi đáp |
| Cross-fade cảnh | đổi bước | lớp cũ fade 180 ms, lớp mới vào 240 ms, trễ so le 40 ms mỗi phần tử |
| Pulse | khoá chung khớp nhau | `scale` 1 → 1,06 → 1, hai nhịp |

## 4. Ngân sách hiệu năng tự áp

- Một vòng `requestAnimationFrame` duy nhất cho toàn sân khấu; không dùng `setInterval`.
- huỷ vòng lặp khi tab ẩn (`visibilitychange`) và khi rời bài (`cleanup()`).
- Không animate thuộc tính gây layout (`width/top/left`); chỉ `opacity`, `transform`, và thuộc tính SVG (`cx`, `r`, `stroke-dashoffset`).
- `prefers-reduced-motion: reduce` → mọi tween nhảy thẳng tới trạng thái cuối, không có vòng lặp.
