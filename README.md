> **Deploy chung Render và Cloudflare** — Xem [CLOUDFLARE-WORKERS.md](CLOUDFLARE-WORKERS.md) và [TURNSTILE.md](TURNSTILE.md).

# KeyForge — Secure License Infrastructure

KeyForge là hệ thống quản lý license key trên React/Express/tRPC với MongoDB Atlas, public activation gate và dashboard admin Prism.

## Tính năng

- Tạo key duy nhất gồm 24 ký tự chữ thường và số (`a-z`, `0-9`), kèm nhãn, giới hạn lượt dùng và thời hạn.
- Kích hoạt công khai theo fingerprint thiết bị, có audit activation.
- Dashboard admin với thống kê, tìm kiếm, lọc trạng thái, blacklist/unblacklist, reset HWID, chỉnh sửa và xóa key.
- Đăng nhập admin bằng `ADMIN_PASSWORD` runtime secret; phiên admin lưu HMAC token vào MongoDB với `MANUS_JWT_SECRET`.
- MongoDB indexes tự tạo khi app khởi động hoặc chạy `pnpm db:setup`.
- Security headers bằng Helmet, CSP/HSTS ở production, CORS allowlist, request ID, body-size limits và rate limiting cho API/login/activation.

## Chạy local

```bash
pnpm install
pnpm db:setup
pnpm dev
```

Ứng dụng chạy tại `http://localhost:3000`. Health check: `GET /api/health`.

## Environment

Copy `.env.example` thành `.env` trong môi trường local. Không commit `.env` hoặc secret thật.

- `MONGODB_URI`: MongoDB Atlas connection string.
- `MONGODB_DB_NAME`: tên database, khuyến nghị `keyforge`.
- `ADMIN_PASSWORD`: mật khẩu dashboard admin.
- `MANUS_JWT_SECRET`: secret random dùng để ký session cookie.
- `CORS_ORIGINS`: danh sách origin cách nhau bằng dấu phẩy; chỉ thêm domain tin cậy.

## Raw file hosting

Admin có thể mở tab **Raw files** trong dashboard để upload file text/code (`txt`, `lua`, `js`, `ts`, `json`, `css`, `html`, `md`, `xml`, `yml`, `yaml`) tối đa 10 MB. File được lưu trực tiếp bằng MongoDB GridFS, không cần `MANUS_API_URL` hoặc `MANUS_API_KEY`. Route upload trả về `rawPath` dạng `/api/files/raw/<fileId>` để ghép với domain Render và dùng như GitHub Raw.

```http
POST /api/files/upload
Content-Type: text/plain
X-File-Name: loader.lua
```

Server không nhận file thực thi hoặc phần mở rộng ngoài whitelist.

Ví dụ MongoDB URI:

```text
mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/keyforge?retryWrites=true&w=majority
```

Password có ký tự đặc biệt phải URL-encode. Database user nên chỉ có quyền `readWrite` trên database `keyforge`.

## Render Docker deployment

- Language: `Docker`
- Dockerfile Path: `Dockerfile`
- Health Check Path: `/api/health`
- Pre-Deploy Command: `pnpm db:setup`
- Environment: `NODE_ENV=production`, `MONGODB_URI`, `MONGODB_DB_NAME`, `ADMIN_PASSWORD`, `MANUS_JWT_SECRET`, và `CORS_ORIGINS` nếu cần.

Render tự cấp `PORT`; server bind trên `0.0.0.0` và không hard-code port production.

## License REST API

Ba endpoint dành cho ứng dụng client/desktop/game:

```text
POST /api/v1/license/verify
POST /api/v1/license/activate
POST /api/v1/license/heartbeat
```

Request verify/activate dùng `{ "key": "...", "deviceId": "..." }`. `verify` chỉ cho phép key đã redeem trên đúng device và không trừ lượt; key `unactivated` trả `not_redeemed`. `activate` là bước redeem, bind key với device, ghi audit và trả `licenseToken` signed có thời hạn 30 phút. Nếu cùng key và cùng device gọi lại, server cấp token mới nhưng không tăng `usedCount`; device khác vẫn bị chặn. Heartbeat dùng `{ "licenseToken": "...", "deviceId": "..." }` để kiểm tra token, trạng thái blacklist/expiry và device binding. Các endpoint có rate limit riêng.

## Kiểm tra

```bash
pnpm check
pnpm test
pnpm build
```

