# JourneyLink Mobile — React Native / Expo Go Android

Mobile ghi GPS; Web giám sát và quản lý. Firebase Authentication dùng chung tài khoản, Firestore lưu hành trình/quyền/thông báo. API Node kiểm tra quyền trước khi đọc/ghi; không mở quyền GPS trực tiếp cho mọi client Firestore.

Mã React Native, package.json, lockfile và dependency riêng nằm trong `mobile/`. Web/backend nằm trong `../web/`; Firebase dùng chung trong `../firebase/`. Các lệnh dưới đây chạy tại thư mục gốc JourneyLink.

## Chạy nhanh khi chưa có Firebase project

Yêu cầu Node **24.13+**, Java **21+**, điện thoại Android cài **Expo Go tương thích SDK 58**. Máy tính và điện thoại cùng Wi-Fi. Lần đầu cần Internet để tải package/emulator; bản đồ nền cũng cần Internet.

Tại thư mục gốc `D:\Code\JourneyLink`:

```powershell
npm.cmd --prefix web ci
npm.cmd --prefix mobile ci
npm.cmd run build
```

Terminal 1:

```powershell
npm.cmd run firebase:demo
```

Lệnh này mở Authentication Emulator **9099**, Firestore Emulator **8085**, Firebase UI **4000**, Web/API **3002**, tạo `person1/person2` nếu chưa có. Khi dừng bằng Ctrl+C, đợi dòng **Đã lưu Firebase Emulator vào firebase/data**; snapshot này được nạp lại lần chạy sau. Tắt cưỡng bức máy/tiến trình không bảo đảm export emulator. Không cần đăng nhập Firebase CLI hoặc tạo project cloud.

Terminal 2:

```powershell
npm.cmd run mobile
```

Mở Expo Go và quét QR trong terminal, hoặc mở URL `exp://<IP-máy-tính>:8081`. Địa chỉ máy chủ trong Mobile tự lấy IP của Metro và dùng cổng 3002. Có thể sửa tại màn hình đăng nhập, ví dụ `http://192.168.0.103:3002`. Không nhập `localhost` trên điện thoại vì đó là chính điện thoại.

Phiên hiện tại có [ảnh QR Expo Go](../web/docs/screenshots/mobile-expo-qr.png) cho `exp://192.168.0.103:8081`. Khi IP thay đổi, dùng QR mới từ terminal hoặc tạo lại: `node web/scripts/mobile-qr.mjs exp://<IP-mới>:8081`.

Mở Web trên máy tính: **http://127.0.0.1:3002/?mode=firebase**. Firebase UI: **http://127.0.0.1:4000**. Cổng **3001** vẫn là backend SQLite cũ; tài khoản/dữ liệu SQLite và Firebase tách riêng, dù tài khoản demo có cùng email/mật khẩu.

| Nơi đăng nhập | Email | Mật khẩu |
|---|---|---|
| Mobile | `person1@example.test` | `Person123456!` |
| Web | `person2@example.test` | `Person123456!` |

## Kịch bản kiểm tra Web–Mobile

1. Mobile đăng nhập person1, tab **Ghi GPS**, nhập tên và **Bắt đầu ghi GPS**. Cho phép vị trí; đứng ngoài trời nếu khó lấy mẫu GPS.
2. Mobile tab **Chia sẻ**, tìm `person2@example.test`. Giữ **Chia sẻ thêm tuyến chuyến hiện tại**, chọn thời hạn và **Mời xem vị trí trực tiếp**.
3. Web person2 → **Vòng kết nối → Chấp nhận**. Mở **Theo dõi trực tiếp**: thấy marker và tuyến đã ghi; vị trí đơn thuần không có tuyến/điểm đến.
4. Di chuyển khi Mobile mở. GPS lấy khoảng 5 giây/mẫu; hàng đợi gửi khi đồng bộ khoảng 4 giây. Web cập nhật khoảng 2 giây. Tốc độ này là demo, không bảo đảm realtime cứng.
5. Bấm **Tạm dừng ghi**, di chuyển rồi **Tiếp tục ghi**. Phần không ghi tạo segment mới; Web/Mobile không nối một đường giả qua khoảng dừng này, quãng đường không cộng khoảng trống. Web tách thời gian này thành **Không ghi GPS**, không tính nhầm là đang di chuyển/dừng nghỉ.
6. Ngắt Wi-Fi điện thoại trong lúc vẫn mở app và GPS còn bật: điểm chờ gửi tăng. Bật lại Wi-Fi → chờ hoặc bấm **Đồng bộ lại**. Chỉ xóa điểm khỏi bộ đệm sau khi server xác nhận; gửi lại không tạo trùng.
7. **Kết thúc hành trình** sau ít nhất hai mẫu. Nếu offline, trạng thái chờ đồng bộ kết thúc; sau xác nhận mới về sẵn sàng. Chuyến xuất hiện trong lịch sử person1.
8. Mobile **Lịch sử → Chia sẻ chuyến này**, chọn person2. Web chấp nhận lời mời lịch sử rồi xem detail/replay. Quyền live không tự chuyển thành history khi kết thúc.
9. Mobile thu hồi grant; Web đang mở sẽ mất quyền sau lần đồng bộ kế tiếp. Mobile cũng có tab Theo dõi/Lịch sử để xem người khác khi họ chia sẻ ngược lại.
10. Tab **Thông báo** gửi **SOS thử nghiệm** tới người có kết nối được chấp nhận còn hạn. Web nhận sự kiện, đánh dấu đọc/xử lý. Không có SMS, cứu hộ hay push nền; “đã lưu” không có nghĩa người nhận đã đọc.

