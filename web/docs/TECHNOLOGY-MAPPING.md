# JourneyLink — Kiến thức, công nghệ và vị trí áp dụng

**Cập nhật 26/11/2026:** đã có backend Node.js, SQLite, cookie session và API nhận GPS cho Mobile dự kiến, bên cạnh demo. Web không thu GPS, chỉ theo dõi/quản lý/phân tích. Xem [kiến trúc và công nghệ hiện tại](REAL-ACCOUNTS.md). Bảng bên dưới ghi lại giai đoạn demo trước đó; phần công cụ sinh slide/báo cáo được nhắc tới không có trong bản thư mục dự án này.

## 1. Nền tảng giao diện

| Kiến thức / công nghệ | Cách áp dụng | Vị trí mã nguồn |
|---|---|---|
| HTML5 và semantic HTML | Tổ chức header/nav/main/section, liên kết, form và các nút có ý nghĩa. JSX tạo cấu trúc DOM cho các trang. | `index.html`, `src/App.jsx`, `src/pages/`, `src/components/UI.jsx` |
| CSS3: box model, selector, cascade | Căn chỉnh, khoảng cách, màu sắc, typography và các trạng thái UI. | `src/styles.css` |
| Flexbox và CSS Grid | Flex cho hàng nút, header, danh sách quyền; Grid cho chỉ số, danh sách hành trình và bố cục danh sách người/bản đồ. | `src/styles.css`: `.metrics`, `.live-layout`, `.trip-grid`, `.grant` |
| Responsive Web Design | Media query thay số cột, chuyển sidebar thành menu và xếp các vùng nội dung trên màn hình nhỏ. | `src/styles.css`, state `menu` trong `src/App.jsx` |
| Accessibility | Label/aria-label cho form và marker, focus-visible, skip link và prefers-reduced-motion. Chưa kiểm toán WCAG đầy đủ. | `src/App.jsx`, `src/styles.css`, `src/components/JourneyMap.jsx`, các trang/form |
| React 19 và JSX | Chia giao diện thành component; truyền props; render theo dữ liệu và trạng thái; render danh sách có key. | `src/main.jsx`, `src/App.jsx`, `src/pages/`, `src/components/` |
| React DOM | `createRoot` gắn cây React vào phần tử root; StrictMode hỗ trợ phát hiện vấn đề vòng đời trong phát triển. | `src/main.jsx` |
| Lucide React | Các icon điều hướng, chia sẻ, replay, thông báo và thao tác bản đồ. | Các import từ `lucide-react` trong App/pages/components |
| Google Fonts | Font Be Vietnam Pro cho UI, có font hệ thống dự phòng. | Dòng `@import` và khai báo font trong `src/styles.css` |

## 2. JavaScript, React Hooks và quản lý trạng thái

