/* Monedero único de puntos de comunidad Pelota Caliente.
   El servidor controla el tiempo activo, los límites y el histórico semanal. */
(()=>{
 if(window.__pcPointsTracker)return;
 window.__pcPointsTracker=true;
 const URL="https://dhqyayfjthubyauxfndv.supabase.co";
 const KEY="sb_publishable_s1ArZIg0iegOt8P9fMtosQ_6mXC48ls";
 const LEVELS=[
  {min:0,name:"Canterano",icon:"🌱"},
  {min:100,name:"Aficionado",icon:"⚽"},
  {min:300,name:"Hincha",icon:"📣"},
  {min:750,name:"Ultra",icon:"🔥"},
  {min:1500,name:"Referente",icon:"⭐"},
  {min:3000,name:"Leyenda",icon:"🏆"},
  {min:6000,name:"Inmortal",icon:"👑"},
  {min:10000,name:"Mito",icon:"💎"}
 ];
 function boot(){
  if(!window.supabase?.createClient)return;
  const client=window.__pcSupabaseClient||(window.__pcSupabaseClient=window.supabase.createClient(URL,KEY));
  let userId=null,lastActivity=Date.now(),busy=false,pendingRefresh=false,authSeen=false;
  const byId=id=>document.getElementById(id);
  const paint=points=>{const el=byId("account-user-points");if(el)el.textContent=(Number(points||0)).toLocaleString("es-ES")+" PUNTOS";};
  function renderProgress(data={}){
   const points=Math.max(0,Number(data.points)||0);
   const current=[...LEVELS].reverse().find(level=>points>=level.min)||LEVELS[0];
   const index=LEVELS.findIndex(level=>level.min===current.min);
   const next=LEVELS[index+1]||null;
   const levelName=byId("community-level-name"),levelCaption=byId("community-level-caption"),levelTotal=byId("community-level-total");
   const levelIcon=byId("community-progression")?.querySelector(".community-level-icon");
   const levelBar=byId("community-level-bar"),levelProgress=byId("community-level-progress"),levelCurrent=byId("community-level-current"),levelNext=byId("community-level-next");
   if(levelName)levelName.textContent=current.name;
   if(levelCaption)levelCaption.textContent=next?"Sigue sumando para alcanzar el siguiente rango":"Has alcanzado el rango máximo";
   if(levelIcon)levelIcon.textContent=current.icon;
   if(levelTotal)levelTotal.textContent=points.toLocaleString("es-ES")+" pts";
   const levelPct=next?Math.max(0,Math.min(100,(points-current.min)/(next.min-current.min)*100)):100;
   if(levelBar)levelBar.style.width=levelPct+"%";
   if(levelProgress)levelProgress.setAttribute("aria-valuenow",String(Math.round(levelPct)));
   if(levelCurrent)levelCurrent.textContent=next?points.toLocaleString("es-ES")+" / "+next.min.toLocaleString("es-ES")+" puntos":"Nivel máximo";
   if(levelNext)levelNext.textContent=next?"Siguiente: "+next.name:"Rango máximo";
   const weekly=Math.max(0,Number(data.weekly_points)||0),goal=Math.max(1,Number(data.weekly_goal)||50);
   const weeklyPct=Math.max(0,Math.min(100,weekly/goal*100));
   const weeklyCount=byId("community-weekly-count"),weeklyBar=byId("community-weekly-bar"),weeklyProgress=byId("community-week-progress");
   if(weeklyCount)weeklyCount.textContent=weekly.toLocaleString("es-ES")+" / "+goal.toLocaleString("es-ES")+" puntos";
   if(weeklyBar)weeklyBar.style.width=weeklyPct+"%";
   if(weeklyProgress){weeklyProgress.setAttribute("aria-valuemax",String(goal));weeklyProgress.setAttribute("aria-valuenow",String(Math.min(goal,weekly)));}
   const daily=Math.max(0,Number(data.daily_points)||0),dailyLimit=Math.max(1,Number(data.daily_limit)||20),remaining=Math.max(0,Number(data.seconds_to_next_point)||0);
   const dailyNote=byId("community-daily-note");
   if(dailyNote)dailyNote.textContent=daily>=dailyLimit?"¡Límite diario alcanzado! Vuelve mañana para seguir sumando.":"Hoy: "+daily+" / "+dailyLimit+" puntos"+(remaining>0?" · "+Math.ceil(remaining/60)+" min aprox. para el siguiente punto.":" · sigue navegando para el siguiente punto.");
   paint(points);
  }
  const heartbeat=async(force=false)=>{
   if(!userId||document.visibilityState!=="visible")return;
   if(busy){pendingRefresh=true;return;}
   if(!force&&Date.now()-lastActivity>120000)return;
   busy=true;
   const owner=userId;
   try{
    const {data,error}=await client.rpc("heartbeat_user_points");
    if(error)throw error;
    if(userId!==owner)return; // cambió la sesión: no pintar puntos ajenos
    renderProgress(data||{});
    if(Number(data?.awarded)>0){
     const el=byId("account-user-points");
     if(el){el.textContent="+"+data.awarded+" · "+(Number(data.points)||0).toLocaleString("es-ES")+" PUNTOS";el.classList.remove("point-earned");void el.offsetWidth;el.classList.add("point-earned");window.setTimeout(()=>{if(userId===owner)paint(data.points);},2200);}
    }
   }catch(error){console.warn("Puntos de comunidad:",error.message)}
   finally{busy=false;if(pendingRefresh&&userId){pendingRefresh=false;heartbeat(true);}else pendingRefresh=false;}
  };
  /* Tras ruleta/check-in el monedero se refresca ya, aunque el último
     toque fuera hace más de 2 min o hubiera un heartbeat en curso. */
  window.__pcRefreshPoints=()=>{if(userId)heartbeat(true);};
  window.addEventListener("pelota:refresh-points",()=>window.__pcRefreshPoints?.());
  ["pointerdown","keydown","scroll","touchstart"].forEach(name=>document.addEventListener(name,()=>{lastActivity=Date.now();},{passive:true}));
  /* Al volver a la pestaña o recuperar la conexión, el monedero se
     pone al día ya en vez de esperar al intervalo de 60 s. */
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"){lastActivity=Date.now();heartbeat();}});
  window.addEventListener("online",()=>heartbeat(true));
  client.auth.getSession().then(({data})=>{if(authSeen)return;userId=data.session?.user?.id||null;if(userId){lastActivity=Date.now();heartbeat();}else renderProgress({});});
  client.auth.onAuthStateChange((_event,session)=>{const next=session?.user?.id||null;if(authSeen&&next===userId)return;authSeen=true;userId=next;if(userId){lastActivity=Date.now();heartbeat();}else{paint(0);renderProgress({});}});
  window.setInterval(heartbeat,60000);
 }
 let bootRequested=false;
 function scheduleBoot(immediate=false){
  if(bootRequested)return;
  bootRequested=true;
  const run=()=>{
   if(window.supabase?.createClient){window.dispatchEvent(new Event("pelota:supabase-ready"));boot();return;}
   const tag=document.createElement("script");tag.src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4";tag.onload=()=>{window.dispatchEvent(new Event("pelota:supabase-ready"));boot();};tag.onerror=()=>{bootRequested=false;console.warn("No se pudo cargar el servicio de puntos.");};document.head.appendChild(tag);
  };
  if(immediate)run();
  else window.setTimeout(()=>{
   if("requestIdleCallback" in window)window.requestIdleCallback(run,{timeout:4000});
   else run();
  },6000);
 }
 window.addEventListener("pelota:need-supabase",()=>scheduleBoot(true));
 /* Anonimo sin sesion guardada ni enlace de acceso en la URL: no se
    descarga supabase-js (~100 KB) solo para pintar 0 puntos; el HTML
    ya nace en 0/Canterano. Con sesion, con la libreria ya en la
    pagina (juegos) o al pedirla (pelota:need-supabase) se arranca
    como siempre, y si el login llega desde otra pestana el evento
    storage despierta el monedero sin recargar. */
 const hasSessionLike=()=>{
  if(window.supabase?.createClient||window.__pcSupabaseClient)return true;
  if(/access_token=|type=(signup|recovery|magiclink|invite)|error_description=/.test(location.hash))return true;
  try{return Object.keys(localStorage).some(k=>/^sb-.*-auth-token$/.test(k))}catch(e){return false}
 };
 if(hasSessionLike()){
  if(document.readyState==="complete")scheduleBoot();
  else window.addEventListener("load",()=>scheduleBoot(),{once:true});
 }else{
  window.addEventListener("storage",e=>{
   if(e.key&&/^sb-.*-auth-token$/.test(e.key)&&e.newValue)scheduleBoot(true);
  });
 }
})();