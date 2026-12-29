/* Modo Carrera: script principal extraido de modo-carrera.html
   (rendimiento: cacheable aparte; el HTML ya no arrastra ~257 KB de JS
   en cada visita ni en cada actualizacion de contenido). Se carga en el
   mismo punto que el inline original, despues de Supabase, la guarda y
   carrera-identidad.js, sin defer: el arranque no cambia. */
const SUPABASE_URL="https://dhqyayfjthubyauxfndv.supabase.co";
const SUPABASE_KEY="sb_publishable_s1ArZIg0iegOt8P9fMtosQ_6mXC48ls";
/* Cliente único compartido con portada, cuenta y el resto de juegos. Evita dos ciclos de refresh del mismo token en paralelo y conserva la sesión persistente. */
const db=window.__pcSupabaseClient||(window.__pcSupabaseClient=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storage:window.localStorage}}));
const $=id=>document.getElementById(id);
let session=null;
// Tokens para descartar respuestas antiguas cuando se solapan cargas.
let savesLoadToken=0,competitionsLoadToken=0,careerOpenToken=0,clubsLoadToken=0,previewLoadToken=0;
let careerCompetitions=[],selectedCompetition=null,selectedClub=null,selectedSeason=null,selectedPlayers=[],selectedRatings={},availableClubs=[],currentCareer=null;
let pendingCoachName="",createIntentConsumed=false,creatingCareer=false;
function authMessage(t){$("authMsg").textContent=t}
let pendingAuthEmail="",authBusy=false;
async function authAction(kind){
 if(authBusy)return;
 const email=$("email").value.trim(),password=$("password").value;
 if(!email){authMessage("Introduce tu correo electrónico.");return}
 if(kind!=="reset"&&password.length<(kind==="signup"?8:6)){authMessage(kind==="signup"?"Al crear la cuenta, la contraseña debe tener al menos 8 caracteres.":"Introduce tu contraseña (al menos 6 caracteres).");return}
 authBusy=true;["login","signup","resetPassword"].forEach(id=>{const b=$(id);if(b)b.disabled=true;});
 authMessage("Conectando…");
 try{
  if(kind==="signup"){
   const username=$("username").value.trim();
   if(!/^[A-Za-z0-9_.-]{3,24}$/.test(username)){authMessage("Elige un nombre de usuario válido: 3 a 24 caracteres, letras, números, punto, guion o guion bajo, sin espacios.");return}
   if(window.PcCuenta?.validateUsername&&!window.PcCuenta.validateUsername(username)){authMessage("Ese nombre de usuario está reservado para Pelota Caliente. Elige otro.");return}
   const {data,error}=await db.auth.signUp({email,password,options:{data:{username,display_name:username,avatar_choice:"⚽"},emailRedirectTo:location.origin+location.pathname}});
   if(error)throw error;
   if(!data.session){pendingAuthEmail=email;$("resendConfirmation").hidden=false;authMessage("Registro iniciado. Hemos solicitado el correo de confirmación. Revisa Recibidos, Spam y Promociones; después vuelve aquí e inicia sesión.");return}
  }else if(kind==="reset"){
   const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});
   if(error)throw error;
   authMessage("Si el correo está registrado, recibirás un enlace para restablecer la contraseña. Revisa también Spam y Promociones.");return;
  }else{
   const {error}=await db.auth.signInWithPassword({email,password});
   if(error)throw error;
  }
  authMessage("Sesión iniciada.");
 }catch(error){
  const message=String(error.message||"").toLowerCase();
  authMessage(message.includes("rate limit")?"El servicio de correo está temporalmente limitado. Espera un poco antes de solicitar otro mensaje.":message.includes("invalid login")?"Correo o contraseña no válidos.":message.includes("already registered")||message.includes("already exists")?"Ese correo ya tiene cuenta: inicia sesión.":"No se ha podido completar la solicitud. Comprueba tu conexión e inténtalo de nuevo.");
 }finally{authBusy=false;["login","signup","resetPassword"].forEach(id=>{const b=$(id);if(b)b.disabled=false;});}
}
$("login").addEventListener("click",()=>authAction("login"));
$("signup").addEventListener("click",()=>authAction("signup"));
$("resetPassword").addEventListener("click",()=>authAction("reset"));
$("resendConfirmation").addEventListener("click",async()=>{
 if(!pendingAuthEmail){pendingAuthEmail=$("email").value.trim()}
 if(!pendingAuthEmail){authMessage("Escribe primero el correo con el que te has registrado.");return}
 const button=$("resendConfirmation");button.disabled=true;
 try{
  const {error}=await db.auth.resend({type:"signup",email:pendingAuthEmail,options:{emailRedirectTo:location.origin+location.pathname}});
  if(error)throw error;
  authMessage("Hemos solicitado otro correo de confirmación. Si no llega, revisa Spam y espera antes de volver a intentarlo.");
 }catch(error){authMessage(error.message||"No se ha podido reenviar el correo.")}
 finally{button.disabled=false}
});
$("logout").addEventListener("click",async()=>{await db.auth.signOut()});
db.auth.getSession().then(({data})=>{if(data?.session&&!session){session=data.session;renderAuth();loadSaves();loadCompetitions();}});
db.auth.onAuthStateChange((_event,s)=>{session=s;savesLoadToken++;competitionsLoadToken++;careerOpenToken++;clubsLoadToken++;previewLoadToken++;renderAuth();if(s)setTimeout(()=>{if(session?.user?.id===s.user.id){loadSaves();loadCompetitions()}},0);else{clearSaveIdentity();$("saveList").innerHTML='<div class="empty">Inicia sesión para ver y crear tus carreras.</div>';$("careerCompetition").disabled=true;$("careerClub").disabled=true;$("clubPreview").textContent="Inicia sesión para consultar las plantillas.";currentCareer=null;$("careerWorkspace").classList.add("hidden")}});
const CAREER_IMPORT_ADMIN_ID="6f0c1874-27b5-4634-96aa-cb9006778b31";
function renderAuth(){
 $("authPanel").classList.toggle("hidden",!!session);
 $("accountPanel").classList.toggle("hidden",!session);
 if(window.PcCuenta?.identity){}else if(session){$("userLabel").textContent="👤 "+([session.user.user_metadata?.username,session.user.user_metadata?.display_name].find(n=>/^[A-Za-z0-9_.-]{3,24}$/.test(String(n||"").trim()))||"Aficionado");}else{$("userLabel").textContent="👤 Sin iniciar sesión";}
 $("careerImportAdmin").classList.toggle("hidden",session?.user?.id!==CAREER_IMPORT_ADMIN_ID);
}
$("careerImportRun").addEventListener("click",async()=>{
 const button=$("careerImportRun"),status=$("careerImportStatus");
 if(!session?.access_token||session.user.id!==CAREER_IMPORT_ADMIN_ID){status.textContent="No tienes permisos para importar.";return;}
 const competition_slug=$("careerImportCompetition").value,season=Number($("careerImportSeason").value);
 if(!Number.isInteger(season)||season<2020||season>2100){status.textContent="Introduce un año de temporada válido.";return;}
 button.disabled=true;button.textContent="IMPORTANDO…";status.textContent="Conectando con API-Football y preparando la importación. No cierres esta pantalla.";
 try{
  const {data,error}=await db.functions.invoke("career-import-api-football",{body:{competition_slug,season}});
  if(error)throw error;
  if(!data?.imported)throw new Error(data?.error||"La API no ha confirmado la importación.");
  status.textContent="IMPORTACIÓN COMPLETADA · "+data.clubs_imported+" clubes · "+data.players_imported+" jugadores · Temporada "+data.season+(data.warnings?.length?" · Avisos: "+data.warnings.length:"");
 }catch(error){status.textContent="NO SE HA PODIDO IMPORTAR: "+(error.message||"Error de conexión");}
 finally{button.disabled=false;button.textContent="IMPORTAR CLUBES Y PLANTILLAS";}
});