| Kiến thức | Cách áp dụng | Vị trí |
|---|---|---|
| ES Modules | Chia tệp và import/export component, hàm nghiệp vụ, dữ liệu; package có `type: module`. | `package.json`, toàn bộ `src/` |
| ES6+: destructuring, spread, template literal, optional chaining | Đọc props/state; tạo object mới; dựng chuỗi thông báo; xử lý giá trị tùy chọn. | `src/domain.js`, pages, services |
| Xử lý mảng `map/filter/find/some/reduce/sort` | Lọc chuyến có quyền, tìm hồ sơ, render danh sách, tìm kiếm lịch sử và cộng tổng thống kê. | `src/domain.js`, `src/pages/Overview.jsx`, `src/pages/History.jsx`, `src/pages/Analytics.jsx` |
| `useState` và controlled components | Giữ giá trị tìm kiếm, bộ lọc, người nhận, thời hạn, checkbox, trạng thái form và cursor replay. `value/checked` đi cùng `onChange`. | `History.jsx`, `Sharing.jsx`, `Analytics.jsx`, `HistoryShareForm.jsx`, `Settings.jsx` |
| `useEffect` | Load/lưu state, chạy timer, lắng nghe hashchange, tạo/hủy bản đồ và cập nhật layer khi props thay đổi. | `src/state/Store.jsx`, `src/App.jsx`, `History.jsx`, `JourneyMap.jsx` |
| `useRef` | Giữ DOM host, Leaflet map, marker Map, route layer và callback lựa chọn xuyên qua các lần render. | `src/components/JourneyMap.jsx` |
| Context API và custom hook | Store cấp `data`, `user`, `now`, `update`, `reset`; các component truy cập qua `useStore()`. | `src/state/Store.jsx` |
| Cập nhật state bằng bản sao | `update` dùng functional state update và `structuredClone` trước khi áp dụng hàm thay đổi. | `src/state/Store.jsx` |
| Promise, async/await, try/catch | Load repository có loading/error; kiểm tra dữ liệu và lỗi ghi bộ nhớ; script lấy geometry xử lý HTTP/JSON bất đồng bộ. | `src/services/repository.js`, `src/state/Store.jsx`, `scripts/fetch-road-routes.mjs` |
| Timer và cleanup | Đồng hồ mỗi giây tính hạn quyền; timer 250 ms tăng cursor replay. Cleanup hủy timer, listener, ResizeObserver và map khi không còn dùng. | `Store.jsx`, `History.jsx`, `App.jsx`, `JourneyMap.jsx` |
| SPA và hash routing | Đọc `location.hash`, lắng nghe `hashchange`, render đúng trang; detail lấy ID từ hash. Không dùng React Router. | `src/App.jsx`: `getRoute()` và lựa chọn `content` |

Ví dụ: người dùng chọn thời hạn ở HistoryShareForm → `useState` giữ giá trị → submit gọi `addHistoryShare` → `update` đổi state chung → Store lưu lại → Vòng kết nối render lời mời mới.

## 3. Lưu trữ và mô hình dữ liệu

| Kiến thức | Cách áp dụng | Vị trí |
|---|---|---|
| JSON và Web Storage API | State lưu ở khóa `journeylink.demo.v1` bằng `JSON.stringify`; đọc lại bằng `JSON.parse`. | `src/services/repository.js` |
| Repository pattern | Gom `load/save/reset` ở adapter riêng để UI không tự rải thao tác localStorage; có thể thiết kế adapter HTTP về sau. | `src/services/repository.js` |
| Mô hình hóa dữ liệu và quan hệ qua ID | `users`, `journeys`, `grants`, `circles`, `notifications`; dùng `ownerId`, `viewerId`, `recipientId` để liên kết. Đây là collection client, không phải database đã triển khai. | `src/data/seed.js`, `src/services/repository.js` |
| Kiểm tra schema và dữ liệu đầu vào | Kiểm tra kiểu dữ liệu, ID duy nhất, tham chiếu hợp lệ, miền tọa độ, timestamp tăng, phạm vi chuyến đúng chủ sở hữu. | `validState` trong repository; `addHistoryShare` trong `src/services/historySharing.js` |
| Schema/version và migration | `geometryVersion` nhận diện fixture cũ; nâng cấp geometry mẫu mà giữ hồ sơ, grant, thông báo và thời gian chuyến. Chạy lặp không làm đổi dữ liệu đã nâng cấp. | `src/data/journeyGeometry.js`: `upgradeSampleGeometry`; repository gọi khi load |
| Định danh UUID | Sinh ID grant và thông báo mới bằng `crypto.randomUUID()`. | `src/pages/Sharing.jsx`, `src/components/HistoryShareForm.jsx`, `src/pages/Notifications.jsx` |

localStorage chỉ giữ dữ liệu trên trình duyệt tương ứng; không phải cơ sở dữ liệu server, không mã hóa và không bảo đảm đồng bộ nhiều tab hoặc thiết bị.

## 4. Bản đồ và xử lý dữ liệu vị trí

