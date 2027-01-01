# Sổ Thu Chi HQ v6 (2 luồng VN/Nhật + Thông báo trong app + Tự chỉnh màu)

Gồm 6 file (KHÔNG bao gồm icon.png theo yêu cầu — giữ nguyên file icon.png sẵn có trên repo):
- index.html
- app.js
- config.js
- manifest.json
- firestore.rules
- HUONG_DAN.md

Thay đổi chính ở v6:
1. Danh mục Chi mặc định: bỏ "Tiền nhà", đổi "Tiền điện" thành "Tiền điện, Internet" (tổng 11 mục + nút "+ Sửa/Thêm").
2. Sửa lỗi không chuyển được sang "Danh mục Thu" khi bấm "+ Sửa/Thêm".
3. Thông báo trong app (chuông 🔔 + đếm chưa đọc + toast realtime): hiển thị rõ người ghi & nhãn luồng (🇻🇳 VN / 🇯🇵 Nhật); bấm vào toast hoặc mục trong chuông sẽ tự chuyển đúng luồng và mở khoản đó để kiểm tra.
4. Thêm ô tự kéo chỉnh màu chủ đạo (<input type="color">) cạnh 5 bảng màu cơ bản + Dark Mode.