function clearSaveIdentity(){
 const cont=$("pcContinueIdentity"),load=$("pcLoadIdentity"),loadSub=$("pcLoadSub");
 if(cont){cont.innerHTML="";cont.hidden=true;}
 if(load){load.innerHTML="";load.hidden=true;}
 if(loadSub)loadSub.textContent="Todas tus carreras guardadas";
}
async function loadSaves(){
 if(!session)return;
 const requestToken=++savesLoadToken,userId=session.user.id;
 $("saveList").innerHTML='<div class="empty">Cargando tus partidas…</div>';
 /* Identidad de cada partida: club elegido al crearla
    (settings.starting_club_id) -> escudo y equipacion en Continuar,
    Cargar y la lista de guardadas. Solo se pide ese campo del JSON;
    si la consulta fallara, se reintenta sin el para no perder la lista. */
 let {data,error}=await loadAllRows(()=>db.from("career_saves").select("id,save_name,mode,start_season,current_season,game_date,status,difficulty,updated_at,starting_club_id:settings->>starting_club_id").eq("user_id",userId).order("updated_at",{ascending:false}).order("id",{ascending:false}));
 if(error){
  ({data,error}=await loadAllRows(()=>db.from("career_saves").select("id,save_name,mode,start_season,current_season,game_date,status,difficulty,updated_at").eq("user_id",userId).order("updated_at",{ascending:false}).order("id",{ascending:false})));
 }
 if(requestToken!==savesLoadToken||session?.user?.id!==userId)return;
 if(error){clearSaveIdentity();$("saveList").innerHTML='<div class="empty">No se pudieron cargar las partidas: '+escapeHtml(error.message)+'</div>';return}
 $("saveCount").textContent=(data||[]).length;
 $("saveList").replaceChildren();
 if(!data?.length){clearSaveIdentity();$("saveList").innerHTML='<div class="empty">Todavía no tienes carreras guardadas. Crea tu primera partida para empezar.</div>';const subEmpty=$("pcContinueSub");if(subEmpty)subEmpty.textContent="Sin partida guardada: crea la primera";return}
 const saveClubIds=[...new Set(data.map(s=>s.starting_club_id).filter(Boolean))];
 const saveClubs=new Map();
 if(saveClubIds.length){
  try{
   const {data:clubRows}=await db.from("career_clubs").select("id,name,short_name,logo_url").in("id",saveClubIds);
   (clubRows||[]).forEach(row=>saveClubs.set(row.id,row));
  }catch(_){/* sin catalogo: iniciales + equipacion generica */}
  if(requestToken!==savesLoadToken||session?.user?.id!==userId)return;
 }
 /* Sin club verificable (partida antigua) no se inventa un club: la
    identidad sale del nombre de la partida, iniciales + equipacion. */
 const clubForSave=s=>saveClubs.get(s.starting_club_id)||{club_name:s.save_name,short_name:s.save_name};
 const clubNameForSave=s=>{const club=saveClubs.get(s.starting_club_id);return club?(club.name||club.club_name||""):"";};
 const identityHtml=s=>{const club=clubForSave(s);return '<span class="pc-save-crest">'+pcCrestMarkup(club)+'</span><span class="pc-save-kit">'+pcKitSvg(club,"home")+'</span><span class="pc-save-kit">'+pcKitSvg(club,"away")+'</span>';};
 const latestClubName=clubNameForSave(data[0]);
 const continueSub=$("pcContinueSub");if(continueSub)continueSub.textContent=(latestClubName?latestClubName+" · ":"")+data[0].save_name+" · Temporada "+data[0].current_season;
 const continueIdentity=$("pcContinueIdentity");if(continueIdentity){continueIdentity.innerHTML=identityHtml(data[0]);continueIdentity.hidden=false;}
 const loadSub=$("pcLoadSub");if(loadSub)loadSub.textContent=data.length+(data.length===1?" carrera guardada":" carreras guardadas")+(latestClubName?" · última: "+latestClubName:"");
 const loadIdentity=$("pcLoadIdentity");if(loadIdentity){loadIdentity.innerHTML=identityHtml(data[0]);loadIdentity.hidden=false;}
 data.forEach(s=>{
  const row=document.createElement("article");row.className="save-row";
  const identity=document.createElement("span");identity.className="pc-save-identity";identity.setAttribute("aria-hidden","true");identity.innerHTML=identityHtml(s);
  const left=document.createElement("div");
  const name=document.createElement("strong");name.textContent=s.save_name;
  const meta=document.createElement("small");const saveClubName=clubNameForSave(s);meta.textContent=(saveClubName?saveClubName+" · ":"")+(s.mode==="manager"?"Modo Manager":"Modo Jugador")+" · Temporada "+s.current_season+" · "+s.difficulty;
  left.append(name,meta);
  const right=document.createElement("div");right.style.textAlign="right";
  const status=document.createElement("div");status.className="save-status";status.textContent=s.status==="active"?"PARTIDA GUARDADA":"ARCHIVADA";
  const date=document.createElement("small");date.textContent=new Date(s.updated_at).toLocaleDateString("es-ES");
  const open=document.createElement("button");open.className="btn secondary pc-save-open";open.textContent="ABRIR DESPACHO";open.style.marginTop="6px";open.addEventListener("click",()=>openCareer(s.id));
  right.append(status,date,open);row.append(identity,left,right);$("saveList").append(row);
 });
}
function escapeHtml(value){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
// Color de carta segun media (identidad propia): mismos umbrales en hub,
// plantilla, mercado, once tactico y ficha. Sin media verificada no se
// pinta tier: no se inventa una valoracion que no existe.
function pcCardTier(overall){const o=Number(overall);if(!Number.isFinite(o)||o<=0)return "";return o>=90?"pc-tier-icon":o>=85?"pc-tier-elite":o>=75?"pc-tier-gold":o>=65?"pc-tier-silver":"pc-tier-bronze"}
function pcCardTierLabel(overall){const tier=pcCardTier(overall);return {"pc-tier-icon":"ICONO 90+","pc-tier-elite":"ELITE 85+","pc-tier-gold":"ORO 75+","pc-tier-silver":"PLATA 65+","pc-tier-bronze":"BRONCE"}[tier]||""}
async function loadCompetitions(){
 const requestToken=++competitionsLoadToken,userId=session?.user?.id;
 if(!userId)return;
 $("careerCompetition").disabled=true;$("careerClub").disabled=true;
 $("careerCompetition").replaceChildren(new Option("Cargando competiciones…",""));
 const [competitionResult,linksResult]=await Promise.all([
  loadAllRows(()=>db.from("career_competitions").select("slug,name,country_code,tier,competition_type,active").order("tier",{ascending:true}).order("name",{ascending:true}).order("slug",{ascending:true})),
  loadAllRows(()=>db.from("career_club_competitions").select("season,competition_slug,club_id").order("season",{ascending:false}).order("competition_slug",{ascending:true}).order("club_id",{ascending:true}))
 ]);
 if(requestToken!==competitionsLoadToken||session?.user?.id!==userId)return;
 const {data,error}=competitionResult,{data:links, error:linksError}=linksResult;
 if(error||linksError){
  $("careerCompetition").replaceChildren(new Option("Error al cargar competiciones",""));
  $("catalogMsg").textContent="No se pudo comprobar el estado de las plantillas. Inténtalo de nuevo.";
  return;
 }
 careerCompetitions=data||[];
 const latestSeasonBySlug=new Map(),clubCountBySlug=new Map();
 (links||[]).forEach(link=>{
  if(!latestSeasonBySlug.has(link.competition_slug))latestSeasonBySlug.set(link.competition_slug,link.season);
  if(latestSeasonBySlug.get(link.competition_slug)===link.season){
   const ids=clubCountBySlug.get(link.competition_slug)||new Set();
   ids.add(link.club_id);clubCountBySlug.set(link.competition_slug,ids);
  }
 });
 const countryNames={ESP:"🇪🇸 España",ARG:"🇦🇷 Argentina",BRA:"🇧🇷 Brasil",ENG:"🏴 Inglaterra",FRA:"🇫🇷 Francia",GER:"🇩🇪 Alemania",ITA:"🇮🇹 Italia",NED:"🇳🇱 Países Bajos",POR:"🇵🇹 Portugal","INT-2":"🌍 Competiciones continentales",CONMEBOL:"🌎 Sudamérica"};
 const countryOrder=["ESP","ARG","BRA","ENG","FRA","GER","ITA","POR","NED","INT-2","CONMEBOL"];
 const grouped=new Map();
 careerCompetitions.forEach(comp=>{
  const key=comp.competition_type==="continental"?(comp.country_code==="INT-2"?"INT-2":comp.country_code):comp.country_code;
  const group=grouped.get(key)||[];group.push(comp);grouped.set(key,group);
 });
 const select=$("careerCompetition");select.replaceChildren(new Option("Selecciona una competición",""));
 [...grouped.keys()].sort((a,b)=>{
  const ai=countryOrder.indexOf(a),bi=countryOrder.indexOf(b);
  return (ai<0?99:ai)-(bi<0?99:bi)||String(a).localeCompare(String(b));
 }).forEach(key=>{
  const group=document.createElement("optgroup");group.label=countryNames[key]||key;
  grouped.get(key).sort((a,b)=>Number(a.tier||99)-Number(b.tier||99)||a.name.localeCompare(b.name,"es")).forEach(comp=>{
   const count=clubCountBySlug.get(comp.slug)?.size||0,ready=!!comp.active&&count>=2;
   const suffix=ready?" · "+count+" clubes": " · plantillas pendientes";
   const option=new Option(comp.name+suffix,comp.slug);option.disabled=!ready;group.append(option);
  });
  select.append(group);
 });
 select.disabled=!careerCompetitions.some(comp=>comp.active&&(clubCountBySlug.get(comp.slug)?.size||0)>=2);
 $("careerClub").replaceChildren(new Option("Primero selecciona una competición",""));
 const pending=careerCompetitions.filter(comp=>comp.active&&(clubCountBySlug.get(comp.slug)?.size||0)<2);
 $("catalogMsg").textContent=pending.length?"Catálogo ordenado por país. Las ligas sin al menos dos clubes importados aparecen bloqueadas hasta completar sus plantillas ("+pending.map(x=>x.name).join(", ")+").":"Competiciones y plantillas listas para iniciar.";
 consumeCreateGameIntent();
}
/* Eleccion hecha en crear-partida.html (entrenador, liga y club): se
   consume una sola vez y se crea la partida con el mismo flujo de
   siempre, sin duplicar la creacion del universo en la pagina nueva. */
async function consumeCreateGameIntent(){
 if(createIntentConsumed||!session)return;
 let intent=null;
 try{intent=JSON.parse(sessionStorage.getItem("pc-crear-partida-pendiente")||"null")}catch(_){}
 if(!intent)return;
 createIntentConsumed=true;
 try{sessionStorage.removeItem("pc-crear-partida-pendiente")}catch(_){}
 const coach=String(intent.coachName||"").trim().slice(0,48);
 const fresh=Date.now()-Number(intent.createdAt||0)<30*60*1000;
 const fail=message=>{$("saveMsg").textContent=message;document.getElementById("nueva-carrera")?.scrollIntoView({behavior:"smooth",block:"start"})};
 if(!fresh||coach.length<2||!careerCompetitions.some(c=>c.slug===intent.competitionSlug)){
  fail("Tu elección de partida ha caducado o ya no está disponible. Elige liga y club aquí o vuelve a Crear partida.");
  return;
 }
 pendingCoachName=coach;
 $("saveName").value=coach;
 const managerRadio=document.querySelector('input[name="mode"][value="manager"]');
 if(managerRadio)managerRadio.checked=true;
 $("playerCreation").classList.add("hidden");
 $("careerCompetition").value=intent.competitionSlug;
 await loadClubs();
 if(!availableClubs.some(c=>c.id===intent.clubId)){
  fail("Ese club ya no está disponible en la liga elegida. Elige otro club para crear tu partida.");
  return;
 }
 $("careerClub").value=intent.clubId;
 await loadClubPreview();
 if(!selectedClub||selectedClub.id!==intent.clubId||!selectedPlayers.length){
  fail("Ese club todavía no tiene una plantilla importada suficiente. Elige otro club para crear tu partida.");
  return;
 }
 $("saveMsg").textContent="Creando tu partida con "+selectedClub.name+"…";
 await createCareer();
}
$("careerCompetition").addEventListener("change",loadClubs);
$("careerClub").addEventListener("change",loadClubPreview);
document.querySelectorAll('input[name="mode"]').forEach(r=>r.addEventListener("change",()=>$("playerCreation").classList.toggle("hidden",document.querySelector('input[name="mode"]:checked').value!=="player")));
async function loadClubs(){
 const requestToken=++clubsLoadToken;
 selectedCompetition=careerCompetitions.find(x=>x.slug===$("careerCompetition").value)||null;
 selectedClub=null;selectedPlayers=[];selectedRatings={};selectedSeason=null;
 $("careerClub").disabled=true;$("careerClub").replaceChildren(new Option("Cargando clubes…",""));
 $("clubPreview").textContent="Buscando clubes y plantillas…";if(!selectedCompetition)return;
 const {data,error}=await loadAllRows(()=>db.from("career_club_competitions").select("season,club:career_clubs(id,name,short_name,logo_url,logo_rights_status)").eq("competition_slug",selectedCompetition.slug).order("season",{ascending:false}).order("club_id",{ascending:true}));
 if(requestToken!==clubsLoadToken||selectedCompetition?.slug!==$("careerCompetition").value)return;
 if(error){$("clubPreview").textContent="No se pudieron cargar los clubes: "+error.message;return}
 const links=(data||[]).filter(x=>x.club);
 if(!links.length){$("careerClub").replaceChildren(new Option("Todavía no hay clubes importados",""));$("clubPreview").textContent="Estamos preparando los clubes de esta competición.";return}
 selectedSeason=links[0].season;
 const unique=new Map();links.filter(x=>x.season===selectedSeason).forEach(x=>unique.set(x.club.id,x.club));
 availableClubs=[...unique.values()].sort((a,b)=>a.name.localeCompare(b.name,"es"));
 $("careerClub").replaceChildren(new Option("Selecciona tu club",""));
 availableClubs.forEach(club=>$("careerClub").add(new Option(club.name,club.id)));
 $("careerClub").disabled=false;$("catalogMsg").textContent="Temporada de datos: "+selectedSeason+". "+availableClubs.length+" clubes disponibles.";
}
function initials(name){return String(name||"?").split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase()}
function playerAge(birthDate){
 if(!birthDate)return null;const d=new Date(birthDate);if(Number.isNaN(d.getTime()))return null;
 const t=new Date();let age=t.getFullYear()-d.getFullYear();if(t.getMonth()<d.getMonth()||(t.getMonth()===d.getMonth()&&t.getDate()<d.getDate()))age--;
 return age>=14&&age<=60?age:null;
}
async function loadClubPreview(){
 const requestToken=++previewLoadToken,id=$("careerClub").value;selectedClub=null;selectedPlayers=[];selectedRatings={};
 if(!id){$("clubPreview").textContent="Selecciona un club para ver su plantilla.";return}
 const [clubResult,playersResult]=await Promise.all([
  db.from("career_clubs").select("id,name,short_name,logo_url,logo_rights_status").eq("id",id).single(),
  db.from("career_players").select("id,name,position,nationality,birth_date,photo_url,photo_rights_status,secondary_positions,metadata").eq("current_club_id",id).eq("active",true).order("name")
 ]);
 if(requestToken!==previewLoadToken||$("careerClub").value!==id)return;
 const {data:club,error:clubError}=clubResult,{data:players,error}=playersResult;
 if(clubError){$("clubPreview").textContent="No se pudo cargar el club: "+clubError.message;return}
 if(error){$("clubPreview").textContent="No se pudo cargar la plantilla: "+error.message;return}
 selectedClub=club;selectedPlayers=players||[];$("clubPreview").textContent="Preparando plantilla de "+club.name+"…";
 if(selectedPlayers.length){
  const ids=selectedPlayers.map(p=>p.id);
  const {data:ratings}=await db.from("career_player_ratings").select("player_id,overall,potential,game_edition,rights_status,is_verified").in("player_id",ids).eq("game_edition","EA FC 26").eq("is_verified",true).in("rights_status",["licensed","permission","public_domain"]);
  if(requestToken!==previewLoadToken||$("careerClub").value!==id)return;
  (ratings||[]).forEach(r=>selectedRatings[r.player_id]=r);
 }
 const wrap=document.createElement("div"),head=document.createElement("div");head.className="club-preview-head";
 const identity=document.createElement("span");identity.innerHTML=pcCrestMarkup(club)+" "+pcKitSvg(club,"home")+" "+pcKitSvg(club,"away");
  const title=document.createElement("strong");title.textContent=club.name;
 const count=document.createElement("span");count.textContent=selectedPlayers.length+" JUGADORES";
 head.append(identity,title,count);wrap.append(head);
 const note=document.createElement("p");note.className="catalog-note";note.textContent=selectedPlayers.length?"Plantilla importada de alineaciones de partidos. Las medias no verificadas aparecen como —.":"Todavía no hay futbolistas suficientes para iniciar con este club.";wrap.append(note);
 const list=document.createElement("div");list.className="roster-list";
 selectedPlayers.slice(0,8).forEach(p=>{
  const row=document.createElement("div");row.className="roster-player";
  const avatar=document.createElement("span");avatar.className="roster-avatar";avatar.innerHTML=pcPlayerFace({player_name:p.name,photo_url:["licensed","permission","public_domain"].includes(p.photo_rights_status)?p.photo_url:null},club,{creditVisible:true});
  const info=document.createElement("div"),name=document.createElement("b"),meta=document.createElement("small");
  name.textContent=p.name;meta.textContent=(p.position||"POS. —")+(playerAge(p.birth_date)||p.metadata?.age?" · "+(playerAge(p.birth_date)||p.metadata?.age)+" años":"")+(p.nationality?" · "+p.nationality:"");info.append(name,meta);
  const rating=document.createElement("em");rating.textContent=selectedRatings[p.id]?.overall??"—";
  row.append(avatar,info,rating);list.append(row);
 });
 wrap.append(list);const footer=document.createElement("p");footer.className="catalog-note";footer.textContent="Se muestran hasta 8 jugadores. Cara libre de Wikimedia Commons cuando se verifica; si no, iniciales con la equipación y el escudo del club.";wrap.append(footer);
 $("clubPreview").replaceChildren(wrap);pcHydrateFaces(wrap);
}
function buildRoundRobin(clubIds){
 let ids=[...clubIds];if(ids.length%2)ids.push(null);
 const n=ids.length,rotation=ids.slice(1),rounds=[];
 for(let round=0;round<n-1;round++){
  const line=[ids[0],...rotation],games=[];
  for(let i=0;i<n/2;i++){
   let home=line[i],away=line[n-1-i];if(!home||!away)continue;
   if((round+i)%2===1)[home,away]=[away,home];
   games.push({home,away,round:round+1});
  }
  rounds.push(games);
  rotation.unshift(rotation.pop());
 }
 return rounds;
}
function makeCareerFixtures(clubIds,competition,season){
 const rounds=buildRoundRobin(clubIds);if(!rounds.length)return [];
 const year=Number((season.match(/20\d{2}/)||[])[0]||"2026");
 const selectedRounds=competition.competition_type==="continental"?rounds.slice(0,8):rounds.concat(rounds.map((games)=>games.map(g=>({home:g.away,away:g.home,round:g.round+rounds.length}))));
 const fixtures=[];
 selectedRounds.forEach((games,index)=>{
  const date=new Date(Date.UTC(year,7,15+index*7,18,0,0));
  games.forEach(game=>fixtures.push({
   competition_slug:competition.slug,season:season,round_label:"Jornada "+(index+1),
   kickoff_at:date.toISOString(),home_club_id:game.home,away_club_id:game.away,status:"scheduled"
  }));
 });
 return fixtures;
}
async function insertBatches(table,rows,size=100){
 for(let i=0;i<rows.length;i+=size){
  const {error}=await db.from(table).insert(rows.slice(i,i+size));
  if(error)throw new Error(error.message);
 }
}
async function insertBatchesReturning(table,rows,size=100,columns="*"){
 const inserted=[];
 for(let i=0;i<rows.length;i+=size){
  const {data,error}=await db.from(table).insert(rows.slice(i,i+size)).select(columns);
  if(error)throw new Error(error.message);
  inserted.push(...(data||[]));
 }
 return inserted;
}
// PostgREST devuelve como máximo 1000 filas por petición: sin paginar, las
// plantillas se truncaban en 1000 jugadores y quedaban clubes vacíos.
// makeQuery debe construir una consulta nueva en cada llamada y llevar un
// orden estable (con desempate único) para que las páginas no se solapen.
async function loadAllRows(makeQuery,pageSize=500){
 const rows=[];
 for(let offset=0;;offset+=pageSize){
  const {data,error}=await makeQuery().range(offset,offset+pageSize-1);
  if(error)return {data:null,error};
  rows.push(...(data||[]));
  if(!data||data.length<pageSize)break;
 }
 return {data:rows,error:null};
}
async function loadCatalogPlayersForClubs(sourceClubIds){
 const players=[];
 // Trocear también la lista de clubes: cientos de UUID en un .in() hacen
 // una URL enorme y cada trozo se pagina por separado.
 for(let i=0;i<sourceClubIds.length;i+=40){
  const chunk=sourceClubIds.slice(i,i+40);
  const {data,error}=await loadAllRows(()=>db.from("career_players")
   .select("id,name,position,nationality,birth_date,photo_url,photo_rights_status,secondary_positions,metadata,current_club_id")
   .in("current_club_id",chunk).eq("active",true).not("position","is",null)
   .order("name",{ascending:true}).order("id",{ascending:true}));
  if(error)return {data:null,error};
  players.push(...(data||[]));
 }
 return {data:players,error:null};
}
async function buildCatalogRosterRows(saveId,catalogPlayers,saveClubBySourceId){
 const playerIds=catalogPlayers.map(p=>p.id),ratingsByPlayer={};
 for(let i=0;i<playerIds.length;i+=200){
  const {data:ratings,error:ratingError}=await db.from("career_player_ratings")
   .select("player_id,overall,potential,game_edition,rights_status,is_verified")
   .in("player_id",playerIds.slice(i,i+200)).eq("game_edition","EA FC 26").eq("is_verified",true)
   .in("rights_status",["licensed","permission","public_domain"]);
  if(ratingError)throw new Error("No se pudieron cargar las valoraciones verificadas: "+ratingError.message);
  (ratings||[]).forEach(r=>{ratingsByPlayer[r.player_id]=r});
 }
 return catalogPlayers.map(p=>{
  const rating=ratingsByPlayer[p.id],club=saveClubBySourceId.get(p.current_club_id);
  return {save_id:saveId,source_player_id:p.id,club_id:club.id,player_name:p.name,birth_date:p.birth_date,
   nationality:p.nationality,position:p.position,secondary_positions:p.secondary_positions||[],
   photo_url:["licensed","permission","public_domain"].includes(p.photo_rights_status)?p.photo_url:null,
   age:playerAge(p.birth_date)??p.metadata?.age??null,base_overall:rating?.overall??null,current_overall:rating?.overall??null,
   potential:rating?.potential??null,market_value:0,weekly_wage:estimatedWeeklyWage({current_overall:rating?.overall,age:playerAge(p.birth_date)??p.metadata?.age}),is_user_created:false};
 });
}
const CAREER_CONTINENTAL_SLUGS=new Set(["champions","europa-league","conference-league","copa-libertadores","copa-sudamericana"]);
// Reconstruye qué clubes juegan cada competición a partir de los partidos
// de la temporada que termina (incluye solapes tipo Champions + liga).
function careerScheduleFromFixtures(fixtures,season,mainSlug,calendarModel){
 const bySlug=new Map();
 for(const fixture of fixtures||[]){
  if(fixture.season!==season||!fixture.competition_slug)continue;
  if(!bySlug.has(fixture.competition_slug))bySlug.set(fixture.competition_slug,new Set());
  const ids=bySlug.get(fixture.competition_slug);
  if(fixture.home_club_id)ids.add(fixture.home_club_id);
  if(fixture.away_club_id)ids.add(fixture.away_club_id);
 }
 return [...bySlug.entries()]
  .map(([slug,ids])=>({competition:{slug,competition_type:CAREER_CONTINENTAL_SLUGS.has(slug)||(slug===mainSlug&&calendarModel==="league_phase_simulation")?"continental":"league"},clubIds:[...ids]}))
  .filter(entry=>entry.clubIds.length>=2);
}
function careerScheduleForNextSeason(settings,fixtures,season,clubs){
 const mainSlug=settings.competition_slug;
 const fromFixtures=careerScheduleFromFixtures(fixtures,season,mainSlug,settings.calendar_model);
 if(fromFixtures.some(entry=>entry.competition.slug===mainSlug))return fromFixtures;
 const mainClubs=(clubs||[]).filter(club=>club.competition_slug===mainSlug).map(club=>club.id);
 const fallbackIds=mainClubs.length>=2?mainClubs:(clubs||[]).map(club=>club.id);
 return [{competition:{slug:mainSlug,competition_type:settings.calendar_model==="league_phase_simulation"?"continental":"league"},clubIds:fallbackIds}];
}
function fixturesMatchExpected(existing,expected){
 if((existing||[]).length!==expected.length)return false;
 const countBySlug=rows=>{const counts=new Map();rows.forEach(row=>counts.set(row.competition_slug,(counts.get(row.competition_slug)||0)+1));return counts};
 const existingCounts=countBySlug(existing||[]),expectedCounts=countBySlug(expected);
 if(existingCounts.size!==expectedCounts.size)return false;
 for(const [slug,count] of expectedCounts)if(existingCounts.get(slug)!==count)return false;
 return true;
}
// Cierra partidos de competiciones que el usuario no juega. Solo guarda el
// marcador: no suma puntos ni estadísticas de jugador, porque los puntos del
// club y las estadísticas pertenecen a la competición principal y un club
// puede estar a la vez en su liga y en una continental.
async function closeBackgroundFixtures(fixtures){
 const pending=(fixtures||[]).filter(f=>["scheduled","postponed"].includes(f.status));
 if(!pending.length)return 0;
 const playersByClub=new Map();
 for(const player of currentCareer?.players||[]){
  if(!player.club_id)continue;
  if(!playersByClub.has(player.club_id))playersByClub.set(player.club_id,[]);
  playersByClub.get(player.club_id).push(player);
 }
 const strengthByClub=new Map();
 const clubStrength=clubId=>{
  if(!strengthByClub.has(clubId)){
   const rated=(playersByClub.get(clubId)||[]).map(player=>playerMatchStrength(player)).sort((a,b)=>b-a).slice(0,11);
   strengthByClub.set(clubId,rated.length?rated.reduce((total,value)=>total+value,0)/rated.length:60);
  }
  return strengthByClub.get(clubId);
 };
 const rows=pending.map(fixture=>{
  const homeStrength=clubStrength(fixture.home_club_id),awayStrength=clubStrength(fixture.away_club_id);
  const homeXg=Math.max(.35,Math.min(3.2,1.35+(homeStrength-awayStrength)*.025+.18));
  const awayXg=Math.max(.25,Math.min(3,1.12+(awayStrength-homeStrength)*.025));
  return {...fixture,status:"finished",home_score:poisson(homeXg),away_score:poisson(awayXg),
   match_state:{engine:"pc-background-sim-1.0",home_strength:homeStrength,away_strength:awayStrength,events:[]}};
 });
 for(let i=0;i<rows.length;i+=100){
  const {error}=await db.from("career_save_fixtures").upsert(rows.slice(i,i+100),{onConflict:"id"});
  if(error)throw new Error("No se pudieron cerrar los partidos de las demás competiciones: "+error.message);
 }
 const closedById=new Map(rows.map(row=>[row.id,row]));
 for(const fixture of pending)Object.assign(fixture,closedById.get(fixture.id));
 for(const fixture of currentCareer?.fixtures||[]){
  const closed=closedById.get(fixture.id);
  if(closed)Object.assign(fixture,closed);
 }
 return rows.length;
}

function buildClubChallengeProfile(club,competition,players,ratings,difficulty){
 const verified=players.map(p=>({player:p,rating:ratings[p.id]})).filter(x=>Number.isFinite(Number(x.rating?.overall)));
 const avg=verified.length?verified.reduce((n,x)=>n+Number(x.rating.overall),0)/verified.length:60;
 const star=verified.sort((a,b)=>Number(b.rating.overall)-Number(a.rating.overall))[0]||null;
 const tier=Math.max(1,Number(competition.tier)||1);
 const divisionBase=tier===1?5200000:tier===2?2600000:tier===3?1350000:850000;
 const squadDepth=Math.max(-500000,Math.min(500000,(players.length-22)*45000));
 const qualityAdjustment=Math.round((avg-60)*135000);
 const financialBase=Math.max(900000,divisionBase+squadDepth+qualityAdjustment);
 const pressure={easy:.88,hard:.66,extreme:.48}[difficulty]||.66;
 const startingBudget=Math.max(650000,Math.round(financialBase*pressure/50000)*50000);
 const maxSignings={easy:7,hard:5,extreme:4}[difficulty]||5;
 const requiresStarSale=!!star&&Number(star.rating.overall)>=76;
 const baseObjective=tier===1?({easy:17,hard:15,extreme:13}[difficulty]||15):tier===2?({easy:12,hard:8,extreme:5}[difficulty]||8):tier===3?({easy:8,hard:5,extreme:3}[difficulty]||5):({easy:6,hard:4,extreme:2}[difficulty]||4);
 const strengthAdjustment=Math.round((avg-65)/3);
 const objectivePosition=Math.max(1,Math.min(availableClubs.length||20,baseObjective-strengthAdjustment));
 const story=requiresStarSale
  ?"La dirección necesita liquidez: debes vender a "+star.player.name+" (media verificada "+star.rating.overall+") y reconstruir la plantilla sin comprometer la permanencia."
  :"La economía es delicada: reduce costes, refuerza las posiciones débiles y cumple el objetivo deportivo sin gastar por encima de tus posibilidades.";
 return {active:true,difficulty,stage:1,season_number:1,transfers_this_season:0,history:[],finance_rate:{easy:0.08,hard:0.12,extreme:0.16}[difficulty]||0.12,season_opening_budget:startingBudget,
  club_name:club.name,competition_name:competition.name,starting_budget:startingBudget,financial_base:financialBase,
  squad_average:Math.round(avg*10)/10,star_player_source_id:requiresStarSale?star.player.id:null,
  star_player_name:requiresStarSale?star.player.name:null,star_player_overall:requiresStarSale?Number(star.rating.overall):null,
  star_sale_required:requiresStarSale,star_sale_completed:false,max_signings:maxSignings,
  objective_position:objectivePosition,objective_strength_adjustment:strengthAdjustment,story,scenario_seed:stableSeed(club.id+"|"+competition.slug+"|"+difficulty)};
}

async function createCareer(){
 if(creatingCareer)return;
 if(!session){$("saveMsg").textContent="Inicia sesión antes de crear una partida.";return}
 const name=$("saveName").value.trim(),mode=document.querySelector('input[name="mode"]:checked').value,difficulty=$("difficulty").value;
 if(name.length<2){$("saveMsg").textContent="El nombre debe tener al menos 2 caracteres.";return}
 if(!selectedCompetition||!selectedClub||!selectedSeason){$("saveMsg").textContent="Selecciona primero una competición y un club.";return}
 if(!selectedPlayers.length){$("saveMsg").textContent="Este club todavía no tiene una plantilla importada suficiente.";return}
 if(availableClubs.length<2){$("saveMsg").textContent="Todavía no hay suficientes clubes para crear la competición.";return}
 const customName=$("createdPlayerName").value.trim(),customAge=Number($("createdPlayerAge").value);
 if(mode==="player"&&(!customName||customAge<16||customAge>40)){$("saveMsg").textContent="Completa el nombre y una edad entre 16 y 40 años para tu futbolista.";return}
 const challengeMode=$("challengeMode").value;const challengeProfile=challengeMode==="off"?null:buildClubChallengeProfile(selectedClub,selectedCompetition,selectedPlayers,selectedRatings,challengeMode);
 const button=$("createSave");creatingCareer=true;button.disabled=true;button.textContent="CREANDO TU UNIVERSO…";$("saveMsg").textContent="";
 const year=(selectedSeason.match(/20\d{2}/)||[])[0]||"2026";
 const gameSeason=selectedSeason.replace(/(20\d{2})\/(20\d{2})/,(m,a,b)=>a+"/"+b.slice(-2));
 let saveId=null;
 try{
  const {data:save,error}=await db.from("career_saves").insert({
   user_id:session.user.id,save_name:name,mode,start_season:gameSeason,current_season:gameSeason,
   game_date:year+"-07-01",difficulty,
   settings:{competition_slug:selectedCompetition.slug,source_season:selectedSeason,starting_club_id:selectedClub.id,...(pendingCoachName?{coach_name:pendingCoachName}:{}),
    finance_model:"Pelota Caliente Simulation v1",calendar_model:selectedCompetition.competition_type==="continental"?"league_phase_simulation":"double_round_robin",career_horizon_years:30,player_generation_system:"living_newgens",future_player_portraits:"procedural",roster_catalog_repair_v1:true,economy_v1:true,challenge:challengeProfile||{active:false}}
  }).select("id").single();
  if(error)throw new Error("No se pudo crear la partida: "+error.message);
  saveId=save.id;
  const tier=Number(selectedCompetition.tier||1);
  const isContinental=selectedCompetition.competition_type==="continental";
  const gameBudget=isContinental?25000000:tier===1?15000000:tier===2?5000000:2000000;
  const wageBudget=isContinental?350000:tier===1?250000:tier===2?100000:45000;
  // Importamos los clubes de todas las competiciones principales que tienen calendario y equipos cargados.
  const {data:allLinks,error:linksError}=await loadAllRows(()=>db.from("career_club_competitions")
   .select("season,competition_slug,club:career_clubs(id,name,short_name,logo_url,logo_rights_status)")
   .order("season",{ascending:false}).order("competition_slug",{ascending:true}).order("club_id",{ascending:true}));
  if(linksError)throw new Error("No se pudieron cargar las competiciones adicionales: "+linksError.message);
  const linksByCompetition=new Map();
  (allLinks||[]).filter(x=>x.club).forEach(link=>{
   const arr=linksByCompetition.get(link.competition_slug)||[];
   arr.push(link);linksByCompetition.set(link.competition_slug,arr);
  });
  const selectedCompClubIds=new Set(availableClubs.map(x=>x.id));
  const scheduleCompetitions=[];
  const clubSourceMap=new Map(availableClubs.map(club=>[club.id,{club,competition_slug:selectedCompetition.slug}]));
  for(const comp of careerCompetitions.filter(x=>x.active)){
   const links=linksByCompetition.get(comp.slug)||[];
   const latestSeason=links[0]?.season;
   const compLinks=links.filter(x=>x.season===latestSeason);
   const compClubs=[...new Map(compLinks.map(x=>[x.club.id,x.club])).values()];
   if(compClubs.length<2)continue;
   if(comp.slug!==selectedCompetition.slug){
    compClubs.forEach(club=>{if(!clubSourceMap.has(club.id))clubSourceMap.set(club.id,{club,competition_slug:comp.slug});});
   }
   scheduleCompetitions.push({competition:comp,season:latestSeason,sourceClubIds:compClubs.map(x=>x.id)});
  }
  if(!scheduleCompetitions.some(x=>x.competition.slug===selectedCompetition.slug)){
   scheduleCompetitions.unshift({competition:selectedCompetition,season:selectedSeason,sourceClubIds:availableClubs.map(x=>x.id)});
  }
  const careerClubsForSave=[...clubSourceMap.values()];
  const clubRows=careerClubsForSave.map(({club,competition_slug})=>{
   const comp=careerCompetitions.find(x=>x.slug===competition_slug)||selectedCompetition;
   const compTier=Number(comp.tier||1),compContinental=comp.competition_type==="continental";
   return {save_id:saveId,source_club_id:club.id,competition_slug,
    club_name:club.name,short_name:club.short_name,
    logo_url:club.logo_url||null,
    budget:compContinental?25000000:compTier===1?15000000:compTier===2?5000000:2000000,
    wage_budget:compContinental?350000:compTier===1?250000:compTier===2?100000:45000,
    reputation:compContinental?65:compTier===1?58:compTier===2?48:38};
  });
  let saveClubs;
  try{saveClubs=await insertBatchesReturning("career_save_clubs",clubRows,100,"id,source_club_id,club_name");}
  catch(clubError){throw new Error("No se pudieron crear los clubes de la competición: "+clubError.message);}
  const saveClubMap=new Map((saveClubs||[]).map(x=>[x.source_club_id,x]));
  const managerClub=saveClubMap.get(selectedClub.id);
  if(!managerClub)throw new Error("No se ha podido identificar tu club dentro de la partida.");
  if(challengeProfile){const pressure={easy:.9,hard:.72,extreme:.58}[challengeMode]||.72;const wageBase=isContinental?350000:tier===1?250000:tier===2?100000:45000;const {error:budgetError}=await db.from("career_save_clubs").update({budget:challengeProfile.starting_budget,wage_budget:Math.round(wageBase*pressure)}).eq("id",managerClub.id).eq("save_id",saveId);if(budgetError)throw new Error("No se pudo aplicar el presupuesto del desafío: "+budgetError.message);managerClub.budget=challengeProfile.starting_budget;}
  const sourceIds=careerClubsForSave.map(x=>x.club.id);
  const {data:catalogPlayers,error:playersError}=await loadCatalogPlayersForClubs(sourceIds);
  if(playersError)throw new Error("No se pudieron cargar las plantillas: "+playersError.message);
  const usablePlayers=(catalogPlayers||[]).filter(p=>saveClubMap.has(p.current_club_id));
  if(!usablePlayers.length)throw new Error("No hay futbolistas importados para esta competición todavía.");
  const roster=await buildCatalogRosterRows(saveId,usablePlayers,saveClubMap);
  if(mode==="player")roster.push({save_id:saveId,club_id:managerClub.id,player_name:customName,
   position:$("createdPlayerPosition").value,age:customAge,base_overall:60,current_overall:60,potential:85,
   market_value:0,weekly_wage:estimatedWeeklyWage({current_overall:60,age:customAge}),is_user_created:true});
  await insertBatches("career_save_players",roster,100);
  const managerWages=roster.filter(x=>x.club_id===managerClub.id).reduce((sum,x)=>sum+Number(x.weekly_wage||0),0);
  const wageCap=challengeProfile?Math.round((isContinental?350000:tier===1?250000:tier===2?100000:45000)*({easy:.9,hard:.72,extreme:.58}[challengeMode]||.72)):wageBudget;
  await db.from("career_save_clubs").update({wage_budget:Math.max(0,wageCap-managerWages)}).eq("id",managerClub.id).eq("save_id",saveId);
  const saveClubBySource=new Map((saveClubs||[]).map(x=>[x.source_club_id,x]));
  const fixtures=[];
  for(const entry of scheduleCompetitions){
   const ids=entry.sourceClubIds.map(sourceId=>saveClubBySource.get(sourceId)?.id).filter(Boolean);
   if(ids.length<2)continue;
   const compFixtures=makeCareerFixtures(ids,entry.competition,gameSeason)
    .map(f=>({...f,save_id:saveId,competition_slug:entry.competition.slug,season:gameSeason}));
   fixtures.push(...compFixtures);
  }
  await insertBatches("career_save_fixtures",fixtures,100);
  const {error:tacticError}=await db.from("career_save_tactics").insert({
   save_id:saveId,club_id:managerClub.id,tactic_name:"Táctica principal",formation:"4-3-3",
   mentality:"balanced",build_up:"balanced",pressing:"medium",defensive_line:"standard",
   lineup:{shape:"4-3-3",slots:[]},instructions:{width:"standard",tempo:"balanced",counter_press:false}
  });
  if(tacticError)throw new Error("No se pudo guardar la táctica inicial: "+tacticError.message);
  $("saveName").value="";
  $("saveMsg").textContent="Universo creado: "+saveClubs.length+" clubes, "+roster.length+" futbolistas y "+fixtures.length+" partidos programados. Los presupuestos son valores de simulación, no cifras oficiales.";
  await loadSaves();
  await openCareer(saveId);
 }catch(error){
  if(saveId)await db.from("career_saves").delete().eq("id",saveId);
  $("saveMsg").textContent=error.message||"Ha ocurrido un error al crear la partida.";
 }finally{
  creatingCareer=false;button.disabled=false;button.textContent="CREAR PARTIDA ↗";
 }
}
let activeWorkspaceTab="overview";
$("closeWorkspace").addEventListener("click",()=>{careerMusicEngine.stop();$("careerMusicToggle").textContent="♫ Música OFF";$("careerMusicToggle").setAttribute("aria-pressed","false");$("careerWorkspace").classList.add("hidden");document.body.classList.remove("career-game-active","pc-portrait-ok");try{screen.orientation?.unlock?.()}catch(_){}currentCareer=null});
$("workspaceTabs").addEventListener("click",event=>{
 const button=event.target.closest("button[data-tab]");if(!button)return;
 renderWorkspaceTab(button.dataset.tab);
});
async function loadAllCareerRows(table,saveId,orderColumn,ascending=true){
 return loadAllRows(()=>{
  let query=db.from(table).select("*").eq("save_id",saveId);
  if(orderColumn)query=query.order(orderColumn,{ascending}).order("id",{ascending});
  return query;
 });
}
// Partidas creadas antes de paginar el catálogo quedaron con 1000 jugadores
// y clubes vacíos. Al abrirlas una vez se importan los futbolistas del
// catálogo que faltan (sin duplicar traspasados ni retirados, que ya existen
// en la partida) y se marca la reparación para no repetirla en cada apertura.
async function repairTruncatedRoster(save,clubs,players,requestToken){
 if(save.settings?.roster_catalog_repair_v1)return players;
 const saveClubBySource=new Map(clubs.filter(club=>club.source_club_id).map(club=>[club.source_club_id,club]));
 if(!saveClubBySource.size)return players;
 const {data:catalogPlayers,error}=await loadCatalogPlayersForClubs([...saveClubBySource.keys()]);
 if(error)throw new Error("No se pudo comprobar la plantilla completa: "+error.message);
 const existingSourceIds=new Set(players.map(player=>player.source_player_id).filter(Boolean));
 const missing=(catalogPlayers||[]).filter(player=>saveClubBySource.has(player.current_club_id)&&!existingSourceIds.has(player.id));
 let inserted=[];
 if(missing.length){
  if(requestToken!==careerOpenToken)return players;
  const rows=await buildCatalogRosterRows(save.id,missing,saveClubBySource);
  if(requestToken!==careerOpenToken)return players;
  inserted=await insertBatchesReturning("career_save_players",rows,100,"*");
 }
 const nextSettings={...(save.settings||{}),roster_catalog_repair_v1:true};
 const {error:settingsError}=await db.from("career_saves").update({settings:nextSettings}).eq("id",save.id);
 if(settingsError)console.error("Plantilla reparada, pero no se pudo marcar la reparación:",settingsError);
 else save.settings=nextSettings;
 return players.concat(inserted);
}
async function openCareer(saveId){
 const requestToken=++careerOpenToken;
 document.body.classList.add("career-game-active");
 try{if(screen.orientation?.lock)await screen.orientation.lock("landscape")}catch(_){}
 $("careerWorkspace").classList.remove("hidden");
 $("workspaceContent").innerHTML='<div class="empty">Abriendo el despacho y cargando los datos del club…</div>';
 const [saveResult,clubsResult,playersResult,fixturesResult,tacticsResult,offersResult]=await Promise.all([
  db.from("career_saves").select("*").eq("id",saveId).single(),
  loadAllCareerRows("career_save_clubs",saveId,"club_name"),
  loadAllCareerRows("career_save_players",saveId,"player_name"),
  loadAllCareerRows("career_save_fixtures",saveId,"kickoff_at"),
  loadAllCareerRows("career_save_tactics",saveId,"id"),
  loadAllCareerRows("career_save_transfer_offers",saveId,"created_at",false),
   ]);
 const {data:save,error:saveError}=saveResult;
 if(requestToken!==careerOpenToken)return;
 if(saveError){$("workspaceContent").textContent="No se pudo abrir la carrera: "+saveError.message;return}
 // Si se ha abierto otra carrera o cambiado de sesión mientras cargaban las tablas,
 // descartar esta respuesta antes de mostrar errores o intentar reparar sus datos.
 if(requestToken!==careerOpenToken)return;
 const failed=[clubsResult,playersResult,fixturesResult,tacticsResult,offersResult].find(x=>x.error);
 if(failed){$("workspaceContent").textContent="No se pudo cargar el despacho: "+failed.error.message;return}
 let loadedFixtures=fixturesResult.data||[];
 // Reparación automática de partidas antiguas que se guardaron sin jornadas.
 if(!loadedFixtures.length&&(clubsResult.data||[]).length>=2){
  const slug=save.settings?.competition_slug||"laliga";
  const comp={slug,name:competitionLabel(slug),competition_type:slug==="champions"?"continental":"league"};
  const generated=makeCareerFixtures((clubsResult.data||[]).map(x=>x.id),comp,save.current_season)
   .map(x=>({...x,save_id:saveId,competition_slug:slug,season:save.current_season}));
  if(generated.length){
   const {error:repairError}=await insertBatches("career_save_fixtures",generated,100).then(()=>({error:null})).catch(error=>({error}));
   if(requestToken!==careerOpenToken)return;
   if(!repairError)loadedFixtures=generated;
  }
 }
 if(requestToken!==careerOpenToken)return;
 currentCareer={save,clubs:clubsResult.data||[],players:playersResult.data||[],fixtures:loadedFixtures,tactics:tacticsResult.data||[],offers:offersResult.data||[],stats:[],statsLoaded:false};
 const sourceClubId=save.settings?.starting_club_id;
 currentCareer.managerClub=currentCareer.clubs.find(x=>x.source_club_id===sourceClubId)||currentCareer.clubs[0];
 try{
  currentCareer.players=await repairTruncatedRoster(save,currentCareer.clubs,currentCareer.players,requestToken);
 }catch(repairError){console.error("No se pudo reparar la plantilla truncada:",repairError);}
 if(requestToken!==careerOpenToken)return;
 // Una partida atascada con la competición principal terminada (las demás
 // competiciones nunca se cerraban) avanza al abrirla, sin esperar a un
 // partido que ya no existe en el calendario.
 try{
  await advanceSeasonIfComplete();
 }catch(transitionError){console.error("No se pudo cerrar la temporada al abrir la partida:",transitionError);}
 if(requestToken!==careerOpenToken)return;
 try{await migrateCareerEconomyV1();}catch(economyError){console.error("No se pudo migrar la economía de la partida:",economyError);}
  if(requestToken!==careerOpenToken)return;
  await pcEnrichClubCrests(db,currentCareer.clubs,()=>{if(requestToken===careerOpenToken)syncCareerClubHeader();});
  if(requestToken!==careerOpenToken)return;
  syncCareerClubHeader();
 $("workspaceTitle").textContent=(currentCareer.managerClub?.club_name||save.save_name).toUpperCase();
 const careerStartYear=Number((save.start_season.match(/20\d{2}/)||[])[0]||2026),careerCurrentYear=Number((save.current_season.match(/20\d{2}/)||[])[0]||careerStartYear),careerSeasonNumber=Math.max(1,careerCurrentYear-careerStartYear+1),careerHorizon=Math.min(30,Math.max(20,Number(save.settings?.career_horizon_years)||30));
 $("workspaceSubtitle").textContent=(save.mode==="manager"?"MODO MANAGER":"MODO JUGADOR")+" · "+save.current_season+" · TEMPORADA "+careerSeasonNumber+"/"+careerHorizon+" · "+currentCareer.clubs.length+" CLUBES";
 $("managerRouletteTab").hidden=save.mode!=="manager";
 const restoredLive=await tryRestoreLiveMatch();
 if(!restoredLive)renderWorkspaceTab("overview");
 $("careerWorkspace").scrollIntoView({behavior:"smooth",block:"start"});
}
function goalsFor(club){return (club.goals_for||0)-(club.goals_against||0)}
function standings(){
 const slug=currentCareer?.save?.settings?.competition_slug;
 return [...(currentCareer?.clubs||[])].filter(x=>!slug||x.competition_slug===slug)
  .sort((a,b)=>(b.points||0)-(a.points||0)||goalsFor(b)-goalsFor(a)||(b.goals_for||0)-(a.goals_for||0)||a.club_name.localeCompare(b.club_name,"es"));
}
function clubCrestMarkup(club){
 const initials=String(club?.short_name||club?.club_name||"PC").split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join("").toUpperCase();
 const logo=club?.logo_url;
 return logo?'<img class="table-club-crest" src="'+escapeHtml(logo)+'" alt="Escudo de '+escapeHtml(club.club_name)+'" loading="lazy" decoding="async" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'grid\'"><span class="table-club-crest-fallback" style="display:none">'+escapeHtml(initials)+'</span>':'<span class="table-club-crest-fallback">'+escapeHtml(initials)+'</span>';
}
function competitionLabel(slug){
 return ({laliga:"LaLiga",laliga2:"LaLiga Hypermotion",premier:"Premier League",championship:"Championship",champions:"Champions League",bundesliga:"Bundesliga",seriea:"Serie A",ligue1:"Ligue 1",eredivisie:"Eredivisie",primeiraliga:"Primeira Liga","primera-rfef":"Primera RFEF"})[slug]||slug||"Competición";
}
function nextUserFixture(){
 const club=currentCareer?.managerClub,mainCompetition=currentCareer?.save?.settings?.competition_slug;
 if(!club)return null;
 let next=null;
 for(const fixture of currentCareer?.fixtures||[]){
  if(fixture.status!=="scheduled"||(mainCompetition&&fixture.competition_slug!==mainCompetition))continue;
  if(fixture.home_club_id!==club.id&&fixture.away_club_id!==club.id)continue;
  if(!next||fixture.kickoff_at<next.kickoff_at)next=fixture;
 }
 return next;
}

function syncCareerClubHeader(){
 const host=$("careerClubHeader"),c=currentCareer,club=c?.managerClub;
 if(!host||!club)return;
 const table=standings(),rank=table.findIndex(x=>x.id===club.id)+1;
 const fixture=nextUserFixture(),opponent=fixture?c.clubs.find(x=>x.id===(fixture.home_club_id===club.id?fixture.away_club_id:fixture.home_club_id)):null;
 const dateLabel=fixture?.kickoff_at?new Date(fixture.kickoff_at).toLocaleDateString("es-ES",{day:"2-digit",month:"short"}):"Sin partido";
 const initials=String(club.club_name||"PC").split(/\\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join("").toUpperCase();
 const money=value=>typeof formatMoney==="function"?formatMoney(Number(value)||0):"—";
  const headerHtml='<div class="career-club-identity"><div class="career-club-crest-big">'+clubCrestMarkup(club)+'</div><div><strong>'+escapeHtml(club.club_name||c.save.save_name)+'</strong><small>'+escapeHtml(c.save.current_season||"TEMPORADA")+' · '+escapeHtml(c.save.mode==="manager"?"PRIMER EQUIPO":"CARRERA DE JUGADOR")+'</small></div><div class="career-club-kits" aria-label="Equipaciones del club"><figure>'+pcKitSvg(club,"home")+'<figcaption>LOCAL</figcaption></figure><figure>'+pcKitSvg(club,"away")+'<figcaption>VISITANTE</figcaption></figure></div></div>'+
 '<div class="career-club-metric"><small>POSICIÓN EN LIGA</small><b>'+(rank>0?rank+"º":"—")+'</b><em>'+table.length+' equipos</em></div>'+
 '<div class="career-club-metric"><small>PRESUPUESTO</small><b>'+money(club.budget)+'</b><em>Disponible</em></div>'+
 '<div class="career-club-metric"><small>MASA SALARIAL</small><b>'+money(club.wage_budget)+'</b><em>Margen semanal</em></div>'+
 '<div class="career-club-metric"><small>PUNTOS</small><b>'+Number(club.points||0)+'</b><em>'+Number(club.played||0)+' partidos jugados</em></div>'+
 '<div class="career-club-next"><div><small>PRÓXIMO PARTIDO · '+dateLabel.toUpperCase()+'</small><strong>'+(opponent?escapeHtml(club.club_name+" vs "+opponent.club_name):"Calendario al día")+'</strong></div><button type="button" class="pc-top-prepare" data-career-tab="'+(fixture?"tactics":"calendar")+'">'+(fixture?"PREPARAR":"CALENDARIO")+'</button><button type="button" class="pc-top-continue" id="pcContinue">CONTINUAR ▶</button></div>';
 /* Solo repintar si cambia: reasignar el innerHTML en cada sync
    robaba el foco del boton PREPARAR PARTIDO y reanunciaba todo. */
 if(host.innerHTML!==headerHtml)host.innerHTML=headerHtml;
}
$("careerClubHeader")?.addEventListener("click",event=>{
 if(event.target.closest("#pcContinue")){const play=$("playNext");if(play)play.scrollIntoView({behavior:"smooth",block:"center"});else renderWorkspaceTab("overview");return}
 const button=event.target.closest("[data-career-tab]");
 if(button)renderWorkspaceTab(button.dataset.careerTab);
});

async function sellChallengeStar(){
 const c=currentCareer,ch=c?.save?.settings?.challenge,seller=c?.managerClub;
 if(!ch?.active||!ch.star_sale_required||ch.star_sale_completed||!seller)return;
 const player=c.players.find(p=>p.source_player_id===ch.star_player_source_id&&p.club_id===seller.id);
 if(!player){alert("El jugador señalado ya no está en tu plantilla.");return;}
 const buyers=c.clubs.filter(x=>x.id!==seller.id&&Number(x.budget||0)>0).sort((a,b)=>Number(b.budget||0)-Number(a.budget||0));
 if(!buyers.length){alert("No hay clubes con presupuesto disponible para negociar.");return;}
 const list=buyers.map((x,i)=>(i+1)+". "+x.club_name+" · "+formatMoney(x.budget)).join("\n");
 const choice=Number(window.prompt("Elige el club comprador escribiendo su número:\n"+list,"1"));
 if(!Number.isInteger(choice)||choice<1||choice>buyers.length)return;
 const buyer=buyers[choice-1],value=estimatedPlayerValue(player),suggested=Math.round(value/50000)*50000;
 const raw=window.prompt("Precio de venta por "+player.player_name+". Valor estimado: "+formatMoney(value),String(suggested));
 if(raw===null)return;
 let fee=Number(raw);
 if(!Number.isFinite(fee)||fee<=0||fee>Number(buyer.budget)){alert("El precio debe ser válido y no superar el presupuesto del comprador.");return;}
 if(!confirm("Vender a "+player.player_name+" al "+buyer.club_name+" por "+formatMoney(fee)+"?"))return;
 const oldSeller={budget:Number(seller.budget||0),wage_budget:Number(seller.wage_budget||0)};
 const oldBuyer={budget:Number(buyer.budget||0),wage_budget:Number(buyer.wage_budget||0)};
 const wage=Number(player.weekly_wage)||0,newSeller={budget:oldSeller.budget+fee,wage_budget:oldSeller.wage_budget+wage},newBuyer={budget:oldBuyer.budget-fee,wage_budget:Math.max(0,oldBuyer.wage_budget-wage)};
 const {error:playerError}=await db.from("career_save_players").update({club_id:buyer.id}).eq("id",player.id).eq("save_id",c.save.id);
 if(playerError){alert("No se pudo completar la venta: "+playerError.message);return;}
 const {error:sellerError}=await db.from("career_save_clubs").update(newSeller).eq("id",seller.id).eq("save_id",c.save.id);
 if(sellerError){const rollback=await db.from("career_save_players").update({club_id:seller.id}).eq("id",player.id).eq("save_id",c.save.id);alert("No se pudo actualizar tu presupuesto: "+sellerError.message+(rollback.error?" ATENCIÓN: no se pudo devolver el jugador a tu club; requiere revisión.":" El jugador se ha devuelto a tu club."));return;}
 const {error:buyerError}=await db.from("career_save_clubs").update(newBuyer).eq("id",buyer.id).eq("save_id",c.save.id);
 if(buyerError){const [playerRollback,sellerRollback]=await Promise.all([db.from("career_save_players").update({club_id:seller.id}).eq("id",player.id).eq("save_id",c.save.id),db.from("career_save_clubs").update(oldSeller).eq("id",seller.id).eq("save_id",c.save.id)]);alert("No se pudo actualizar el club comprador: "+buyerError.message+(playerRollback.error||sellerRollback.error?" ATENCIÓN: falló una reversión y la operación requiere revisión.":" El jugador y el presupuesto vendedor se han restaurado."));return;}
 const nextChallenge={...ch,star_sale_completed:true,star_sale_fee:fee,star_sale_buyer:buyer.club_name,star_sale_season:c.save.current_season},nextSettings={...c.save.settings,challenge:nextChallenge};
 const {error:settingsError}=await db.from("career_saves").update({settings:nextSettings}).eq("id",c.save.id);
 if(settingsError){await db.from("career_save_players").update({club_id:seller.id}).eq("id",player.id).eq("save_id",c.save.id);await db.from("career_save_clubs").update(oldSeller).eq("id",seller.id).eq("save_id",c.save.id);await db.from("career_save_clubs").update(oldBuyer).eq("id",buyer.id).eq("save_id",c.save.id);alert("No se pudo guardar el objetivo. La operación se ha revertido: "+settingsError.message);return;}
 seller.budget=newSeller.budget;seller.wage_budget=newSeller.wage_budget;buyer.budget=newBuyer.budget;buyer.wage_budget=newBuyer.wage_budget;player.club_id=buyer.id;c.save.settings=nextSettings;
 await openCareer(c.save.id);renderWorkspaceTab("challenge");alert("Venta completada. Has ingresado "+formatMoney(fee)+" y cumplido la misión especial.");
}


const CAREER_PLANNER_FORMATIONS=["4-3-3","4-2-3-1","4-4-2","3-5-2","3-4-3","5-3-2","4-1-4-1"];
function plannerPositionGroup(position){
 const value=String(position||"").toUpperCase();
 if(/POR|GK|GOALKEEPER|PORTERO/.test(value))return "POR";
 if(/DFC|DEF|CB|CENTRAL|LD|LI|RB|LB|LATERAL/.test(value))return "DEF";
 if(/DC|DEL|ST|FW|ATT|EI|ED|EXT|WING/.test(value))return "ATT";
 return "MID";
}
function renderCareerSquadPlanner(c,club,players,content){
 const savedPlanner=c.save.settings?.squad_planner||{};
 let formation=savedPlanner.formation||"4-3-3";
 const formationSlots=FORMATION_SLOTS[formation]||FORMATION_SLOTS["4-3-3"];
 let selected=Array.from({length:formationSlots.length},()=>"");
 (savedPlanner.slots||[]).forEach((slot,index)=>{
  const slotIndex=slot.slot===undefined||slot.slot===null?index:Number(slot.slot);
  if(Number.isInteger(slotIndex)&&slotIndex>=0&&slotIndex<selected.length)selected[slotIndex]=slot.player_id||"";
 });
 let bench=(savedPlanner.bench||[]);
 // El autocompletado solo se ejecuta al entrar por primera vez o al pulsar
 // "Rellenar mejor once". "Vaciar once" conserva los huecos vacíos.
 let autoFillMissing=!savedPlanner.lineup_cleared&&selected.filter(Boolean).length===0;
 let lineupCleared=!!savedPlanner.lineup_cleared;
 const available=players.filter(p=>!isPlayerInjured(p));
 const sorted=[...available].sort((a,b)=>(Number(b.current_overall)||0)-(Number(a.current_overall)||0)||a.player_name.localeCompare(b.player_name,"es"));
 const getSlots=()=>FORMATION_SLOTS[formation]||FORMATION_SLOTS["4-3-3"];
 const bestFor=(position,used)=>{
  const group=plannerPositionGroup(position);
  return sorted.find(p=>!used.has(p.id)&&(p.position===position||p.secondary_positions?.includes(position)))||
   sorted.find(p=>!used.has(p.id)&&plannerPositionGroup(p.position)===group)||
   sorted.find(p=>!used.has(p.id))||null;
 };
 const normalise=()=>{
  const slots=getSlots(),used=new Set();
  selected=slots.map((pos,index)=>{
   const current=available.find(p=>p.id===selected[index]);
   if(current&&!used.has(current.id)){used.add(current.id);return current.id}
   if(!autoFillMissing)return "";
   const candidate=bestFor(pos,used);if(candidate)used.add(candidate.id);return candidate?.id||"";
  });
  autoFillMissing=false;
  bench=bench.filter(id=>available.some(p=>p.id===id)&&!used.has(id)).slice(0,7);
 };
 const draw=()=>{
  normalise();
  const slots=getSlots(),used=new Set(selected.filter(Boolean));
  const options=(chosen,excluded)=>'<option value="">— Sin asignar —</option>'+sorted.filter(p=>!excluded.has(p.id)||p.id===chosen).map(p=>'<option value="'+p.id+'" '+(p.id===chosen?"selected":"")+'>'+escapeHtml(p.player_name)+' · '+escapeHtml(p.position||"—")+' · '+(p.current_overall??"—")+'</option>').join("");
  const slotMarkup=["ATT","MID","DEF","POR"].map(group=>{
   const row=slots.map((pos,index)=>({pos,index})).filter(item=>plannerPositionGroup(item.pos)===group);
   if(!row.length)return "";
   return '<div class="planner-pitch-row planner-row-'+group.toLowerCase()+'">'+row.map(({pos,index})=>{
    const chosen=selected[index],candidates=sorted.filter(p=>p.position===pos||p.secondary_positions?.includes(pos)||plannerPositionGroup(p.position)===group);
    const chosenPlayer=players.find(p=>p.id===chosen);
    return '<label class="planner-slot-card"><span class="planner-slot-number">'+String(index+1).padStart(2,"0")+'</span><span class="planner-slot-position">'+pos+'</span><strong class="planner-slot-rating">'+(chosenPlayer?.current_overall??"—")+'</strong>'+(chosenPlayer?'<span class="planner-slot-face">'+pcPlayerFace(chosenPlayer,club)+'</span>':"")+'<select data-planner-slot="'+index+'" aria-label="Jugador para posición '+pos+'">'+options(chosen,used)+'</select><small>'+candidates.length+' opciones</small></label>';
   }).join("")+'</div>';
  }).join("");
  const benchMarkup=Array.from({length:7},(_,i)=>{
   const chosen=bench[i]||"",excluded=new Set([...selected.filter(Boolean),...bench.filter(Boolean).filter((id,index)=>index!==i)]);
   const benchPlayer=players.find(p=>p.id===chosen);
   return '<label class="planner-bench-slot"><span>SUPLENTE '+(i+1)+'</span>'+(benchPlayer?'<span class="planner-bench-face">'+pcPlayerFace(benchPlayer,club)+'</span>':"")+'<select data-planner-bench="'+i+'">'+options(chosen,excluded)+'</select><b>'+(benchPlayer?.current_overall??"—")+'</b></label>';
  }).join("");
  const known=selected.filter(Boolean).map(id=>players.find(p=>p.id===id)).filter(p=>Number.isFinite(Number(p?.current_overall)));
  const average=known.length?(known.reduce((sum,p)=>sum+Number(p.current_overall),0)/known.length).toFixed(1):"—";
  content.innerHTML='<div class="panel-head"><div><h2>SQUAD PLANNER</h2><span class="panel-kicker">PLANIFICA TU PLANTILLA · ONCE Y BANQUILLO INDEPENDIENTES DE LA TÁCTICA ACTIVA</span></div><div class="planner-save-state" id="plannerSaveState">CAMBIOS SIN GUARDAR</div></div>'+
   '<div class="workspace-kpis"><div class="workspace-kpi"><small>DISPONIBLES</small><b>'+available.length+'</b></div><div class="workspace-kpi"><small>ONCE</small><b>'+selected.filter(Boolean).length+'/11</b></div><div class="workspace-kpi"><small>MEDIA CONOCIDA</small><b>'+average+'</b></div><div class="workspace-kpi"><small>SUPLENTES</small><b>'+bench.filter(Boolean).length+'/7</b></div></div>'+
   '<section class="panel planner-board"><div class="planner-toolbar"><label>FORMACIÓN<select id="plannerFormation">'+CAREER_PLANNER_FORMATIONS.map(value=>'<option '+(value===formation?"selected":"")+'>'+value+'</option>').join("")+'</select></label><button class="btn secondary" id="plannerAutoFill">RELLENAR MEJOR ONCE</button><button class="btn secondary" id="plannerClear">VACIAR ONCE</button></div>'+
   '<div class="planner-pitch-wrap"><div class="planner-pitch" id="plannerPitch"><div class="planner-pitch-line"></div><div class="planner-pitch-circle"></div><div class="planner-pitch-box planner-pitch-box-top"></div><div class="planner-pitch-box planner-pitch-box-bottom"></div><div class="planner-pitch-slots">'+slotMarkup+'</div></div></div>'+
   '<div class="planner-section-head"><h3>BANQUILLO</h3><span>7 plazas · no se repiten jugadores</span></div><div class="planner-bench-grid">'+benchMarkup+'</div>'+
   '<div class="workspace-actions"><button class="btn" id="plannerSave">GUARDAR PLANIFICACIÓN</button><button class="btn secondary" data-planner-go-tactics>ABRIR TÁCTICAS</button></div>'+
   '<p class="workspace-note">Los jugadores lesionados se muestran fuera de la selección hasta recibir el alta. La planificación se guarda como propuesta de plantilla. No modifica la táctica activa hasta que decidas aplicarla desde Tácticas.</p></section>'+
   '<div class="panel"><h3>PROFUNDIDAD DE PLANTILLA</h3><p class="workspace-note">Cobertura orientativa por líneas, calculada con los jugadores disponibles.</p>'+
   '<div class="planner-depth-grid">'+[{label:"PORTEROS",group:"POR",target:2},{label:"DEFENSAS",group:"DEF",target:6},{label:"CENTROCAMPISTAS",group:"MID",target:6},{label:"DELANTEROS",group:"ATT",target:4}].map(g=>{const list=available.filter(p=>plannerPositionGroup(p.position)===g.group);return '<div class="planner-depth-card"><b>'+g.label+'</b><strong>'+list.length+' / '+g.target+'</strong><small>'+(list.length<g.target?"Necesita refuerzos":"Cobertura suficiente")+'</small></div>'}).join("")+'</div></div>';
  pcHydrateFaces(content);
  content.querySelector("#plannerFormation").addEventListener("change",event=>{formation=event.target.value;selected=[];bench=[];lineupCleared=false;autoFillMissing=true;draw()});
  content.querySelector("#plannerAutoFill").addEventListener("click",()=>{selected=[];bench=[];lineupCleared=false;autoFillMissing=true;draw()});
  content.querySelector("#plannerClear").addEventListener("click",()=>{selected=getSlots().map(()=>"");bench=[];lineupCleared=true;autoFillMissing=false;draw()});
  content.querySelectorAll("[data-planner-slot]").forEach(select=>select.addEventListener("change",()=>{
   const index=Number(select.dataset.plannerSlot),id=select.value;
   if(id&&selected.some((value,i)=>i!==index&&value===id)){alert("Ese jugador ya está seleccionado en otra posición.");draw();return}
   selected[index]=id;lineupCleared=false;draw();
  }));
  content.querySelectorAll("[data-planner-bench]").forEach(select=>select.addEventListener("change",()=>{
   const index=Number(select.dataset.plannerBench),id=select.value;
   if(id&&(selected.includes(id)||bench.some((value,i)=>i!==index&&value===id))){alert("Un jugador no puede ocupar dos plazas.");draw();return}
   bench[index]=id;draw();
  }));
  content.querySelector("#plannerSave").addEventListener("click",async()=>{
   const button=content.querySelector("#plannerSave"),state=content.querySelector("#plannerSaveState");
   button.disabled=true;button.textContent="GUARDANDO…";state.textContent="GUARDANDO";
   try{
    const plannerState={formation,slots:selected.map((player_id,slot)=>({slot,position:getSlots()[slot],player_id:player_id||null})).filter(slot=>slot.player_id),bench:bench.filter(Boolean),lineup_cleared:lineupCleared,updated_at:new Date().toISOString()};
    const nextSettings={...(c.save.settings||{}),squad_planner:plannerState};
    const {error}=await db.from("career_saves").update({settings:nextSettings}).eq("id",c.save.id).eq("user_id",session.user.id);
    if(error)throw error;
    c.save.settings=nextSettings;state.textContent="PLANIFICACIÓN GUARDADA";button.textContent="GUARDADO ✓";
   }catch(error){state.textContent="ERROR AL GUARDAR";alert("No se pudo guardar la planificación: "+error.message)}
   finally{button.disabled=false}
  });
  content.querySelector("[data-planner-go-tactics]").addEventListener("click",()=>renderWorkspaceTab("tactics"));
 };
 draw();
}
async function renderWorkspaceTab(tab){
 if(!currentCareer)return;activeWorkspaceTab=tab;$("workspaceContent").dataset.tab=tab;
 if(tab==="squad"&&!currentCareer.statsLoaded){
  const career=currentCareer;
  $("workspaceContent").innerHTML='<div class="empty">Cargando estadísticas de la plantilla…</div>';
  const {data,error}=await loadAllRows(()=>db.from("career_player_season_stats").select("player_id,appearances,goals,assists,average_rating").eq("competition_slug",career.save.settings?.competition_slug||"").eq("season",career.save.settings?.source_season||"").order("player_id",{ascending:true}));
  if(currentCareer!==career||activeWorkspaceTab!==tab)return;
  if(error){$("workspaceContent").textContent="No se pudieron cargar las estadísticas: "+error.message;return;}
  career.stats=data||[];career.statsLoaded=true;
 }
 document.querySelectorAll("#workspaceTabs button").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));
 const c=currentCareer,club=c.managerClub,players=c.players.filter(p=>p.club_id===club?.id);
 const next=nextUserFixture(),clubById=new Map(c.clubs.map(x=>[x.id,x]));
 const content=$("workspaceContent");
 if(tab==="inbox"){
  const messages=[];
  if(next){const opponent=clubById.get(next.home_club_id===club.id?next.away_club_id:next.home_club_id);messages.push({type:"PARTIDO",title:"Próximo compromiso",body:"Te enfrentas a "+(opponent?.club_name||"un rival")+" el "+new Date(next.kickoff_at).toLocaleDateString("es-ES")+". Prepara la alineación y revisa el estado físico.",tab:"tactics",priority:"high",clubId:opponent?.id});}
  const dateNow=new Date((c.save.game_date||new Date().toISOString().slice(0,10))+"T12:00:00Z");
  const contractLimit=dateNow.getTime()+180*86400000,expiring=[],tired=[],unhappy=[];
  for(const p of players){
   if(p.contract_until&&new Date(p.contract_until+"T00:00:00Z").getTime()<=contractLimit&&expiring.length<6)expiring.push(p);
   const fitness=Number(p.fitness??100),morale=Number(p.morale??75);
   if(fitness<55)tired.push(p);
   if(morale<45)unhappy.push(p);
  }
  expiring.forEach(p=>messages.push({type:"CONTRATOS",title:"Contrato próximo a vencer",body:p.player_name+" termina contrato el "+new Date(p.contract_until+"T00:00:00Z").toLocaleDateString("es-ES")+". Decide si renuevas o escuchas ofertas.",tab:"contracts",priority:"high",player:p}));
  tired.sort((a,b)=>(a.fitness||0)-(b.fitness||0)).slice(0,4).forEach(p=>messages.push({type:"FÍSICO",title:"Jugador con fatiga",body:p.player_name+" tiene "+Math.round(Number(p.fitness))+" puntos de forma física. Valora darle descanso.",tab:"squad",priority:"medium",player:p}));
  unhappy.sort((a,b)=>(a.morale||0)-(b.morale||0)).slice(0,4).forEach(p=>messages.push({type:"VESTUARIO",title:"Moral baja",body:p.player_name+" atraviesa un momento anímico delicado. Revisa su situación en el equipo.",tab:"squad",priority:"medium",player:p}));
  if(Number(club.budget||0)<Math.max(250000,Number(challengeRulesFor(c.save.settings.challenge||{}).reward||0)*.15))messages.push({type:"ECONOMÍA",title:"Presupuesto bajo",body:"La tesorería está ajustada. Controla salarios y gastos antes de cerrar operaciones.",tab:"contracts",priority:"medium",clubId:club.id});
  const ch=c.save.settings.challenge,last=ch?.last_result;
  if(ch?.active&&last)messages.push({type:"DIRECTIVA",title:last.success?"La directiva está satisfecha":"La directiva ha aplicado consecuencias",body:last.success?"Objetivos cumplidos. Recompensa: "+formatMoney(last.reward||0)+".":"Se ha registrado una sanción de "+formatMoney(last.penalty||0)+". La temporada continúa con nuevos objetivos.",tab:"challenge",priority:last.success?"low":"high",clubId:club.id});
  const playersById=new Map(c.players.map(p=>[p.id,p]));
  c.offers.slice(0,5).forEach(o=>messages.push({player:playersById.get(o.player_id),type:"MERCADO",title:"Movimiento en el mercado",body:(playersById.get(o.player_id)?.player_name||"Un jugador")+" · "+formatMoney(o.fee)+" · "+String(o.status||"").toUpperCase()+".",tab:"market",priority:"low"}));
  if(!messages.length)messages.push({type:"CLUB",title:"Todo bajo control",body:"No hay asuntos urgentes. Puedes revisar la plantilla, preparar el siguiente partido o explorar el mercado.",tab:"overview",priority:"low",clubId:club.id});
  const urgentCount=messages.filter(m=>m.priority==="high").length;
  content.innerHTML='<section class="inbox-editorial-hero"><div class="inbox-hero-copy"><span class="career-eyebrow">PELOTA CALIENTE · REDACCIÓN DEL CLUB</span><h2>EL DESPACHO</h2><p>Lo que sucede dentro y fuera del terreno de juego.</p></div><div class="inbox-hero-count"><strong>'+messages.length+'</strong><span>ASUNTOS<br>REGISTRADOS</span></div><div class="inbox-hero-footer"><span>'+urgentCount+' PRIORITARIOS</span><span>'+escapeHtml(c.save.current_season||"TEMPORADA ACTUAL")+'</span><span>'+escapeHtml(club.club_name||"TU CLUB")+'</span></div></section>'+
  '<section class="inbox-toolbar"><div class="inbox-toolbar-title"><span class="career-eyebrow">ACTUALIDAD Y COMUNICACIONES</span><h3>Bandeja del club</h3></div><input id="inboxSearch" type="search" placeholder="Buscar noticia o jugador…" aria-label="Buscar en el despacho" enterkeyhint="search" autocomplete="off"></section>'+
  '<div class="inbox-filters" role="group" aria-label="Filtrar avisos"><button class="active" data-inbox-filter="all">TODOS <b>'+messages.length+'</b></button><button data-inbox-filter="high">PRIORITARIOS <b>'+urgentCount+'</b></button><button data-inbox-filter="medium">REVISAR <b>'+messages.filter(m=>m.priority==="medium").length+'</b></button><button data-inbox-filter="low">INFORMACIÓN <b>'+messages.filter(m=>m.priority==="low").length+'</b></button></div>'+
  '<section class="inbox-news-list" id="inboxNewsList">'+messages.map((m,i)=>'<article class="inbox-news-card priority-'+m.priority+'" data-inbox-priority="'+m.priority+'" data-inbox-search="'+escapeHtml((m.type+" "+m.title+" "+m.body).toLocaleLowerCase("es"))+'"><div class="inbox-news-rail"><span>'+(String(i+1).padStart(2,"0"))+'</span><i></i></div>'+(m.player?'<div class="pc-inbox-identity">'+pcPlayerFace(m.player,clubById.get(m.player.club_id)||club,{fallbackHtml:playerAvatar(m.player)||undefined})+'</div>':'<div class="pc-inbox-club-id" aria-hidden="true">'+clubCrestMarkup(clubById.get(m.clubId)||club)+pcKitSvg(clubById.get(m.clubId)||club,"home")+'</div>')+'<div class="inbox-news-content"><div class="inbox-news-meta"><span class="inbox-news-category">'+escapeHtml(m.type)+'</span><span class="inbox-priority-label">'+(m.priority==="high"?"ATENCIÓN INMEDIATA":m.priority==="medium"?"REQUIERE SEGUIMIENTO":"COMUNICADO")+'</span></div><h4>'+escapeHtml(m.title)+'</h4><p>'+escapeHtml(m.body)+'</p><button class="inbox-open-link" data-open-tab="'+m.tab+'">IR A '+escapeHtml(m.tab==="tactics"?"PREPARACIÓN":m.tab==="contracts"?"CONTRATOS":m.tab==="squad"?"PLANTILLA":m.tab==="market"?"MERCADO":m.tab==="challenge"?"DIRECTIVA":"SECCIÓN")+' <span>→</span></button></div></article>').join("")+'<div class="inbox-no-results" id="inboxNoResults" hidden>No hay comunicados que coincidan con el filtro.</div></section>';
  const applyInboxFilters=()=>{const q=$("inboxSearch").value.trim().toLocaleLowerCase("es"),filter=content.querySelector("[data-inbox-filter].active")?.dataset.inboxFilter||"all";let count=0;content.querySelectorAll(".inbox-news-card").forEach(card=>{const show=(filter==="all"||card.dataset.inboxPriority===filter)&&card.dataset.inboxSearch.includes(q);card.hidden=!show;if(show)count++;});$("inboxNoResults").hidden=count>0;};
  pcHydrateFaces(content);
  content.querySelectorAll("[data-inbox-filter]").forEach(button=>button.addEventListener("click",()=>{content.querySelectorAll("[data-inbox-filter]").forEach(x=>x.classList.toggle("active",x===button));applyInboxFilters();}));
  $("inboxSearch").addEventListener("input",applyInboxFilters);
  content.addEventListener("click",event=>{const button=event.target.closest("[data-open-tab]");if(button)renderWorkspaceTab(button.dataset.openTab);});
 }else if(tab==="planner"){
  renderCareerSquadPlanner(c,club,players,content);
 }else if(tab==="overview"){
  const opponent=next?clubById.get(next.home_club_id===club.id?next.away_club_id:next.home_club_id):null;
  const clubPlayers=[...players].sort((a,b)=>(b.current_overall??0)-(a.current_overall??0)).slice(0,8);
   const playerStrip=clubPlayers.map(p=>'<button class="career-hero-player" type="button" data-player-sheet="'+p.id+'"><span class="career-hero-player-photo">'+pcPlayerFace(p,club,{creditVisible:true})+'</span><span class="career-hero-player-info"><b>'+escapeHtml(p.player_name)+'</b><small>'+escapeHtml(p.position||"JUGADOR")+' · '+(p.current_overall??"—")+'</small></span></button>').join("");
  const home=next?clubById.get(next.home_club_id):club,away=next?clubById.get(next.away_club_id):opponent;
  const nextDate=next?.kickoff_at?new Date(next.kickoff_at).toLocaleDateString("es-ES",{weekday:"long",day:"numeric",month:"long"}):"Calendario al día";
  const tableNow=standings(),clubRank=tableNow.findIndex(x=>x.id===club.id),playedFixtures=c.fixtures.filter(f=>f.status==="finished"&&(f.home_club_id===club.id||f.away_club_id===club.id)).sort((a,b)=>new Date(b.kickoff_at)-new Date(a.kickoff_at));
  const recentFixtures=playedFixtures.slice(0,5),form=recentFixtures.map(f=>{const home=f.home_club_id===club.id,forGoals=Number(home?f.home_score:f.away_score),against=Number(home?f.away_score:f.home_score);return forGoals>against?"W":forGoals===against?"D":"L";});
  const formMarkup=form.length?form.map(x=>'<span class="career-form-dot form-'+x+'">'+(x==="W"?"V":x==="D"?"E":"D")+'</span>').join(""):'<span class="career-form-empty">Aún sin partidos disputados</span>';
  const recentMarkup=recentFixtures.length?recentFixtures.map(f=>{const home=f.home_club_id===club.id,opp=clubById.get(home?f.away_club_id:f.home_club_id),gf=Number(home?f.home_score:f.away_score),ga=Number(home?f.away_score:f.home_score);return '<article class="career-recent-result"><div><small>'+escapeHtml(f.round_label||"JORNADA")+'</small><b>'+escapeHtml(opp?.club_name||"Rival")+'</b><span>'+new Date(f.kickoff_at).toLocaleDateString("es-ES",{day:"2-digit",month:"short"})+'</span></div><strong class="'+(gf>ga?"result-win":gf===ga?"result-draw":"result-loss")+'">'+gf+' - '+ga+'</strong></article>';}).join(""):'<div class="career-recent-empty">Cuando juegues tus primeros partidos, aquí aparecerán los resultados y la evolución de tu equipo.</div>';
  const miniRows=[...tableNow.slice(0,3)];if(clubRank>=3&&clubRank<tableNow.length)miniRows.push(tableNow[clubRank]);
  const miniTable=miniRows.length?miniRows.map(row=>{const rank=tableNow.findIndex(x=>x.id===row.id)+1;return '<div class="career-mini-league-row '+(row.id===club.id?'is-user':'')+'"><span>'+rank+'</span>'+clubCrestMarkup(row)+pcKitSvg(row,"home")+'<b>'+escapeHtml(row.club_name)+'</b><strong>'+Number(row.points||0)+' pts</strong></div>';}).join(""):'<div class="career-recent-empty">La clasificación aparecerá cuando haya equipos cargados.</div>';
  const pcGameDate=c.save.game_date?new Date(c.save.game_date+"T12:00:00Z").toLocaleDateString("es-ES",{weekday:"long",day:"numeric",month:"long",year:"numeric"}):"";
  const pcChallenge=c.save.settings?.challenge,pcObjective=pcChallenge?.active?challengeRulesFor(pcChallenge).objectivePosition:null;
  const pcObjectiveText=pcObjective?("Terminar entre los "+pcObjective+" primeros"):"Sin objetivo de directiva activo";
  const pcObjectiveState=pcObjective&&clubRank>=0?(clubRank+1<=pcObjective?"EN CAMINO ✓":"FUERA DE OBJETIVO ⚠"):"";
  const pcHub='<section class="pc-hub-strip"><div class="pc-hub-date"><small>'+escapeHtml((c.save.current_season||"TEMPORADA").toString().toUpperCase())+'</small><b>'+escapeHtml(pcGameDate)+'</b></div><div class="pc-hub-objective"><small>OBJETIVO DE LA DIRECTIVA</small><b>'+escapeHtml(pcObjectiveText)+'</b>'+(pcObjectiveState?'<span>'+pcObjectiveState+'</span>':'')+'</div></section>';
  content.innerHTML=pcHub+'<section class="career-game-hero">'+
   '<div class="career-game-hero-copy"><span class="career-eyebrow">CENTRO DE MANDO · '+escapeHtml(c.save.current_season||"TEMPORADA")+'</span><h2>BIENVENIDO A<br><em>'+escapeHtml(club.club_name||c.save.save_name)+'</em></h2><p>Tu club. Tu vestuario. Tu historia. Cada decisión cuenta.</p><div class="career-game-hero-actions"><button class="btn" data-go-tab="squad">ENTRAR EN LA PLANTILLA</button><button class="btn secondary" data-go-tab="tactics">PREPARAR EQUIPO</button></div></div>'+
   '<div class="career-game-hero-stadium"><div class="career-stadium-lights"></div><div class="career-stadium-crowd"></div><div class="career-stadium-pitch"><i></i><b></b></div><div class="career-stadium-caption"><strong>'+escapeHtml(club.club_name||c.save.save_name)+'</strong><span>EL CAMINO EMPIEZA AQUÍ</span></div></div></section>'+
   '<div class="career-game-dashboard">'+
   '<section class="career-match-feature"><div class="career-feature-head"><span>PRÓXIMO PARTIDO</span><small>'+escapeHtml(nextDate.toUpperCase())+'</small></div>'+
   (next?'<div class="career-match-teams"><div class="career-match-team">'+clubCrestMarkup(home)+(home?pcKitSvg(home,"home"):"")+'<b>'+escapeHtml(home?.club_name||"Local")+'</b></div><div class="career-match-vs"><strong>VS</strong><small>JORNADA '+(next.round||"")+'</small></div><div class="career-match-team">'+clubCrestMarkup(away)+(away?pcKitSvg(away,"away"):"")+'<b>'+escapeHtml(away?.club_name||"Visitante")+'</b></div></div><button class="btn career-match-play" id="playNext">▶ JUGAR PARTIDO</button>':'<div class="career-no-fixture">No hay encuentros pendientes. Revisa el calendario de tu temporada.</div>')+
   '</section><section class="career-season-stats"><div><small>POSICIÓN</small><b>'+(clubRank>=0?clubRank+1:"—")+'º</b></div><div><small>PUNTOS</small><b>'+(club.points||0)+'</b></div><div><small>JUGADORES</small><b>'+players.length+'</b></div><div><small>PRESUPUESTO</small><b>'+formatMoney(club.budget)+'</b></div></section></div>'+
   '<section class="career-form-panel"><div class="career-form-heading"><div><span class="career-eyebrow">ESTADO DE FORMA</span><h3>Últimos resultados</h3></div><div class="career-form-dots">'+formMarkup+'</div></div><div class="career-recent-results">'+recentMarkup+'</div><button class="career-text-link" data-go-tab="calendar">CONSULTAR CALENDARIO →</button></section>'+
   '<section class="career-mini-league"><div class="career-feature-head"><span>ASÍ VA LA LIGA</span><button class="career-text-link" data-go-tab="league">CLASIFICACIÓN COMPLETA →</button></div><div class="career-mini-league-list">'+miniTable+'</div></section>'+
   '<section class="career-players-feature"><div class="career-feature-head"><span>LOS PROTAGONISTAS</span><button class="career-text-link" data-go-tab="squad">VER TODA LA PLANTILLA →</button></div><div class="career-hero-player-strip">'+(playerStrip||'<p class="workspace-note">La plantilla aparecerá aquí cuando esté cargada.</p>')+'</div></section>'+
   '<div class="career-shortcuts career-shortcuts-a"><button data-go-tab="inbox"><b>✉</b><span>DESPACHO</span></button><button data-go-tab="planner"><b>▦</b><span>ONCE Y BANQUILLO</span></button><button data-go-tab="market"><b>⇄</b><span>FICHAJES</span></button><button data-go-tab="calendar"><b>▣</b><span>CALENDARIO</span></button></div>'+'<div class="career-shortcuts career-shortcuts-b"><button data-go-tab="training"><b>🏃</b><span>ENTRENAMIENTO</span></button><button data-go-tab="academy"><b>🌱</b><span>CANTERA</span></button><button data-go-tab="facilities"><b>🏟</b><span>INSTALACIONES</span></button><button data-go-tab="contracts"><b>✍</b><span>CONTRATOS</span></button></div>';
  $("playNext")?.addEventListener("click",simulateNextMatch);
  const pcStars=content.querySelector(".career-players-feature"),pcHero=content.querySelector(".career-game-hero");
  if(pcStars&&pcHero)pcHero.after(pcStars);
  if(pcHero){
   const tasks=document.createElement("nav");tasks.className="pc-tasks";tasks.setAttribute("aria-label","Tareas");
   tasks.innerHTML='<button data-pc-task="market">🔭 Asignar cazatalentos</button><button data-pc-task="contracts">💰 Finanzas</button><button data-pc-task="stats">⭐ Equipo del mes</button><button data-pc-task="challenge">🎯 Objetivos</button><button data-pc-task="inbox">✉ Despacho</button>';
   pcHero.before(tasks);
   tasks.addEventListener("click",e=>{const b=e.target.closest("[data-pc-task]");if(b)renderWorkspaceTab(b.dataset.pcTask);});
  }
  const pcSortedXI=players.filter(p=>!isPlayerInjured(p)).sort((a,b)=>(Number(b.current_overall)||0)-(Number(a.current_overall)||0));
  const pcPlanner=c.save.settings?.squad_planner||null;
  const pcFormation=pcPlanner?.formation||"4-3-3";
  const pcFormationSlots=FORMATION_SLOTS[pcFormation]||FORMATION_SLOTS["4-3-3"];
  const pcSavedSlots=pcPlanner?.slots||[];
  const pcHasPlanner=!!pcPlanner;
  const pcUsedXI=new Set();
  const pcRowsXI=["ATT","MID","DEF","POR"].map(group=>{
   const slots=pcFormationSlots.map((position,index)=>({position,index})).filter(slot=>plannerPositionGroup(slot.position)===group);
   return slots.map(({index})=>{
    const saved=pcSavedSlots.find((slot,slotIndex)=>Number(slot.slot??slotIndex)===index);
    const player=saved?.player_id?players.find(p=>String(p.id)===String(saved.player_id)&&!isPlayerInjured(p)):null;
    if(!player||pcUsedXI.has(String(player.id)))return null;
    pcUsedXI.add(String(player.id));return player;
   }).filter(Boolean);
  }).filter(row=>row.length);
  // Solo se propone automáticamente el mejor once si aún no existe una planificación guardada.
  // Si el usuario ha vaciado y guardado el once, el resumen respeta esa elección.
  if(!pcHasPlanner){
   const used=new Set();
   pcRowsXI.splice(0,pcRowsXI.length,...[["ATT",3],["MID",3],["DEF",4],["POR",1]].map(([group,count])=>pcSortedXI.filter(p=>!used.has(String(p.id))&&plannerPositionGroup(p.position)===group).slice(0,count).map(p=>{used.add(String(p.id));return p})));
  }
  const pcXI=pcRowsXI.flat();
  if(pcXI.length&&pcStars){
   const panel=document.createElement("section");panel.className="pc-lineup-panel pc-lineup-pitch-panel";
   const pcPlayerBtn=p=>'<button class="pc-lineup-player" type="button" data-player-sheet="'+p.id+'">'+pcPlayerFace(p,club)+'<span><b>'+escapeHtml(p.player_name||"Jugador")+'</b><small>'+escapeHtml(p.position||"")+'</small></span><span class="pc-lineup-ovr">'+(p.current_overall??"—")+'</span></button>';
   panel.innerHTML='<div class="pc-lineup-head"><h3>⚽ TU ONCE · '+escapeHtml(pcFormation)+'</h3><button class="career-text-link" data-go-tab="planner">EDITAR ALINEACIÓN →</button></div><div class="pc-pitch-rows">'+
    pcRowsXI.map(row=>'<div class="pc-pitch-row">'+row.map(pcPlayerBtn).join("")+"</div>").join("")+"</div>"+
    '<div class="pc-tier-legend" aria-label="Color de carta segun media"><span class="pc-tier-bronze">BRONCE</span><span class="pc-tier-silver">PLATA 65+</span><span class="pc-tier-gold">ORO 75+</span><span class="pc-tier-elite">ELITE 85+</span><span class="pc-tier-icon">ICONO 90+</span></div>';
   pcStars.after(panel);
   const pcTier=o=>pcCardTier(o);
   panel.querySelectorAll(".pc-lineup-player").forEach((el,i)=>el.classList.add(pcTier(Number(pcXI[i]?.current_overall)||0)));
   content.querySelectorAll(".career-hero-player").forEach((el,i)=>el.classList.add(pcTier(Number(clubPlayers[i]?.current_overall)||0)));
   const pcFormPts=form.reduce((s,x)=>s+(x==="W"?3:x==="D"?1:0),0);
   const pcConfidence=Math.max(5,Math.min(98,Math.round(55+(clubRank>=0?(10-clubRank)*3:0)+(form.length?pcFormPts/(form.length*3)*30-15:0))));
   const board=document.createElement("section");board.className="pc-board";
   board.innerHTML='<h3>🤝 CONFIANZA DE LA DIRECTIVA · '+pcConfidence+'%</h3><div class="pc-board-bar"><div class="pc-board-fill" style="width:'+pcConfidence+'%"></div></div><small>'+(pcConfidence>=75?"La directiva está encantada con tu gestión.":pcConfidence>=50?"Confianza estable: sigue sumando para reforzar tu puesto.":"La directiva está nerviosa: necesitas resultados ya.")+'</small>';
   panel.after(board);
   const awards=document.createElement("section");awards.className="pc-lineup-panel";
   awards.innerHTML='<div class="pc-lineup-head"><h3>🏆 PREMIOS DE TEMPORADA</h3><button class="career-text-link" data-pc-awards>VER ESTADÍSTICAS →</button></div><p class="workspace-note">Bota de Oro, mejor jugador y guante de oro se decidirán con las estadísticas de la temporada.</p>';
   panel.after(awards);
   awards.querySelector("[data-pc-awards]")?.addEventListener("click",()=>renderWorkspaceTab("stats"));
   const pcBest=pcXI[0];
   if(pcBest){
    const foco=document.createElement("section");foco.className="pc-foco";
     foco.innerHTML=pcPlayerFace(pcBest,club,{creditVisible:true})+
     '<div><h3>FOCO</h3><b>'+escapeHtml(pcBest.player_name||"Jugador")+'</b><small>'+escapeHtml(club.club_name||"")+" · "+escapeHtml(pcBest.position||"")+'</small></div>'+
     '<div class="pc-foco-ovr"><strong>'+(pcBest.current_overall??"—")+'</strong><small>MEDIA</small></div>';
    panel.after(foco);
    const pcExpiring=players.filter(p=>p.contract_until&&String(p.contract_until).slice(0,4)<="2027").slice(0,5);
    const pcUnhappy=players.filter(p=>Number(p.morale??100)<50).slice(0,5);
    if(pcExpiring.length||pcUnhappy.length){
     const alerts=document.createElement("section");alerts.className="pc-alerts";
     alerts.innerHTML="<h3>⚠ AVISOS DEL VESTUARIO</h3><ul>"+
      pcExpiring.map(p=>"<li>Contrato por vencer: <b>"+escapeHtml(p.player_name||"Jugador")+"</b> ("+escapeHtml(String(p.contract_until).slice(0,10))+")</li>").join("")+
      pcUnhappy.map(p=>"<li>Moral baja: <b>"+escapeHtml(p.player_name||"Jugador")+"</b> ("+Math.round(Number(p.morale))+"/100)</li>").join("")+
      '</ul><button class="career-text-link" data-pc-alerts-contracts>REVISAR CONTRATOS →</button>';
     foco.after(alerts);
     alerts.querySelector("[data-pc-alerts-contracts]")?.addEventListener("click",()=>renderWorkspaceTab("contracts"));
    }
    const pcAvg=(arr,key)=>arr.length?Math.round(arr.reduce((s,x)=>s+(Number(x[key])||0),0)/arr.length):0;
    const pcInjured=players.filter(x=>x.injury_status&&String(x.injury_status).toLowerCase()!=="fit"&&String(x.injury_status).toLowerCase()!=="available");
    const status=document.createElement("section");status.className="pc-squad-status";
    status.innerHTML='<h3>🩺 ESTADO DE LA PLANTILLA</h3><div class="pc-squad-grid">'+
     '<div><small>MEDIA DEL ONCE</small><b>'+pcAvg(pcXI,"current_overall")+'</b></div>'+
     '<div><small>FORMA FÍSICA</small><b>'+pcAvg(players,"fitness")+'</b></div>'+
     '<div><small>MORAL</small><b>'+pcAvg(players,"morale")+'</b></div>'+
     '<div><small>LESIONADOS</small><b>'+pcInjured.length+'</b></div></div>'+
     (pcInjured.length?'<p class="pc-squad-injured">🚑 '+pcInjured.slice(0,5).map(x=>escapeHtml(x.player_name||"Jugador")+" ("+escapeHtml(x.development?.injury?.type||"Lesión")+", "+injuryWeeksRemaining(x)+" sem.)").join(" · ")+'</p>':'<p class="pc-squad-injured" style="color:#9fe8c0">✅ Sin lesionados. Plantilla al completo.</p>');
    foco.after(status);
    const pcUpcoming=c.fixtures.filter(f=>f.status!=="finished"&&(f.home_club_id===club.id||f.away_club_id===club.id)).sort((a,b)=>new Date(a.kickoff_at)-new Date(b.kickoff_at)).slice(0,3);
    if(pcUpcoming.length){
     const up=document.createElement("section");up.className="pc-lineup-panel";
     up.innerHTML='<div class="pc-lineup-head"><h3>📅 PRÓXIMOS PARTIDOS</h3><button class="career-text-link" data-pc-calendar>CALENDARIO →</button></div>'+
      pcUpcoming.map(f=>{const home=f.home_club_id===club.id,opp=clubById.get(home?f.away_club_id:f.home_club_id),when=f.kickoff_at?new Date(f.kickoff_at).toLocaleDateString("es-ES",{weekday:"short",day:"numeric",month:"short"}):"";
       return '<p class="workspace-note">'+(home?"🏠":"✈️")+" <b>"+escapeHtml(club.club_name||"")+"</b> vs <b>"+escapeHtml(opp?.club_name||"Rival")+"</b> · "+escapeHtml(when)+(f.round_label?" · "+escapeHtml(f.round_label):"")+"</p>";}).join("");
     status.after(up);
     up.querySelector("[data-pc-calendar]")?.addEventListener("click",()=>renderWorkspaceTab("calendar"));
    }
    const pcFormAll=playedFixtures.map(f=>{const gf=Number(f.home_club_id===club.id?f.home_score:f.away_score),ga=Number(f.home_club_id===club.id?f.away_score:f.home_score);return gf>ga?"W":gf===ga?"D":"L";});
    const pcStreakType=pcFormAll[0]||"",pcStreakCount=pcFormAll.findIndex(x=>x!==pcStreakType);
    const pcStreakLen=pcStreakType?(pcStreakCount===-1?pcFormAll.length:pcStreakCount):0;
    const pcStreakLabel=pcStreakType==="W"?"victorias seguidas":pcStreakType==="D"?"empates seguidos":pcStreakType==="L"?"derrotas seguidas":"sin partidos";
    const pcUnbeaten=pcFormAll.findIndex(x=>x==="L"),pcUnbeatenLen=pcUnbeaten===-1?pcFormAll.length:pcUnbeaten;
    const pcGoalsFor=playedFixtures.reduce((sum,f)=>sum+Number(f.home_club_id===club.id?f.home_score:f.away_score),0);
    const pcGoalsAgainst=playedFixtures.reduce((sum,f)=>sum+Number(f.home_club_id===club.id?f.away_score:f.home_score),0);
    const pcCleanSheets=playedFixtures.filter(f=>Number(f.home_club_id===club.id?f.away_score:f.home_score)===0).length;
    const pcSeasonKey=String(c.save.current_season||c.save.season||"Temporada actual");
    const pcScorers=players.map(pl=>({pl,st:(pl.development?.careerStats||[]).find(row=>row.season===pcSeasonKey)})).filter(x=>x.st&&(Number(x.st.goals)||Number(x.st.assists))).sort((a,b)=>(Number(b.st.goals)||0)-(Number(a.st.goals)||0)||(Number(b.st.assists)||0)-(Number(a.st.assists)||0)).slice(0,5);
    const streak=document.createElement("section");streak.className="pc-streak";
    streak.innerHTML='<h3>\u{1F525} RACHA Y GOLEADORES</h3><div class="pc-streak-grid">'+
     '<div><small>RACHA ACTUAL</small><b>'+(pcStreakLen||"—")+'</b><small>'+pcStreakLabel+'</small></div>'+
     '<div><small>IMBATIDO</small><b>'+(pcFormAll.length?pcUnbeatenLen:"—")+'</b><small>partidos sin perder</small></div>'+
     '<div><small>GOLES A FAVOR</small><b>'+pcGoalsFor+'</b><small>en '+playedFixtures.length+' partidos</small></div>'+
     '<div><small>GOLES EN CONTRA</small><b>'+pcGoalsAgainst+'</b><small>'+pcCleanSheets+' porterías a cero</small></div></div>'+
     (pcScorers.length?'<ol class="pc-streak-scorers">'+pcScorers.map(x=>'<li><b>'+escapeHtml(x.pl.player_name||"Jugador")+'</b> · '+(Number(x.st.goals)||0)+' goles · '+(Number(x.st.assists)||0)+' asistencias</li>').join("")+'</ol>':'<p class="pc-streak-empty">Aún no hay goles registrados esta temporada. Juega partidos para estrenar la tabla de goleadores.</p>')+
     '<button class="career-text-link" data-pc-streak-stats>VER ESTADÍSTICAS →</button>';
    (content.querySelector(".pc-board")||status).after(streak);
    streak.querySelector("[data-pc-streak-stats]")?.addEventListener("click",()=>renderWorkspaceTab("stats"));
   }
   panel.querySelector("[data-go-tab]")?.addEventListener("click",()=>renderWorkspaceTab("planner"));
  }
   content.querySelectorAll("[data-go-tab]").forEach(b=>b.addEventListener("click",()=>renderWorkspaceTab(b.dataset.goTab)));
   content.querySelectorAll("[data-player-sheet]").forEach(b=>b.addEventListener("click",()=>openPlayerSheet(b.dataset.playerSheet)));
   pcHydrateFaces(content);
 }else if(tab==="squad"){
  const sorted=[...players].sort((a,b)=>(b.current_overall??0)-(a.current_overall??0)||a.player_name.localeCompare(b.player_name,"es"));
  const initials=p=>String(p.player_name||"").split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase();
   const avatar=p=>pcPlayerFace(p,club,{creditVisible:true,fallbackHtml:playerAvatar(p)||undefined});
  const statsByPlayer=new Map(c.stats.map(stat=>[stat.player_id,stat]));
  const card=p=>{const careerStat=(p.development?.careerStats||[]).find(row=>row.season===String(c.save.current_season||c.save.season||"Temporada actual")),stat=careerStat||statsByPlayer.get(p.source_player_id),fit=Math.max(0,Math.min(100,Number(p.fitness??100))),mor=Math.max(0,Math.min(100,Number(p.morale??75))),rating=p.current_overall??null,potential=p.potential??null;
   return '<article class="squad-card '+pcCardTier(rating)+'" data-tier="'+escapeHtml(pcCardTierLabel(rating))+'" data-name="'+escapeHtml(p.player_name.toLowerCase())+'" data-position="'+escapeHtml(p.position||"")+'" data-rating="'+(Number.isFinite(Number(rating))?Number(rating):-1)+'" data-value="'+(Number(p.market_value)||0)+'" data-age="'+(Number(p.age)||999)+'"><div class="squad-card-top"><div class="squad-avatar">'+avatar(p)+'</div><div class="squad-player-main"><small>'+escapeHtml(p.position||"JUGADOR")+' · '+(p.age??"—")+' AÑOS</small><b>'+escapeHtml(p.player_name)+'</b><span>'+(p.is_user_created?'TU FUTBOLISTA':(p.nationality?escapeHtml(p.nationality):'PRIMER EQUIPO'))+'</span></div><div class="squad-overall"><strong>'+(rating??"—")+'</strong><small>MEDIA</small></div></div>'+
   '<div class="squad-card-ratings"><div><small>POTENCIAL</small><b>'+(potential??"—")+'</b></div><div><small>PARTIDOS</small><b>'+(stat?.appearances??"—")+'</b></div><div><small>GOLES</small><b>'+(stat?.goals??"—")+'</b></div><div><small>ASIST.</small><b>'+(stat?.assists??"—")+'</b></div><div><small>NOTA</small><b>'+(stat?.average_rating??"—")+'</b></div></div>'+
   '<div class="squad-meter-row"><span>FÍSICO</span><b>'+fit+'</b><div class="squad-meter"><i style="width:'+fit+'%"></i></div><span>MORAL</span><b>'+mor+'</b><div class="squad-meter morale"><i style="width:'+mor+'%"></i></div></div>'+'<div class="squad-card-actions"><button class="btn secondary" data-player-sheet="'+p.id+'">VER FICHA COMPLETA</button>'+
   (c.save.settings?.challenge?.active&&c.save.settings.challenge.star_sale_required&&!c.save.settings.challenge.star_sale_completed&&p.source_player_id===c.save.settings.challenge.star_player_source_id?'<button class="btn secondary squad-sell" data-sell-challenge-star>VENDER POR EL RETO</button>':'')+'</div></article>';
  };
  content.innerHTML='<div class="panel-head"><h2>PRIMER EQUIPO</h2><span class="panel-kicker">'+players.length+' FUTBOLISTAS · PLANTILLA</span></div>'+
   '<div class="squad-toolbar"><input id="squadSearch" type="search" placeholder="Buscar futbolista..." aria-label="Buscar futbolista" enterkeyhint="search" autocomplete="off"><select id="squadPosition" aria-label="Filtrar por posición"><option value="">Todas las posiciones</option>'+[...new Set(players.map(p=>p.position).filter(Boolean))].sort().map(pos=>'<option value="'+escapeHtml(pos)+'">'+escapeHtml(pos)+'</option>').join("")+'</select><select id="squadSort" aria-label="Ordenar plantilla"><option value="rating">Ordenar: media</option><option value="value">Ordenar: valor</option><option value="age">Ordenar: edad</option><option value="name">Ordenar: nombre</option></select><span id="squadCount">'+players.length+' jugadores</span></div>'+
   '<div class="squad-grid" id="squadCards">'+sorted.map(card).join("")+'</div>'+
   '<div id="playerSheetHost"></div>'+
    '<p class="workspace-note">Cada carta lleva la cara libre verificada de Wikimedia Commons (autor y licencia en la propia carta) o, si no se verifica, iniciales con el escudo y la equipación de tu club. Las medias y el potencial solo aparecen cuando existe una valoración autorizada y verificada.</p>';
  const filterSquad=()=>{const q=$("squadSearch").value.trim().toLocaleLowerCase("es"),pos=$("squadPosition").value,sort=$("squadSort").value,cards=[...content.querySelectorAll(".squad-card")];let shown=0;cards.sort((a,b)=>{if(sort==="value")return Number(b.dataset.value)-Number(a.dataset.value);if(sort==="age")return Number(a.dataset.age)-Number(b.dataset.age);if(sort==="name")return a.dataset.name.localeCompare(b.dataset.name,"es");return Number(b.dataset.rating)-Number(a.dataset.rating);});const fragment=document.createDocumentFragment();cards.forEach(el=>{const visible=el.dataset.name.includes(q)&&(!pos||el.dataset.position===pos);el.hidden=!visible;if(visible)shown++;fragment.appendChild(el);});$("squadCards").appendChild(fragment);$("squadCount").textContent=shown+" jugadores";};
  $("squadSearch").addEventListener("input",filterSquad);$("squadPosition").addEventListener("change",filterSquad);$("squadSort").addEventListener("change",filterSquad);
   pcHydrateFaces(content);
   $("squadCards").addEventListener("click",event=>{
   const sheetButton=event.target.closest("[data-player-sheet]");
   if(sheetButton){openPlayerSheet(sheetButton.dataset.playerSheet);return;}
   if(event.target.closest("[data-sell-challenge-star]"))sellChallengeStar();
  });
 }else if(tab==="academy"){
  const youth=players.filter(p=>["academy","newgen"].includes(p.development?.origin)).sort((a,b)=>(b.potential??0)-(a.potential??0));
  const young=players.filter(p=>(Number(p.age)||99)<=23&&p.potential!=null);
  content.innerHTML='<div class="panel-head"><h2>ACADEMIA Y CANTERA</h2><span class="panel-kicker">'+youth.length+' CANTERANOS · '+young.length+' JÓVENES EN PLANTILLA</span></div>'+
   '<div class="workspace-kpis"><div class="workspace-kpi"><small>JUGADORES DE CANTERA</small><b>'+youth.length+'</b></div><div class="workspace-kpi"><small>MEDIA CANTERA</small><b>'+(youth.length?(youth.reduce((n,p)=>n+(p.current_overall||0),0)/youth.length).toFixed(1):'—')+'</b></div><div class="workspace-kpi"><small>POTENCIAL MEDIO</small><b>'+(youth.length?(youth.reduce((n,p)=>n+(p.potential||0),0)/youth.length).toFixed(1):'—')+'</b></div><div class="workspace-kpi"><small>PROGRESIÓN</small><b>ACTIVA</b></div></div>'+
   '<div class="panel"><div class="panel-head"><h2>PLAN DE DESARROLLO</h2><span class="panel-kicker">JUGADORES SUB-24</span></div>'+
   '<div class="auth-grid"><div class="field"><label for="academyFocus">ENFOQUE DE ENTRENAMIENTO</label><select id="academyFocus"><option value="balanced">Equilibrado</option><option value="technical">Técnica y regate</option><option value="physical">Preparación física</option><option value="tactical">Defensa y táctica</option><option value="goalkeeping">Porteros</option></select></div><div class="field"><label>JUGADORES EN DESARROLLO</label><input disabled value="'+young.length+' futbolistas con potencial registrado"></div></div>'+
   '<div class="workspace-actions"><button class="btn" id="saveAcademyPlan">GUARDAR PLAN DE ENTRENAMIENTO</button><button class="btn secondary" id="generateYouth" '+(youth.length>=12?'disabled':'')+'>GENERAR NUEVA HORNADA</button></div><p class="workspace-note">La cantera genera futbolistas ficticios del universo de tu partida. Sus medias y potencial son valores del simulador, nunca valoraciones oficiales de EA FC 26. Los jóvenes progresan tras disputar jornadas, según su potencial y plan de entrenamiento.</p></div>'+
   (youth.length?'<div class="workspace-scroll"><table class="workspace-table"><thead><tr><th>JUGADOR</th><th>EDAD</th><th>POS.</th><th>MEDIA</th><th>POT.</th><th>PROGRESO</th><th>ENFOQUE</th></tr></thead><tbody>'+youth.map(p=>'<tr><td><span class="pc-table-face">'+pcPlayerFace(p,club,{fallbackHtml:playerAvatar(p)||undefined})+'</span><b>'+escapeHtml(p.player_name)+'</b>'+(p.development?.legacy_inspiration?'<small> · LEGADO DE '+escapeHtml(p.development.legacy_inspiration.former_player)+'</small>':'')+'</td><td>'+(p.age??'—')+'</td><td>'+escapeHtml(p.position||'—')+'</td><td class="rating">'+(p.current_overall??'—')+'</td><td>'+(p.potential??'—')+'</td><td>'+Math.min(100,Number(p.development?.progress_points||0))+'%</td><td>'+escapeHtml(({balanced:'Equilibrado',technical:'Técnica',physical:'Físico',tactical:'Táctica',goalkeeping:'Porteros'})[p.development?.training_focus]||'Equilibrado')+'</td></tr>').join('')+'</tbody></table></div>':'<p class="workspace-note">Todavía no tienes canteranos. Genera tu primera hornada para incorporar promesas ficticias a tu plantilla.</p>');
  pcHydrateFaces(content);
  $("saveAcademyPlan").addEventListener("click",saveAcademyPlan);
  $("generateYouth").addEventListener("click",generateYouthIntake);
 }else if(tab==="facilities"){
  const infra=getClubInfrastructure(club.id),levels=[
   {key:"stadium",name:"ESTADIO",desc:"Aforo, ingresos de taquilla y ventaja de jugar en casa.",base:450000},
   {key:"training",name:"CENTRO DE ENTRENAMIENTO",desc:"Aumenta la velocidad de desarrollo de los jugadores sub-24.",base:350000},
   {key:"academy",name:"ACADEMIA JUVENIL",desc:"Mejora la calidad de las hornadas y el progreso de los canteranos.",base:300000},
   {key:"medical",name:"CENTRO MÉDICO",desc:"Reduce la probabilidad y la duración de las lesiones y acelera las altas.",base:280000},
   {key:"scouting",name:"RED DE OJEADORES",desc:"Atrae patrocinios: +5 mil € semanales de ingresos comerciales por nivel.",base:250000}
  ];
  content.innerHTML='<div class="panel-head"><h2>ESTADIO E INSTALACIONES</h2><span class="panel-kicker">INFRAESTRUCTURA DEL CLUB</span></div>'+
   '<div class="workspace-kpis"><div class="workspace-kpi"><small>PRESUPUESTO</small><b>'+formatMoney(club.budget)+'</b></div><div class="workspace-kpi"><small>AFORO ACTUAL</small><b>'+stadiumCapacity(infra.stadium).toLocaleString("es-ES")+'</b></div><div class="workspace-kpi"><small>IMPULSO ENTRENAMIENTO</small><b>+'+(infra.training*8)+'%</b></div><div class="workspace-kpi"><small>NIVEL DE ACADEMIA</small><b>'+infra.academy+'/5</b></div></div>'+
   '<div class="module-grid">'+levels.map(item=>{const level=infra[item.key]||0,cost=Math.round(item.base*Math.pow(level+1,1.65));return '<article class="module"><b>'+item.name+'</b><p>'+item.desc+'</p><p style="margin-top:8px;color:#d9d4a0">Nivel '+level+'/5 · '+(level>=5?'Nivel máximo':'Siguiente mejora: '+formatMoney(cost))+'</p><button class="btn '+(level>=5?'secondary':'')+'" style="margin-top:9px" data-upgrade-facility="'+item.key+'" '+(level>=5||Number(club.budget||0)<cost?'disabled':'')+'>'+(level>=5?'COMPLETADO':'MEJORAR INSTALACIÓN')+'</button></article>'}).join('')+'</div>'+
   '<p class="workspace-note">Efectos reales: el estadio suma taquilla, ingresos comerciales y ventaja en casa; el entrenamiento acelera el desarrollo; la academia mejora media y potencial de las hornadas; el centro médico acorta lesiones; los ojeadores suman patrocinios semanales. Cada nivel cuesta además 2 mil € semanales de mantenimiento.</p>';
  content.querySelectorAll("[data-upgrade-facility]").forEach(button=>button.addEventListener("click",()=>upgradeClubFacility(button.dataset.upgradeFacility)));
 }else if(tab==="contracts"){
  const today=new Date((c.save.game_date||new Date().toISOString().slice(0,10))+"T12:00:00Z");
  const contracted=[...players].sort((a,b)=>(a.contract_until||"9999").localeCompare(b.contract_until||"9999"));
  const expiring=contracted.filter(p=>p.contract_until&&new Date(p.contract_until+"T00:00:00Z")<=new Date(today.getTime()+365*86400000));
  const weeklyWages=squadWeeklyWages(c.players,club.id);
  const economyNow=weeklyEconomy({slug:c.save.settings?.competition_slug,players:c.players,clubId:club.id,infrastructure:getClubInfrastructure(club.id)});
  const lastLedger=(c.save.settings?.finance?.ledger||[])[0];
  content.innerHTML='<div class="panel-head"><h2>CONTRATOS Y SALARIOS</h2><span class="panel-kicker">'+contracted.length+' CONTRATOS EN PLANTILLA</span></div>'+
   '<div class="workspace-kpis"><div class="workspace-kpi"><small>MASA SALARIAL</small><b>'+formatMoney(weeklyWages)+'/sem.</b></div><div class="workspace-kpi"><small>MARGEN LIBRE</small><b>'+formatMoney(club.wage_budget)+'/sem.</b></div><div class="workspace-kpi"><small>NETO SEMANAL EST.</small><b>'+(economyNow.net>=0?"+":"")+formatMoney(economyNow.net)+'</b></div><div class="workspace-kpi"><small>PRESUPUESTO</small><b>'+formatMoney(club.budget)+'</b></div></div>'+
   '<p class="workspace-note">Cada jornada se pagan los salarios de toda la plantilla ('+formatMoney(economyNow.wages)+'), entran ingresos comerciales/TV ('+formatMoney(economyNow.commercial)+') y se descuenta el mantenimiento de instalaciones ('+formatMoney(economyNow.maintenance)+'); la taquilla se suma cuando juegas en casa. Los salarios sin contrato registrado son estimaciones del simulador según media y edad.'+(lastLedger?' Último apunte: neto '+(lastLedger.net>=0?"+":"")+formatMoney(lastLedger.net)+' (salarios '+formatMoney(lastLedger.wages)+', ingresos '+formatMoney(lastLedger.commercial+lastLedger.gate)+').':'')+'</p>'+
   '<div class="workspace-scroll"><table class="workspace-table"><thead><tr><th>JUGADOR</th><th>EDAD</th><th>SALARIO/SEM.</th><th>FIN DE CONTRATO</th><th>ESTADO</th><th>ACCIÓN</th></tr></thead><tbody>'+
   contracted.map(p=>{const expired=p.contract_until&&new Date(p.contract_until+"T00:00:00Z")<today;const soon=p.contract_until&&new Date(p.contract_until+"T00:00:00Z")<=new Date(today.getTime()+365*86400000);return '<tr><td><span class="pc-table-face">'+pcPlayerFace(p,club,{fallbackHtml:playerAvatar(p)||undefined})+'</span><b>'+escapeHtml(p.player_name)+'</b></td><td>'+(p.age??'—')+'</td><td>'+formatMoney(effectiveWeeklyWage(p))+(Number(p.weekly_wage)>0?'':' <small>(est.)</small>')+'</td><td>'+(p.contract_until||'Sin fecha')+'</td><td>'+(expired?'<span style="color:#ff8790">VENCIDO</span>':soon?'<span style="color:#e4b96c">POR VENCER</span>':'VIGENTE')+'</td><td><button class="btn secondary" data-renew="'+p.id+'">RENOVAR</button></td></tr>'}).join('')+
   '</tbody></table></div><p class="workspace-note">Las renovaciones extienden el contrato y ajustan el margen salarial disponible. Si el presupuesto entra en negativo es deuda del club: no podrás fichar ni mejorar instalaciones hasta sanearlo.</p>';
  pcHydrateFaces(content);
  content.querySelectorAll("[data-renew]").forEach(button=>button.addEventListener("click",()=>renewPlayerContract(button.dataset.renew)));
 }else if(tab==="calendar"){
  const slugs=[...new Set(c.fixtures.map(f=>f.competition_slug).filter(Boolean))];
  const selected=window.__pcCalendarCompetition||"all";
  const scope=window.__pcCalendarScope||"all";
  const favoriteClub=c.managerClub;
  const shown=c.fixtures.filter(f=>(selected==="all"||f.competition_slug===selected)&&(scope!=="favorite"||!favoriteClub||f.home_club_id===favoriteClub.id||f.away_club_id===favoriteClub.id)).sort((a,b)=>a.kickoff_at.localeCompare(b.kickoff_at));
  content.innerHTML='<div class="panel-head"><div><h2>CALENDARIO DE TU PARTIDA</h2><span class="panel-kicker">'+(scope==="favorite"?"PARTIDOS DE "+escapeHtml(favoriteClub?.club_name||"TU EQUIPO"):"TODAS LAS COMPETICIONES")+' · '+shown.length+' PARTIDOS</span></div><div class="field" style="min-width:210px"><label for="calendarCompetition">FILTRAR COMPETICIÓN</label><select id="calendarCompetition"><option value="all">Todas las competiciones</option>'+slugs.map(s=>'<option value="'+escapeHtml(s)+'" '+(selected===s?"selected":"")+'>'+escapeHtml(competitionLabel(s))+'</option>').join("")+'</select></div></div>'+
   '<div class="calendar-scope-switch" role="group" aria-label="Equipos del calendario"><button type="button" class="'+(scope==="all"?"active":"")+'" data-calendar-scope="all">Todas las competiciones y equipos</button><button type="button" class="'+(scope==="favorite"?"active":"")+'" data-calendar-scope="favorite" '+(!favoriteClub?'disabled':'')+'>⭐ Mi equipo favorito · '+escapeHtml(favoriteClub?.club_name||"Sin equipo")+'</button></div>'+
   (shown.length?shown.map(f=>{
    const homeClub=clubById.get(f.home_club_id),awayClub=clubById.get(f.away_club_id);
    const home=homeClub?.club_name||"Local",away=awayClub?.club_name||"Visitante";
    const isFavorite=favoriteClub&&(f.home_club_id===favoriteClub.id||f.away_club_id===favoriteClub.id);
    return '<div class="fixture-row"><div class="fixture-team">'+clubCrestMarkup(homeClub)+(homeClub?pcKitSvg(homeClub,"home"):"")+'<b>'+escapeHtml(home)+'</b></div><div class="fixture-middle"><small>'+escapeHtml(competitionLabel(f.competition_slug))+' · '+escapeHtml(f.round_label||"Jornada")+'</small><div class="score">'+(f.status==="finished"?f.home_score+" - "+f.away_score:"VS")+'</div><small>'+new Date(f.kickoff_at).toLocaleDateString("es-ES",{day:"2-digit",month:"short",year:"numeric"})+'</small></div><div class="fixture-team away"><b>'+escapeHtml(away)+'</b>'+(awayClub?pcKitSvg(awayClub,"away"):"")+clubCrestMarkup(awayClub)+'</div></div>';
   }).join(""):'<div class="empty">'+(scope==="favorite"?"Tu equipo todavía no tiene partidos en el calendario.":"Este calendario todavía no tiene partidos. Si la partida es antigua, vuelve a abrirla para intentar regenerar las jornadas.")+'</div>')+
   '<p class="workspace-note">Este calendario pertenece exclusivamente a tu carrera. Las fechas y jornadas se rigen por la temporada del juego; las temporadas futuras se generarán con el motor de calendario.</p>';
  $("calendarCompetition").addEventListener("change",e=>{window.__pcCalendarCompetition=e.target.value;renderWorkspaceTab("calendar")});
  content.querySelector(".calendar-scope-switch").addEventListener("click",event=>{const button=event.target.closest("[data-calendar-scope]");if(!button||button.disabled)return;window.__pcCalendarScope=button.dataset.calendarScope;renderWorkspaceTab("calendar")});
 }else if(tab==="tactics"){
  const tactic=c.tactics.find(t=>t.club_id===club.id)||{};
  content.innerHTML='<div class="panel-head"><h2>PREPARACIÓN TÁCTICA</h2><span class="panel-kicker">SISTEMA Y ONCE INICIAL</span></div>'+
   '<div class="auth-grid">'+
   '<div class="field"><label for="tFormation">FORMACIÓN</label><select id="tFormation">'+["4-3-3","4-2-3-1","4-4-2","3-5-2","3-4-3","5-3-2","4-1-4-1"].map(v=>'<option '+((tactic.formation||"4-3-3")===v?"selected":"")+'>'+v+'</option>').join("")+'</select></div>'+
   '<div class="field"><label for="tMentality">MENTALIDAD</label><select id="tMentality">'+["very_defensive","defensive","balanced","positive","attacking"].map(v=>'<option value="'+v+'" '+((tactic.mentality||"balanced")===v?"selected":"")+'>'+({very_defensive:"Muy defensiva",defensive:"Defensiva",balanced:"Equilibrada",positive:"Positiva",attacking:"Ofensiva"}[v])+'</option>').join("")+'</select></div>'+
   '<div class="field"><label for="tBuildUp">SALIDA DE BALÓN</label><select id="tBuildUp">'+["short","balanced","direct"].map(v=>'<option value="'+v+'" '+((tactic.build_up||"balanced")===v?"selected":"")+'>'+({short:"En corto",balanced:"Equilibrada",direct:"Directa"}[v])+'</option>').join("")+'</select></div>'+
   '<div class="field"><label for="tPressing">PRESIÓN</label><select id="tPressing">'+["low","medium","high"].map(v=>'<option value="'+v+'" '+((tactic.pressing||"medium")===v?"selected":"")+'>'+({low:"Baja",medium:"Media",high:"Alta"}[v])+'</option>').join("")+'</select></div>'+
   '<div class="field"><label for="tLine">ALTURA DEFENSIVA</label><select id="tLine">'+["low","standard","high"].map(v=>'<option value="'+v+'" '+((tactic.defensive_line||"standard")===v?"selected":"")+'>'+({low:"Baja",standard:"Estándar",high:"Alta"}[v])+'</option>').join("")+'</select></div></div>'+
   '<div class="lineup-builder"><h3>ONCE TITULAR · GESTIÓN DE ALINEACIÓN</h3><div class="lineup-pitch"><small>VISTA TÁCTICA · DISTRIBUCIÓN EN EL CAMPO</small><div class="tactical-pitch" id="tacticalPitch" aria-label="Representación visual de la alineación"></div><div class="lineup-rating" id="lineupRating">Calculando fuerza del once…</div></div><div class="lineup-grid" id="lineupSlots"></div><p class="workspace-note">Selecciona un jugador por puesto. No se puede repetir futbolista. Las medias EA FC 26 solo se usan si están verificadas; si no, el motor emplea una valoración neutral.</p></div>'+
   '<div class="workspace-actions"><button class="btn" id="saveTactics">GUARDAR TÁCTICA Y ALINEACIÓN</button><button class="btn secondary" id="applySquadPlanner" type="button">APLICAR PLANIFICACIÓN GUARDADA</button></div><p class="workspace-note">Efecto real en el motor: mentalidad, presión, altura defensiva, salida de balón y formación modifican tus ocasiones (×'+tacticModifiers(tactic).attack.toFixed(2)+'), las del rival (×'+tacticModifiers(tactic).concede.toFixed(2)+'), el desgaste físico (×'+tacticModifiers(tactic).drain.toFixed(2)+') y el riesgo de lesión (×'+tacticModifiers(tactic).injuryRisk.toFixed(2)+'). Los lesionados no pueden entrar en el once.</p>';
  renderLineupBuilder(tactic,players);
  renderMatchdayBriefing(club,players);
  $("tFormation").addEventListener("change",()=>renderLineupBuilder(tactic,players));
  $("applySquadPlanner").addEventListener("click",()=>{
   const planner=c.save.settings?.squad_planner;
   if(!planner){alert("Todavía no tienes una planificación guardada. Ve a Once y banquillo y guárdala primero.");return;}
   const formation=FORMATION_SLOTS[planner.formation]?planner.formation:"4-3-3";
   $("tFormation").value=formation;
   const plannedSlots=(planner.slots||[]).map((slot,index)=>({slot:Number(slot.slot??index),position:slot.position,player_id:slot.player_id||null})).filter(slot=>slot.player_id);
   const plannedTactic={...tactic,formation,lineup:{formation,slots:plannedSlots}};
   renderLineupBuilder(plannedTactic,players);
   $("lineupRating").textContent="Planificación cargada · revisa el once y guarda la táctica para aplicarla a los partidos.";
  });
  $("saveTactics").addEventListener("click",saveCareerTactics);
 }else if(tab==="market"){
  const playersById=new Map(c.players.map(player=>[player.id,player]));
  const watchlist=new Set((c.save.settings?.scouting_watchlist||[]).filter(id=>playersById.has(id)));
  const priorities={...(c.save.settings?.scouting_priorities||{})};
  const candidates=c.players.filter(p=>p.club_id!==club.id);
  const positionOptions=[...new Set(candidates.map(p=>p.position).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"es"));
  const marketRow=p=>{const marketClub=clubById.get(p.club_id),initials=String(p.player_name||"").split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase(),portrait=pcPlayerFace(p,marketClub,{creditVisible:true});return '<article class="market-player-card '+pcCardTier(p.current_overall)+'" data-tier="'+escapeHtml(pcCardTierLabel(p.current_overall))+'" data-market-row data-id="'+p.id+'" data-name="'+escapeHtml(p.player_name.toLocaleLowerCase("es"))+'" data-club="'+escapeHtml(marketClub?.club_name||"")+'" data-position="'+escapeHtml(p.position||"")+'" data-age="'+(Number(p.age)||0)+'" data-rating="'+(Number(p.current_overall)||0)+'" data-value="'+estimatedPlayerValue(p)+'"><div class="market-player-portrait">'+portrait+'<b class="market-player-rating">'+(p.current_overall??"—")+'<small>MEDIA</small></b></div><div class="market-player-details"><small class="market-player-position">'+escapeHtml(p.position||"JUGADOR")+' · '+(p.age??"—")+' AÑOS</small><strong>'+escapeHtml(p.player_name)+'</strong><span class="market-player-club">'+clubCrestMarkup(marketClub)+escapeHtml(marketClub?.club_name||"Sin club")+'</span><div class="market-player-meta"><span>'+escapeHtml(p.nationality||"Nacionalidad no registrada")+'</span><b>'+formatMoney(estimatedPlayerValue(p))+'</b></div><div class="market-actions"><button class="btn secondary" data-watch="'+p.id+'" aria-pressed="'+watchlist.has(p.id)+'">'+(watchlist.has(p.id)?"★ SIGUIENDO":"☆ SEGUIR")+'</button><button class="btn" data-offer="'+p.id+'">NEGOCIAR</button></div><label class="market-priority-control"><span>PRIORIDAD DE SCOUTING</span><select data-priority="'+p.id+'" '+(!watchlist.has(p.id)?"disabled":"")+'"><option value="">Sin prioridad</option><option value="high" '+(priorities[p.id]==="high"?"selected":"")+'>Alta</option><option value="medium" '+(priorities[p.id]==="medium"?"selected":"")+'>Media</option><option value="low" '+(priorities[p.id]==="low"?"selected":"")+'>Baja</option></select></label></div></article>';};
  content.innerHTML='<div class="panel-head"><h2>MERCADO DE JUGADORES</h2><span class="panel-kicker">'+candidates.length+' JUGADORES DISPONIBLES</span></div>'+
   '<div class="workspace-kpis"><div class="workspace-kpi"><small>PRESUPUESTO</small><b>'+formatMoney(club.budget)+'</b></div><div class="workspace-kpi"><small>LÍMITE SALARIAL</small><b>'+formatMoney(club.wage_budget)+'/sem.</b></div><div class="workspace-kpi"><small>PLANTILLA</small><b>'+c.players.filter(p=>p.club_id===club.id).length+'</b></div><div class="workspace-kpi"><small>SEGUIMIENTO</small><b id="marketWatchCount">'+watchlist.size+'</b></div></div>'+
   '<p class="workspace-note">Explora el mercado, filtra perfiles y guarda jugadores en tu lista de seguimiento. Las valoraciones marcadas como simuladas son estimaciones internas, no precios oficiales.</p>'+
   '<section class="panel market-filter-panel"><div class="panel-head"><h3>BUSCADOR Y FILTROS</h3><span class="panel-kicker">SCOUTING</span></div><div class="market-filters"><input id="marketSearch" type="search" placeholder="Nombre, club o nacionalidad…" aria-label="Buscar jugador" enterkeyhint="search" autocomplete="off"><select id="marketPosition"><option value="">Todas las posiciones</option>'+positionOptions.map(pos=>'<option value="'+escapeHtml(pos)+'">'+escapeHtml(pos)+'</option>').join("")+'</select><select id="marketSort" aria-label="Ordenar mercado"><option value="rating">Mayor media</option><option value="value">Mayor valor</option><option value="age">Menor edad</option><option value="name">Nombre</option></select><input id="marketMaxAge" type="number" min="15" max="50" placeholder="Edad máxima" aria-label="Edad máxima"><input id="marketMinRating" type="number" min="1" max="99" placeholder="Media mínima" aria-label="Media mínima"><label class="market-watch-filter"><input id="marketOnlyWatch" type="checkbox"> Solo seguimiento</label><select id="marketPriorityFilter" aria-label="Filtrar por prioridad"><option value="">Todas las prioridades</option><option value="high">Prioridad alta</option><option value="medium">Prioridad media</option><option value="low">Prioridad baja</option></select></div><small id="marketResultCount" class="market-result-count">'+candidates.length+' resultados</small></section>'+
   '<section class="panel scout-shortlist-panel"><div class="panel-head"><div><h3>OBJETIVOS DEL SCOUTING</h3><span class="panel-kicker">LISTA DE SEGUIMIENTO</span></div></div><div class="scout-priority-summary"><div><small>PRIORIDAD ALTA</small><b id="marketPriorityHigh">0</b></div><div><small>PRIORIDAD MEDIA</small><b id="marketPriorityMedium">0</b></div><div><small>PRIORIDAD BAJA</small><b id="marketPriorityLow">0</b></div></div><div id="marketShortlist" class="scout-shortlist-list"></div></section><div class="market-player-grid" id="marketCards"></div>' +
   (c.offers.length?'<section class="panel"><h3>HISTORIAL DE NEGOCIACIONES</h3>'+c.offers.slice(0,12).map(o=>{const offerPlayer=playersById.get(o.player_id);return '<p class="workspace-note">'+(offerPlayer?'<span class="pc-table-face">'+pcPlayerFace(offerPlayer,clubById.get(offerPlayer.club_id),{fallbackHtml:playerAvatar(offerPlayer)||undefined})+'</span>':"")+escapeHtml(offerPlayer?.player_name||"Jugador")+' · '+formatMoney(o.fee)+' · '+escapeHtml(String(o.status||"").toUpperCase())+'</p>';}).join("")+'</section>':"");
  const shortlistHost=content.querySelector("#marketShortlist");
  const renderShortlist=()=>{const tracked=candidates.filter(p=>watchlist.has(p.id)).sort((a,b)=>(b.current_overall??0)-(a.current_overall??0));const counts={high:0,medium:0,low:0};tracked.forEach(p=>{if(counts[priorities[p.id]]!==undefined)counts[priorities[p.id]]++;});$("marketWatchCount").textContent=watchlist.size;$("marketPriorityHigh").textContent=counts.high;$("marketPriorityMedium").textContent=counts.medium;$("marketPriorityLow").textContent=counts.low;shortlistHost.textContent="";if(!tracked.length){shortlistHost.textContent="Todavía no sigues a ningún futbolista. Añade objetivos desde el mercado.";return;}tracked.forEach(p=>{const row=document.createElement("div"),name=document.createElement("b"),meta=document.createElement("small"),controls=document.createElement("div"),priority=document.createElement("select"),offer=document.createElement("button"),remove=document.createElement("button");row.className="scout-target-row";const face=document.createElement("span");face.className="pc-table-face";face.innerHTML=pcPlayerFace(p,clubById.get(p.club_id),{fallbackHtml:playerAvatar(p)||undefined});name.textContent=p.player_name;meta.textContent=(p.position||"JUGADOR")+" · "+(clubById.get(p.club_id)?.club_name||"Sin club")+" · "+(p.current_overall??"—")+" MED.";priority.className="scout-target-priority";priority.dataset.scoutPriority=p.id;priority.setAttribute("aria-label","Prioridad de "+p.player_name);[["","Sin prioridad"],["high","Alta"],["medium","Media"],["low","Baja"]].forEach(([value,label])=>{const option=document.createElement("option");option.value=value;option.textContent=label;priority.append(option);});priority.value=priorities[p.id]||"";offer.type="button";offer.className="btn";offer.dataset.scoutOffer=p.id;offer.textContent="NEGOCIAR";remove.type="button";remove.className="btn secondary";remove.dataset.scoutRemove=p.id;remove.textContent="QUITAR";controls.className="scout-target-actions";controls.append(priority,offer,remove);row.append(face,name,meta,controls);shortlistHost.append(row);});pcHydrateFaces(shortlistHost);};renderShortlist();
  const marketBody=content.querySelector("#marketCards");
  /* Rendimiento tras #329: el mercado pintaba TODOS los candidatos
     (cientos de tarjetas con cara) de golpe; ahora filtra/ordena en
     datos y pinta tandas de 30 con mostrar mas, como Fantasy (#324).
     Seguir/prioridad ya no dependen de que la tarjeta este pintada. */
  let marketVisible=30;
  const filterMarket=(reset=true)=>{if(reset)marketVisible=30;const q=$("marketSearch").value.trim().toLocaleLowerCase("es"),pos=$("marketPosition").value,sort=$("marketSort").value,maxAge=Number($("marketMaxAge").value)||99,minRating=Number($("marketMinRating").value)||0,onlyWatch=$("marketOnlyWatch").checked,priority=$("marketPriorityFilter").value;const filtered=candidates.filter(p=>{const haystack=(p.player_name+" "+(clubById.get(p.club_id)?.club_name||"")+" "+(p.position||"")+" "+(p.nationality||"")).toLocaleLowerCase("es");return haystack.includes(q)&&(!pos||p.position===pos)&&(Number(p.age)||0)<=maxAge&&(Number(p.current_overall)||0)>=minRating&&(!onlyWatch||watchlist.has(p.id)||watchlist.has(String(p.id)))&&(!priority||priorities[p.id]===priority||priorities[String(p.id)]===priority);});filtered.sort((a,b)=>sort==="value"?estimatedPlayerValue(b)-estimatedPlayerValue(a):sort==="age"?(Number(a.age)||0)-(Number(b.age)||0):sort==="name"?String(a.player_name).localeCompare(String(b.player_name),"es"):(Number(b.current_overall)||0)-(Number(a.current_overall)||0));marketBody.innerHTML=filtered.slice(0,marketVisible).map(marketRow).join("")+(filtered.length>marketVisible?'<button type="button" class="market-more" data-market-more>Mostrar más jugadores ('+(filtered.length-marketVisible)+' restantes)</button>':"");$("marketResultCount").textContent=filtered.length+" resultados";pcHydrateFaces(marketBody);};
  const saveMarketPriority=async(id,value)=>{if(!watchlist.has(id)&&!watchlist.has(String(id)))return false;const previous=priorities[id]||"";if(value)priorities[id]=value;else delete priorities[id];const settings={...(c.save.settings||{}),scouting_priorities:{...priorities}};const {error}=await db.from("career_saves").update({settings}).eq("id",c.save.id).eq("user_id",session.user.id);if(error){if(previous)priorities[id]=previous;else delete priorities[id];alert("No se pudo guardar la prioridad: "+error.message);return false;}c.save.settings=settings;filterMarket(false);renderShortlist();return true;};
  const toggleMarketWatch=async(id)=>{const next=new Set(watchlist),watched=next.has(id)||next.has(String(id));if(watched){next.delete(id);next.delete(String(id));}else next.add(id);const settings={...(c.save.settings||{}),scouting_watchlist:[...next]};const {error}=await db.from("career_saves").update({settings}).eq("id",c.save.id).eq("user_id",session.user.id);if(error){alert("No se pudo guardar el seguimiento: "+error.message);return false;}c.save.settings=settings;watchlist.clear();next.forEach(value=>watchlist.add(value));if(watched){delete priorities[id];delete priorities[String(id)];}$("marketWatchCount").textContent=watchlist.size;filterMarket(false);renderShortlist();return true;};
  shortlistHost.addEventListener("change",async event=>{const select=event.target.closest("[data-scout-priority]");if(!select)return;select.disabled=true;const ok=await saveMarketPriority(select.dataset.scoutPriority,select.value);if(!ok)renderShortlist();});
  shortlistHost.addEventListener("click",event=>{const offer=event.target.closest("[data-scout-offer]");if(offer){makeTransferOffer(offer.dataset.scoutOffer);return;}const remove=event.target.closest("[data-scout-remove]");if(remove)toggleMarketWatch(remove.dataset.scoutRemove);});
  ["marketSearch","marketPosition","marketSort","marketMaxAge","marketMinRating","marketOnlyWatch","marketPriorityFilter"].forEach(id=>$(id).addEventListener(id==="marketSearch"||id==="marketMaxAge"||id==="marketMinRating"?"input":"change",()=>filterMarket()));
  marketBody.addEventListener("change",async event=>{const select=event.target.closest("[data-priority]");if(!select)return;const previous=priorities[select.dataset.priority]||"";select.disabled=true;const ok=await saveMarketPriority(select.dataset.priority,select.value);if(!ok){select.disabled=false;select.value=previous;}});
  marketBody.addEventListener("click",async event=>{const more=event.target.closest("[data-market-more]");if(more){marketVisible+=30;filterMarket(false);return;}const watchButton=event.target.closest("[data-watch]");if(watchButton){watchButton.disabled=true;const ok=await toggleMarketWatch(watchButton.dataset.watch);if(!ok)watchButton.disabled=false;return;}const offerButton=event.target.closest("[data-offer]");if(offerButton)makeTransferOffer(offerButton.dataset.offer);});
  filterMarket();
  pcHydrateFaces(content);
  }else if(tab==="stats"){
  const seasonKey=String(c.save.current_season||c.save.season||"Temporada actual");
  const seasonPlayers=c.players.map(player=>({player,stats:(player.development?.careerStats||[]).find(row=>row.season===seasonKey)})).filter(row=>row.stats);
  const leaders=(key,min=0)=>seasonPlayers.filter(row=>Number(row.stats[key]||0)>=min).sort((a,b)=>Number(b.stats[key]||0)-Number(a.stats[key]||0)||Number(b.stats.appearances||0)-Number(a.stats.appearances||0)).slice(0,10);
  const table=(rows,key,format=value=>value)=>rows.length?'<div class="workspace-scroll"><table class="workspace-table"><thead><tr><th>#</th><th>JUGADOR</th><th>CLUB</th><th>PJ</th><th>REGISTRO</th></tr></thead><tbody>'+rows.map((row,i)=>{const rowClub=clubById.get(row.player.club_id);return '<tr><td>'+(i+1)+'</td><td><span class="pc-table-face">'+pcPlayerFace(row.player,rowClub,{fallbackHtml:playerAvatar(row.player)||undefined})+'</span><b>'+escapeHtml(row.player.player_name)+'</b></td><td><div class="table-club-cell">'+(rowClub?clubCrestMarkup(rowClub)+pcKitSvg(rowClub,"home"):"")+'<b>'+escapeHtml(rowClub?.club_name||"—")+'</b></div></td><td>'+(row.stats.appearances||0)+'</td><td class="rating">'+format(row.stats[key]||0)+'</td></tr>';}).join("")+'</tbody></table></div>':'<div class="empty">Todavía no hay estadísticas suficientes. Juega partidos para generar los primeros registros.</div>';
  const scorers=leaders("goals"),assisters=leaders("assists"),ratings=leaders("average_rating",3);
  content.innerHTML='<div class="panel-head"><div><h2>ESTADÍSTICAS DE LA COMPETICIÓN</h2><span class="panel-kicker">'+escapeHtml(seasonKey)+' · PARTIDOS DE TODA LA COMPETICIÓN</span></div></div>'+
   '<section class="panel"><div class="panel-head"><h2>🏆 PICHICHI</h2><span class="panel-kicker">MÁXIMOS GOLEADORES</span></div>'+table(scorers,"goals")+'</section>'+
   '<section class="panel"><div class="panel-head"><h2>🎯 MÁXIMOS ASISTENTES</h2><span class="panel-kicker">ASISTENCIAS</span></div>'+table(assisters,"assists")+'</section>'+
   '<section class="panel"><div class="panel-head"><h2>⭐ MEJORES VALORACIONES</h2><span class="panel-kicker">MÍNIMO 3 PARTIDOS</span></div>'+table(ratings,"average_rating",value=>Number(value).toFixed(2))+'</section>'+
   '<p class="workspace-note">Las estadísticas incluyen los partidos interactivos y los encuentros de jornada simulados automáticamente. Los futbolistas titulares de cada simulación reciben minutos, nota y sus goles, asistencias y tarjetas correspondientes.</p>';
  pcHydrateFaces(content);
 }else if(tab==="league"){
  const rows=standings(),leader=rows[0],mine=rows.findIndex(x=>x.id===club.id);
  const totalPlayed=rows.reduce((n,x)=>n+Number(x.played||0),0)/2;
  const totalGoals=rows.reduce((n,x)=>n+Number(x.goals_for||0),0);
  content.innerHTML='<section class="league-competition-hero"><div><span class="career-eyebrow">TEMPORADA '+escapeHtml(c.save.current_season||"ACTUAL")+' · COMPETICIÓN OFICIAL</span><h2>'+escapeHtml(competitionLabel(c.save.settings?.competition_slug))+'</h2><p>La carrera por el título, jornada a jornada.</p></div><div class="league-hero-emblem">🏆</div><div class="league-hero-metrics"><div><small>CLUBES</small><b>'+rows.length+'</b></div><div><small>PARTIDOS JUGADOS</small><b>'+Math.round(totalPlayed)+'</b></div><div><small>GOLES</small><b>'+totalGoals+'</b></div><div><small>TU POSICIÓN</small><b>'+(mine>=0?mine+1:"—")+'º</b></div></div></section>'+
  '<section class="league-leader-strip"><div><small>LÍDER ACTUAL</small>'+(leader?'<div class="pc-strip-club-id">'+clubCrestMarkup(leader)+pcKitSvg(leader,"home")+'</div>':"")+'<b>'+(leader?escapeHtml(leader.club_name):"Pendiente de clasificación")+'</b><span>'+(leader?Number(leader.points||0)+" PUNTOS":"Todavía no hay datos")+'</span></div><div class="league-your-position"><small>ASÍ VA TU EQUIPO</small><div class="pc-strip-club-id">'+clubCrestMarkup(club)+pcKitSvg(club,"home")+pcKitSvg(club,"away")+'</div><b>'+(mine>=0?(mine+1)+"º · "+Number(club.points||0)+" PTS":"Sin posición")+'</b><span>'+(mine>=0?escapeHtml(club.club_name):"Tu club no figura en esta competición")+'</span></div></section>'+
  '<section class="league-table-shell"><div class="league-table-heading"><div><span class="career-eyebrow">TABLA DE POSICIONES</span><h3>La clasificación</h3></div><label class="league-search-wrap"><span>⌕</span><input id="leagueTeamSearch" type="search" placeholder="Buscar equipo…" aria-label="Buscar equipo en la clasificación" enterkeyhint="search" autocomplete="off"></label></div>'+
  '<div class="workspace-scroll league-scroll"><table class="workspace-table league-table"><thead><tr><th>POS</th><th>CLUB</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>GF</th><th>GC</th><th>DG</th><th>PTS</th></tr></thead><tbody>'+
  rows.map((r,i)=>'<tr class="'+(r.id===club.id?'is-your-club ':'')+(i===0?'is-leader':'')+'" data-league-team="'+escapeHtml((r.club_name||"").toLocaleLowerCase("es"))+'"><td><span class="league-rank '+(i===0?'leader-rank':'')+'">'+(i+1)+'</span></td><td><div class="table-club-cell">'+clubCrestMarkup(r)+pcKitSvg(r,"home")+'<b>'+escapeHtml(r.club_name)+'</b>'+(r.id===club.id?'<em class="league-you-tag">TU CLUB</em>':'')+'</div></td><td>'+(r.played||0)+'</td><td>'+(r.wins||0)+'</td><td>'+(r.draws||0)+'</td><td>'+(r.losses||0)+'</td><td>'+(r.goals_for||0)+'</td><td>'+(r.goals_against||0)+'</td><td><span class="league-difference '+(goalsFor(r)>0?'positive':goalsFor(r)<0?'negative':'')+'">'+(goalsFor(r)>0?"+":"")+(goalsFor(r)||0)+'</span></td><td><strong class="league-points">'+(r.points||0)+'</strong></td></tr>').join("")+
  '</tbody></table><div class="league-empty" id="leagueNoResults" hidden>No hay equipos que coincidan con la búsqueda.</div></div><div class="league-legend"><span><i></i> Tu equipo</span><span>DG · Diferencia de goles</span><span>PTS · Puntos</span></div></section>';
  $("leagueTeamSearch")?.addEventListener("input",event=>{const q=event.target.value.trim().toLocaleLowerCase("es");let visible=0;content.querySelectorAll("[data-league-team]").forEach(row=>{const show=row.dataset.leagueTeam.includes(q);row.hidden=!show;if(show)visible++;});$("leagueNoResults").hidden=visible>0;});
 }
}
// === MODO CARRERA: ECONOMÍA, LESIONES, TÁCTICAS Y RESTAURACIÓN (v1) ===
// Bloque puro sin DOM ni red: lo extraen los tests de
// tests/modo-carrera-economia.test.js. No mover los marcadores.
function estimatedWeeklyWage(player){
 const overall=Math.max(45,Math.min(95,Number(player?.current_overall)||62));
 const age=Number(player?.age)||25;
 const ageFactor=age<21?.55:age<24?.8:age<=31?1:age<=34?.8:.55;
 const raw=400*Math.pow(1.18,overall-60)*ageFactor;
 return Math.max(150,Math.round(raw/50)*50);
}
function effectiveWeeklyWage(player){
 const stored=Number(player?.weekly_wage)||0;
 return stored>0?stored:estimatedWeeklyWage(player);
}
function squadWeeklyWages(players,clubId){
 return (players||[]).filter(p=>p.club_id===clubId).reduce((sum,p)=>sum+effectiveWeeklyWage(p),0);
}
const CAREER_WEEKLY_COMMERCIAL={champions:210000,"europa-league":150000,"conference-league":110000,laliga:140000,premier:170000,bundesliga:130000,seriea:125000,ligue1:110000,eredivisie:75000,primeiraliga:70000,laliga2:55000,championship:65000,"primera-rfef":22000};
function weeklyEconomy({slug,players,clubId,infrastructure}={}){
 const infra=infrastructure||{};
 const wages=squadWeeklyWages(players,clubId);
 const commercial=(CAREER_WEEKLY_COMMERCIAL[slug]??60000)
  +Math.max(0,Number(infra.stadium)||0)*12000
  +Math.max(0,Number(infra.scouting)||0)*5000;
 const maintenance=["stadium","training","academy","medical","scouting"]
  .reduce((sum,key)=>sum+Math.max(0,Number(infra[key])||0)*2000,0);
 return {wages,commercial,maintenance,net:commercial-wages-maintenance};
}
function isPlayerInjured(player){
 return Boolean(player)&&String(player.injury_status||"fit")!=="fit";
}
function injuryWeeksRemaining(player){
 if(!isPlayerInjured(player))return 0;
 const weeks=Number(player.development?.injury?.weeksLeft);
 return Number.isFinite(weeks)&&weeks>0?Math.ceil(weeks):1;
}
function rollInjury(player,{minutes=90,pressing="medium",medicalLevel=0,riskMultiplier=1,random=Math.random}={}){
 if(!player||isPlayerInjured(player)||minutes<=0)return null;
 const fitness=Math.max(0,Math.min(100,Number(player.fitness??100)));
 const age=Number(player.age)||25;
 let probability=.014*(Math.min(120,minutes)/90);
 if(fitness<70)probability+=.012;
 else if(fitness<85)probability+=.005;
 if(age>=33)probability+=.008;
 else if(age>=30)probability+=.004;
 if(pressing==="high")probability*=1.35;
 else if(pressing==="low")probability*=.8;
 probability*=Math.max(.4,1-Math.max(0,Number(medicalLevel)||0)*.09);
 probability*=Math.max(0,Number(riskMultiplier)||0);
 if(random()>=Math.min(.25,probability))return null;
 const severity=random();
 let weeks=severity<.45?1:severity<.75?2+Math.floor(random()*2):severity<.93?4+Math.floor(random()*3):7+Math.floor(random()*5);
 weeks=Math.max(1,Math.round(weeks*(1-Math.min(.5,Math.max(0,Number(medicalLevel)||0)*.1))));
 const type=weeks<=1?"Molestias musculares":weeks<=3?"Lesión muscular":weeks<=6?"Rotura fibrilar":"Lesión grave";
 return {type,weeks,weeksLeft:weeks};
}
function advanceInjuryRecovery(player,medicalLevel=0){
 if(!isPlayerInjured(player))return {recovered:false,weeksLeft:0,fitness:Number(player?.fitness??100)};
 const weeksLeft=injuryWeeksRemaining(player)-1;
 if(weeksLeft>0)return {recovered:false,weeksLeft,fitness:Math.min(Number(player.fitness??60),60)};
 return {recovered:true,weeksLeft:0,fitness:Math.min(92,72+Math.max(0,Number(medicalLevel)||0)*4)};
}
function tacticModifiers(tactic={}){
 const mentality={very_defensive:[-.22,-.20],defensive:[-.12,-.12],balanced:[0,0],positive:[.08,.05],attacking:[.16,.12]}[tactic.mentality||"balanced"]||[0,0];
 const pressing={low:[-.05,-.04,.82,.8],medium:[0,0,1,1],high:[.07,-.02,1.42,1.3]}[tactic.pressing||"medium"]||[0,0,1,1];
 const line={low:[-.04,-.08],standard:[0,0],high:[.06,.09]}[tactic.defensive_line||"standard"]||[0,0];
 const buildUp={short:[.03,-.05],balanced:[0,0],direct:[.07,.05]}[tactic.build_up||"balanced"]||[0,0];
 const formation={"4-3-3":[.04,.02],"4-2-3-1":[.03,0],"4-4-2":[0,-.02],"3-5-2":[.05,.03],"3-4-3":[.09,.07],"5-3-2":[-.07,-.09],"4-1-4-1":[-.03,-.05]}[tactic.formation||"4-3-3"]||[0,0];
 const clamp=value=>Math.max(.6,Math.min(1.5,value));
 return {
  attack:clamp(1+mentality[0]+pressing[0]+line[0]+buildUp[0]+formation[0]),
  concede:clamp(1+mentality[1]+pressing[1]+line[1]+buildUp[1]+formation[1]),
  drain:pressing[2],
  injuryRisk:pressing[3]
 };
}
function liveSnapshotPayload(match,saveId){
 if(!match||match.finished)return null;
 const rosterIds={};
 for(const [clubId,roster] of (match.rostersByClub||new Map()).entries())rosterIds[clubId]=(roster||[]).map(p=>String(p.id));
 return {version:2,saveId:saveId||null,fixtureId:match.fixture?.id||null,
  minute:match.minute,homeGoals:match.homeGoals,awayGoals:match.awayGoals,
  events:match.events||[],substitutions:match.substitutions||[],decisions:match.decisions||[],
  momentum:match.momentum||0,pendingDecision:Boolean(match.pending),rosterIds,
  stamina:[...(match.staminaByPlayer||new Map()).entries()],
  playerMinutes:[...(match.playerMinutes||new Map()).entries()],savedAt:Date.now()};
}
function validateLiveSnapshot(snapshot,saveId,fixture,now=Date.now()){
 if(!snapshot||snapshot.version!==2)return null;
 if(!saveId||snapshot.saveId!==saveId)return null;
 if(!fixture||snapshot.fixtureId!==fixture.id||fixture.status!=="scheduled")return null;
 if(!Number.isFinite(snapshot.minute)||snapshot.minute<1||snapshot.minute>89)return null;
 if(!Array.isArray(snapshot.events)||!snapshot.rosterIds||typeof snapshot.rosterIds!=="object")return null;
 const savedAt=Number(snapshot.savedAt||0);
 if(!Number.isFinite(savedAt)||savedAt>now+5*60000||now-savedAt>7*86400000)return null;
 // Foto corrupta o manipulada no debe tumbar la restauracion en bucle:
 // se quedan solo eventos/cambios con la forma esperada y goles sanos.
 const goals=v=>Number.isInteger(v)&&v>=0&&v<=30?v:0;
 return {...snapshot,homeGoals:goals(snapshot.homeGoals),awayGoals:goals(snapshot.awayGoals),
  events:snapshot.events.filter(e=>e&&typeof e==="object"&&typeof e.text==="string"&&Number.isFinite(e.minute)).slice(-200),
  substitutions:(Array.isArray(snapshot.substitutions)?snapshot.substitutions:[]).filter(x=>x&&typeof x==="object").slice(0,5),
  decisions:(Array.isArray(snapshot.decisions)?snapshot.decisions:[]).filter(x=>x&&typeof x==="object").slice(-20),
  stamina:(Array.isArray(snapshot.stamina)?snapshot.stamina:[]).filter(x=>Array.isArray(x)&&x.length===2),
  playerMinutes:(Array.isArray(snapshot.playerMinutes)?snapshot.playerMinutes:[]).filter(x=>Array.isArray(x)&&x.length===2)};
}
// === FIN MODO CARRERA ECONOMÍA/LESIONES/TÁCTICAS/RESTAURACIÓN ===

