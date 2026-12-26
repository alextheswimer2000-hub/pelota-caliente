document.addEventListener("DOMContentLoaded",()=>{
const SUPABASE_URL="https://dhqyayfjthubyauxfndv.supabase.co";
const SUPABASE_KEY="sb_publishable_s1ArZIg0iegOt8P9fMtosQ_6mXC48ls";
const db=window.__pcSupabaseClient||(window.__pcSupabaseClient=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY));
const competitions={laliga:"LaLiga",premier:"Premier League",champions:"Champions League"};
let competition="laliga",session=null,team=null,marketRows=[],marketVisible=24,rosterRows=[],marketStats=[],marketValues=[],transferRows=[],comparePlayerIds=new Set(),competitionLoadToken=0,standingsLoadToken=0,fantasyRounds=[],fantasyMatchPoints=[],fantasySnapshots=[],teamSettingsNeedsSave=false;
const busyTransfers=new Set();
const $=id=>document.getElementById(id);
function money(v){return Number(v||0).toLocaleString("es-ES",{minimumFractionDigits:1,maximumFractionDigits:1})+" M€"}
function message(t){$("toast").textContent=t}
function node(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n}
function playerPhoto(p,cls="photo"){const img=node("img",cls);img.alt="Fotografía de "+p.name;img.loading="lazy";img.decoding="async";img.src=p.photo_url||"";img.onerror=()=>{img.removeAttribute("src");img.style.visibility="hidden"};return img}
function setAuthMessage(t){$("authMsg").textContent=t}
/* Registro Fantasy con la misma paridad que portada/Carrera: el correo
   de confirmacion vuelve a fantasy.html (antes sin emailRedirectTo el
   enlace dependia del Site URL de Supabase), hay reenvio y recuperacion
   de contrasena, y los errores de Auth se explican en espanol (antes
   "correo sin confirmar" caia en el mensaje generico de conexion). */
const FANTASY_AUTH_REDIRECT=location.origin+location.pathname;
const RESERVED_USERNAMES=new Set(["admin","administrador","administracion","soporte","pelotacaliente","pelotacalientees","cuentaoficial","pelotacalienteoficial","oficial","moderador","moderacion","staff","sistema","root","aficionado","manager","jugador"]);
const isReservedUsername=name=>RESERVED_USERNAMES.has(String(name||"").toLowerCase().replace(/[._-]/g,""));
let pendingConfirmationEmail="";
function fantasyAuthError(error){
 const m=String(error?.message||error||"").toLowerCase();
 if(/email not confirmed|not confirmed/.test(m))return "Tu correo aún no está confirmado. Abre el enlace que te enviamos (revisa Spam y Promociones) o pide otro con «Reenviar correo de confirmación».";
 if(/invalid login|invalid credentials/.test(m))return "Correo o contraseña no válidos. Revisa que no haya espacios al copiar y, si no recuerdas la clave, usa «He olvidado mi contraseña».";
 if(/already registered|already exists|already been registered/.test(m))return "Ese correo ya tiene cuenta: inicia sesión o recupera tu contraseña.";
 if(/rate limit|too many requests|over_email_send_rate_limit/.test(m))return "El servicio de correo ha alcanzado su límite temporal. Espera unos minutos antes de volver a intentarlo.";
 if(/unable to validate email|invalid email|email address.*invalid/.test(m))return "Ese correo no parece válido. Revisa que esté bien escrito (ejemplo: tu@correo.com).";
 if(/password/.test(m))return "La contraseña no es válida: al crear la cuenta usa al menos 8 caracteres.";
 if(/failed to fetch|network|load failed/.test(m))return "Sin conexión con el servicio de cuentas. Comprueba tu red e inténtalo de nuevo.";
 return "No se ha podido completar. Comprueba tu conexión e inténtalo de nuevo.";
}
let authBusy=false;async function authAction(kind){if(authBusy)return;const email=$("email").value.trim(),password=$("password").value;if(!email){setAuthMessage("Introduce tu correo electrónico.");return}if(kind!=="reset"&&password.length<(kind==="signup"?8:6)){setAuthMessage(kind==="signup"?"Al crear la cuenta, la contraseña debe tener al menos 8 caracteres.":"Introduce tu contraseña (al menos 6 caracteres).");return}authBusy=true;["login","signup","resetPassword","resendConfirmation"].forEach(id=>{const b=$(id);if(b)b.disabled=true});try{setAuthMessage("Un momento…");const username=document.getElementById("username")?.value.trim()||"";if(kind==="signup"&&!/^[A-Za-z0-9_.-]{3,24}$/.test(username)){setAuthMessage("Elige un nombre de usuario válido: 3 a 24 caracteres, letras, números, punto, guion o guion bajo, sin espacios.");return}if(kind==="signup"&&isReservedUsername(username)){setAuthMessage("Ese nombre de usuario está reservado para Pelota Caliente. Elige otro.");return}if(kind==="reset"){const{error}=await db.auth.resetPasswordForEmail(email,{redirectTo:FANTASY_AUTH_REDIRECT});if(error)throw error;setAuthMessage("Si el correo está registrado, recibirás un enlace para crear una contraseña nueva. Revisa también Spam y Promociones.");return}const result=kind==="signup"?await db.auth.signUp({email,password,options:{data:{username,display_name:username,avatar_choice:"⚽"},emailRedirectTo:FANTASY_AUTH_REDIRECT}}):await db.auth.signInWithPassword({email,password});if(result.error)throw result.error;if(kind==="signup"&&!result.data.session){pendingConfirmationEmail=email;$("resendConfirmation").hidden=false;setAuthMessage("Cuenta creada. Hemos solicitado el correo de confirmación para "+email+". Revisa también Spam y Promociones; cuando lo confirmes, vuelve aquí e inicia sesión.");return}setAuthMessage("¡Conectado!");}catch(error){if(/email not confirmed|not confirmed/i.test(String(error?.message||""))){pendingConfirmationEmail=email;$("resendConfirmation").hidden=false}setAuthMessage(fantasyAuthError(error));}finally{authBusy=false;["login","signup","resetPassword","resendConfirmation"].forEach(id=>{const b=$(id);if(b)b.disabled=false});}}
$("login").addEventListener("click",()=>authAction("login"));$("signup").addEventListener("click",()=>authAction("signup"));$("resetPassword").addEventListener("click",()=>authAction("reset"));
$("resendConfirmation").addEventListener("click",async()=>{const email=pendingConfirmationEmail||$("email").value.trim();if(!email){setAuthMessage("Escribe primero el correo con el que te has registrado.");return}const button=$("resendConfirmation");button.disabled=true;try{const{error}=await db.auth.resend({type:"signup",email,options:{emailRedirectTo:FANTASY_AUTH_REDIRECT}});if(error)throw error;pendingConfirmationEmail=email;setAuthMessage("Hemos solicitado otro correo de confirmación. Si no aparece, revisa Spam y espera antes de volver a solicitarlo.");}catch(error){setAuthMessage(fantasyAuthError(error));}finally{button.disabled=false}});
/* Enter en correo/contrasena entra, como en cualquier formulario. */
["email","password","username"].forEach(id=>$(id)?.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();authAction("login");}}));
$("createLeague").addEventListener("click",createLeague);$("joinLeague").addEventListener("click",joinLeague);$("joinPublicLeague").addEventListener("click",joinPublicLeague);
$("logout").addEventListener("click",async()=>{await db.auth.signOut();});
let lastAuthUserId="__none__";db.auth.onAuthStateChange((event,s)=>{const nextUserId=s?.user?.id||null;/* Renovar el token o la sesion inicial del mismo usuario no recarga equipo/mercado ni cancela guardados en vuelo. */if(nextUserId===lastAuthUserId&&(event==="TOKEN_REFRESHED"||event==="INITIAL_SESSION")){session=s;renderAuth();return}lastAuthUserId=nextUserId;competitionLoadToken++;standingsLoadToken++;session=s;renderAuth();if(s)setTimeout(()=>{if(session?.user?.id===nextUserId)loadCompetition()},0);else{team=null;marketRows=[];rosterRows=[];transferRows=[];marketValues=[];marketStats=[];fantasyRounds=[];fantasyMatchPoints=[];fantasySnapshots=[];teamSettingsNeedsSave=false;renderAll()}});
function renderAuth(){$("authPanel").classList.toggle("hide",!!session);$("accountPanel").classList.toggle("hide",!session);if(!window.PcCuenta?.identity)$("userEmail").textContent=session?"👤 "+([session.user.user_metadata?.username,session.user.user_metadata?.display_name].find(n=>/^[A-Za-z0-9_.-]{3,24}$/.test(String(n||"").trim()))||"Aficionado"):"";if(!session)setAuthMessage("")}
async function loadCompetition(){const requestToken=++competitionLoadToken;if(!session){renderAll();return}message("Cargando equipo y mercado…");const teamRes=await db.from("fantasy_teams").select("*").eq("user_id",session.user.id).eq("competition_slug",competition).maybeSingle();if(requestToken!==competitionLoadToken)return;if(teamRes.error){message("No se pudo cargar el equipo: "+teamRes.error.message);return}team=teamRes.data;if(!team){const created=await db.from("fantasy_teams").insert({user_id:session.user.id,competition_slug:competition,team_name:"Mi equipo",budget:130,total_points:0}).select().single();if(created.error){if(requestToken===competitionLoadToken)message("No se pudo crear tu equipo: "+created.error.message);return}if(requestToken!==competitionLoadToken)return;team=created.data}
const [marketRes,rosterRes,historyRes,marketValueRes]=await Promise.all([
db.from("market_listings").select("id,listed_price,market_day,status,player:players(id,name,position,club_name,photo_url,age,nationality,injured)").eq("competition_slug",competition).eq("status","available").order("created_at",{ascending:false}).limit(80),
db.from("team_players").select("id,purchase_price,player:players(id,name,position,club_name,photo_url,age,nationality,injured)").eq("team_id",team.id).order("joined_at",{ascending:true}),
db.from("fantasy_transfer_history").select("id,action,amount,created_at,player:players(name,position,club_name)").eq("team_id",team.id).order("created_at",{ascending:false}).limit(12),
db.from("fantasy_player_market_values").select("player_id,current_value,previous_value,daily_change,target_value,last_snapshot_day").eq("competition_slug",competition)
 ]);if(requestToken!==competitionLoadToken)return;if(marketRes.error){message("Error al consultar el mercado: "+marketRes.error.message);return}if(rosterRes.error){message("Error al cargar la plantilla: "+rosterRes.error.message);return}marketRows=marketRes.data||[];marketVisible=24;rosterRows=rosterRes.data||[];transferRows=historyRes.error?[]:(historyRes.data||[]);marketValues=marketValueRes.error?[]:(marketValueRes.data||[]);const marketPlayerIds=marketRows.map(row=>row.player?.id).filter(Boolean);if(marketPlayerIds.length){const statsRes=await db.from("player_season_stats").select("player_id,appearances,minutes,rating,goals,assists,yellow_cards,red_cards").eq("competition_slug",competition).in("player_id",marketPlayerIds);marketStats=statsRes.error?[]:(statsRes.data||[])}else marketStats=[];if(requestToken!==competitionLoadToken)return;const loadedTeamId=team.id,loadedCompetition=competition;await loadTeamSettings(loadedTeamId,loadedCompetition,requestToken);if(requestToken!==competitionLoadToken||team?.id!==loadedTeamId||competition!==loadedCompetition)return;renderAll();if(teamSettingsNeedsSave){teamSettingsNeedsSave=false;await saveTeamSettings();if(requestToken!==competitionLoadToken)return}message(marketRows.length?"Mercado actualizado.":"Aún no hay ofertas publicadas. Esperamos a la sincronización de futbolistas reales.");await loadFantasyScores();if(requestToken!==competitionLoadToken)return;await loadLeagues();}
