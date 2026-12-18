/* Monedero de puntos de comunidad Pelota Caliente.
   Solo suma tiempo con la página visible y actividad reciente del usuario. */
(()=> {
 if(window.__pcPointsTracker)return;
 window.__pcPointsTracker=true;
 const URL="https://dhqyayfjthubyauxfndv.supabase.co";
 const KEY="sb_publishable_s1ArZIg0iegOt8P9fMtosQ_6mXC48ls";
 function boot(){
  if(!window.supabase?.createClient)return;
  const client=window.__pcSupabaseClient||(window.__pcSupabaseClient=window.supabase.createClient(URL,KEY));
  let userId=null,lastActivity=Date.now(),busy=false;
  const paint=points=>{const el=document.getElementById("account-user-points");if(el)el.textContent=Number(points||0)+" PUNTOS";};
  const refresh=async id=>{if(!id)return;const {data,error}=await client.from("user_point_wallets").select("points").eq("user_id",id).maybeSingle();if(!error)paint(data?.points||0);};
  window.__pcRefreshPoints=()=>{if(userId){refresh(userId);heartbeat();}};
  window.addEventListener("pelota:refresh-points",()=>window.__pcRefreshPoints?.());
  const heartbeat=async()=>{
   if(!userId||busy||document.visibilityState!=="visible"||Date.now()-lastActivity>120000)return;
   busy=true;
   try{
    const {data,error}=await client.rpc("heartbeat_user_points");
    if(error)throw error;
    paint(data.points);
    if(Number(data.awarded)>0){
     const el=document.getElementById("account-user-points");
     if(el){el.textContent="+"+data.awarded+" · "+data.points+" PUNTOS";el.classList.remove("point-earned");void el.offsetWidth;el.classList.add("point-earned");window.setTimeout(()=>paint(data.points),2200);}
    }
   }catch(error){console.warn("Puntos de comunidad:",error.message)}
   finally{busy=false;}
  };
  ["pointerdown","keydown","scroll","touchstart"].forEach(name=>document.addEventListener(name,()=>{lastActivity=Date.now();},{passive:true}));
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")lastActivity=Date.now();});
  client.auth.getSession().then(({data})=>{userId=data.session?.user?.id||null;if(userId){lastActivity=Date.now();refresh(userId);heartbeat();}});
  client.auth.onAuthStateChange((_event,session)=>{userId=session?.user?.id||null;if(userId){lastActivity=Date.now();refresh(userId);heartbeat();}else paint(0);});
  window.setInterval(heartbeat,60000);
 }
 let bootRequested=false;
 function scheduleBoot(immediate=false){
  if(bootRequested)return;
  bootRequested=true;
  const run=()=>{
   if(window.supabase?.createClient){window.dispatchEvent(new Event("pelota:supabase-ready"));boot();return;}
   const tag=document.createElement("script");tag.src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";tag.onload=()=>{window.dispatchEvent(new Event("pelota:supabase-ready"));boot();};tag.onerror=()=>{bootRequested=false;console.warn("No se pudo cargar el servicio de puntos.");};document.head.appendChild(tag);
  };
  if(immediate)run();
  else window.setTimeout(()=>{
   if("requestIdleCallback" in window)window.requestIdleCallback(run,{timeout:4000});
   else run();
  },6000);
 }
 window.addEventListener("pelota:need-supabase",()=>scheduleBoot(true));
 if(document.readyState==="complete")scheduleBoot();
 else window.addEventListener("load",()=>scheduleBoot(),{once:true});
})();