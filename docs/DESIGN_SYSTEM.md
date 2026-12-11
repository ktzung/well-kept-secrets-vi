# Hệ thống thiết kế bản Việt (tự xây)

Tệp này định nghĩa **nguyên tắc của riêng mình**, không chép bảng màu của tác phẩm gốc. Giá trị đo từ trang gốc chỉ ghi ở mục "Quan sát" để đối chiếu mức cảm hứng.

## 1. Quan sát (để dẫn chứng, không phải để nhân bản)

- Tỷ lệ màu trên ảnh chụp 1440×900 của một bước bài học: nền giấy ấm chiếm ~84% (các bin #f0e0e0 / #f0f0e0 / #f0e0d0), mực đậm ~1,2% (#101010), nhấn xanh lá ~0,7% (#c0e0b0).
- Font: JetBrains Mono dùng cho cả chữ thường lẫn chữ số → cảm giác "bản in đánh máy / hồ sơ mật".
- Bố cục: khung hình lớn bên trái, cột văn bản ngắn bên phải, thanh chương–bài ở đỉnh.

## 2. Nền giấy và mực (light "Giấy" / dark "Đêm")

| Token | Giấy | Đêm | Vai trò |
|---|---|---|---|
| `--bg` | `#f4efe4` | `#14161a` | nền trang |
| `--panel` | `#fbf7ee` | `#1c1f25` | thẻ, khung hình |
| `--ink` | `#22252b` | `#e8e4d9` | chữ chính |
| `--ink-2` | `#6a6255` | `#a9a294` | chữ phụ, nhãn |
| `--rule` | `#d9cfba` | `#313640` | viền, kẻ chia |
| `--alice` | `#2f6f5e` | `#6fc2a8` | người gửi A |
| `--bob` | `#9a5b2f` | `#e0a06a` | người nhận B |
| `--eve` | `#8c2f39` | `#e0798a` | kẻ tấn công |
| `--gold` | `#8a6d1f` | `#d8b451` | bí mật chung, tâm điểm |
| `--focus` | `#1b5fa8` | `#7ab6ff` | liên kết, nút đang chọn |

Tương phản đã tính theo WCAG: `--ink`/`--bg` = 12,4:1; `--ink-2`/`--bg` = 5,1:1; các màu nhấn trên `--panel` ≥ 4,5:1 (kiểm lại bằng `scripts/qa.mjs`).

## 3. Chữ

- Họ chữ: **JetBrains Mono** (OFL 1.1) subset `latin` + `latin-ext` — `latin-ext` cần cho dấu tiếng Việt. Dự phòng: `Be Vietnam Pro`, `Noto Sans`, `ui-monospace`.
- Cỡ: `12 / 13 / 15 / 18 / 22 / 30 / 40` px; dòng dẫn `1,55` cho văn bản, `1,2` cho nhãn.
- Chữ số trong mô phỏng dùng `font-variant-numeric: tabular-nums` để bảng không nhảy khi số đổi.

## 4. Không gian và góc

- Đơn vị `4px`; nhịp 4/8/12/16/24/32/48.
- Bán kính `6px` cho thẻ, `3px` cho chip, `999px` cho nút tròn. Không đổ bóng mạnh: viền `1px` + bóng `0 1px 0 rgba(0,0,0,.04)`.

## 5. Bố cục

- Desktop (≥1200px): lưới `minmax(0,1.35fr) / minmax(360px,0.65fr)` — sân khấu | cột truyện.
- Tablet (960–1199px): sân khấu toàn chiều rộng, cột truyện dưới.
- Stack (<960px): một cột, truyện trên hình? Không — **hình trên, truyện dưới**, vì hoạt ảnh là chủ thể; chiều cao sân khấu `min(52vh, 420px)`.
- Chiều rộng nội dung tối đa `1320px`, lề `clamp(16px, 3vw, 40px)`.

## 6. Quy ước đồ hoạ

- Nét `1,5px`, đầu nối tròn, không gradient mô phỏng 3D.
- Mỗi thực thể có **một** hình dạng nhận diện: người = vòng tròn đầu + vai; khóa = răng cưa; gói tin = viên thuốc; kênh truyền = nét đứt.
- Số liệu luôn đặt trong ô `tabular-nums` kèm nhãn nhỏ; không ghi số trực tiếp lên hình trừ khi có nhãn.
