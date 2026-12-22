# Cloudflare Workers + Static Assets
1. Giải nén và dùng thư mục chứa package.json, worker.js và wrangler.jsonc làm root. Chỉ giữ một cấu hình Wrangler. Bỏ wrangler.toml hoặc wrangler.json cũ và cấu hình tự thêm cloudflare() trong Vite nếu có. Dùng vite.config.ts của bản này.
2. Đổi name trong wrangler.jsonc thành tên Worker hiện có trên Cloudflare. Mặc định keyforge-prism.
3. Workers Builds: Build command = pnpm run build:static ; Deploy command = npx wrangler@4 deploy
4. Nếu chạy từ máy cá nhân: pnpm install --frozen-lockfile rồi chạy hai lệnh trên. Có thể kiểm tra bằng npx wrangler@4 deploy --dry-run trước khi deploy.
5. Đặt BACKEND_ORIGIN trong biến runtime của Worker thành origin HTTPS của server Render bạn quản lý, không thêm /api. Đặt dạng Secret để giữ qua các lần deploy. Không chuyển khóa JWT, mật khẩu hay URI MongoDB sang Worker.
6. Thêm origin giao diện https://TEN-WORKER.SUBDOMAIN.workers.dev (hoặc tên miền riêng) vào CORS_ORIGINS trên Render. Giữ các origin cũ phân cách bằng dấu phẩy, không dùng dấu / cuối. Kiểm tra /api/health trên Worker trả JSON {"status":"ok"} rồi đăng nhập lại.
7. Không dùng bản này cho Cloudflare Pages. Dùng ZIP Pages riêng nếu dự án có Build output directory.
