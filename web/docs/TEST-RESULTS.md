# Kiểm thử và kết quả thực tế

## Tách Web và Mobile thành thư mục riêng — 26/11/2026

Đã chuyển toàn bộ Web/frontend/backend, dependency, build, kiểm thử và tài liệu vào `web/`. React Native giữ riêng trong `mobile/`; Firebase Rules/snapshot giữ ở thư mục dùng chung `firebase/`. Package gốc chỉ chuyển tiếp lệnh, không chứa dependency ứng dụng.

Đã chạy lại sau khi di chuyển: **20/20** logic/API, **5/5** Mobile offline, **27/27** E2E, bài tích hợp Firebase/Auth/Firestore/Rules/Chromium, production smoke **14 màn hình**, build Web và bundle Android **673 modules** đều đạt. Báo cáo Playwright nằm tại `web/playwright-report/index.html` tính từ thư mục gốc.

Đã xác nhận `person1` và `person2` đăng nhập được ở cả SQLite và Firebase, và Metro Android vẫn phục vụ SDK 58 trên LAN. Dữ liệu SQLite ở `web/server/data`, snapshot Firebase ở `firebase/data`; không tạo lại hoặc đặt lại tài khoản khi tách thư mục. [Cấu trúc và lệnh chạy từ gốc](../../README.md).

## Mobile React Native + Firebase — 26/11/2026

Môi trường Node 24.16.0, Java 22.0.2, Expo SDK 58.0.26, React Native 0.88.1, Firebase JS 13.4.0, Firebase CLI 15.37.0. Chưa có Android/điện thoại vật lý kết nối; các kết quả dưới đây không phải kiểm thử cảm biến thực địa.

| Lệnh / kiểm tra | Kết quả thực tế |
|---|---|
| `npm.cmd test` | **20 đạt, 0 lỗi** (logic và API SQLite), gồm gap GPS và nội suy segment |
| `npm.cmd run test:mobile` | **5 đạt, 0 lỗi**: offline, mất ACK, restart, đầy bộ nhớ, đồng thời và tách tài khoản |
| `npm.cmd run build` | Thành công; Firebase Auth lazy-load; Web không thu GPS |
| `npm.cmd run test:firebase` | **Đạt** bài tích hợp Auth + Firestore Emulator, API, Rules và Chromium Web |
| `npm.cmd run test:e2e` | **27 đạt, 0 lỗi**, sau khi tích hợp Firebase vào Web |
| E2E sau chỉnh segment/thống kê | **3 đạt**, dashboard/marker, replay/export, analytics |
| `npm.cmd run test:production` | **PASS** đủ 14 màn hình demo/tài khoản, không pageerror |
| `expo install --check` trong mobile | Dependency tương thích SDK 58 |
| `npm.cmd --prefix mobile run export:android` | **Thành công**, 673 modules, Hermes bundle khoảng 2 MB |
| Expo Metro trên LAN | Manifest Android trả `exposdk:58.0.0`, launchAsset trỏ IP LAN cổng 8081 |
| Dừng/khởi động lại Firebase demo trên Windows | Đã kiểm tra Ctrl+C xuất snapshot mới; nạp lại và đăng nhập person1 thành công; tiến trình Java/API được dọn |

Bài Firebase dùng emulator riêng **9098/8086**, project `demo-journeylink-test`; dữ liệu phiên demo **9099/8085** không bị dùng cho test. Kiểm tra gồm: token sai/thiếu bị chặn; live-only không có tuyến/tên/điểm đến; grant accepted đúng scope; pause không nhận điểm, resume tạo segment; không cộng quãng đường hay thời gian di chuyển qua gap; requestId gửi lại không tạo trùng; SOS tới đúng người nhận; live không thành history sau kết thúc; history/export bị chặn sau thu hồi; Firestore client không đọc/ghi trực tiếp được dữ liệu.

Chromium đăng nhập Firebase bằng UI thật và hiển thị marker/tuyến do nguồn Mobile giả lập gửi, sau đó tự xóa marker khi thu hồi. [Ảnh Web Firebase](screenshots/firebase-web-live.png). Các log `PERMISSION_DENIED` trong test Rules là lỗi được cố ý tạo để xác nhận chặn truy cập.