// Migración única de partidas antiguas: los salarios estimados (weekly_wage=0,
// nunca descontados del margen) pasan a contar contra el margen salarial.
async function migrateCareerEconomyV1(){
 const save=currentCareer?.save,club=currentCareer?.managerClub;
 if(!save||!club||save.settings?.economy_v1)return;
 const unaccounted=currentCareer.players
  .filter(x=>x.club_id===club.id&&!(Number(x.weekly_wage)>0))
  .reduce((sum,x)=>sum+estimatedWeeklyWage(x),0);
 const nextMargin=Math.max(0,Number(club.wage_budget||0)-unaccounted);
 const settings={...(save.settings||{}),economy_v1:true};
 const {error:settingsError}=await db.from("career_saves").update({settings}).eq("id",save.id);
 if(settingsError)throw settingsError;
 save.settings=settings;
 if(nextMargin!==Number(club.wage_budget||0)){
  const {error:clubError}=await db.from("career_save_clubs").update({wage_budget:nextMargin}).eq("id",club.id).eq("save_id",save.id);
  if(clubError)throw clubError;
  club.wage_budget=nextMargin;
 }
}
// Economía semanal por jornada jugada: salarios reales de la plantilla,
// ingresos comerciales/TV y mantenimiento de instalaciones. La taquilla
// de local ya la aplica career_apply_fixture_club_result y solo se anota.
// Idempotente por fixture: el apunte en settings se escribe antes que el
// presupuesto para no cobrar dos veces si el cierre se reintenta.
async function applyMatchdayEconomy(match){
 const save=currentCareer.save,club=currentCareer.managerClub;
 const finance=save.settings?.finance||{};
 const fixtureId=match.fixture.id;
 if((finance.applied||[]).includes(fixtureId))return null;
 const infrastructure=getClubInfrastructure(club.id);
 const economy=weeklyEconomy({slug:save.settings?.competition_slug,players:currentCareer.players,clubId:club.id,infrastructure});
 const isHome=match.home.id===club.id;
 const gate=isHome?Math.round(stadiumCapacity(infrastructure.stadium)*0.58*18):0;
 const entry={fixtureId,date:match.fixture.kickoff_at,wages:economy.wages,
  commercial:economy.commercial,maintenance:economy.maintenance,gate,net:economy.net+gate};
 // La operación pendiente guarda el presupuesto final exacto. Si falla la
 // conexión después de actualizar el club, un reintento vuelve a fijar ese
 // mismo valor en vez de sumar la economía por segunda vez.
 let pending=finance.pending;
 if(pending?.fixtureId!==fixtureId){
  const beforeBudget=Number(club.budget||0);
  pending={fixtureId,budgetAfter:beforeBudget+economy.net,entry};
  const stagedSettings={...(save.settings||{}),finance:{...finance,pending}};
  const {error}=await db.from("career_saves").update({settings:stagedSettings}).eq("id",save.id);
  if(error)throw new Error("No se pudo preparar la economía semanal: "+error.message);
  save.settings=stagedSettings;
 }else if(!pending.entry||!Number.isFinite(Number(pending.budgetAfter))){
  throw new Error("La economía semanal tiene una operación pendiente incompleta; no se ha modificado el presupuesto.");
 }
 const targetBudget=Number(pending.budgetAfter);
 const {error:clubError}=await db.from("career_save_clubs").update({budget:targetBudget}).eq("id",club.id).eq("save_id",save.id);
 if(clubError)throw new Error("La economía está pendiente de aplicarse al presupuesto. Puedes reintentar sin duplicar el cobro: "+clubError.message);
 club.budget=targetBudget;
 const completedEntry=pending.entry;
 const latestFinance=save.settings?.finance||finance;
 const finalSettings={...(save.settings||{}),finance:{
  ...latestFinance,
  applied:[...(latestFinance.applied||[]).filter(id=>id!==fixtureId),fixtureId].slice(-80),
  ledger:[completedEntry,...(latestFinance.ledger||[]).filter(row=>row.fixtureId!==fixtureId)].slice(0,12),
  pending:null
 }};
 const {error:settingsError}=await db.from("career_saves").update({settings:finalSettings}).eq("id",save.id);
 if(settingsError)throw new Error("El presupuesto ya está actualizado, pero falta confirmar el registro económico. Reintenta el cierre; no se volverá a sumar: "+settingsError.message);
 save.settings=finalSettings;
 return completedEntry;
}
function formatMoney(value){
 const n=Number(value||0);if(n<0)return "-"+formatMoney(-n);return n>=1000000?(n/1000000).toFixed(n%1000000===0?0:1)+" M€":n>=1000?Math.round(n/1000)+" mil €":n+" €";
}
function poisson(lambda){
 const limit=Math.exp(-lambda);let k=0,p=1;do{k++;p*=Math.random()}while(p>limit&&k<10);return k-1;
}
let liveMatch=null,liveMatchStarting=false;
const LIVE_MATCH_SNAPSHOT_KEY="pelota-caliente-live-match";
function persistLiveMatchSnapshot(){
 try{
  const payload=liveSnapshotPayload(liveMatch,currentCareer?.save?.id);
  if(!payload||payload.minute<1){if(!liveMatch||liveMatch.finished)localStorage.removeItem(LIVE_MATCH_SNAPSHOT_KEY);return}
  localStorage.setItem(LIVE_MATCH_SNAPSHOT_KEY,JSON.stringify(payload));
 }catch{}
}
function readLiveMatchSnapshot(){
 try{return JSON.parse(localStorage.getItem(LIVE_MATCH_SNAPSHOT_KEY)||"null")}catch{return null}
}
window.addEventListener("pagehide",()=>{if(liveMatch&&!liveMatch.finished&&liveMatch.minute>0)persistLiveMatchSnapshot();});
 window.addEventListener("beforeunload",event=>{
 if(liveMatch&&!liveMatch.finished&&liveMatch.minute>0){persistLiveMatchSnapshot();event.preventDefault();event.returnValue="";}
});
function addMatchEvent(type,minute,clubId,text,playerId=null,secondaryPlayerId=null){
 liveMatch.events.push({type,minute,clubId,text,playerId,secondaryPlayerId,createdAt:Date.now()});
 if(type==="goal"){if(clubId===liveMatch.home.id)liveMatch.homeGoals++;else liveMatch.awayGoals++;}
 persistLiveMatchSnapshot();
}
function matchPlayerStamina(player){
 const value=liveMatch?.staminaByPlayer?.get(String(player?.id));
 return Math.max(0,Math.min(100,Number(value??100)));
}
function matchPlayerLiveStrength(player){
 const base=playerMatchStrength(player),stamina=matchPlayerStamina(player);
 const fatiguePenalty=Math.max(0,85-stamina)*.006;
 return base*(1-fatiguePenalty);
}
function matchTeamLiveStrength(clubId){
 const roster=liveMatch?.rostersByClub?.get(clubId)||[];
 if(!roster.length)return 60;
 return roster.reduce((sum,p)=>sum+matchPlayerLiveStrength(p),0)/roster.length;
}
function drainMatchStamina(minute){
 const m=liveMatch;if(!m)return;
 const drainFactor=tacticModifiers(m.tactics).drain;
 for(const club of [m.home,m.away]){
  const roster=m.rostersByClub.get(club.id)||[];
  for(const player of roster){
   const id=String(player.id),current=Number(m.staminaByPlayer.get(id)??100);
   const drain=0.27*(club.id===m.userClub.id?drainFactor:1);
   m.staminaByPlayer.set(id,Math.max(35,current-drain));
  }
 }
 if(minute===30||minute===60||minute===75){
  const tired=(m.rostersByClub.get(m.userClub.id)||[]).filter(p=>matchPlayerStamina(p)<=70);
  if(tired.length)addMatchEvent("fatigue",minute,m.userClub.id,"🥵 Cansancio: "+tired.slice(0,3).map(p=>p.player_name).join(", ")+(tired.length>3?" y "+(tired.length-3)+" más":"")+" están perdiendo frescura.");
 }
}
function pickMatchPlayer(clubId,excludeId=null){
 const roster=liveMatch?.rostersByClub?.get(clubId)||[];
 const candidates=roster.filter(player=>player.id!==excludeId);
 if(!candidates.length)return null;
 const attackers=candidates.filter(player=>/DC|DEL|ED|EI|EXT|ST|FW|MCO|MP/i.test(player.position||""));
 const pool=attackers.length&&Math.random()<.78?attackers:candidates;
 return pool[Math.floor(Math.random()*pool.length)]||null;
}
function matchStrength(clubId,isHome=false){
 const base=positionalStrength(clubId);
 if(!isHome||clubId!==currentCareer.managerClub.id)return base;
 const stadiumLevel=Number(getClubInfrastructure(clubId).stadium||0);
 return base+stadiumLevel*.45;
}
async function simulateNextMatch(restoreSnapshot=null){
 if(!currentCareer||liveMatchStarting)return;
 if(liveMatch&&!liveMatch.finished&&!restoreSnapshot){
  // El partido sigue en curso (se navegó a otra pestaña): reanudarlo.
  await renderLiveMatch();startMatchClock();return;
 }
 liveMatchStarting=true;
 const fixture=nextUserFixture();if(!fixture){liveMatchStarting=false;return}
 const home=currentCareer.clubs.find(x=>x.id===fixture.home_club_id),away=currentCareer.clubs.find(x=>x.id===fixture.away_club_id);
 const userClub=currentCareer.managerClub;
 if(!home||!away||!userClub){liveMatchStarting=false;return}
 const tactics=currentCareer.tactics.find(t=>t.club_id===userClub.id)||{};
 const matchSquads=new Map([[home.id,[]],[away.id,[]]]);
 for(const player of currentCareer.players){
  const squad=matchSquads.get(player.club_id);
  if(squad)squad.push(player);
 }
 const rostersByClub=new Map(),squadsByClub=new Map();
 for(const club of [home,away]){
  const squad=(matchSquads.get(club.id)||[]).slice().sort((a,b)=>(Number(b.current_overall)||0)-(Number(a.current_overall)||0));
  squadsByClub.set(club.id,squad);
  const fitSquad=squad.filter(player=>!isPlayerInjured(player));
  if(club.id===userClub.id){
   // El motor resuelve exactamente el mismo once que presenta el editor táctico.
   const resolved=resolveTacticalLineup(tactics,fitSquad);
   rostersByClub.set(club.id,resolved.map(slot=>slot.player).filter(Boolean).slice(0,11));
  }else rostersByClub.set(club.id,fitSquad.slice(0,11));
 }
 liveMatch={fixture,home,away,userClub,minute:0,homeGoals:0,awayGoals:0,
  homeStrength:matchStrength(home.id,true),awayStrength:matchStrength(away.id,false),
  momentum:0,tactics,rostersByClub,squadsByClub,staminaByPlayer:new Map([...new Set([...squadsByClub.values()].flat().map(p=>String(p.id)))].map(id=>[id,100])),playerMinutes:new Map([...new Set([...rostersByClub.values()].flat().map(p=>String(p.id)))].map(id=>[id,0])),substitutions:[],selectedSubOut:null,events:[],decisions:[],pending:null,finished:false,
  decisionMinutes:[45],finishing:false,fullTimeEventAdded:false,eventsPersisted:false,decisionsPersisted:false,fixturePersisted:false};
 if(restoreSnapshot){
  const snap=restoreSnapshot;
  liveMatch.minute=snap.minute;liveMatch.homeGoals=snap.homeGoals||0;liveMatch.awayGoals=snap.awayGoals||0;
  liveMatch.events=Array.isArray(snap.events)?snap.events:[];
  liveMatch.substitutions=Array.isArray(snap.substitutions)?snap.substitutions:[];
  liveMatch.decisions=Array.isArray(snap.decisions)?snap.decisions:[];
  liveMatch.momentum=Number(snap.momentum)||0;
  for(const club of [home,away]){
   const ids=Array.isArray(snap.rosterIds?.[club.id])?snap.rosterIds[club.id].map(String):[];
   const squadById=new Map((squadsByClub.get(club.id)||[]).map(x=>[String(x.id),x]));
   const restored=[...new Set(ids)].map(id=>squadById.get(id)).filter(player=>player&&String(player.club_id)===String(club.id));
   // Solo se restaura una alineación completa y sin duplicados. Si la foto está
   // incompleta o alterada, se conserva el once válido calculado al iniciar.
   if(ids.length===11&&restored.length===11)rostersByClub.set(club.id,restored);
  }
  for(const [id,value] of (snap.stamina||[])){
   const key=String(id),number=Number(value);
   if(liveMatch.staminaByPlayer.has(key)&&Number.isFinite(number))liveMatch.staminaByPlayer.set(key,Math.max(0,Math.min(100,number)));
  }
  for(const [id,value] of (snap.playerMinutes||[])){
   const key=String(id),number=Number(value);
   if(liveMatch.playerMinutes.has(key)&&Number.isFinite(number))liveMatch.playerMinutes.set(key,Math.max(0,Math.min(90,number)));
  }
  if(snap.pendingDecision)liveMatch.pending=decisionFor(45);
  addMatchEvent("chance",liveMatch.minute,null,"▶️ Partido restaurado en el minuto "+liveMatch.minute+". Se reanuda donde lo dejaste.");
 }else{
  addMatchEvent("chance",0,null,"El árbitro señala el inicio. ¡Comienza el partido!");
 }
 liveMatchStarting=false;
 await renderLiveMatch();
 if(!liveMatch.pending)startMatchClock();
}
// Restaura un partido en vivo interrumpido (recarga, cierre de pestaña)
// si la foto guardada pertenece a esta partida y al próximo fixture.
async function tryRestoreLiveMatch(){
 if(!currentCareer||(liveMatch&&!liveMatch.finished))return false;
 const fixture=nextUserFixture();
 const snapshot=validateLiveSnapshot(readLiveMatchSnapshot(),currentCareer.save.id,fixture);
 if(!snapshot){
  const raw=readLiveMatchSnapshot();
  if(raw&&raw.saveId===currentCareer.save.id){try{localStorage.removeItem(LIVE_MATCH_SNAPSHOT_KEY)}catch{}}
  return false;
 }
 await simulateNextMatch(snapshot);
 return Boolean(liveMatch&&!liveMatch.finished);
}
async function selectSubstitutionOut(playerId){
 const m=liveMatch;if(!m||m.finished||m.pending||m.minute===0||m.minute>=90)return;
 if(m.substitutions.length>=5)return;
 if(!(m.rostersByClub.get(m.userClub.id)||[]).some(p=>String(p.id)===String(playerId)))return;
 m.selectedSubOut=playerId;await renderLiveMatch();
}
async function completeSubstitution(playerId){
 const m=liveMatch;if(!m||m.finished||m.pending||!m.selectedSubOut||m.substitutions.length>=5)return;
 const roster=m.rostersByClub.get(m.userClub.id)||[],squad=m.squadsByClub.get(m.userClub.id)||[];
 const outgoing=roster.find(p=>String(p.id)===String(m.selectedSubOut));
 const incoming=squad.find(p=>String(p.id)===String(playerId)&&String(p.club_id)===String(m.userClub.id));
 if(!outgoing||String(outgoing.club_id)!==String(m.userClub.id)||!incoming||isPlayerInjured(incoming)||roster.some(p=>String(p.id)===String(playerId)))return;
 const index=roster.findIndex(p=>String(p.id)===String(m.selectedSubOut));
 roster[index]=incoming;
 m.playerMinutes.set(String(incoming.id),Number(m.playerMinutes.get(String(incoming.id))||0));
 m.staminaByPlayer.set(String(incoming.id),Math.max(95,Number(m.staminaByPlayer.get(String(incoming.id))??100)));
 m.substitutions.push({minute:m.minute,outgoingId:outgoing.id,incomingId:incoming.id,outgoingName:outgoing.player_name,incomingName:incoming.player_name});
 m.selectedSubOut=null;
 addMatchEvent("substitution",m.minute,m.userClub.id,"🔁 Cambio: "+outgoing.player_name+" sale; "+incoming.player_name+" entra.",incoming.id,outgoing.id);
 await renderLiveMatch();
}
async function renderLiveMatch(){
 if(!liveMatch)return;
 const m=liveMatch,homeUser=m.home.id===m.userClub.id;
 const eventMarkup=[...m.events].reverse().map(e=>{const eventClub=e.clubId===m.home.id?m.home:e.clubId===m.away.id?m.away:null;return '<div class="match-event event-'+escapeHtml(e.type)+' '+(e.type==="goal"?"goal":"")+'"><b>'+e.minute+'’</b>'+(eventClub?'<span class="pc-event-club" aria-hidden="true">'+clubCrestMarkup(eventClub)+pcKitSvg(eventClub,eventClub.id===m.away.id?"away":"home")+'</span>':'<span></span>')+'<span>'+escapeHtml(e.text)+'</span></div>';}).join("");
 let decision="";
 if(m.pending){
  decision='<div class="match-decision"><h3>'+m.pending.title+'</h3><p class="workspace-note">'+m.pending.prompt+'</p><div class="match-choice">'+m.pending.options.map(o=>'<button data-match-choice="'+o.id+'"><strong>'+escapeHtml(o.label)+'</strong><small>'+escapeHtml(o.description||"")+'</small></button>').join("")+'</div></div>';
 }
 const latestMoment=[...m.events].reverse().find(e=>["goal","chance","yellow_card","substitution","half_time","full_time"].includes(e.type)&&(!e.createdAt||Date.now()-e.createdAt<4200));
 const momentClass=latestMoment?.type==="goal"?"moment-goal":latestMoment?.type==="chance"?"moment-chance":latestMoment?.type==="yellow_card"?"moment-card":latestMoment?.type==="substitution"?"moment-substitution":latestMoment?.type==="half_time"?"moment-break":"";
 const momentLabel=latestMoment?.type==="goal"?"¡GOOOOOOL!":latestMoment?.type==="chance"?"¡OCASIÓN!":latestMoment?.type==="yellow_card"?"TARJETA AMARILLA":latestMoment?.type==="substitution"?"CAMBIO":latestMoment?.type==="half_time"?"DESCANSO":latestMoment?.type==="full_time"?"FINAL DEL PARTIDO":"";
 const momentTeam=latestMoment?.clubId===m.home.id?m.home.club_name:latestMoment?.clubId===m.away.id?m.away.club_name:"";
 const findMatchPlayer=id=>id?[...(m.squadsByClub?.get(m.home.id)||m.rostersByClub.get(m.home.id)||[]),...(m.squadsByClub?.get(m.away.id)||m.rostersByClub.get(m.away.id)||[])].find(p=>String(p.id)===String(id)):null;
 const momentScorer=latestMoment?.type==="goal"?findMatchPlayer(latestMoment.playerId):null;
 const momentAssist=latestMoment?.type==="goal"?findMatchPlayer(latestMoment.secondaryPlayerId):null;
 const substitutionIn=latestMoment?.type==="substitution"?findMatchPlayer(latestMoment.playerId):null;
 const substitutionOut=latestMoment?.type==="substitution"?findMatchPlayer(latestMoment.secondaryPlayerId):null;
 const clubOfPlayer=player=>player&&((m.rostersByClub.get(m.away.id)||[]).some(p=>String(p.id)===String(player.id))||String(player.club_id)===String(m.away.id))?m.away:m.home;
 const kitVariantOf=club=>club&&club.id===m.away.id?"away":"home";
 const matchFace=(player,club)=>'<span class="moment-player-facewrap">'+pcPlayerFace(player,club||clubOfPlayer(player),{kitVariant:kitVariantOf(club||clubOfPlayer(player)),fallbackHtml:playerAvatar(player)||undefined})+'</span>';
 const momentPlayerFace=player=>player?matchFace(player):"";
 const celebrationFigure=latestMoment?.type==="goal"&&momentScorer?'<div class="pitch-celebration-figure">'+momentPlayerFace(momentScorer)+'<span>¡SÍÍÍ!</span></div>':"";
 const livePitchMotion=!m.finished&&!m.pending?'<div class="pitch-live-ball"></div><div class="pitch-runner pitch-runner-one"></div><div class="pitch-runner pitch-runner-two"></div>':"";
 const momentPlayVisual=latestMoment?.type==="chance" ? '<div class="pitch-attack-play '+(latestMoment.clubId===m.away.id?"attack-away":"attack-home")+'"><span class="attack-runner"></span><span class="attack-ball"></span><span class="attack-trail"></span><span class="shot-arc"></span><span class="shot-target"></span><span class="shot-keeper"></span><span class="shot-label">¡DISPARO!</span></div>' : latestMoment?.type==="substitution" ? '<div class="pitch-substitution-play"><small>CAMBIO TÁCTICO · '+escapeHtml(momentTeam)+'</small><div class="substitution-duel"><div class="substitution-person is-out">'+momentPlayerFace(substitutionOut)+'<b>SALE</b><strong>'+escapeHtml(substitutionOut?.player_name||"Jugador")+'</strong></div><span>↔</span><div class="substitution-person is-in">'+momentPlayerFace(substitutionIn)+'<b>ENTRA</b><strong>'+escapeHtml(substitutionIn?.player_name||"Jugador")+'</strong></div></div></div>' : latestMoment?.type==="yellow_card" ? '<div class="pitch-referee-play"><span>🟨</span><small>FALTA · '+escapeHtml(momentTeam)+'</small></div>' : latestMoment?.type==="tackle" ? '<div class="pitch-defence-play"><span class="defender-slide"></span><span class="defence-ball"></span><b>¡ENTRADA!</b></div>' : latestMoment?.type==="interception" ? '<div class="pitch-interception-play"><span class="intercept-player"></span><span class="intercept-ball"></span><b>¡INTERCEPTACIÓN!</b></div>' : latestMoment?.type==="save" ? '<div class="pitch-save-play"><span class="save-keeper"></span><span class="save-ball"></span><b>¡PARADÓN!</b></div>' : "";

 const liveEventCount=(clubId,type)=>m.events.filter(event=>event.clubId===clubId&&event.type===type).length;
 const liveStats=[{label:"Goles",type:"goals",home:m.homeGoals,away:m.awayGoals},{label:"Ocasiones",home:liveEventCount(m.home.id,"chance"),away:liveEventCount(m.away.id,"chance")},{label:"Tarjetas",home:liveEventCount(m.home.id,"yellow_card"),away:liveEventCount(m.away.id,"yellow_card")},{label:"Entradas",home:liveEventCount(m.home.id,"tackle"),away:liveEventCount(m.away.id,"tackle")},{label:"Intercepciones",home:liveEventCount(m.home.id,"interception"),away:liveEventCount(m.away.id,"interception")},{label:"Paradas",home:liveEventCount(m.home.id,"save"),away:liveEventCount(m.away.id,"save")}];
 const livePlayerCards=m.finished?[]:(m.rostersByClub.get(m.userClub.id)||[]).map(player=>{const events=m.events.filter(event=>String(event.playerId)===String(player.id)),goals=events.filter(event=>event.type==="goal").length,assists=m.events.filter(event=>event.type==="goal"&&String(event.secondaryPlayerId)===String(player.id)).length,tackles=events.filter(event=>event.type==="tackle").length,interceptions=events.filter(event=>event.type==="interception").length,saves=events.filter(event=>event.type==="save").length,yellows=events.filter(event=>event.type==="yellow_card").length,minutes=Number(m.playerMinutes?.get(String(player.id))||0),stamina=matchPlayerStamina(player),rating=Math.max(4,Math.min(10,Number((6+goals*1.15+assists*.65+tackles*.18+interceptions*.2+saves*.35-yellows*.35+(stamina-70)*.008).toFixed(1))));return {player,goals,assists,tackles,interceptions,saves,yellows,minutes,stamina,rating};}).sort((a,b)=>b.rating-a.rating).slice(0,3);
 const liveMatchInsights=!m.finished?'<section class="live-match-insights"><div class="live-insights-heading"><div><small>DATOS DEL ENCUENTRO</small><h3>PARTIDO EN DIRECTO</h3></div><span>ACTUALIZACIÓN EN VIVO</span></div><div class="live-stat-grid">'+liveStats.map(stat=>'<div class="live-stat-card"><small>'+stat.label+'</small><div><b>'+stat.home+'</b><i><em style="width:'+Math.max(4,Math.round(stat.home/Math.max(1,stat.home+stat.away)*100))+'%"></em></i><b>'+stat.away+'</b></div></div>').join("")+'</div><div class="live-player-heading"><h4>DESTACADOS DE TU EQUIPO</h4><small>VALORACIÓN PROVISIONAL</small></div><div class="live-player-cards">'+livePlayerCards.map((item,index)=>'<article class="live-player-card '+(index===0?"live-player-leader":"")+'"><span class="live-player-photo">'+pcPlayerFace(item.player,m.userClub,{kitVariant:homeUser?"home":"away",fallbackHtml:playerAvatar(item.player)||undefined})+'</span><span class="live-player-detail"><strong>'+escapeHtml(item.player.player_name||"Jugador")+'</strong><small>'+escapeHtml(item.player.position||"")+' · '+item.minutes+'’ · '+Math.round(item.stamina)+'% energía</small><small>G '+item.goals+' · A '+item.assists+' · E '+item.tackles+' · I '+item.interceptions+' · 🟨 '+item.yellows+'</small></span><b>'+item.rating.toFixed(1)+'</b></article>').join("")+'</div></section>':"";
 const reportRows=m.report?.players||[];
 const reportMvp=m.report?.mvp||null;
 const reportFace=item=>{const found=findMatchPlayer(item.id);const player=found?{...found,photo_url:found.photo_url||item.photo}:{player_name:item.name,photo_url:item.photo};const club=found?clubOfPlayer(found):(item.club===m.away.club_name?m.away:m.home);return pcPlayerFace(player,club,{kitVariant:kitVariantOf(club),fallbackHtml:playerAvatar(player)||undefined});};
 const reportMarkup=m.finished&&m.report?'<section class="match-report"><header class="match-report-header"><div><small>PELOTA CALIENTE · INFORME OFICIAL</small><h2>RESUMEN DEL ENCUENTRO</h2><p>El análisis completo de los 90 minutos.</p></div><span class="match-report-final">FINAL</span></header>'+(reportMvp?'<div class="match-report-mvp"><div class="match-report-mvp-face">'+reportFace(reportMvp)+'</div><div><small>⭐ JUGADOR DEL PARTIDO</small><strong>'+escapeHtml(reportMvp.name)+'</strong><span>'+escapeHtml(reportMvp.club)+' · '+reportMvp.minutes+'’ disputados</span></div><b>'+reportMvp.rating.toFixed(1)+'</b></div>':"")+'<div class="match-report-score"><div><div class="pc-report-club-id" aria-hidden="true">'+clubCrestMarkup(m.home)+pcKitSvg(m.home,"home")+'</div><small>'+escapeHtml(m.home.club_name)+'</small><b>'+m.report.home.goals+'</b></div><span>MARCADOR FINAL</span><div><div class="pc-report-club-id" aria-hidden="true">'+clubCrestMarkup(m.away)+pcKitSvg(m.away,"away")+'</div><small>'+escapeHtml(m.away.club_name)+'</small><b>'+m.report.away.goals+'</b></div></div><div class="match-report-stats"><div class="match-report-stat-head"><span>ESTADÍSTICA</span><b>'+escapeHtml(m.home.club_name)+'</b><b>'+escapeHtml(m.away.club_name)+'</b></div>'+m.report.stats.map(stat=>'<div class="match-report-stat"><span>'+escapeHtml(stat.label)+'</span><b>'+stat.home+'</b><i><em style="width:'+Math.max(4,Math.round(stat.home/Math.max(1,stat.home+stat.away)*100))+'%"></em></i><b>'+stat.away+'</b></div>').join("")+'</div><div class="match-report-players"><div class="match-report-player-title"><h3>VALORACIONES INDIVIDUALES</h3><small>'+reportRows.length+' JUGADORES</small></div>'+reportRows.map((item,index)=>'<div class="match-report-player '+(item.id===reportMvp?.id?'is-mvp':'')+'"><span class="match-report-rank">'+(index+1)+'</span><span class="match-report-player-face">'+reportFace(item)+'</span><span class="match-report-player-main"><strong>'+escapeHtml(item.name)+'</strong><small>'+escapeHtml(item.club)+' · '+item.minutes+'’ · G '+item.goals+' · A '+item.assists+' · T '+item.tackles+' · I '+item.interceptions+' · P '+item.saves+' · 🟨 '+item.yellows+'</small></span><b class="match-report-rating">'+item.rating.toFixed(1)+'</b></div>').join("")+'</div><button class="btn match-report-back" id="backOverview">VOLVER AL DESPACHO</button></section>':"";
 const userRoster=m.rostersByClub.get(m.userClub.id)||[];
 const userSquad=m.squadsByClub.get(m.userClub.id)||userRoster;
 const bench=userSquad.filter(p=>!userRoster.some(starter=>String(starter.id)===String(p.id))&&!isPlayerInjured(p));
 const playerRating=p=>Number(p.current_overall)||Number(p.overall)||0;
 const subPlayerCard=(p,action)=>{const stamina=matchPlayerStamina(p),liveRating=Math.round(matchPlayerLiveStrength(p));return '<button class="match-sub-player" data-'+action+'="'+escapeHtml(String(p.id))+'"><span class="sub-player-face">'+pcPlayerFace(p,m.userClub,{kitVariant:homeUser?"home":"away",fallbackHtml:playerAvatar(p)||undefined})+'</span><span class="sub-player-info"><strong>'+escapeHtml(p.player_name||"Jugador")+'</strong><small>'+escapeHtml(p.position||"—")+' · MED '+(playerRating(p)||"—")+' · EN VIVO '+liveRating+'</small><span class="sub-stamina-track"><i style="width:'+stamina+'%"></i></span></span><b class="sub-stamina-value">'+Math.round(stamina)+'%</b></button>';};
 const tiredCount=userRoster.filter(p=>matchPlayerStamina(p)<=70).length;
 const substitutionsLeft=Math.max(0,5-m.substitutions.length);
 const subPanel='<section class="match-sub-panel"><div class="match-sub-heading"><div><small>GESTIÓN DEL EQUIPO</small><h3>SUSTITUCIONES</h3></div><b>'+m.substitutions.length+'/5</b></div><p>'+(m.selectedSubOut?"Ahora elige quién entra por "+escapeHtml((userRoster.find(p=>String(p.id)===String(m.selectedSubOut))||{}).player_name||"el jugador seleccionado")+".":"Selecciona un titular para retirar y después elige un jugador del banquillo.")+'</p><div class="match-sub-columns"><div><h4>EN EL CAMPO</h4>'+(userRoster.map(p=>subPlayerCard(p,"sub-out")).join("")||'<small>Sin jugadores disponibles</small>')+'</div><div><h4>BANQUILLO</h4>'+(bench.map(p=>subPlayerCard(p,"sub-in")).join("")||'<small>No quedan suplentes</small>')+'</div></div>'+(m.selectedSubOut?'<button class="btn btn-secondary" id="cancelSubstitution">CANCELAR SELECCIÓN</button>':"")+' <small class="match-sub-footnote">'+(tiredCount?tiredCount+' jugadores están por debajo del 70% de energía. ':'')+(substitutionsLeft?'Puedes realizar '+substitutionsLeft+' cambios más durante el partido.':'Has agotado las cinco sustituciones.')+'</small></section>';
 const crestHome=clubCrestMarkup(m.home),crestAway=clubCrestMarkup(m.away);
 const matchDate=m.fixture?.kickoff_at?new Date(m.fixture.kickoff_at).toLocaleDateString("es-ES",{day:"2-digit",month:"long",year:"numeric"}):"JORNADA OFICIAL";
 const lineupFaces=club=>((m.rostersByClub.get(club.id)||[]).slice(0,5).map(p=>'<div class="broadcast-player">'+pcPlayerFace(p,club,{kitVariant:kitVariantOf(club),fallbackHtml:playerAvatar(p)||undefined})+'<small>'+escapeHtml(p.player_name)+'</small></div>').join(""));
 const broadcast='<section class="match-broadcast"><div class="broadcast-topline"><span>PELOTA CALIENTE · MATCHDAY</span><b>'+escapeHtml(matchDate)+'</b></div><div class="broadcast-stadium"><div class="broadcast-lights"></div><div class="broadcast-stands"></div><div class="broadcast-pitch"><i class="pitch-midline"></i><i class="pitch-circle"></i><i class="pitch-box pitch-box-left"></i><i class="pitch-box pitch-box-right"></i><span class="pitch-brand">PC</span>'+momentPlayVisual+''+livePitchMotion+celebrationFigure+'<div class="pitch-action '+momentClass+'"><b>'+momentLabel+'</b>'+(latestMoment?.type==="goal"?'<small class="moment-replay-tag">REPETICIÓN DEL GOL · '+latestMoment.minute+'’</small><span class="moment-celebration">⚽　✦　⚽</span>':'')+'<span>'+escapeHtml(momentTeam)+'</span>'+(latestMoment?.type==="goal"?(momentScorer?'<div class="moment-scorer">'+momentPlayerFace(momentScorer)+'<span><strong>'+escapeHtml(momentScorer.player_name)+'</strong><small>GOLEADOR · '+escapeHtml(momentTeam)+'</small></span></div>':'<i>⚽</i>')+(momentAssist?'<div class="moment-assist">ASISTENCIA · '+escapeHtml(momentAssist.player_name)+'</div>':''):'')+(latestMoment?.type==="chance"?"<i>◉</i>":latestMoment?.type==="yellow_card"?"<i>🟨</i>":"")+'</div></div><div class="broadcast-versus"><div class="broadcast-club">'+crestHome+'<span class="broadcast-kit" aria-hidden="true">'+pcKitSvg(m.home,"home")+'</span><b>'+escapeHtml(m.home.club_name)+'</b><small>'+(homeUser?"TU EQUIPO":"LOCAL")+'</small></div><div class="broadcast-score"><strong>'+m.homeGoals+' <i>:</i> '+m.awayGoals+'</strong><span>'+(m.finished?"FINAL":m.minute+"'")+'</span></div><div class="broadcast-club">'+crestAway+'<span class="broadcast-kit" aria-hidden="true">'+pcKitSvg(m.away,"away")+'</span><b>'+escapeHtml(m.away.club_name)+'</b><small>'+(!homeUser?"TU EQUIPO":"VISITANTE")+'</small></div></div></div><div class="broadcast-lineups"><div><small>JUGADORES DESTACADOS · '+escapeHtml(m.home.club_name)+'</small><div class="broadcast-players">'+lineupFaces(m.home)+'</div></div><div><small>JUGADORES DESTACADOS · '+escapeHtml(m.away.club_name)+'</small><div class="broadcast-players">'+lineupFaces(m.away)+'</div></div></div></section>';
 $("workspaceContent").innerHTML=broadcast+liveMatchInsights+reportMarkup+
  (decision||'<div class="match-live-status"><span class="live-pulse"></span><b>EN DIRECTO</b><span>Simulación automática · minuto a minuto</span><em>90 MIN</em></div>')+
  '<div class="panel"><div class="panel-head"><h2>CRÓNICA DEL PARTIDO</h2><span class="panel-kicker">DIRECTO · MOTOR PC MATCH 2.0</span></div><div class="match-feed">'+(eventMarkup||'<div class="empty">El partido está a punto de comenzar.</div>')+'</div></div>'+
  (!m.finished?subPanel:"");
 if(m.pending)$("workspaceContent").querySelectorAll("[data-match-choice]").forEach(b=>b.addEventListener("click",()=>chooseMatchDecision(b.dataset.matchChoice)));
 $("workspaceContent").querySelectorAll("[data-sub-out]").forEach(b=>b.addEventListener("click",()=>selectSubstitutionOut(b.dataset.subOut)));
 $("workspaceContent").querySelectorAll("[data-sub-in]").forEach(b=>b.addEventListener("click",()=>completeSubstitution(b.dataset.subIn)));
 $("cancelSubstitution")?.addEventListener("click",()=>{m.selectedSubOut=null;renderLiveMatch();});
 $("backOverview")?.addEventListener("click",()=>openCareer(currentCareer.save.id));
 pcHydrateFaces($("workspaceContent"));
}
function generateMatchInterval(minute){
 const m=liveMatch,homeUser=m.home.id===m.userClub.id;
 const mods=tacticModifiers(m.tactics||{});
 const homeMomentum=(homeUser?m.momentum:-m.momentum);
 const liveHomeStrength=matchTeamLiveStrength(m.home.id),liveAwayStrength=matchTeamLiveStrength(m.away.id);
 const homeFactor=homeUser?mods.attack:mods.concede;
 const awayFactor=homeUser?mods.concede:mods.attack;
 const homeChance=Math.max(.012,Math.min(.16,(.055+(liveHomeStrength-liveAwayStrength)*.0012+homeMomentum*.018)*homeFactor));
 const awayChance=Math.max(.012,Math.min(.16,(.052+(liveAwayStrength-liveHomeStrength)*.0012-homeMomentum*.012)*awayFactor));
 if(Math.random()<homeChance){
  const scorer=pickMatchPlayer(m.home.id),assist=Math.random()<.68?pickMatchPlayer(m.home.id,scorer?.id):null;
  const scorerText=scorer?" · "+scorer.player_name+(assist?" (asistencia: "+assist.player_name+")":""):"";
  addMatchEvent("goal",minute,m.home.id,"⚽ ¡GOOOL de "+m.home.club_name+"!"+scorerText,scorer?.id||null,assist?.id||null);
 }else if(Math.random()<.19)addMatchEvent("chance",minute,m.home.id,"Llegada peligrosa de "+m.home.club_name+".");
 if(Math.random()<awayChance){
  const scorer=pickMatchPlayer(m.away.id),assist=Math.random()<.68?pickMatchPlayer(m.away.id,scorer?.id):null;
  const scorerText=scorer?" · "+scorer.player_name+(assist?" (asistencia: "+assist.player_name+")":""):"";
  addMatchEvent("goal",minute,m.away.id,"⚽ ¡GOOOL de "+m.away.club_name+"!"+scorerText,scorer?.id||null,assist?.id||null);
 }else if(Math.random()<.18)addMatchEvent("chance",minute,m.away.id,"Ocasión para "+m.away.club_name+".");
 if(Math.random()<.018){const cardClub=Math.random()<.5?m.home.id:m.away.id,cardPlayer=pickMatchPlayer(cardClub);addMatchEvent("yellow_card",minute,cardClub,"🟨 Tarjeta amarilla"+(cardPlayer?" para "+cardPlayer.player_name:"")+".",cardPlayer?.id||null);} if(Math.random()<.11){
  const defenceClub=Math.random()<.5?m.home.id:m.away.id,defender=pickMatchPlayer(defenceClub);
  const eventType=Math.random()<.56?"tackle":"interception";
  addMatchEvent(eventType,minute,defenceClub,eventType==="tackle"?"🛡️ Entrada defensiva de "+(defender?.player_name||"un defensor")+".":"🧠 Interceptación de "+(defender?.player_name||"un defensor")+".",defender?.id||null);
 }
 if(Math.random()<.035){
  const defendingClub=Math.random()<.5?m.home.id:m.away.id,keeper=(m.rostersByClub.get(defendingClub)||[]).find(p=>/POR|GK|PORTERO/i.test(p.position||""))||pickMatchPlayer(defendingClub);
  addMatchEvent("save",minute,defendingClub,"🧤 ¡Parada de "+(keeper?.player_name||"el guardameta")+"!",keeper?.id||null);
 }
}
function decisionFor(minute){
 const title=minute===45?"DECISIÓN DEL DESCANSO":"DECISIÓN TÁCTICA · MINUTO "+minute;
 return {title,prompt:"El partido pide una respuesta. Elige cómo quieres que juegue tu equipo durante los próximos minutos.",options:[
  {id:"attack",label:"⚡ ADELANTAR LÍNEAS",delta:.24,description:"Más presión y más ocasiones; también más espacios atrás."},
  {id:"balanced",label:"⚖️ MANTENER EQUILIBRIO",delta:0,description:"Mantener el plan y controlar los riesgos."},
  {id:"protect",label:"🛡️ PROTEGER EL RESULTADO",delta:-.18,description:"Cerrar espacios y reducir riesgos, con menos llegada."}
 ]};
}
function stopMatchClock(){
 const m=liveMatch;
 if(m?.clockTimer){clearInterval(m.clockTimer);m.clockTimer=null;}
}
/* Pestaña oculta: el reloj se pausa de verdad (antes el navegador
   lo estrangulaba a un tick por minuto y el partido avanzaba a
   trompicones sin que lo vieras) y al volver sigue donde iba. */
