# Tài khoản thật và các điều chỉnh logic — 26/11/2026

> Đã bổ sung Mobile demo React Native/Expo Go và Firebase Auth/Firestore Emulator. Dùng Web Firebase cổng 3002; backend SQLite cổng 3001 giữ riêng. Xem [hướng dẫn Mobile và tài khoản person1/person2](../../mobile/README.md). Các chỗ “Mobile dự kiến/chưa triển khai” bên dưới mô tả mốc trước Mobile demo; hiện vẫn chưa có GPS nền hoặc app phát hành.

## Hai chế độ độc lập

- **Demo:** bốn hồ sơ mẫu, GPS mô phỏng, localStorage `journeylink.demo.v1`. Đổi hồ sơ và reset chỉ có trong demo. Các tab cùng origin nhận thay đổi qua sự kiện storage.
- **Tài khoản:** đăng ký/đăng nhập bằng email và mật khẩu, phiên bằng cookie HttpOnly/SameSite=Strict, dữ liệu lưu SQLite phía server. Không gửi token hay bản sao dữ liệu tài khoản vào localStorage. Không có đổi vai sang tài khoản người khác.

Từ **Quyền riêng tư → Mở tài khoản thật** hoặc nút trên header để chuyển sang tài khoản. Đăng xuất rồi chọn **Trải nghiệm demo** để quay lại dữ liệu mẫu. Cookie phiên dùng chung giữa các tab cùng origin; thử hai người đồng thời bằng hai browser profile/context riêng.

## Chạy