async function loadFantasyScores(){
 const box=$("fantasyRoundBreakdown"),requestToken=competitionLoadToken,teamId=team?.id,competitionSlug=competition;
 if(!team){fantasyRounds=[];fantasyMatchPoints=[];fantasySnapshots=[];renderFantasyScores();return}
 const roundsPromise=db.from("fantasy_rounds").select("id,round_label,starts_at,ends_at,status").eq("competition_slug",competition).order("starts_at",{ascending:false,nullsFirst:false}).limit(40);
 const snapshotsPromise=db.from("fantasy_round_snapshots").select("round_id,formation,lineup_assignments,bench_assignments,captain_player_id,tactic_style,tactic_intensity,locked_at").eq("team_id",teamId);
 try{
  const [roundsRes,snapshotsRes]=await Promise.all([roundsPromise,snapshotsPromise]);
  if(requestToken!==competitionLoadToken||team?.id!==teamId||competition!==competitionSlug)return;
  if(roundsRes.error){box.replaceChildren(node("div","empty","No se pudieron cargar las jornadas: "+roundsRes.error.message));return}
  // Sin snapshots (p. ej. cliente anterior a la migracion) el desglose
  // se marca provisional; con snapshot manda la alineacion congelada.
  const loadedSnapshots=snapshotsRes.error?[]:(snapshotsRes.data||[]);
  const snapshotIds=loadedSnapshots.flatMap(snap=>[...Object.values(snap.lineup_assignments||{}),...Object.values(snap.bench_assignments||{})]).map(String);
  const playerIds=[...new Set([...rosterRows.filter(r=>r.player?.id).map(r=>String(r.player.id)),...snapshotIds])];
  const allPoints=[];
  if(playerIds.length){
   const pageSize=500;let from=0,hasMore=true;
   while(hasMore){
    const pointsRes=await db.from("player_match_points").select("player_id,match_provider_id,round_label,points,breakdown,is_final,player:players(id,name,position,club_name,photo_url)").eq("competition_slug",competition).in("player_id",playerIds).order("updated_at",{ascending:false}).range(from,from+pageSize-1);
    if(requestToken!==competitionLoadToken||team?.id!==teamId||competition!==competitionSlug)return;
    if(pointsRes.error){box.replaceChildren(node("div","empty","No se pudieron cargar las puntuaciones: "+pointsRes.error.message));return}
    const batch=pointsRes.data||[];allPoints.push(...batch);hasMore=batch.length===pageSize;from+=pageSize;
   }
  }
  if(requestToken!==competitionLoadToken||team?.id!==teamId||competition!==competitionSlug)return;
  fantasyRounds=roundsRes.data||[];fantasyMatchPoints=allPoints;fantasySnapshots=loadedSnapshots;renderFantasyScores();
 }catch(error){
  if(requestToken===competitionLoadToken&&team?.id===teamId&&competition===competitionSlug)box.replaceChildren(node("div","empty","No se pudieron cargar las puntuaciones. Comprueba tu conexión e inténtalo de nuevo."));
 }
}
function renderFantasyScores(){
 const select=$("fantasyRoundSelect"),box=$("fantasyRoundBreakdown"),totalEl=$("fantasyRoundTotal");
 if(!select||!box||!totalEl)return;
 const previous=select.value;select.replaceChildren();
 if(!fantasyRounds.length){const opt=node("option","","Aún no hay jornadas registradas");opt.value="";select.append(opt);select.disabled=true;totalEl.textContent="0,0 puntos";box.replaceChildren(node("div","empty","Las puntuaciones aparecerán cuando se sincronicen partidos finalizados."));return}
 select.disabled=false;
 fantasyRounds.forEach(round=>{const opt=node("option","",round.round_label+(round.status==="finished"?" · Finalizada":round.status==="live"?" · En directo":""));opt.value=round.id;select.append(opt)});
 const previousRound=fantasyRounds.find(r=>r.id===previous||r.round_label===previous);
 select.value=(previousRound||fantasyRounds.find(r=>r.status==="finished"||r.status==="live")||fantasyRounds[fantasyRounds.length-1]).id;
 const round=fantasyRounds.find(r=>r.id===select.value)||fantasyRounds[0];
 const snapshot=(fantasySnapshots||[]).find(snap=>snap.round_id===round.id)||null;
 const roundLabel=round.round_label;
 const pointsByPlayer=new Map(),playerInfo=new Map();
 rosterRows.filter(r=>r.player).forEach(r=>playerInfo.set(String(r.player.id),r.player));
 fantasyMatchPoints.forEach(point=>{
  if(point.player)playerInfo.set(String(point.player_id),point.player);
  if(point.round_label!==roundLabel)return;
  const key=String(point.player_id);
  if(!pointsByPlayer.has(key))pointsByPlayer.set(key,[]);
  pointsByPlayer.get(key).push(point);
 });
 const finalPoints=id=>(pointsByPlayer.get(String(id))||[]).filter(p=>p.is_final);
 const hasFinal=id=>finalPoints(id).length>0;
 const owned=new Set(rosterRows.filter(r=>r.player).map(r=>String(r.player.id)));
 // Fuente de la alineacion: snapshot congelado si existe; si la jornada
 // aun no ha empezado, el once actual como provisional; si ya paso sin
 // snapshot, no computo (igual que el total del servidor).
 const upcoming=round.starts_at&&new Date(round.starts_at).getTime()>Date.now();
 let starters=[],bench=[],captain="",style="balanced",intensity="normal",mode="none";
 if(snapshot){
  mode="snapshot";
  starters=Object.entries(snapshot.lineup_assignments||{}).sort((a,b)=>a[0].localeCompare(b[0])).map(([,v])=>String(v));
  bench=Object.entries(snapshot.bench_assignments||{}).sort((a,b)=>{
   const order=k=>{const m=/^bench-(\d+)$/.exec(k);return m?Number(m[1]):1000};
   return order(a[0])-order(b[0])||a[0].localeCompare(b[0]);
  }).map(([,v])=>String(v));
  captain=snapshot.captain_player_id?String(snapshot.captain_player_id):"";
  style=snapshot.tactic_style||"balanced";intensity=snapshot.tactic_intensity||"normal";
 }else if(upcoming){
  mode="provisional";
  starters=Object.values(lineupAssignments||{}).filter(Boolean).map(String);
  bench=rosterRows.filter(r=>r.player&&!starters.includes(String(r.player.id))).slice(0,7).map(r=>String(r.player.id));
  captain=captainId?String(captainId):"";style=tacticSettings.style||"balanced";intensity=tacticSettings.intensity||"normal";
 }
 starters=[...new Set(starters)];bench=[...new Set(bench)].filter(id=>!starters.includes(id));
 // Sustituciones automaticas (solo jornada finalizada, como el servidor):
 // titular sin puntos finales entra por suplente con puntos finales,
 // misma posicion primero y luego orden de banquillo.
 const subIn=new Map(),subOut=new Set();
 if(mode==="snapshot"&&round.status==="finished"){
  const missing=starters.filter(id=>!hasFinal(id));
  const eligible=bench.filter(id=>hasFinal(id));
  const used=new Set();
  const positionOf=id=>playerInfo.get(id)?.position||"";
  missing.forEach(outId=>{
   const inId=eligible.find(id=>!used.has(id)&&positionOf(id)===positionOf(outId));
   if(inId){used.add(inId);subIn.set(inId,outId);subOut.add(outId)}
  });
  missing.filter(id=>!subOut.has(id)).forEach(outId=>{
   const inId=eligible.find(id=>!used.has(id));
   if(inId){used.add(inId);subIn.set(inId,outId);subOut.add(outId)}
  });
 }
 const effective=new Set();
 if(mode!=="none"){
  starters.forEach(id=>{if(hasFinal(id))effective.add(id)});
  subIn.forEach((outId,inId)=>effective.add(inId));
 }
 const round2=value=>Math.sign(value)*Math.round(Math.abs(value)*100)/100;
 const tacticalFactorFor=player=>{
  let factor=1;
  if((style==="possession"&&player.position==="MED")||(style==="counter"&&player.position==="DEL")||(style==="pressing"&&["MED","DEL"].includes(player.position))||(style==="lowblock"&&["POR","DEF"].includes(player.position)))factor=style==="pressing"?1.03:1.05;
  factor*=intensity==="high"?1.02:intensity==="calm"?0.98:1;
  return factor;
 };
 const allIds=[...new Set([...starters,...bench,...[...pointsByPlayer.keys()].filter(id=>owned.has(id))])];
 const rows=allIds.map(id=>{
  const player=playerInfo.get(id)||{id,name:"Futbolista",position:"",club_name:""};
  const finals=finalPoints(id),all=pointsByPlayer.get(id)||[];
  const base=finals.reduce((sum,p)=>sum+Number(p.points||0),0);
  const isCaptain=effective.has(id)&&captain===id;
  const factor=tacticalFactorFor(player);
  // Mismo redondeo que el servidor: por partido, todo el factor junto.
  const adjusted=finals.reduce((sum,p)=>sum+round2(Number(p.points||0)*factor),0);
  const counted=effective.has(id)&&owned.has(id)
   ? finals.reduce((sum,p)=>sum+round2(Number(p.points||0)*factor*(isCaptain?1.5:1)),0)
   : 0;
  let role="NO COMPUTA";
  if(mode==="none")role="SIN ALINEACIÓN CONGELADA";
  else if(subIn.has(id))role="ENTRA POR SUSTITUCIÓN";
  else if(starters.includes(id))role=subOut.has(id)?"SUSTITUIDO":"TITULAR";
  else if(bench.includes(id))role="BANQUILLO";
  else role=mode==="snapshot"?"NO ESTABA EN EL ONCE CONGELADO":"FUERA DEL ONCE";
  if(effective.has(id)&&!owned.has(id))role+=" · VENDIDO, YA NO COMPUTA";
  return {id,player,base,isStarter:starters.includes(id),isCaptain,role,counted,
   tacticalBonus:adjusted-base,captainBonus:counted-adjusted,details:finals,provisional:all.filter(p=>!p.is_final)};
 }).filter(r=>r.details.length||r.provisional.length||starters.includes(r.id)||bench.includes(r.id));
 const total=rows.reduce((sum,r)=>sum+r.counted,0);
 totalEl.textContent=total.toLocaleString("es-ES",{minimumFractionDigits:1,maximumFractionDigits:2})+" puntos";
 box.replaceChildren();
 const note=node("div","empty",mode==="snapshot"
  ?"Alineación congelada al comenzar la jornada"+(snapshot.locked_at?" ("+new Date(snapshot.locked_at).toLocaleString("es-ES",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})+")":"")+". Solo cuentan puntos finales; cambiar tu once ahora no altera esta jornada."
  :mode==="provisional"
  ?"Jornada aún sin empezar: desglose provisional con tu once actual. Se congelará al comenzar."
  :"No hay alineación congelada para esta jornada, así que no sumó puntos a tu total.");
 box.append(note);
 if(!rows.length){box.append(node("div","empty","Todavía no hay puntuaciones publicadas para tus futbolistas en esta jornada."));return}
 rows.sort((a,b)=>b.counted-a.counted||b.base-a.base);
 rows.forEach(r=>{
  const card=node("div","round-score-player"),identity=node("div","round-score-identity");
  identity.append(playerPhoto(r.player,"round-score-photo"));
  const names=node("div","round-score-names");names.append(node("strong","",r.player.name),node("small","",r.player.position+" · "+(r.player.club_name||"Club sin datos")+" · "+r.role+(r.isCaptain?" · 🧢 CAPITÁN":"")));identity.append(names);
  const points=node("div","round-score-value");points.append(node("strong","",r.counted.toLocaleString("es-ES",{minimumFractionDigits:1,maximumFractionDigits:2})),node("small","",r.counted?"puntos":"no computa"));card.append(identity,points);
  const breakdown=r.details.flatMap(d=>Object.entries(d.breakdown||{}).filter(([k])=>k!=="total").map(([k,v])=>({key:k,value:Number(v)})));
  if(breakdown.length){const detail=node("small","round-score-detail",breakdown.map(x=>x.key.replaceAll("_"," ")+": "+(x.value>0?"+":"")+x.value).join(" · "));card.append(detail)}
  if(r.counted&&Math.abs(r.tacticalBonus)>.001){card.append(node("small","round-score-detail","Bonus táctico: "+(r.tacticalBonus>0?"+":"")+r.tacticalBonus.toLocaleString("es-ES",{maximumFractionDigits:2})+" puntos"))}
  if(r.isCaptain&&r.counted&&Math.abs(r.captainBonus)>.001){card.append(node("small","round-score-detail","Bonus de capitán: +"+r.captainBonus.toLocaleString("es-ES",{maximumFractionDigits:2})+" puntos"))}
  if(r.provisional.length){card.append(node("small","round-score-detail","Puntos aún no finales (no cuentan todavía): "+r.provisional.reduce((sum,p)=>sum+Number(p.points||0),0).toLocaleString("es-ES",{maximumFractionDigits:2})))}
  box.append(card);
 });
 const countedRows=rows.filter(r=>r.counted);
 const captainBonus=countedRows.reduce((sum,r)=>sum+r.captainBonus,0),tacticalBonus=countedRows.reduce((sum,r)=>sum+r.tacticalBonus,0);
 box.append(node("div","round-score-footer","Puntos base: "+(total-captainBonus-tacticalBonus).toLocaleString("es-ES",{maximumFractionDigits:2})+" · Táctica: "+(tacticalBonus>0?"+":"")+tacticalBonus.toLocaleString("es-ES",{maximumFractionDigits:2})+" · Capitán: +"+captainBonus.toLocaleString("es-ES",{maximumFractionDigits:2})));
}
$("refreshFantasyScores").addEventListener("click",loadFantasyScores);
$("fantasyRoundSelect").addEventListener("change",renderFantasyScores);
function pcRenderChecklist(){const el=$("pcFantasyChecklist");if(!el)return;const xi=Object.values(lineupAssignments||{}).filter(Boolean).length;const bench=Math.min(7,Math.max(0,rosterRows.length-xi));el.replaceChildren(...[[xi>=11,"Once",xi+"/11 titulares"],[!!captainId,"Capitán",captainId?"Elegido":"Sin elegir"],[xi>=11&&bench>=7,"Banquillo",bench+"/7 suplentes"]].map(([ok,t,d])=>{const c=document.createElement("div");c.className="pc-task"+(ok?" done":"");c.innerHTML="<b>"+(ok?"✓":"!")+"</b><span><strong>"+t+"</strong><small>"+d+"</small></span>";return c}));}
function renderAll(){pcRenderChecklist();const pcStart=$("pcStartPanel");if(pcStart)pcStart.classList.toggle("hide",!session||rosterRows.length>0);const pcSb=$("pcStartBudget");if(pcSb)pcSb.textContent=money(Number(team?.budget??130));const budget=Number(team?.budget??130),spent=rosterRows.reduce((s,r)=>s+Number(r.purchase_price||0),0);$("budget").textContent=money(budget);$("value").textContent=money(spent);$("count").textContent=rosterRows.length+" / 18";$("points").textContent=Number(team?.total_points||0).toLocaleString("es-ES");$("market-day").textContent=marketRows.length+" / 10";$("teamNameInput").value=team?.team_name||"";$("squadProgress").textContent=rosterRows.length+" de 18 futbolistas fichados · "+Math.max(0,18-rosterRows.length)+" huecos disponibles (11 titulares + 7 suplentes)";$("squadProgressBar").style.width=Math.min(100,rosterRows.length/18*100)+"%";renderMarket();renderPlayerCompare();renderTransferHistory();loadLineupAssignments();applyTactics();renderSquad();renderFantasyScores();$("dataNotice").textContent=marketRows.length?"Beta: fichas y fotografías reales cargadas desde la base de datos. Las jornadas y puntos individuales ya se sincronizan desde estadísticas de partidos finalizados. Los precios siguen siendo estimaciones internas.":"El mercado se abrirá al conectar una fuente de datos de la temporada actual. Las jornadas se mostrarán en cuanto haya partidos finalizados con estadísticas verificadas.";
}
function renderTransferHistory(){const box=$("transferHistoryList");if(!box)return;box.replaceChildren();if(!session){box.append(node("div","empty","Inicia sesión para consultar tus movimientos."));return}if(!transferRows.length){box.append(node("div","empty","Todavía no has realizado fichajes ni ventas. Tus movimientos aparecerán aquí automáticamente."));return}transferRows.forEach(row=>{const item=node("article","transfer-history-item");const identity=node("div","transfer-history-player");const name=node("strong","",row.player?.name||"Jugador");const meta=node("small","",[row.player?.position,row.player?.club_name].filter(Boolean).join(" · ")||"Ficha del futbolista");identity.append(name,meta);const details=node("div","transfer-history-details");const action=node("span","transfer-history-action "+(row.action==="buy"?"is-buy":"is-sell"),row.action==="buy"?"FICHAJE":"VENTA");const amount=node("strong","",(row.action==="buy"?"−":"+")+money(row.amount));const date=new Date(row.created_at);const when=node("small","",Number.isNaN(date.getTime())?"":date.toLocaleString("es-ES",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}));details.append(action,amount,when);item.append(identity,details);box.append(item)})}
$("refreshTransferHistory").addEventListener("click",loadCompetition);
function renderPlayerCompare(){const selected=$("compareSelected"),table=$("compareTable");if(!selected||!table)return;selected.replaceChildren();table.replaceChildren();const marketByPlayer=new Map(marketRows.map(r=>[String(r.player?.id),r]));const statsByPlayer=new Map(marketStats.map(s=>[String(s.player_id),s]));const rows=[...comparePlayerIds].map(id=>marketByPlayer.get(id)).filter(Boolean);if(!rows.length){selected.append(node("span","compare-empty","Aún no has seleccionado jugadores."));return}rows.forEach(row=>{const p=row.player,chip=node("span","compare-chip");chip.append(node("b","",p.name||"Jugador"),node("small","",p.position||""));const remove=node("button","","×");remove.type="button";remove.setAttribute("aria-label","Quitar "+(p.name||"jugador")+" del comparador");remove.addEventListener("click",()=>{comparePlayerIds.delete(String(p.id));renderPlayerCompare();renderMarket()});chip.append(remove);selected.append(chip)});if(rows.length<2)return;const metrics=[["Precio",r=>money(r.listed_price)],["Posición",r=>r.player.position||"—"],["Club",r=>r.player.club_name||"Sin confirmar"],["Partidos",r=>{const s=statsByPlayer.get(String(r.player.id));return s?.appearances??"—"}],["Minutos",r=>{const s=statsByPlayer.get(String(r.player.id));return s?.minutes??"—"}],["Goles",r=>{const s=statsByPlayer.get(String(r.player.id));return s?.goals??"—"}],["Asistencias",r=>{const s=statsByPlayer.get(String(r.player.id));return s?.assists??"—"}],["Valoración",r=>{const s=statsByPlayer.get(String(r.player.id));return s?.rating==null?"—":Number(s.rating).toFixed(2)}],["Estado",r=>r.player.injured===true?"Lesionado":r.player.injured===false?"Sin lesión registrada":"Sin dato"]];const t=node("table","compare-table");const head=node("tr","");head.append(node("th","","Dato"));rows.forEach(r=>head.append(node("th","",r.player.name||"Jugador")));const thead=node("thead","");thead.append(head);const tbody=node("tbody","");metrics.forEach(([label,get])=>{const tr=node("tr","");tr.append(node("th","",label));rows.forEach(r=>tr.append(node("td","",String(get(r)))));tbody.append(tr)});t.append(thead,tbody);table.append(t)}
$("clearPlayerCompare").addEventListener("click",()=>{comparePlayerIds.clear();renderPlayerCompare();renderMarket()});
function renderMarket(){const box=$("market");box.replaceChildren();const count=$("marketResultCount");if(!session){count.textContent="Inicia sesión para ver el mercado";box.append(node("div","empty","Inicia sesión para consultar el mercado."));return}if(!marketRows.length){count.textContent="0 jugadores disponibles";box.append(node("div","empty","El mercado está preparado, pero todavía no hay ofertas publicadas con datos verificados de la temporada actual."));return}const query=$("marketSearch").value.trim().toLocaleLowerCase("es-ES"),terms=query.split(/\s+/).filter(Boolean),position=$("positionFilter").value,sort=$("marketSort").value,statsByPlayer=new Map(marketStats.map(s=>[String(s.player_id),s])),valuesByPlayer=new Map(marketValues.map(v=>[String(v.player_id),v]));document.querySelectorAll("[data-market-position]").forEach(button=>{const active=button.dataset.marketPosition===position;button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active))});const formation=$("formationSelect")?.value||"4-4-2",groups=fantasyFormations[formation]||fantasyFormations["4-4-2"],required={POR:1,DEF:4,MED:4,DEL:2};groups.forEach(g=>required[g.position]=g.size);const ownedCounts={POR:0,DEF:0,MED:0,DEL:0};rosterRows.forEach(item=>{const pos=item.player?.position;if(pos&&ownedCounts[pos]!==undefined)ownedCounts[pos]++});const gaps=Object.keys(required).map(pos=>({position:pos,missing:Math.max(0,required[pos]-(ownedCounts[pos]||0))})).filter(x=>x.missing>0).sort((a,b)=>b.missing-a.missing);const topGap=gaps[0];const budget=Number(team?.budget||0);const scoreListing=row=>{const p=row.player||{},stats=statsByPlayer.get(String(p.id))||{};const need=topGap&&p.position===topGap.position?100:0;const rating=Number(stats.rating||0)*5,appearances=Math.min(10,Number(stats.appearances||0))*.5,production=Number(stats.goals||0)*1.5+Number(stats.assists||0)*1.2;const affordability=budget>0&&Number(row.listed_price)<=budget?8: -80;const injury=p.injured===true?-100:0;return need+rating+appearances+production+affordability+injury};let filtered=marketRows.filter(row=>{const p=row.player;if(!p)return false;const searchable=[p.name,p.club_name,p.position,p.nationality].filter(Boolean).join(" ").toLocaleLowerCase("es-ES").normalize("NFD").replace(/[\u0300-\u036f]/g,"");const tokens=terms.map(term=>term.normalize("NFD").replace(/[\u0300-\u036f]/g,""));return tokens.every(term=>searchable.includes(term))&&(!position||p.position===position)});const ownedIds=new Set(rosterRows.map(item=>String(item.player?.id)).filter(Boolean));const recommendationPool=filtered.filter(row=>!ownedIds.has(String(row.player?.id))&&row.player?.injured!==true);const recommended=[...recommendationPool].filter(row=>Number(row.listed_price)<=budget).sort((a,b)=>scoreListing(b)-scoreListing(a))[0]||[...recommendationPool].sort((a,b)=>scoreListing(b)-scoreListing(a))[0];if(sort==="featured")filtered.sort((a,b)=>scoreListing(b)-scoreListing(a));if(sort==="price-low")filtered.sort((a,b)=>Number(a.listed_price)-Number(b.listed_price));if(sort==="price-high")filtered.sort((a,b)=>Number(b.listed_price)-Number(a.listed_price));if(sort==="name")filtered.sort((a,b)=>(a.player?.name||"").localeCompare(b.player?.name||"","es"));count.textContent=filtered.length+" de "+marketRows.length+" jugadores";const priority=node("div","market-priority");if(rosterRows.length>=18){priority.append(node("strong","","Plantilla completa · 18/18"),node("span","","Once y banquillo llenos. Vende a alguien si quieres fichar a otro."))}else if(topGap){priority.append(node("strong","","Tu prioridad: "+topGap.position+" · faltan "+topGap.missing),node("span","","Recomendaciones calculadas según tu formación, huecos, muestra reciente, precio y estado de lesión."))}else if(rosterRows.length>=11){priority.append(node("strong","","Once cubierto · banquillo "+Math.max(0,rosterRows.length-11)+"/7"),node("span","","Ficha suplentes para cubrir lesiones y rotaciones: si un titular no juega, entra uno del banquillo."))}else{priority.append(node("strong","","Recomendaciones para tu equipo"),node("span","","Ordenadas por rendimiento reciente, precio y disponibilidad."))}if(recommended?.player){const pick=node("div","market-priority-pick");pick.append(node("b","","Primera opción"),node("span","",recommended.player.name+" · "+recommended.player.position+" · "+money(recommended.listed_price)));priority.append(pick)}box.append(priority);if(!filtered.length){box.append(node("div","empty","No hay futbolistas que coincidan. Prueba a cambiar la búsqueda o limpiar los filtros."));return}filtered.slice(0,marketVisible).forEach((row,index)=>{const p=row.player;if(!p)return;const initials=(p.name||"PC").split(/\s+/).map(x=>x[0]).slice(0,2).join("").toUpperCase();const card=node("article","player-card");const visual=node("div","player-card-visual");const fallback=node("div","portrait-fallback");fallback.textContent=initials;const photo=playerPhoto(p,"player-card-photo");photo.addEventListener("load",()=>{fallback.style.opacity="0"});photo.addEventListener("error",()=>{fallback.style.opacity="1"});const top=node("div","card-topline");top.append(node("span","card-position",p.position||"JUGADOR"),node("span","card-edition","PC · "+String(index+1).padStart(2,"0")));visual.append(fallback,photo,top);if(recommended&&String(recommended.id)===String(row.id))visual.append(node("div","market-recommendation-ribbon",topGap&&p.position===topGap.position?"PRIORIDAD PARA TU ONCE":"RECOMENDADO"));if(p.injured===true)visual.append(node("div","injury-ribbon","LESIONADO"));visual.append(node("span","card-series","Pelota Caliente · Player Series"),node("span","card-crest",initials));const info=node("div","player-card-info");const season=statsByPlayer.get(String(p.id));info.append(node("div","player-card-club",p.club_name||"Club por confirmar"),node("div","player-card-name",p.name||"Jugador"),node("div","player-card-meta",[p.nationality,p.age?p.age+" años":null].filter(Boolean).join(" · ")||"Ficha del futbolista"));if(season){const statsLine=node("div","player-season-stats");[["PJ",season.appearances],["G",season.goals],["A",season.assists],["VAL",season.rating]].forEach(([label,value])=>{if(value!==null&&value!==undefined){const chip=node("span","player-season-stat");chip.append(node("b","",label),node("small","",label==="VAL"?Number(value).toFixed(2):String(value)));statsLine.append(chip)}});if(statsLine.childElementCount)info.append(statsLine)}const footer=node("div","player-card-footer");const priceBlock=node("div","card-price-block");priceBlock.append(node("span","card-price-label","VALOR DE MERCADO"),node("strong","card-price",money(row.listed_price)));const valueInfo=valuesByPlayer.get(String(p.id));if(valueInfo){const delta=Number(valueInfo.daily_change||0),change=node("small","market-value-change "+(delta>0?"is-up":delta<0?"is-down":"is-flat"),(delta>0?"▲ +":delta<0?"▼ ":"=")+money(Math.abs(delta))+" hoy");priceBlock.append(change)}const details=node("button","details-btn","Ver ficha");details.type="button";details.addEventListener("click",()=>showPlayerDetails(p,row.listed_price));const sinPresupuesto=!!team&&Number(team.budget)<Number(row.listed_price);const btn=node("button","buy",rosterRows.length>=18?"PLANTILLA LLENA":sinPresupuesto?"SIN PRESUPUESTO":rosterRows.length>=11?"FICHAR SUPLENTE +":"FICHAR +");btn.type="button";btn.disabled=!team||rosterRows.length>=18||sinPresupuesto;if(sinPresupuesto)btn.title="Te faltan "+money(Number(row.listed_price)-Number(team.budget))+" de presupuesto";btn.addEventListener("click",()=>buyPlayer(row));const compareBtn=node("button","compare-add",comparePlayerIds.has(String(p.id))?"✓ Comparando":"⚖ Comparar");compareBtn.type="button";compareBtn.addEventListener("click",()=>{const id=String(p.id);if(comparePlayerIds.has(id))comparePlayerIds.delete(id);else if(comparePlayerIds.size<3)comparePlayerIds.add(id);else{message("Puedes comparar un máximo de 3 futbolistas.");return}renderPlayerCompare();renderMarket()});footer.append(priceBlock,details,compareBtn,btn);card.append(visual,info,footer);box.append(card)});if(filtered.length>marketVisible){const more=node("button","market-more","Mostrar más jugadores ("+(filtered.length-marketVisible)+" restantes)");more.type="button";more.addEventListener("click",()=>{marketVisible+=24;renderMarket()});box.append(more)}}
function showPlayerDetails(p,price){$("dialogPhoto").src=p.photo_url||"";$("dialogPhoto").style.visibility=p.photo_url?"visible":"hidden";$("dialogName").textContent=p.name||"Futbolista";$("dialogPosition").textContent=p.position||"POSICIÓN";$("dialogClub").textContent=p.club_name||"Club no disponible";const season=statsByPlayer.get(String(p.id));$("dialogMeta").textContent=[price!==undefined?"Precio de mercado: "+money(price):"En tu plantilla",p.age?p.age+" años":null,p.nationality?"Nacionalidad: "+p.nationality:null,p.injured===true?"Estado: lesionado":null,p.injured===false?"Estado: sin lesión registrada":null,season?"Muestra reciente: "+season.appearances+" PJ · "+season.minutes+" min · "+season.goals+" G · "+season.assists+" A · "+(season.rating?"Valoración "+Number(season.rating).toFixed(2):"sin valoración"):"Sin estadísticas de temporada disponibles"].filter(Boolean).join(" · ");$("playerDialog").showModal()}$("closePlayerDialog").addEventListener("click",()=> $("playerDialog").close());$("playerDialog").addEventListener("click",e=>{if(e.target.id==="playerDialog")$("playerDialog").close()});
const fantasyFormations={"4-4-2":[{id:"pitchForwards",position:"DEL",size:2,label:"Delanteros"},{id:"pitchMids",position:"MED",size:4,label:"Centrocampistas"},{id:"pitchDefenders",position:"DEF",size:4,label:"Defensas"},{id:"pitchKeeper",position:"POR",size:1,label:"Portero"}],"4-3-3":[{id:"pitchForwards",position:"DEL",size:3,label:"Delanteros"},{id:"pitchMids",position:"MED",size:3,label:"Centrocampistas"},{id:"pitchDefenders",position:"DEF",size:4,label:"Defensas"},{id:"pitchKeeper",position:"POR",size:1,label:"Portero"}],"3-5-2":[{id:"pitchForwards",position:"DEL",size:2,label:"Delanteros"},{id:"pitchMids",position:"MED",size:5,label:"Centrocampistas"},{id:"pitchDefenders",position:"DEF",size:3,label:"Defensas"},{id:"pitchKeeper",position:"POR",size:1,label:"Portero"}],"5-3-2":[{id:"pitchForwards",position:"DEL",size:2,label:"Delanteros"},{id:"pitchMids",position:"MED",size:3,label:"Centrocampistas"},{id:"pitchDefenders",position:"DEF",size:5,label:"Defensas"},{id:"pitchKeeper",position:"POR",size:1,label:"Portero"}],"4-2-3-1":[{id:"pitchForwards",position:"DEL",size:1,label:"Delantero"},{id:"pitchMids",position:"MED",size:5,label:"Centrocampistas"},{id:"pitchDefenders",position:"DEF",size:4,label:"Defensas"},{id:"pitchKeeper",position:"POR",size:1,label:"Portero"}]};
let lineupAssignments={},tacticSettings={style:"balanced",intensity:"normal"},captainId="";
function lineupStorageKey(){return "pc-fantasy-lineup-"+(team?.id||"guest")+"-"+competition}
function tacticsStorageKey(){return "pc-fantasy-tactics-"+(team?.id||"guest")+"-"+competition}
function captainStorageKey(){return "pc-fantasy-captain-"+(team?.id||"guest")+"-"+competition}
function formationStorageKey(){return "pc-fantasy-formation-"+(team?.id||"guest")+"-"+competition}
function loadLineupAssignments(){try{lineupAssignments=JSON.parse(localStorage.getItem(lineupStorageKey())||"{}");tacticSettings=JSON.parse(localStorage.getItem(tacticsStorageKey())||'{"style":"balanced","intensity":"normal"}');captainId=localStorage.getItem(captainStorageKey())||"";const savedFormation=localStorage.getItem(formationStorageKey());if(savedFormation&&$("formationSelect"))$("formationSelect").value=savedFormation}catch(e){lineupAssignments={};tacticSettings={style:"balanced",intensity:"normal"};captainId=""}}
function saveLineupAssignments(){try{localStorage.setItem(lineupStorageKey(),JSON.stringify(lineupAssignments))}catch(e){message("No se pudo guardar la alineación en este dispositivo.")}}
async function loadTeamSettings(expectedTeamId=team?.id,expectedCompetition=competition,expectedToken=competitionLoadToken){if(!expectedTeamId)return;const {data,error}=await db.from("fantasy_team_settings").select("formation,lineup_assignments,bench_assignments,captain_player_id,tactic_style,tactic_intensity").eq("team_id",expectedTeamId).maybeSingle();if(expectedToken!==competitionLoadToken||team?.id!==expectedTeamId||competition!==expectedCompetition)return;if(error){message("No se pudieron cargar los ajustes del equipo: "+error.message);return}let pendingLocal=false;try{pendingLocal=localStorage.getItem(teamSettingsPendingKey())==="1"}catch(e){}
if(pendingLocal){teamSettingsPendingSave=true;teamSettingsNeedsSave=true;message("Tu alineación guardada en este dispositivo aún no llegó a tu cuenta: se reintentará el guardado.");return}
if(!data){teamSettingsNeedsSave=!!(localStorage.getItem(lineupStorageKey())||localStorage.getItem(tacticsStorageKey())||localStorage.getItem(captainStorageKey()));return}try{localStorage.setItem(lineupStorageKey(),JSON.stringify(data.lineup_assignments||{}));localStorage.setItem(captainStorageKey(),data.captain_player_id||"");localStorage.setItem(tacticsStorageKey(),JSON.stringify({style:data.tactic_style||"balanced",intensity:data.tactic_intensity||"normal"}));localStorage.setItem(formationStorageKey(),data.formation||"4-4-2")}catch(e){message("Ajustes cargados, pero no se pudo guardar la copia local.")}}
let teamSettingsPendingSave=false,teamSettingsRetryAt=0;
function teamSettingsPendingKey(){return "pc-fantasy-pending-"+(team?.id||"guest")+"-"+competition}
function markTeamSettingsPending(v){teamSettingsPendingSave=v;try{if(v)localStorage.setItem(teamSettingsPendingKey(),"1");else localStorage.removeItem(teamSettingsPendingKey())}catch(e){}}
/* Guardados en serie con el estado capturado al pulsar: dos cambios
   rapidos ya no compiten en red (el viejo podia aterrizar despues y
   pisar al nuevo en servidor) y cambiar de competicion con un guardado
   en cola no mezcla alineaciones. El pendiente solo se limpia cuando
   aterriza el ultimo guardado de ese equipo. */