let matchClockPausedByVisibility=false;
document.addEventListener("visibilitychange",()=>{
 const m=liveMatch;
 if(document.hidden){
  /* Al cambiar de app en el movil el sistema puede matar la pestana:
     foto del partido guardada antes de pausar el reloj. */
  if(m&&!m.finished&&m.minute>0)persistLiveMatchSnapshot();
  if(m?.clockTimer){matchClockPausedByVisibility=true;stopMatchClock();}
 }else if(matchClockPausedByVisibility){
  matchClockPausedByVisibility=false;
  if(m&&liveMatch===m&&!m.finished&&!m.pending&&!m.finishing&&$("workspaceContent")?.querySelector(".match-broadcast"))startMatchClock();
 }
});
function startMatchClock(){
 const m=liveMatch;
 if(!m||m.finished||m.pending||m.finishing||m.clockTimer)return;
 m.clockTimer=setInterval(async()=>{
  if(liveMatch!==m||m.finished||m.pending||m.finishing){stopMatchClock();return;}
  if(m.tickBusy)return;
  m.tickBusy=true;
  try{
   if(!$("workspaceContent")?.querySelector(".match-broadcast"))return;
   m.minute=Math.min(90,m.minute+1);
   drainMatchStamina(m.minute);
   for(const club of [m.home,m.away])for(const player of (m.rostersByClub.get(club.id)||[])){const id=String(player.id);m.playerMinutes.set(id,(m.playerMinutes.get(id)||0)+1);}
   generateMatchInterval(m.minute);
   persistLiveMatchSnapshot();
   if(m.minute===45){
    addMatchEvent("half_time",45,null,"⏸️ DESCANSO. Los equipos se marchan a vestuarios.");
    m.pending=decisionFor(45);
    stopMatchClock();
   }
   await renderLiveMatch();
   m.clockErrors=0;
   if(m.minute>=90&&!m.pending){stopMatchClock();await finishInteractiveMatch();}
  }catch(error){
   console.error("Error en el reloj del partido:",error);
   m.clockErrors=(m.clockErrors||0)+1;
   addMatchEvent("system",m.minute,null,m.clockErrors<3?"Se ha producido un problema durante la simulación. Reintentando…":"Se ha producido un problema durante la simulación. Recarga la página para seguir el partido.");
   stopMatchClock();
   if(m.clockErrors<3&&liveMatch===m&&!m.finished&&!m.pending)setTimeout(()=>{if(liveMatch===m&&!document.hidden)startMatchClock();},2000);
   await renderLiveMatch();
  }finally{m.tickBusy=false;}
 },850);
}
async function chooseMatchDecision(id){
 const m=liveMatch;
 if(!m?.pending)return;
 const option=m.pending.options.find(o=>o.id===id);
 if(!option)return;
 m.momentum=Math.max(-.6,Math.min(.6,m.momentum+option.delta));
 m.decisions.push({minute:m.minute,decision_type:"mentality",prompt:m.pending.prompt,options:m.pending.options,selected_option:id,applied_effects:{momentum_delta:option.delta}});
 addMatchEvent("tactical",m.minute,m.userClub.id,"📋 Decisión del entrenador: "+option.label+".");
 m.pending=null;
 persistLiveMatchSnapshot();
 if(m.minute===45)addMatchEvent("chance",46,null,"🔔 Comienza la segunda parte. ¡Vuelve a rodar el balón!");
 await renderLiveMatch();
 startMatchClock();
}
async function advanceMatch(){startMatchClock();}
async function simulateOtherMatchesInRound(userFixture,updateClub){
 const round=currentCareer.fixtures.filter(f=>f.id!==userFixture.id&&f.status==="scheduled"&&f.round_label===userFixture.round_label&&f.competition_slug===userFixture.competition_slug);
 let count=0;
 const byId=new Map(currentCareer.clubs.map(x=>[x.id,x]));
 const playersByClub=new Map();
 for(const player of currentCareer.players){
  if(!player.club_id)continue;
  if(!playersByClub.has(player.club_id))playersByClub.set(player.club_id,[]);
  playersByClub.get(player.club_id).push(player);
 }
 const rosterByClub=new Map();
 const strengthByClub=new Map();
 const getRoundRoster=clubId=>{
  if(rosterByClub.has(clubId))return rosterByClub.get(clubId);
  const allSquad=playersByClub.get(clubId)||[];
  const fitSquad=allSquad.filter(player=>!isPlayerInjured(player));
  const squad=fitSquad.length>=7?fitSquad:allSquad;
  const rated=squad.map(player=>({player,strength:playerMatchStrength(player)})).sort((a,b)=>b.strength-a.strength).slice(0,11);
  const roster=rated.map(item=>item.player);
  rosterByClub.set(clubId,roster);
  strengthByClub.set(clubId,rated.length? rated.reduce((total,item)=>total+item.strength,0)/rated.length:60);
  return roster;
 };
 const getRoundStrength=clubId=>{getRoundRoster(clubId);return strengthByClub.get(clubId)||60;};
 const pickFromRoster=(roster,excludeId=null)=>{
  const candidates=roster.filter(player=>player.id!==excludeId);
  if(!candidates.length)return null;
  const attackers=candidates.filter(player=>/DC|DEL|ED|EI|EXT|ST|FW|MCO|MP/i.test(player.position||""));
  const pool=attackers.length&&Math.random()<.78?attackers:candidates;
  return pool[Math.floor(Math.random()*pool.length)]||null;
 };
 const seasonKey=String(currentCareer.save.current_season||currentCareer.save.season||"Temporada actual");
 // Recuperación semanal de lesionados de los clubes que juegan esta
 // jornada simulada (idempotente por jornada del usuario).
 const roundClubIds=new Set(round.flatMap(f=>[f.home_club_id,f.away_club_id]));
 for(const player of currentCareer.players.filter(x=>roundClubIds.has(x.club_id)&&isPlayerInjured(x))){
  if(player.development?.injury?.lastRecoveryRound===userFixture.id)continue;
  const recovery=advanceInjuryRecovery(player,0);
  const development={...(player.development||{})};
  if(recovery.recovered)delete development.injury;
  else development.injury={...(development.injury||{type:"Lesión"}),weeksLeft:recovery.weeksLeft,lastRecoveryRound:userFixture.id};
  const update={development,fitness:recovery.fitness};
  if(recovery.recovered)update.injury_status="fit";
  const {error}=await db.from("career_save_players").update(update).eq("id",player.id).eq("save_id",currentCareer.save.id);
  if(error)throw new Error("No se pudo actualizar la recuperación de "+player.player_name+": "+error.message);
  Object.assign(player,update);
 }
 for(const fixture of round){
  const home=byId.get(fixture.home_club_id),away=byId.get(fixture.away_club_id);if(!home||!away)continue;
  const hs=getRoundStrength(home.id),as=getRoundStrength(away.id),homeXg=Math.max(.35,Math.min(3.2,1.35+(hs-as)*.025+.18)),awayXg=Math.max(.25,Math.min(3,1.12+(as-hs)*.025));
  let matchState=fixture.match_state;
  if(!matchState||matchState.engine!=="pc-round-sim-2.0"||!Array.isArray(matchState.events)){
   const hg=poisson(homeXg),ag=poisson(awayXg),events=[];
   for(const [club,roster,goals] of [[home,getRoundRoster(home.id),hg],[away,getRoundRoster(away.id),ag]]){
    for(let n=0;n<goals;n++){
     const scorer=pickFromRoster(roster),assist=Math.random()<.68?pickFromRoster(roster,scorer?.id):null;
     events.push({type:"goal",club_id:club.id,player_id:scorer?.id||null,secondary_player_id:assist?.id||null,minute:Math.floor(1+Math.random()*90)});
    }
    if(roster.length&&Math.random()<.55){
     const cardPlayer=pickFromRoster(roster);
     events.push({type:"yellow_card",club_id:club.id,player_id:cardPlayer?.id||null,minute:Math.floor(1+Math.random()*90)});
    }
   }
   matchState={engine:"pc-round-sim-2.0",home_strength:hs,away_strength:as,events};
   const {error:stateError}=await db.from("career_save_fixtures").update({match_state:matchState}).eq("id",fixture.id).eq("save_id",currentCareer.save.id);
   if(stateError)throw new Error("No se pudo guardar la crónica simulada: "+stateError.message);
   fixture.match_state=matchState;
  }
  const goalsByClub=new Map(),goalsByPlayer=new Map(),assistsByPlayer=new Map(),yellowsByPlayer=new Map();
  for(const event of matchState.events){if(event.type==="goal"){goalsByClub.set(String(event.club_id),(goalsByClub.get(String(event.club_id))||0)+1);if(event.player_id)goalsByPlayer.set(String(event.player_id),(goalsByPlayer.get(String(event.player_id))||0)+1);if(event.secondary_player_id)assistsByPlayer.set(String(event.secondary_player_id),(assistsByPlayer.get(String(event.secondary_player_id))||0)+1);}else if(event.type==="yellow_card"&&event.player_id)yellowsByPlayer.set(String(event.player_id),(yellowsByPlayer.get(String(event.player_id))||0)+1);}
  const hg=goalsByClub.get(home.id)||0,ag=goalsByClub.get(away.id)||0;
  for(const [club,opponent,scored,conceded] of [[home,away,hg,ag],[away,home,ag,hg]]){
   const roster=getRoundRoster(club.id);
   for(let i=0;i<roster.length;i+=10){
    await Promise.all(roster.slice(i,i+10).map(async player=>{
     const development={...(player.development||{})},applied=[...(development.careerMatchIds||[])];
     if(applied.includes(fixture.id))return;
     const seasonStats=[...(development.careerStats||[])],index=seasonStats.findIndex(row=>row.season===seasonKey);
     const previous=index>=0?seasonStats[index]:{season:seasonKey,appearances:0,minutes:0,goals:0,assists:0,yellow_cards:0,average_rating:0};
     const goals=goalsByPlayer.get(String(player.id))||0;
     const assists=assistsByPlayer.get(String(player.id))||0;
     const yellows=yellowsByPlayer.get(String(player.id))||0;
     const won=scored>conceded,drawn=scored===conceded,rating=Math.max(4,Math.min(10,6+(won?.3:drawn?.1:-.3)+goals*1.1+assists*.55));
     const appearances=Number(previous.appearances||0)+1;
     const nextStats={season:seasonKey,appearances,minutes:Number(previous.minutes||0)+90,goals:Number(previous.goals||0)+goals,assists:Number(previous.assists||0)+assists,yellow_cards:Number(previous.yellow_cards||0)+yellows,average_rating:Number((((Number(previous.average_rating||0)*Number(previous.appearances||0))+rating)/appearances).toFixed(2))};
     if(index>=0)seasonStats[index]=nextStats;else seasonStats.push(nextStats);
     development.careerStats=seasonStats.slice(-12);
     development.careerMatchIds=[...applied,fixture.id].slice(-2000);
     const {error:playerError}=await db.from("career_save_players").update({development}).eq("id",player.id).eq("save_id",currentCareer.save.id);
     if(playerError){
      const {data:latest}=await db.from("career_save_players").select("development").eq("id",player.id).eq("save_id",currentCareer.save.id).maybeSingle();
      if(!latest?.development?.careerMatchIds?.includes(fixture.id))throw new Error("No se pudieron guardar las estadísticas de "+player.player_name+": "+playerError.message);
      player.development=latest.development;
     }else player.development=development;
    }));
   }
  }
  await updateClub(home,hg,ag,fixture.id);await updateClub(away,ag,hg,fixture.id);
  const {error}=await db.from("career_save_fixtures").update({status:"finished",home_score:hg,away_score:ag,match_state}).eq("id",fixture.id).eq("save_id",currentCareer.save.id);
  if(error)throw new Error("No se pudo cerrar el partido simulado: "+error.message);
  fixture.status="finished";fixture.home_score=hg;fixture.away_score=ag;fixture.match_state=matchState;count++;
 }
 // Las demás competiciones comparten fecha de jornada: se cierran a la par
 // para que su calendario avance y no bloqueen el cierre de temporada.
 const background=currentCareer.fixtures.filter(f=>f.season===currentCareer.save.current_season&&f.competition_slug!==userFixture.competition_slug&&f.round_label===userFixture.round_label&&["scheduled","postponed"].includes(f.status));
 if(background.length)count+=await closeBackgroundFixtures(background);
 return count;
}

