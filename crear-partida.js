/* Con defer, Supabase llega antes de DOMContentLoaded (patron Basket/Fantasy/Juegos/Porra): el parser ya no se para a bajar/ejecutar la libreria y la navegacion inferior aparece sin esperarla. */
document.addEventListener("DOMContentLoaded",()=>{
const SUPABASE_URL="https://dhqyayfjthubyauxfndv.supabase.co";
const SUPABASE_KEY="sb_publishable_s1ArZIg0iegOt8P9fMtosQ_6mXC48ls";
const db=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
const $=id=>document.getElementById(id);
let session=null,competitions=[],selectedLeague=null,selectedClub=null,clubsToken=0,leaguesToken=0;

/* PostgREST devuelve como maximo 1000 filas: se pagina igual que en
   modo-carrera.html para no truncar el catalogo de clubes. */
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
function setStatus(text){$("status").textContent=text||""}
function initials(name){return String(name||"?").split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase()}
function refreshSummary(){
 const coach=$("coachName").value.trim();
 $("summary").replaceChildren();
 const line=(label,value)=>{
  const span=document.createElement("span");
  span.append(document.createTextNode(label+" "));
  const b=document.createElement("b");b.textContent=value;span.append(b);
  return span;
 };
 const nodes=[];
 nodes.push(coach?line("Entrenador:",coach):document.createTextNode("Falta tu nombre de entrenador."));
 nodes.push(document.createElement("br"));
 nodes.push(selectedLeague?line("Liga:",selectedLeague.name):document.createTextNode("Falta elegir la liga."));
 nodes.push(document.createElement("br"));
 nodes.push(selectedClub?line("Club:",selectedClub.name):document.createTextNode("Falta elegir tu club."));
 $("summary").append(...nodes);
 $("createGame").disabled=!(session&&coach.length>=2&&selectedLeague&&selectedClub);
}
$("coachName").addEventListener("input",refreshSummary);

async function loadLeagues(){
 const token=++leaguesToken,userId=session?.user?.id;
 if(!userId)return;
 $("leagueSelect").disabled=true;
 $("leagueSelect").replaceChildren(new Option("Cargando ligas…",""));
 const [competitionResult,linksResult]=await Promise.all([
  loadAllRows(()=>db.from("career_competitions").select("slug,name,country_code,tier,competition_type,active").order("tier",{ascending:true}).order("name",{ascending:true}).order("slug",{ascending:true})),
  loadAllRows(()=>db.from("career_club_competitions").select("season,competition_slug,club_id").order("season",{ascending:false}).order("competition_slug",{ascending:true}).order("club_id",{ascending:true}))
 ]);
 if(token!==leaguesToken||session?.user?.id!==userId)return;
 if(competitionResult.error||linksResult.error){
  $("leagueSelect").replaceChildren(new Option("Error al cargar las ligas",""));
  setStatus("No se pudieron cargar las ligas. Comprueba tu conexión y recarga la página.");
  return;
 }
 competitions=competitionResult.data||[];
 const latestSeasonBySlug=new Map(),clubCountBySlug=new Map();
 (linksResult.data||[]).forEach(link=>{
  if(!latestSeasonBySlug.has(link.competition_slug))latestSeasonBySlug.set(link.competition_slug,link.season);
  if(latestSeasonBySlug.get(link.competition_slug)===link.season){
   const ids=clubCountBySlug.get(link.competition_slug)||new Set();
   ids.add(link.club_id);clubCountBySlug.set(link.competition_slug,ids);
  }
 });
 const countryNames={ESP:"🇪🇸 España",ARG:"🇦🇷 Argentina",BRA:"🇧🇷 Brasil",ENG:"🏴 Inglaterra",FRA:"🇫🇷 Francia",GER:"🇩🇪 Alemania",ITA:"🇮🇹 Italia",NED:"🇳🇱 Países Bajos",POR:"🇵🇹 Portugal","INT-2":"🌍 Competiciones continentales",CONMEBOL:"🌎 Sudamérica"};
 const countryOrder=["ESP","ARG","BRA","ENG","FRA","GER","ITA","POR","NED","INT-2","CONMEBOL"];
 const grouped=new Map();
 competitions.forEach(comp=>{
  const key=comp.competition_type==="continental"?(comp.country_code==="INT-2"?"INT-2":comp.country_code):comp.country_code;
  const group=grouped.get(key)||[];group.push(comp);grouped.set(key,group);
 });
 const select=$("leagueSelect");
 select.replaceChildren(new Option("Selecciona una liga",""));
 [...grouped.keys()].sort((a,b)=>{
  const ai=countryOrder.indexOf(a),bi=countryOrder.indexOf(b);
  return (ai<0?99:ai)-(bi<0?99:bi)||String(a).localeCompare(String(b));
 }).forEach(key=>{
  const group=document.createElement("optgroup");group.label=countryNames[key]||key;
  grouped.get(key).sort((a,b)=>Number(a.tier||99)-Number(b.tier||99)||a.name.localeCompare(b.name,"es")).forEach(comp=>{
   const count=clubCountBySlug.get(comp.slug)?.size||0,ready=!!comp.active&&count>=2;
   const option=new Option(comp.name+(ready?" · "+count+" clubes":" · plantillas pendientes"),comp.slug);
   option.disabled=!ready;group.append(option);
  });
  select.append(group);
 });
 select.disabled=!competitions.some(comp=>comp.active&&(clubCountBySlug.get(comp.slug)?.size||0)>=2);
 setStatus(select.disabled?"Todavía no hay ligas con plantillas listas para crear una partida.":"");
 refreshSummary();
}

async function loadClubs(){
 const token=++clubsToken;
 selectedLeague=competitions.find(x=>x.slug===$("leagueSelect").value)||null;
 selectedClub=null;
 refreshSummary();
 const grid=$("clubGrid");
 if(!selectedLeague){
  $("clubCount").textContent="SIN LIGA";
  grid.replaceChildren(Object.assign(document.createElement("div"),{className:"cp-empty",textContent:"Selecciona primero una liga para ver sus clubes."}));
  return;
 }
 $("clubCount").textContent="CARGANDO…";
 grid.replaceChildren(Object.assign(document.createElement("div"),{className:"cp-empty",textContent:"Buscando los clubes de "+selectedLeague.name+"…"}));
 const {data,error}=await loadAllRows(()=>db.from("career_club_competitions").select("season,club:career_clubs(id,name,short_name,logo_url)").eq("competition_slug",selectedLeague.slug).order("season",{ascending:false}).order("club_id",{ascending:true}));
 if(token!==clubsToken||selectedLeague?.slug!==$("leagueSelect").value)return;
 if(error){
  $("clubCount").textContent="ERROR";
  grid.replaceChildren(Object.assign(document.createElement("div"),{className:"cp-empty",textContent:"No se pudieron cargar los clubes. Inténtalo de nuevo."}));
  return;
 }
 const links=(data||[]).filter(x=>x.club);
 if(!links.length){
  $("clubCount").textContent="0 CLUBES";
  grid.replaceChildren(Object.assign(document.createElement("div"),{className:"cp-empty",textContent:"Todavía no hay clubes importados en esta liga."}));
  return;
 }
 const season=links[0].season;
 const unique=new Map();
 links.filter(x=>x.season===season).forEach(x=>unique.set(x.club.id,x.club));
 const clubs=[...unique.values()].sort((a,b)=>a.name.localeCompare(b.name,"es"));
 $("clubCount").textContent=clubs.length+" CLUBES · "+season;
 grid.replaceChildren(...clubs.map(club=>{
  const button=document.createElement("button");
  button.type="button";button.className="cp-club";button.setAttribute("aria-pressed","false");
  const crest=document.createElement("span");crest.className="cp-crest";
  const kitColors=pcKitColors(club);
  const crestFallback=document.createElement("span");crestFallback.className="pc-crest-fallback";
  crestFallback.textContent=initials(club.short_name||club.name);
  crestFallback.style.background="linear-gradient(150deg,"+kitColors.primary+","+kitColors.secondary+")";
  if(club.logo_url){
   const crestImg=document.createElement("img");crestImg.className="pc-crest-img";
   crestImg.src=club.logo_url;crestImg.alt="Escudo de "+club.name;
   crestImg.loading="lazy";crestImg.decoding="async";crestImg.referrerPolicy="no-referrer";
   crestFallback.hidden=true;
   crestImg.addEventListener("error",()=>{crestImg.remove();crestFallback.hidden=false;});
   crest.append(crestImg,crestFallback);
  }else crest.append(crestFallback);
  const kit=document.createElement("span");kit.className="cp-kit";
  const kitDoc=new DOMParser().parseFromString(pcKitSvg(club,"home"),"image/svg+xml");
  kit.append(document.importNode(kitDoc.documentElement,true));
  const copy=document.createElement("span");
  const name=document.createElement("b");name.textContent=club.name;
  const meta=document.createElement("small");meta.textContent=selectedLeague.name;
  copy.append(name,meta);
  button.append(crest,kit,copy);
  button.addEventListener("click",()=>{
   selectedClub=club;
   grid.querySelectorAll(".cp-club").forEach(el=>el.setAttribute("aria-pressed",String(el===button)));
   refreshSummary();
  });
  return button;
 }));
 refreshSummary();
}
$("leagueSelect").addEventListener("change",loadClubs);

/* La creacion del universo (clubes, plantillas, calendario y tactica) vive
   en modo-carrera.html: aqui solo se elige y se pasa la eleccion en
   sessionStorage para que el juego la consuma una sola vez al cargar. */
$("createGame").addEventListener("click",()=>{
 const coachName=$("coachName").value.trim();
 if(!session){setStatus("Inicia sesión antes de crear tu partida.");return}
 if(coachName.length<2){setStatus("Escribe tu nombre de entrenador (mínimo 2 caracteres).");$("coachName").focus();return}
 if(!selectedLeague||!selectedClub){setStatus("Elige una liga y tu club para crear la partida.");return}
 try{
  sessionStorage.setItem("pc-crear-partida-pendiente",JSON.stringify({
   coachName,competitionSlug:selectedLeague.slug,clubId:selectedClub.id,createdAt:Date.now()
  }));
 }catch(_){
  setStatus("Tu navegador no deja guardar la elección. Crea la partida desde Modo Carrera.");
  return;
 }
 $("createGame").disabled=true;
 $("createGame").textContent="CREANDO TU PARTIDA…";
 setStatus("Entrando a tu despacho en "+selectedClub.name+"…");
 location.href="./modo-carrera.html?crear-partida=1";
});

$("authLogin").addEventListener("click",async()=>{
 const email=$("authEmail").value.trim(),password=$("authPassword").value;
 if(!email||!password){setStatus("Introduce tu correo y tu contraseña para entrar.");return}
 $("authLogin").disabled=true;setStatus("Conectando…");
 const {error}=await db.auth.signInWithPassword({email,password});
 $("authLogin").disabled=false;
 if(error)setStatus("Correo o contraseña no válidos. Comprueba tus datos e inténtalo de nuevo.");
});

function renderSession(){
 $("authBox").hidden=!!session;
 if(session){
  if(!$("coachName").value.trim()){
   const suggested=[session.user.user_metadata?.username,session.user.user_metadata?.display_name]
    .find(n=>/^[A-Za-z0-9_.-]{3,24}$/.test(String(n||"").trim()));
   if(suggested)$("coachName").value=String(suggested).trim();
  }
  loadLeagues();
 }else{
  $("leagueSelect").disabled=true;
  $("leagueSelect").replaceChildren(new Option("Inicia sesión para ver las ligas",""));
 }
 refreshSummary();
}
db.auth.getSession().then(({data})=>{if(data?.session&&!session){session=data.session;renderSession()}});
db.auth.onAuthStateChange((_event,s)=>{
 const changed=session?.user?.id!==s?.user?.id;
 session=s;
 if(changed||!s)renderSession();
});
renderSession();

/* Puerta de giro: mismo gesto que en el juego (pantalla completa +
   bloqueo horizontal si el navegador lo permite). */
$("cpPortraitBtn").addEventListener("click",()=>document.body.classList.add("cp-portrait-ok"));
$("cpLandscapeBtn").addEventListener("click",async()=>{
 const status=$("cpLandscapeStatus");
 try{
  if(document.documentElement.requestFullscreen&&!document.fullscreenElement)await document.documentElement.requestFullscreen();
  if(screen.orientation&&screen.orientation.lock)await screen.orientation.lock("landscape");
  status.textContent="Gira el móvil si aún no ha girado solo.";
 }catch(_){
  status.textContent="Tu navegador no deja bloquearlo: gira el móvil y entra en horizontal.";
 }
});

});