| Công nghệ / thuật toán | Cách áp dụng | Vị trí |
|---|---|---|
| Leaflet 1.9.4 | Tạo map, tile layer, marker/avatar, popup, polyline, circle marker; pan/zoom, fitBounds và định vị người đang chọn. | `src/components/JourneyMap.jsx` |
| OpenStreetMap | Cung cấp bản đồ nền qua `tile.openstreetmap.org`; ghi attribution trên map. Mạng đường là nguồn cho geometry định tuyến. | Tile layer trong `JourneyMap.jsx`; attribution trong `src/data/road-routes.json` |
| OSRM Route service | Script phát triển tải geometry đầy đủ bằng `overview=full`, `geometries=geojson`, profile driving. Đổi thứ tự GeoJSON `[lng, lat]` thành dữ liệu app `[lat, lng]`. | `scripts/fetch-road-routes.mjs`, `src/data/routeSpecs.js`, `src/data/road-routes.json` |
| Chia nhỏ đoạn geometry | Giữ các đỉnh góc rẽ; chia đoạn dài thành các đoạn tối đa 12 m; phân phối timestamp theo quãng đường và chèn thời gian dừng fixture. | `buildJourneyGeometry` trong `src/data/journeyGeometry.js` |
| Giữ nguyên hình học khi vẽ | `smoothFactor: 0` tránh Leaflet đơn giản hóa tuyến; live chỉ truyền phần đã đi khi có quyền chia sẻ hành trình. | `JourneyMap.jsx`, `src/pages/Overview.jsx` |
| Công thức Haversine | Tính khoảng cách cung giữa hai điểm; cộng các đoạn để có tổng km, dùng R=6371 km. | `distanceKm` và `metrics` trong `src/domain.js` |
| Nội suy tuyến tính theo timestamp | Với thời gian t, tìm hai mẫu kề và nội suy tọa độ theo tỷ lệ thời gian; giữ điểm dừng khi hai tọa độ giống nhau. | `pointAt` trong domain; `JourneyDetail` trong `src/pages/History.jsx` |
| Mô phỏng live | `liveSnapshot` tính điểm hiện tại, trail, speed, progress và status từ fixture cùng seededAt. Không đọc GPS thiết bị. | `src/domain.js`, `src/pages/Overview.jsx` |
| Chuẩn hóa ngày giờ | Unix milliseconds cho timestamp; `Intl.DateTimeFormat` hiển thị và nhóm ngày theo `Asia/Ho_Chi_Minh`; định dạng số Việt Nam. | Các hàm đầu `src/domain.js` |

Phân biệt: Leaflet vẽ và tương tác bản đồ; OpenStreetMap cung cấp tile/mạng đường; OSRM tính geometry tuyến trong bước chuẩn bị dữ liệu. Bản chạy hiện tại không gọi OSRM mỗi lần di chuyển và không thực hiện map-matching GPS thiết bị.

## 5. Nghiệp vụ chia sẻ và quyền riêng tư

| Kiến thức | Cách triển khai | Vị trí |
|---|---|---|
| Quyền có hướng | Grant mô tả `ownerId → viewerId`. A cấp cho B độc lập với B cấp cho A. | `hasAccess` trong `src/domain.js`; `Sharing.jsx` |
| Quyền theo capability và phạm vi | `live` cho vị trí; `liveJourneyIds` cho tuyến đúng chuyến; `history` và `journeyIds` cho lịch sử. Không có `journeyIds` là toàn bộ lịch sử. | `hasAccess`, `visibleJourneys`, `liveView`; `historySharing.js` |
| State machine | `pending → accepted`; từ chối/thu hồi thành `revoked`; hết hạn suy ra từ `expiresAt ≤ now`. | `Sharing.jsx`, `HistoryShares.jsx`, domain |
| Hạn chế thông tin theo quyền | `liveView` bỏ title/from/to/points/trail/stops/progress/traveled khi chỉ được chia sẻ vị trí; UI không hiện tuyến hoặc điểm đến. | `src/domain.js`, `src/pages/Overview.jsx` |
| Quyền nhất quán giữa các màn hình | Danh sách, URL detail và thống kê lấy cùng quy tắc; biết ID không bỏ qua kiểm tra ở UI. | `History.jsx`, `Analytics.jsx`, `visibleJourneys`, `hasAccess` |
| Cộng gộp quyền | Một grant hết hạn/thu hồi không vô hiệu grant khác đang hợp lệ; giảm phạm vi ở một grant không ghi đè quyền rộng hơn từ grant khác. | `hasAccess`, `HistoryShareForm.jsx` |
| Giảm rủi ro chèn HTML ở popup | Dùng `document.createElement` và `textContent` cho tên/nội dung popup thay vì ghép tên vào HTML. | `JourneyMap.jsx` |