let teamSettingsSaveChain=Promise.resolve();
const teamSettingsSaveSeqByKey=new Map();
function saveTeamSettings(silent){
 if(!team||!session)return Promise.resolve();
 const captured={
  teamId:team.id,competitionSlug:competition,
  formation:$("formationSelect")?.value||"4-4-2",
  lineup:{...(lineupAssignments||{})},captainId:captainId?String(captainId):"",
  tactics:{style:tacticSettings.style||"balanced",intensity:tacticSettings.intensity||"normal"},
  rosterIds:rosterRows.filter(item=>item.player).map(item=>String(item.player.id))
 };
 const pendingKey="pc-fantasy-pending-"+captured.teamId+"-"+captured.competitionSlug;
 const seq=(teamSettingsSaveSeqByKey.get(pendingKey)||0)+1;
 teamSettingsSaveSeqByKey.set(pendingKey,seq);
 try{localStorage.setItem(pendingKey,"1");localStorage.setItem("pc-fantasy-formation-"+captured.teamId+"-"+captured.competitionSlug,captured.formation)}catch(e){}
 if(team?.id===captured.teamId&&competition===captured.competitionSlug)teamSettingsPendingSave=true;
 const run=()=>saveTeamSettingsNow(silent,captured,pendingKey,seq);
 teamSettingsSaveChain=teamSettingsSaveChain.then(run,run);
 return teamSettingsSaveChain;
}
async function saveTeamSettingsNow(silent,captured,pendingKey,seq){
 const savedTeamId=captured.teamId,competitionSlug=captured.competitionSlug;
 const pcStarters=new Set(Object.values(captured.lineup).filter(Boolean).map(String));
 const pcBench={};captured.rosterIds.filter(id=>!pcStarters.has(id)).slice(0,7).forEach((id,i)=>{pcBench["bench-"+i]=id});
 const pcOwned=new Set(captured.rosterIds);const pcLineup={};
 Object.entries(captured.lineup).forEach(([k,v])=>{if(v&&pcOwned.has(String(v)))pcLineup[k]=String(v)});
 const pcCaptain=captured.captainId&&Object.values(pcLineup).includes(captured.captainId)?captured.captainId:null;
 const payload={team_id:savedTeamId,formation:captured.formation,lineup_assignments:pcLineup,bench_assignments:pcBench,captain_player_id:pcCaptain,tactic_style:captured.tactics.style,tactic_intensity:captured.tactics.intensity};/* updated_at lo sella el servidor (trigger), el cliente ya no tiene grant sobre esa columna */
 let error=null;
 try{({error}=await db.from("fantasy_team_settings").upsert(payload,{onConflict:"team_id"}))}catch(e){error=e}
 const stillCurrent=team?.id===savedTeamId&&competition===competitionSlug;
 if(error){
  try{localStorage.setItem(pendingKey,"1")}catch(e){}
  if(stillCurrent){teamSettingsPendingSave=true;if(!silent)message("No se pudieron guardar alineación y tácticas en tu cuenta: se reintentará al recuperar la conexión. ("+(error.message||error)+")")}
  return;
 }
 if(teamSettingsSaveSeqByKey.get(pendingKey)===seq){
  try{localStorage.removeItem(pendingKey)}catch(e){}
  if(stillCurrent)teamSettingsPendingSave=false;
 }
 if(!stillCurrent)return;
 const refreshed=await db.from("fantasy_teams").select("total_points").eq("id",savedTeamId).single();
 if(team?.id!==savedTeamId||competition!==competitionSlug)return;
 if(!refreshed.error){team.total_points=refreshed.data.total_points;$("points").textContent=Number(team.total_points||0).toLocaleString("es-ES")}
 if(!silent&&teamSettingsSaveSeqByKey.get(pendingKey)===seq)message("Alineación, capitán y tácticas guardados en tu cuenta.");
}
function saveTactics(){tacticSettings={style:$("tacticStyle").value,intensity:$("tacticIntensity").value};try{localStorage.setItem(tacticsStorageKey(),JSON.stringify(tacticSettings))}catch(e){message("No se pudieron guardar las tácticas.")}renderTacticsSummary();saveTeamSettings()}
function renderTacticsSummary(){const names={balanced:"Plan equilibrado para adaptarte al partido.",possession:"Prioriza la posesión y la circulación del balón.",counter:"Busca recuperar y salir rápido al espacio.",pressing:"Presiona arriba para dificultar la salida rival.",lowblock:"Defiende en bloque bajo y protege los espacios."};const levels={calm:"Ritmo conservador",normal:"Intensidad normal",high:"Ritmo e intensidad altos"};const el=$("tacticsSummary");if(el)el.textContent=(names[tacticSettings.style]||names.balanced)+" "+(levels[tacticSettings.intensity]||levels.normal)}
function applyTactics(){if($("tacticStyle"))$("tacticStyle").value=tacticSettings.style||"balanced";if($("tacticIntensity"))$("tacticIntensity").value=tacticSettings.intensity||"normal";renderTacticsSummary()}
function assignLineupPlayer(key,playerId){const player=rosterRows.find(item=>item.player&&String(item.player.id)===String(playerId));if(!player){delete lineupAssignments[key];return}const position=key.split("-")[0];if(player.player.position!==position){message("Ese futbolista no corresponde a la posición "+position+".");return}Object.keys(lineupAssignments).forEach(k=>{if(String(lineupAssignments[k])===String(playerId))delete lineupAssignments[k]});lineupAssignments[key]=String(playerId);if(String(captainId)===String(playerId)){}else if(!Object.values(lineupAssignments).some(v=>String(v)===String(captainId)))captainId="";saveLineupAssignments();try{localStorage.setItem(captainStorageKey(),captainId)}catch(e){}saveTeamSettings();renderSquad()}
function saveCaptain(){captainId=$("captainSelect").value;try{localStorage.setItem(captainStorageKey(),captainId)}catch(e){message("No se pudo guardar el capitán en este dispositivo.")}saveTeamSettings();renderSquad();renderFantasyScores()}
function renderSquad(){const box=$("squad");box.replaceChildren();const formation=$("formationSelect")?.value||"4-4-2",groups=fantasyFormations[formation]||fantasyFormations["4-4-2"],pitchPlayers=new Set(),starterItems=[];let assignmentsCleaned=false;const validSlots=new Set(groups.flatMap(group=>Array.from({length:group.size},(_,i)=>group.position+"-"+i)));Object.keys(lineupAssignments).forEach(key=>{const playerId=String(lineupAssignments[key]);if(!validSlots.has(key)||!rosterRows.some(item=>item.player&&String(item.player.id)===playerId)){delete lineupAssignments[key];assignmentsCleaned=true}});if(captainId&&!Object.values(lineupAssignments).some(value=>String(value)===String(captainId))){captainId="";try{localStorage.removeItem(captainStorageKey())}catch(e){}assignmentsCleaned=true}if(assignmentsCleaned){saveLineupAssignments();saveTeamSettings()}groups.forEach(group=>{const row=$(group.id);row.replaceChildren();row.style.gridTemplateColumns="repeat("+group.size+",minmax(0,1fr))";const eligible=rosterRows.filter(item=>item.player&&item.player.position===group.position);for(let i=0;i<group.size;i++){const key=group.position+"-"+i,assignedId=lineupAssignments[key]||"",owned=eligible.find(item=>String(item.player.id)===String(assignedId)),spot=node("div","pitch-player"+(owned?" occupied":""));spot.dataset.slot=key;spot.addEventListener("dragover",e=>{e.preventDefault();spot.classList.add("drop-target")});spot.addEventListener("dragleave",()=>spot.classList.remove("drop-target"));spot.addEventListener("drop",e=>{e.preventDefault();spot.classList.remove("drop-target");const id=e.dataTransfer.getData("text/player-id");if(id)assignLineupPlayer(key,id)});const shirt=node("div","pitch-shirt");shirt.textContent=group.position;spot.append(shirt);const picker=node("select","pitch-player-select");picker.setAttribute("aria-label",group.label+" posición "+(i+1));const blank=node("option","","— Elegir —");blank.value="";picker.append(blank);eligible.forEach(item=>{const option=node("option","",item.player.name);option.value=String(item.player.id);option.selected=String(item.player.id)===String(assignedId);picker.append(option)});picker.addEventListener("change",()=>{if(picker.value)assignLineupPlayer(key,picker.value);else{delete lineupAssignments[key];if(String(captainId)===String(assignedId)){captainId="";localStorage.removeItem(captainStorageKey())}saveLineupAssignments();saveTeamSettings();renderSquad()}});if(owned){const mv=marketValues.find(v=>String(v.player_id)===String(owned.player.id));const val=Number(mv?.current_value||owned.purchase_price||0);spot.classList.add(val>=15?"tier-icon":val>=10?"tier-elite":val>=6?"tier-gold":val>=3?"tier-silver":"tier-bronze");spot.append(playerPhoto(owned.player,"pitch-photo"),node("span","pitch-player-name",owned.player.name),node("span","pitch-value",money(val)))}spot.append(picker,node("span","pitch-player-club",owned?(owned.player.club_name||"Sin club"):"Hueco libre"));if(owned){pitchPlayers.add(String(owned.player.id));starterItems.push({key,item:owned});if(String(captainId)===String(owned.player.id)){spot.classList.add("captain-player");spot.append(node("span","captain-ribbon","🧢 CAPITÁN"))}spot.title=owned.player.name+" · "+group.position}else spot.setAttribute("aria-label",group.label+" sin asignar");row.append(spot)}});if(!pitchPlayers.has(String(captainId)))captainId="";const captainSelect=$("captainSelect");if(captainSelect){captainSelect.replaceChildren();const empty=node("option","","Elegir capitán del once");empty.value="";captainSelect.append(empty);starterItems.forEach(({item})=>{const option=node("option","",item.player.name+" · "+item.player.position);option.value=String(item.player.id);option.selected=String(item.player.id)===String(captainId);captainSelect.append(option)})}const count=pitchPlayers.size,heading=$("pitchLineupCount");if(heading)heading.textContent=count+" / 11 titulares asignados";const benchBox=$("fantasyBenchPlayers");if(benchBox){benchBox.replaceChildren();const bench=rosterRows.filter(item=>item.player&&!pitchPlayers.has(String(item.player.id)));if(!bench.length)benchBox.append(node("span","bench-empty",rosterRows.length>=11?"Todos tus futbolistas están en el once: ficha suplentes en el mercado (hasta 18 en total).":"Aún no tienes suplentes: completa tu once y ficha hasta 7 más para el banquillo (18 en total)."));bench.forEach(item=>{const p=item.player,card=node("div","bench-player");card.draggable=true;card.append(playerPhoto(p,"bench-photo"),node("span","bench-player-name",p.name),node("small","bench-player-position",p.position));const compatible=starterItems.filter(s=>s.item.player.position===p.position);if(compatible.length){const swap=node("select","bench-sub-select");swap.setAttribute("aria-label","Sustituir a un titular por "+p.name);const prompt=node("option","","Cambiar por…");prompt.value="";swap.append(prompt);compatible.forEach(s=>{const op=node("option","",s.item.player.name);op.value=s.key;swap.append(op)});const sub=node("button","bench-sub-button","Hacer cambio");sub.type="button";sub.addEventListener("click",()=>{if(!swap.value){message("Elige primero qué titular quieres sustituir.");return}assignLineupPlayer(swap.value,p.id);message(p.name+" entra en el once.")});card.append(swap,sub)}card.addEventListener("dragstart",e=>{e.dataTransfer.setData("text/player-id",String(p.id));e.dataTransfer.effectAllowed="move";card.classList.add("dragging")});card.addEventListener("dragend",()=>card.classList.remove("dragging"));benchBox.append(card)})}if(!session){box.append(node("div","empty","Inicia sesión para crear tu equipo."));return}for(let i=0;i<18;i++){const owned=rosterRows[i],slot=node("div","slot"+(owned?" filled":""));if(owned&&owned.player){slot.append(playerPhoto(owned.player));const info=node("div","player-info");info.append(node("div","player-name",owned.player.name),node("div","player-meta",owned.player.position+" · "+(owned.player.club_name||"Club sin datos")+(pitchPlayers.has(String(owned.player.id))?" · TITULAR":" · SUPLENTE")+(String(captainId)===String(owned.player.id)?" · CAPITÁN":"")));const price=node("b","price","Compra: "+money(owned.purchase_price));const currentValue=marketValues.find(v=>String(v.player_id)===String(owned.player.id));const marketLabel=node("small","squad-market-value",currentValue?"Mercado: "+money(currentValue.current_value)+" · "+(Number(currentValue.daily_change)>0?"▲ +":Number(currentValue.daily_change)<0?"▼ ":"=")+money(Math.abs(Number(currentValue.daily_change||0)))+" hoy":"Valor de mercado pendiente");const sell=node("button","remove","Vender");sell.addEventListener("click",()=>sellPlayer(owned.player.id));slot.append(info,price,marketLabel,sell)}else slot.textContent=(i+1)+". "+(i<11?"Hueco libre":"Hueco de suplente libre");box.append(slot)}renderFantasyScores()}

