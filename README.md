# JourneyLink — Web & Mobile

Hai ứng dụng được tách riêng mã nguồn, package.json, lockfile và node_modules:

```text
JourneyLink/
  web/                    # React/Vite, backend Node.js, kiểm thử và tài liệu Web
    src/
    public/
    server/               # API và dữ liệu SQLite được giữ nguyên
    scripts/
    tests/
    docs/
    package.json
    package-lock.json
  mobile/                 # React Native / Expo Go Android
    App.js
    src/
    tests/
    package.json
    package-lock.json
  firebase/               # Rules và snapshot emulator dùng chung
  firebase.json
  firebase.test.json
  package.json            # Chỉ chuyển tiếp lệnh tới web/ hoặc mobile/
```

Web dùng để theo dõi, quản lý và phân tích. Mobile thu GPS, điều khiển chuyến đi và chia sẻ vị trí. Firebase Authentication/Firestore dùng chung qua API; Web không ghi GPS.

## Cài đặt

Yêu cầu Node.js **24.13+**; Firebase Emulator cần Java **21+**.

Từ thư mục gốc `D:\Code\JourneyLink`:

```powershell
npm.cmd --prefix web ci
npm.cmd --prefix mobile ci
npm.cmd run build
```

Không cần cài dependency ở thư mục gốc. Hai ứng dụng có thể cài và chạy độc lập từ thư mục riêng.

## Chạy Web–Mobile với Firebase

Terminal 1, tại thư mục gốc:

```powershell
npm.cmd run firebase:demo
```

Terminal 2:

```powershell
npm.cmd run mobile
```

Web Firebase: **http://127.0.0.1:3002/?mode=firebase**. Điện thoại Android và máy tính cùng Wi-Fi; quét QR bằng Expo Go. Backend tự đọc `web/dist`; Firebase snapshot vẫn ở `firebase/data`.

| Dùng trên | Email | Mật khẩu |
|---|---|---|
| Mobile | `person1@example.test` | `Person123456!` |
| Web | `person2@example.test` | `Person123456!` |

Mobile bắt đầu ghi → chia sẻ cho person2 → Web chấp nhận lời mời để theo dõi. [Hướng dẫn Mobile và kiểm tra offline](mobile/README.md).

## Chạy Web riêng

Trong `web/`, chạy `npm.cmd run dev` cho frontend hoặc `npm.cmd run build` rồi `npm.cmd run server` cho bản build + SQLite tại **http://127.0.0.1:3001**. Các lệnh `npm.cmd run dev`, `npm.cmd run build`, `npm.cmd run server` tại thư mục gốc vẫn được chuyển tiếp đến Web.

[Tài liệu Web](web/README.md) · [Tài khoản và backend](web/docs/REAL-ACCOUNTS.md) · [Kết quả kiểm thử](web/docs/TEST-RESULTS.md).

## Kiểm thử từ thư mục gốc

```powershell
npm.cmd test
npm.cmd run test:mobile
npm.cmd run test:e2e
npm.cmd run test:firebase
npm.cmd run test:production
npm.cmd run build:mobile
```

Chế độ demo localStorage, tài khoản SQLite và tài khoản Firebase vẫn tách dữ liệu như trước. Mobile Expo Go ghi GPS khi app mở; chưa có GPS nền hoặc triển khai Firebase cloud.
