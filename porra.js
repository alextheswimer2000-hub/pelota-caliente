/* Con defer, Supabase llega antes de DOMContentLoaded (patron Basket/Fantasy): el parser ya no se para a bajar/ejecutar la libreria y la navegacion inferior aparece sin esperarla. */
document.addEventListener("DOMContentLoaded",()=>{
const SUPABASE_URL="https://dhqyayfjthubyauxfndv.supabase.co";
const SUPABASE_KEY="sb_publishable_s1ArZIg0iegOt8P9fMtosQ_6mXC48ls";
const db=window.__pcSupabaseClient||(window.__pcSupabaseClient=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY));
/* Solo competiciones con horario real en el servidor (sin duplicados
   BDFutbol de LaLiga ni Segunda con hora de jornada): ver sincronizar_porra.py. */
const PRIORITY=["Primera Division","Premier League","UEFA Champions League","Champions League","Serie A","Bundesliga","Ligue 1","Eredivisie","Primeira Liga"];
const COMP_NAME={"Primera Division":"LaLiga"};
/* Lista blanca, como el servidor: solo se pronostica un partido
   programado. Un estado en juego/suspendido/sin resultado con la
   hora aun futura (aplazado o dato incoherente) no se ofrece. */
const OPEN=["SCHEDULED","TIMED"];
/* Nombre público: siempre el username; un correo jamás se muestra. */
const publicName=n=>{const s=String(n||"").trim();return(!s||s.includes("@"))?"Aficionado":s;};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let user=null,myPreds={},loadToken=0,rankingToken=0;
/* Lunes de la semana en curso en Europe/Madrid, como el servidor. */
function weekStart(){
 const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Madrid",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const d=new Date(today+"T12:00:00Z");const day=(d.getUTCDay()+6)%7;d.setUTCDate(d.getUTCDate()-day);
 return d.toISOString().slice(0,10);
}
/* Escudos y jornada son solo adorno visual: salen del JSON público y si
   falta, la porra sigue funcionando con los datos del servidor. */
async function loadCrests(){
 /* El workflow publica datos_proximos.json pero no
    datos_marcadores.json (quedó de 2026-12-18): se fusionan
    ambos y manda el fresco, para que los escudos de partidos
    nuevos no falten en la porra. */
 const map={};
 const fuentes=await Promise.allSettled([
  fetch("./datos_marcadores.json",{cache:"no-cache"}).then(r=>{if(!r.ok)throw new Error("http "+r.status);return r.json()}),
  fetch("./datos_proximos.json",{cache:"no-cache"}).then(r=>{if(!r.ok)throw new Error("http "+r.status);return r.json()})
 ]);
 for(const fuente of fuentes){
  if(fuente.status!=="fulfilled")continue;
  (fuente.value.partidos||[]).forEach(p=>{map[String(p.id)]=p;});
 }
 return map;
}
/* Borrador local de pronosticos sin guardar: si cierras o se corta la
   conexion, lo escrito no se pierde. Solo en este dispositivo y se
   borra de cada partido al guardarlo en el servidor. */
const PORRA_DRAFT_KEY="pelota-caliente-porra-borrador";
function porraDrafts(){try{return JSON.parse(localStorage.getItem(PORRA_DRAFT_KEY)||"{}")}catch(e){return{}}}
function porraDraftSave(id,h,a){try{const d=porraDrafts();if(h===""&&a==="")delete d[String(id)];else d[String(id)]={h,a};localStorage.setItem(PORRA_DRAFT_KEY,JSON.stringify(d))}catch(e){}}
function porraDraftClear(id){porraDraftSave(id,"","");}
async function load(){
 /* Entrar/salir dispara otra carga: la vieja no debe pisar a la nueva
    ni dejar pronósticos de la sesión anterior en pantalla. */
 const token=++loadToken;
 const now=new Date(),limit=new Date(now.getTime()+7*864e5);
 /* Partidos y resultados viven en porra_matches (servidor): el cliente
    no inventa partidos, horarios ni resultados. */
 const {data:rows,error}=await db.from("porra_matches")
  .select("match_id,competition,home_team,away_team,kickoff,status")
  .gt("kickoff",now.toISOString()).lt("kickoff",limit.toISOString())
  .in("status",OPEN)
  .order("kickoff",{ascending:true}).limit(200);
 if(error)throw error;
 const upcoming=(rows||[]).filter(p=>PRIORITY.includes(p.competition))
  .sort((a,b)=>PRIORITY.indexOf(a.competition)-PRIORITY.indexOf(b.competition)||new Date(a.kickoff)-new Date(b.kickoff)).slice(0,20);
 const [crests,{data:session}]=await Promise.all([loadCrests(),db.auth.getSession()]);
 if(token!==loadToken)return;
 user=session.session?.user||null;
 const preds={};
 if(user){const {data:mine}=await db.rpc("porra_my_predictions");if(token!==loadToken)return;(mine||[]).forEach(p=>preds[String(p.match_id)]=p);}
 myPreds=preds;
 paintProgress(upcoming);
 document.getElementById("status").textContent=user
  ?"Pon tu resultado y guarda. Puedes cambiarlo hasta que empiece el partido."
  :"Inicia sesión desde la portada para guardar tus pronósticos. El ranking es público.";
 const box=document.getElementById("matches");
 box.innerHTML=upcoming.map(p=>{
  const mine=myPreds[String(p.match_id)];
  const draft=porraDrafts()[String(p.match_id)];
  const draftDiffers=draft&&(!mine||Number(draft.h)!==mine.home_goals||Number(draft.a)!==mine.away_goals);
  const extra=crests[String(p.match_id)]||{};
  const when=new Date(p.kickoff).toLocaleString("es-ES",{timeZone:"Europe/Madrid",weekday:"short",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})+" (Madrid)";
  return `<article class="match" data-id="${esc(p.match_id)}">
   <div class="meta"><span>${esc(COMP_NAME[p.competition]||p.competition)}${extra.jornada?" · J"+esc(extra.jornada):""}</span><span class="when" data-kickoff="${esc(p.kickoff)}" data-when="${esc(when)}">${esc(when)}</span></div>
   <div class="teams">
    <div class="team">${extra.escudo_local?`<img src="${esc(extra.escudo_local)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">`:""}<span>${esc(p.home_team)}</span></div>
    <div class="score"><input type="number" inputmode="numeric" pattern="[0-9]*" enterkeyhint="next" min="0" max="15" step="1" value="${draftDiffers?esc(draft.h):mine?mine.home_goals:""}" aria-label="Goles ${esc(p.home_team)}"><b>-</b><input type="number" inputmode="numeric" pattern="[0-9]*" enterkeyhint="done" min="0" max="15" step="1" value="${draftDiffers?esc(draft.a):mine?mine.away_goals:""}" aria-label="Goles ${esc(p.away_team)}"></div>
    <div class="team away"><span>${esc(p.away_team)}</span>${extra.escudo_visitante?`<img src="${esc(extra.escudo_visitante)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">`:""}</div>
   </div>
   <button type="button" class="save" ${user?"":"disabled"}>${mine?"ACTUALIZAR PRONÓSTICO":"GUARDAR PRONÓSTICO"}</button>
   <div class="saved" aria-live="polite">${draftDiffers?"✏️ Borrador sin guardar (recuperado)":mine?"✓ Pronóstico guardado":""}</div></article>`;
 }).join("")||'<p class="status">No hay partidos esta semana en las ligas principales.</p>';
 /* Guardar una tarjeta; lo usan su botón y «guardar todos». Devuelve
    true si quedó guardado en el servidor. */
 async function saveCard(card,match){
   if(card._saving)return false;
   const [h,a]=card.querySelectorAll("input");
   const note=card.querySelector(".saved");
   /* Entero estricto: parseInt aceptaría "2.5" como 2 sin avisar. */
   const valid=v=>/^\d{1,2}$/.test(String(v).trim())&&Number(v)<=15;
   if(!valid(h.value)||!valid(a.value)){note.textContent="Pon un resultado válido (0-15).";return false;}
   const hg=Number(h.value),ag=Number(a.value);
   const owner=user?.id||null;
   card._saving=true;
   const btn=card.querySelector(".save");btn.disabled=true;h.disabled=true;a.disabled=true;btn.setAttribute("aria-busy","true");
   try{
    /* Solo id y goles: competición, equipos y cierre los pone el servidor. */
    const {error}=await db.rpc("porra_submit",{p_match_id:String(match.match_id),p_home_goals:hg,p_away_goals:ag});
    const authError=error&&/jwt|auth|session|not authenticated/i.test(String(error.message||""));
    note.textContent=error?(authError?"⚠ Tu sesión ha caducado: inicia sesión de nuevo y guarda otra vez.":"⚠ No se pudo guardar. Si el partido ya empezó, el pronóstico está cerrado."):"✓ Pronóstico guardado";
    if(!error){porraDraftClear(match.match_id);btn.textContent="ACTUALIZAR PRONÓSTICO";if((user?.id||null)===owner){myPreds[String(match.match_id)]={match_id:match.match_id,home_goals:hg,away_goals:ag};paintProgress();}return true;}
    return false;
   }catch(e){
    note.textContent="⚠ Sin conexión: no se pudo guardar. Inténtalo otra vez.";
    return false;
   }finally{
    card._saving=false;btn.removeAttribute("aria-busy");
    /* Si el pitido ya pasó mientras guardabas, la tarjeta queda cerrada. */
    const closed=new Date(match.kickoff)<=new Date();
    /* Sin sesión el botón no se reactiva tras un error de autenticación. */
    btn.disabled=closed||!user;h.disabled=closed;a.disabled=closed;
   }
 }
 box.querySelectorAll(".match").forEach(card=>{
  const match=upcoming.find(p=>String(p.match_id)===card.dataset.id);
  card._match=match;card._save=()=>saveCard(card,match);
  card.querySelectorAll("input").forEach(inp=>{inp.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();card.querySelector(".save").click();}});inp.addEventListener("input",()=>{const note=card.querySelector(".saved");const mine=myPreds[String(match.match_id)];const [h,a]=card.querySelectorAll("input");porraDraftSave(match.match_id,h.value.trim(),a.value.trim());note.textContent=mine?(Number(h.value)===mine.home_goals&&Number(a.value)===mine.away_goals?"✓ Pronóstico guardado":"✏️ Cambios sin guardar"):(h.value.trim()||a.value.trim()?"✏️ Borrador sin guardar":"");});});
  card.querySelector(".save").addEventListener("click",()=>saveCard(card,match));
 });
 const saveAll=document.getElementById("saveAll");
 saveAll.hidden=!(user&&upcoming.length);document.getElementById("fillRandom").hidden=!(user&&upcoming.length);
 paintCountdowns();
 loadRanking();
}
let porraMatches=[];
function paintProgress(list){
 porraMatches=list||porraMatches;
 const box=document.getElementById("porraProgress");if(!box)return;if(!porraMatches.length){box.hidden=true;return;}
 const done=porraMatches.filter(p=>myPreds[String(p.match_id)]).length;
 const next=porraMatches.filter(p=>!myPreds[String(p.match_id)]&&new Date(p.kickoff)>new Date()).sort((a,b)=>new Date(a.kickoff)-new Date(b.kickoff))[0];
 const when=next?new Date(next.kickoff).toLocaleString("es-ES",{timeZone:"Europe/Madrid",weekday:"short",hour:"2-digit",minute:"2-digit"}):"";
 box.hidden=false;
 const progressText=user
  ?(done===porraMatches.length?"✅ Has pronosticado los "+done+" partidos de la semana. ¡A esperar resultados!":"Llevas "+done+" de "+porraMatches.length+" pronósticos."+(next?" El próximo cierre sin pronóstico: "+next.home_team+" – "+next.away_team+" ("+when+" Madrid).":""))
  :"Hay "+porraMatches.length+" partidos esta semana. Inicia sesión y deja tus pronósticos antes del pitido inicial.";
 /* Solo se toca el texto si cambia: paintCountdowns corre cada 10 s y
    reasignar el mismo aria-live lo reanunciaba al lector de pantalla. */
 const progressEl=document.getElementById("porraProgressText");
 if(progressEl.textContent!==progressText)progressEl.textContent=progressText;
 const pct=porraMatches.length?Math.round(done/porraMatches.length*100):0;
 const bar=document.getElementById("porraProgressBar");bar.style.width=pct+"%";bar.setAttribute("aria-valuenow",String(pct));
}
/* Cuenta atrás al cierre y tarjetas que se bloquean solas al pitido:
   antes, con la página abierta, podías seguir editando un partido ya
   empezado y solo te enterabas por el error al guardar. */
