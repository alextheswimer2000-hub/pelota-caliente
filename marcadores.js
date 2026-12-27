(()=>{
const API="https://dhqyayfjthubyauxfndv.supabase.co/functions/v1/live-scores";
const KEY="sb_publishable_s1ArZIg0iegOt8P9fMtosQ_6mXC48ls";
const $=id=>document.getElementById(id);
const madridDate=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Madrid",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const parseDay=s=>new Date(s+"T12:00:00");
const keyOf=d=>new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Madrid",year:"numeric",month:"2-digit",day:"2-digit"}).format(d);
const fmtDay=d=>new Intl.DateTimeFormat("es-ES",{weekday:"long",day:"numeric",month:"long",timeZone:"Europe/Madrid"}).format(d);
const fmtShort=d=>new Intl.DateTimeFormat("es-ES",{weekday:"short",day:"2-digit",month:"short",timeZone:"Europe/Madrid"}).format(d);
const fmtTime=s=>{const d=new Date(s);return Number.isNaN(d.getTime())?"—":d.toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit",timeZone:"Europe/Madrid"})};
const normStatus=m=>String(m.status||m.status_short||m.estado||"").toUpperCase().replace(/[\s-]+/g,"_");
const isLive=m=>["LIVE","1H","2H","HT","ET","PENS","INPLAY","IN_PLAY","PAUSED"].includes(normStatus(m));
/* Un "en juego" con inicio hace >2 h 45 es un snapshot congelado (cadencia 3 h del respaldo), no un directo: ni prórroga+penaltis llega ahí. */
const isStaleLive=m=>{const t=Date.parse(getDate(m));return isLive(m)&&Number.isFinite(t)&&t<Date.now()-165*60*1000};
const isDone=m=>["FT","AET","PEN","FINISHED","AWARDED"].includes(normStatus(m));
const isPastUnresolved=m=>{const time=Date.parse(getDate(m));const s=normStatus(m);return isStaleLive(m)||(Number.isFinite(time)&&time<Date.now()-15*60*1000&&!isLive(m)&&!isDone(m)&&!["POSTPONED","CANCELLED","SUSPENDED"].includes(s))};
const state=m=>{if(isPastUnresolved(m))return "SIN ACTUALIZAR";const s=normStatus(m);if(isLive(m))return ({HT:"DESCANSO",PAUSED:"DESCANSO",PEN:"PENALTIS",PENS:"PENALTIS",ET:"PRÓRROGA"}[s]||"LIVE")+(m.minute||m.elapsed?" · "+(m.minute||m.elapsed)+"′":"");if(isDone(m))return "FIN";if(["POSTPONED","CANCELLED","SUSPENDED"].includes(s))return ({POSTPONED:"APLAZADO",CANCELLED:"CANCELADO",SUSPENDED:"SUSPENDIDO"}[s]);return "PROGRAMADO"};
const getHome=m=>m.home_team||m.homeTeam||m.home?.name||m.local||"Local";
const getAway=m=>m.away_team||m.awayTeam||m.away?.name||m.visitante||"Visitante";
const crestCatalog=new Map();
const normTeam=s=>String(s||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\b(fc|cf|rcd|rc|ca|cd|ud|sd|club|balompie|futbol|de|la|el|los|las)\b/g," ").replace(/[^a-z0-9]/g,"");
const resolveLogo=url=>{const u=String(url||"").trim();if(!u)return "";if(/^https?:\/\//i.test(u))return u;if(/^[\w.-]+\.(png|jpe?g|svg|webp)$/i.test(u))return "https://sportapi.ai/logos/"+u;return u};
const EXTRA_CRESTS={celtavigo:"https://crests.football-data.org/558.png",celta:"https://crests.football-data.org/558.png",celtafortuna:"https://crests.football-data.org/558.png",extremadura:"https://thumb.wikimedia.org/wikipedia/en/thumb/7/71/CD_Extremadura_logo.svg/250px-CD_Extremadura_logo.svg.png"};
const catalogLogo=name=>{const k=normTeam(name);if(EXTRA_CRESTS[k])return EXTRA_CRESTS[k];if(crestCatalog.has(k))return crestCatalog.get(k);for(const [key,url] of crestCatalog){if(key.length>=6&&k.length>=6&&(k.startsWith(key)||key.startsWith(k)))return url}return ""};
const getHomeLogo=m=>resolveLogo(m.home_logo||m.home_team_logo||m.home?.logo||m.escudo_local)||catalogLogo(getHome(m));
const getAwayLogo=m=>resolveLogo(m.away_logo||m.away_team_logo||m.away?.logo||m.escudo_visitante)||catalogLogo(getAway(m));
const initials=name=>String(name||"?").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").split(/\s+/).filter(w=>w&&!/^(fc|cf|de|la|el|club)$/i.test(w)).slice(0,2).map(w=>w[0].toUpperCase()).join("")||"?";
function crestFallback(name){const f=document.createElement("span");f.className="crest-fallback";let h=0;for(const c of String(name||""))h=(h*31+c.charCodeAt(0))%360;f.style.setProperty("--crest-hue",h);f.textContent=initials(name);f.setAttribute("aria-hidden","true");return f}
function buildCrestCatalog(){schedule.forEach(m=>{[[m.local,m.escudo_local],[m.visitante,m.escudo_visitante]].forEach(([n,c])=>{const logo=resolveLogo(c);if(n&&logo&&!crestCatalog.has(normTeam(n)))crestCatalog.set(normTeam(n),logo)});});
 [["rayovallecano","rayovallecanomadrid"],["deportivoacoruna","deportivocoruna"],["betis","realbetis"],["espanyol","espanyolbarcelona"]].forEach(([a,b])=>{if(!crestCatalog.has(a)&&crestCatalog.has(b))crestCatalog.set(a,crestCatalog.get(b))});}
const getHomeScore=m=>m.home_score??m.goals?.home??m.goles_local;
const getAwayScore=m=>m.away_score??m.goals?.away??m.goles_visitante;
const getLeague=m=>m.league_name||m.competition||m.league?.name||m.competicion||"Otras competiciones";
const getDate=m=>m.kickoff_utc||m.date||m.fixture_date||m.fecha||m.kickoff||"";
let selected=parseDay(madridDate()),schedule=[],scheduleReady=false,scheduleUpdatedAt="",request=0,timer=null,lastGoodDay="",lastGoodMatches=null,liveSoon=false;
function normalizeStatic(m){return {...m,home_team:m.local,away_team:m.visitante,home_score:m.goles_local,away_score:m.goles_visitante,league_name:m.competicion,status:m.estado,date:m.fecha,home_logo:m.escudo_local,away_logo:m.escudo_visitante}}
function safeImage(url,alt,name){if(!url)return crestFallback(name||alt);const img=document.createElement("img");img.src=resolveLogo(url);img.alt=alt;img.loading="lazy";img.decoding="async";img.width=20;img.height=20;img.referrerPolicy="no-referrer";img.onerror=()=>img.replaceWith(crestFallback(name||alt));return img}
const teamIdCache=new Map();
async function openTeamStats(name,ev){if(ev)ev.stopPropagation();const k=normTeam(name);
 try{if(!teamIdCache.has(k)){const q=encodeURIComponent("%"+String(name).replace(/[%_,()]/g," ").trim()+"%");const r=await fetch("https://dhqyayfjthubyauxfndv.supabase.co/rest/v1/career_clubs?select=id,name,short_name&active=eq.true&or=(name.ilike."+q+",short_name.ilike."+q+")&limit=8",{headers:{apikey:KEY,Authorization:"Bearer "+KEY}});const rows=r.ok?await r.json():[];const hit=(Array.isArray(rows)?rows:[]).find(t=>normTeam(t.name)===k||normTeam(t.short_name)===k)||(Array.isArray(rows)?rows[0]:null);teamIdCache.set(k,hit?hit.id:null)}
 const id=teamIdCache.get(k);if(id){location.href="./equipo.html?id="+encodeURIComponent(id);return}}catch(_){}
 alert("Todavía no tenemos la ficha completa de "+name+" en el catálogo.");}
function clubNode(name,logo){const node=document.createElement("div");node.className="club";const btn=document.createElement("button");btn.type="button";btn.className="club-btn";btn.title="Estadísticas completas de "+name;btn.setAttribute("aria-label","Estadísticas completas de "+name);btn.append(safeImage(logo,"",name));const label=document.createElement("span");label.className="club-name";label.textContent=name;btn.append(label);btn.addEventListener("click",e=>openTeamStats(name,e));node.append(btn);return node}
const tvOf=m=>{const v=m.tv||m.channel||m.channels||m.broadcast||m.broadcaster||m.canal||m.television;const t=Array.isArray(v)?v.map(x=>typeof x==="string"?x:(x&&x.name)||"").filter(Boolean).join(" · "):String(v||"").trim();return t};
function card(m){
 const article=document.createElement("article");article.className="match"+(isLive(m)&&!isStaleLive(m)?" is-live":"");
 const kickoff=document.createElement("div");kickoff.className="kickoff";
 const pill=document.createElement("span");
 if(isPastUnresolved(m)){pill.className="pill stale";pill.textContent="SIN ACT."}
 else if(isLive(m)){pill.className="pill live";pill.textContent=state(m)}
 else if(isDone(m)){pill.className="pill fin";pill.textContent="FIN"}
 else if(m.hora_confirmada===false){pill.className="pill time";pill.textContent="HORA POR CONFIRMAR";pill.title="La fuente publica la jornada sin horario confirmado; no se inventa una hora"}else{pill.className="pill time";pill.textContent=fmtTime(getDate(m))}
 kickoff.append(pill);
 const tv=tvOf(m);if(tv){const chip=document.createElement("span");chip.className="tv-chip";chip.textContent="📺 "+tv;chip.title="Televisión: "+tv;kickoff.append(chip)}
 const hs=getHomeScore(m),as=getAwayScore(m);
 const mk=(name,logo,score,other)=>{const c=clubNode(name,logo);if(isFavTeam(name))c.classList.add("fav-team");const sc=document.createElement("b");sc.className="club-score";sc.textContent=(score===null||score===undefined||(!isLive(m)&&!isDone(m)))?"–":score;c.append(sc);if(isDone(m)&&score!==null&&score!==undefined&&other!==null&&other!==undefined)c.classList.add(Number(score)>Number(other)?"winner":Number(score)<Number(other)?"loser":"");return c};
 const teams=document.createElement("div");teams.className="teams";teams.append(mk(getHome(m),getHomeLogo(m),hs,as),mk(getAway(m),getAwayLogo(m),as,hs));
 if(isFavMatch(m)){article.classList.add("fav");const star=document.createElement("span");star.className="fav-star";star.textContent="★";star.title="Equipo favorito";kickoff.prepend(star)}
 article.append(kickoff,teams);
 article.tabIndex=0;article.setAttribute("role","button");
 article.setAttribute("aria-label","Ver ficha: "+getHome(m)+" contra "+getAway(m));
 article.addEventListener("click",()=>openMatchDetail(m));
 article.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();openMatchDetail(m);}});
 return article;
}

function matchDescription(m){
 const home=getHome(m),away=getAway(m),hs=getHomeScore(m),as=getAwayScore(m);
 if(hs===null||hs===undefined||as===null||as===undefined||(!isLive(m)&&!isDone(m)))
  return "Partido programado entre "+home+" y "+away+" en "+getLeague(m)+". Cuando se juegue, aquí verás el resultado y el resumen de lo ocurrido.";
 const total=Number(hs)+Number(as),diff=Math.abs(Number(hs)-Number(as));
 let text;
 const enJuego=isLive(m)&&!isStaleLive(m);
 if(Number(hs)===Number(as)) text=(enJuego?"Empate de momento, ":"Empate ")+hs+"-"+as+" entre "+home+" y "+away+". ";
 else{
  const winner=Number(hs)>Number(as)?home:away,loser=Number(hs)>Number(as)?away:home;
  text=enJuego?winner+" va por delante de "+loser+" ("+Math.max(hs,as)+"-"+Math.min(hs,as)+"). ":winner+" se impuso a "+loser+" por "+Math.max(hs,as)+"-"+Math.min(hs,as)+". ";
  if(!enJuego&&diff>=3)text+="Victoria contundente, con "+diff+" goles de diferencia. ";
  else if(!enJuego&&diff===1)text+="Triunfo ajustado, decidido por un solo gol. ";
 }
 text+="Se marcaron "+total+(total===1?" gol":" goles")+" en total. ";
 if(Number(hs)===0&&Number(as)===0)text+="Ninguno de los dos equipos logró ver portería. ";
 else if(Number(hs)===0)text+=away+" mantuvo su portería a cero. ";
 else if(Number(as)===0)text+=home+" mantuvo su portería a cero. ";
 if(isStaleLive(m))text+="Es el último marcador conocido y está sin actualizar: puede no ser el resultado final.";
 else if(isLive(m))text+="El partido está en juego ahora mismo.";
 else if(isDone(m))text+="El encuentro ya ha finalizado.";
 return text;
}

/* Solo acontecimientos clave: goles, tarjetas, expulsiones, cambios y
   penaltis (gol, fallado o parado), cada uno con su icono. */
function classifyEvent(ev){
 const t=(String(ev.event_type||ev.type||"")+" "+String(ev.detail||ev.description||"")).toLowerCase();
 const pen=/penal/.test(t);
 if(pen&&/(miss|fallad|fuera|wide|off target)/.test(t))return["❌🎯","Penalti fallado"];
 if(pen&&/(sav|parad|detenid|stopped)/.test(t))return["🧤🎯","Penalti parado"];
 if(pen&&/(goal|gol|scored|convert)/.test(t))return["⚽🎯","Gol de penalti"];
 if(/own.?goal|propia/.test(t))return["🥅","Gol en propia"];
 if(/goal|gol/.test(t))return["⚽","Gol"];
 if(/second.?yellow|segunda amarilla/.test(t))return["🟨🟥","Expulsión (2ª amarilla)"];
 if(/red|roja|expuls/.test(t))return["🟥","Expulsión"];
 if(/yellow|amarilla/.test(t))return["🟨","Tarjeta amarilla"];
 if(/substit|subst|cambio|sustitu/.test(t))return["🔄","Sustitución"];
 return null;
}
async function loadMatchEvents(m,box){
 const id=m.id||m.fixture_id;
 if(!id||!/^\d{1,12}$/.test(String(id))){box.textContent="Acontecimientos no disponibles para este partido.";return}
 try{
  const r=await fetch(API+"?fixture="+encodeURIComponent(id),{headers:{apikey:KEY,Accept:"application/json"}});
  const data=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(data.error||"No disponible");
  const fixture=data.fixture||data;
  const events=(fixture.events||data.events||[]).slice().sort((a,b)=>(Number(a.minute||a.time||0)-Number(b.minute||b.time||0)));
  const lineups=fixture.lineups||data.lineups||null;
  box.replaceChildren();box.className="";
  if(!events.length&&!lineups){box.className="pc-md-desc";box.textContent="Todavía no hay acontecimientos disponibles para este partido.";return}
  const shown=events.map(ev=>[ev,classifyEvent(ev)]).filter(([,c])=>c);
  if(!shown.length&&!lineups){box.className="pc-md-desc";box.textContent="Sin goles, tarjetas, cambios ni penaltis registrados todavía.";return}
  shown.forEach(([ev,[iconText,labelText]])=>{
   const row=document.createElement("div");row.className="pc-md-event";
   const min=document.createElement("b");min.textContent=(ev.minute??ev.time??"")+(ev.extra_minute||ev.extra?"+"+(ev.extra_minute||ev.extra):"")+"′";
   const icon=document.createElement("span");icon.textContent=iconText;icon.title=labelText;
   const main=document.createElement("div");
   const player=ev.player_name||ev.player||"";
   const subIn=ev.player_in_name||ev.player_in||ev.substitute_name||ev.substitute||"";
   const subOut=ev.player_out_name||ev.player_out||"";
   const label=document.createElement("span");
   label.textContent=labelText+(labelText==="Sustitución"&&(subIn||subOut)?" · Entra "+(subIn||"—")+" · Sale "+(subOut||player||"—"):player?" · "+player:"");
   main.append(label);
   const extra=[ev.team_name||ev.team,ev.assist_name||ev.assist?("Asistencia: "+(ev.assist_name||ev.assist)):""].filter(Boolean).join(" · ");
   if(extra){const sm=document.createElement("small");sm.textContent=extra;main.append(sm);}
   row.append(min,icon,main);box.append(row);
  });
  if(lineups){
   const lh=document.createElement("div");lh.className="pc-md-meta";lh.style.marginTop="14px";lh.textContent="Alineaciones";box.append(lh);
   const sides=Array.isArray(lineups)?lineups:Object.entries(lineups).map(([k,v])=>({team:k,...(v||{})}));
   sides.forEach(side=>{
    const players=side.starting_xi||side.startXI||side.players||side.lineup||[];
    if(!players.length)return;
    const p=document.createElement("p");p.className="pc-md-desc";
    p.textContent=(side.team_name||side.team||"Equipo")+": "+players.map(x=>x.player_name||x.name||x).join(", ");
    box.append(p);
   });
  }
 }catch(err){box.className="pc-md-desc";box.textContent=err.message||"No se pudieron cargar los acontecimientos."}
}
async function openMatchDetail(m){
 const back=$("pcMatchBackdrop"),sheet=$("pcMatchSheet");
 const home=getHome(m),away=getAway(m),hs=getHomeScore(m),as=getAwayScore(m);
 const date=new Date(getDate(m));
 const dateText=Number.isNaN(date.getTime())?"":m.hora_confirmada===false?date.toLocaleString("es-ES",{weekday:"long",day:"numeric",month:"long",timeZone:"Europe/Madrid"})+" · hora por confirmar":date.toLocaleString("es-ES",{weekday:"long",day:"numeric",month:"long",hour:"2-digit",minute:"2-digit",timeZone:"Europe/Madrid"});
 sheet.replaceChildren();
 const close=document.createElement("button");close.className="pc-md-close";close.textContent="✕";close.setAttribute("aria-label","Cerrar ficha");
 close.addEventListener("click",()=>back.classList.remove("open"));
 const meta=document.createElement("div");meta.className="pc-md-meta";
 meta.textContent=getLeague(m)+(m.jornada?" · Jornada "+m.jornada:"");
 const teams=document.createElement("div");teams.className="pc-md-teams";
 [[home,getHomeLogo(m)],[away,getAwayLogo(m)]].forEach(([name,logo],i)=>{
  const div=document.createElement("div");div.className="pc-md-team";
  div.append(safeImage(logo,"Escudo de "+name,name));
  const b=document.createElement("b");b.textContent=name;div.append(b);
  teams.append(div);
  if(i===0){const s=document.createElement("div");s.className="pc-md-score";
   s.textContent=(hs??"—")+" - "+(as??"—");teams.append(s);}
 });
 const st=document.createElement("div");st.className="pc-md-state";st.textContent=state(m)+(dateText?" · "+dateText:"");
 const desc=document.createElement("p");desc.className="pc-md-desc";desc.textContent=matchDescription(m);
 const facts=document.createElement("div");facts.className="pc-md-facts";
 const factData=[["Competición",getLeague(m)],["Jornada",m.jornada??"—"],["Fecha",dateText||"—"],["Estado",state(m)]];
 if(m.estadio||m.venue)factData.push(["Estadio",m.estadio||m.venue]);
 if(hs!==null&&hs!==undefined&&as!==null&&as!==undefined)factData.push(["Goles totales",Number(hs)+Number(as)]);
 factData.forEach(([k,v])=>{const f=document.createElement("div");f.className="pc-md-fact";
  const sm=document.createElement("small");sm.textContent=k.toUpperCase();
  const b=document.createElement("b");b.textContent=v;f.append(sm,b);facts.append(f);});
 const evBox=document.createElement("div");evBox.className="pc-md-events";
 const evTitle=document.createElement("div");evTitle.className="pc-md-meta";evTitle.textContent="Acontecimientos del partido";
 const evBody=document.createElement("div");evBody.className="pc-md-desc";evBody.textContent="Cargando acontecimientos…";
 evBox.append(evTitle,evBody);
 const newsBox=document.createElement("div");newsBox.className="pc-md-news";
 const newsTitle=document.createElement("div");newsTitle.className="pc-md-meta";newsTitle.textContent="Noticias relacionadas";
 newsBox.append(newsTitle);
 sheet.append(close,meta,teams,st,desc,facts,evBox,newsBox);
 loadMatchEvents(m,evBody);
 back.classList.add("open");close.focus();
 try{
  const r=await fetch("./noticias.json");
  if(r.ok){const d=await r.json();const items=Array.isArray(d)?d:(d.noticias||[]);
   const norm=s=>String(s||"").toLowerCase();
   const related=items.filter(n=>{const tx=norm(n.titulo);return tx.includes(norm(home))||tx.includes(norm(away));}).slice(0,4);
   if(related.length)related.forEach(n=>{const a=document.createElement("a");
    a.href=n.enlace||"./index.html";a.target="_blank";a.rel="noopener";a.textContent=n.titulo;newsBox.append(a);});
   else{const p=document.createElement("p");p.className="pc-md-desc";
    p.textContent="Todavía no hay noticias relacionadas en Pelota Caliente.";newsBox.append(p);}
  }
 }catch{}
}
$("pcMatchBackdrop").addEventListener("click",e=>{if(e.target.id==="pcMatchBackdrop")e.target.classList.remove("open");});
document.addEventListener("keydown",e=>{if(e.key==="Escape")$("pcMatchBackdrop").classList.remove("open");});
let liveOnly=false;
function renderPicker(){
 const root=$("day-picker");root.replaceChildren();const today=parseDay(madridDate());
 const tab=(label,sub,active,fn,cls)=>{const b=document.createElement("button");b.type="button";b.className="day-chip"+(active?" active":"")+(cls?" "+cls:"");b.setAttribute("aria-pressed",active?"true":"false");const strong=document.createElement("strong");strong.innerHTML=label;const small=document.createElement("small");small.textContent=sub;b.append(strong,small);b.addEventListener("click",fn);root.append(b)};
 const shift=n=>{const d=new Date(today);d.setDate(d.getDate()+n);return d};
 tab("AYER",fmtShort(shift(-1)),!liveOnly&&keyOf(selected)===keyOf(shift(-1)),()=>{liveOnly=false;choose(shift(-1))});
 tab("HOY",fmtShort(today),!liveOnly&&keyOf(selected)===keyOf(today),()=>{liveOnly=false;choose(today)});
 tab('<span class="live-dot"></span>DIRECTO',"EN JUEGO AHORA",liveOnly,()=>{liveOnly=true;selected=new Date(today);if(lastRendered)render(lastRendered.matches,lastRendered.source);renderPicker();load()},"live-tab");
 tab("MAÑANA",fmtShort(shift(1)),!liveOnly&&keyOf(selected)===keyOf(shift(1)),()=>{liveOnly=false;choose(shift(1))});
}
/* Orden de competiciones: favoritos del usuario > liga de su país > ligas famosas > resto > RFEF/desconocidas */
const normText=s=>String(s||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
let favoriteTeamKeys=["celtavigo","celta","extremadura"],favoriteCountries=[],favoriteLeagueKeys=[];
function isFavTeam(name){const k=normTeam(name);return favoriteTeamKeys.some(f=>f===k||(f.length>=5&&k.length>=5&&(k.startsWith(f)||f.startsWith(k))))}
const isFavMatch=m=>isFavTeam(getHome(m))||isFavTeam(getAway(m));
async function loadFavorites(){
 try{
  let ids=[];try{ids=JSON.parse(localStorage.getItem("pelota-caliente-favorite-teams")||"[]")}catch{}
  if(!Array.isArray(ids)||!ids.length){const legacy=localStorage.getItem("pelota-caliente-favorite-team");if(legacy)ids=[legacy]}
  ["pelota-caliente-favorite-leagues","pelota-caliente-ligas-favoritas"].forEach(k=>{try{const v=JSON.parse(localStorage.getItem(k)||"[]");if(Array.isArray(v))favoriteLeagueKeys.push(...v.map(normText).filter(Boolean))}catch{}});
  ids=[...new Set(ids.filter(x=>typeof x==="string"&&x))].slice(0,20);
  if(!ids.length)return;
  const filter=ids.map(id=>'"'+id.replace(/"/g,"")+'"').join(",");
  const url="https://dhqyayfjthubyauxfndv.supabase.co/rest/v1/career_clubs?id=in.("+encodeURIComponent(filter)+")&select=id,name,short_name,country_code&active=eq.true&limit=20";
  const r=await fetch(url,{headers:{apikey:KEY,Authorization:"Bearer "+KEY}});
  if(!r.ok)return;
  const teams=await r.json();if(!Array.isArray(teams))return;
  const byId=new Map(teams.map(t=>[String(t.id),t]));
  const userKeys=[];ids.forEach(id=>{const t=byId.get(id);if(!t)return;
   [t.name,t.short_name].forEach(n=>{const k=normTeam(n);if(k)userKeys.push(k)});
   const c=String(t.country_code||"").toUpperCase();if(c&&!favoriteCountries.includes(c))favoriteCountries.push(c);});favoriteTeamKeys=[...new Set([...userKeys,...favoriteTeamKeys])];
 }catch{}
}
const FAMOUS_LEAGUES=[
 /la ?liga(?![ ]?2)|primera division|spanish first division/,            // LaLiga
 /premier league/,                                                        // Premier League
 /champions league/,                                                      // Champions
 /^serie a$|italian serie a/,                                             // Serie A
 /^bundesliga$|german bundesliga/,                                        // Bundesliga
 /^ligue 1$|french ligue 1/,                                              // Ligue 1
 /europa league/,
 /copa del rey|spanish king/,
 /spanish second division|segunda division|la ?liga ?2|hypermotion/,     // Segunda
 /eredivisie/,
 /primeira liga/,
 /^championship$|english championship/,
 /conference league/,
 /liga profesional|primera division argentina|superliga argentina/,       // Argentina
 /brasileirao|brazil.*serie a|serie a brasileira/,                         // Brasil
 /liga mx|primera division de mexico/,                                    // México
 /major league soccer|^mls$/,
 /fa cup/,/coppa italia/,/dfb|german cup/,/coupe de france/,
 /super lig|turkish/,/scottish premiership/,/jupiler|belgian (pro league|first division)/,
 /austrian bundesliga/,/swiss super league/,/saudi pro league/,/j1 league/,/k league/,
 /liga colombiana|primera a colombia/,/primera division de chile|liga de primera chile/,
 /liga uruguaya|primera division uruguay/,/liga 1 peru/,/serie b/,/ligue 2/,/2\. bundesliga|bundesliga 2/,
 /serie c/,/league one/,/league two/,/eerste divisie/,/segunda liga portugal|liga portugal 2/
];
const COUNTRY_LEAGUES={ESP:0,ES:0,ENG:1,EN:1,GB:1,ITA:3,IT:3,GER:4,DE:4,FRA:5,FR:5,POR:10,PT:10,NED:9,NL:9,ARG:13,AR:13,BRA:14,BR:14,MEX:15,MX:15,USA:16,US:16,TUR:20,TR:20,SCO:21,BEL:22,BE:22,AUT:23,AT:23,SUI:24,CH:24,SAU:25,SA:25,JPN:26,JP:26,KOR:27,KR:27,COL:28,CO:28,CHL:29,CL:29,URY:30,UY:30,PER:31,PE:31};
const BOTTOM_LEAGUES=[/primera federacion|1st rfef/,/segunda federacion|2nd rfef/,/tercera federacion|3rd rfef/,/rfef/,/otras competiciones|^$/];
const EUROPEAN_LEAGUES=new Set([1,2,3,4,5,6,9,10,11,12]);
function leagueRank(name,items){
 const n=normText(name);
 const famous=FAMOUS_LEAGUES.findIndex(rx=>rx.test(n));
 const favLeague=favoriteLeagueKeys.some(k=>k&&(n===k||n.includes(k)||k.includes(n)))?0:1;
 if(famous===0)return [0,favLeague,0];
 if(EUROPEAN_LEAGUES.has(famous))return [1,favLeague,famous];
 if(famous===7||famous===8||/primera federacion|1st rfef|segunda federacion|2nd rfef|tercera federacion|3rd rfef|rfef/.test(n))return [2,favLeague,famous<0?50:famous];
 if(famous>=0)return [3,favLeague,famous];
 return [4,favLeague,900];
}
const LEAGUE_FLAG=[[/la ?liga|primera division|segunda|federacion|rfef|copa del rey/,"🇪🇸","ESPAÑA"],[/premier|championship|fa cup|league one|league two/,"🏴󠁧󠁢󠁥󠁮󠁧󠁿","INGLATERRA"],[/champions league|europa league|conference league/,"🇪🇺","EUROPA"],[/serie a|coppa/,"🇮🇹","ITALIA"],[/bundesliga|dfb/,"🇩🇪","ALEMANIA"],[/ligue|coupe de france/,"🇫🇷","FRANCIA"],[/eredivisie|eerste/,"🇳🇱","PAÍSES BAJOS"],[/primeira|liga portugal/,"🇵🇹","PORTUGAL"],[/argentina|liga profesional/,"🇦🇷","ARGENTINA"],[/brasileirao|brazil/,"🇧🇷","BRASIL"],[/liga mx|mexico/,"🇲🇽","MÉXICO"],[/mls|major league/,"🇺🇸","EE. UU."],[/turkish|super lig/,"🇹🇷","TURQUÍA"],[/scottish/,"🏴󠁧󠁢󠁳󠁣󠁴󠁿","ESCOCIA"],[/belgian|jupiler/,"🇧🇪","BÉLGICA"],[/austrian/,"🇦🇹","AUSTRIA"],[/swiss/,"🇨🇭","SUIZA"],[/saudi/,"🇸🇦","ARABIA SAUDÍ"],[/j1 league/,"🇯🇵","JAPÓN"],[/k league/,"🇰🇷","COREA DEL SUR"],[/colombia/,"🇨🇴","COLOMBIA"],[/chile/,"🇨🇱","CHILE"],[/uruguay/,"🇺🇾","URUGUAY"],[/peru/,"🇵🇪","PERÚ"]];
const leagueFlag=name=>{const n=normText(name);const hit=LEAGUE_FLAG.find(([rx])=>rx.test(n));return hit?[hit[1],hit[2]]:["⚽","FÚTBOL"]};
function canonicalLeague(name){
 const n=normText(name);
 if(/la ?liga(?![ ]?2)|primera division|spanish first division/.test(n))return "LaLiga";
 if(/spanish second division|segunda division|la ?liga ?2|hypermotion/.test(n))return "Segunda División";
 if(/champions league/.test(n))return "Champions League";
 if(/europa league/.test(n))return "Europa League";
 if(/conference league/.test(n))return "Conference League";
 if(/copa del rey|spanish king/.test(n))return "Copa del Rey";
 return name;
}
function compareLeagueGroups(a,b){
 const ra=leagueRank(a[0],a[1]),rb=leagueRank(b[0],b[1]);
 for(let i=0;i<3;i++){if(ra[i]!==rb[i])return ra[i]-rb[i]}
 return a[0].localeCompare(b[0],"es");
}
/* Deduplicación entre fuentes: mismo partido con nombres/horas provisionales distintos */
const dedupTokens=name=>new Set(normText(name).replace(/[^a-z0-9]+/g," ").split(" ").filter(w=>w&&!["fc","cf","rcd","rc","ca","cd","ud","sd","club","real","de","la","el","los","las","a","balompie","futbol"].includes(w)));
const AMBIGUOS=new Set(["madrid","manchester","milan","roma","paris","sevilla","valencia","bilbao","londres","london","united","city","inter","sporting","athletic","atletico"]);
const sameTeam=(a,b)=>{const ta=dedupTokens(a),tb=dedupTokens(b);if(!ta.size||!tb.size)return false;const menor=ta.size<tb.size?ta:tb;if(menor.size===1&&AMBIGUOS.has([...menor][0]))return false;const sub=(x,y)=>[...x].every(w=>y.has(w));return sub(ta,tb)||sub(tb,ta)};
const matchQuality=m=>(getHomeLogo(m)?2:0)+(getAwayLogo(m)?2:0)+(/^\d+$/.test(String(m.id||m.fixture_id||""))?2:0)+(((getHomeScore(m)??null)!==null&&!isPastUnresolved(m))?1:0);
function dedupeMatches(list){
 const out=[];
 list.forEach(m=>{
  const i=out.findIndex(x=>canonicalLeague(getLeague(x))===canonicalLeague(getLeague(m))&&sameTeam(getHome(x),getHome(m))&&sameTeam(getAway(x),getAway(m))&&Math.abs((Date.parse(getDate(x))||0)-(Date.parse(getDate(m))||0))<=4*24*3600*1000);
  if(i<0)out.push(m);else if(matchQuality(m)>matchQuality(out[i]))out[i]=m;
 });
 return out;
}
let lastRendered=null,apiRendered=false,lastRenderSignature="";
function render(allMatches,source){lastRendered={matches:allMatches,source};const matches=liveOnly?allMatches.filter(m=>isLive(m)&&!isStaleLive(m)):allMatches;
 $("day-title").textContent=liveOnly?"En directo":fmtDay(selected);$("day-subtitle").textContent=liveOnly?"EN JUEGO AHORA":keyOf(selected)===madridDate()?"PARTIDOS DE HOY":"JORNADA · "+keyOf(selected);
 $("match-count").textContent=liveOnly?matches.length+" en directo":matches.length+" "+(matches.length===1?"partido":"partidos");
 $("source-note").textContent=source+" · Horarios en hora peninsular española.";
 const root=$("matches");
 /* Rendimiento tras #341: el refresco de directo (10 s) reconstruia todo
    el DOM aunque marcador, minuto y estado fueran identicos; solo cambia
    la hora de la nota de fuente. Con la misma firma se conserva el DOM
    (scroll, foco y escudos ya cargados) y se actualiza solo la cabecera. */
 const signature=JSON.stringify([liveOnly,keyOf(selected),favoriteTeamKeys,favoriteCountries,favoriteLeagueKeys,
  matches.map(m=>[m.id||m.fixture_id||"",getLeague(m),getDate(m),getHome(m),getAway(m),getHomeLogo(m),getAwayLogo(m),getHomeScore(m),getAwayScore(m),state(m),tvOf(m),m.hora_confirmada]),
  liveOnly&&!matches.length?Math.floor(Date.now()/60000):0]);
 if(signature===lastRenderSignature&&root.children.length)return;
 lastRenderSignature=signature;
 root.replaceChildren();
 if(!matches.length){
  if(liveOnly){const box=document.createElement("div");box.className="empty-live";box.setAttribute("role","status");
   const title=document.createElement("strong");title.textContent="Ahora mismo no hay partidos en directo";
   const hora=new Date().toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit",timeZone:"Europe/Madrid"});
   const next=allMatches.filter(m=>!isLive(m)&&!isDone(m)&&Date.parse(getDate(m))>Date.now()).sort((a,b)=>Date.parse(getDate(a))-Date.parse(getDate(b)))[0];
   const text=document.createElement("p");text.textContent="Son las "+hora+" (hora peninsular) y ningún partido de hoy ni de anoche sigue en juego."+(next?" El próximo que empieza es "+getHome(next)+" – "+getAway(next)+" a las "+fmtTime(getDate(next))+" ("+getLeague(next)+").":"");
   const btn=document.createElement("button");btn.type="button";btn.textContent="VER LA JORNADA DE HOY";btn.addEventListener("click",()=>choose(parseDay(madridDate())));
   box.append(title,text,btn);root.append(box);return}
  const empty=document.createElement("div");empty.className="empty";empty.textContent="No hay partidos registrados para este día. Prueba a avanzar o retroceder una jornada.";root.append(empty);return}
 const frag=document.createDocumentFragment();
 const groups=new Map();
 matches.forEach(m=>{const name=canonicalLeague(getLeague(m));if(!groups.has(name))groups.set(name,[]);groups.get(name).push(m)});
 const leagueSection=(name,items,flag,country,extra)=>{const hasFav=items.some(isFavMatch);
  const section=document.createElement("section");section.className="league"+(hasFav?" fav-league":"")+(extra?" "+extra:"");const head=document.createElement("div");head.className="league-head";
  const left=document.createElement("div");left.className="lg-name";const fl=document.createElement("span");fl.className="lg-flag";fl.textContent=flag;fl.setAttribute("aria-hidden","true");
  const titles=document.createElement("div");const title=document.createElement("strong");title.textContent=name.toLocaleUpperCase("es");const sub=document.createElement("span");sub.className="lg-country";sub.textContent=country;titles.append(title,sub);left.append(fl,titles);
  const count=document.createElement("small");count.textContent=(hasFav?"★ ":"")+items.length+" "+(items.length===1?"PARTIDO":"PARTIDOS");head.append(left,count);section.append(head);
  items.slice().sort((a,b)=>((isFavMatch(b)?1:0)-(isFavMatch(a)?1:0))||((Date.parse(getDate(a))||0)-(Date.parse(getDate(b))||0))).forEach(m=>section.append(card(m)));return section};
 [...groups.entries()].sort(compareLeagueGroups).forEach(([name,items])=>{const [flag,country]=leagueFlag(name);frag.append(leagueSection(name,items,flag,country))});
 root.append(frag);
}
function staticForDay(date){const key=keyOf(date);return schedule.filter(m=>{const d=new Date(getDate(m));return !Number.isNaN(d.getTime())&&keyOf(d)===key}).map(normalizeStatic)}
async function fetchDay(day){
 try{
  const response=await fetch(API+"?date="+encodeURIComponent(day),{headers:{apikey:KEY,Accept:"application/json"}});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)return null;
  return{fixtures:Array.isArray(data.fixtures)?data.fixtures:Array.isArray(data.data)?data.data:[],fetched_at:data.fetched_at||"",stale:!!data.stale};
 }catch(_){return null}
}
async function load(){
 if(liveOnly)selected=parseDay(madridDate());
 const seq=++request,day=keyOf(selected),root=$("matches");if(!root.children.length)root.innerHTML='<div class="empty">Actualizando partidos de la jornada…</div>';
 let apiMatches=null,source="",providerUnavailable=false;
 /* En Directo tambien ayer: un partido que empieza a las 23:00 sigue en
    juego pasada medianoche y SportAPI lo guarda en la fecha de ayer (UTC),
    asi que mirando solo hoy la pestana salia vacia de madrugada. */
 const days=[day];
 if(liveOnly){const y=new Date(selected);y.setDate(y.getDate()-1);days.push(keyOf(y))}
 const results=await Promise.all(days.map(fetchDay));
 if(seq!==request)return;
 const okResults=results.filter(Boolean);
 if(okResults.length){apiMatches=okResults.flatMap(r=>r.fixtures);
  const freshest=okResults.slice().sort((a,b)=>String(b.fetched_at).localeCompare(String(a.fetched_at)))[0];
  const stamp=freshest.fetched_at?new Date(freshest.fetched_at).toLocaleString("es-ES",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",timeZone:"Europe/Madrid"}):"hora no facilitada";
  const stale=okResults.some(r=>r.stale);
  source=(stale?"Caché de respaldo · última actualización ":"Datos en directo · SportAPI · actualizado ")+stamp+(stale?" (puede estar desactualizada)":" · refresco cada 10 s con partidos en juego")}
 else providerUnavailable=true;
 liveSoon=(apiMatches||[]).some(m=>isLive(m)||(!isDone(m)&&(()=>{const t=Date.parse(m.kickoff_utc||"");return Number.isFinite(t)&&t<=Date.now()+15*60*1000&&t>=Date.now()-3*3600*1000})()));
 if(apiMatches&&apiMatches.length){lastGoodDay=day;lastGoodMatches=apiMatches;apiMatches.forEach(m=>{[[getHome(m),getHomeLogo(m)],[getAway(m),getAwayLogo(m)]].forEach(([n,c])=>{if(n&&c&&!crestCatalog.has(normTeam(n)))crestCatalog.set(normTeam(n),c)})})}
 if(!apiMatches&&lastGoodMatches&&lastGoodDay===day){render(lastGoodMatches,"Sin conexión momentánea con el directo · último marcador conocido · reintentando en 15 s");renderPicker();scheduleNext(15000);return}
 const fallback=liveOnly?[...staticForDay(selected),...staticForDay(new Date(selected.getTime()-86400000))]:staticForDay(selected);
 /* El respaldo estático se inserta primero: si coincide el ID, el directo debe prevalecer. */
 const combined=apiMatches&&apiMatches.length?[...fallback,...apiMatches]:fallback;
 const byId=new Map();combined.forEach(m=>{const id=m.id||m.fixture_id||[getHome(m),getAway(m),getDate(m)].join("|");byId.set(String(id),m)});
 const matches=dedupeMatches([...byId.values()]).sort((a,b)=>(Date.parse(getDate(a))||0)-(Date.parse(getDate(b))||0));
 if(!source){const stamp=scheduleUpdatedAt?new Date(scheduleUpdatedAt).toLocaleString("es-ES",{dateStyle:"short",timeStyle:"short",timeZone:"Europe/Madrid"}):"fecha desconocida";source=providerUnavailable?"Marcador en directo no disponible · respaldo actualizado "+stamp+" (puede estar desactualizado)":"Calendario publicado · respaldo actualizado "+stamp;}
 else if(!apiMatches.length&&fallback.length)source="Calendario publicado · SportAPI no ha devuelto encuentros para esta fecha";
 if(matches.length||scheduleReady||liveOnly){apiRendered=true;render(matches,source)}renderPicker();scheduleNext();
}
/* Refresco adaptativo: 10 s solo si hay partidos en juego o a punto de
   empezar (la caché compartida de la Edge Function protege la cuota de
   SportAPI); 60 s el resto del tiempo. */
function scheduleNext(delay){
 clearTimeout(timer);
 timer=setTimeout(()=>{
  if(document.hidden){scheduleNext(60000);return}
  /* Mantener actualizado también el día seleccionado, no solo HOY. */
  load();
 },delay??(liveSoon?10000:60000));
}
function choose(date){liveOnly=false;selected=new Date(date);selected.setHours(12,0,0,0);load()}
function move(delta){const d=new Date(selected);d.setDate(d.getDate()+delta);choose(d)}
$("prev").addEventListener("click",()=>move(-1));$("next").addEventListener("click",()=>move(1));$("today").addEventListener("click",()=>choose(parseDay(madridDate())));
let touchX=0;document.addEventListener("touchstart",e=>{touchX=e.changedTouches[0]?.clientX||0},{passive:true});document.addEventListener("touchend",e=>{const dx=(e.changedTouches[0]?.clientX||0)-touchX;if(Math.abs(dx)>75)move(dx<0?1:-1)},{passive:true});
async function init(){
 renderPicker();
 /* Todo en paralelo: favoritos, calendario publicado y directo. Antes era
    en serie (favoritos hasta 2,5 s + JSON sin cache + API) y no se pintaba
    nada hasta el final: esa era la tardanza. */
 loadFavorites().then(()=>{if(lastRendered)render(lastRendered.matches,lastRendered.source)}).catch(()=>{});
 const apiPromise=load();
 const fetchJson=async url=>{const r=await fetch(url);if(!r.ok)throw new Error(url);return r.json()};
 try{
  const [proximos,marcadores]=await Promise.allSettled([fetchJson("./datos_proximos.json"),fetchJson("./datos_marcadores.json")]);
  const parts=[proximos,marcadores].filter(p=>p.status==="fulfilled").map(p=>p.value);
  if(parts.length){schedule=parts.flatMap(p=>p.partidos||[]);scheduleUpdatedAt=parts.map(p=>p.ultima_actualizacion||"").sort().pop()||""}
  else{const [ja,b]=await Promise.all([fetchJson("./datos_deportivos.json").catch(()=>({})),fetchJson("./datos_futbol_espanol.json").catch(()=>({}))]);schedule=[...(ja.partidos||[]),...(b.partidos||[])];scheduleUpdatedAt=ja.ultima_actualizacion||b.ultima_actualizacion||""}
  buildCrestCatalog();scheduleReady=true;
  const fallback=staticForDay(selected);
  if(!liveOnly&&!apiRendered&&fallback.length)render(dedupeMatches(fallback),"Calendario publicado · actualizando en directo…");
  else if(!liveOnly&&apiRendered&&lastGoodMatches&&lastGoodDay===keyOf(selected)&&fallback.length)render(dedupeMatches([...lastGoodMatches,...fallback]),lastRendered?lastRendered.source:"Datos en directo");
 }catch(e){console.warn("No se pudo cargar el calendario local",e);scheduleReady=true}
 await apiPromise;
 if(!lastRendered)render(staticForDay(selected),"Calendario publicado");
}
window.addEventListener("storage",e=>{if(e.key&&e.key.startsWith("pelota-caliente-favorite")){favoriteTeamKeys=["celtavigo","celta","extremadura"];favoriteCountries=[];favoriteLeagueKeys=[];loadFavorites().then(()=>load())}});
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&keyOf(selected)===madridDate())load()});
init();
})();
