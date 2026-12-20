import type { Request, Response } from "express";
import { TRPC_ERROR_CODES_BY_KEY } from "@trpc/server/rpc";
import superjson from "superjson";

function configuredOrigin(value: string | undefined): string | undefined {
  if (!value?.trim()) return undefined;
  try {
    const url = new URL(value.trim());
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return undefined;
    return url.origin;
  } catch { return undefined; }
}

export function allowedMutationOrigin(req: Request, env: NodeJS.ProcessEnv = process.env): boolean {
  const origin = req.get("origin");
  // Non-browser clients are still required to send the custom request header.
  if (!origin) return true;
  if (origin === "null") return false;
  // Render terminates TLS before forwarding HTTP to Node. Use its trusted
  // runtime-provided public URL instead of trusting arbitrary forwarded headers.
  const configured = [configuredOrigin(env.APP_ORIGIN), configuredOrigin(env.RENDER_EXTERNAL_URL)].filter(Boolean);
  const ownOrigins = configured.length ? configured : [configuredOrigin(`${req.protocol}://${req.get("host")}`)];
  const cors = (env.CORS_ORIGINS ?? "").split(",").map(configuredOrigin).filter(Boolean);
  return ownOrigins.includes(origin) || cors.includes(origin);
}

const errors = {
  400: "BAD_REQUEST",
  403: "FORBIDDEN",
  413: "PAYLOAD_TOO_LARGE",
  429: "TOO_MANY_REQUESTS",
  500: "INTERNAL_SERVER_ERROR",
} as const;

export function sendApiError(req: Request, res: Response, status: keyof typeof errors, message: string) {
  const path = req.originalUrl.split("?")[0];
  if (/^\/api\/trpc(?:\/|$)/i.test(path)) {
    const code = errors[status];
    return res.status(status).json({
      error: superjson.serialize({
        message, code: TRPC_ERROR_CODES_BY_KEY[code],
        data: { code, httpStatus: status, path: path.slice("/api/trpc/".length) },
      }),
    });
  }
  return res.status(status).json({ error: message });
}