async function loadLeagues(){
 const box=$("myLeagues"),standings=$("leagueStandings"),requestToken=competitionLoadToken,teamId=team?.id,competitionSlug=competition;
 standingsLoadToken++;
 standings.replaceChildren();
 if(!session||!team){box.replaceChildren(node("div","empty","Inicia sesión y selecciona una competición para gestionar tus ligas."));return}
 box.replaceChildren(node("div","empty","Cargando tus ligas…"));
 let data,error;
 try{
  /* RPC: invite_code solo de las ligas donde ya eres miembro; la
     columna ya no es legible en fantasy_leagues (la Liga Global
     exponia owner_id e invite_code a cualquier cuenta). */
  ({data,error}=await db.rpc("fantasy_my_leagues",{p_team_id:teamId}));
 }catch(loadError){
  if(requestToken===competitionLoadToken&&team?.id===teamId&&competition===competitionSlug)box.replaceChildren(node("div","empty","No se pudieron cargar tus ligas. Comprueba tu conexión e inténtalo de nuevo."));
  return;
 }
 if(requestToken!==competitionLoadToken||team?.id!==teamId||competition!==competitionSlug)return;
 if(error){box.replaceChildren(node("div","empty","No se pudieron cargar las ligas: "+error.message));return}
 box.replaceChildren();
 const leagues=(data||[]).filter(Boolean);
 if(!leagues.length){box.append(node("div","empty","Todavía no perteneces a ninguna liga privada de "+competitions[competition]+". ¡Crea la primera e invita a tus amigos!"));return}
 leagues.forEach(l=>{
  const row=node("div","league-row"),left=node("div","");
  left.append(node("strong","",l.name),node("div","league-code",l.is_public?"LIGA ABIERTA · TODA LA COMUNIDAD":"CÓDIGO: "+l.invite_code));
  const actions=node("div","league-actions"),view=node("button","buy","Clasificación");
  if(!l.is_public){
   const copy=node("button","remove","Copiar código");
   copy.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(l.invite_code);$("leagueMsg").textContent="Código copiado."}catch(e){$("leagueMsg").textContent="Código: "+l.invite_code}});
   const share=node("button","remove","Retar amigos");
   share.addEventListener("click",async()=>{const text="🃏 Te reto en mi liga privada de Pelota Caliente Fantasy («"+l.name+"»). Entra con el código "+l.invite_code;const url=location.origin+location.pathname;try{if(navigator.share)await navigator.share({title:"Pelota Caliente Fantasy",text,url});else{await navigator.clipboard.writeText(text+" "+url);$("leagueMsg").textContent="✅ Reto copiado. Pégalo donde quieras.";}}catch(e){if(e?.name!=="AbortError")$("leagueMsg").textContent="Código: "+l.invite_code;}});
   actions.append(copy,share);
  }
  view.addEventListener("click",()=>loadStandings(l.id,l.name));
  actions.append(view);row.append(left,actions);box.append(row);
 });
}
async function joinPublicLeague(){
 /* Mismo freno que crear/unirse a liga privada: sin esto se podía
    lanzar la Liga Global y una privada a la vez con doble toque. */
 if(leagueBusy)return;
 if(!session){$("publicLeagueStatus").textContent="Inicia sesión para entrar en la Liga Global.";return}
 if(!team){$("publicLeagueStatus").textContent="Estamos preparando tu equipo. Espera un momento.";return}
 leagueBusy=true;try{
 const requestToken=competitionLoadToken,teamId=team.id,competitionSlug=competition;
 const button=$("joinPublicLeague");
 button.disabled=true;
 button.textContent="CONECTANDO…";
 $("publicLeagueStatus").textContent="Buscando la Liga Global de "+competitions[competition]+"…";
 const {data,error}=await db.rpc("join_public_fantasy_league",{p_team_id:teamId});
 button.disabled=false;
 button.textContent="UNIRME A LA LIGA GLOBAL ↗";
 if(requestToken!==competitionLoadToken||team?.id!==teamId||competition!==competitionSlug)return;
 if(error){$("publicLeagueStatus").textContent="No se pudo completar la inscripción: "+error.message;return}
 $("publicLeagueStatus").textContent="¡Ya compites en "+(data.league_name||"la Liga Global")+"! Tu equipo está inscrito.";
 await loadLeagues();
 if(requestToken!==competitionLoadToken||team?.id!==teamId||competition!==competitionSlug)return;
 await loadStandings(data.league_id,data.league_name||"Liga Global");
 }finally{leagueBusy=false;}
}
let leagueBusy=false;
async function createLeague(){
 if(leagueBusy)return;
 if(!session){$("leagueMsg").textContent="Inicia sesión para crear una liga.";return}if(!team){$("leagueMsg").textContent="Selecciona una competición para crear tu liga.";return}
 const requestToken=competitionLoadToken,teamId=team.id,competitionSlug=competition;
 const name=$("leagueName").value.trim();
 if(name.length<3){$("leagueMsg").textContent="El nombre debe tener al menos 3 caracteres.";return}
 leagueBusy=true;$("createLeague").disabled=true;$("joinLeague").disabled=true;
 try{
 $("leagueMsg").textContent="Creando liga…";
 const {data,error}=await db.rpc("create_fantasy_league",{p_team_id:teamId,p_name:name,p_is_public:false});
 if(requestToken!==competitionLoadToken||team?.id!==teamId||competition!==competitionSlug)return;
 if(error){$("leagueMsg").textContent="No se pudo crear la liga. Comprueba tu conexión e inténtalo otra vez.";return}
 $("leagueName").value="";
 $("leagueMsg").textContent="¡Liga creada! Código de invitación: "+(data.invite_code||"");
 await loadLeagues();
 }finally{leagueBusy=false;$("createLeague").disabled=false;$("joinLeague").disabled=false;}
}
async function joinLeague(){
 if(leagueBusy)return;
 if(!session){$("leagueMsg").textContent="Inicia sesión para unirte a una liga.";return}if(!team){$("leagueMsg").textContent="Selecciona una competición para unirte a una liga.";return}
 const requestToken=competitionLoadToken,teamId=team.id,competitionSlug=competition;
 const code=$("inviteCode").value.trim().toUpperCase();
 if(!code){$("leagueMsg").textContent="Introduce un código de invitación.";return}
 leagueBusy=true;$("createLeague").disabled=true;$("joinLeague").disabled=true;
 try{
 $("leagueMsg").textContent="Comprobando invitación…";
 const {data,error}=await db.rpc("join_fantasy_league",{p_invite_code:code,p_team_id:teamId});
 if(requestToken!==competitionLoadToken||team?.id!==teamId||competition!==competitionSlug)return;
 if(error||data?.success===false){$("leagueMsg").textContent=data?.error||"No se pudo entrar: revisa el código de invitación e inténtalo otra vez.";return}
 $("inviteCode").value="";
 $("leagueMsg").textContent="¡Te has unido a "+(data.league_name||"la liga")+"!";
 await loadLeagues();
 }finally{leagueBusy=false;$("createLeague").disabled=false;$("joinLeague").disabled=false;}
}
async function loadStandings(leagueId,leagueName){
 const box=$("leagueStandings"),requestToken=competitionLoadToken,standingsRequest=++standingsLoadToken,teamId=team?.id,competitionSlug=competition;
 box.replaceChildren(node("div","empty","Cargando clasificación…"));
 try{
  const {data,error}=await db.rpc("get_fantasy_league_standings",{p_league_id:leagueId});
  if(requestToken!==competitionLoadToken||standingsRequest!==standingsLoadToken||team?.id!==teamId||competition!==competitionSlug)return;
  if(error){box.replaceChildren(node("div","empty","No se pudo cargar la clasificación: "+error.message));return}
  const title=node("h3","","Clasificación · "+leagueName);title.style.fontSize="14px";
  box.replaceChildren(title);
  if(!data?.length){box.append(node("div","empty","Esta liga todavía no tiene participantes."));return}
  const medals=["🥇","🥈","🥉"],myIndex=data.findIndex(entry=>teamId&&entry.team_id===teamId);
  if(myIndex>=0){const mine=Number(data[myIndex].total_points||0),leader=Number(data[0].total_points||0);
   box.append(node("p","standings-summary",myIndex===0?"👑 Vas primero de "+data.length+" equipos. ¡Defiende el liderato!":"Vas #"+(myIndex+1)+" de "+data.length+" equipos, a "+(leader-mine).toLocaleString("es-ES")+" puntos del líder."));}
  data.forEach((entry,index)=>{const you=index===myIndex;const row=node("div","rank-row"+(you?" is-you":""));const left=node("span","",(medals[index]||((index+1)+"."))+" "+entry.team_name);if(you)left.append(node("span","rank-you-chip","TU EQUIPO"));row.append(left,node("strong","",Number(entry.total_points||0).toLocaleString("es-ES")+" puntos"));box.append(row)});
 }catch(error){
  if(requestToken===competitionLoadToken&&standingsRequest===standingsLoadToken&&team?.id===teamId&&competition===competitionSlug)
   box.replaceChildren(node("div","empty","No se pudo cargar la clasificación. Comprueba tu conexión e inténtalo de nuevo."));
 }
}