Đây là policy minh họa phía client, không phải RBAC server hoặc cơ chế đăng nhập thật. Đổi hồ sơ demo không tạo session/token. Bảo mật sản phẩm thật cần máy chủ xác thực actor và áp dụng quyền ở mọi endpoint.

## 6. Biểu đồ, DOM và trình duyệt

| Kiến thức / API | Cách áp dụng | Vị trí |
|---|---|---|
| SVG | Vẽ cột thống kê bằng `svg/rect/text`, tính chiều cao từ dữ liệu tổng hợp; không dùng Chart.js/Recharts. | `src/pages/Analytics.jsx` |
| Thống kê dữ liệu | Nhóm chuyến completed theo ngày, tổng quãng đường/thời lượng/số chuyến, thêm ngày 0 và so kỳ trước cùng độ dài. | `aggregate` trong domain; `Analytics.jsx`, `Overview.jsx` |
| DOM events | Click marker gọi callback chọn người; hashchange đổi trang; input/change/submit điều khiển form. | `JourneyMap.jsx`, `App.jsx`, pages/forms |
| ResizeObserver | Gọi `map.invalidateSize()` khi vùng chứa thay đổi kích thước. | `JourneyMap.jsx` |
| Blob và Object URL | Tạo JSON của chuyến được phép xem, tạo link download, rồi thu hồi Object URL để giải phóng tài nguyên. | Hàm `download` trong `src/pages/History.jsx` |
| Fetch API và AbortSignal | Lấy geometry, kiểm tra HTTP status/JSON và timeout 30 giây trong script phát triển. | `scripts/fetch-road-routes.mjs` |

## 7. Công cụ phát triển và kiểm thử

| Công nghệ / kiến thức | Dùng như thế nào? | Ở đâu? |
|---|---|---|
| Node.js | Runtime của Vite, test runner và script chuẩn bị dữ liệu/tài liệu. Không chạy backend nghiệp vụ hiện tại. | `package.json`, `scripts/`, `tests/` |
| npm, package.json và lockfile | Khai báo dependency/script; cài tái lập bằng npm ci; scripts gọi CLI trực tiếp qua Node để hỗ trợ đường dẫn Windows có dấu &. | `package.json`, `package-lock.json` |
| Vite và plugin React | Chạy dev server, biên dịch JSX, bundle/minify tài nguyên và preview dist. `base: './'` tạo đường dẫn tài nguyên tương đối. | `vite.config.js`, `package.json`, `index.html` |
| Hàm thuần và separation of concerns | Domain tách khỏi React/DOM để test trực tiếp; UI, repository và dữ liệu chia thư mục riêng. | `src/domain.js`, `src/services/`, `src/pages/`, `src/data/` |
| Unit testing | `node:test` và `node:assert/strict` kiểm tra quyền, geometry, migration, replay, metrics, bộ lọc và schema. | `tests/domain.test.js` |
| E2E testing | Playwright/Chromium thao tác như người dùng; kiểm tra hai chế độ live, lời mời, thu hồi, reload, direct URL và responsive. | `playwright.config.js`, `tests/e2e/*.spec.js` |
| Production smoke | Mở bảy route trên Vite preview, theo dõi pageerror và chụp ảnh. | `tests/production-smoke.mjs`, `docs/production-smoke.json` |
| Phân tích và tài liệu hóa | Yêu cầu, quy tắc, thiết kế, dữ liệu, kịch bản demo và bằng chứng kết quả. | `docs/ANALYSIS.md`, `ARCHITECTURE.md`, `FEATURES.md`, `TEST-RESULTS.md` |

