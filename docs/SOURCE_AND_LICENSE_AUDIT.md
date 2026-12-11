# Kiểm kê nguồn gốc và giấy phép — Well-Kept Secrets, bản tiếng Việt

Ngày kiểm: 2026-12-11 (giờ máy cục bộ). Mọi kết luận dưới đây ghi rõ **đã quan sát**, **đã xác minh** hay **suy luận**.

## 1. Đối tượng tham chiếu

- Website: <https://well-kept-secrets.vercel.app/>
- Tác giả ghi trong metadata của chính trang: **Dilum Sanjaya** (`schema.org/Course` → `author.name`, link `https://x.com/DilumSanjaya`). Footer hiển thị "designed by @DilumSanjaya".
- Mô tả tự giới thiệu (schema.org): "A visual explainer of how the world's systems are kept secure…", trình độ "Beginner to advanced", `isAccessibleForFree: true`.

## 2. Tìm mã nguồn chính thức — kết quả: KHÔNG thấy

| Cách kiểm | Kết quả |
|---|---|
| Liên kết GitHub trên trang chủ, footer, heading | Không có (`ref/probe.json`: 2 liên kết ngoài, đều trỏ x.com/DilumSanjaya) |
| `gh search repos "well-kept-secrets in:name"` | 0 kết quả khớp |
| `gh search repos "well kept secrets"` | Chỉ ra các repo không liên quan (nhiễu) |
| `gh api users/DilumSanjaya/repos` | HTTP 404 — không tồn tại user GitHub tên `DilumSanjaya` |
| Quét bundle `/assets/index-BOXfxVzk.js` (1.520.634 byte) | **0** chuỗi `github.com/…`, **0** chuỗi `license`, `MIT`, `CC BY`, `all rights reserved`, `source available` |
| Trang About / Điều khoản | Không tìm thấy đường dẫn tới trang giấy phép trong DOM trang chủ |

**Kết luận (đã xác minh ở phạm vi kiểm):** dự án **không công khai mã nguồn** và **không kèm giấy phép tái sử dụng** ở bất kỳ đâu trong các tệp mà người duyệt công khai tải được.

## 3. Ràng buộc pháp lý rút ra

1. Việc website truy cập công khai **không** cấp quyền sao chép mã nguồn, văn bản, hình vẽ, hoạt ảnh hay thiết kế.
2. Không có giấy phép → không được tạo bản dịch/chuyển thể nguyên văn nội dung của tác giả (dịch sát văn bản là tác phẩm phái sinh).
3. Do vậy **không fork được** (không có repo để fork) và **không tái sử dụng** tài nguyên gốc.

## 4. Phát hiện quan trọng: bản tiếng Việt CHÍNH THỨC đã tồn tại

- `GET /?lang=vi#/key-exchange/1` → `document.documentElement.lang = "vi"`, nội dung hiển thị đầy đủ bằng tiếng Việt ("Học", "Thử thách", "Sandbox", "Hồ sơ vụ việc", "01. Cái được mất", "Khóa học 80 bài").
- Danh sách ngôn ngữ trong `LANGS` của trang: en, ar, de, el, es, fr, he, hi, id, it, ja, ko, nl, pl, pt, ru, tr, uk, **vi**, zh-Hans, zh-Hant (22 ngôn ngữ).

Nghĩa là: nếu mục tiêu là "người Việt học mật mã bằng tiếng Việt với chất lượng tương đương", thì đã có một nguồn **miễn phí, hợp pháp, do chính tác giả làm**. Dự án này không thể và không nên thay thế bằng một bản sao.

## 5. Chiến lược triển khai được chọn

**Trường hợp B — triển khai độc lập**, với các ràng buộc sau:

- **Không** sao chép văn bản, hình SVG, hoạt ảnh, tên riêng của sản phẩm gốc.
- **Có** dùng lại những thứ không bảo hộ: ý tưởng sư phạm, cấu trúc chủ đề chung của ngành mật mã, các sự kiện toán học, các thuật toán công khai (Diffie–Hellman, RSA, AES, SHA-256…), và các đặc điểm giao diện ở mức nguyên lý (bảng màu giấy–mực, đơn vị chữ, điều hướng theo bước).
- Văn bản tiếng Việt trong repo này là **bản viết mới**, không phải bản dịch của trang gốc.
- Ghi nhận nguồn cảm hứng ở `ATTRIBUTION.md` và trên trang Giới thiệu; không tuyên bố là sản phẩm chính thức.

## 6. Thành phần được phép / phải tự làm / cần xin phép

| Thành phần | Trạng thái | Cách xử lý |
|---|---|---|
| Mã nguồn trang gốc | Không công khai, không giấy phép | **Tự viết lại** |
| Văn bản lời giảng gốc | Có bản quyền | **Tự viết mới bằng tiếng Việt** |
| Sơ đồ/hoạt ảnh gốc | Có bản quyền | **Tự thiết kế** (chỉ học nguyên lý trình bày) |
| Font JetBrains Mono | OFL 1.1 — **đã xác minh qua lưu trữ giấy phép mở của Google Fonts** | Dùng được, tự host |
| Số liệu thuật toán (p, g, kết quả modPow) | Sự kiện toán học | Dùng tự do |
| Tên riêng "Well-Kept Secrets" | Nhãn hiệu/danh xưng tác giả | Chỉ dùng khi dẫn nguồn, không đặt tên sản phẩm |
| Bản dịch tiếng Việt chính thức của tác giả | Thuộc dự án gốc | **Không trích, không tái sử dụng** |

## 7. Giới hạn chưa xác minh được

- Không liên hệ được trực tiếp với tác giả để xin phép chuyển thể → mọi hướng "dịch nguyên bản" đều **đang bị chặn** cho tới khi có văn bản xin phép được chấp thuận.
- Không kiểm được giấy phép của từng minh hoạ riêng lẻ vì không có mã nguồn.
- Chưa kiểm điều khoản dịch vụ Vercel/hosting — không liên quan tới sản phẩm của ta vì ta tự host trên GitHub Pages.

## 8. Hệ quả cho phạm vi dự án

Sản phẩm trong repo này là **một khóa học trực quan tiếng Việt độc lập cùng chủ đề**, không phải "bản Việt hóa của Well-Kept Secrets". Tên đề xuất: **"Bí Mật Giữ Gìn"** (tự đặt). Mọi tham chiếu tới trang gốc chỉ mang tính dẫn nguồn cảm hứng.