## Bản nâng cấp giao diện và bảo mật

- Giao diện Dusk, trang kích hoạt và đăng nhập độc lập, thanh điều hướng ngang trên desktop và dưới màn hình trên mobile, quản lý license dạng thẻ; giữ nguyên các API, chức năng và cấu hình môi trường.
- Cookie HttpOnly, SameSite=Lax; Secure trong production. Phiên admin dùng token ngẫu nhiên, chỉ lưu HMAC của token trong MongoDB, hết hạn sau 8 giờ và bị thu hồi khi logout. Đổi mật khẩu hoặc secret vô hiệu hóa phiên admin cũ. Người dùng phải đăng nhập lại sau nâng cấp.
- Middleware kiểm tra Origin và header `X-KeyForge-Request: 1` với các thao tác ghi tRPC và file, tắt batch tRPC để hạn chế lách giới hạn số request. Frontend đã gửi header tự động. Nếu có client quản trị riêng cần gửi header này và dùng từng procedure riêng. REST `/api/v1/license/*` giữ nguyên định dạng.
- File raw vẫn truy cập bằng URL hiện có khi bật, luôn trả text/plain, nosniff, CSP sandbox, no-store. File là công khai theo thiết kế; không upload bí mật. File từng được cache hoặc tải về trước đây không thể thu hồi từ bên nhận. Việc chỉnh sửa file vẫn sinh raw ID mới như phiên bản cũ.
- Redeem, reset và xóa key dùng transaction để đồng bộ lượt dùng và lịch sử; reset không bỏ blacklist. MongoDB phải là replica set (MongoDB Atlas hỗ trợ) hoặc sharded cluster, không dùng standalone.
- Xóa debug collector, không chuyển cookie qua sessionStorage/Bearer trong frontend, ẩn stack trace lỗi production, giới hạn body và rate limit cả file API.
- Rate limit theo IP hiện dùng bộ nhớ tiến trình. Nếu chạy nhiều instance, cần rate limit chung ở proxy hoặc kho dữ liệu dùng chung. Fingerprint/deviceId do client gửi và có thể giả mạo; không phải xác thực phần cứng tuyệt đối.
- License key vẫn lưu như cũ để dashboard có thể copy key. Cần giới hạn quyền MongoDB, bật backup và không ghi key/URI vào log. Đăng nhập chỉ dùng mật khẩu admin, không cần cấu hình OAuth.

### Triển khai lên Render

1. Sao lưu database và source cũ; đưa source phiên bản này lên repo/Render.
2. Giữ `ADMIN_PASSWORD` và `MANUS_JWT_SECRET` hiện có nếu đã cấu hình. Khuyến nghị mật khẩu 12+ ký tự và secret ngẫu nhiên 32+ ký tự (có thể tạo bằng `openssl rand -hex 32`); độ dài ngắn hơn chỉ tạo cảnh báo, không dừng server. Nếu biến chưa có giá trị, chức năng liên quan bị vô hiệu hóa để bảo đảm an toàn. Nếu đổi secret, token license đã cấp phải được cấp lại.
3. Render tự cấp `RENDER_EXTERNAL_URL`; server dùng biến đó để kiểm tra origin HTTPS, kể cả khi kết nối nội bộ là HTTP. Không cần đặt thêm `APP_ORIGIN` với domain mặc định. Nếu dùng domain riêng, đặt `APP_ORIGIN` đúng URL HTTPS công khai. Chỉ đặt `TRUST_PROXY_HOPS=1` nếu đúng một proxy tin cậy đứng trước server và không có đường truy cập trực tiếp; nếu không, điều chỉnh theo topology thực tế. `CORS_ORIGINS` chỉ gồm các origin thực sự tin cậy.
4. Giữ `MONGODB_URI` và `MONGODB_DB_NAME` cũ; đảm bảo MongoDB Atlas/replica set có quyền tạo index, dùng transaction và đủ quyền đọc/ghi. Tự động tạo collection/TTL index adminSessions khi kết nối.
5. Build/deploy, kiểm tra health, login, tạo key thử, activate trên một thiết bị, reset HWID và bật/tắt raw file. Chỉ thực hiện kiểm thử DB trên key thử nghiệm trước khi dùng dữ liệu thật.

Không kèm secret hoặc database thực. Việc tích hợp MongoDB cần được kiểm thử ở môi trường staging trước khi đưa lên production.
