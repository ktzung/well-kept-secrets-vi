// Lộ trình khóa học do dự án tự đặt. `built: true` mới có liên kết; bài chưa dựng
// hiển thị như dòng chữ trần, không phải nút bấm giả. `file` là tên module trong
// src/lessons/ — main.js dựng bảng nạp từ lessonFiles nên thêm bài không phải sửa router.

export const chapters = [
  {
    n: "01",
    title: "Cái gì đang được giữ bí mật",
    lessons: [
      { id: "mat-ma-trong-mot-ngay", title: "Mật mã nằm đâu trong một ngày của bạn", built: true, file: "mat-ma-trong-mot-ngay" },
      { id: "duong-day-khong-tin-cay", title: "Đường truyền không hề tin cậy", built: true, file: "duong-day-khong-tin-cay" },
      { id: "bon-dieu-muon-giu", title: "Bốn điều ta thực sự muốn: bí mật, toàn vẹn, xác thực, không phủ nhận", built: true, file: "bon-dieu-muon-giu" },
      { id: "nho-gi-va-kho-gi", title: "Những bài toán người ta đánh cược vào", built: true, file: "nho-gi-va-kho-gi" },
    ],
  },
  {
    n: "02",
    title: "Chữ bí mật và khóa",
    lessons: [
      { id: "caesar-va-tan-suat", title: "Dịch chữ: Caesar và điểm yếu tần suất", built: true, file: "caesar-va-tan-suat" },
      { id: "do-dai-khoa", title: "Độ dài khóa đổi lấy cái gì", built: true, file: "do-dai-khoa" },
      { id: "khoi-va-bong", title: "Mã khối và cái bóng của bản rõ", built: true, file: "khoi-va-bong" },
      { id: "ham-bam", title: "Hàm băm: từ đoạn văn tới dấu vân tay", built: true, file: "ham-bam" },
      { id: "ngau-nhien", title: "Ngẫu nhiên thật và ngẫu nhiên giả", built: true, file: "ngau-nhien" },
    ],
  },
  {
    n: "03",
    title: "Khóa công khai",
    lessons: [
      { id: "trao-doi-khoa", title: "Trao đổi khóa", built: true, file: "trao-doi-khoa" },
      { id: "rsa", title: "RSA từng bước", built: true, file: "rsa" },
      { id: "phan-tich-so-lon", title: "Vì sao phân tích số lớn lại khó", built: true, file: "phan-tich-so-lon" },
      { id: "chu-ky-so", title: "Chữ ký số", built: true, file: "chu-ky-so" },
    ],
  },
  {
    n: "04",
    title: "Web an toàn",
    lessons: [
      { id: "http-tran", title: "HTTP đi trần", built: true, file: "http-tran" },
      { id: "chung-thu", title: "Chứng thư và cơ quan cấp", built: true, file: "chung-thu" },
      { id: "tls-bat-tay", title: "Bắt tay TLS 1.3", built: true, file: "tls-bat-tay" },
      { id: "dns", title: "Sổ danh bạ của internet bị sửa", built: true, file: "dns" },
    ],
  },
  {
    n: "05",
    title: "Phần mềm vỡ ở đâu",
    lessons: [
      { id: "sql-injection", title: "Đổ mã lệnh vào ô nhập", built: false },
      { id: "xss", title: "Chèn mã kịch bản vào trang của người khác", built: false },
      { id: "loi-bo-nho", title: "Lỗi bộ nhớ và Heartbleed", built: false },
      { id: "chuoi-cung-ung", title: "Đầu độc chuỗi cung ứng", built: false },
    ],
  },
  {
    n: "06",
    title: "Lượng tử và mật mã hậu lượng tử",
    lessons: [
      { id: "qubit", title: "Bit và qubit", built: false },
      { id: "shor", title: "Shor bẻ khóa bằng cách nào", built: false },
      { id: "grover", title: "Grover và trần tìm kiếm", built: false },
      { id: "ml-kem", title: "ML-KEM từng bước", built: false },
    ],
  },
];

export const lessonFiles = Object.fromEntries(
  chapters.flatMap((c) => c.lessons).filter((l) => l.built).map((l) => [l.id, l.file])
);

export function findLesson(id) {
  for (const ch of chapters) for (const ls of ch.lessons) if (ls.id === id) return { chapter: ch, lesson: ls };
  return null;
}