async function verifyRosterMembership(teamId,playerId){
 const {data,error}=await db.from("team_players").select("id")
  .eq("team_id",teamId).eq("player_id",playerId).maybeSingle();
 if(error)throw error;
 return !!data;
}

async function pcPersistBench(){await saveTeamSettings(true)}
async function buyPlayer(row){
 if(!team||!row?.id)return;
 const teamId=team.id,playerId=row.player?.id||row.id,requestToken=competitionLoadToken,competitionSlug=competition,key="player:"+playerId;
 if(busyTransfers.has(key)||rosterRows.some(item=>String(item.player?.id)===String(playerId))){message("Este futbolista ya está en tu plantilla o su fichaje está en curso.");return}
 busyTransfers.add(key);message("Tramitando fichaje…");
 try{
  const {error}=await db.rpc("buy_market_player",{p_team_id:teamId,p_listing_id:row.id});
  if(requestToken!==competitionLoadToken||team?.id!==teamId||competition!==competitionSlug)return;
  if(error){
   try{
    const isOwned=await verifyRosterMembership(teamId,playerId);
    if(requestToken!==competitionLoadToken||team?.id!==teamId||competition!==competitionSlug)return;
    if(isOwned){message("¡Fichaje confirmado en el servidor! Actualizando tu equipo…");await loadCompetition();await pcPersistBench()}
    else message(error.message||"No se pudo completar el fichaje.");
   }catch(verifyError){message("El servidor devolvió un error y no se pudo comprobar el fichaje. No lo repitas todavía; recarga tu equipo cuando vuelva la conexión.");}
   return;
  }
  message(rosterRows.length>=11?"¡Suplente fichado! Ya está en tu banquillo.":"¡Fichaje realizado!");
  await loadCompetition();await pcPersistBench();
 }catch(error){
  if(requestToken!==competitionLoadToken||team?.id!==teamId||competition!==competitionSlug)return;
  try{
   const isOwned=await verifyRosterMembership(teamId,playerId);
   if(requestToken!==competitionLoadToken||team?.id!==teamId||competition!==competitionSlug)return;
   if(isOwned){
    message("¡Fichaje confirmado en el servidor! Actualizando tu equipo…");
    await loadCompetition();
   }else message("El fichaje no aparece en tu plantilla. Comprueba el mercado y el presupuesto antes de volver a intentarlo.");
  }catch(refreshError){message("No se pudo verificar el fichaje en el servidor. No repitas la operación todavía; recarga tu equipo cuando vuelva la conexión.");}
 }finally{busyTransfers.delete(key)}
}
async function sellPlayer(playerId){
 if(!team||!playerId||busyTransfers.has("sell:"+playerId))return;
 if(!confirm("¿Quieres vender a este futbolista? Recuperarás su precio de compra."))return;
 const teamId=team.id,requestToken=competitionLoadToken,competitionSlug=competition,key="sell:"+playerId;
 busyTransfers.add(key);message("Tramitando venta…");
 try{
  const {error}=await db.rpc("sell_fantasy_player",{p_team_id:teamId,p_player_id:playerId});
  if(requestToken!==competitionLoadToken||team?.id!==teamId||competition!==competitionSlug)return;
  if(error){
   try{
    const isOwned=await verifyRosterMembership(teamId,playerId);
    if(requestToken!==competitionLoadToken||team?.id!==teamId||competition!==competitionSlug)return;
    if(!isOwned){message("¡Venta confirmada en el servidor! Actualizando tu equipo…");await loadCompetition()}
    else message(error.message||"No se pudo completar la venta.");
   }catch(verifyError){message("El servidor devolvió un error y no se pudo comprobar la venta. No la repitas todavía; recarga tu equipo cuando vuelva la conexión.");}
   return;
  }
  message("Jugador vendido. Presupuesto actualizado.");
  await loadCompetition();await pcPersistBench();
 }catch(error){
  if(requestToken!==competitionLoadToken||team?.id!==teamId||competition!==competitionSlug)return;
  try{
   const isOwned=await verifyRosterMembership(teamId,playerId);
   if(requestToken!==competitionLoadToken||team?.id!==teamId||competition!==competitionSlug)return;
   if(!isOwned){
    message("¡Venta confirmada en el servidor! Actualizando tu equipo…");
    await loadCompetition();
   }else message("El jugador sigue en tu plantilla. Comprueba el presupuesto y el equipo antes de volver a intentarlo.");
  }catch(refreshError){message("No se pudo verificar la venta en el servidor. No repitas la operación todavía; recarga tu equipo cuando vuelva la conexión.");}
 }finally{busyTransfers.delete(key)}
}
$("formationSelect").addEventListener("change",()=>{renderSquad();const tag=$("formationSelect").value;const label=$("pitchFormationLabel");if(label)label.textContent="ESQUEMA "+tag;saveTeamSettings()});$("tacticStyle").addEventListener("change",saveTactics);$("tacticIntensity").addEventListener("change",saveTactics);$("captainSelect").addEventListener("change",saveCaptain);let marketSearchTimer=null;$("marketSearch").addEventListener("input",()=>{clearTimeout(marketSearchTimer);marketSearchTimer=setTimeout(()=>{marketVisible=24;renderMarket()},120)});$("positionFilter").addEventListener("change",()=>{marketVisible=24;renderMarket()});$("marketSort").addEventListener("change",()=>{marketVisible=24;renderMarket()});$("marketQuickFilters").addEventListener("click",e=>{const button=e.target.closest("[data-market-position]");if(!button)return;$("positionFilter").value=button.dataset.marketPosition;marketVisible=24;renderMarket()});$("clearMarketFilters").addEventListener("click",()=>{$("marketSearch").value="";$("positionFilter").value="";$("marketSort").value="featured";marketVisible=24;renderMarket();$("marketSearch").focus()});$("saveTeamName").addEventListener("click",async()=>{if(!team||$("saveTeamName").disabled)return;const name=$("teamNameInput").value.trim();if(name.length<3){message("El nombre debe tener al menos 3 caracteres.");return}$("saveTeamName").disabled=true;try{const {error}=await db.from("fantasy_teams").update({team_name:name}).eq("id",team.id);if(error){message("No se pudo guardar el nombre. Inténtalo otra vez.");return}team.team_name=name;message("Nombre de equipo actualizado.")}finally{$("saveTeamName").disabled=false;}});$("tabs").addEventListener("click",e=>{const b=e.target.closest("[data-league]");if(!b)return;competition=b.dataset.league;marketVisible=24;document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x===b));team=null;marketRows=[];rosterRows=[];renderAll();if(session)loadCompetition()});

