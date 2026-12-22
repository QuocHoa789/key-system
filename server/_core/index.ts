import "dotenv/config";
import crypto from "node:crypto";
import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { publicPlatformScript } from "./publicConfig";
import { appRouter } from "../routers";
import { registerLicenseApi } from "../licenseApi";
import { fileUploadLimit, registerFileApi, requireAdmin } from "../fileApi";
import { createContext } from "./context";
import { ENV } from "./env";
import { allowedMutationOrigin, sendApiError } from "./requestSecurity";
import { serveStatic, setupVite } from "./vite";

const apiRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 240,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (req, res) => { sendApiError(req, res, 429, "Quá nhiều yêu cầu. Vui lòng thử lại sau."); },
});

const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (req, res) => { sendApiError(req, res, 429, "Quá nhiều lần đăng nhập. Vui lòng thử lại sau 15 phút."); },
});

const activationRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (req, res) => { sendApiError(req, res, 429, "Quá nhiều lượt kích hoạt. Vui lòng thử lại sau."); },
});

function applyCors(req: express.Request, res: express.Response, next: express.NextFunction) {
  const origin = req.get("origin");
  if (origin && ENV.corsOrigins.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Request-ID, X-KeyForge-Request, X-File-Name, X-Original-Name");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    res.append("Vary", "Origin");
  }
  if (req.method === "OPTIONS") return res.sendStatus(origin && ENV.corsOrigins.includes(origin) ? 204 : 403);
  return next();
}

function securityHeaders() {
  return helmet({
    contentSecurityPolicy: ENV.isProduction ? {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "https://challenges.cloudflare.com"],
        frameSrc: ["'self'", "https://challenges.cloudflare.com"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
        imgSrc: ["'self'", "data:", "blob:", "https:"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
    } : false,
    frameguard: ENV.isProduction ? { action: "deny" } : false,
    hsts: ENV.isProduction ? { maxAge: 31_536_000, includeSubDomains: true, preload: true } : false,
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  });
}

async function startServer() {
  const app = express();
  const server = createServer(app);
  app.disable("x-powered-by");
  // Set to 1 on Render only when direct access is impossible.
  const proxyHops = Number(process.env.TRUST_PROXY_HOPS ?? "0");
  if (!Number.isInteger(proxyHops) || proxyHops < 0 || proxyHops > 5) throw new Error("Invalid TRUST_PROXY_HOPS");
  app.set("trust proxy", proxyHops);
  if (!ENV.cookieSecret) console.warn("[Config] MANUS_JWT_SECRET missing: admin login and license tokens are unavailable.");
  if (!ENV.adminPassword) console.warn("[Config] ADMIN_PASSWORD missing: admin login is unavailable.");
  if (ENV.isProduction && ENV.cookieSecret && ENV.cookieSecret.length < 32) console.warn("[Config] A signing secret of at least 32 characters is recommended.");
  if (ENV.isProduction && ENV.adminPassword && ENV.adminPassword.length < 12) console.warn("[Config] An admin password of at least 12 characters is recommended.");
  app.use(securityHeaders());
  app.use((req, res, next) => {
    const requestId = crypto.randomUUID();
    res.setHeader("X-Request-ID", requestId);
    res.locals.requestId = requestId;
    next();
  });
  app.use(applyCors);
  app.use("/api", (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/platform/config.js", (_req, res) => {
    res.type("application/javascript").send(publicPlatformScript());
  });
  app.use("/api", apiRateLimit);
  // Browser mutations must use a custom header; cross-origin forms cannot send it.
  app.use(["/api/trpc", "/api/files"], (req, res, next) => {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
    if (req.get("X-KeyForge-Request") !== "1" || !allowedMutationOrigin(req)) {
      return sendApiError(req, res, 403, "Yêu cầu bị chặn: origin không hợp lệ hoặc phiên bản web đã cũ. Hãy tải lại trang.");
    }
    next();
  });
  app.use("/api/trpc/admin.login", loginRateLimit);
  app.use("/api/trpc/keys.activate", activationRateLimit);
  const authorizeFileWrite: express.RequestHandler = async (req, res, next) => {
    try {
      if (!(await requireAdmin(req))) return res.status(403).json({ error: "Admin access required" });
      next();
    } catch (error) { next(error); }
  };
  app.post("/api/files/upload", authorizeFileWrite, express.raw({ type: "*/*", limit: fileUploadLimit }));
  app.put("/api/files/admin/:id/content", authorizeFileWrite, express.raw({ type: "*/*", limit: fileUploadLimit }));
  registerFileApi(app);
  app.use(express.json({ limit: "64kb" }));
  app.use(express.urlencoded({ limit: "64kb", extended: false }));
  registerLicenseApi(app);
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
      allowBatching: false,
    })
  );
  app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));
  if (ENV.isProduction) {
    serveStatic(app);
  } else {
    await setupVite(app, server);
  }

  app.use((error: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) return next(error);
    const requestId = res.locals.requestId || "unknown";
    if (error instanceof SyntaxError && "body" in error) {
      return sendApiError(req, res, 400, "Dữ liệu yêu cầu không hợp lệ.");
    }
    if ((error as { status?: number })?.status === 413) return sendApiError(req, res, 413, "Yêu cầu quá lớn.");
    console.error(`[${requestId}] Unhandled request error`);
    return sendApiError(req, res, 500, "Máy chủ gặp lỗi. Vui lòng thử lại.");
  });

  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  server.on("error", error => { console.error("Server failed:", error.message); process.exit(1); });
  server.listen(port, "0.0.0.0", () => console.log(`Server listening on port ${port}`));
}

startServer().catch(error => { console.error(error); process.exit(1); });
