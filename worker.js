import { onRequest } from "./functions/api/[[path]].js";

const actions = new Map([
  ["/api/trpc/admin.login","admin_login"],
  ["/api/trpc/keys.activate","web_activate"]
]);
function error(status,message) {
  const [code,rpc] = status===403 ? ["FORBIDDEN",-32003] :
    status===400 ? ["BAD_REQUEST",-32600] : ["SERVICE_UNAVAILABLE",-32003];
  return Response.json({error:{json:{message,code:rpc,data:{code,httpStatus:status}}}},
    {status,headers:{"Cache-Control":"no-store"}});
}
async function readInput(request) {
  const reader=request.body?.getReader();
  if(!reader) throw new Error();
  const decoder=new TextDecoder();
  let body="",size=0;
  for(;;) {
    const {value,done}=await reader.read();
    if(done) break;
    size+=value.byteLength;
    if(size>16384){void reader.cancel(); throw new Error();}
    body+=decoder.decode(value,{stream:true});
  }
  const payload=JSON.parse(body+decoder.decode());
  if(payload.meta || !payload.json) throw new Error();
  return payload.json;
}
export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    const next=()=>env.ASSETS.fetch(request);
    if(!url.pathname.startsWith("/api/")) return next();
    const action=actions.get(url.pathname);
    const config=url.pathname==="/api/trpc/auth.turnstile";
    if(!config && !action) return onRequest({request,env,next});
    const sitekey=env.TURNSTILE_SITE_KEY?.trim();
    const secret=env.TURNSTILE_SECRET_KEY?.trim();
    const auth=env.WORKER_AUTH_SECRET?.trim();
    if(!sitekey || !secret || !auth || auth.length<32)
      return error(503,"Kiểm tra cấu hình Turnstile và WORKER_AUTH_SECRET trên Worker.");
    if(config) return Response.json({result:{data:{json:{sitekey}}}},{headers:{"Cache-Control":"no-store"}});
    if(request.method!=="POST" || request.headers.get("X-KeyForge-Request")!=="1" ||
       request.headers.get("origin")!==url.origin || url.searchParams.has("batch"))
      return error(403,"Yêu cầu không hợp lệ.");
    let input;
    try {
      const {captcha,password,key,fingerprint}=await readInput(request);
      if(typeof captcha!=="string" || !captcha.trim() || captcha.length>2048) throw new Error();
      if(action==="admin_login"){
        if(typeof password!=="string" || !password || password.length>256) throw new Error();
        input={captcha,password};
      }else{
        if(typeof key!=="string" || typeof fingerprint!=="string") throw new Error();
        input={captcha,key:key.trim(),fingerprint:fingerprint.trim()};
      }
    } catch {return error(400,"Kiểm tra dữ liệu và xác minh CAPTCHA lại.");}
    try {
      const res=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{
        method:"POST",body:new URLSearchParams({secret,response:input.captcha}),
        signal:AbortSignal.timeout(8000),redirect:"error"
      });
      if(!res.ok) throw new Error();
      const verification=await res.json();
      if(verification?.success!==true || verification.action!==action || verification.hostname!==url.hostname)
        return error(403,"CAPTCHA hết hạn hoặc không hợp lệ. Hãy xác minh lại.");
    }catch{return error(503,"Cloudflare chưa xác minh được CAPTCHA. Thử lại sau.");}
    const stamp=String(Date.now());
    const enc=new TextEncoder();
    const key=await crypto.subtle.importKey("raw",enc.encode(auth),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
    const sig=await crypto.subtle.sign("HMAC",key,enc.encode(JSON.stringify([stamp,action,input])));
    const proof=Array.from(new Uint8Array(sig),v=>v.toString(16).padStart(2,"0")).join("");
    const headers=new Headers(request.headers);
    headers.delete("content-length");
    headers.set("content-type","application/json");
    const forwarded=new Request(request.url,{method:"POST",headers,body:JSON.stringify({json:input})});
    return onRequest({request:forwarded,env,next,attestation:{stamp,proof}});
  }
};
