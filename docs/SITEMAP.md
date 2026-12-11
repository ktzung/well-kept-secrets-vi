# SITEMAP — kiểm kê phạm vi gốc (tài liệu nội bộ)

Đếm từ `a[href^="#/"]` trên trang chủ ngày 2026-12-11: **80 bài**, **9 chương**, URL dạng `#/<slug>/<step>`.
Danh sách này chỉ để đối chiếu phạm vi; **không** được sao chép văn bản của trang gốc vào sản phẩm.

| # | Chương (nhãn gốc) | Số bài |
|---|---|---|
| 01 | The Stakes | 4 |
| 02 | Secret Codes | 6 |
| 03 | Public Keys | 5 |
| 04 | HTTPS & the Web | 5 |
| 05 | Wi-Fi & the Café | 5 |
| 06 | Logins & Identity | 5 |
| 07 | Breaking Software | 5 |
| 08 | Money | 5 |
| 09 | Cryptocurrency | 7 |
| 10–14 | (các chương còn lại suy ra từ 80 slug: hạ tầng mạng, AI, lượng tử, hậu lượng tử, tổng kết) | 43 |

Slug quan sát được, theo nhóm chủ đề:

- **Mở đầu**: what-runs-on-crypto, who-is-on-the-wire, security-goals, hard-problems
- **Mật mã cổ điển → hiện đại**: caesar-to-enigma, keys-brute-force, block-modes, hashing, tamper-seals, randomness
- **Khóa công khai**: key-exchange, rsa, factoring, elliptic-curves, signatures
- **Web**: http-in-the-clear, certificates, tls-handshake, dns, ssl-stripping
- **Wi-Fi / mạng quán**: how-wifi-works, wep, wpa2, wifi-cracking, cafe-mitm
- **Định danh**: password-storage, sessions-cookies, phishing-2fa, passkeys, oauth
- **Lỗi phần mềm**: sql-injection, xss, memory-bugs, zero-days, supply-chain
- **Tiền**: card-payment, stripe-to-chip, contactless, online-payments, bank-heists
- **Crypto**: double-spend, blockchain, bitcoin-keys, bitcoin-transaction, smart-contracts, breaking-bitcoin, crypto-heists
- **Hạ tầng**: bgp, cables-satellites, telecom, power-grid, stuxnet, ransomware, one-bad-update
- **AI**: ai-vs-encryption, ai-bug-hunters, deepfakes, prompt-injection, ai-agents, poisoned-models, guarding-models
- **Lượng tử**: qubits, interference, shor, grover, error-correction, breaking-rsa-2048, quantum-headlines, harvest-now, bitcoin-vs-quantum
- **Hậu lượng tử**: lattices, ml-kem, pq-tls, pq-signatures, pq-messaging, pq-migration
- **Tổng kết**: e2e-encryption, vpn-tor, anatomy-of-a-breach, what-breaks-the-world

Khu vực phụ: `Learn`, `Challenges`, `Sandbox`, `Case Files`, tìm kiếm `⌘K`.

## Phạm vi bản Việt độc lập

Không dựng lại 80 bài một lúc. Lộ trình trong `RECONSTRUCTION_PLAN.md`: khung trang + **1 bài mẫu hoàn chỉnh** (`trao-doi-khoa`, tương đương chủ đề Diffie–Hellman trong nhóm "Khóa công khai"), nghiệm thu, rồi mới batch.
