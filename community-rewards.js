/* Recompensas diarias de comunidad: check-in, racha semanal y ruleta. */
(()=> {
 if(window.__pcCommunityRewards)return;
 window.__pcCommunityRewards=true;
 const URL="https://dhqyayfjthubyauxfndv.supabase.co";
 const KEY="sb_publishable_s1ArZIg0iegOt8P9fMtosQ_6mXC48ls";
 let client=null,userId=null,busy=false,connected=false;
 const el=id=>document.getElementById(id);
 function setText(id,value){const node=el(id);if(node)node.textContent=value;}
 function setStatus(message,error=false){const node=el("community-reward-status");if(node){node.textContent=message;node.classList.toggle("is-error",!!error);}}
 function updateClaim(data){
  const streak=Math.max(0,Number(data.streak)||0),days=Math.max(0,Number(data.weekly_days)||0);
  setText("community-daily-streak",streak+" "+(streak===1?"día":"días"));
  setText("community-week-checkins",Math.min(7,days)+"/7 días");
  const bonus=Number(data.weekly_bonus_points)||0;
  if(data.already_claimed)setStatus("Recompensa de hoy recogida. ¡Vuelve mañana!");
  else setStatus("¡Has recibido +"+(Number(data.login_points)||5)+" puntos!"+(bonus>0?" Y +"+bonus+" por completar los 7 días.":""));
  const button=el("community-roulette-spin");
  if(button&&data.roulette_points!==null&&data.roulette_points!==undefined){
   button.disabled=true;button.textContent="TIRADA DE HOY UTILIZADA";
   const reward=data.roulette_reward;
   if(reward)setText("community-roulette-result",(reward.emoji||"🎁")+" Ya has ganado "+(reward.label||data.roulette_points+" puntos")+".");
  }
  window.dispatchEvent(new Event("pelota:refresh-points"));
 }
 async function claim(){
  if(!client||!userId||busy)return;
  busy=true;
  try{
   const {data,error}=await client.rpc("claim_community_daily_rewards");
   if(error)throw error;
   updateClaim(data||{});
  }catch(error){setStatus(error.message||"No se pudo cargar tu recompensa diaria.",true);}
  finally{busy=false;}
 }
 async function spin(){
  const button=el("community-roulette-spin");
  if(!client||!userId||busy||!button||button.disabled)return;
  busy=true;button.disabled=true;button.textContent="GIRANDO…";
  setText("community-roulette-result","La suerte está echada…");
  const wheel=el("community-wheel"),spinStarted=Date.now();
  if(wheel){wheel.classList.remove("is-spinning");void wheel.offsetWidth;wheel.classList.add("is-spinning");}
  try{
   const {data,error}=await client.rpc("spin_community_daily_roulette");
   if(error)throw error;
   await new Promise(resolve=>setTimeout(resolve,Math.max(0,1400-(Date.now()-spinStarted))));
   const reward=data?.reward||{},points=Number(data?.points_awarded)||0;
   setText("community-roulette-result",(reward.emoji||"🎁")+" "+(reward.label||points+" puntos")+" "+(data?.already_spun?"(ya conseguida hoy)":"¡Añadidos a tu monedero!"));
   button.textContent="TIRADA DE HOY UTILIZADA";
   window.dispatchEvent(new Event("pelota:refresh-points"));
  }catch(error){
   button.disabled=false;button.textContent="GIRAR RULETA GRATIS";
   setStatus(error.message||"No se ha podido girar la ruleta.",true);
   setText("community-roulette-result","");
  }finally{busy=false;}
 }
 function connect(){
  if(connected||!window.supabase?.createClient)return;
  connected=true;
  client=window.__pcSupabaseClient||(window.__pcSupabaseClient=window.supabase.createClient(URL,KEY));
  const button=el("community-roulette-spin");
  if(button&&!button.dataset.bound){button.dataset.bound="1";button.addEventListener("click",spin);}
  client.auth.getSession().then(({data})=>{
   userId=data.session?.user?.id||null;
   if(userId)claim();else setStatus("Inicia sesión para conseguir tus puntos diarios.");
  });
  client.auth.onAuthStateChange((_event,session)=>{
   const next=session?.user?.id||null;
   if(next!==userId){userId=next;const button=el("community-roulette-spin");if(button){button.disabled=false;button.textContent="GIRAR RULETA GRATIS";}setText("community-roulette-result","");if(userId)claim();else{setStatus("Inicia sesión para conseguir tus puntos diarios.");setText("community-daily-streak","0 días");setText("community-week-checkins","0/7 días");}}
  });
 }
 window.addEventListener("pelota:supabase-ready",connect);
 if(window.supabase?.createClient)connect();
})();
