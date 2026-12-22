# Deploy chung repo GitHub

Đưa nội dung bên trong key-system-main lên gốc repo. Giữ các biến môi trường hiện có và đối chiếu TURNSTILE.md.

- Render chạy ở gốc repo. Build bằng `pnpm install --frozen-lockfile && pnpm run build` và khởi động bằng `pnpm start`.
- Cloudflare Worker key-system dùng Root directory `cloudflare`. Để trống Build command và dùng Deploy command `npx wrangler@4 deploy`. Thư mục này đã chứa giao diện build sẵn và Worker độc lập.
- Sau khi sửa client, chạy `pnpm run build:static` từ gốc rồi thay nội dung cloudflare/public bằng nội dung dist/public trước khi commit.
- Nếu muốn tự build giao diện mỗi lần push, có thể dùng cấu hình gốc thay thế. Đặt Root directory ở gốc repo, Build command `pnpm run build:static`, Deploy command `npx wrangler@4 deploy --config wrangler.jsonc`. Khi đó Worker dùng worker.js ở gốc cùng functions/api và bỏ qua bản đóng gói trong cloudflare/.