const NEWGEN_FIRST_NAMES=["Adrián","Hugo","Leo","Martín","Enzo","Nico","Iker","Dylan","Bruno","Álex","Thiago","Mateo","Gael","Pablo","Sergio","Iván","Noah","Daniel","Luca","Mario","Eric","Samuel","David","Rayan","Joel","Álvaro","Jaime","Unai","Lucas","Marc"];
const NEWGEN_LAST_NAMES=["Serrano","Navarro","Molina","Vega","Campos","Santos","Ortega","Cabrera","Iglesias","Romero","Delgado","Fuentes","Marín","Pascual","Herrera","Cortés","Ramos","Méndez","Soler","Gil","Paredes","Lorenzo","Castro","Benítez","Prieto","Rey","Arias","León","Vidal","Cano"];
const NEWGEN_NATIONALITIES=["España","Francia","Portugal","Argentina","Brasil","Marruecos","Países Bajos","Alemania","Italia","Uruguay","Colombia","Senegal","Nigeria","Inglaterra"];
function pickCareer(list){return list[Math.floor(Math.random()*list.length)]}
async function advanceSeasonIfComplete(){
 const save=currentCareer.save,settings=save.settings||{},horizon=Math.min(30,Math.max(20,Number(settings.career_horizon_years)||30));
 if(save.status==="archived"||settings.career_completed)return null;
 // Solo la competición principal marca el fin de temporada: los partidos de
 // las demás competiciones no los juega ni los simula la jornada del usuario
 // y antes dejaban la temporada bloqueada para siempre.
 let pendingQuery=db.from("career_save_fixtures").select("id").eq("save_id",save.id).eq("season",save.current_season).in("status",["scheduled","live","postponed"]);
 if(settings.competition_slug)pendingQuery=pendingQuery.eq("competition_slug",settings.competition_slug);
 const {data:pending,error:pendingError}=await pendingQuery.limit(1);
 if(pendingError)throw new Error("No se pudo comprobar el cierre de temporada: "+pendingError.message);
 if(pending?.length)return null;
 if(settings.last_transition_from===save.current_season)return null;
 if(settings.competition_slug){
  const {data:finishedMain,error:finishedError}=await db.from("career_save_fixtures").select("id").eq("save_id",save.id).eq("season",save.current_season).eq("competition_slug",settings.competition_slug).eq("status","finished").limit(1);
  if(finishedError)throw new Error("No se pudo comprobar el cierre de temporada: "+finishedError.message);
  if(!finishedMain?.length)return null;
  const {data:backgroundPending,error:backgroundError}=await loadAllRows(()=>db.from("career_save_fixtures").select("*").eq("save_id",save.id).eq("season",save.current_season).neq("competition_slug",settings.competition_slug).in("status",["scheduled","postponed"]).order("kickoff_at",{ascending:true}).order("id",{ascending:true}));
  if(backgroundError)throw new Error("No se pudieron cargar los partidos de las demás competiciones: "+backgroundError.message);
  if(backgroundPending?.length)await closeBackgroundFixtures(backgroundPending);
 }
 const startYear=Number((save.start_season.match(/20\d{2}/)||[])[0]||2026);
 const currentYear=Number((save.current_season.match(/20\d{2}/)||[])[0]||startYear);
 const completed=currentYear-startYear+1;
 if(completed>=horizon){
  const {error}=await db.from("career_saves").update({status:"archived",settings:{...settings,last_transition_from:save.current_season,career_completed:true}}).eq("id",save.id);
  if(error)throw new Error("No se pudo cerrar la carrera: "+error.message);
  save.status="archived";save.settings={...settings,last_transition_from:save.current_season,career_completed:true};
  return {completed:true,horizon};
 }
 if(!settings.competition_slug)throw new Error("La partida no tiene una competición asociada para crear la siguiente temporada.");
 const completedSeason=save.current_season;
 const nextYear=currentYear+1,nextSeason=nextYear+"/"+String(nextYear+1).slice(-2);
 const {data:dbPlayers,error:playersError}=await loadAllCareerRows("career_save_players",save.id,"player_name");
 if(playersError)throw new Error("No se pudo cargar la plantilla para preparar la nueva temporada: "+playersError.message);
 const updatedPlayers=(dbPlayers||[]).map(player=>{
  const development={...(player.development||{})};
  if(development.retired||development.last_age_advanced_season===save.current_season)return player;
  const age=player.age==null?null:Number(player.age)+1;
  const retirementAge=player.is_user_created?40:38;
  if(age!=null&&age>=retirementAge){
   return {...player,age,club_id:null,photo_url:null,development:{...development,retired:true,retired_age:age,retired_season:save.current_season,last_age_advanced_season:save.current_season}};
  }
  return {...player,age,development:{...development,last_age_advanced_season:save.current_season}};
 });
 for(let i=0;i<updatedPlayers.length;i+=100){
  const {error}=await db.from("career_save_players").upsert(updatedPlayers.slice(i,i+100),{onConflict:"id"});
  if(error)throw new Error("No se pudo actualizar la edad o retirada de la plantilla: "+error.message);
 }
 const existingByClub=new Map();
 for(const player of updatedPlayers){
  const dev=player.development||{};
  if(dev.origin==="newgen"&&dev.generation===nextSeason&&player.club_id){
   existingByClub.set(player.club_id,(existingByClub.get(player.club_id)||0)+1);
  }
 }
 const usedNames=new Set(updatedPlayers.map(p=>p.player_name));
 const retiredStars=(dbPlayers||[]).filter(oldPlayer=>{
  const updated=updatedPlayers.find(p=>p.id===oldPlayer.id);
  return updated?.development?.retired&&updated.development.retired_season===completedSeason&&Number(oldPlayer.current_overall)>=85;
 }).sort((a,b)=>Number(b.current_overall)-Number(a.current_overall));
 const legacySource=retiredStars[0]||null;
 const legacyClubId=legacySource&&currentCareer.clubs.some(c=>c.id===legacySource.club_id)?legacySource.club_id:currentCareer.clubs[0]?.id;
 let legacyAssigned=false;
 const generationOffset=stableSeed(save.id+"|"+nextSeason)%40;
 const newgenRows=[];
 for(const club of currentCareer.clubs){
  const already=existingByClub.get(club.id)||0;
  for(let n=already;n<2;n++){
   const slot=(newgenRows.length+generationOffset)%40;
   let talentTier=slot===0?"world_class":slot<=3?"elite":slot<=11?"high":"standard";
   let isLegacySuccessor=false;
   if(legacySource){
    if(slot===0)talentTier="high";
    if(!legacyAssigned&&club.id===legacyClubId){talentTier="world_class";legacyAssigned=true;isLegacySuccessor=true;}
   }
   const ranges={world_class:{base:[63,68],potential:[94,97]},elite:{base:[61,67],potential:[88,93]},high:{base:[59,66],potential:[82,87]},standard:{base:[55,64],potential:[70,81]}}[talentTier];
   const position=pickCareer(["POR","DFC","MC","DC"]);
   const overall=ranges.base[0]+Math.floor(Math.random()*(ranges.base[1]-ranges.base[0]+1));
   const potential=Math.max(overall+6,ranges.potential[0]+Math.floor(Math.random()*(ranges.potential[1]-ranges.potential[0]+1)));
   let playerName=pickCareer(NEWGEN_FIRST_NAMES)+" "+pickCareer(NEWGEN_LAST_NAMES);
   let attempts=0;
   while(usedNames.has(playerName)&&attempts<20){playerName=pickCareer(NEWGEN_FIRST_NAMES)+" "+pickCareer(NEWGEN_LAST_NAMES);attempts++;}
   if(usedNames.has(playerName))playerName+=" "+(usedNames.size+1);
   usedNames.add(playerName);
   const development={origin:"newgen",generation:nextSeason,progress_points:0,training_focus:"balanced",generated_face:false,talent_tier:talentTier};
   if(isLegacySuccessor)development.legacy_inspiration={former_player:legacySource.player_name,former_position:legacySource.position,retired_season:completedSeason};
   newgenRows.push({save_id:save.id,club_id:club.id,player_name:playerName,
    nationality:pickCareer(NEWGEN_NATIONALITIES),position,secondary_positions:[],photo_url:null,age:16+Math.floor(Math.random()*3),
    base_overall:overall,current_overall:overall,potential,market_value:Math.round(Math.pow(Math.max(1,overall-40),2)*850),
    weekly_wage:250+Math.floor(Math.random()*1250),is_user_created:false,development});
  }
 }
 const createdNewgens=[];
 for(let i=0;i<newgenRows.length;i+=100){
  const {data,error}=await db.from("career_save_players").insert(newgenRows.slice(i,i+100)).select("*");
  if(error)throw new Error("No se pudieron incorporar las nuevas generaciones: "+error.message);
  createdNewgens.push(...(data||[]));
 }
 // El desafío se evalúa con la clasificación final, antes de reiniciarla.
 const challengeResult=await advanceChallengeSeason();
 for(const club of currentCareer.clubs){
  const {error}=await db.from("career_save_clubs").update({points:0,played:0,wins:0,draws:0,losses:0,goals_for:0,goals_against:0}).eq("id",club.id);
  if(error)throw new Error("No se pudo reiniciar la clasificación: "+error.message);
  Object.assign(club,{points:0,played:0,wins:0,draws:0,losses:0,goals_for:0,goals_against:0});
 }
 // Cada competición repite su calendario con sus clubes; antes todos los
 // clubes caían en una única liga gigante de la competición principal.
 const schedule=careerScheduleForNextSeason(settings,currentCareer.fixtures,save.current_season,currentCareer.clubs);
 const fixtures=schedule.flatMap(entry=>makeCareerFixtures(entry.clubIds,entry.competition,nextSeason)
  .map(f=>({...f,save_id:save.id,competition_slug:entry.competition.slug,season:nextSeason})));
 if(!fixtures.length)throw new Error("No se pudo construir el calendario de la siguiente temporada.");
 const loadSeasonFixtures=()=>loadAllRows(()=>db.from("career_save_fixtures").select("*").eq("save_id",save.id).eq("season",nextSeason).order("kickoff_at",{ascending:true}).order("id",{ascending:true}));
 let {data:seasonFixtures,error:fixtureReadError}=await loadSeasonFixtures();
 if(fixtureReadError)throw new Error("No se pudo comprobar el calendario de la nueva temporada: "+fixtureReadError.message);
 if(!fixturesMatchExpected(seasonFixtures,fixtures)){
  if((seasonFixtures||[]).length){
   const {error:deleteError}=await db.from("career_save_fixtures").delete().eq("save_id",save.id).eq("season",nextSeason);
   if(deleteError)throw new Error("No se pudo reparar un calendario parcial: "+deleteError.message);
  }
  await insertBatches("career_save_fixtures",fixtures,100);
  const refreshed=await loadSeasonFixtures();
  if(refreshed.error)throw new Error("No se pudo verificar el calendario creado: "+refreshed.error.message);
  seasonFixtures=refreshed.data||[];
 }
 const nextSettings={...settings,last_transition_from:save.current_season,last_generated_season:nextSeason,career_horizon_years:horizon,challenge:challengeResult?.challenge||settings.challenge};
 const {error:saveError}=await db.from("career_saves").update({current_season:nextSeason,game_date:nextYear+"-07-01",settings:nextSettings}).eq("id",save.id);
 if(saveError)throw new Error("La nueva temporada está preparada, pero no se pudo actualizar la partida: "+saveError.message);
 save.current_season=nextSeason;save.game_date=nextYear+"-07-01";save.settings=nextSettings;
 currentCareer.players=updatedPlayers.concat(createdNewgens);
 currentCareer.fixtures=(currentCareer.fixtures||[]).filter(f=>f.season!==nextSeason).concat(seasonFixtures||[]);
 return {advanced:true,season:nextSeason,newgens:createdNewgens.length,challenge:challengeResult,retirements:updatedPlayers.filter(p=>p.development?.retired&&p.development?.retired_season===completedSeason).length};
}