Firebase demo dùng `person1/person2`, không cần project cloud. Cloud chưa được cấu hình/triển khai. SOS chỉ in-app, chưa có FCM/push nền/SMS. Expo Go chỉ GPS foreground; ra nền tự pause. [Hướng dẫn Mobile và quy trình kiểm tra bằng điện thoại](../../mobile/README.md).

## Điều chỉnh vai trò Web–Mobile — 26/11/2026

Đã bỏ component ghi GPS và CSS liên quan khỏi Web. Dashboard/Theo dõi trực tiếp chỉ quan sát dữ liệu được chia sẻ. API nhận GPS và hoàn thành chuyến giữ lại cho nguồn Mobile dự kiến.

Bài E2E tài khoản đã đổi sang gửi dữ liệu qua API để giả lập Mobile, kiểm tra marker trên Web, chia sẻ/thu hồi/replay và đăng nhập thiết bị khác. Bài này xác nhận không có nút ghi/kết thúc trên dashboard/live và không gọi `getCurrentPosition`/`watchPosition`. Đã chạy đạt. Lượt 27/27 bên dưới ghi lại mốc trước khi tách vai trò.

## Kết quả hiện tại — 26/11/2026

Windows/PowerShell, Node.js **24.16.0**, Chromium Playwright. Các mục phía dưới lưu bằng chứng của phiên bản demo cũ.

| Kiểm tra đã chạy | Kết quả |
|---|---|
| `npm.cmd test` | **19 đạt, 0 lỗi**: 16 logic và 3 bài API tích hợp |
| `npm.cmd run build` | Thành công; 1607 modules; JS 485,65 kB, gzip 146,61 kB |
| `npm.cmd run test:e2e` | **27 đạt, 0 lỗi**, 1,5 phút |
| `npm.cmd run test:production` | **PASS**, 14 route của hai chế độ, 0 pageerror; dist do Node backend phục vụ |

Các kiểm tra mới bao gồm:

- Không preview tên/ngày/tuyến lịch sử khi pending, expired hoặc revoked, kể cả phần details đã mở trước hết hạn.
- Tốc độ live khớp độ dịch chuyển theo đồng hồ; ngắt GPS giữ vị trí cuối, sau 5 phút thành stale và phục hồi khi có tín hiệu.
- Tới đích chuyển completed, lưu lịch sử và arrival notification đúng một lần qua reload; live không tự cấp history.
- Lỗi quota không áp dụng hồ sơ và không báo thành công; thử lại lưu được.
- API chặn giả mạo actor, người ngoài, chủ tự chấp nhận, người nhận tự tăng quyền, GPS không hợp lệ, timestamp trùng khác dữ liệu, export sau thu hồi, chấp nhận sau hết hạn và session hết hạn.
- Batch GPS gửi lại giống hệt không tạo điểm trùng. Transaction rollback và revision ngăn ghi đè snapshot cũ. SQLite giữ tài khoản/chuyến đi qua khởi động lại server.
- E2E hai browser context độc lập: đăng ký, GPS giả lập qua Geolocation API, kết thúc chuyến, tìm người nhận bằng email, gửi/chấp nhận lịch sử, replay, export, thu hồi khi trang đang mở, đăng nhập cùng tài khoản ở browser context thứ ba và đăng xuất.
- 22 bài hồi quy cũ và responsive demo 320 px đến desktop tiếp tục đạt.

Lượt E2E đầu phát hiện xung đột revision khi tài khoản khác vừa đăng ký và tín hiệu GPS tạm mất khi đổi tọa độ. Đã sửa tải mới/thử lại revision, nhận mẫu GPS đầu cùng lệnh tạo chuyến, giữ watch khi lỗi GPS tạm thời; lượt đầy đủ cuối đạt 27/27.

Test API dùng database riêng; E2E chạy API in-memory cổng **5177**, Vite **5176**; production smoke dùng cổng động và database in-memory. Không tạo tài khoản kiểm thử trong database vận hành.

[Bằng chứng smoke máy đọc được](production-accounts-smoke.json), [ảnh đăng nhập](screenshots/production-auth.png), [ảnh tài khoản](screenshots/production-account.png), [hướng dẫn hai chế độ](REAL-ACCOUNTS.md).