// Equipo aleatorio y cuenta atrás: dentro del closure principal para compartir
// team, rosterRows, db, competition, message, money y loadCompetition.
async function pcRandomTeam(){
  if(!team){message("Inicia sesión primero.");return}
  if(rosterRows.length){message("El equipo aleatorio solo está disponible con la plantilla vacía.");return}
  const existingBtn=document.getElementById("pcRandomTeam");if(existingBtn&&existingBtn.disabled)return;
  if(!confirm("¿Crear una plantilla aleatoria de 18 (once 4-4-2 + 7 suplentes) dentro de tu presupuesto?"))return;
  const btn=document.getElementById("pcRandomTeam");if(btn)btn.disabled=true;
  const teamId=team.id,requestToken=competitionLoadToken,competitionSlug=competition;
  message("Creando tu equipo aleatorio…");
  try{
    const {data,error}=await db.rpc("fantasy_random_team",{p_team_id:teamId});
    /* Si cambiaste de sesión/competición en vuelo, no anunciar ni
       recargar sobre la pantalla nueva. */
    if(requestToken!==competitionLoadToken||team?.id!==teamId||competition!==competitionSlug)return;
    if(error){message("No se pudo crear el equipo aleatorio. Inténtalo otra vez en un rato.");return}
    message("¡Equipo creado! Once, banquillo de 7 y capitán listos por "+money(data?.total)+".");
    await loadCompetition();
    document.getElementById("squadPanel")?.scrollIntoView({behavior:"smooth"});
  }catch(e){message("No se pudo crear el equipo aleatorio. Revisa tu conexión e inténtalo otra vez.")}
  finally{if(btn)btn.disabled=false}
}
document.getElementById("pcRandomTeam")?.addEventListener("click",pcRandomTeam);
document.getElementById("pcScratchTeam")?.addEventListener("click",()=>document.getElementById("marketPanel")?.scrollIntoView({behavior:"smooth"}));
(function(){
  var banner=document.createElement("section");banner.className="pc-deadline";banner.setAttribute("role","timer");banner.setAttribute("aria-label","Cierre de la jornada Fantasy");
  banner.innerHTML="<span>⏰</span><div><b id=\"pcDeadlineTitle\">Cierre de jornada</b><br><small id=\"pcDeadlineSub\">Consultando la próxima jornada…</small></div>";
  var tabs=document.getElementById("tabs");if(tabs)tabs.after(banner);
  var target=null,label="",live=false,reloading=false,loadToken=0;
  async function load(){
    var token=++loadToken,comp=competition;
    try{
      var nowIso=new Date().toISOString();
      var res=await db.from("fantasy_rounds").select("round_label,starts_at,ends_at,status")
        .eq("competition_slug",comp)
        .or("starts_at.gt."+nowIso+",and(starts_at.lte."+nowIso+",ends_at.gte."+nowIso+")")
        .order("starts_at",{ascending:true}).limit(1);
      if(token!==loadToken)return;
      if(res.data&&res.data.length){
        target=new Date(res.data[0].starts_at);label=res.data[0].round_label||"Próxima jornada";
        live=target.getTime()<=Date.now();
      }else{target=null;label="";live=false;}
    }catch(e){if(token!==loadToken)return;target=null;live=false;}
    tick();
  }
  function tick(){
    var title=document.getElementById("pcDeadlineTitle"),sub=document.getElementById("pcDeadlineSub");
    if(!title)return;
    if(!target){title.textContent="Sin jornada próxima programada";sub.textContent="Tu once se congelará al comenzar la siguiente jornada.";banner.classList.remove("urgent");return;}
    var ms=target-Date.now();
    if(live||ms<=0){
      title.textContent="Jornada en curso";sub.textContent=label+" · alineación congelada en el snapshot.";
      banner.classList.remove("urgent");
      if(!reloading){reloading=true;setTimeout(function(){reloading=false;load();},60000);}
      return;
    }
    var d=Math.floor(ms/86400000),h=Math.floor(ms/3600000)%24,m=Math.floor(ms/60000)%60,sec=Math.floor(ms/1000)%60;
    title.textContent="Cierre en "+(d?d+"d ":"")+h+"h "+m+"m "+sec+"s";
    sub.textContent=label+" · deja tu once, capitán y banquillo listos antes del cierre.";
    banner.classList.toggle("urgent",ms<3600000);
  }
  load();setInterval(function(){if(document.visibilityState==="visible")tick();},1000);
  document.addEventListener("visibilitychange",function(){if(document.visibilityState==="visible")tick();});
   /* Guardado de alineacion/tacticas que fallo (sin red): al volver a
      la pestana o recuperar conexion se reintenta solo, con freno. */
   function retryTeamSettings(){if(!teamSettingsPendingSave||document.visibilityState!=="visible")return;const now=Date.now();if(now-teamSettingsRetryAt<15000)return;teamSettingsRetryAt=now;saveTeamSettings();}
   document.addEventListener("visibilitychange",retryTeamSettings);
   window.addEventListener("online",retryTeamSettings);
  document.getElementById("tabs")?.addEventListener("click",function(){setTimeout(load,300);});
})();
/* La carga inicial de sesión y equipo la gestiona onAuthStateChange(INITIAL_SESSION). Evitamos una segunda llamada a getSession() que duplicaba consultas y renderizados. */
});