async function finishInteractiveMatch(){
 const m=liveMatch;if(!m||m.finished||m.finishing)return;
 m.finishing=true;
 if(!m.fullTimeEventAdded){addMatchEvent("full_time",90,null,"🏁 Final del encuentro. "+m.home.club_name+" "+m.homeGoals+" - "+m.awayGoals+" "+m.away.club_name+".");m.fullTimeEventAdded=true;}
 const eventRows=m.events.filter(e=>["goal","yellow_card","chance","half_time","full_time","tactical","substitution","fatigue"].includes(e.type)).map((e,index)=>({
  event_key:"event-"+index,
  save_id:currentCareer.save.id,fixture_id:m.fixture.id,minute:e.minute,event_type:e.type,club_id:e.clubId,
  player_id:e.playerId||null,secondary_player_id:e.secondaryPlayerId||null,
  details:{text:e.text,home_score:m.homeGoals,away_score:m.awayGoals,engine:"pc-match-engine-2.0"}
 }));
 const decisionRows=m.decisions.map((d,index)=>({decision_key:"decision-"+index,save_id:currentCareer.save.id,fixture_id:m.fixture.id,minute:d.minute,decision_type:d.decision_type,prompt:d.prompt,options:d.options,selected_option:d.selected_option,applied_effects:d.applied_effects}));
 if(eventRows.length&&!m.eventsPersisted){
  try{
   const {error}=await db.from("career_save_match_events").upsert(eventRows,{onConflict:"fixture_id,event_key",ignoreDuplicates:true});
   if(error)throw error;
   m.eventsPersisted=true;
  }catch(error){m.finishing=false;await renderLiveMatch();alert("No se pudieron guardar los eventos del partido. Puedes reintentar sin duplicarlos: "+(error.message||"Error de conexión"));return;}
 }
 if(decisionRows.length&&!m.decisionsPersisted){
  try{
   const {error}=await db.from("career_save_match_decisions").upsert(decisionRows,{onConflict:"fixture_id,decision_key",ignoreDuplicates:true});
   if(error)throw error;
   m.decisionsPersisted=true;
  }catch(error){m.finishing=false;await renderLiveMatch();alert("No se pudieron guardar tus decisiones. Puedes reintentarlo sin duplicarlas: "+(error.message||"Error de conexión"));return;}
 }
 if(!m.fixturePersisted){
  try{
   const {error:fixtureError}=await db.from("career_save_fixtures").update({status:"finished",home_score:m.homeGoals,away_score:m.awayGoals,match_state:{engine:"pc-match-engine-2.0",decisions:m.decisions,events:m.events}}).eq("id",m.fixture.id);
   if(fixtureError)throw fixtureError;
   m.fixturePersisted=true;m.fixture.status="finished";m.fixture.home_score=m.homeGoals;m.fixture.away_score=m.awayGoals;
  }catch(error){m.finishing=false;await renderLiveMatch();alert("No se pudo guardar el resultado. Puedes reintentar: "+(error.message||"Error de conexión"));return;}
 }
 const updateClub=async(team,scored,conceded,fixtureId=m.fixture.id)=>{
  const isUserHome=team.id===m.userClub.id&&m.home.id===team.id;
  const infrastructure=getClubInfrastructure(currentCareer.managerClub.id);
  const gateRevenue=isUserHome?Math.round(stadiumCapacity(infrastructure.stadium)*0.58*18):0;
  const {data:applied,error}=await db.rpc("career_apply_fixture_club_result",{
   p_fixture_id:fixtureId,p_club_id:team.id,p_scored:scored,p_conceded:conceded,p_gate_revenue:gateRevenue
  });
  if(error)throw new Error("No se pudo actualizar la clasificación de "+team.club_name+": "+error.message);
  if(applied===false){
   const {data:latest,error:readError}=await db.from("career_save_clubs").select("*").eq("id",team.id).eq("save_id",currentCareer.save.id).single();
   if(readError)throw new Error("No se pudo sincronizar la clasificación de "+team.club_name+": "+readError.message);
   Object.assign(team,latest);
  }else{
   const win=scored>conceded,draw=scored===conceded;
   team.played=Number(team.played||0)+1;
   team.wins=Number(team.wins||0)+(win?1:0);
   team.draws=Number(team.draws||0)+(draw?1:0);
   team.losses=Number(team.losses||0)+(!win&&!draw?1:0);
   team.goals_for=Number(team.goals_for||0)+scored;
   team.goals_against=Number(team.goals_against||0)+conceded;
   team.points=Number(team.points||0)+(win?3:draw?1:0);
   team.budget=Number(team.budget||0)+gateRevenue;
  }
  if(isUserHome){currentCareer.managerClub.budget=Number(team.budget||0);}
 };
 try{
  await updateClub(m.home,m.homeGoals,m.awayGoals);await updateClub(m.away,m.awayGoals,m.homeGoals);
  const userPlayers=currentCareer.players.filter(p=>p.club_id===m.userClub.id);
  const won=(m.home.id===m.userClub.id?m.homeGoals>m.awayGoals:m.awayGoals>m.homeGoals);
  const drawn=m.homeGoals===m.awayGoals;
  // La participación real se calcula con el once que el motor utilizó, incluido el once automático de emergencia.
  const lineupIds=new Set([...(m.playerMinutes||new Map())].filter(([,minutes])=>minutes>0).map(([id])=>id));
  const infrastructure=getClubInfrastructure(currentCareer.managerClub.id);
  const medicalRecovery=Number(infrastructure.medical||0)*2;
  const trainingBoost=1+(Number(infrastructure.training||0)*0.08)+(Number(infrastructure.academy||0)*0.04);
  const targets={
   balanced:["passing","ball_control","stamina"],
   technical:["dribbling","passing","ball_control"],
   physical:["pace","stamina","strength","physical"],
   tactical:["passing","positioning","defending"],
   goalkeeping:["reflexes","handling","diving"],
   pace:["pace","stamina"],strength:["strength","physical"],stamina:["stamina","physical"],
   shooting:["shooting","positioning"],passing:["passing","ball_control"],
   dribbling:["dribbling","ball_control"],defending:["defending","positioning"],
   attacking:["shooting","positioning","dribbling"],defensive:["defending","strength","positioning"]
  };
  const liveGoalsByPlayer=new Map(),liveAssistsByPlayer=new Map(),liveYellowsByPlayer=new Map();
  const addPlayerEventCount=(map,id)=>{if(id===null||id===undefined||id==="")return;const key=String(id);map.set(key,(map.get(key)||0)+1);};
  for(const event of m.events){if(event.type==="goal"){addPlayerEventCount(liveGoalsByPlayer,event.playerId);addPlayerEventCount(liveAssistsByPlayer,event.secondaryPlayerId);}else if(event.type==="yellow_card")addPlayerEventCount(liveYellowsByPlayer,event.playerId);}
  const userMatchPerformances=userPlayers.filter(p=>Number(m.playerMinutes?.get(String(p.id))||0)>0).map(p=>{const events=m.events.filter(event=>String(event.playerId)===String(p.id));const goals=liveGoalsByPlayer.get(String(p.id))||0,assists=liveAssistsByPlayer.get(String(p.id))||0,yellows=liveYellowsByPlayer.get(String(p.id))||0,tackles=events.filter(e=>e.type==="tackle").length,interceptions=events.filter(e=>e.type==="interception").length,saves=events.filter(e=>e.type==="save").length,minutes=Number(m.playerMinutes.get(String(p.id))||0),stamina=Number(m.staminaByPlayer.get(String(p.id))??100),rating=Math.max(4,Math.min(10,Number((6+(won?.25:drawn?.1:-.25)+goals*1.15+assists*.65+tackles*.18+interceptions*.2+saves*.35-yellows*.35+(stamina-70)*.008).toFixed(1))));return {player:p,minutes,goals,assists,yellows,tackles,interceptions,saves,stamina,rating};}).sort((a,b)=>b.rating-a.rating);
  const matchMvp=userMatchPerformances[0]||null;
  for(let i=0;i<userPlayers.length;i+=10){
   const batch=userPlayers.slice(i,i+10);
   const batchResults=await Promise.allSettled(batch.map(async p=>{
    const development={...(p.development||{})};
    // Un jugador ya actualizado no vuelve a recibir carga, estadísticas ni progresión si se reintenta el cierre.
    if((development.careerMatchIds||[]).includes(m.fixture.id))return;
    const played=lineupIds.has(String(p.id));
    let fitness=Math.max(35,Math.min(100,Number(p.fitness??100)-(played?7:2)+medicalRecovery));
    const morale=Math.max(20,Math.min(100,Number(p.morale??75)+(won?4:drawn?1:-4)+(played?1:0)));
    const update={fitness,morale};
    // Lesiones reales: recuperación semanal de los ya lesionados y
    // riesgo nuevo para los que jugaron (presión, físico, edad, médico).
    if(isPlayerInjured(p)){
     const recovery=advanceInjuryRecovery(p,infrastructure.medical);
     if(recovery.recovered){update.injury_status="fit";fitness=recovery.fitness;update.fitness=fitness;delete development.injury;(m.recoveredPlayers=m.recoveredPlayers||[]).push(p.player_name);}
     else{development.injury={...(development.injury||{type:"Lesión"}),weeksLeft:recovery.weeksLeft};update.fitness=Math.min(fitness,60);}
    }else if(played){
     const injury=rollInjury(p,{minutes:Number(m.playerMinutes?.get(String(p.id))||0),pressing:"medium",medicalLevel:infrastructure.medical,riskMultiplier:tacticModifiers(m.tactics).injuryRisk});
     if(injury){update.injury_status="injured";update.fitness=Math.min(fitness,45);development.injury={...injury,sinceFixture:m.fixture.id};(m.newInjuries=m.newInjuries||[]).push(p.player_name+" ("+injury.type.toLowerCase()+", "+injury.weeks+(injury.weeks===1?" semana":" semanas")+")");}
    }
    const seasonKey=String(currentCareer.save.current_season||currentCareer.save.season||"Temporada actual");
    const seasonStats=[...(development.careerStats||[])];
    const statsIndex=seasonStats.findIndex(row=>row.season===seasonKey);
    const previousStats=statsIndex>=0?seasonStats[statsIndex]:{season:seasonKey,appearances:0,minutes:0,goals:0,assists:0,yellow_cards:0,average_rating:0};
    const appeared=Number(m.playerMinutes?.get(String(p.id))||0)>0;
    if(appeared){
     const scored=liveGoalsByPlayer.get(String(p.id))||0,assisted=liveAssistsByPlayer.get(String(p.id))||0,yellowCards=liveYellowsByPlayer.get(String(p.id))||0;
     const playerEvents=m.events.filter(event=>String(event.playerId)===String(p.id));
     const tackles=playerEvents.filter(event=>event.type==="tackle").length,interceptions=playerEvents.filter(event=>event.type==="interception").length,saves=playerEvents.filter(event=>event.type==="save").length;
     const minutes=Number(m.playerMinutes.get(String(p.id))||0),stamina=Number(m.staminaByPlayer.get(String(p.id))??100);
     const teamWon=won,teamDrawn=drawn;
     const rating=Math.max(4,Math.min(10,Number((6+(teamWon?.25:teamDrawn?.1:-.25)+scored*1.15+assisted*.65+tackles*.18+interceptions*.2+saves*.35-yellowCards*.35+(stamina-70)*.008).toFixed(1))));
     const appearances=Number(previousStats.appearances||0)+1;
     const nextStats={season:seasonKey,appearances,minutes:Number(previousStats.minutes||0)+minutes,goals:Number(previousStats.goals||0)+scored,assists:Number(previousStats.assists||0)+assisted,yellow_cards:Number(previousStats.yellow_cards||0)+yellowCards,average_rating:Number((((Number(previousStats.average_rating||0)*Number(previousStats.appearances||0))+rating)/appearances).toFixed(2))};
     if(statsIndex>=0)seasonStats[statsIndex]=nextStats;else seasonStats.push(nextStats);
     development.careerStats=seasonStats.slice(-12);
     development.lastMatch={fixtureId:m.fixture.id,opponent:(m.home.id===m.userClub.id?m.away.club_name:m.home.club_name),date:m.fixture.kickoff_at,minutes,rating,goals:scored,assists:assisted,yellowCards,tackles,interceptions,saves,stamina:Math.round(stamina)};
    }
    const age=Number(p.age)||25,eligible=age<=30;
    const pace=age<=23?18:age<=27?12:age<=30?7:0;
    const points=Number(development.progress_points||0)+(eligible?Math.round((played?pace:Math.max(3,pace*.55))*trainingBoost):0);
    const attrs={...(development.attributes||buildPlayerAttributes(p))};
    const growthLevels=eligible?Math.floor(points/100):0;
    const focus=development.training_focus||"balanced";
    const choices=targets[focus]||targets.balanced;
    const previousGrowth=Number(development.attributeGrowthCount||0);
    for(let level=0;level<growthLevels;level++){
     const salt=previousGrowth+level;
     const chosen=choices[stableSeed(String(p.id||p.player_name)+"|"+seasonKey+"|"+salt)%choices.length];
     attrs[chosen]=Math.min(99,Number(attrs[chosen]||50)+1);
    }
    if(growthLevels>0&&age<=23&&Number(p.current_overall)>0&&Number(p.potential)>Number(p.current_overall)){
     update.current_overall=Math.min(Number(p.potential),Number(p.current_overall)+growthLevels);
    }
    development.attributeGrowthCount=previousGrowth+growthLevels;
    development.progress_points=points-growthLevels*100;
    development.attributes=attrs;
    development.careerMatchIds=[...(development.careerMatchIds||[]),m.fixture.id].slice(-2000);
    update.development=development;
    const {error}=await db.from("career_save_players").update(update).eq("id",p.id).eq("save_id",currentCareer.save.id);
    if(error){
     const {data:latest}=await db.from("career_save_players").select("fitness,morale,current_overall,development,injury_status").eq("id",p.id).eq("save_id",currentCareer.save.id).maybeSingle();
     if(!latest?.development?.careerMatchIds?.includes(m.fixture.id))throw new Error("No se pudo actualizar el estado y desarrollo de la plantilla: "+error.message);
     Object.assign(p,latest);
    }else Object.assign(p,update);
    p.morale=Number(p.morale??morale);p.fitness=Number(p.fitness??fitness);
   }));
   const failedPlayer=batchResults.find(result=>result.status==="rejected");
   if(failedPlayer)throw failedPlayer.reason;
  }
  for(const [clubId,roster] of (m.rostersByClub||new Map()).entries()){
   if(clubId===m.userClub.id)continue;
   for(let i=0;i<roster.length;i+=10){
    await Promise.all(roster.slice(i,i+10).map(async player=>{
     const development={...(player.development||{})};
     if((development.careerMatchIds||[]).includes(m.fixture.id))return;
     development.careerMatchIds=[...(development.careerMatchIds||[]),m.fixture.id].slice(-2000);
     const seasonKey=String(currentCareer.save.current_season||currentCareer.save.season||"Temporada actual"),seasonStats=[...(development.careerStats||[])],index=seasonStats.findIndex(row=>row.season===seasonKey);
     const previous=index>=0?seasonStats[index]:{season:seasonKey,appearances:0,minutes:0,goals:0,assists:0,yellow_cards:0,average_rating:0};
     const goals=liveGoalsByPlayer.get(String(player.id))||0,assists=liveAssistsByPlayer.get(String(player.id))||0,yellows=liveYellowsByPlayer.get(String(player.id))||0;
     const teamWon=(clubId===m.home.id?m.homeGoals>m.awayGoals:m.awayGoals>m.homeGoals),teamDrawn=m.homeGoals===m.awayGoals;
     const rating=Math.max(4,Math.min(10,6+(teamWon?.3:teamDrawn?.1:-.3)+goals*1.1+assists*.55)),appearances=Number(previous.appearances||0)+1;
     const nextStats={season:seasonKey,appearances,minutes:Number(previous.minutes||0)+90,goals:Number(previous.goals||0)+goals,assists:Number(previous.assists||0)+assists,yellow_cards:Number(previous.yellow_cards||0)+yellows,average_rating:Number((((Number(previous.average_rating||0)*Number(previous.appearances||0))+rating)/appearances).toFixed(2))};
     if(index>=0)seasonStats[index]=nextStats;else seasonStats.push(nextStats);
     development.careerStats=seasonStats.slice(-12);
     const update={development};
     const injury=rollInjury(player,{minutes:Number(m.playerMinutes?.get(String(player.id))||90)});
     if(injury){update.injury_status="injured";update.fitness=Math.min(Number(player.fitness??90),45);development.injury={...injury,sinceFixture:m.fixture.id};}
     const {error}=await db.from("career_save_players").update(update).eq("id",player.id).eq("save_id",currentCareer.save.id);
     if(error)throw new Error("No se pudieron guardar las estadísticas de "+player.player_name+": "+error.message);
     Object.assign(player,update);
    }));
   }
  }
  const simulated=await simulateOtherMatchesInRound(m.fixture,updateClub);
  const economyEntry=await applyMatchdayEconomy(m);
  const seasonTransition=await advanceSeasonIfComplete();
  if(!seasonTransition?.advanced&&!seasonTransition?.completed)await db.from("career_saves").update({game_date:m.fixture.kickoff_at.slice(0,10)}).eq("id",currentCareer.save.id);
  const economyText=economyEntry?" Economía semanal: salarios "+formatMoney(economyEntry.wages)+", ingresos "+formatMoney(economyEntry.commercial+economyEntry.gate)+", mantenimiento "+formatMoney(economyEntry.maintenance)+" · neto "+(economyEntry.net>=0?"+":"")+formatMoney(economyEntry.net)+".":"";
  const injuryText=(m.newInjuries?.length?" 🚑 Lesionados: "+m.newInjuries.join(", ")+".":"")+(m.recoveredPlayers?.length?" ✅ Altas médicas: "+m.recoveredPlayers.join(", ")+".":"");
  const transitionText=economyText+injuryText+(seasonTransition?.completed?" La carrera ha completado sus "+seasonTransition.horizon+" temporadas.":seasonTransition?.advanced?" Comienza "+seasonTransition.season+": han llegado nuevas generaciones de futbolistas y se han actualizado las plantillas.":"");
  m.finished=true;m.finishing=false;try{localStorage.removeItem(LIVE_MATCH_SNAPSHOT_KEY)}catch{}
  const allMatchPlayers=[...new Map([...m.squadsByClub.values()].flat().map(player=>[String(player.id),player])).values()];
  const reportPlayers=allMatchPlayers.filter(player=>Number(m.playerMinutes?.get(String(player.id))||0)>0).map(player=>{const events=m.events.filter(event=>String(event.playerId)===String(player.id)),goals=events.filter(event=>event.type==="goal").length,assists=m.events.filter(event=>event.type==="goal"&&String(event.secondaryPlayerId)===String(player.id)).length,yellows=events.filter(event=>event.type==="yellow_card").length,tackles=events.filter(event=>event.type==="tackle").length,interceptions=events.filter(event=>event.type==="interception").length,saves=events.filter(event=>event.type==="save").length,minutes=Number(m.playerMinutes.get(String(player.id))||0),stamina=Number(m.staminaByPlayer.get(String(player.id))??100),teamWin=(player.club_id===m.home.id?m.homeGoals>m.awayGoals:m.awayGoals>m.homeGoals),teamDraw=m.homeGoals===m.awayGoals,rating=Math.max(4,Math.min(10,Number((6+(teamWin?.25:teamDraw?.1:-.25)+goals*1.15+assists*.65+tackles*.18+interceptions*.2+saves*.35-yellows*.35+(stamina-70)*.008).toFixed(1))));return {id:String(player.id),name:player.player_name||"Jugador",club:player.club_id===m.home.id?m.home.club_name:m.away.club_name,photo:player.photo_url||"",minutes,goals,assists,yellows,tackles,interceptions,saves,rating};}).sort((a,b)=>b.rating-a.rating);
  const eventCount=(clubId,type)=>m.events.filter(event=>event.clubId===clubId&&event.type===type).length;
  const reportStats=[{label:"Goles",home:m.homeGoals,away:m.awayGoals},{label:"Ocasiones",home:eventCount(m.home.id,"chance"),away:eventCount(m.away.id,"chance")},{label:"Tarjetas amarillas",home:eventCount(m.home.id,"yellow_card"),away:eventCount(m.away.id,"yellow_card")},{label:"Entradas",home:eventCount(m.home.id,"tackle"),away:eventCount(m.away.id,"tackle")},{label:"Intercepciones",home:eventCount(m.home.id,"interception"),away:eventCount(m.away.id,"interception")},{label:"Paradas",home:eventCount(m.home.id,"save"),away:eventCount(m.away.id,"save")},{label:"Sustituciones",home:m.userClub.id===m.home.id?m.substitutions.length:0,away:m.userClub.id===m.away.id?m.substitutions.length:0}];
  m.report={players:reportPlayers,mvp:reportPlayers[0]||null,home:{goals:m.homeGoals},away:{goals:m.awayGoals},stats:reportStats,transitionText};
  m.finished=true;m.finishing=false;try{localStorage.removeItem(LIVE_MATCH_SNAPSHOT_KEY)}catch{}stopMatchClock();await renderLiveMatch();
 }catch(error){m.finishing=false;await renderLiveMatch();alert("El resultado está guardado, pero faltan actualizaciones de la jornada. Puedes reintentar sin duplicar los resultados ya procesados: "+error.message);}
}
const FORMATION_SLOTS={"4-3-3":["POR","DFC","DFC","DFC","DFC","MC","MC","MC","DC","DC","DC"],"4-2-3-1":["POR","DFC","DFC","DFC","DFC","MC","MC","MC","MC","MC","DC"],"4-4-2":["POR","DFC","DFC","DFC","DFC","MC","MC","MC","MC","DC","DC"],"3-5-2":["POR","DFC","DFC","DFC","MC","MC","MC","MC","MC","DC","DC"],"3-4-3":["POR","DFC","DFC","DFC","MC","MC","MC","MC","DC","DC","DC"],"5-3-2":["POR","DFC","DFC","DFC","DFC","DFC","MC","MC","MC","DC","DC"],"4-1-4-1":["POR","DFC","DFC","DFC","DFC","MC","MC","MC","MC","MC","DC"]};

