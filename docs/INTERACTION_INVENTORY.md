# Kiểm kê tương tác của trang gốc

## 1. Đã quan sát và xác minh

| Tương tác | Bằng chứng | Ghi chú |
|---|---|---|
| Lần bước bằng bàn phím | 3 lần `ArrowRight` làm URL đổi `#/key-exchange/1` → `/4` | Mũi tên trái phải là đường tắt, không phải nút bấm |
| Điều hướng chương–bài | 81 liên kết `#/…` trên trang chủ, dạng `#/<slug>/<step>` | Hash routing → refresh không 404 |
| Chọn ngôn ngữ | menu 22 mục, lưu `localStorage.wks:lang` | `?lang=` ghi đè, RTL cho ar/he |
| Đổi nền | `localStorage.wks:scheme`, `data-theme="dark"` đặt trước paint | không loá trắng khi tải |
| Chọn bố cục | `data-layout` = desktop/tablet/stack theo `innerWidth/innerHeight` | ngưỡng 1200×560 và 960×600 |
| Tìm kiếm | nút "Search lessons & concepts… ⌘K" | chưa khảo sát tổ hợp phím |
| Tiến độ | nhãn `0/N` cạnh mỗi chương | chưa xác minh cơ chế lưu |

## 2. Chưa khảo sát đủ (ghi trung thực)

- Khu **Thử thách**, **Sandbox**, **Hồ sơ vụ việc**: chưa mở hết trạng thái → không mô tả cơ chế.
- Chuột kéo/thả, slider tham số trong bài: chưa kiểm tra từng bài.
- Hành vi khi tải lại giữa bước, chia sẻ deep-link có `?lang=` kèm `#/slug/7`.

## 3. Bộ tương tác bản Việt phải có (phạm vi bài mẫu)

1. Nút **Bước trước / Bước sau** + chấm tiến trình bấm trực tiếp được; phím ← → và số bước.
2. **Chơi lại** hoạt ảnh của bước hiện tại.
3. **Ô nhập/slide** cho tham số mô phỏng (p, g, a, b) — mọi con số trên hình và trong lời giảng tính lại từ mô hình, không gõ tay.
4. **Công tắc tình huống**: "Eve chặn giữa đường" bật/tắt tấn công trung gian.
5. **Nút kiểm chứng**: "Đếm thử" — chạy brute-force thật trên p nhỏ, dừng ở 200.000 phép thử và báo giới hạn.
6. Bảng số liệu sống (telemetry) luôn khớp hình.
7. Phụ đề văn bản cho lời giảng (không bắt buộc audio ở bản đầu).

Không tạo nút giả: mọi nút liệt kê ở trên đều có hành vi thật và được QA bằng Playwright.