Chưa kiểm thử điện thoại thật, độ chính xác cảm biến thực địa, GPS nền, mất mạng kéo dài/offline, tải lớn hoặc triển khai HTTPS Internet. Nhiều thiết bị đã kiểm tra bằng browser context độc lập cùng backend, chưa bằng thiết bị vật lý.

Ngày thực hiện: **12/11/2026**, môi trường Windows/PowerShell, Node.js **24.18.0**, Chromium cài qua Playwright. Kết quả dưới đây là lệnh đã chạy, không phải checklist dự kiến. Không chạy GitHub Actions hay triển khai Internet.

## Tách vị trí trực tiếp và hành trình trực tiếp — kết quả hiện tại

- `npm.cmd test`: **14 passed, 0 failed**. Kiểm tra vị trí không có tuyến/điểm đến, cấp quyền đúng ID hành trình, hết hạn/thu hồi/pause, kiểm tra scope lưu trữ.
- `npm.cmd run test:e2e`: **22 passed, 0 failed**, 1,4 phút. Bài mới xác nhận marker vẫn hiện khi không có đường; không hiện điểm đến/progress/legend; chủ sở hữu chọn chuyến và lưu qua reload; đúng người mới có tuyến; chọn người khác hoặc bỏ chia sẻ chuyến xóa toàn bộ đường trên cả live/overview. Các bài responsive 320 px đến desktop và chia sẻ lịch sử vẫn đạt.
- `npm.cmd run build`: thành công, 1602 modules. `node tests/production-smoke.mjs`: **PASS**, 7 trang, 0 pageerror. Đã xem ảnh production với chế độ chỉ vị trí và không có đường hành trình.

## Mốc cập nhật chia sẻ lịch sử

- `npm.cmd test`: **13 passed, 0 failed**, gồm kiểm tra phạm vi từng chuyến, lời mời chờ chấp nhận, toàn bộ lịch sử, chủ sở hữu, lời mời trùng, hết hạn và thu hồi.
- `npm.cmd run test:e2e`: **21 passed, 0 failed**, 1,6 phút. Ba bài mới kiểm tra chia sẻ từ chi tiết, chặn URL trước chấp nhận, chỉ xem chuyến được chọn, không chia sẻ tiếp, thu hồi; chọn hai chuyến trên màn hình 390 px và lưu qua reload; toàn bộ lịch sử tự hết hạn ngay khi đang mở trang chi tiết.
- `npm.cmd run build`: thành công, 1602 modules; JS 465,95 kB (gzip 140,65 kB), CSS 48,15 kB (gzip 13,93 kB).
- `node tests/production-smoke.mjs`: **PASS**, đủ 7 trang trên preview 4173, 0 pageerror. [Kết quả production](production-smoke.json).
- Đã xem ảnh biểu mẫu chia sẻ trên mobile, không tràn ngang: [ảnh giao diện](screenshots/history-sharing-mobile.png). [Hướng dẫn chia sẻ](HISTORY-SHARING.md).

## Mốc cập nhật tuyến bám đường phố

- `npm.cmd test`: **11 passed, 0 failed, 0 skipped**, gồm kiểm tra giữ toàn bộ đỉnh góc rẽ của ba tuyến nguồn, đoạn mẫu tối đa 12 m, độ dài khớp OSRM trong sai số 2%, timestamp đầu/cuối và đúng 60 giây dừng.
- `npm.cmd run test:e2e`: **18 passed, 0 failed, 0 skipped**, 59,5 giây. Bổ sung kiểm tra nâng cấp các tuyến đã lưu qua repository, giữ tên hồ sơ, grant đã thu hồi và thông báo đã đọc, sau đó mở replay thành công.
- `npm.cmd run build`: thành công, 1599 modules; JS khoảng 455,16 kB, gzip 138,06 kB. `node tests/production-smoke.mjs`: PASS trên đủ 7 trang, không pageerror.
- Đã chụp và xem trực quan cả ba tuyến: [Bách khoa → Hoàn Kiếm](screenshots/road-bach-khoa-hoan-kiem.png), [Thống Nhất → Văn Miếu](screenshots/road-thong-nhat-van-mieu.png), [Nhà hát Lớn → Trúc Bạch](screenshots/road-nha-hat-truc-bach.png). Tuyến theo geometry mạng đường; không nối thẳng qua ô phố.
- Report HTML từ lượt đầy đủ gần nhất có **18 bài**. [Nguồn tuyến và cách migration](ROAD-ROUTES.md). Các mục bên dưới lưu kết quả của mốc phiên bản ban đầu, trước cập nhật tuyến bám đường.