function renderMatchdayBriefing(club,players){
 const host=$("workspaceContent");if(!host||!currentCareer)return;
 const fixture=nextUserFixture(),clubById=new Map(currentCareer.clubs.map(item=>[item.id,item]));
 if(!fixture){host.insertAdjacentHTML("afterbegin",'<section class="matchday-briefing"><div class="matchday-briefing-head"><span>PREPARACIÓN DE PARTIDO</span><b>SIN PARTIDO PROGRAMADO</b></div><p class="workspace-note">No hay un próximo encuentro disponible en el calendario de esta partida.</p></section>');return;}
 const home=clubById.get(fixture.home_club_id),away=clubById.get(fixture.away_club_id),opponent=fixture.home_club_id===club.id?away:home;
 const homeName=home?.club_name||"Local",awayName=away?.club_name||"Visitante";
 const kickoff=fixture.kickoff_at?new Date(fixture.kickoff_at).toLocaleString("es-ES",{dateStyle:"medium",timeStyle:"short"}):"Fecha por confirmar";
 const opponentPlayers=currentCareer.players.filter(p=>p.club_id===opponent?.id).sort((a,b)=>(Number(b.current_overall)||0)-(Number(a.current_overall)||0)).slice(0,5);
 const strength=opponentPlayers.length?(opponentPlayers.reduce((sum,p)=>sum+(Number(p.current_overall)||60),0)/opponentPlayers.length).toFixed(1):"—";
 const form=players.filter(p=>Number(p.fitness??100)<65).sort((a,b)=>(Number(a.fitness??100)-Number(b.fitness??100))).slice(0,3);
 const warning=form.length?'<div class="matchday-warning"><b>ATENCIÓN AL FÍSICO</b><span>'+form.map(p=>escapeHtml(p.player_name)+' ('+Math.round(Number(p.fitness??100))+'%)').join(" · ")+'</span></div>':'<div class="matchday-ready"><b>PLANTILLA EN CONDICIONES</b><span>No hay titulares potenciales con fatiga crítica detectada.</span></div>';
 const opponentKitVariant=opponent&&away&&opponent.id===away.id?"away":"home";
 const opponentFaces=opponentPlayers.map(p=>'<div class="matchday-opponent-player"><span>'+pcPlayerFace(p,opponent,{kitVariant:opponentKitVariant,fallbackHtml:playerAvatar(p)||undefined})+'</span><b>'+escapeHtml(p.player_name)+'</b><small>'+escapeHtml(p.position||"—")+' · '+(p.current_overall??"—")+'</small></div>').join("");
 host.insertAdjacentHTML("afterbegin",'<section class="matchday-briefing"><div class="matchday-briefing-head"><span>JORNADA · CENTRO DE PARTIDO</span><b>PRÓXIMO ENCUENTRO</b></div><div class="matchday-fixture"><div class="matchday-side"><div class="matchday-crest">'+(home?clubCrestMarkup(home):"")+'</div>'+(home?'<div class="matchday-kit">'+pcKitSvg(home,"home")+'</div>':"")+'<strong>'+escapeHtml(homeName)+'</strong><small>LOCAL</small></div><div class="matchday-versus"><b>VS</b><small>'+escapeHtml(kickoff)+'</small></div><div class="matchday-side"><div class="matchday-crest">'+(away?clubCrestMarkup(away):"")+'</div>'+(away?'<div class="matchday-kit">'+pcKitSvg(away,"away")+'</div>':"")+'<strong>'+escapeHtml(awayName)+'</strong><small>VISITANTE</small></div></div><div class="matchday-meta"><div><small>RIVAL</small><b>'+escapeHtml(opponent?.club_name||"Por confirmar")+'</b></div><div><small>MEDIA TOP 5 RIVAL</small><b>'+strength+'</b></div><div><small>TU PLANTILLA</small><b>'+players.length+' jugadores</b></div></div><div class="matchday-opponent"><div class="matchday-section-title"><b>CLAVES DEL RIVAL</b><span>5 JUGADORES CON MAYOR MEDIA</span></div><div class="matchday-opponent-list">'+(opponentFaces||'<p class="workspace-note">No hay datos de plantilla rival disponibles.</p>')+'</div></div>'+warning+'<div class="matchday-footer"><span>Prepara el once y guarda tus instrucciones antes de saltar al partido.</span><button type="button" class="btn secondary" id="matchdayScrollLineup">IR AL ONCE TITULAR ↓</button></div></section>');
 pcHydrateFaces(host);
 const jump=$("matchdayScrollLineup");jump?.addEventListener("click",()=>{$("lineupSlots")?.scrollIntoView({behavior:"smooth",block:"center"});});
}

function resolveTacticalLineup(tactic,players,formationOverride=null){
 const formation=formationOverride||tactic.formation||tactic.lineup?.formation||"4-3-3";
 const slots=FORMATION_SLOTS[formation]||FORMATION_SLOTS["4-3-3"];
 const saved=tactic.lineup?.slots||[],used=new Set(),available=players.filter(player=>!isPlayerInjured(player));
 const resolved=[];
 slots.forEach((position,index)=>{
  const eligible=available.filter(player=>player.position===position||player.secondary_positions?.includes(position)||plannerPositionGroup(player.position)===plannerPositionGroup(position)).sort((a,b)=>{const aExact=a.position===position||a.secondary_positions?.includes(position),bExact=b.position===position||b.secondary_positions?.includes(position);return Number(bExact)-Number(aExact)||(Number(b.current_overall)||0)-(Number(a.current_overall)||0)||String(a.player_name||"").localeCompare(String(b.player_name||""),"es");});
  const stored=saved.find((item,itemIndex)=>Number(item.slot??itemIndex)===index)?.player_id;
  let player=stored?eligible.find(candidate=>String(candidate.id)===String(stored)&&!used.has(String(candidate.id))):null;
  if(!player)player=eligible.find(candidate=>!used.has(String(candidate.id)))||null;
  if(player)used.add(String(player.id));
  resolved.push({slot:index,position,player_id:player?.id||null,player});
 });
 return resolved;
}
function renderLineupBuilder(tactic,players){
 const formation=$("tFormation")?.value||tactic.formation||tactic.lineup?.formation||"4-3-3",slots=FORMATION_SLOTS[formation]||FORMATION_SLOTS["4-3-3"];
 const resolved=resolveTacticalLineup(tactic,players,formation),container=$("lineupSlots");if(!container)return;
 container.innerHTML=slots.map((pos,i)=>{const eligible=players.filter(p=>!isPlayerInjured(p)&&(p.position===pos||p.secondary_positions?.includes(pos)||plannerPositionGroup(p.position)===plannerPositionGroup(pos))).sort((a,b)=>{const aExact=a.position===pos||a.secondary_positions?.includes(pos),bExact=b.position===pos||b.secondary_positions?.includes(pos);return Number(bExact)-Number(aExact)||(Number(b.current_overall)||0)-(Number(a.current_overall)||0)||String(a.player_name||"").localeCompare(String(b.player_name||""),"es");});const chosen=resolved[i]?.player_id||"";return '<label class="lineup-slot"><b>'+(i+1)+'. '+pos+'</b><select data-lineup-slot="'+i+'"><option value="">— Sin asignar —</option>'+eligible.map(p=>'<option value="'+p.id+'" '+(String(p.id)===String(chosen)?"selected":"")+(isPlayerInjured(p)?" disabled":"")+' >'+escapeHtml(p.player_name)+' · '+(p.current_overall??"—")+(isPlayerInjured(p)?" · 🚑 "+injuryWeeksRemaining(p)+" sem.":"")+'</option>').join("")+'</select></label>';}).join("");
 container.querySelectorAll("select").forEach(select=>select.addEventListener("change",()=>{const selected=[...container.querySelectorAll("select")].map(x=>x.value).filter(Boolean);if(new Set(selected).size!==selected.length){alert("No puedes alinear al mismo jugador dos veces.");select.value="";}updateLineupRating();}));
 updateLineupRating();
}
function renderTacticalPitch(){
 const host=$("tacticalPitch");if(!host||!currentCareer)return;
 const formation=$("tFormation")?.value||"4-3-3",slots=FORMATION_SLOTS[formation]||FORMATION_SLOTS["4-3-3"];
 const layouts={
  "4-3-3":[[50,89],[12,70],[38,73],[62,73],[88,70],[27,47],[50,43],[73,47],[18,19],[50,14],[82,19]],
  "4-2-3-1":[[50,89],[12,70],[38,73],[62,73],[88,70],[37,58],[63,58],[18,36],[50,32],[82,36],[50,13]],
  "4-4-2":[[50,89],[12,70],[38,73],[62,73],[88,70],[12,46],[38,46],[62,46],[88,46],[35,17],[65,17]],
  "3-5-2":[[50,89],[20,70],[50,73],[80,70],[10,47],[30,43],[50,47],[70,43],[90,47],[35,17],[65,17]],
  "3-4-3":[[50,89],[20,70],[50,73],[80,70],[18,46],[39,43],[61,43],[82,46],[18,17],[50,14],[82,17]],
  "5-3-2":[[50,89],[10,70],[30,73],[50,75],[70,73],[90,70],[25,44],[50,47],[75,44],[35,17],[65,17]],
  "4-1-4-1":[[50,89],[12,70],[38,73],[62,73],[88,70],[50,57],[12,37],[38,37],[62,37],[88,37],[50,13]]
 };
 const coords=layouts[formation]||layouts["4-3-3"];
 const selected=new Map([...document.querySelectorAll("#lineupSlots select")].map(select=>[Number(select.dataset.lineupSlot),select.value]));
 const items=slots.map((position,index)=>{
  const [x,y]=coords[index]||[50,50],player=currentCareer.players.find(p=>p.id===selected.get(index));
  const initials=player?String(player.player_name||"").split(/\\s+/).slice(0,2).map(part=>part[0]||"").join("").toUpperCase():"?";
  const rating=player?.current_overall!=null?player.current_overall:"—";
   const face=player?pcPlayerFace(player,currentCareer.managerClub):'<span>'+escapeHtml(initials)+'</span>';
  return '<article class="tactic-player '+(player?"is-selected":"is-empty")+' '+pcCardTier(player?.current_overall)+'" style="--player-x:'+x+'%;--player-y:'+y+'%"><div class="tactic-player-face">'+face+'<b>'+escapeHtml(String(index+1))+'</b></div><strong>'+escapeHtml(player?.player_name||"Sin asignar")+'</strong><small>'+escapeHtml(position)+' · '+rating+'</small></article>';
 }).join("");
 const selectedCount=[...selected.values()].filter(Boolean).length;
  host.innerHTML='<div class="tactic-pitch-lines"><span class="tactic-halfway"></span><span class="tactic-circle"></span><span class="tactic-box tactic-box-top"></span><span class="tactic-box tactic-box-bottom"></span><span class="tactic-goal tactic-goal-top"></span><span class="tactic-goal tactic-goal-bottom"></span><span class="tactic-spot tactic-spot-top"></span><span class="tactic-spot tactic-spot-bottom"></span></div><div class="tactic-pitch-label tactic-home-label">TU EQUIPO · '+escapeHtml(formation)+'</div><div class="tactic-pitch-label tactic-away-label">ATAQUE ↑</div>'+items+'<div class="tactic-pitch-footer">'+selectedCount+'/11 JUGADORES · VISTA DE PARTIDO</div>';
 pcHydrateFaces(host);
}
function getSelectedLineup(){return [...document.querySelectorAll("#lineupSlots select")].map((s,i)=>({slot:i,position:FORMATION_SLOTS[$("tFormation")?.value||"4-3-3"][i],player_id:s.value||null})).filter(x=>x.player_id);}
function updateLineupRating(){const ids=getSelectedLineup().map(x=>x.player_id),list=currentCareer.players.filter(p=>ids.includes(p.id)),known=list.filter(p=>Number.isFinite(p.current_overall));$("lineupRating").textContent="Once asignado: "+ids.length+"/11 · Media conocida: "+(known.length?(known.reduce((n,p)=>n+p.current_overall,0)/known.length).toFixed(1):"—")+" · "+known.length+" medias verificadas";renderTacticalPitch();}
function playerMatchStrength(player){
 const rating=Number(player.current_overall)||60;
 const fitness=Math.max(0,Math.min(100,Number(player.fitness??100)));
 const morale=Math.max(0,Math.min(100,Number(player.morale??75)));
 const injuryPenalty=player.injury_status&&player.injury_status!=="fit"?10:0;
 return rating+(fitness-75)*.035+(morale-70)*.018-injuryPenalty;
}
function positionalStrength(clubId){
 const allSquad=currentCareer.players.filter(p=>p.club_id===clubId);if(!allSquad.length)return 60;
 const fitSquad=allSquad.filter(p=>!isPlayerInjured(p));
 if(clubId===currentCareer.managerClub.id){
  const tactic=currentCareer.tactics.find(t=>t.club_id===clubId)||{};
  // La fuerza previa al partido debe usar el mismo once completo que el editor y el simulador.
  const resolved=resolveTacticalLineup(tactic,fitSquad);
  const starters=resolved.map(slot=>slot.player).filter(Boolean).slice(0,11);
  if(starters.length)return starters.reduce((total,player)=>total+playerMatchStrength(player),0)/starters.length;
 }
 const squad=fitSquad.length?fitSquad:allSquad;
 const rated=squad.map(player=>({player,strength:playerMatchStrength(player)}));
 rated.sort((a,b)=>b.strength-a.strength);
 const top=rated.slice(0,11);
 return top.reduce((total,item)=>total+item.strength,0)/Math.max(1,top.length);
}
async function saveCareerTactics(){
 const club=currentCareer.managerClub;
 const row={save_id:currentCareer.save.id,club_id:club.id,tactic_name:"Táctica principal",
  formation:$("tFormation").value,mentality:$("tMentality").value,build_up:$("tBuildUp").value,
  pressing:$("tPressing").value,defensive_line:$("tLine").value,
  lineup:{formation:$("tFormation").value,slots:getSelectedLineup()},
  instructions:{tempo:"balanced",width:"standard",counter_press:$("tPressing").value==="high"}};
 const {error}=await db.from("career_save_tactics").upsert(row,{onConflict:"save_id,club_id,tactic_name"});
 if(error){alert("No se pudo guardar la táctica: "+error.message);return}
 const {data}=await db.from("career_save_tactics").select("*").eq("save_id",currentCareer.save.id).eq("club_id",club.id);
 currentCareer.tactics=data||[];alert("Táctica guardada correctamente.");
}
function careerDatePlusYears(dateString,years){
 const base=new Date((dateString||new Date().toISOString().slice(0,10))+"T12:00:00Z");
 base.setUTCFullYear(base.getUTCFullYear()+years);
 return base.toISOString().slice(0,10);
}
function getClubInfrastructure(clubId){
 const all=currentCareer.save.settings?.club_infrastructure||{};
 return {stadium:0,training:0,academy:0,medical:0,scouting:0,...(all[clubId]||{})};
}
function stadiumCapacity(level){
 return 5000+Math.max(0,Number(level)||0)*2500;
}
async function upgradeClubFacility(key){
 const club=currentCareer.managerClub;
 const config={stadium:{base:450000,label:"Estadio"},training:{base:350000,label:"Centro de entrenamiento"},academy:{base:300000,label:"Academia juvenil"},medical:{base:280000,label:"Centro médico"},scouting:{base:250000,label:"Red de ojeadores"}}[key];
 if(!config)return;
 const infra=getClubInfrastructure(club.id),level=Number(infra[key]||0);
 if(level>=5){alert("Esta instalación ya está al máximo nivel.");return;}
 const cost=Math.round(config.base*Math.pow(level+1,1.65));
 if(Number(club.budget||0)<cost){alert("No tienes presupuesto suficiente. Necesitas "+formatMoney(cost)+".");return;}
 if(!confirm("¿Invertir "+formatMoney(cost)+" en "+config.label+"? Pasará al nivel "+(level+1)+"/5."))return;
 const nextInfra={...infra,[key]:level+1};
 const settings={...(currentCareer.save.settings||{}),club_infrastructure:{...(currentCareer.save.settings?.club_infrastructure||{}),[club.id]:nextInfra}};
 const {error:saveError}=await db.from("career_saves").update({settings}).eq("id",currentCareer.save.id);
 if(saveError){alert("No se pudo guardar la mejora: "+saveError.message);return;}
 const nextBudget=Number(club.budget)-cost;
 const {error:clubError}=await db.from("career_save_clubs").update({budget:nextBudget}).eq("id",club.id).eq("save_id",currentCareer.save.id);
 if(clubError){alert("La instalación se ha guardado, pero no se pudo actualizar el presupuesto. Contacta con soporte antes de seguir.");return;}
 currentCareer.save.settings=settings;club.budget=nextBudget;
 renderWorkspaceTab("facilities");
 alert(config.label+" mejorado al nivel "+(level+1)+"/5.");
}
async function saveAcademyPlan(){
 const focus=$("academyFocus")?.value||"balanced";
 const youth=currentCareer.players.filter(p=>p.club_id===currentCareer.managerClub.id&&(Number(p.age)||99)<=23);
 for(const p of youth){
  const development={...(p.development||{}),training_focus:focus};
  const {error}=await db.from("career_save_players").update({development}).eq("id",p.id).eq("save_id",currentCareer.save.id);
  if(error){alert("No se pudo guardar el plan de "+p.player_name+": "+error.message);return;}
  p.development=development;
 }
 renderWorkspaceTab("academy");
 alert("Plan de entrenamiento guardado para "+youth.length+" jugadores sub-24.");
}
async function generateYouthIntake(){
 const club=currentCareer.managerClub,save=currentCareer.save;
 const existing=currentCareer.players.filter(p=>p.club_id===club.id&&p.development?.origin==="academy").length;
 const count=Math.min(3,12-existing);
 if(count<=0){alert("Ya tienes el máximo de 12 canteranos en esta hornada.");return;}
 const first=["Adrián","Hugo","Mateo","Daniel","Pablo","Álvaro","Leo","Nicolás","Marcos","Iker","Sergio","Bruno","Enzo","Dylan","Mario","Gabriel"];
 const last=["Serrano","Molina","Vega","Navarro","Cabrera","Santos","Romero","Castro","Ortega","Fuentes","Prieto","Campos","Méndez","Iglesias","Reyes","Gil"];
 const positions=["POR","DFC","MC","DC"];
 const wages=[],rows=[];
 for(let i=0;i<count;i++){
  const academyLevel=Number(getClubInfrastructure(club.id).academy||0);const age=16+Math.floor(Math.random()*3),overall=Math.min(78,48+Math.floor(Math.random()*14)+academyLevel*2),potential=Math.min(95,overall+12+Math.floor(Math.random()*20)+academyLevel*2);
  const position=positions[Math.floor(Math.random()*positions.length)],name=first[Math.floor(Math.random()*first.length)]+" "+last[Math.floor(Math.random()*last.length)];
  const wage=150+Math.floor(Math.random()*350);wages.push(wage);
  rows.push({save_id:save.id,club_id:club.id,player_name:name,position,secondary_positions:[],age,base_overall:overall,current_overall:overall,potential,market_value:0,weekly_wage:wage,contract_until:careerDatePlusYears(save.game_date,3),morale:75,fitness:100,injury_status:"fit",is_user_created:false,development:{origin:"academy",progress_points:0,training_focus:"balanced",generated:true}});
 }
 const totalWage=wages.reduce((a,b)=>a+b,0);
 if(totalWage>Number(club.wage_budget||0)){alert("No tienes margen salarial suficiente para incorporar esta hornada. Libera masa salarial o renueva el presupuesto.");return;}
 const {data:created,error}=await db.from("career_save_players").insert(rows).select("*");
 if(error){alert("No se pudo generar la cantera: "+error.message);return;}
 const {error:budgetError}=await db.from("career_save_clubs").update({wage_budget:Number(club.wage_budget)-totalWage}).eq("id",club.id).eq("save_id",save.id);
 if(budgetError){
  await db.from("career_save_players").delete().in("id",(created||[]).map(p=>p.id));
  alert("No se pudo actualizar el presupuesto salarial: "+budgetError.message);return;
 }
 club.wage_budget=Number(club.wage_budget)-totalWage;
 currentCareer.players.push(...(created||[]));
 renderWorkspaceTab("academy");
 alert("Nueva hornada incorporada: "+(created||[]).length+" jóvenes. Coste salarial: "+formatMoney(totalWage)+"/semana. Sus medias y potencial son simulados.");
}
async function renewPlayerContract(playerId){
 const player=currentCareer.players.find(p=>p.id===playerId),club=currentCareer.managerClub;
 if(!player)return;
 const storedWage=Number(player.weekly_wage||0),oldWage=effectiveWeeklyWage(player),available=Number(club.wage_budget||0)+oldWage;
 const wageRaw=window.prompt("Nuevo salario semanal para "+player.player_name+". Margen disponible incluyendo su salario actual: "+formatMoney(available),String(Math.round(Math.max(oldWage,oldWage*1.1)/50)*50));
 if(wageRaw===null)return;
 const wage=Number(wageRaw);
 if(!Number.isFinite(wage)||wage<0||wage>available){alert("El salario debe ser válido y respetar el margen salarial disponible.");return;}
 const yearsRaw=window.prompt("Años de contrato (1–5)","3");
 if(yearsRaw===null)return;
 const years=Number(yearsRaw);
 if(!Number.isInteger(years)||years<1||years>5){alert("El contrato debe durar entre 1 y 5 años.");return;}
 const until=careerDatePlusYears(currentCareer.save.game_date,years);
 const saveId=currentCareer.save.id;
 const {data:playerUpdated,error:playerError}=await db.from("career_save_players").update({weekly_wage:wage,contract_until:until}).eq("id",player.id).eq("save_id",saveId).select("id").maybeSingle();
 if(playerError||!playerUpdated){alert("No se pudo renovar el contrato: "+(playerError?.message||"No se encontró el jugador en esta partida."));return;}
 const nextBudget=available-wage;
 const {data:clubUpdated,error:clubError}=await db.from("career_save_clubs").update({wage_budget:nextBudget}).eq("id",club.id).eq("save_id",saveId).select("id").maybeSingle();
 if(clubError||!clubUpdated){
  const rollback=await db.from("career_save_players").update({weekly_wage:storedWage,contract_until:player.contract_until}).eq("id",player.id).eq("save_id",saveId);
  alert("No se pudo actualizar el presupuesto salarial; se ha revertido el cambio de contrato."+(rollback.error?" ATENCIÓN: no se pudo restaurar el contrato; requiere revisión.":""));return;
 }
 player.weekly_wage=wage;player.contract_until=until;club.wage_budget=nextBudget;
 renderWorkspaceTab("contracts");
 alert("Contrato renovado: "+player.player_name+" hasta "+until+". Nuevo salario: "+formatMoney(wage)+"/semana.");
}
function estimatedPlayerValue(player){
 if(Number(player.market_value)>0)return Number(player.market_value);
 const overall=Number(player.current_overall)||60,age=Number(player.age)||24;
 const quality=Math.pow(Math.max(.45,(overall-42)/28),2);
 const ageFactor=age<21?1.35:age<25?1.2:age<29?1:age<32?.72:.48;
 return Math.max(75000,Math.round(250000+quality*5200000*ageFactor));
}
// Resuelve la contraoferta del club vendedor. Aceptarla cierra el fichaje
// aunque el importe quede por debajo del umbral inicial de aceptación.
function resolveCounterOffer(fee,value,threshold,budget,acceptCounter){
 let counter=null,counterAccepted=false;
 if(fee<threshold&&fee>=value*.6){
  counter=Math.round((fee+threshold)/2/1000)*1000;
  if(counter<=budget&&acceptCounter(counter)){fee=counter;counterAccepted=true;}
  else counter=null;
 }
 return {fee,counter,accepted:counterAccepted||fee>=threshold};
}
async function makeTransferOffer(playerId){
 const player=currentCareer.players.find(p=>p.id===playerId),buyer=currentCareer.managerClub;
 if(!player||!buyer||player.club_id===buyer.id)return;
 const sellingClub=currentCareer.clubs.find(x=>x.id===player.club_id);
 if(!sellingClub)return;
 const ch=currentCareer.save.settings.challenge,rules=ch&&ch.active?challengeRulesFor(ch):null;if(rules){if(Number(ch.transfers_this_season||0)>=rules.maxTransfers){alert("Regla del desafío: máximo "+rules.maxTransfers+" fichajes esta temporada.");return;}if(player.current_overall!=null&&Number(player.current_overall)>rules.maxOverall){alert("Regla del desafío: solo puedes fichar jugadores de media "+rules.maxOverall+" o inferior.");return;}}const value=estimatedPlayerValue(player),suggested=Math.round(value*1.1/50000)*50000;
 const raw=window.prompt("Oferta de traspaso por "+player.player_name+" (valor simulado: "+formatMoney(value)+"). Presupuesto: "+formatMoney(buyer.budget),String(suggested));
 if(raw===null)return;
 let fee=Number(raw);
 if(!Number.isFinite(fee)||fee<0||fee>Number(buyer.budget)){alert("La oferta debe ser válida y no superar tu presupuesto disponible.");return}
 const wageRaw=window.prompt("Salario semanal que ofreces a "+player.player_name+" (límite salarial: "+formatMoney(buyer.wage_budget)+")",""+Math.min(Number(buyer.wage_budget)||0,Math.max(500,Math.round(effectiveWeeklyWage(player)*1.25/100)*100)));
 if(wageRaw===null)return;
 const weeklyWage=Number(wageRaw);
 if(!Number.isFinite(weeklyWage)||weeklyWage<0||weeklyWage>Number(buyer.wage_budget)){alert("El salario supera el límite salarial disponible o no es válido.");return}
 const yearsRaw=window.prompt("Duración del contrato en años (1–5)","3");
 if(yearsRaw===null)return;
 const years=Number(yearsRaw);
 if(!Number.isInteger(years)||years<1||years>5){alert("El contrato debe durar entre 1 y 5 años.");return}
 const pcThreshold=value*(.82+(Number(sellingClub.reputation||1)-Number(buyer.reputation||1))*.004);
 const counterDecision=resolveCounterOffer(fee,value,pcThreshold,Number(buyer.budget),
  amount=>window.confirm("🤝 CONTRAOFERTA del "+sellingClub.club_name+": aceptan "+formatMoney(amount)+" por "+player.player_name+". ¿Aceptas la contraoferta?"));
 fee=counterDecision.fee;
 const pcCounter=counterDecision.counter;
 const accepted=counterDecision.accepted&&weeklyWage<=Number(buyer.wage_budget);
 const status=accepted?"accepted":"rejected";
 const {data:offer,error}=await db.from("career_save_transfer_offers").insert({
  save_id:currentCareer.save.id,player_id:player.id,selling_club_id:sellingClub.id,
  buying_club_id:buyer.id,offer_type:"transfer",fee,weekly_wage:weeklyWage,contract_years:years,
  status,terms:{source:"career_market_simulation",estimated_value:value,decision_reason:accepted?(pcCounter?"counter_offer_accepted":"fee_and_wage_accepted"):"selling_club_rejected",counter_offer:pcCounter}
 }).select("*").single();
 if(error){alert("No se pudo registrar la negociación: "+error.message);return}
 if(!accepted){
  await openCareer(currentCareer.save.id);renderWorkspaceTab("market");
  alert("El "+sellingClub.club_name+" ha rechazado la oferta. Prueba con una cantidad más cercana a su valoración simulada.");
  return;
 }
 const contractUntil=new Date();contractUntil.setFullYear(contractUntil.getFullYear()+years);
 const saveId=currentCareer.save.id,sellerOldWage=Number(player.weekly_wage)||0;
 const buyerBefore={budget:Number(buyer.budget||0),wage_budget:Number(buyer.wage_budget||0)};
 const sellerBefore={budget:Number(sellingClub.budget||0),wage_budget:Number(sellingClub.wage_budget||0)};
 const buyerAfter={budget:buyerBefore.budget-fee,wage_budget:Math.max(0,buyerBefore.wage_budget-weeklyWage)};
 const sellerAfter={budget:sellerBefore.budget+fee,wage_budget:sellerBefore.wage_budget+sellerOldWage};
 const markOfferPending=async reason=>{
  const {error}=await db.from("career_save_transfer_offers").update({status:"pending",terms:{source:"career_market_simulation",estimated_value:value,decision_reason:reason}}).eq("id",offer.id).eq("save_id",saveId);
  return error;
 };
 // Primero se guardan las dos cuentas; el jugador solo cambia de club cuando
 // ambas operaciones han terminado correctamente. Todas las escrituras quedan
 // acotadas a esta partida para evitar tocar otra plantilla.
 const {data:buyerUpdated,error:buyerError}=await db.from("career_save_clubs").update(buyerAfter).eq("id",buyer.id).eq("save_id",saveId).select("id").maybeSingle();
 if(buyerError||!buyerUpdated){
  const buyerFailure=buyerError||new Error("No se encontró el club comprador dentro de esta partida.");
  const offerError=await markOfferPending("pending_buyer_budget_update");
  alert("El club aceptó, pero no se ha completado el fichaje porque no se pudo actualizar el presupuesto comprador: "+buyerFailure.message+(offerError?" Además, no se pudo actualizar el estado de la oferta.":""));return;
 }
 const {data:sellerUpdated,error:sellerError}=await db.from("career_save_clubs").update(sellerAfter).eq("id",sellingClub.id).eq("save_id",saveId).select("id").maybeSingle();
 if(sellerError||!sellerUpdated){
  const sellerFailure=sellerError||new Error("No se encontró el club vendedor dentro de esta partida.");
  const rollback=await db.from("career_save_clubs").update(buyerBefore).eq("id",buyer.id).eq("save_id",saveId);
  const offerError=await markOfferPending("pending_seller_budget_update");
  alert("No se ha completado el fichaje porque falló el presupuesto vendedor: "+sellerFailure.message+(rollback.error?" No se pudo revertir el presupuesto comprador; requiere revisión.":" El presupuesto comprador se ha restaurado.")+(offerError?" No se pudo actualizar el estado de la oferta.":""));return;
 }
 const {data:playerUpdated,error:playerError}=await db.from("career_save_players").update({club_id:buyer.id,weekly_wage:weeklyWage,contract_until:contractUntil.toISOString().slice(0,10)}).eq("id",player.id).eq("save_id",saveId).select("id").maybeSingle();
 if(playerError||!playerUpdated){
  const playerFailure=playerError||new Error("No se encontró el jugador dentro de esta partida.");
  const [buyerRollback,sellerRollback,offerError]=await Promise.all([
   db.from("career_save_clubs").update(buyerBefore).eq("id",buyer.id).eq("save_id",saveId),
   db.from("career_save_clubs").update(sellerBefore).eq("id",sellingClub.id).eq("save_id",saveId),
   markOfferPending("pending_player_update")
  ]);
  const rollbackFailed=buyerRollback.error||sellerRollback.error;
  alert("No se ha completado el fichaje porque no se pudo cambiar al jugador: "+playerFailure.message+(rollbackFailed?" ATENCIÓN: no se pudo revertir uno de los presupuestos; requiere revisión.":" Los dos presupuestos se han restaurado.")+(offerError?" No se pudo actualizar el estado de la oferta.":""));return;
 }
 sellingClub.budget=sellerAfter.budget;
 sellingClub.wage_budget=sellerAfter.wage_budget;
 buyer.budget=buyerAfter.budget;buyer.wage_budget=buyerAfter.wage_budget;
 if(ch&&ch.active){const nextChallenge={...ch,transfers_this_season:Number(ch.transfers_this_season||0)+1};const nextSettings={...currentCareer.save.settings,challenge:nextChallenge};const {error:challengeError}=await db.from("career_saves").update({settings:nextSettings}).eq("id",currentCareer.save.id);if(challengeError){alert("El fichaje se ha completado, pero no se pudo guardar el contador del desafío: "+challengeError.message);}else currentCareer.save.settings=nextSettings;}
 player.club_id=buyer.id;player.weekly_wage=weeklyWage;player.contract_until=contractUntil.toISOString().slice(0,10);
 await openCareer(currentCareer.save.id);renderWorkspaceTab("market");
 alert("¡FICHAJE CERRADO! "+player.player_name+" se incorpora a "+buyer.club_name+". Coste: "+formatMoney(fee)+". Salario: "+formatMoney(weeklyWage)+"/semana.");
}
$("createSave").addEventListener("click",createCareer);

