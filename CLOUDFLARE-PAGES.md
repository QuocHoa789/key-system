# KeyForge Prism trên Cloudflare Pages

Giữ Express + MongoDB trên Render. Pages phục vụ giao diện và chuyển /api/* đến Express qua Pages Functions.

1. Giải nén, đẩy nội dung key-system-main lên Git, gồm cả functions/api/[[path]].js. Không tải ZIP mã nguồn vào Direct Upload.
2. Chọn Pages → kết nối Git. Root directory là thư mục chứa package.json, vite.config.ts và functions. Nếu ba mục nằm ngay gốc repo thì để trống.
3. Framework preset None. Build command: pnpm run build:static. Build output directory: dist/public. Node 22.16.0 và pnpm 10.18.0.
4. Trên Pages, đặt BACKEND_ORIGIN là URL HTTPS của server Render bạn đang quản lý, không thêm /api hay đường dẫn. Không đưa mật khẩu, JWT hoặc chuỗi MongoDB sang Pages.
5. Trên Render, thêm chính xác URL giao diện (https://ten-site.pages.dev) vào CORS_ORIGINS. Giữ các origin đang dùng, ngăn cách bằng dấu phẩy. Không dùng dấu / cuối, không dùng wildcard. Nếu dùng tên miền riêng thì thêm origin đó. Giữ nguyên các biến bí mật.
6. Triển khai lại. Kiểm tra https://ten-site.pages.dev/api/health trả JSON {"status":"ok"}, sau đó đăng nhập và kiểm tra Kho file. Khi đổi sang domain Pages cần đăng nhập lại.

Nếu dùng CLI, chạy từ thư mục chứa functions sau khi đăng nhập Cloudflare:
    pnpm install --frozen-lockfile
    pnpm run build:static
    npx wrangler pages deploy dist/public --project-name TEN_PAGES_THAT

Không dùng wrangler deploy (Workers). Không chọn dist làm thư mục công khai vì dist/index.js là server. Giữ build/start Render như cũ.