## Lịch sử kiểm thử phiên bản ban đầu

| Lệnh / lượt kiểm tra | Kết quả thực tế |
|---|---|
| npm.cmd install | Thành công; 70 package được thêm; audit tại thời điểm cài báo 0 vulnerabilities |
| npm.cmd test | **9 passed, 0 failed, 0 skipped** |
| npm.cmd run build | Thành công, 1596 modules; tạo `dist/` |
| npm.cmd run test:e2e — toàn bộ | **17 passed, 0 failed, 0 skipped**, 49,4 giây |
| E2E sau chỉnh padding bản đồ / định dạng CSS | **5 passed**, gồm dashboard/marker và 4 kích thước màn hình; 20,3 giây |
| node tests/production-smoke.mjs | **PASS** với bản dist trên preview; 7 route, 0 pageerror |

Build cuối: JS ~442,40 kB, gzip ~133,70 kB; CSS ~46,08 kB, gzip ~13,52 kB. Đây là số liệu build, chưa phải đo hiệu năng thực tế trên thiết bị yếu. Audit không thay thế kiểm toán bảo mật.

Ở mốc ban đầu, lượt đầy đủ 17 bài đạt trước thay đổi padding fitBounds và định dạng CSS; sau đó chạy lại 5 bài liên quan đến bản đồ/bố cục và smoke test production. Report của mốc này đã được thay bằng lượt đầy đủ 18 bài ở cập nhật bám đường phía trên. Kết quả production mới nhất máy đọc được ở [production-smoke.json](production-smoke.json).

## 9 bài kiểm thử logic

| Nhóm | Kết quả |
|---|---|
| Bộ seed: liên kết owner, timestamp tăng, tọa độ hợp lệ, metrics có ý nghĩa | PASS |
| Quyền pending/accepted/revoked, ranh giới hết hạn, tách live/history, chủ sở hữu | PASS |
| Pause live: chặn người khác xem trực tiếp, giữ lịch sử | PASS |
| Grant có hướng: thu hồi quyền cấp đi không đổi quyền nhận vào | PASS |
| Replay nội suy theo timestamp, giữ stop, clamp đầu/cuối, empty points | PASS |
| Từ khóa, owner, ngày Việt Nam và mốc đổi ngày UTC+7 | PASS |
| Thống kê tổng khớp nguồn, zero fill, loại chuyến live | PASS |
| Snapshot mô phỏng: tiến độ, đến đích và thời điểm stale | PASS |
| Từ chối dữ liệu lưu bị hỏng/không tương thích | PASS |

Nguồn: `tests/domain.test.js`, chạy bằng Node built-in test runner.

## 17 bài E2E đã chạy

| STT | Bài kiểm tra | Kết quả |
|---:|---|---|
| 1 | Dashboard, Leaflet thật, 3 marker, chọn marker, pause/resume mô phỏng, lọc vòng, control map | PASS |
| 2 | Điều hướng 7 trang, reload từng trang, route lạ, thu pageerror | PASS |
| 3 | Tìm kiếm, lọc người, xóa lọc, empty state, khoảng ngày sai | PASS |
| 4 | Replay tiến thời gian, pause, chọn 60×, reset, seek cuối, tự kết thúc, tải JSON | PASS |
| 5 | Bỏ history cấp đi, reload giữ thay đổi, đổi người nhận, chặn danh sách và URL detail | PASS |
| 6 | Pause live của Linh, quay lại Trường không còn marker Linh | PASS |
| 7 | Thu hồi, tạo lời mời, chưa chấp nhận không có quyền, nhận lời rồi xem được | PASS |
| 8 | Grant hết hạn không còn marker; UI rỗng rõ ràng | PASS |
| 9 | Tạo SOS demo, xử lý, đọc tất cả, reload còn trạng thái | PASS |
| 10 | Analytics tổng khớp bộ GPS lưu, đổi khoảng và phạm vi dữ liệu | PASS |
| 11 | Đổi tên dài, reload, hủy reset, xác nhận reset cập nhật form | PASS |
| 12 | JSON lưu bị lỗi → khôi phục; chặn request tile → thông báo tải map lỗi | PASS |
| 13 | Chuyến không có tọa độ → empty map state, không pageerror | PASS |
| 14 | Desktop 1440×1000: 6 trang không tràn ngang, ảnh full page | PASS |
| 15 | Tablet 820×1180: 6 trang không tràn ngang, ảnh full page | PASS |
| 16 | Mobile 390×844: menu điều hướng, 6 trang không tràn ngang, ảnh full page | PASS |
| 17 | Mobile nhỏ 320×740: menu điều hướng, 6 trang không tràn ngang, ảnh full page | PASS |

