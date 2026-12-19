/* Recompensas diarias de comunidad: check-in, racha semanal y ruleta. */
(()=> {
 if(window.__pcCommunityRewards)return;
 window.__pcCommunityRewards=true;
 const URL="https://dhqyayfjthubyauxfndv.supabase.co";
 const KEY="sb_publishable_s1ArZIg0iegOt8P9fMtosQ_6mXC48ls";
 /* Orden de los segmentos en la rueda, empezando arriba y en sentido
    horario: la etiqueta i queda a i*60 grados de la flecha superior. */
 const PRIZES=[2,5,10,15,25,50];
 let client=null,userId=null,busy=false,claimBusy=false,connected=false,usedToday=false,sessionKnown=false,authSeen=false,claimDay="",lastClaimAt=0;
 const madridDay=()=>{try{return new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Madrid",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());}catch(e){return new Date().toISOString().slice(0,10);}};
 const el=id=>document.getElementById(id);
 function setText(id,value){const node=el(id);if(node)node.textContent=value;}
 function setStatus(message,error=false){const node=el("community-reward-status");if(node){node.textContent=message;node.classList.toggle("is-error",!!error);}}
 /* Flecha fija arriba del todo: marca el segmento ganador. Si la página
    ya la trae en su HTML no se duplica; si no, se crea aquí. */
 function ensurePointer(){
  const wheel=el("community-wheel");
  if(!wheel||!wheel.parentElement)return;
  const wrap=wheel.parentElement;
  if(getComputedStyle(wrap).position==="static")wrap.style.position="relative";
  /* Los estilos de giro/espera/ganador se inyectan siempre: la flecha
     puede venir ya en el HTML (juegos.html) y antes eso saltaba el CSS. */
  if(!el("pc-roulette-pointer-style")){
   const style=document.createElement("style");
   style.id="pc-roulette-pointer-style";
   style.textContent=".community-wheel-pointer{position:absolute;z-index:3;top:0;left:50%;transform:translateX(-50%);width:0;height:0;border-left:13px solid transparent;border-right:13px solid transparent;border-top:24px solid #ff3548;filter:drop-shadow(0 2px 3px #000a)}"
    +"@keyframes pc-roulette-waiting{to{transform:rotate(360deg)}}"
    +".community-wheel.is-waiting{animation:pc-roulette-waiting 1.1s linear infinite}"
    +".community-wheel span.is-winner{background:#ff3548;color:#fff;border-radius:999px;padding:1px 5px;box-shadow:0 2px 8px #0008}";
   document.head.appendChild(style);
  }
  if(wrap.querySelector(".community-wheel-pointer"))return;
  const pointer=document.createElement("div");
  pointer.className="community-wheel-pointer";
  pointer.setAttribute("aria-hidden","true");
  wrap.appendChild(pointer);
 }
 function currentAngle(wheel){
  const transform=getComputedStyle(wheel).transform;
  if(!transform||transform==="none")return 0;
  const values=transform.match(/matrix\(([^)]+)\)/);
  if(!values)return 0;
  const parts=values[1].split(",").map(Number);
  return Math.atan2(parts[1],parts[0])*180/Math.PI;
 }
 /* Deja el segmento del premio justo bajo la flecha. Con animate la
    rueda da varias vueltas antes de parar en ese segmento. */
 function pointWheelAt(points,animate){
  const wheel=el("community-wheel");
  const index=PRIZES.indexOf(Number(points));
  /* Premio fuera de la rueda (si el servidor añade uno nuevo): la
     animación de espera se para igual, nunca gira para siempre. */
  if(!wheel||index<0){if(wheel)wheel.classList.remove("is-waiting","is-spinning");return;}
  ensurePointer();
  const from=currentAngle(wheel);
  wheel.classList.remove("is-waiting","is-spinning");
  wheel.querySelectorAll("span").forEach(span=>{
   span.classList.toggle("is-winner",Number(span.textContent)===Number(points));
  });
  const target=(360-index*60)%360;
  const reduced=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if(!animate||reduced){
   wheel.style.transition="none";
   wheel.style.transform="rotate("+target+"deg)";
   return;
  }
  const extra=((target-from)%360+360)%360;
  wheel.style.transition="none";
  wheel.style.transform="rotate("+from+"deg)";
  void wheel.offsetWidth;
  wheel.style.transition="transform 2.4s cubic-bezier(.12,.72,.08,1)";
  wheel.style.transform="rotate("+(from+1440+extra)+"deg)";
 }
 function stopWheel(){
  const wheel=el("community-wheel");if(!wheel)return;
  wheel.classList.remove("is-waiting","is-spinning");
  wheel.style.transition="none";wheel.style.transform="";
  wheel.querySelectorAll("span.is-winner").forEach(span=>span.classList.remove("is-winner"));
 }
 function paintSpinButton(){
  const button=el("community-roulette-spin");
  if(!button||busy)return;
  if(!sessionKnown){button.disabled=true;button.textContent="CARGANDO TU RULETA…";return;}
  if(claimBusy){button.disabled=true;button.textContent="UN MOMENTO…";return;}
  if(usedToday){button.disabled=true;button.textContent="TIRADA DE HOY UTILIZADA";}
  /* Sin sesión el botón no muere deshabilitado: lleva a iniciar sesión. */
  else if(sessionKnown&&!userId){button.disabled=false;button.textContent="INICIA SESIÓN PARA GIRAR ↗";}
  else{button.disabled=false;button.textContent="GIRAR RULETA GRATIS";}
 }
 function updateClaim(data){claimDay=madridDay();
  const streak=Math.max(0,Number(data.streak)||0),days=Math.max(0,Number(data.weekly_days)||0);
  setText("community-daily-streak",streak+" "+(streak===1?"día":"días"));
  setText("community-week-checkins",Math.min(7,days)+"/7 días");
  const bonus=Number(data.weekly_bonus_points)||0;
  if(data.already_claimed)setStatus("Recompensa de hoy recogida. ¡Vuelve mañana!");
  else setStatus("¡Has recibido +"+(Number(data.login_points)||5)+" puntos!"+(bonus>0?" Y +"+bonus+" por completar los 7 días.":""));
  const button=el("community-roulette-spin");
  if(data.roulette_points!==null&&data.roulette_points!==undefined){
   usedToday=true;paintSpinButton();
   const reward=data.roulette_reward;
   pointWheelAt(data.roulette_points,false);
   if(reward)setText("community-roulette-result",(reward.emoji||"🎁")+" Ya has ganado "+(reward.label||data.roulette_points+" puntos")+".");
  }else{usedToday=false;paintSpinButton();}
  window.dispatchEvent(new Event("pelota:refresh-points"));
 }
 async function claim(retried=false){
  if(!client||!userId||claimBusy)return;
  const owner=userId;
  lastClaimAt=Date.now();
  claimBusy=true;paintSpinButton();
  try{
   const {data,error}=await client.rpc("claim_community_daily_rewards");
   if(error)throw error;
   if(userId!==owner)return;
   updateClaim(data||{});
  }catch(error){
   if(userId!==owner)return;
   /* Un fallo de red puntual no debe dejarte sin check-in: un
      reintento automático a los 3 s, solo si sigue tu sesión. */
   if(!retried){setStatus("Reintentando tu recompensa diaria…");window.setTimeout(()=>{if(userId===owner)claim(true);},3000);}
   else setStatus("No se pudo cargar tu recompensa diaria. Inténtalo de nuevo en un rato.",true);
  }
  finally{claimBusy=false;paintSpinButton();if(userId&&userId!==owner)claim();}
 }
 async function spin(){
  const button=el("community-roulette-spin");
  if(sessionKnown&&!userId){window.location.href="./index.html";return;}
  if(!client||!userId||busy||claimBusy||!button||button.disabled)return;
  const owner=userId;
  busy=true;button.disabled=true;button.textContent="GIRANDO…";button.setAttribute("aria-busy","true");
  setText("community-roulette-result","La suerte está echada…");
  const wheel=el("community-wheel");
  ensurePointer();
  if(wheel){
   wheel.querySelectorAll("span.is-winner").forEach(span=>span.classList.remove("is-winner"));
   wheel.style.transition="none";
   wheel.style.transform="";
   wheel.classList.add("is-waiting");
  }
  try{
   const {data,error}=await client.rpc("spin_community_daily_roulette");
   if(error)throw error;
   if(userId!==owner){stopWheel();return;}
   const reward=data?.reward||{},points=Number(data?.points_awarded)||0;
   /* El premio lo decide el servidor: la rueda para en su segmento. */
   pointWheelAt(points,!data?.already_spun);
   const reduced=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
   await new Promise(resolve=>setTimeout(resolve,(data?.already_spun||reduced)?0:2450));
   if(userId!==owner){stopWheel();return;} // salió/entró otra sesión durante el giro
   setText("community-roulette-result",(reward.emoji||"🎁")+" "+(reward.label||points+" puntos")+" "+(data?.already_spun?"(ya conseguida hoy)":"¡Añadidos a tu monedero!"));
   usedToday=true;
   window.dispatchEvent(new Event("pelota:refresh-points"));
  }catch(error){
   if(wheel)wheel.classList.remove("is-waiting");
   if(userId!==owner)return;
   setStatus("No se ha podido girar la ruleta. Comprueba tu conexión e inténtalo de nuevo.",true);
   setText("community-roulette-result","");
  }finally{busy=false;button.removeAttribute("aria-busy");paintSpinButton();}
 }
 function connect(){
  if(connected||!window.supabase?.createClient)return;
  connected=true;
  client=window.__pcSupabaseClient||(window.__pcSupabaseClient=window.supabase.createClient(URL,KEY));
  ensurePointer();paintSpinButton();
  const button=el("community-roulette-spin");
  if(button&&!button.dataset.bound){button.dataset.bound="1";button.addEventListener("click",spin);}
  client.auth.getSession().then(({data})=>{
   if(authSeen)return; // un evento posterior manda sobre esta foto
   userId=data.session?.user?.id||null;sessionKnown=true;paintSpinButton();
   if(userId)claim();else setStatus("Inicia sesión para conseguir tus puntos diarios.");
  });
  client.auth.onAuthStateChange((_event,session)=>{
   authSeen=true;
   const next=session?.user?.id||null;
   if(next!==userId){userId=next;sessionKnown=true;usedToday=false;stopWheel();paintSpinButton();setText("community-roulette-result","");if(userId)claim();else{setStatus("Inicia sesión para conseguir tus puntos diarios.");setText("community-daily-streak","0 días");setText("community-week-checkins","0/7 días");}}
  });
 }
 /* Pagina abierta a medianoche: nuevo dia, nuevo check-in y tirada
    sin recargar (antes la ruleta quedaba "utilizada" hasta refrescar). */
 function dayRollover(){if(!userId||claimBusy||busy)return;const today=madridDay();if(claimDay&&claimDay!==today){usedToday=false;setText("community-roulette-result","");paintSpinButton();claim();}else if(!claimDay&&Date.now()-lastClaimAt>60000){/* Check-in que fallo al entrar: al volver a la pestaña o recuperar conexion se reintenta, con freno. */claim();}}
 document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")dayRollover();});
 window.addEventListener("online",dayRollover);
 window.setInterval(dayRollover,60000);
 window.addEventListener("pelota:supabase-ready",connect);
 if(window.supabase?.createClient)connect();
 else document.addEventListener("DOMContentLoaded",ensurePointer);
})();
