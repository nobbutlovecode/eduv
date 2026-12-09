# EduV

Website tìm gia sư theo môn học, hình thức dạy và khu vực. Người học có thể mở hồ sơ đã duyệt, lưu gia sư trên trình duyệt và nhắn tin trực tiếp.

## Chạy cục bộ

Cài Node.js 24 trở lên, sau đó mở terminal trong thư mục dự án.

```powershell
node server.mjs
```

Mở [EduV tại http://127.0.0.1:3000](http://127.0.0.1:3000). Frontend dùng HTML, CSS và JavaScript thuần. Leaflet và phông chữ có sẵn trong dự án. Nền bản đồ cần kết nối Internet. Khi chạy trên `localhost` hoặc `127.0.0.1`, nếu một ô OpenStreetMap mặc định tải lỗi, EduV dùng nền dự phòng của Stadia Maps. Với nguồn tùy chỉnh qua `EDUV_TILE_URL`, nút **Thử lại** tải lại các ô lỗi từ nguồn đã cấu hình. [Hướng dẫn bản đồ cục bộ của Stadia Maps](https://docs.stadiamaps.com/tutorials/raster-maps-with-leaflet/)

Chọn **Đăng nhập** rồi chọn vai trò ngay dưới mục **Thử bằng tài khoản mẫu**. Để thử chat và duyệt theo thời gian thực, đăng nhập các vai trò khác nhau bằng hai hồ sơ trình duyệt hoặc hai trình duyệt.

| Vai trò | Tài khoản mẫu |
| --- | --- |
| Người dùng | `hvien@eduv.test` |
| Gia sư | `linh@eduv.test` |
| Quản trị viên | `admin@eduv.test` |

Mật khẩu mẫu dùng chung là `EduvDemo2026!`. Hồ sơ, ảnh chân dung và đánh giá trên danh mục ban đầu là dữ liệu minh họa.

## Luồng nghiệp vụ

- Tài khoản mới có vai trò Người dùng. Hồ sơ đăng ký gia sư gồm thông tin giảng dạy, trình độ và ghim vị trí. Khi Admin duyệt, hệ thống chuyển vai trò và công bố một tin đăng.
- Admin phải đánh dấu ít nhất một mục cần bổ sung khi từ chối hồ sơ hoặc yêu cầu đổi vị trí. Người nộp xem từng mục, ghi chú và thời điểm được nộp lại sau 24 giờ.
- Gia sư chỉnh sửa tin hiện có. Tọa độ công khai chỉ thay đổi khi Admin duyệt yêu cầu đổi vị trí.
- Khi gia sư xin ngừng dạy, tin đăng vẫn hiển thị và các cuộc trò chuyện hiện có chuyển sang chỉ đọc. Sau khi được duyệt, hệ thống ẩn tin đăng, chuyển vai trò về Người dùng và lưu lịch sử chat. Người học thấy thông báo **Gia sư không tồn tại**.
- Tin nhắn được lưu ở máy chủ. Server-Sent Events báo cho hai bên khi hộp thư thay đổi. Một lớp chỉ được tính vào số học viên của gia sư sau khi cả hai bên xác nhận.
- Bản đồ đặt ghim theo tọa độ đã duyệt. Khi trình duyệt từ chối GPS, người dùng phải nhập và chọn khu vực. Danh mục nhập tay có 34 tỉnh/thành phố và tên các quận/huyện từ GeoNames, gồm các địa danh lịch sử vẫn thường dùng để tìm kiếm. [GeoNames](https://www.geonames.org/export/)

## Dữ liệu và cấu hình

Bản chạy cục bộ lưu SQLite tại `data/eduv.sqlite`. Tệp `db/schema.sql` đặt nền cho PostgreSQL, với ba bảng vai trò `admins`, `users` và `tutors`, cùng tài khoản, phiên đăng nhập, tin đăng, yêu cầu duyệt, chat và xác nhận lớp. Khi chuyển sang PostgreSQL, phần kết nối và truy vấn của máy chủ sẽ cần dùng driver PostgreSQL, placeholder tương ứng và giao dịch phù hợp.

| Biến môi trường | Công dụng |
| --- | --- |
| `HOST`, `PORT` | Mặc định `127.0.0.1` và `3000` |
| `EDUV_DB` | Đường dẫn tệp SQLite hoặc `:memory:` |
| `EDUV_DEMO` | Đặt `0` và dùng một database mới để khởi tạo dữ liệu trống |
| `EDUV_ADMIN_EMAIL`, `EDUV_ADMIN_PASSWORD` | Tạo tài khoản Admin cho database trống. Mật khẩu cần từ 12 ký tự. |
| `EDUV_SECURE_COOKIE` | Đặt `1` khi chạy ứng dụng qua HTTPS |
| `EDUV_TILE_URL` | URL mẫu ô bản đồ Leaflet. Mặc định là OpenStreetMap. |

GPS cần ngữ cảnh trình duyệt bảo mật, chẳng hạn `localhost` hoặc HTTPS.

## Nguồn tài nguyên

- Bản đồ và thư viện. [OpenStreetMap](https://www.openstreetmap.org/copyright) · [Leaflet 1.9.4](https://leafletjs.com/reference-1.9.4.html)
- Địa danh Việt Nam. Dữ liệu GeoNames tóm lược từ `VN.txt`, chuẩn hóa một số nhãn tiếng Việt và tọa độ trung tâm để làm điểm bắt đầu khi xem bản đồ. [GeoNames, CC BY](https://www.geonames.org/export/)
- Phông chữ Be Vietnam Pro và giấy phép có trong `public/vendor`. [Be Vietnam Pro](https://github.com/google/fonts/tree/main/ofl/bevietnampro)
- Ảnh minh họa do ImageGen tích hợp tạo, lưu tại `public/assets/lesson.png` và `public/assets/tutors.png`.

<details>
<summary>Prompt tạo ảnh</summary>

**Ảnh trang chủ**

> Photorealistic natural editorial education photography for a wide Vietnamese tutoring marketplace website hero, about 3:2 landscape. A young adult Vietnamese woman tutor with shoulder-length black hair in a sage-green cotton overshirt and a teenage boy with short black hair and a cream t-shirt sit together on the right, smiling gently while working from an open notebook at a pale plywood desk. Tutor gestures at the notebook with a pencil, boy looks down studying, a second stack of two closed textbooks on desk. Real unposed expressions, eye-level, soft window light, subtly visible pale mint studio wall or study space, grounded real photography and softly diffused edges, bottom of frame at the desk, no computer, no text, no icon, no logos. Both people fill frame with a small amount of top headroom. Use very pale mint #e2f4ed for the backdrop, no dark areas in the background.

**Ảnh hồ sơ mẫu**

> Create one 3:2 landscape photo contact sheet of six separate authentic Vietnamese private tutor headshots in a precise edge-to-edge 3 columns by 2 rows grid, separate photos aligned to six equal rectangular cells with NO margins NO borders NO lettering. Each portrait is perfectly centered within its own cell, shoulders visible, head positioned just slightly above middle, about 12% headroom, face occupying about 40% of the cell width. Top left: 27-year-old Vietnamese woman with loose black hair wearing cream blouse, sage studio background. Top middle: 28-year-old Vietnamese man wearing dark round glasses, off-white tee and charcoal blue shirt, light blue studio background. Top right: 24-year-old Vietnamese woman with black hair tied back in a light blue blouse, warm peach studio background. Bottom left: friendly 32-year-old Vietnamese man with a side part in a beige sweater, dusty lavender background. Bottom middle: a warm 30-year-old Vietnamese woman with a short bob in a light lavender top, muted sand background. Bottom right: a smiling 29-year-old Vietnamese man in a moss green shirt, pale mint background. Real editorial portrait photography, professional natural soft daylight, modern education marketplace. No printed words, no graphics, no separator lines.

</details>