Mỗi lời mời tuyến gắn với ID chuyến. Nếu đã có grant live cũ, có thể thu hồi và mời lại cho chuyến mới, hoặc chỉnh phạm vi bằng Web của chủ sở hữu. Không tự cấp tuyến của các chuyến tương lai.

## Phạm vi demo

- GPS thật dùng `expo-location` trên thiết bị. Web không xin quyền vị trí và không ghi GPS.
- Expo Go demo chỉ ghi khi app ở foreground. Ra nền tự tạm dừng và giữ chuyến; trở lại bấm Tiếp tục. GPS nền cần development build và kiểm chứng trên thiết bị, không nằm trong bản Expo Go này. [Tài liệu Expo Location](https://docs.expo.dev/versions/latest/sdk/location/).
- Firebase JS SDK dùng Authentication với persistence AsyncStorage; tương thích cách dùng Expo Go theo [hướng dẫn Expo](https://docs.expo.dev/guides/using-firebase/).
- `react-native-maps` hiển thị marker/polyline trên Android Expo Go; bản APK riêng cần cấu hình Maps theo [hướng dẫn Expo](https://docs.expo.dev/versions/latest/sdk/map-view/).
- GPS và sự kiện pause/resume/finish được lưu AsyncStorage theo Firebase project và UID; giới hạn 10.000 điểm chờ gửi. Khôi phục sau mở lại thành paused, không tự bật GPS. Không cho logout khi còn chuyến chưa kết thúc/chưa đồng bộ.
- Bắt đầu chuyến mới cần kết nối để server tạo ID; sau đó ghi, tạm dừng, tiếp tục và yêu cầu kết thúc có thể xếp hàng khi offline. Đăng nhập lần đầu cũng cần kết nối. Không lưu password do người dùng nhập vào AsyncStorage.
- Thông báo là in-app khi app đang mở; chưa triển khai FCM/push nền.
- Bản đồ thiết bị nối các mẫu GPS; chưa lọc nhiễu/snap đường. Accuracy trên 1.000 m bị loại. Sai số thực tế phụ thuộc cảm biến và môi trường.
- Chưa có quản trị nhóm đầy đủ, Mobile replay theo thanh thời gian hoặc APK phát hành. Web vẫn có replay.

## Lỗi kết nối thường gặp

- Không mở được server từ điện thoại: kiểm tra cùng Wi-Fi, IP hiện tại, cổng **3002/9099/8081**, quyền mạng riêng của Node/Java trong Windows Firewall. Không cần tắt toàn bộ firewall.
- Không thấy dữ liệu Web: kiểm tra đang mở **3002 + chế độ Firebase**, cùng Firebase project và đúng tài khoản; lời mời phải accepted/chưa hết hạn.
- Không thấy tuyến: chủ phải cấp thêm đúng hành trình, không chỉ quyền vị trí.
- Mở Expo Go báo SDK không khớp: cài bản Expo Go phù hợp SDK 58. Đã khóa dependency và kiểm tra bằng `expo install --check`.
- Đổi server/project: kết thúc và đồng bộ chuyến, đăng xuất, đóng/mở app rồi đổi URL. Không xóa app/AsyncStorage khi còn điểm chưa gửi.

## Kiểm thử

Từ thư mục gốc:

```powershell
npm.cmd test
npm.cmd run test:mobile
npm.cmd run build
npm.cmd run test:firebase
npm.cmd run test:e2e
npm.cmd --prefix mobile run export:android
```

`test:firebase` chạy emulator riêng ở **9098/8086**, project `demo-journeylink-test`, không dùng dữ liệu person1/person2 của phiên demo. Kiểm tra Auth, Firestore transaction, receipts chống trùng, pause gap, SOS, export/thu hồi, Firestore Rules và trình duyệt Web thật. `test:mobile` kiểm tra bộ đệm offline/restart/storage failure và gửi đồng thời. `export:android` xác minh Metro/Hermes bundle, không thay thế chạy trên điện thoại. Chưa có điện thoại/Android emulator được kết nối trong môi trường kiểm thử này.

## Nối Firebase cloud sau này

1. Tạo Firebase project, bật **Authentication → Email/Password**, tạo **Cloud Firestore**.
2. Đăng ký Web app trong Firebase project để lấy apiKey/projectId/appId/authDomain. Cả Web và Mobile nhận cấu hình công khai này từ API.
3. Sao chép `web/.env.firebase.example` thành `web/.env.firebase`, điền cấu hình. Thiết lập ADC trên máy chủ hoặc `GOOGLE_APPLICATION_CREDENTIALS` trỏ tới file service account lưu ngoài repo. Không đưa private key lên Web/Mobile hoặc gửi qua chat. [Firebase Admin setup](https://firebase.google.com/docs/admin/setup).
4. Deploy Firestore Rules bằng `node web/node_modules/firebase-tools/lib/bin/firebase.js deploy --only firestore:rules --project <project-id>` sau khi đăng nhập Firebase CLI. Rules chặn toàn bộ truy cập trực tiếp; Admin SDK tại API xử lý quyền owner/viewer. Không dùng test-mode public rules.
5. Dừng emulator demo; chạy `npm.cmd run firebase:server`. Tạo tài khoản mới bằng Mobile/Web; tài khoản emulator không tự được chuyển lên cloud. Server vẫn cần địa chỉ mà điện thoại truy cập được; khi đưa Internet phải phục vụ HTTPS.

Firestore hiện là thiết kế demo tải nhỏ: server đọc snapshot các collection rồi lọc theo quyền, GPS chia chunk 200 điểm để tránh document quá lớn. Trước production cần phân trang/query theo actor, TTL receipts, giới hạn tốc độ và theo dõi chi phí. Chưa triển khai cloud hoặc thay đổi dịch vụ Firebase bên ngoài trong phiên này.