Nguồn: `tests/e2e/journeylink.spec.js`, context trình duyệt tách biệt theo bài. E2E tự mở Vite cổng 5176. Test lỗi tile cố ý abort kết nối OpenStreetMap; không coi lỗi network đó là lỗi React.

## Kiểm tra production và ảnh bằng chứng

Đã build và mở Vite preview tại `http://127.0.0.1:4173`. Script `tests/production-smoke.mjs` xác minh bootstrap HTTP 200, route active đúng, heading hiện ở 7 trang, 3 marker trong tổng quan, màn hình replay mở được, **không phát sinh pageerror**. Hash navigation không gửi lại HTTP document và có thể trả null response; script phân biệt trường hợp này.

- [Dashboard production](screenshots/production-overview.png)
- [Chia sẻ production](screenshots/production-sharing.png)
- [Thống kê production](screenshots/production-analytics.png)
- [Replay production](screenshots/production-replay.png)
- [Desktop](screenshots/desktop.png), [tablet](screenshots/tablet.png), [mobile](screenshots/mobile.png), [320px](screenshots/small-mobile.png)

Đã xem trực quan ảnh desktop/mobile trong quá trình hoàn thiện, điều chỉnh map để fit tất cả người theo dõi và chừa khoảng cho bảng tóm tắt tuyến.

## Lỗi đã phát hiện và sửa

1. Windows có dấu `&` ở đường dẫn làm lệnh qua shim Vite chạy sai. Scripts gọi CLI bằng Node; dùng `npm.cmd` để không vướng PowerShell ExecutionPolicy.
2. Reset demo thay hồ sơ nhưng input tên vẫn giữ state cũ khi cùng user ID. Đồng bộ input theo cả ID và tên hồ sơ; E2E đã kiểm tra lại.
3. Map chỉ fit tuyến được chọn nên marker khác nằm ngoài viewport. FitBounds bao gồm người hiện tại và route, có padding cho overlay; E2E click marker và responsive đã đạt.
4. Selector test chọn tên không trùng accessible name và assertion trên nhiều phần tử gây strict violation. Bổ sung aria-label cho marker, sửa selector và kiểm tra số phần tử phù hợp; không dùng force click để che lỗi viewport.
5. Ghi localStorage trong updater React không phù hợp StrictMode. Chuyển lưu sang effect theo state đã commit; kiểm tra persistence/permission/reload sau sửa đạt.

## Chưa kiểm tra / chưa triển khai

- Chưa kiểm thử Safari, Firefox, thiết bị điện thoại thật, screen reader, kiểm toán WCAG/SEO đầy đủ.
- Chưa thử tải nhiều người dùng, kiểm thử pentest, mobile GPS hoặc API thật; chưa có các thành phần này.
- Chưa triển khai hoặc kiểm chứng URL Internet, CI, HTTPS production, cookie/session backend.
- Không test khả năng gửi cứu hộ vì sản phẩm chỉ có sự kiện SOS nội bộ, không có delivery.
- Không đo độ chính xác GPS thực địa; tọa độ mẫu không chứng minh định tuyến hoặc khả năng an toàn thực tế.

## Cách chạy lại

```powershell
npm.cmd ci
npm.cmd test
npm.cmd run build
npm.cmd run test:browser
npm.cmd run test:e2e
```

Smoke production: ở terminal 1 chạy `npm.cmd run preview -- --port 4173 --strictPort`; ở terminal 2 chạy `node tests/production-smoke.mjs`. Cần cổng 4173 và 5176 trống cho từng bộ tương ứng. Không lấy kết quả của bài bị skip làm PASS.