function challengeRulesFor(ch){
 const stage=Math.max(1,Math.min(4,Number(ch.stage)||1));
 const base={easy:{count:7,media:78,targets:[17,13,8,4]},hard:{count:5,media:74,targets:[15,10,6,3]},extreme:{count:4,media:70,targets:[13,8,4,2]}}[ch.difficulty]||{count:5,media:74,targets:[15,10,6,3]};
 const clubCount=Math.max(1,currentCareer?.clubs?.length||20);
 return {stage,maxTransfers:Number(ch.max_signings||base.count)+Math.floor((stage-1)*1.3),maxOverall:stage===1?base.media:stage===2?base.media+6:stage===3?base.media+12:99,objectivePosition:stage===1&&ch.objective_position?Math.max(1,Math.min(clubCount,Number(ch.objective_position))):Math.max(1,Math.min(clubCount,Math.ceil(base.targets[stage-1]*clubCount/20))),reward:[0,1500000,3500000,7000000][stage-1]};
}
async function advanceChallengeSeason(){
 const ch=currentCareer.save.settings.challenge;if(!ch||!ch.active)return null;
 // Si un intento anterior ya evaluó esta temporada y luego falló el cierre,
 // no se vuelve a aplicar recompensa ni penalización al reintentar.
 if(ch.last_result?.season===currentCareer.save.current_season){
  const last=ch.last_result;
  return {challenge:ch,success:last.success,position:last.position,objective:last.objective_position,reward:last.reward,penalty:last.penalty,financial_ok:last.financial_ok,budget_at_close:last.budget_at_close,budget_floor:last.budget_floor,budget_after:last.budget_after};
 }
 const r=challengeRulesFor(ch),club=currentCareer.managerClub;
 const pos=standings().findIndex(x=>x.id===club.id)+1;
 const saleOk=!ch.star_sale_required||ch.star_sale_completed;
 const budgetAtClose=Number(club.budget||0);
 const financeRate=Number(ch.finance_rate)||({easy:0.08,hard:0.12,extreme:0.16}[ch.difficulty]||0.12);
 const budgetFloor=Math.max(100000,Math.round(Number(ch.season_opening_budget||ch.starting_budget||0)*financeRate/50000)*50000);
 const financeOk=budgetAtClose>=budgetFloor;
 const sportingOk=pos>0&&pos<=r.objectivePosition;
 const ok=sportingOk&&saleOk&&financeOk;
 const reward=ok?r.reward:0;
 const penaltyRate=({easy:0.05,hard:0.08,extreme:0.12}[ch.difficulty]||0.08);
 const penalty=ok?0:Math.round(budgetAtClose*penaltyRate/10000)*10000;
 const budgetAfter=Math.max(0,budgetAtClose-penalty)+reward;
 const result={season:currentCareer.save.current_season,position:pos,objective_position:r.objectivePosition,sporting_ok:sportingOk,star_sale_completed:saleOk,budget_at_close:budgetAtClose,budget_floor:budgetFloor,financial_ok:financeOk,success:ok,reward,penalty,penalty_rate:penaltyRate,budget_after:budgetAfter};
 const next={...ch,season_number:Number(ch.season_number||1)+1,transfers_this_season:0,last_result:result,history:[...(ch.history||[]),result].slice(-30)};
 // La carrera nunca obliga a repetir una temporada: el desafío evoluciona y la directiva endurece sus exigencias progresivamente.
 if(Number(ch.stage)<4)next.stage=Number(ch.stage)+1;
 if(reward||penalty){const {error}=await db.from("career_save_clubs").update({budget:budgetAfter}).eq("id",club.id);if(error)throw new Error(error.message);club.budget=budgetAfter;}
 next.season_opening_budget=Number(club.budget||0);
 const nextSettings={...currentCareer.save.settings,challenge:next};
 const {error:settingsError}=await db.from("career_saves").update({settings:nextSettings}).eq("id",currentCareer.save.id);
 if(settingsError)throw new Error("No se pudo guardar el resultado del desafío: "+settingsError.message);
 currentCareer.save.settings=nextSettings;
 return {challenge:next,success:ok,position:pos,objective:r.objectivePosition,reward,penalty,financial_ok:financeOk,budget_at_close:budgetAtClose,budget_floor:budgetFloor,budget_after:budgetAfter};
}



function stableSeed(value){let h=2166136261;for(let i=0;i<String(value).length;i++){h^=String(value).charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
function seededUnit(seed,salt){let x=(Number(seed)||1)+(salt||0)*0x9e3779b9;x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296;}
function buildPlayerAttributes(player){
 const overall=Number(player.current_overall??player.base_overall);
 const base=Number.isFinite(overall)&&overall>0?overall:55;
 const seed=stableSeed(player.id||player.player_name||"player");
 const noise=(key,spread=9)=>Math.round((seededUnit(seed,["pace","shooting","passing","dribbling","defending","physical","reflexes","handling","kicking","diving","positioning"].indexOf(key)+1)-.5)*spread);
 const pos=String(player.position||"").toUpperCase();
 const goalkeeper=/POR|GK|GOAL/.test(pos);
 const weights=goalkeeper?{reflexes:10,handling:8,kicking:2,diving:9,positioning:8,pace:-10,shooting:-35,passing:-5,dribbling:-15,defending:-5,physical:0}:{pace:/DC|DFC|CB|DEF/.test(pos)?-2:3,shooting:/DC|ST|DEL|ATT/.test(pos)?9:-4,passing:/MC|MCD|MCO|MID/.test(pos)?8:0,dribbling:/EXT|ED|EI|DC|MCO/.test(pos)?7:0,defending:/DFC|DF|MCD|DEF/.test(pos)?8:-5,physical:/DFC|DC|ST|DEL/.test(pos)?5:0};
 const keys=goalkeeper?["reflexes","handling","kicking","diving","positioning","pace"]:["pace","shooting","passing","dribbling","defending","physical"];
 const attrs={};
 keys.forEach(key=>attrs[key]=Math.max(25,Math.min(99,Math.round(base+(weights[key]||0)+noise(key)))));
 attrs.stamina=Math.max(25,Math.min(99,Math.round(base+(goalkeeper?-4:2)+noise("physical",7))));
 attrs.ball_control=Math.max(25,Math.min(99,Math.round(base+(goalkeeper?-18:3)+noise("dribbling",7))));
 attrs.strength=Math.max(25,Math.min(99,Math.round(base+(goalkeeper?1:2)+noise("physical",7))));
 attrs.positioning=Math.max(25,Math.min(99,Math.round(base+(goalkeeper?8:2)+noise("positioning",7))));
 return attrs;
}
function playerAttributeMarkup(player){
 const attrs=player.development?.attributes||buildPlayerAttributes(player);
 const keeper=/POR|GK|GOAL/.test(String(player.position||"").toUpperCase());
 const groups=keeper?[["REFLEJOS","reflexes"],["BLOCAJE","handling"],["SAQUE","kicking"],["ESTIRADA","diving"],["COLOCACIÓN","positioning"],["VELOCIDAD","pace"]]:[["RITMO","pace"],["TIRO","shooting"],["PASE","passing"],["REGATE","dribbling"],["DEFENSA","defending"],["FÍSICO","physical"]];
 return '<div class="player-attributes-grid">'+groups.map(([label,key])=>{const v=Math.max(1,Math.min(99,Number(attrs[key]??50)));return '<div class="player-attribute"><div><span>'+label+'</span><b>'+v+'</b></div><i><span style="width:'+v+'%"></span></i></div>';}).join("")+'</div><p class="player-attributes-note">Atributos de simulación del juego; no son estadísticas oficiales de EA FC.</p>';
}
function openPlayerSheet(playerId){
 const host=$("playerSheetHost");if(!host||!currentCareer)return;
 let indexes=currentCareer._playerSheetIndexes;
 if(!indexes||indexes.playersRef!==currentCareer.players||indexes.statsRef!==currentCareer.stats||indexes.offersRef!==currentCareer.offers){
  const playersById=new Map(currentCareer.players.map(player=>[player.id,player])),statsByPlayer=new Map(),offersByPlayer=new Map();
  currentCareer.stats.forEach(stat=>{if(!statsByPlayer.has(stat.player_id))statsByPlayer.set(stat.player_id,stat);});
  (currentCareer.offers||[]).forEach((offer,index)=>{
   const keys=new Set([offer.player_id,offer.source_player_id].filter(Boolean));
   keys.forEach(key=>{if(!offersByPlayer.has(key))offersByPlayer.set(key,[]);offersByPlayer.get(key).push({offer,index});});
  });
  indexes={playersRef:currentCareer.players,statsRef:currentCareer.stats,offersRef:currentCareer.offers,playersById,statsByPlayer,offersByPlayer};
  currentCareer._playerSheetIndexes=indexes;
 }
 const p=indexes.playersById.get(playerId);if(!p)return;
 const careerStat=(p.development?.careerStats||[]).find(row=>row.season===String(currentCareer.save.current_season||currentCareer.save.season||"Temporada actual")),stat=careerStat||indexes.statsByPlayer.get(p.source_player_id),moveRows=[...(indexes.offersByPlayer.get(p.id)||[]),...(p.source_player_id&&p.source_player_id!==p.id?(indexes.offersByPlayer.get(p.source_player_id)||[]):[])].sort((a,b)=>a.index-b.index),moves=moveRows.map(row=>row.offer).reverse();
 const date=p.contract_until?new Date(p.contract_until+"T12:00:00Z").toLocaleDateString("es-ES"):"Sin fecha";
 const origin=p.development?.origin==="academy"?"Cantera":p.development?.origin==="newgen"?"Nueva generación":p.is_user_created?"Creado por ti":"Plantilla inicial";
 const focus={balanced:"Equilibrado",technical:"Técnico",physical:"Físico",attacking:"Ofensivo",defensive:"Defensivo",goalkeeping:"Porteros"};
 const fit=Math.max(0,Math.min(100,Number(p.fitness??100))),mor=Math.max(0,Math.min(100,Number(p.morale??75)));
 if(!p.development?.attributes){p.development={...(p.development||{}),attributes:buildPlayerAttributes(p)};db.from("career_save_players").update({development:p.development}).eq("id",p.id).eq("save_id",currentCareer.save.id).then(({error})=>{if(error)console.error("No se pudieron guardar los atributos",error);});}
 const offers=moves.length?moves.map(o=>'<div class="player-history-row"><b>'+escapeHtml(o.offer_type||"Movimiento")+'</b><span>'+escapeHtml(String(o.status||"").toUpperCase())+'</span><strong>'+formatMoney(o.fee||0)+'</strong></div>').join(""):'<p class="workspace-note">Sin movimientos registrados.</p>';
 const playerClub=currentCareer.clubs.find(club=>club.id===p.club_id)||currentCareer.managerClub;
 const overall=Number(p.current_overall??p.base_overall);
 const overallTone=Number.isFinite(overall)&&overall>=80?"elite":Number.isFinite(overall)&&overall>=70?"high":"standard";
 const playerValue=formatMoney(p.market_value||0);
 host.innerHTML='<div class="player-sheet-backdrop" data-sheet-backdrop><section class="player-sheet player-sheet-gamecard" role="dialog" aria-modal="true" aria-label="Ficha de '+escapeHtml(p.player_name)+'"><button class="player-sheet-close" data-sheet-close aria-label="Cerrar ficha">×</button><div class="player-sheet-hero player-sheet-hero-game"><div class="player-sheet-card-art '+overallTone+' '+pcCardTier(p.current_overall??p.base_overall)+'"><div class="player-sheet-card-top"><b>'+escapeHtml(p.position||"JUG")+'</b><strong>'+(p.current_overall??"—")+'</strong></div><div class="player-sheet-avatar">'+pcPlayerFace(p,playerClub,{creditVisible:true,fallbackHtml:playerAvatar(p)||undefined})+'</div><div class="player-sheet-card-bottom">'+(playerClub?clubCrestMarkup(playerClub)+pcKitSvg(playerClub,"home"):"")+'<span>'+escapeHtml(playerClub?.club_name||playerClub?.name||"SIN CLUB")+'</span></div></div><div class="player-sheet-identity"><small class="player-sheet-overline">PERFIL DE FUTBOLISTA · '+escapeHtml(origin.toUpperCase())+'</small><h2>'+escapeHtml(p.player_name)+'</h2><p>'+escapeHtml(p.nationality||"Nacionalidad no registrada")+' <span>·</span> '+(p.age??"—")+' años</p><div class="player-sheet-tags"><span>'+escapeHtml(p.position||"Posición no registrada")+'</span><span>'+escapeHtml(p.preferred_foot||"Pierna no registrada")+'</span><span>'+escapeHtml(p.injury_status||"Disponible")+'</span></div><div class="player-sheet-market"><small>VALOR DE MERCADO</small><b>'+playerValue+'</b></div></div></div>'+
 '<section class="player-sheet-section"><h3>PERFIL</h3><div class="player-sheet-grid">'+[['POTENCIAL',p.potential],['PIERNA',p.preferred_foot],['ALTURA',p.height_cm?p.height_cm+" cm":null],['POS. SECUNDARIAS',(p.secondary_positions||[]).join(", ")],['VALOR',playerValue],['ESTADO',p.injury_status]].map(x=>'<div><small>'+x[0]+'</small><b>'+escapeHtml(x[1]??"—")+'</b></div>').join("")+'</div></section>'+
 '<section class="player-sheet-section"><h3>ATRIBUTOS DEL JUGADOR</h3>'+playerAttributeMarkup(p)+'</section>'+
 '<section class="player-sheet-section"><h3>CONTRATO</h3><div class="player-sheet-grid"><div><small>SALARIO SEMANAL</small><b>'+formatMoney(p.weekly_wage||0)+'</b></div><div><small>FIN DE CONTRATO</small><b>'+date+'</b></div></div><button class="btn secondary" data-sheet-renew="'+p.id+'">RENOVAR CONTRATO</button></section>'+
 '<section class="player-sheet-section"><h3>ESTADO Y DESARROLLO</h3><div class="player-sheet-bars"><label>FÍSICO <b>'+fit+'/100</b><i><span style="width:'+fit+'%"></span></i></label><label>MORAL <b>'+mor+'/100</b><i class="morale"><span style="width:'+mor+'%"></span></i></label></div><div class="player-sheet-grid">'+[['ENTRENAMIENTO',focus[p.development?.training_focus]||"Equilibrado"],['PROGRESO',((p.development?.progress_points??0)+"/100")],['GENERACIÓN',p.development?.generation],['ESTADO',p.development?.retired?"Retirado":"Activo"]].map(x=>'<div><small>'+x[0]+'</small><b>'+escapeHtml(x[1]??"—")+'</b></div>').join("")+'</div></section>'+
 '<section class="player-sheet-section"><h3>RENDIMIENTO DE LA TEMPORADA</h3><div class="player-sheet-grid">'+[['PARTIDOS',stat?.appearances],['MINUTOS',stat?.minutes],['GOLES',stat?.goals],['ASISTENCIAS',stat?.assists],['AMARILLAS',stat?.yellow_cards],['NOTA MEDIA',stat?.average_rating]].map(x=>'<div><small>'+x[0]+'</small><b>'+escapeHtml(x[1]??"—")+'</b></div>').join("")+'</div></section>'+
 '<section class="player-sheet-section"><h3>HISTORIAL DE MOVIMIENTOS</h3>'+offers+'</section></section></div>';
 '<section class="player-sheet-section"><h3>PERFIL</h3><div class="player-sheet-grid">'+[['POTENCIAL',p.potential],['PIERNA',p.preferred_foot],['ALTURA',p.height_cm?p.height_cm+" cm":null],['POS. SECUNDARIAS',(p.secondary_positions||[]).join(", ")],['VALOR',formatMoney(p.market_value||0)],['ESTADO',p.injury_status]].map(x=>'<div><small>'+x[0]+'</small><b>'+escapeHtml(x[1]??"—")+'</b></div>').join("")+'</div></section>'+
 '<section class="player-sheet-section"><h3>ATRIBUTOS DEL JUGADOR</h3>'+playerAttributeMarkup(p)+'</section>'+
 '<section class="player-sheet-section"><h3>CONTRATO</h3><div class="player-sheet-grid"><div><small>SALARIO SEMANAL</small><b>'+formatMoney(p.weekly_wage||0)+'</b></div><div><small>FIN DE CONTRATO</small><b>'+date+'</b></div></div><button class="btn secondary" data-sheet-renew="'+p.id+'">RENOVAR CONTRATO</button></section>'+
 '<section class="player-sheet-section"><h3>ESTADO Y DESARROLLO</h3><div class="player-sheet-bars"><label>FÍSICO <b>'+fit+'/100</b><i><span style="width:'+fit+'%"></span></i></label><label>MORAL <b>'+mor+'/100</b><i class="morale"><span style="width:'+mor+'%"></span></i></label></div><div class="player-sheet-grid">'+[['ENTRENAMIENTO',focus[p.development?.training_focus]||"Equilibrado"],['PROGRESO',((p.development?.progress_points??0)+"/100")],['GENERACIÓN',p.development?.generation],['ESTADO',p.development?.retired?"Retirado":"Activo"]].map(x=>'<div><small>'+x[0]+'</small><b>'+escapeHtml(x[1]??"—")+'</b></div>').join("")+'</div></section>'+
 '<section class="player-sheet-section"><h3>RENDIMIENTO DE LA TEMPORADA</h3><div class="player-sheet-grid">'+[['PARTIDOS',stat?.appearances],['MINUTOS',stat?.minutes],['GOLES',stat?.goals],['ASISTENCIAS',stat?.assists],['AMARILLAS',stat?.yellow_cards],['NOTA MEDIA',stat?.average_rating]].map(x=>'<div><small>'+x[0]+'</small><b>'+escapeHtml(x[1]??"—")+'</b></div>').join("")+'</div></section>'+
 '<section class="player-sheet-section"><h3>HISTORIAL DE MOVIMIENTOS</h3>'+offers+'</section></section></div>';
  pcHydrateFaces(host);
  host.querySelector("[data-sheet-close]").addEventListener("click",()=>host.innerHTML="");
 host.querySelector("[data-sheet-backdrop]").addEventListener("click",e=>{if(e.target===e.currentTarget)host.innerHTML="";});
 host.querySelector("[data-sheet-renew]")?.addEventListener("click",()=>{host.innerHTML="";renewPlayerContract(p.id);});
}
function playerAvatar(player){
 const origin=player.development?.origin;if(!["newgen","academy"].includes(origin))return "";
 const seed=stableSeed(player.id||player.player_name),pick=(arr,n)=>arr[Math.floor(seededUnit(seed,n)*arr.length)];
 const skin=pick(["#f4cfb0","#e5b58f","#c98d68","#a96f50","#81513b","#603c30","#edc3a0"],1);
 const hair=pick(["#17191d","#35251d","#68452e","#b18a4d","#d5d0c4","#843c2e","#201d37"],2);
 const shirt=pick(["#d83d50","#315b8b","#27745d","#8a4c9d","#d17b2c","#253a55"],3);
 const eyes=pick(["#26384c","#4b3529","#526c48","#47728b"],4),style=Math.floor(seededUnit(seed,5)*6);
 const cuts=["M17 37 Q14 10 34 9 Q55 8 53 37 L48 27 Q34 19 21 29Z","M17 33 Q16 10 35 10 Q53 10 53 34 L49 25 Q36 20 21 26Z","M17 30 Q12 9 35 8 Q57 9 53 31 Q47 20 36 22 Q23 19 17 30Z","M17 34 Q18 8 35 9 Q53 8 53 34 L49 22 Q34 28 20 22Z","M17 36 Q13 14 29 9 Q50 3 54 28 L50 33 Q44 19 31 22 L20 31Z","M18 29 Q20 5 35 8 Q52 7 52 29 L48 18 Q35 14 22 22Z"];
 const nose=pick(["M35 37 L32 45 L37 46","M35 37 L34 44 L38 45","M35 37 L31 46 L38 45"],6);
 const mouth=pick(["M29 51 Q35 54 41 51","M29 50 Q35 52 41 50","M30 51 L40 51"],7);
 const beard=seededUnit(seed,8)>.72?'<path d="M22 48 Q24 63 35 64 Q47 63 48 48 Q43 55 35 54 Q27 55 22 48Z" fill="'+hair+'" opacity=".78"/>':"";
 const earrings=seededUnit(seed,9)>.82?'<circle cx="18" cy="45" r="2" fill="#e6c46e"/><circle cx="52" cy="45" r="2" fill="#e6c46e"/>':"";
 return '<span class="player-avatar"><svg viewBox="0 0 70 76" role="img" aria-label="Rostro ficticio de '+escapeHtml(player.player_name)+'"><path d="M8 76 Q9 54 35 53 Q61 54 62 76" fill="'+shirt+'"/><path d="M28 52 L35 62 L42 52" fill="#f2f4f7" opacity=".8"/><rect x="28" y="46" width="14" height="13" rx="5" fill="'+skin+'"/><ellipse cx="35" cy="35" rx="17" ry="23" fill="'+skin+'"/><path d="'+cuts[style]+'" fill="'+hair+'"/><path d="M22 34 Q27 31 31 34 M39 34 Q44 31 48 34" stroke="'+hair+'" stroke-width="2" fill="none" stroke-linecap="round"/><ellipse cx="28" cy="37" rx="2" ry="1.7" fill="'+eyes+'"/><ellipse cx="43" cy="37" rx="2" ry="1.7" fill="'+eyes+'"/><path d="'+nose+'" stroke="#754c3b" stroke-width="1.4" fill="none" stroke-linecap="round"/><path d="'+mouth+'" stroke="#854b48" stroke-width="1.6" fill="none" stroke-linecap="round"/>'+beard+earrings+'</svg></span>';
}

const _renderWorkspaceTabTraining=renderWorkspaceTab;
renderWorkspaceTab=function(tab){
 if(tab==="training"){if(!currentCareer)return;activeWorkspaceTab=tab;document.querySelectorAll("#workspaceTabs button").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));renderTrainingWorkspace();return;}
 _renderWorkspaceTabTraining(tab);
};
const _renderManagerRoulette=renderWorkspaceTab;
renderWorkspaceTab=function(tab){if(tab==="roulette"){if(!currentCareer||currentCareer.save.mode!=="manager")return;activeWorkspaceTab=tab;document.querySelectorAll("#workspaceTabs button").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));renderManagerRoulette();return;}_renderManagerRoulette(tab);};
const _renderWorkspaceTabChallenge=renderWorkspaceTab;
renderWorkspaceTab=function(tab){
 if(tab!=="challenge"){_renderWorkspaceTabChallenge(tab);return;}
 if(!currentCareer)return;
 activeWorkspaceTab=tab;
 document.querySelectorAll("#workspaceTabs button").forEach(b=>b.classList.toggle("active",b.dataset.tab===tab));
 const ch=currentCareer.save.settings.challenge,box=$("workspaceContent");
 if(!ch||!ch.active){box.innerHTML="<div class='panel'><h2>DESAFÍO NO ACTIVADO</h2><p class='workspace-note'>Esta partida es clásica. Crea una nueva y elige Fácil, Difícil o Extremo para jugar con objetivos dinámicos.</p></div>";return;}
 const r=challengeRulesFor(ch),last=ch.last_result,names=["Reconstrucción","Consolidación","Aspirante","Élite"];
 box.innerHTML="<div class='panel-head'><h2>MODO DESAFÍO · "+ch.difficulty.toUpperCase()+"</h2><span class='panel-kicker'>ETAPA "+r.stage+" / 4 · TEMPORADA "+(ch.season_number||1)+"</span></div><div class='workspace-kpis'><div class='workspace-kpi'><small>ETAPA</small><b>"+names[r.stage-1]+"</b></div><div class='workspace-kpi'><small>FICHAJES DISPONIBLES</small><b>"+Math.max(0,r.maxTransfers-Number(ch.transfers_this_season||0))+" / "+r.maxTransfers+"</b></div><div class='workspace-kpi'><small>MEDIA MÁXIMA</small><b>"+(r.maxOverall===99?"LIBRE":r.maxOverall)+"</b></div><div class='workspace-kpi'><small>RECOMPENSA</small><b>"+formatMoney(r.reward)+"</b></div></div><div class='panel'><h3>OBJETIVO DE TEMPORADA</h3><p>Terminar entre los <b>"+r.objectivePosition+" primeros</b>. Si lo consigues, desbloqueas la siguiente etapa, más libertad en el mercado y una recompensa económica.</p><p class='workspace-note'>Normas: máximo "+r.maxTransfers+" fichajes aceptados; media máxima "+(r.maxOverall===99?"sin límite":r.maxOverall)+". Las restricciones se relajan con el progreso.</p>"+(last?"<p class='workspace-note'>Última temporada: puesto "+last.position+" · objetivo top "+last.objective_position+" · "+(last.success?"SUPERADO":"NO SUPERADO")+"</p>":"<p class='workspace-note'>Completa la temporada para evaluar tu progreso.</p>")+"</div>"+(ch.history&&ch.history.length?"<div class='panel'><h3>HISTORIAL</h3>"+ch.history.slice().reverse().map(h=>"<p class='workspace-note'>"+h.season+" · puesto "+h.position+" · "+(h.success?"Objetivo cumplido":"Objetivo pendiente")+"</p>").join("")+"</div>":"");
 const scenarioPanel="<div class='panel'><h3>EL CONTEXTO DEL CLUB</h3><p>"+escapeHtml(ch.story||"La dirección exige una temporada de reconstrucción.")+"</p><p class='workspace-note'>Presupuesto inicial ajustado a la división y a la calidad de la plantilla: "+formatMoney(ch.starting_budget||0)+". Media de plantilla verificada: "+(ch.squad_average??"—")+".</p>"+(ch.star_sale_required?"<p><b>MISIÓN ESPECIAL: vender a "+escapeHtml(ch.star_player_name)+"</b> (media "+ch.star_player_overall+"). "+(ch.star_sale_completed?"Completada.":"Debes darle salida para sanear las cuentas.")+"</p>":"")+"</div>";
 const financeRate=Number(ch.finance_rate)||({easy:0.08,hard:0.12,extreme:0.16}[ch.difficulty]||0.12);
 const budgetFloor=Math.max(100000,Math.round(Number(ch.season_opening_budget||ch.starting_budget||0)*financeRate/50000)*50000);
 const currentBudget=Number(currentCareer.managerClub.budget||0);
 const financePanel="<div class='panel'><h3>OBJETIVO ECONÓMICO DE ESTA TEMPORADA</h3><p>Terminar con al menos <b>"+formatMoney(budgetFloor)+"</b> de presupuesto disponible.</p><div class='workspace-kpis'><div class='workspace-kpi'><small>PRESUPUESTO ACTUAL</small><b>"+formatMoney(currentBudget)+"</b></div><div class='workspace-kpi'><small>MÍNIMO EXIGIDO</small><b>"+formatMoney(budgetFloor)+"</b></div><div class='workspace-kpi'><small>ESTADO</small><b>"+(currentBudget>=budgetFloor?"EN OBJETIVO":"POR DEBAJO")+"</b></div></div><p class='workspace-note'>El mínimo se recalcula al inicio de cada temporada según el dinero disponible y la dificultad. Si no cumples los objetivos, la carrera continúa: la directiva aplica una sanción económica y el desafío evoluciona. Nunca tendrás que repetir una temporada.</p>"+(last&&last.financial_ok!==undefined?"<p class='workspace-note'>Último cierre: "+formatMoney(last.budget_at_close)+" frente a un mínimo de "+formatMoney(last.budget_floor)+" · "+(last.financial_ok?"Objetivo económico cumplido":"Objetivo económico incumplido")+" · "+(last.success?"Recompensa: ":"Sanción: ")+formatMoney(last.success?(last.reward||0):(last.penalty||0))+".</p>":"")+"</div>";
 box.insertAdjacentHTML("afterbegin",scenarioPanel);
 box.insertAdjacentHTML("beforeend",financePanel);

};