Kết quả kiểm chứng gần nhất được lưu trong gói tài liệu: 14 kiểm thử logic, 22 kiểm thử trình duyệt đạt; smoke production đủ 7 trang. Đây không phải tỷ lệ coverage, kiểm thử tải hoặc kiểm toán bảo mật.

## 8. Công cụ tạo tài liệu — tách biệt ứng dụng

| Công cụ | Mục đích | Vị trí |
|---|---|---|
| PptxGenJS | Sinh slide PowerPoint, textbox, shape, biểu đồ và speaker notes. | `scripts/build-project-documents.mjs` |
| docx | Sinh báo cáo DOCX với heading, mục lục, bảng, hình và số trang. | Cùng script trên |
| Playwright và Sharp | Chụp giao diện thật; xử lý ảnh và sơ đồ phục vụ báo cáo. | `capture-document-assets.mjs`, `build-project-documents.mjs` |
| Microsoft Office COM / PowerShell | Mở PowerPoint/Word thật, cập nhật mục lục, xuất slide và render trang để kiểm tra. | `export-project-documents.ps1`, `render-word-pages.ps1` |
| PDFKit | Tạo PDF báo cáo xem trước từ các trang Word đã render. | `scripts/finalize-project-documents.mjs` |

Các package tạo tài liệu được cài ở thư mục công cụ tạm riêng; không thêm vào dependency runtime của JourneyLink. Đây là công cụ soạn và kiểm tra báo cáo, không phải công nghệ chức năng GPS/chia sẻ của app.

## 9. Ví dụ trình bày khi bảo vệ

**Luồng chia sẻ vị trí/hành trình trực tiếp:**

1. Chủ sở hữu sửa quyền trong `Sharing.jsx`.
2. Store cập nhật grant và repository lưu JSON.
3. `Overview.jsx` yêu cầu dữ liệu từ `liveView`.
4. Domain kiểm tra live, người nhận, thời hạn, pause và ID chuyến.
5. `JourneyMap.jsx` nhận marker; chỉ nhận thêm trail nếu đúng phạm vi hành trình.
6. Đổi sang người chỉ chia sẻ vị trí sẽ truyền route rỗng, xóa polyline trước đó.

**Luồng replay:**

1. `History.jsx` kiểm tra quyền history và ID chuyến.
2. Người dùng nhấn phát; timer tăng cursor theo tốc độ đã chọn.
3. `pointAt` tính điểm tại cursor dựa vào timestamp.
4. `JourneyMap` vẽ marker replay trên geometry bám phố.
5. `metrics` tính các chỉ số từ cùng chuỗi điểm; không tự cộng số liệu hiển thị thủ công.

## 10. Những công nghệ không nên nhận là đã dùng

Chưa có Express/backend API, MySQL/PostgreSQL/MongoDB/SQLite, JWT/OAuth/session server, React Native, Geolocation API để nhận GPS thiết bị, WebSocket, Firebase, push/SMS/email thật, Docker hoặc CI/CD triển khai. Không dùng Redux, React Router, Bootstrap/Tailwind hoặc Chart.js/Recharts trong app hiện tại. Git/GitHub đã từng được thao tác để chuẩn bị đưa mã lên nhánh JourneyLink, nhưng lần push được yêu cầu trước đó bị GitHub trả 403; không lấy đó làm bằng chứng đã triển khai hoặc đẩy thành công.
