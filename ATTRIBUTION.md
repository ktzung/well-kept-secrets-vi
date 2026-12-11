# Ghi nhận nguồn

## Sản phẩm này là gì

"Bí Mật Giữ Gìn" là một khóa học trực quan tiếng Việt về mật mã và an toàn hệ
thống, viết mới từ đầu: lời giảng, sơ đồ SVG, mô hình toán và lộ trình bài học
đều do dự án tự làm.

## Nguồn cảm hứng

Hình thức trình bày — *một bài học = một chuỗi bước, mỗi bước có sơ đồ động tự
bước qua và tự đổi tham số* — học từ:

- **Well-Kept Secrets**, Dilum Sanjaya, <https://well-kept-secrets.vercel.app/>

Trang gốc **không công khai mã nguồn và không kèm giấy phép tái sử dụng** (xem
`docs/SOURCE_AND_LICENSE_AUDIT.md` để biết sáu phép kiểm tra đã chạy). Vì vậy:

- Không một câu văn, một hình vẽ, một tệp CSS/JS nào ở đây lấy từ trang gốc.
- Không dịch từ trang gốc. Các bài cùng chủ đề được viết lại theo mạch của lớp.
- Ý tưởng cấu trúc (bước + sơ đồ + bảng số liệu) là cách trình bày, không phải
  đối tượng bảo hộ; phần thể hiện cụ thể ở đây là bản tự viết.

Ngoài ra, trang gốc **đã có bản tiếng Việt chính thức và miễn phí**. Nếu mục
đích chỉ là học, bản đó là lựa chọn tốt hơn. Lý do bản này tồn tại là khác: chạy
tĩnh trên GitHub Pages của trường, không phụ thuộc host của người khác, nhúng
được vào học liệu học phần, và chữ nghĩa theo văn phong lớp học.

## Ảnh chụp trang gốc

`docs/_ref-home-1440-PRIVATE.png` là ảnh chụp màn hình trang gốc, giữ **ngoài**
repository công khai (đã khai trong `.gitignore`) và chỉ dùng làm mốc so sánh
bố cục trong quá trình xây dựng.

## Font

Hai họ font nhúng trong `assets/fonts/` đều thuộc SIL Open Font License 1.1;
ghi nhận chi tiết ở `THIRD_PARTY_NOTICES.md`.

## Công cụ

Quá trình kiểm thử dùng Playwright (headless Chromium) và sharp để đo ảnh render
— chỉ chạy cục bộ, không phân phối kèm trang.
