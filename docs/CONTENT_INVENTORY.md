# Kiểm kê nội dung và phạm vi Việt hóa

## 1. Khối lượng nội dung gốc

- 80 bài, 9+ chương, mỗi bài nhiều bước.
- Ước lượng chữ: ~3.500 ký tự/bước × ~6 bước × 80 bài ≈ **1,7 triệu ký tự** (~270.000 từ).
- Ngoài ra: nhãn trên ~168 phần tử SVG mỗi bước, bảng số liệu, văn bản Thử thách/Sandbox/Hồ sơ vụ việc.

## 2. Ràng buộc bản quyền chi phối cách làm

Bản gốc **không có giấy phép tái sử dụng** (xem `SOURCE_AND_LICENSE_AUDIT.md`) và **đã có bản tiếng Việt chính thức miễn phí**. Vì vậy:

- Không dịch nguyên văn — dịch sát một tác phẩm có bản quyền là tác phẩm phái sinh.
- Bản Việt ở đây là **nội dung viết mới** cùng chủ đề mật mã học, do dự án tự chịu trách nhiệm chuyên môn.
- Người học muốn đúng trải nghiệm của tác giả gốc: dùng `?lang=vi` trên site gốc, đó là nguồn tiếng Việt hợp pháp và chất lượng nhất.

## 3. Cấu trúc nội dung tự xây

```
src/data/course.js      chương + bài (slug, tựa, tóm tắt, trạng thái dựng)
src/lessons/<slug>.js   mỗi bài: metadata + steps[] + mount(stage, api)
src/i18n/vi.js          nhãn giao diện, thông báo, aria
docs/VIETNAMESE_GLOSSARY.md  thuật ngữ chuẩn
```

Mỗi step: `{ id, kicker, title, body, focus, controls, onEnter }` — văn bản và trạng thái hình tách rời logic mô phỏng.

## 4. Chuẩn ngôn ngữ

- Xưng hô với người đọc: **"các bạn"** (theo quán lệ của giảng viên).
- Không mở đầu câu bằng "Bước này cho thấy…", "Hình vẽ minh hoạ…" — nói thẳng vào nội dung.
- Thuật ngữ lần đầu: `thuật ngữ tiếng Việt (English)`, ví dụ: *trao đổi khóa (key exchange)*. Bảng đầy đủ: `VIETNAMESE_GLOSSARY.md`.
- Giữ nguyên định danh kỹ thuật: AES, RSA, SHA-256, TLS 1.3, X25519, Diffie–Hellman.
- Dấu câu: dùng phẩy thập phân trong số liệu trình bày (`3,9 Mbps`), nhưng giữ nguyên trong công thức toán.
- Cổng kiểm tự động: **0 ký tự CJK**, không "Lorem ipsum", không chuỗi English lọt trong UI.

## 5. Phạm vi bài mẫu đã dựng

`trao-doi-khoa` — Trao đổi khóa Diffie–Hellman, 7 bước, số liệu tính bằng BigInt thật (`src/lib/modmath.js`), có brute-force thật và tình huống Eve chặn giữa.