function paintCountdowns(){
 const now=new Date();
 document.querySelectorAll(".match .when").forEach(span=>{
  const kickoff=new Date(span.dataset.kickoff),card=span.closest(".match");
  const msLeft=kickoff-now,mins=Math.ceil(msLeft/60000);
  if(msLeft<=0){
   span.textContent=span.dataset.when+" · 🔒 cerrado";
   card.classList.add("closed");
   card.querySelectorAll("input,.save").forEach(el=>el.disabled=true);
   const note=card.querySelector(".saved");
   if(note&&!note.textContent)note.textContent="🔒 Pronóstico cerrado: el partido ya empezó.";
  }else if(mins<60*24){
   const h=Math.floor(mins/60),m=mins%60;
   span.textContent=span.dataset.when+" · cierra en "+(h?h+" h ":"")+m+" min";
  }else{
   span.textContent=span.dataset.when;
  }
 });
 /* Al pitido, guardar-todos/rellenar y el progreso se ponen al dia
    sin recargar: antes quedaban visibles con todo ya cerrado y el
    proximo cierre podia ser un partido ya empezado. */
 const openCards=[...document.querySelectorAll(".match")].some(c=>c._match&&new Date(c._match.kickoff)>now);
 const saveAllBtn=document.getElementById("saveAll"),fillBtn=document.getElementById("fillRandom");
 if(saveAllBtn)saveAllBtn.hidden=!(user&&openCards);
 if(fillBtn)fillBtn.hidden=!(user&&openCards);
 if(porraMatches.length)paintProgress();
}
setInterval(paintCountdowns,10000);
/* Guardar todos los rellenos de una vez, en orden de cierre. */
let saveAllBusy=false;
document.getElementById("saveAll").addEventListener("click",async()=>{
 if(saveAllBusy)return;
 const btn=document.getElementById("saveAll"),status=document.getElementById("saveAllStatus");
 const cards=[...document.querySelectorAll(".match")].filter(c=>{
  if(!c._save||new Date(c._match.kickoff)<=new Date())return false;
  const [h,a]=c.querySelectorAll("input");
  if(![h,a].every(i=>/^\d{1,2}$/.test(i.value.trim())&&Number(i.value)<=15))return false;
  /* Solo nuevos o cambiados: reenviar los ya guardados gastaba RPC
     y podia marcar error en tarjetas que estaban bien. */
  const mine=myPreds[String(c._match.match_id)];
  return !mine||mine.home_goals!==Number(h.value)||mine.away_goals!==Number(a.value);
 });
 if(!cards.length){status.textContent="No hay pronósticos nuevos o cambiados por guardar.";return;}
 saveAllBusy=true;btn.disabled=true;btn.setAttribute("aria-busy","true");status.textContent="Guardando "+cards.length+" pronóstico"+(cards.length===1?"":"s")+"…";
 let ok=0;
 /* En paralelo de 4 en 4: guardar 20 en serie tardaba segundos. */
 for(let i=0;i<cards.length;i+=4){
  const results=await Promise.all(cards.slice(i,i+4).map(card=>card._save()));
  ok+=results.filter(Boolean).length;
 }
 saveAllBusy=false;btn.disabled=false;btn.removeAttribute("aria-busy");
 status.textContent=ok===cards.length?"✅ Guardados los "+ok+" pronósticos. ¡A esperar resultados!"
  :"⚠ Guardados "+ok+" de "+cards.length+". Revisa las tarjetas marcadas.";
});
document.getElementById("fillRandom").addEventListener("click",()=>{
 const scores=[[1,0],[2,1],[1,1],[2,0],[0,0],[0,1],[1,2],[3,1],[2,2],[0,2],[3,0],[1,3]];
 let filled=0;
 document.querySelectorAll(".match").forEach(card=>{
  if(!card._match||new Date(card._match.kickoff)<=new Date())return;
  const [h,a]=card.querySelectorAll("input");
  if(h.value.trim()!==""||a.value.trim()!=="")return;
  const [hg,ag]=scores[Math.floor(Math.random()*scores.length)];
  h.value=hg;a.value=ag;filled++;porraDraftSave(card._match.match_id,String(hg),String(ag));
  const note=card.querySelector(".saved");if(note)note.textContent="🎲 Rellenado al azar: revisa y guarda";
 });
 document.getElementById("saveAllStatus").textContent=filled?("🎲 Rellenados "+filled+" pronóstico"+(filled===1?"":"s")+" vacío"+(filled===1?"":"s")+". Revísalos y pulsa «Guardar todos»."):"No quedan tarjetas vacías por rellenar.";
});
let myUsername=window.__pcIdentidadUsername||"",lastRankingRows=null,rankingWeekLabel="esta semana";
window.addEventListener("pelota:identidad",e=>{myUsername=String(e.detail?.username||"");if(lastRankingRows)paintRanking(lastRankingRows);});
function paintRanking(data){
 const medals=["🥇","🥈","🥉"];
 const me=data.findIndex(r=>myUsername&&publicName(r.username)===myUsername);
 const sum=document.getElementById("myRankSummary");
 const myPos=me>=0?1+data.filter(r=>(Number(r.points)||0)>(Number(data[me].points)||0)).length:0;
 if(sum)sum.textContent=me>=0?("⭐ "+(rankingWeekLabel==="esta semana"?"Vas ":"Quedaste ")+myPos+"º con "+(Number(data[me].points)||0)+" puntos ("+(Number(data[me].exact)||0)+" exactos) "+rankingWeekLabel+"."):(user?"Aún no puntúas "+rankingWeekLabel+": deja tus pronósticos y a por el ranking.":"");
 let pos=0,prevPts=null;
 document.getElementById("ranking").innerHTML=data.map((r,i)=>{
  const name=publicName(r.username),you=myUsername&&name===myUsername;
  const pts=Number(r.points)||0;if(prevPts===null||pts!==prevPts){pos=i+1;prevPts=pts;}
  return `<div class="rank${you?" is-you":""}"><b class="pos">${medals[pos-1]||pos}</b><div class="rank-identity"><span class="rank-avatar" aria-hidden="true">${esc(r.avatar||"⚽")}</span><span class="rank-identity-meta"><b>${esc(name)}${you?'<span class="you-chip">TÚ</span>':""}</b><small>${Number(r.exact)||0} exactos · ${Number(r.played)||0} partidos</small></span></div><span class="pts">${Number(r.points)||0} pts</span></div>`;
 }).join("");
}
async function loadRanking(){
 const token=++rankingToken;
 /* Puntos calculados en servidor desde los resultados de porra_matches;
    el cliente ya no manda resultados. */
 const {data,error}=await db.rpc("porra_ranking",{p_week_start:weekStart()});
 if(token!==rankingToken)return;
 const box=document.getElementById("ranking");
 if(error){box.innerHTML='<p class="status">No se pudo cargar el ranking. <button type="button" class="save" id="rankingRetry" style="width:auto;padding:8px 14px">REINTENTAR</button></p>';document.getElementById("rankingRetry").addEventListener("click",loadRanking);return;}
 if(data&&data.length){rankingWeekLabel="esta semana";lastRankingRows=data;paintRanking(data);}
 else{
  /* Lunes sin puntos todavia: el ranking de la semana pasada con su
     etiqueta, en vez de un hueco vacio que parece que nadie juega. */
  const prev=new Date(weekStart()+"T12:00:00Z");prev.setUTCDate(prev.getUTCDate()-7);
  const {data:prevData}=await db.rpc("porra_ranking",{p_week_start:prev.toISOString().slice(0,10)});
  if(token!==rankingToken)return;
  if(prevData&&prevData.length){rankingWeekLabel="la semana pasada";lastRankingRows=prevData;paintRanking(prevData);return;}
  lastRankingRows=null;const sum=document.getElementById("myRankSummary");if(sum)sum.textContent="";box.innerHTML='<p class="status">Todavía nadie ha puntuado esta semana. Sé el primero.</p>';
 }
}
document.getElementById("sharePorra").addEventListener("click",async()=>{
 const url=location.origin+location.pathname;
 const me=lastRankingRows&&myUsername?lastRankingRows.findIndex(r=>publicName(r.username)===myUsername):-1;
 const myPos=me>=0?1+lastRankingRows.filter(r=>(Number(r.points)||0)>(Number(lastRankingRows[me].points)||0)).length:0;
 const text=me>=0
  ?"🎯 Voy "+myPos+"º con "+(Number(lastRankingRows[me].points)||0)+" puntos "+rankingWeekLabel+" en la Porra Semanal de Pelota Caliente. ¿Me superas en el ranking?"
  :"🎯 Te reto en la Porra Semanal de Pelota Caliente: resultado exacto 5 puntos, signo 3. ¿Me superas en el ranking?";
 try{
  if(navigator.share){await navigator.share({title:"Porra Semanal · Pelota Caliente",text,url});}
  else{await navigator.clipboard.writeText(text+" "+url);document.getElementById("shareStatus").textContent="✅ Reto copiado. Pégalo donde quieras.";}
 }catch(e){if(e?.name!=="AbortError")document.getElementById("shareStatus").textContent="Copia este enlace: "+url;}
});
/* Al volver a la pestaña o recuperar conexion, el ranking se pone
   al dia sin recargar. Los partidos NO se recargan: borraria
   pronosticos escritos y aun sin guardar. */
let rankingRefreshAt=0;
function refreshRankingSoon(){const now=Date.now();if(now-rankingRefreshAt<60000)return;rankingRefreshAt=now;loadRanking();}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")refreshRankingSoon();});
window.addEventListener("online",refreshRankingSoon);
function loadWithRetry(){load().catch(()=>{const s=document.getElementById("status");s.innerHTML='No se pudieron cargar los partidos. <button type="button" class="save" id="matchesRetry" style="width:auto;padding:8px 14px">REINTENTAR</button>';document.getElementById("matchesRetry").addEventListener("click",loadWithRetry);});}
/* Entrar o salir sin recargar: botones y pronósticos se refrescan. */
db.auth.onAuthStateChange(event=>{/* Al cerrar sesión el borrador local se borra: en un dispositivo
   compartido, quien entre después no debe ver ni poder guardar los
   pronósticos sin guardar de la cuenta anterior. El borrador anónimo
   se conserva al iniciar sesión (es de quien lo escribió). */
 if(event==="SIGNED_OUT"){try{localStorage.removeItem(PORRA_DRAFT_KEY)}catch(e){}}
 if(event==="SIGNED_IN"||event==="SIGNED_OUT")loadWithRetry();});
loadWithRetry();
});
