import {afterEach,beforeEach,expect,it,vi} from "vitest";
import {verifyTurnstile} from "./_core/turnstile";
import worker from "../worker.js";
const hostname="key-system.qh123.workers.dev";
const env={WORKER_AUTH_SECRET:"a".repeat(48),TURNSTILE_SITE_KEY:"public",TURNSTILE_SECRET_KEY:"private",BACKEND_ORIGIN:"https://example.org"};
const valid={success:true,action:"admin_login",hostname};
const call=(path="admin.login",json:any={password:"fake",captcha:"demo"})=>worker.fetch(new Request("https://"+hostname+"/api/trpc/"+path,{
 method:"POST",headers:{Origin:"https://"+hostname,"X-KeyForge-Request":"1","X-KF-Proof":"fake","Content-Type":"application/json"},body:JSON.stringify({json})
}),env);
beforeEach(()=>{
 vi.stubEnv("WORKER_AUTH_SECRET",env.WORKER_AUTH_SECRET);
 vi.stubGlobal("fetch",vi.fn());
});
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
it("only exposes sitekey",async()=>{
 const res=await worker.fetch(new Request("https://"+hostname+"/api/trpc/auth.turnstile"),env);
 expect(await res.json()).toEqual({result:{data:{json:{sitekey:"public"}}}});
});
it.each(["admin_login","web_activate"])("checks Worker to Render %s",async action=>{
 const login=action==="admin_login";
 vi.mocked(fetch).mockResolvedValueOnce(Response.json({...valid,action})).mockResolvedValueOnce(Response.json({ok:true}));
 const res=await call(login?"admin.login":"keys.activate",login?undefined:{key:" abc ",fingerprint:"abcdefgh",captcha:"demo"});
 expect(res.status).toBe(200);
 const init=vi.mocked(fetch).mock.calls[1][1]!;
 const req={get:(name:string)=>new Headers(init.headers).get(name)} as any;
 const input=(await new Response(init.body).json()).json;
 expect(()=>verifyTurnstile(req,action,input)).not.toThrow();
 expect(()=>verifyTurnstile(req,action,{...input,captcha:"changed"})).toThrow();
 expect(()=>verifyTurnstile(req,login?"web_activate":"admin_login",input)).toThrow();
 vi.stubEnv("WORKER_AUTH_SECRET","b".repeat(48));
 expect(()=>verifyTurnstile(req,action,input)).toThrow();
});
it.each([{...valid,hostname:"other.example"},{...valid,action:"web_activate"},{success:false}])("blocks %o",async result=>{
 vi.mocked(fetch).mockResolvedValue(Response.json(result));
 expect((await call()).status).toBe(403);expect(fetch).toHaveBeenCalledTimes(1);
});
it("blocks missing token",async()=>{expect((await call("admin.login",{})).status).toBe(400);expect(fetch).not.toHaveBeenCalled()});
it("blocks direct requests",()=>expect(()=>verifyTurnstile({get:()=>undefined} as any,"admin_login",{captcha:"demo"})).toThrow());
it("fails closed on upstream error",async()=>{
 vi.mocked(fetch).mockRejectedValue(new Error());
 expect((await call()).status).toBe(503);expect(fetch).toHaveBeenCalledTimes(1);
});
