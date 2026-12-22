import { useEffect, useRef, useState } from "react";
import { trpc } from "@/lib/trpc";

type API = {
  render: (el: HTMLElement, options: Record<string,unknown>) => string;
  remove: (id:string) => void;
};
declare global { interface Window { turnstile?: API } }

let pending: Promise<API> | undefined;
function loadScript() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  return pending ??= new Promise<API>((resolve,reject)=>{
    const script = document.createElement("script");
    script.src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async=true;
    const fail=()=>{clearTimeout(timer); script.remove(); pending=undefined; reject(new Error("Turnstile"));};
    const timer=window.setTimeout(fail,15000);
    script.onerror=fail;
    script.onload=()=>{clearTimeout(timer); if (window.turnstile) resolve(window.turnstile); else fail();};
    document.head.appendChild(script);
  });
}

export function useCaptcha(action:"web_activate"|"admin_login") {
  const config=trpc.auth.turnstile.useQuery(undefined,{retry:false,staleTime:600000});
  const sitekey=config.data?.sitekey;
  const ref=useRef<HTMLDivElement>(null);
  const [token,setToken]=useState("");
  const [failed,setFailed]=useState(false);
  const [round,setRound]=useState(0);
  function reset(){setToken("");setFailed(false);setRound(n=>n+1);}
  useEffect(()=>{
    const el=ref.current;
    if(!sitekey || !el) return;
    let active=true;
    let widget:string|undefined;
    setToken("");
    const fail=()=>{if(active){setToken("");setFailed(true);}};
    loadScript().then(api=>{
      if(!active)return;
      widget=api.render(el,{
        sitekey,action,theme:"dark",size:el.clientWidth<300?"compact":"flexible",
        retry:"never","refresh-expired":"manual",
        callback:(v:string)=>{if(active){setToken(v);setFailed(false);}},
        "expired-callback":fail,"timeout-callback":fail,"error-callback":()=>{fail();return true;}
      });
    }).catch(fail);
    return ()=>{active=false;if(widget!==undefined)window.turnstile?.remove(widget);};
  },[sitekey,action,round]);
  const widget=<div style={{minWidth:0,marginTop:8}}>
    <div ref={ref}/>
    {config.isLoading && <small>Đang tải CAPTCHA…</small>}
    {(config.isError||failed)&&<div role="alert" className="activation-result result-error">
      <span>{config.error?.message || "CAPTCHA hết hạn hoặc không tải được."}</span>
      <button type="button" onClick={()=>{reset();if(config.isError)void config.refetch();}}>Thử lại</button>
    </div>}
  </div>;
  return {token,widget,reset};
}
