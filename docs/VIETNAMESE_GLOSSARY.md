# Bảng thuật ngữ

Nguyên tắc: tiếng Việt thuần Việt trước, thuật ngữ quốc tế để trong ngoặc khi
người học còn cần tra tài liệu tiếng Anh. Mỗi thuật ngữ chỉ có **một** cách viết
trong toàn bộ trang; từ khoá trái nghĩa bị cấm dùng lẫn.

| Thuật ngữ quốc tế | Cách dùng trong trang | Ghi chú |
|---|---|---|
| plaintext | **bản rõ** | Không dùng "nội dung gốc", "văn bản gốc" |
| ciphertext | **bản mã** | Không dùng "bản mã hóa" như danh từ |
| key | **khóa** | Không dùng "chìa khóa" |
| symmetric key | **khóa đối xứng** | |
| public key / private key | **khóa công khai / khóa riêng** | "khóa bí mật" chỉ dùng khi nói về bí mật nói chung |
| secret exponent | **số riêng**, **số mũ riêng** | Trong bài Trao đổi khóa: a và b là "số riêng của Alice/Bob" |
| modular arithmetic | **số học theo mod p** | Giữ nguyên ký hiệu `mod` trong công thức, không dịch thành "theo mô-đun" trong câu văn |
| discrete logarithm | **log rời rạc** | Viết thường, không "Log Rời Rạc" |
| modular exponentiation | **phép luỹ thừa theo mod p** | "luỹ" (không phải "lũy") thống nhất toàn trang |
| cyclic group / order of g | **nhóm tuần hoàn** / **chu kỳ của g** | Trên hình dùng "chu kỳ của g dài k bước" |
| generator | **cơ số g** | Tránh "sinh tố", tránh "phần tử sinh" trong câu dẫn |
| prime modulus | **số nguyên tố p** | |
| bit / byte | **bit** / **byte** | Giữ nguyên, không Việt hóa |
| brute force | **vét cạn** | "đếm thử" dùng cho nút bấm vì nói với người học |
| man-in-the-middle | **kẻ chặn giữa đường** | Tên riêng nhân vật vẫn là Eve |
| eavesdropping | **nghe trộm** | |
| authentication | **xác thực** | Phân biệt rõ với **toàn vẹn** (integrity) |
| integrity | **toàn vẹn** | |
| non-repudiation | **không phủ nhận** | Giải thích bằng ví dụ, không dùng như thuật ngữ độc lập khi chưa giảng |
| hash function | **hàm băm** | Không dùng "hash" như động từ trong câu giảng |
| collision | **xung đột** (hai đầu vào cùng dấu vân tay) | |
| entropy | **độ bất ngờ** | Thuật ngữ chính thống "entropy" chỉ xuất hiện trong ngoặc |
| nonce | **số dùng một lần** | Viết tắt `nonce` trong công thức |
| salt | **muối** | Trong ngoặc: (salt) |
| handshake | **bắt tay** | "giao thức bắt tay" cho TLS handshake |
| session key | **khóa phiên** | |
| forward secrecy | **bí mật hướng trước** | Giải thích bằng ý: "khóa cũ rò rỉ thì buổi cũ vẫn an toàn" |
| side channel | **kênh phụ** | |
| timing attack | **tấn công theo thời gian** | |
| random / pseudorandom | **ngẫu nhiên thật / ngẫu nhiên giả** | |
| security by obscurity | **an toàn nhờ giấu giếm** | Dùng với nghĩa phê phán |
| sliding window | **cửa sổ trượt** | Bài khác (NetLab), ghi ở đây để khỏi lệch giọng |

## Cách gọi nhân vật

- **Alice** và **Bob**: hai người muốn nói chuyện riêng với nhau.
- **Eve**: kẻ nghe trộm / kẻ chặn giữa. Không dùng "Evil", không dịch tên.
- Xưng hô với người học: **"các bạn"** — quán lệ của toàn bộ học liệu học phần.

## Lỗi chính tả cần quét

Cổng kiểm `scripts/qa.mjs` chặn các dạng hay gặp:

- **"lũy" / "luy"** → viết **luỹ**
- **"nhửng", "ững" sai thanh** và dấu câu latin lẫn ký tự CJK (U+4E00–U+9FFF,
  U+3000–U+303F, U+FF00–U+FFEF) — lỗi hệ thống khi sinh văn bản tự động
- **dấu cách không tách (U+00A0)** lẫn trong câu văn
- Thuật ngữ tiếng Anh chưa dịch, viết hoa giữa câu