Yêu cầu **Node.js 24.13 trở lên**, đã chạy trên Node 24.16.0. SQLite dùng module tích hợp `node:sqlite`; tham khảo [tài liệu Node.js 24.16](https://nodejs.org/download/release/v24.16.0/docs/api/sqlite.html).

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd run server
```

Mở **http://127.0.0.1:3001**. Backend phục vụ cả `dist/` và `/api`. Database tự tạo tại `server/data/journeylink.sqlite`, không có tài khoản mẫu hoặc mật khẩu mặc định. Thư mục này được gitignore; sao lưu database khi cần bảo toàn tài khoản.

Khi phát triển: chạy `npm.cmd run server` và `npm.cmd run dev` trong hai terminal, mở **http://127.0.0.1:5173**. Vite proxy `/api` về cổng 3001. Demo vẫn chạy khi không có backend; tài khoản cần backend.

Biến môi trường: `HOST` (mặc định `127.0.0.1`), `PORT` (3001), `DATABASE_PATH`, `SECURE_COOKIES` (`true` khi phục vụ HTTPS), `ALLOWED_ORIGINS` (các origin chính xác, cách nhau bằng dấu phẩy). Nhiều thiết bị cần cùng truy cập một địa chỉ server. Không mở một database từ nhiều tiến trình server.

Chưa triển khai dịch vụ Internet. Chưa có xác minh email, quên mật khẩu, Mobile, GPS nền, đồng bộ offline hay gửi cứu hộ. Web không yêu cầu quyền vị trí của trình duyệt.

## Vai trò Web, Mobile và backend

| Thành phần | Trách nhiệm |
|---|---|
| Web | Giám sát vị trí, theo dõi chuyến được chia sẻ, xem lịch sử/chi tiết/replay, quản lý kết nối và quyền, phân tích, xem/xử lý cảnh báo |
| Mobile dự kiến | Xin quyền vị trí, bắt đầu/dừng/kết thúc ghi hành trình, lấy GPS và gửi batch; xử lý GPS nền, pin và mất mạng theo khả năng hệ điều hành |
| Backend | Xác thực, lưu GPS/hành trình, kiểm tra quyền, phục vụ Web/Mobile và sự kiện |

Web không gọi Geolocation API, không bắt đầu/dừng ghi hay kết thúc chuyến. Dashboard và Theo dõi trực tiếp là giao diện quan sát. Mobile chưa triển khai; API nguồn dữ liệu đã có, hiện kiểm thử bằng client giả lập.

Gia đình/Bạn bè trong demo là nhãn mẫu; phiên bản tài khoản hiện có kết nối qua email và grant theo người. Chưa có CRUD nhóm, vai trò quản trị/thành viên hoặc lời mời gia nhập nhóm. Thành viên nhóm không mặc nhiên có quyền xem tọa độ. SOS hiện chỉ thử nghiệm nội bộ, chưa phải cảnh báo cứu hộ tự động.

## Theo dõi và chia sẻ

1. Đăng ký hai tài khoản trong hai trình duyệt riêng.
2. Nguồn Mobile dự kiến gọi `journey-start`, gửi `journey-points` kèm accuracy/timestamp. Mỗi tài khoản có tối đa một chuyến đang diễn ra. Hiện có thể giả lập nguồn này qua API; tài khoản mới chưa có dữ liệu nếu chưa có nguồn gửi.
3. Web hiển thị vị trí và tuyến theo quyền được cấp. Không có mẫu mới đủ 5 phút thì vị trí mất cập nhật; đóng Web không dừng hành trình của nguồn gửi.
4. Nguồn Mobile gọi `journey-finish` sau ít nhất hai mẫu GPS có timestamp tăng. Server chuyển completed, lưu đầu/cuối, thông báo cho người có quyền live. Thông báo không chứa tên chuyến/điểm đến riêng tư.
5. Tại **Vòng kết nối**, tìm đúng email trong **Kết nối bằng email**, rồi chọn người nhận khi mời. Chọn vị trí, tuyến hiện tại hoặc lịch sử theo nhu cầu.
6. Chia sẻ một/nhiều chuyến từ **Lịch sử**; toàn bộ lịch sử có ghi rõ bao gồm chuyến hoàn thành sau này. Người nhận đăng nhập để chấp nhận. Không tự gửi email.
7. Thu hồi chặn API ngay; UI người nhận đồng bộ trong khoảng 2 giây khi kết nối bình thường. Xuất JSON kiểm tra lại quyền trên server tại thời điểm xuất.

Tuyến thiết bị nối các mẫu từ nguồn gửi, không tự snap vào đường phố; tốc độ/dừng nghỉ có thể chịu nhiễu GPS. Xử lý bộ đệm offline và GPS nền thuộc phần Mobile sắp phát triển.

## Các quy tắc đã sửa

- Pending, hết hạn hoặc revoked không hiển thị tên/ngày/tuyến/danh sách chuyến cho người nhận. Chỉ còn thông tin lời mời và phạm vi khái quát; chủ vẫn xem dữ liệu của mình.
- Mô phỏng chạy **1 giây đồng hồ = 1 giây GPS**, bắt đầu 25% tuyến 40 phút, còn khoảng 30 phút. Tốc độ dùng cùng đồng hồ với vị trí.
- Chuyến mô phỏng tới đích chuyển completed, vào lịch sử/thống kê, lưu và thông báo một lần. Reload không tạo trùng. Stopped/stale không tự hoàn thành. Device chỉ kết thúc khi chủ yêu cầu, không suy đoán đến đích khi hết điểm GPS.
- Mất cập nhật suy từ thời gian mẫu cuối, ngưỡng 5 phút. Demo có công tắc **Ngắt cập nhật GPS mô phỏng** trong hồ sơ Linh. Pause chia sẻ ngăn người khác xem nhưng không dừng ghi chuyến của chủ.
- Chỉ báo thành công sau khi localStorage/API lưu được. Lỗi lưu demo không áp dụng thay đổi. API chạy transaction có revision; xung đột revision được tải mới và thử lại một lần, server kiểm tra lại mọi quyền.
- Nút tạm dừng mô phỏng chỉ có trong demo và đóng băng hiển thị. Chế độ tài khoản tự cập nhật từ server; không có điều khiển ghi GPS hoặc kết thúc chuyến trên Web.

## API và lưu trữ

| API | Hành vi |
|---|---|
| POST /api/auth/register | Tạo tài khoản và phiên, mật khẩu băm scrypt với salt riêng |
| POST /api/auth/login | Kiểm tra mật khẩu, tạo phiên 7 ngày |
| POST /api/auth/logout | Hủy phiên tại server và cookie |
| GET /api/state | Snapshot chỉ có dữ liệu actor được phép nhận |
| GET /api/contacts?email= | Tra cứu đúng email người nhận đã đăng ký |
| POST /api/commands | Batch profile/invite/grant/notification/sos/journey-start/journey-points/journey-finish |
| GET /api/journeys/:id/export | Kiểm tra quyền history khi export |
| GET /api/health | Kiểm tra tiến trình |

Actor lấy từ session, không tin ownerId/activeUserId client. Chỉ chủ sửa/thu hồi quyền; người nhận chấp nhận/từ chối pending chưa hết hạn. Vị trí đơn thuần không trả title/from/to/trail/stops. Lịch sử không được phép vắng hoàn toàn khỏi response.

SQLite có accounts, sessions, application. Application lưu JSON có revision trong một row, cập nhật transaction đồng bộ; phù hợp MVP tải nhỏ, chưa tối ưu dữ liệu GPS lớn. Session token lưu dạng hash. API giới hạn JSON/batch GPS, kiểm tra tọa độ, timestamp tăng và accuracy; chặn mutation khác origin, giới hạn tần suất auth. Lỗi giữa batch rollback toàn bộ.

## Kiểm thử

`npm.cmd test` chạy logic và API với database riêng; `npm.cmd run test:e2e` mở Vite 5176 và API in-memory 5177, không dùng DB tài khoản thật. API test có restart SQLite; E2E gửi dữ liệu GPS qua API để giả lập Mobile và kiểm tra Web không yêu cầu quyền GPS. Chưa kiểm tra cảm biến ngoài thực địa hoặc tải nhiều người dùng.
