# Sổ Thu Chi HQ v5 (2 luồng VN - đ / Nhật - ¥)

Đủ 7 file để ghi đè lên v4:
- index.html
- app.js
- config.js
- manifest.json
- firestore.rules
- icon.png
- HUONG_DAN.md

Lưu ý tương thích dữ liệu cũ:
- Các giao dịch cũ không có trường `currency` sẽ tự hiểu là `VND` (Sổ VN).
- Ngân sách lưu ở `houses/{house}.budgets.{VND|JPY}`.
