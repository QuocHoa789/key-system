# Turnstile trên Worker key-system
Dùng cùng source cho cả hai dịch vụ. Đọc thêm CLOUDFLARE-WORKERS.md.

1. Giữ TURNSTILE_SITE_KEY và TURNSTILE_SECRET_KEY trên Worker, trong Settings → Variables and Secrets (runtime). Đặt Secret Key là Secret. Widget cho phép hostname key-system.qh123.workers.dev.
2. BACKEND_ORIGIN trên Worker phải trỏ đến URL HTTPS gốc của Render bạn quản lý. Không thêm /api. Không trỏ về Worker.
3. Dùng trình quản lý mật khẩu tạo chuỗi ngẫu nhiên 48 ký tự chữ và số hoặc chạy openssl rand -hex 32. Đặt cùng chuỗi này làm WORKER_AUTH_SECRET trên Worker (Secret) và Render (Environment). Không dùng lại mật khẩu, JWT hay secret Turnstile. Không đưa vào Git.
4. Render giữ MongoDB, JWT, ADMIN_PASSWORD. Thêm https://key-system.qh123.workers.dev vào CORS_ORIGINS, phân cách các URL bằng dấu phẩy. Không cần TURNSTILE_* trên Render.
5. Deploy Render (pnpm install --frozen-lockfile && pnpm run build, pnpm start) và Worker (thư mục cloudflare, bỏ trống Build command, npx wrangler@4 deploy) sát nhau. Trong thời gian hai bản lệch nhau, đăng nhập và kích hoạt web có thể tạm lỗi.
6. Kiểm tra https://key-system.qh123.workers.dev/api/health trả status ok. /api/trpc/auth.turnstile chỉ trả sitekey công khai khi đủ cấu hình. Thử đăng nhập và kích hoạt từ domain Worker. Hai form này không còn dùng trực tiếp trên domain Render. API script /api/v1/license/* vẫn độc lập, không yêu cầu CAPTCHA.
