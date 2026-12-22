// functions/api/[[path]].js
async function onRequest({ request, env, next, attestation }) {
  const url = new URL(request.url);
  if (url.pathname === "/api/platform/config.js") return next();
  function fail(status, message) {
    const error2 = url.pathname.startsWith("/api/trpc/") ? { json: { message, code: -32603, data: { code: "INTERNAL_SERVER_ERROR", httpStatus: status } } } : message;
    return Response.json({ error: error2 }, { status, headers: { "Cache-Control": "no-store" } });
  }
  let backend;
  try {
    backend = new URL(env.BACKEND_ORIGIN);
  } catch {
    return fail(503, "Ki\u1EC3m tra BACKEND_ORIGIN tr\xEAn Cloudflare.");
  }
  if (backend.protocol !== "https:" || backend.username || backend.password || backend.origin === url.origin || backend.pathname !== "/" || backend.search || backend.hash)
    return fail(503, "BACKEND_ORIGIN ph\u1EA3i l\xE0 \u0111\u1ECBa ch\u1EC9 HTTPS g\u1ED1c c\u1EE7a backend.");
  backend.pathname = url.pathname;
  backend.search = url.search;
  const headers = new Headers();
  for (const name of [
    "accept",
    "content-type",
    "authorization",
    "origin",
    "user-agent",
    "x-keyforge-request",
    "x-file-name",
    "x-original-name"
  ]) {
    if (request.headers.has(name)) headers.set(name, request.headers.get(name));
  }
  if (attestation) {
    headers.set("x-kf-time", attestation.stamp);
    headers.set("x-kf-proof", attestation.proof);
  }
  const cookie = (request.headers.get("cookie") || "").split(";").map((x) => x.trim()).find((x) => x.startsWith("keyforge_admin_session="));
  if (cookie) headers.set("cookie", cookie);
  try {
    const result = await fetch(backend.href, {
      method: request.method,
      headers,
      body: request.body,
      redirect: "manual"
    });
    if (result.status >= 300 && result.status < 400 && result.status !== 304)
      return fail(502, "Backend tr\u1EA3 v\u1EC1 chuy\u1EC3n h\u01B0\u1EDBng. Ki\u1EC3m tra BACKEND_ORIGIN.");
    const response = new Response(result.body, result);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch {
    return fail(502, "Kh\xF4ng k\u1EBFt n\u1ED1i \u0111\u01B0\u1EE3c backend.");
  }
}

// worker.js
var actions = /* @__PURE__ */ new Map([
  ["/api/trpc/admin.login", "admin_login"],
  ["/api/trpc/keys.activate", "web_activate"]
]);
function error(status, message) {
  const [code, rpc] = status === 403 ? ["FORBIDDEN", -32003] : status === 400 ? ["BAD_REQUEST", -32600] : ["SERVICE_UNAVAILABLE", -32003];
  return Response.json(
    { error: { json: { message, code: rpc, data: { code, httpStatus: status } } } },
    { status, headers: { "Cache-Control": "no-store" } }
  );
}
async function readInput(request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error();
  const decoder = new TextDecoder();
  let body = "", size = 0;
  for (; ; ) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 16384) {
      void reader.cancel();
      throw new Error();
    }
    body += decoder.decode(value, { stream: true });
  }
  const payload = JSON.parse(body + decoder.decode());
  if (payload.meta || !payload.json) throw new Error();
  return payload.json;
}
var worker_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    const next = () => env.ASSETS.fetch(request);
    if (!url.pathname.startsWith("/api/")) return next();
    const action = actions.get(url.pathname);
    const config = ["/api/trpc/auth.turnstile", "/api/trpc/auth.turnstile/"].includes(url.pathname);
    if (!config && !action) return onRequest({ request, env, next });
    const sitekey = env.TURNSTILE_SITE_KEY?.trim();
    const secret = env.TURNSTILE_SECRET_KEY?.trim();
    const auth = env.WORKER_AUTH_SECRET?.trim();
    if (!sitekey) return error(503, "Worker thiếu TURNSTILE_SITE_KEY.");
    if (!secret) return error(503, "Worker thiếu TURNSTILE_SECRET_KEY.");
    if (!auth || auth.length < 32) return error(503, "WORKER_AUTH_SECRET trên Worker cần ít nhất 32 ký tự.");
    if (config) return Response.json({ result: { data: { json: { sitekey } } } }, { headers: { "Cache-Control": "no-store" } });
    if (request.method !== "POST" || request.headers.get("X-KeyForge-Request") !== "1" || request.headers.get("origin") !== url.origin || url.searchParams.has("batch"))
      return error(403, "Y\xEAu c\u1EA7u kh\xF4ng h\u1EE3p l\u1EC7.");
    let input;
    try {
      const { captcha, password, key: key2, fingerprint } = await readInput(request);
      if (typeof captcha !== "string" || !captcha.trim() || captcha.length > 2048) throw new Error();
      if (action === "admin_login") {
        if (typeof password !== "string" || !password || password.length > 256) throw new Error();
        input = { captcha, password };
      } else {
        if (typeof key2 !== "string" || typeof fingerprint !== "string") throw new Error();
        input = { captcha, key: key2.trim(), fingerprint: fingerprint.trim() };
      }
    } catch {
      return error(400, "Ki\u1EC3m tra d\u1EEF li\u1EC7u v\xE0 x\xE1c minh CAPTCHA l\u1EA1i.");
    }
    try {
      const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        body: new URLSearchParams({ secret, response: input.captcha }),
        signal: AbortSignal.timeout(8e3),
        redirect: "error"
      });
      if (!res.ok) throw new Error();
      const verification = await res.json();
      if (verification?.success !== true || verification.action !== action || verification.hostname !== url.hostname)
        return error(403, "CAPTCHA h\u1EBFt h\u1EA1n ho\u1EB7c kh\xF4ng h\u1EE3p l\u1EC7. H\xE3y x\xE1c minh l\u1EA1i.");
    } catch {
      return error(503, "Cloudflare ch\u01B0a x\xE1c minh \u0111\u01B0\u1EE3c CAPTCHA. Th\u1EED l\u1EA1i sau.");
    }
    const stamp = String(Date.now());
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey("raw", enc.encode(auth), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const sig = await crypto.subtle.sign("HMAC", key, enc.encode(JSON.stringify([stamp, action, input])));
    const proof = Array.from(new Uint8Array(sig), (v) => v.toString(16).padStart(2, "0")).join("");
    const headers = new Headers(request.headers);
    headers.delete("content-length");
    headers.set("content-type", "application/json");
    const forwarded = new Request(request.url, { method: "POST", headers, body: JSON.stringify({ json: input }) });
    return onRequest({ request: forwarded, env, next, attestation: { stamp, proof } });
  }
};
export {
  worker_default as default
};
