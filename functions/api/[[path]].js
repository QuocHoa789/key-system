// Shared API proxy. Express and MongoDB remain on the configured server.
export async function onRequest({request,env,next,attestation}) {
  const url = new URL(request.url);
  if (url.pathname === "/api/platform/config.js") return next();
  function fail(status,message) {
    const error = url.pathname.startsWith("/api/trpc/")
      ? {json:{message,code:-32603,data:{code:"INTERNAL_SERVER_ERROR",httpStatus:status}}}
      : message;
    return Response.json({error},{status,headers:{"Cache-Control":"no-store"}});
  }
  let backend;
  try { backend = new URL(env.BACKEND_ORIGIN); }
  catch { return fail(503,"Kiểm tra BACKEND_ORIGIN trên Cloudflare."); }
  if (backend.protocol !== "https:" || backend.username || backend.password ||
      backend.origin === url.origin || backend.pathname !== "/" || backend.search || backend.hash)
    return fail(503,"BACKEND_ORIGIN phải là địa chỉ HTTPS gốc của backend.");
  backend.pathname = url.pathname;
  backend.search = url.search;
  const headers = new Headers();
  for (const name of ["accept","content-type","authorization","origin","user-agent",
    "x-keyforge-request","x-file-name","x-original-name"]) {
    if (request.headers.has(name)) headers.set(name,request.headers.get(name));
  }
  if(attestation){
    headers.set("x-kf-time",attestation.stamp);
    headers.set("x-kf-proof",attestation.proof);
  }
  const cookie = (request.headers.get("cookie") || "").split(";").map(x=>x.trim())
    .find(x=>x.startsWith("keyforge_admin_session="));
  if(cookie) headers.set("cookie",cookie);
  try {
    const result = await fetch(backend.href,{
      method:request.method,headers,body:request.body,redirect:"manual"
    });
    if (result.status >= 300 && result.status < 400 && result.status !== 304)
      return fail(502,"Backend trả về chuyển hướng. Kiểm tra BACKEND_ORIGIN.");
    const response = new Response(result.body,result);
    response.headers.set("Cache-Control","no-store");
    return response;
  } catch {
    return fail(502,"Không kết nối được backend.");
  }
}
