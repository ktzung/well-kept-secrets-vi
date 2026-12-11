# Bên thứ ba

Trang chạy hoàn toàn tĩnh. Mọi tài nguyên bên thứ ba đều **được chứa trong
repository này**; khi mở trang, trình duyệt không gọi máy chủ nào khác ngoài
GitHub Pages. Không có CDN, không có font Google Fonts lúc chạy, không có
analytics, không có cookie của bên thứ ba.

## Font

Cả hai họ tải một lần từ Google Fonts (`/css2`, phiên bản v12/v24) rồi commit
vào `assets/fonts/`. Danh mục máy đọc được: `assets/fonts/manifest.json`
(kèm URL gốc, kích thước, sha256 rút gọn và `unicode-range` của từng subset).

| Tệp | Họ | Độ đậm | Subset | Kích thước | sha256 (16 byte đầu) |
|---|---|---|---|---|---|
| `jetbrains-mono-latin.woff2` | JetBrains Mono | 100–800 | latin | 30.6 KB | `2c32b9b3ee358c11` |
| `jetbrains-mono-vietnamese.woff2` | JetBrains Mono | 100–800 | vietnamese | 5.7 KB | `d44eb1936043a560` |
| `be-vietnam-pro-400-latin.woff2` | Be Vietnam Pro | 400 | latin | 12.6 KB | `d25f70ff7404fddb` |
| `be-vietnam-pro-400-vietnamese.woff2` | Be Vietnam Pro | 400 | vietnamese | 4.6 KB | `b0d9b8aec7f47207` |
| `be-vietnam-pro-600-latin.woff2` | Be Vietnam Pro | 600 | latin | 13.1 KB | `14950d0af319bbc1` |
| `be-vietnam-pro-600-vietnamese.woff2` | Be Vietnam Pro | 600 | vietnamese | 5.0 KB | `8439082403718274` |
| `be-vietnam-pro-700-latin.woff2` | Be Vietnam Pro | 700 | latin | 13.0 KB | `cf841d2b615f068e` |
| `be-vietnam-pro-700-vietnamese.woff2` | Be Vietnam Pro | 700 | vietnamese | 5.0 KB | `141f6c45010274d7` |

Tổng 8 tệp ≈ 90 KB. Subset `latin-ext` đã loại vì tiếng Việt nằm trọn trong
`latin` + `vietnamese`; chỉ giữ hai subset này giảm một phần ba dung lượng font.

### JetBrains Mono

- Bản quyền: Copyright 2020 The JetBrains Mono Project Authors
  (<https://github.com/JetBrains/JetBrainsMono>)
- Giấy phép: SIL Open Font License 1.1 — văn bản gốc ở
  `assets/fonts/OFL-jetbrainsmono.txt`
- Dùng để làm gì: chữ số, nhãn trên sơ đồ SVG, bảng "Số liệu đang chạy", các nút
  điều hướng bước. Font biến thể, khai báo `font-weight: 100 800`.
- Không sửa đổi gì: tệp woff2 giữ nguyên định dạng và nội dung do Google Fonts cung cấp.

### Be Vietnam Pro

- Bản quyền: Copyright 2021 The Be Vietnam Pro Project Authors
  (<https://github.com/beui-studio/be-vietnam-pro>)
- Giấy phép: SIL Open Font License 1.1 — văn bản gốc ở
  `assets/fonts/OFL-bevietnampro.txt`
- Dùng để làm gì: chữ thân bài — lời giảng, mô tả bài, nội dung trang Giới thiệu.
- Ba độ đậm 400/600/700, không sửa đổi.

OFL yêu cầu giữ kèm văn bản giấy phép khi phân phối lại font, và cấm bán font lẻ;
điều kiện đó được đáp ứng: hai tệp OFL.txt nằm cạnh tệp font trong `assets/fonts/`.

## Không có gì khác

Suy ra từ phép kiểm tự động trong `scripts/qa.mjs` (mục "không gọi CDN"):

- Không thư viện JS bên ngoài: không React, không D3, không Three.js — mọi sơ đồ
  vẽ bằng SVG thuần qua `src/lib/stage.js`.
- Không phông chữ nào nạp lúc chạy: `@font-face` trỏ tệp tương đối trong
  `assets/fonts/`.
- Không request ảnh, video, iframe, WebSocket, fetch tới domain khác.
- Không cookie bên thứ ba, không mã theo dõi.
