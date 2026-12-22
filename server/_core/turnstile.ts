import { createHmac, timingSafeEqual } from "node:crypto";
import { TRPCError } from "@trpc/server";
import type { Request } from "express";

export function verifyTurnstile(req: Pick<Request, "get">, action: "admin_login" | "web_activate", input: {captcha:string}) {
  const key = process.env.WORKER_AUTH_SECRET?.trim();
  if (!key || key.length < 32) throw new TRPCError({code:"PRECONDITION_FAILED", message:"Render chưa cấu hình WORKER_AUTH_SECRET."});
  const stamp = req.get("x-kf-time") || "";
  const signature = req.get("x-kf-proof") || "";
  const reject = () => new TRPCError({code:"FORBIDDEN",message:"Không xác nhận được yêu cầu từ Worker. Hãy thử lại qua domain Cloudflare."});
  if (!/^\d{13}$/.test(stamp) || Math.abs(Date.now()-Number(stamp)) > 120000 || !/^[a-f0-9]{64}$/.test(signature)) throw reject();
  const expected = createHmac("sha256",key).update(JSON.stringify([stamp,action,input])).digest();
  if (!timingSafeEqual(expected,Buffer.from(signature,"hex"))) throw reject();
}
