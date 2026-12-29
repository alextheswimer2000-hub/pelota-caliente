/* Supabase se solicita bajo demanda al abrir «Mis equipos»; la vista general solo necesita los datos deportivos locales. */
document.addEventListener("DOMContentLoaded",()=>{
const $=id=>document.getElementById(id),root=$("monthGrid"),list=$("matchList"),comp=$("competition"),country=$("country");
const todayDate=new Date();
const FAVORITE_TEAM_KEY="pelota-caliente-favorite-team",FAVORITE_TEAMS_KEY="pelota-caliente-favorite-teams";
const CALENDAR_SUPABASE_URL="https://dhqyayfjthubyauxfndv.supabase.co",CALENDAR_SUPABASE_KEY="sb_publishable_s1ArZIg0iegOt8P9fMtosQ_6mXC48ls";
let calendarAccount=null,calendarSupabasePromise=null;
function getCalendarAccount(){
 if(calendarAccount)return Promise.resolve(calendarAccount);
 if(window.supabase?.createClient){
  calendarAccount=window.__pcSupabaseClient||(window.__pcSupabaseClient=window.supabase.createClient(CALENDAR_SUPABASE_URL,CALENDAR_SUPABASE_KEY));
  window.dispatchEvent(new Event("pelota:supabase-ready"));
  window.dispatchEvent(new Event("pelota:need-supabase"));
  return Promise.resolve(calendarAccount);
 }
 if(calendarSupabasePromise)return calendarSupabasePromise;
 calendarSupabasePromise=new Promise((resolve,reject)=>{
  const tag=document.createElement("script");
  tag.src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4";
  tag.async=true;
  tag.dataset.pcCalendarSupabase="1";
  tag.onload=()=>{
   if(!window.supabase?.createClient){calendarSupabasePromise=null;reject(new Error("Supabase no está disponible."));return}
   calendarAccount=window.__pcSupabaseClient||(window.__pcSupabaseClient=window.supabase.createClient(CALENDAR_SUPABASE_URL,CALENDAR_SUPABASE_KEY));
   window.dispatchEvent(new Event("pelota:supabase-ready"));
   window.dispatchEvent(new Event("pelota:need-supabase"));
   resolve(calendarAccount);
  };
  tag.onerror=()=>{calendarSupabasePromise=null;tag.remove();reject(new Error("No se pudo cargar el servicio de cuenta."))};
  document.head.append(tag);
 });
 return calendarSupabasePromise;
}
let all=[],calendarDates=[],calendarMatchesByDay=new Map(),filter="all",viewMode="day",calendarScope="all",favoriteTeams=[],favoriteTeamsLoaded=false,favoriteTeamsLoading=false,month=new Date(todayDate.getFullYear(),todayDate.getMonth(),1),selectedDay=new Date(todayDate);
const codes={PL:"ENG",ELC:"ENG",PD:"ESP",CL:"INT",BL1:"GER",SA:"ITA",FL1:"FRA",DED:"NED",PPL:"POR",BSA:"BRA",WC:"INT",EC:"INT","BDF_spain-1":"ESP","BDF_spain-2":"ESP","BDF_spain-rfef-1":"ESP","BDF_spain-rfef-2":"ESP","BDF_spain-cup":"ESP","BDF_spain-super-cup":"ESP"};
// Orden del catálogo = prioridad de visualización: LaLiga primero, después
// Premier/Champions y el resto de grandes ligas antes que las categorías menores.
const competitionCatalog=[
 {code:"PD",name:"LaLiga",country:"ESP"},{code:"PL",name:"Premier League",country:"ENG"},{code:"CL",name:"Champions League",country:"INT"},{code:"BL1",name:"Bundesliga",country:"GER"},{code:"SA",name:"Serie A",country:"ITA"},{code:"FL1",name:"Ligue 1",country:"FRA"},
 {code:"WC",name:"Mundial",country:"INT"},{code:"EC",name:"Eurocopa",country:"INT"},{code:"BDF_spain-cup",name:"Copa del Rey",country:"ESP"},{code:"BDF_spain-super-cup",name:"Supercopa de España",country:"ESP"},{code:"BDF_spain-2",name:"Segunda División",country:"ESP"},
 {code:"DED",name:"Eredivisie",country:"NED"},{code:"PPL",name:"Primeira Liga",country:"POR"},{code:"BSA",name:"Brasileirão",country:"BRA"},{code:"ELC",name:"Championship",country:"ENG"},{code:"BDF_spain-rfef-1",name:"Primera RFEF",country:"ESP"},{code:"BDF_spain-rfef-2",name:"Segunda RFEF",country:"ESP"}
];
const competitionByCode=new Map(competitionCatalog.map((x,i)=>[x.code,{...x,priority:i}]));
// PD (football-data) y BDF_spain-1 (BDFutbol) son la misma competición: LaLiga.
const competitionAliases={"BDF_spain-1":"PD"};
function canonicalCompetitionCode(code){return competitionAliases[code]||code}
function competitionPriority(code){const entry=competitionByCode.get(canonicalCompetitionCode(code));return entry?entry.priority:competitionCatalog.length}
function normalizeCompetition(m){const code=canonicalCompetitionCode(m.codigo_competicion);if(code)m.codigo_competicion=code;const entry=competitionByCode.get(code);if(entry)m.competicion=entry.name;else if(code==="PD")m.competicion="LaLiga";return m}
function populateCompetitions(){
 const previous=comp.value,available=new Map(competitionCatalog.map(x=>[x.code,x]));
 all.forEach(m=>{const code=canonicalCompetitionCode(m.codigo_competicion);if(code&&!available.has(code))available.set(code,{code,name:code==="PD"?"LaLiga":(m.competicion||code),country:codes[code]||codes[m.codigo_competicion]||"INT"});});
 comp.replaceChildren();const allOption=document.createElement("option");allOption.value="all";allOption.textContent="Todas las ligas";comp.append(allOption);
 [...available.values()].filter(x=>country.value==="all"||x.country===country.value).sort((a,b)=>competitionPriority(a.code)-competitionPriority(b.code)||a.name.localeCompare(b.name,"es")).forEach(x=>{const o=document.createElement("option");o.value=x.code;o.textContent=x.name;comp.append(o)});
 comp.value=[...comp.options].some(o=>o.value===previous)?previous:"all";
}
const done=m=>["FINISHED","AWARDED"].includes(m.estado);
const unavailable=m=>["CANCELLED","POSTPONED","SUSPENDED"].includes(String(m.estado||"").toUpperCase());
function dateOf(m){return m._calendarDate||(m._calendarDate=new Date(m.fecha))}
function dayKey(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
const matchDayFmt=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Madrid",year:"numeric",month:"2-digit",day:"2-digit"});
function matchDayKey(m){return m._calendarDayKey||(m._calendarDayKey=matchDayFmt.format(dateOf(m)))}
function fmt(d,opts){return d.toLocaleDateString("es-ES",opts)}
function team(name,crest){const el=document.createElement("div");el.className="team";if(crest){const img=document.createElement("img");img.src=crest;img.alt="";img.loading="lazy";img.decoding="async";img.onerror=()=>img.remove();el.append(img)}const s=document.createElement("span");s.textContent=name||"Por confirmar";el.append(s);return el}
function normalizeTeamName(value){return (value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("es").replace(/[^a-z0-9]+/g," ").trim()}
function teamAliases(team){const values=[team.name,team.short_name].filter(Boolean),out=[];for(const value of values){const n=normalizeTeamName(value);if(n.length>=4)out.push(n);const simple=n.replace(/\b(cf|fc|sc|ac|sd|ud|cd|sad|club|de futbol|futbol club|football club)\b/g," ").replace(/\s+/g," ").trim();if(simple.length>=4)out.push(simple)}return [...new Set(out)]}
function matchesFavoriteClub(matchName,club){const n=normalizeTeamName(matchName);if(!n)return false;return teamAliases(club).some(alias=>n===alias||n.includes(alias)||alias.includes(n))}
function renderFavoriteBox(){const box=$("favoriteBox"),summary=$("favoriteSummary");box.hidden=calendarScope!=="favorites";$("viewAllTeams").classList.toggle("active",calendarScope==="all");$("viewMyTeams").classList.toggle("active",calendarScope==="favorites");if(!favoriteTeamsLoaded){summary.textContent="Cargando tus equipos favoritos…";return}if(!favoriteTeams.length){summary.textContent="Todavía no tienes equipos favoritos registrados. Entra en Equipos, selecciona tus clubes y volverán a aparecer aquí.";return}summary.textContent=favoriteTeams.map(t=>t.name).join(" · ")+" · Mostrando únicamente sus partidos."}
async function loadFavoriteTeams(){
 if(favoriteTeamsLoaded||favoriteTeamsLoading)return;
 favoriteTeamsLoading=true;
 let ids=[];
 try{ids=JSON.parse(localStorage.getItem(FAVORITE_TEAMS_KEY)||"[]")}catch{}
 if(!Array.isArray(ids)||!ids.length){const legacy=localStorage.getItem(FAVORITE_TEAM_KEY);if(legacy)ids=[legacy]}
 try{
  /* Supabase solo se descarga cuando el usuario abre «Mis equipos».
     La vista general del calendario no necesita sesión ni perfil. */
  let account=null;
  try{account=await getCalendarAccount()}catch(error){console.warn("No se pudo sincronizar la cuenta; se usarán los favoritos locales.",error)}
  if(account){
   const {data:{session}}=await account.auth.getSession();
   if(session?.user){
    const {data:profile,error}=await account.from("profiles").select("favorite_team_ids,favorite_team_id").eq("id",session.user.id).maybeSingle();
    if(!error&&profile){
     if(profile.favorite_team_ids?.length)ids=profile.favorite_team_ids;
     else if(profile.favorite_team_id)ids=[profile.favorite_team_id];
    }
   }
  }
  ids=[...new Set(ids.filter(x=>typeof x==="string"))].slice(0,20);
  if(ids.length){
   localStorage.setItem(FAVORITE_TEAMS_KEY,JSON.stringify(ids));
   localStorage.setItem(FAVORITE_TEAM_KEY,ids[0]);
   const filterIds=ids.map(id=>'"'+id+'"').join(",");
   const response=await fetch(CALENDAR_SUPABASE_URL+"/rest/v1/career_clubs?id=in.("+encodeURIComponent(filterIds)+")&select=id,name,short_name,country_code&active=eq.true&limit=20",{headers:{apikey:CALENDAR_SUPABASE_KEY,Authorization:"Bearer "+CALENDAR_SUPABASE_KEY}});
   if(!response.ok)throw new Error("No se pudieron consultar los equipos guardados.");
   favoriteTeams=await response.json();
  }else favoriteTeams=[];
 }catch(error){console.warn("No se pudieron cargar los equipos favoritos del calendario",error);favoriteTeams=[]}
 finally{favoriteTeamsLoaded=true;favoriteTeamsLoading=false;renderFavoriteBox();if(calendarScope==="favorites")renderCalendarView()}
}
function filtered(dayKeyValue=null){const source=dayKeyValue?(calendarMatchesByDay.get(dayKeyValue)||[]):all;let rows=source.filter(m=>{const code=m.codigo_competicion;const countryOk=country.value==="all"||(country.value==="INT"?codes[code]==="INT":codes[code]===country.value);return countryOk&&(comp.value==="all"||code===comp.value)});if(calendarScope==="favorites")rows=rows.filter(m=>favoriteTeams.some(t=>matchesFavoriteClub(m.local,t)||matchesFavoriteClub(m.visitante,t)));if(filter==="scheduled")rows=rows.filter(m=>!done(m)&&!unavailable(m)&&dateOf(m).getTime()>Date.now()-3*3600*1000);if(filter==="finished")rows=rows.filter(done);return rows}
function matchDescription(m){
 const home=m.local||"Equipo local",away=m.visitante||"equipo visitante",status=String(m.estado||"").toUpperCase();
 const hasScore=m.goles_local!==null&&m.goles_local!==undefined&&m.goles_visitante!==null&&m.goles_visitante!==undefined;
 if(done(m)&&hasScore)return "El encuentro ha finalizado con "+home+" "+m.goles_local+"–"+m.goles_visitante+" "+away+".";
 if(status==="IN_PLAY"||status==="PAUSED")return "El encuentro se está disputando"+(m.minuto_directo?" · minuto "+m.minuto_directo:"")+(hasScore?" y el marcador actual es "+m.goles_local+"–"+m.goles_visitante+".":".");
 if(status==="POSTPONED")return "El encuentro figura como aplazado. La nueva fecha queda pendiente de confirmación por la competición.";
 if(status==="CANCELLED")return "El encuentro figura como cancelado según los datos disponibles.";
 if(status==="SUSPENDED")return "El encuentro figura como suspendido; queda pendiente la confirmación de su reanudación o resolución.";
 if(status==="AWARDED")return "El encuentro figura como resuelto por decisión administrativa de la competición.";
 return "Partido programado de "+(m.competicion||"la competición indicada")+". La información mostrada corresponde al calendario publicado por la fuente; no se añaden datos no confirmados.";
}
let matchDialog=null;
function openMatchDetails(m){
 if(!matchDialog){
  matchDialog=document.createElement("dialog");matchDialog.className="match-detail-dialog";matchDialog.setAttribute("aria-labelledby","matchDetailTitle");
  const shell=document.createElement("section");shell.className="match-detail-shell";
  const top=document.createElement("div");top.className="match-detail-top";
  const title=document.createElement("div");title.className="match-detail-competition";title.id="matchDetailCompetition";
  const close=document.createElement("button");close.type="button";close.className="match-detail-close";close.textContent="×";close.setAttribute("aria-label","Cerrar detalles del partido");close.addEventListener("click",()=>matchDialog.close());
  top.append(title,close);
  const heading=document.createElement("h2");heading.id="matchDetailTitle";heading.className="match-detail-title";
  const score=document.createElement("div");score.className="match-detail-score";score.id="matchDetailScore";
  const state=document.createElement("div");state.className="match-detail-state";state.id="matchDetailState";
  const description=document.createElement("p");description.className="match-detail-description";description.id="matchDetailDescription";
  const facts=document.createElement("dl");facts.className="match-detail-facts";facts.id="matchDetailFacts";
  shell.append(top,heading,score,state,description,facts);matchDialog.append(shell);document.body.append(matchDialog);
  matchDialog.addEventListener("click",e=>{if(e.target===matchDialog)matchDialog.close()});
 }
 const set=(id,value)=>{const el=document.getElementById(id);el.textContent=value};
 const date=dateOf(m),dateText=fmt(date,{weekday:"long",day:"numeric",month:"long",year:"numeric",hour:"2-digit",minute:"2-digit",timeZone:"Europe/Madrid"});
 const hasScore=m.goles_local!==null&&m.goles_local!==undefined&&m.goles_visitante!==null&&m.goles_visitante!==undefined;
 set("matchDetailCompetition",m.competicion||"Partido");
 set("matchDetailTitle",(m.local||"Por confirmar")+" vs "+(m.visitante||"Por confirmar"));
 set("matchDetailScore",hasScore?(m.goles_local+" – "+m.goles_visitante):"VS");
 set("matchDetailState",done(m)?"FINALIZADO":m.estado==="IN_PLAY"?"EN JUEGO"+(m.minuto_directo?" · "+m.minuto_directo:""):m.estado==="PAUSED"?"DESCANSO":m.estado==="POSTPONED"?"APLAZADO":m.estado==="CANCELLED"?"CANCELADO":m.estado==="SUSPENDED"?"SUSPENDIDO":"PROGRAMADO");
 set("matchDetailDescription",matchDescription(m));
 const facts=document.getElementById("matchDetailFacts");facts.replaceChildren();
 const addFact=(label,value)=>{if(value===null||value===undefined||value==="")return;const dt=document.createElement("dt");dt.textContent=label;const dd=document.createElement("dd");dd.textContent=String(value);facts.append(dt,dd)};
 addFact("Fecha y hora",m.hora_confirmada===false?fmt(date,{weekday:"long",day:"numeric",month:"long",year:"numeric"})+" · Hora por confirmar":dateText+" (hora peninsular)");
 addFact("Jornada / ronda",m.jornada);addFact("Estadio",m.estadio);addFact("Competición",m.competicion);addFact("Fuente",m.fuente);
 if(typeof matchDialog.showModal==="function")matchDialog.showModal();else matchDialog.setAttribute("open","");
}
function matchCard(m){const card=document.createElement("article");card.className="match";card.tabIndex=0;card.setAttribute("role","button");card.setAttribute("aria-label","Ver detalles de "+(m.local||"equipo local")+" contra "+(m.visitante||"equipo visitante"));card.addEventListener("click",()=>openMatchDetails(m));card.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();openMatchDetails(m)}});const d=dateOf(m),date=document.createElement("div");date.className="date";date.textContent=fmt(d,{weekday:"short",day:"2-digit",month:"short"})+" · "+(m.hora_confirmada===false?"hora por confirmar":fmt(d,{hour:"2-digit",minute:"2-digit",timeZone:"Europe/Madrid"}));const ts=document.createElement("div");ts.className="teams";ts.append(team(m.local,m.escudo_local));const vs=document.createElement("span");vs.textContent="VS";vs.style.color="#8893a4";ts.append(vs,team(m.visitante,m.escudo_visitante));const score=document.createElement("div");score.className="score";const enJuego=m.estado==="IN_PLAY"||m.estado==="PAUSED";const congelado=enJuego&&dateOf(m).getTime()<Date.now()-165*60*1000;score.textContent=(done(m)||enJuego)&&m.goles_local!==null&&m.goles_local!==undefined&&m.goles_visitante!==null&&m.goles_visitante!==undefined?m.goles_local+" - "+m.goles_visitante:"—";const status=document.createElement("div");status.className="status"+(done(m)?" finished":"");status.textContent=done(m)?"FINAL":congelado?"SIN ACTUALIZAR":m.estado==="PAUSED"?"DESCANSO":enJuego?("EN JUEGO"+(m.minuto_directo?" · "+m.minuto_directo:"")):m.estado==="POSTPONED"?"APLAZADO":m.estado==="CANCELLED"?"CANCELADO":m.competicion||"PROGRAMADO";card.append(date,ts,score,status);return card}
function renderMonth(){const monthDayCount=new Date(month.getFullYear(),month.getMonth()+1,0).getDate(),monthRows=[];for(let day=1;day<=monthDayCount;day++){const key=month.getFullYear()+"-"+String(month.getMonth()+1).padStart(2,"0")+"-"+String(day).padStart(2,"0");monthRows.push(...filtered(key))}const dates=calendarDates;$("calendarCoverage").textContent=fmt(month,{month:"long",year:"numeric"}).toUpperCase()+" · "+monthRows.length.toLocaleString("es-ES")+" partidos "+(calendarScope==="favorites"?"de tus equipos favoritos":"con los filtros actuales")+" · "+(calendarScope==="favorites"?"MI EQUIPO":"COBERTURA GENERAL")+" "+(dates.length?fmt(dates[0],{day:"numeric",month:"short",year:"numeric"})+" – "+fmt(dates[dates.length-1],{day:"numeric",month:"short",year:"numeric"}):"pendiente")+"."; $("monthLabel").textContent=fmt(month,{month:"long",year:"numeric"});root.replaceChildren();["LUN","MAR","MIÉ","JUE","VIE","SÁB","DOM"].forEach(x=>{const h=document.createElement("div");h.className="weekday";h.textContent=x;root.append(h)});const first=new Date(month.getFullYear(),month.getMonth(),1),start=(first.getDay()+6)%7,days=new Date(month.getFullYear(),month.getMonth()+1,0).getDate(),count=Math.ceil((start+days)/7)*7;const byDay=new Map();for(const m of monthRows){const key=matchDayKey(m);if(!byDay.has(key))byDay.set(key,[]);byDay.get(key).push(m)}for(let i=0;i<count;i++){const n=i-start+1,d=new Date(month.getFullYear(),month.getMonth(),n),cell=document.createElement("div");cell.className="day"+(d.getMonth()!==month.getMonth()?" muted":"")+(dayKey(d)===dayKey(new Date())?" today":"");const num=document.createElement("button");num.type="button";num.className="daynum daypick";num.textContent=d.getDate();num.setAttribute("aria-label","Ver partidos del "+fmt(d,{day:"numeric",month:"long",year:"numeric"}));num.onclick=()=>{selectedDay=d;setView("day");list.scrollIntoView({behavior:"smooth"});};cell.append(num);const dayMatches=(byDay.get(dayKey(d))||[]).slice().sort((a,b)=>competitionPriority(a.codigo_competicion)-competitionPriority(b.codigo_competicion)||dateOf(a)-dateOf(b));dayMatches.slice(0,3).forEach(m=>{const e=document.createElement("button");e.className="event"+(done(m)?" done":"");const b=document.createElement("b");b.textContent=m.local+" - "+m.visitante;const small=document.createElement("small");small.textContent=done(m)?m.goles_local+"-"+m.goles_visitante:m.hora_confirmada===false?"hora por confirmar":fmt(dateOf(m),{hour:"2-digit",minute:"2-digit",timeZone:"Europe/Madrid"});e.append(b,small);e.title=(m.competicion||"")+": "+b.textContent;e.onclick=()=>openMatchDetails(m);cell.append(e)});const extras=dayMatches.length-3;if(extras>0){const more=document.createElement("button");more.type="button";more.className="more";more.textContent="+"+extras+" más · VER DÍA";more.onclick=()=>{selectedDay=d;setView("day");list.scrollIntoView({behavior:"smooth"});};cell.append(more)}root.append(cell)}
list.replaceChildren();const hint=document.createElement("div");hint.className="empty";hint.textContent="Pulsa cualquier número de día o partido para abrir la vista diaria y consultar todos los encuentros de esa fecha.";list.append(hint)}
function setView(mode){viewMode=mode;const daily=mode==="day";$("viewMonth").classList.toggle("active",!daily);$("viewDay").classList.toggle("active",daily);$("dayToolbar").hidden=!daily;$("dayShortcuts").hidden=!daily;root.hidden=daily;document.querySelector(".legend").hidden=daily;document.querySelector(".monthbar").hidden=daily;renderCalendarView()}
function setSelectedDay(value){const parsed=new Date(value+"T12:00:00");if(Number.isNaN(parsed.getTime()))return;selectedDay=parsed;$("selectedDate").value=dayKey(selectedDay);renderCalendarView()}
function renderDay(){renderDayShortcuts();const rows=filtered(dayKey(selectedDay)).sort((a,b)=>competitionPriority(a.codigo_competicion)-competitionPriority(b.codigo_competicion)||(a.competicion||"").localeCompare(b.competicion||"","es")||dateOf(a)-dateOf(b));$("selectedDate").value=dayKey(selectedDay);$("dayCount").textContent=rows.length+" "+(rows.length===1?"partido":"partidos");$("dayCount").classList.toggle("empty-count",!rows.length);list.className="list day-match-list";list.replaceChildren();const heading=document.createElement("div");heading.className="daily-heading";const h=document.createElement("h2");h.textContent=fmt(selectedDay,{weekday:"long",day:"numeric",month:"long",year:"numeric"});const span=document.createElement("span");span.textContent=calendarScope==="favorites"?"SOLO TUS EQUIPOS FAVORITOS":"TODAS LAS COMPETICIONES SELECCIONADAS";heading.append(h,span);list.append(heading);if(!rows.length){const e=document.createElement("div");e.className="empty";e.textContent=calendarScope==="favorites"?(favoriteTeams.length?"No hay partidos de tus equipos favoritos para este día con los filtros actuales. Prueba otra fecha.":"Todavía no tienes equipos favoritos registrados. Entra en Equipos y selecciona los clubes que quieres seguir."):"No hay partidos cargados para este día con los filtros actuales. Prueba otro día o selecciona todas las ligas.";list.append(e);return}let last="";rows.forEach(m=>{const code=canonicalCompetitionCode(m.codigo_competicion)||"sin-competicion",name=code==="PD"?"LaLiga":(competitionByCode.get(code)?.name||m.competicion||"Otras competiciones");if(code!==last){const label=document.createElement("div");label.className="daily-competition";label.textContent=name;list.append(label);last=code}list.append(matchCard(m))})}
function renderDayShortcuts(){const host=$("dayShortcuts");host.replaceChildren();const base=new Date(selectedDay);base.setHours(12,0,0,0);for(let i=0;i<7;i++){const d=new Date(base);d.setDate(base.getDate()+i);const b=document.createElement("button");b.type="button";b.className="day-shortcut"+(dayKey(d)===dayKey(selectedDay)?" active":"");const strong=document.createElement("strong");strong.textContent=i===0?"SELEC.":fmt(d,{weekday:"short"}).toUpperCase();const small=document.createElement("small");small.textContent=fmt(d,{day:"2-digit",month:"short"});b.append(strong,small);b.onclick=()=>{selectedDay=d;renderDay()};host.append(b)}}
function renderCalendarView(){if(viewMode==="day"){renderDay();return}list.className="list";renderMonth()}
function render(){renderCalendarView()}$("viewAllTeams").onclick=()=>{calendarScope="all";renderFavoriteBox();renderCalendarView()};$("viewMyTeams").onclick=()=>{calendarScope="favorites";renderFavoriteBox();renderCalendarView();loadFavoriteTeams()};$("viewMonth").onclick=()=>setView("month");$("viewDay").onclick=()=>setView("day");$("dayBack").onclick=()=>setView("month");$("selectedDate").onchange=()=>setSelectedDay($("selectedDate").value);$("dayPrev").onclick=()=>{const d=new Date(selectedDay);d.setDate(d.getDate()-1);selectedDay=d;renderDay()};$("dayNext").onclick=()=>{const d=new Date(selectedDay);d.setDate(d.getDate()+1);selectedDay=d;renderDay()};$("dayToday").onclick=()=>{selectedDay=new Date();renderDay()};document.querySelectorAll("[data-filter]").forEach(b=>b.onclick=()=>{filter=b.dataset.filter;document.querySelectorAll("[data-filter]").forEach(x=>x.classList.toggle("active",x===b));render()});
$("prev").onclick=()=>{month=new Date(month.getFullYear(),month.getMonth()-1,1);renderCalendarView()};$("next").onclick=()=>{month=new Date(month.getFullYear(),month.getMonth()+1,1);renderCalendarView()};$("today").onclick=()=>{const now=new Date();month=new Date(now.getFullYear(),now.getMonth(),1);selectedDay=now;renderCalendarView()};
country.onchange=()=>{populateCompetitions();renderCalendarView()};comp.onchange=renderCalendarView;
async function readJson(path){try{const r=await fetch(path);return r.ok?await r.json():null}catch(_){return null}}
renderCalendarView();
Promise.all([readJson("./datos_deportivos.json"),readJson("./datos_futbol_espanol.json")]).then(([mainData,spanishData])=>{
 const base=mainData?.partidos||[],spanish=spanishData?.partidos||[];
 /* LaLiga: Football-Data (PD) trae día y hora reales; BDFutbol pone
    toda la jornada el domingo a las 12:00. Antes se descartaba PD en
    los días con BDF y el calendario movía los partidos de sábado y
    lunes al domingo con hora inventada. Ahora manda PD y del duplicado
    BDF solo se heredan estadio y goles si PD aún no trae resultado. */
 /* Índice temporal de LaLiga: buscar cada duplicado español solo entre
    partidos cercanos por fecha, en vez de recorrer todo el calendario
    internacional. Se conserva exactamente la ventana de ±4 días y la
    comparación flexible de nombres del algoritmo anterior. */
 const isChronological=items=>{
  let previous=-Infinity;
  for(const item of items){const time=dateOf(item).getTime();if(!Number.isFinite(time)||time<previous)return false;previous=time}
  return true;
 };
 const pdLaLiga=base.filter(m=>m.codigo_competicion==="PD"&&Number.isFinite(dateOf(m).getTime()))
  .map((match,order)=>({match,order,time:dateOf(match).getTime()}));
 if(!isChronological(pdLaLiga.map(entry=>entry.match)))pdLaLiga.sort((a,b)=>a.time-b.time);
 const calTokensCache=new Map();
 const calTokens=name=>{
  const key=String(name||"");
  if(calTokensCache.has(key))return calTokensCache.get(key);
  const tokens=new Set(normalizeTeamName(key).split(" ").filter(w=>w&&!["fc","cf","rcd","rc","ca","cd","ud","sd","club","real","de","la","el","los","las"].includes(w)));
  calTokensCache.set(key,tokens);return tokens;
 };
 const sameCalTeam=(a,b)=>{
  const ta=calTokens(a),tb=calTokens(b);
  if(!ta.size||!tb.size)return false;
  const sub=(x,y)=>[...x].every(w=>y.has(w));
  return sub(ta,tb)||sub(tb,ta);
 };
 const lowerBoundCalDate=(items,time)=>{
  let lo=0,hi=items.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(items[mid].time<time)lo=mid+1;else hi=mid;}
  return lo;
 };
 const spanishSinDuplicados=spanish.filter(m=>{
  if(m.codigo_competicion!=="BDF_spain-1")return true;
  const time=dateOf(m).getTime(),limit=4*24*3600*1000;
  let index=lowerBoundCalDate(pdLaLiga,time-limit),pd=null,pdOrder=Infinity;
  while(index<pdLaLiga.length&&pdLaLiga[index].time<=time+limit){
   const entry=pdLaLiga[index++],candidate=entry.match;
   if(entry.order<pdOrder&&sameCalTeam(candidate.local,m.local)&&sameCalTeam(candidate.visitante,m.visitante)){pd=candidate;pdOrder=entry.order;}
  }
  if(!pd)return true;
  if(!pd.estadio&&m.estadio)pd.estadio=m.estadio;
  if((pd.goles_local===null||pd.goles_local===undefined)&&m.goles_local!==null&&m.goles_local!==undefined&&m.estado==="FINISHED"){pd.goles_local=m.goles_local;pd.goles_visitante=m.goles_visitante;pd.estado="FINISHED"}
  return false;
 });
 /* Segunda/RFEF programados de BDFutbol a las 11:00 UTC: hora de
    jornada, no horario confirmado. Se marca para no inventarla. */
 spanishSinDuplicados.forEach(m=>{const d=dateOf(m);if(m.estado!=="FINISHED"&&m.codigo_competicion!=="BDF_spain-cup"&&d.getUTCHours()===11&&d.getUTCMinutes()===0)m.hora_confirmada=false});
 if(isChronological(base)&&isChronological(spanishSinDuplicados)){
  // Ambas fuentes llegan ordenadas: mezcla lineal estable y evita ordenar 5.800 partidos.
  const merged=[];let bi=0,si=0;
  while(bi<base.length&&si<spanishSinDuplicados.length){
   if(dateOf(base[bi]).getTime()<=dateOf(spanishSinDuplicados[si]).getTime())merged.push(base[bi++]);
   else merged.push(spanishSinDuplicados[si++]);
  }
  while(bi<base.length)merged.push(base[bi++]);
  while(si<spanishSinDuplicados.length)merged.push(spanishSinDuplicados[si++]);
  all=merged;
 }else{
  // Respaldo por si un proveedor cambia el orden o publica fechas no válidas.
  all=[...base,...spanishSinDuplicados].sort((a,b)=>dateOf(a)-dateOf(b));
 }
 /* all ya está ordenado por fecha: map/filter conservan ese orden y evitan una segunda ordenación de miles de fechas. */
 calendarDates=all.map(dateOf).filter(d=>!Number.isNaN(d.getTime()));
 if(!all.length)throw Error("Todavía no hay calendarios publicados. La página se completará cuando termine la sincronización de las fuentes.");
 const spanishNames={"BDF_spain-1":"LaLiga","BDF_spain-2":"Segunda División","BDF_spain-rfef-1":"Primera RFEF","BDF_spain-rfef-2":"Segunda RFEF","BDF_spain-cup":"Copa del Rey","BDF_spain-super-cup":"Supercopa de España"};
 spanish.forEach(m=>{if(m.codigo_competicion){codes[m.codigo_competicion]="ESP";m.competicion=spanishNames[m.codigo_competicion]||m.competicion;}if(typeof m.jornada==="string"){m.jornada=m.jornada.replace(/\{#\d+\}/g,"").replace(/^P_Ronda(\d+)$/i,"Ronda $1").replace(/_/g," ");}});
 all.forEach(normalizeCompetition);
 calendarMatchesByDay=new Map();
 for(const match of all){const key=matchDayKey(match);if(!calendarMatchesByDay.has(key))calendarMatchesByDay.set(key,[]);calendarMatchesByDay.get(key).push(match)}
 populateCompetitions();
 const availableDates=calendarDates;
 
 const updates=[];
 if(mainData?.ultima_actualizacion)updates.push("Fútbol internacional: "+new Date(mainData.ultima_actualizacion).toLocaleString("es-ES"));
 if(spanishData?.ultima_actualizacion)updates.push("Fútbol español: "+new Date(spanishData.ultima_actualizacion).toLocaleString("es-ES"));
 const edadEspanolH=spanishData?.ultima_actualizacion?(Date.now()-Date.parse(spanishData.ultima_actualizacion))/3600000:0;
 $("updated").textContent="Actualizado · "+all.length+" partidos · "+updates.join(" | ")+(spanishData?.errores?.length?" · Algunas competiciones no han devuelto datos.":"")+(edadEspanolH>24?" · ⚠ El fútbol español lleva "+Math.floor(edadEspanolH/24)+" días sin sincronizar: Segunda/RFEF/Copa pueden ir con retraso.":"");$("updated").dataset.base=$("updated").textContent;
 const now=new Date();month=new Date(now.getFullYear(),now.getMonth(),1);selectedDay=new Date(now);$("selectedDate").value=dayKey(selectedDay);
 $("calendarCoverage").textContent="COBERTURA DISPONIBLE · "+all.length.toLocaleString("es-ES")+" partidos · "+[...new Set(all.map(m=>m.codigo_competicion))].length+" competiciones · "+(availableDates.length?fmt(availableDates[0],{day:"numeric",month:"short",year:"numeric"})+" – "+fmt(availableDates[availableDates.length-1],{day:"numeric",month:"short",year:"numeric"}):"fechas pendientes")+". La cobertura depende de los calendarios publicados por cada proveedor.";
 render();refreshLiveCalendar();
}).catch(e=>{$("updated").textContent="No se pudieron cargar los partidos: "+e.message;all=[];calendarMatchesByDay.clear();populateCompetitions();$("calendarCoverage").textContent="Calendario disponible · esperando datos de las fuentes.";renderCalendarView()});

/* Directo sobre el calendario: el JSON estático se sincroniza cada hora y
   puede quedarse con un IN_PLAY congelado (p. ej. Valencia-Espanyol 0-1).
   SportAPI (vía Edge Function con caché compartida de 8 s) corrige hoy los
   marcadores/estados y se refresca cada 10 s solo con partidos en juego. */
let liveCalTimer=null,liveSoonCal=false,liveCalEnVuelo=false;
const madridDayKey=d=>new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Madrid",year:"numeric",month:"2-digit",day:"2-digit"}).format(d);
const liveTokens=n=>new Set(normalizeTeamName(n).split(" ").filter(w=>w&&!["fc","cf","rcd","rc","ca","cd","ud","sd","club","real","de","la","el","los","las","balompie","futbol"].includes(w)));
const sameLiveTeam=(a,b)=>{const ta=liveTokens(a),tb=liveTokens(b);if(!ta.size||!tb.size)return false;const sub=(x,y)=>[...x].every(w=>y.has(w));return sub(ta,tb)||sub(tb,ta)};
async function refreshLiveCalendar(){
 if(liveCalEnVuelo)return;liveCalEnVuelo=true;
 let delay=null;
 try{
  const today=madridDayKey(new Date());
  const r=await fetch(CALENDAR_SUPABASE_URL+"/functions/v1/live-scores?date="+today+"&t="+Date.now(),{headers:{apikey:CALENDAR_SUPABASE_KEY,Accept:"application/json"},cache:"no-store"});
  const data=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error("directo no disponible");
  const fixtures=Array.isArray(data.data)?data.data:Array.isArray(data.fixtures)?data.fixtures:[];
  const statusMap={LIVE:"IN_PLAY","1H":"IN_PLAY","2H":"IN_PLAY",INPLAY:"IN_PLAY",IN_PLAY:"IN_PLAY",ET:"IN_PLAY",PEN:"FINISHED",PENS:"IN_PLAY",HT:"PAUSED",PAUSED:"PAUSED",FT:"FINISHED",AET:"FINISHED",FINISHED:"FINISHED",POSTPONED:"POSTPONED",CANCELLED:"CANCELLED",SUSPENDED:"SUSPENDED"};
  liveSoonCal=fixtures.some(f=>{const s=String(f.status||"").toUpperCase();if(["LIVE","1H","2H","HT","ET","PENS","IN_PLAY","PAUSED"].includes(s))return true;const t=Date.parse(f.kickoff_utc||"");return Number.isFinite(t)&&t<=Date.now()+15*60*1000&&t>=Date.now()-3*3600*1000&&!["FT","AET","POSTPONED","CANCELLED","SUSPENDED"].includes(s)});
  let changed=false;
  if(all.length){
   const todays=all.filter(m=>madridDayKey(dateOf(m))===today);
   fixtures.forEach(f=>{
    const estado=statusMap[String(f.status||"").toUpperCase()];if(!estado)return;
    const target=todays.find(m=>sameLiveTeam(m.local,f.home_team)&&sameLiveTeam(m.visitante,f.away_team));
    if(!target)return;
    const gl=f.home_score??null,gv=f.away_score??null,minuto=f.minute||null;
    if(target.estado!==estado||(gl!==null&&target.goles_local!==gl)||(gv!==null&&target.goles_visitante!==gv)||target.minuto_directo!==minuto){
     target.estado=estado;if(gl!==null)target.goles_local=gl;if(gv!==null)target.goles_visitante=gv;target.minuto_directo=minuto;changed=true;
    }
   });
  }
  const stamp=data.fetched_at?new Date(data.fetched_at).toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit",second:"2-digit",timeZone:"Europe/Madrid"}):"";
  const upd=$("updated");
  if(stamp&&upd.dataset.base)upd.textContent=upd.dataset.base+" · Directo SportAPI actualizado "+stamp+" (refresco 10 s en juego)";
  if(changed)renderCalendarView();
 }catch(_){delay=15000}
 liveCalEnVuelo=false;
 clearTimeout(liveCalTimer);
 liveCalTimer=setTimeout(()=>{if(document.hidden){liveCalTimer=setTimeout(refreshLiveCalendar,60000);return}refreshLiveCalendar()},delay??(liveSoonCal?10000:60000));
}
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshLiveCalendar()});
/* Los favoritos se consultan solo cuando el usuario abre «Mis equipos». */
});
