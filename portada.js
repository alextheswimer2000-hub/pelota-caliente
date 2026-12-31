const competitionBadgeLabels={"formula1":"FÓRMULA 1","tenis":"TENIS","ciclismo":"CICLISMO","motor":"MOTOR","futbol-americano":"FÚTBOL AMERICANO","cricket":"CRICKET","golf":"GOLF","rugby":"RUGBY","hockey":"HOCKEY HIELO","boxeo":"BOXEO","hipica":"HÍPICA","futbol":"FÚTBOL","baloncesto":"BALONCESTO","champions":"UEFA CHAMPIONS LEAGUE","premier":"PREMIER LEAGUE","laliga":"LALIGA","laliga2":"LALIGA HYPERMOTION","rfef":"PRIMERA / SEGUNDA RFEF","femenino":"FÚTBOL FEMENINO","seriea":"SERIE A","bundesliga":"BUNDESLIGA","ligue1":"LIGUE 1","europa-league":"EUROPA LEAGUE","conference":"CONFERENCE LEAGUE","argentina":"FÚTBOL ARGENTINO","ligamx":"LIGA MX","nba":"NBA","acb":"LIGA ACB","euroliga":"EUROLIGA","baloncesto":"BALONCESTO","fichajes":"MERCADO DE FICHAJES","internacional":"INTERNACIONAL"};
const statusBox=document.getElementById("status");
const newsDateFormatter=new Intl.DateTimeFormat("es-ES",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",timeZone:"Europe/Madrid"});
function formatNewsDate(value,fallback="Fecha no disponible"){if(!value)return fallback;const date=new Date(value);return Number.isNaN(date.getTime())?fallback:newsDateFormatter.format(date)}
const fabrizioSourcePattern=/fabrizio\s+romano/i;
function card(n){const a=document.createElement("article");const comp=(n.competicion||"general").toLowerCase();a.className="card comp-"+comp;const badgeKey=["general","deportes"].includes(comp)?((n.deporte||comp).toLowerCase()):comp;const badge=document.createElement("div");badge.className="competition-badge";badge.textContent=n.tipo_contenido==="actualidad_romano"?"FABRIZIO ROMANO · ACTUALIDAD":n.tipo_contenido==="mercado_oficial"?"MERCADO DE FICHAJES · OFICIAL":(competitionBadgeLabels[badgeKey]||"ACTUALIDAD DEPORTIVA");const t=document.createElement("div");t.className="tag";t.textContent=n.medio||"Fuente original";const h=document.createElement("h3");h.textContent=n.titulo||"Noticia deportiva";a.append(badge,t);const imageUrl=safeLink(n.imagen);if(imageUrl){const image=document.createElement("img");image.className="news-image";image.src=imageUrl;image.alt=n.titulo||"Imagen de la noticia";image.loading="lazy";image.decoding="async";image.fetchPriority="low";image.referrerPolicy="no-referrer";image.onerror=()=>image.remove();image.width=960;image.height=540;a.append(image)}a.append(h);const esFabrizio=fabrizioSourcePattern.test(String(n.medio||""))||n.tipo_contenido==="actualidad_romano";if(n.resumen_propio&&!esFabrizio){const seal=document.createElement("span");seal.className="summary-seal";seal.textContent="RESUMEN PROPIO · PELOTA CALIENTE";const summary=document.createElement("p");summary.className="summary";summary.textContent=n.resumen_propio;a.append(seal,summary);}if(esFabrizio){const attribution=document.createElement("p");attribution.className="summary";attribution.textContent="Publicación original de Fabrizio Romano. Consulta la fuente enlazada.";a.append(attribution);}if(n.tipo_contenido==="mercado_fichajes"){const rumor=document.createElement("p");rumor.className="summary";rumor.textContent="Información de mercado pendiente de confirmación oficial.";a.append(rumor)}else if(n.tipo_contenido==="mercado_oficial"){const oficial=document.createElement("p");oficial.className="summary";oficial.textContent="Movimiento confirmado, según la publicación original.";a.append(oficial)}const m=document.createElement("div");m.className="meta";m.textContent=n.fecha?formatNewsDate(n.fecha)+" (hora peninsular)":"Fecha no disponible";a.append(m);const href=safeLink(n.enlace);if(href){const link=document.createElement("a");link.className="read-more";link.href=href;link.target="_blank";link.rel="noopener noreferrer";link.textContent="Ver publicación original en "+(n.medio||"la fuente")+" ↗";a.append(link)}return a}function paint(id,arr){const el=document.getElementById(id);el.replaceChildren();if(!arr.length){const e=document.createElement("div");e.className="empty";e.textContent="Todavía no hay noticias en esta sección.";el.append(e);return}const fragment=document.createDocumentFragment();arr.forEach(n=>fragment.append(card(n)));el.append(fragment)}
function paintWhenVisible(id,items,limit){const el=document.getElementById(id);if(!el)return;const panel=el.closest("[data-basket-panel]");const target=panel||el.closest(".competition-panel")||el.closest(".section")||el.parentElement||el;if(!panel)target.hidden=false;let observer;const render=()=>{if(observer)observer.disconnect();const rows=typeof items==="function"?items():items;if(!rows.length){if(panel)paint(id,[]);else target.hidden=true;return}paint(id,rows.slice(0,limit));};if(!("IntersectionObserver" in window)){window.setTimeout(render,0);return;}observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting))render();},{rootMargin:"320px 0px"});observer.observe(target)}
function editorialScore(n){const title=(n.titulo||"").toLowerCase(),source=(n.medio||"").toLowerCase();let score=0;const patterns=[[/oficial|confirmado|confirma|renueva|ficha|firma|acuerdo|destitu|dimite|lesión|lesionado|operad[oa]|sanción|sentencia|campeón|clasifica|eliminad[oa]/,5],[/real madrid|barcelona|barça|atlético|manchester|liverpool|arsenal|nba|champions|selección española|españa/,2],[/última hora|ultima hora|exclusiva|urgente/,2]];patterns.forEach(([re,points])=>{if(re.test(title))score+=points});if(/marca|as|bbc|reuters|espn|sky sports|guardian/.test(source))score+=1;const age=(Date.now()-(Date.parse(n.fecha)||Date.now()))/3600000;if(age<3)score+=3;else if(age<12)score+=2;else if(age<24)score+=1;if(n.imagen)score+=0.5;return score}
function renderEditorial(items){const root=document.getElementById("editorial-portada");if(!root)return;root.replaceChildren();if(!items.length){const empty=document.createElement("div");empty.className="empty";empty.textContent="Todavía no hay suficientes noticias para preparar la portada.";root.append(empty);return}const main=items[0],layout=document.createElement("div");layout.className="editorial-layout";const feature=document.createElement("article");feature.className="editorial-main";const copy=document.createElement("div");copy.className="editorial-main-copy";const tag=document.createElement("div");tag.className="tag";tag.textContent="TEMA DESTACADO · "+(main.medio||"Fuente original")+((main.tipo_contenido==="mercado_fichajes")?" · PENDIENTE DE CONFIRMAR":"");const h=document.createElement("h2");const a=document.createElement("a");a.textContent=main.titulo||"Actualidad deportiva";const href=safeLink(main.enlace);if(href){a.href=href;a.target="_blank";a.rel="noopener noreferrer"}h.append(a);copy.append(tag,h);if(main.resumen_propio){const summary=document.createElement("p");summary.textContent=main.resumen_propio;copy.append(summary)}if(href){const link=document.createElement("a");link.className="read-more";link.href=href;link.target="_blank";link.rel="noopener noreferrer";link.textContent="Ver publicación original en "+(main.medio||"la fuente")+" ↗";copy.append(link)}const featureImageUrl=safeLink(main.imagen);if(featureImageUrl){const image=document.createElement("img");image.src=featureImageUrl;image.alt=main.titulo||"Noticia destacada";image.loading="eager";image.fetchPriority="high";image.decoding="async";image.referrerPolicy="no-referrer";image.onerror=()=>image.remove();image.width=1280;image.height=720;feature.append(image)}feature.append(copy);const side=document.createElement("div");side.className="editorial-side";items.slice(1,4).forEach(n=>{const item=document.createElement("article");item.className="editorial-item";const t=document.createElement("div");t.className="tag";t.textContent=(n.medio||"Fuente original")+" · "+(n.competicion||"Actualidad").replace(/-/g," ").toUpperCase()+((n.tipo_contenido==="mercado_fichajes")?" · PENDIENTE DE CONFIRMAR":"");const photoUrl=safeLink(n.imagen);if(photoUrl){const photo=document.createElement("img");photo.className="editorial-item-image";photo.src=photoUrl;photo.alt=n.titulo||"Noticia destacada";photo.loading="lazy";photo.fetchPriority="low";photo.decoding="async";photo.referrerPolicy="no-referrer";photo.width=960;photo.height=540;photo.onerror=()=>photo.remove();item.append(photo)}const title=document.createElement("h3");const link=document.createElement("a");link.textContent=n.titulo||"Noticia deportiva";const url=safeLink(n.enlace);if(url){link.href=url;link.target="_blank";link.rel="noopener noreferrer"}title.append(link);const meta=document.createElement("p");meta.textContent=n.fecha?formatNewsDate(n.fecha):"Fecha no disponible";item.append(t,title,meta);side.append(item)});layout.append(feature,side);root.append(layout)}function safeLink(url){try{const u=new URL(url);return ["https:","http:"].includes(u.protocol)?u.href:null}catch(e){return null}}const matchPhotoQueue=new WeakMap();
const matchPhotoObserver=typeof IntersectionObserver!=="undefined"?new IntersectionObserver(entries=>{entries.forEach(entry=>{if(!entry.isIntersecting)return;const task=matchPhotoQueue.get(entry.target);matchPhotoObserver.unobserve(entry.target);matchPhotoQueue.delete(entry.target);if(task)commonsMatchPhoto(task.match,entry.target,task.info)})},{rootMargin:"180px 0px"}):null;
function observeMatchPhoto(match,card,info){if(!matchPhotoObserver){commonsMatchPhoto(match,card,info);return}matchPhotoQueue.set(card,{match,info});matchPhotoObserver.observe(card)}
async function commonsMatchPhoto(match,card,info){const local=match.local||match.home_team||"",away=match.visitante||match.away_team||"";if(!local||!away)return;try{const q=encodeURIComponent('action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrlimit=4&gsrsearch='+local+' '+away+' football match&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=640');const response=await fetch('https://commons.wikimedia.org/w/api.php?'+q);if(!response.ok)return;const data=await response.json();const pages=Object.values(data.query?.pages||{});const valid=pages.map(p=>({page:p,image:p.imageinfo?.[0],meta:p.imageinfo?.[0]?.extmetadata||{}})).find(x=>{const lic=(x.meta.LicenseShortName?.value||'').toLowerCase();return x.image?.thumburl&&(/cc by|cc-by|cc0|public domain|pd-/.test(lic))});if(!valid)return;const img=document.createElement('img');img.className='match-photo';img.width=960;img.height=540;img.src=valid.image.thumburl;img.alt='Fotografía real de un encuentro de '+local+' y '+away;img.loading='lazy';img.decoding='async';const credit=document.createElement('small');credit.className='photo-credit';const artist=(valid.meta.Artist?.value||'Autor no indicado').replace(/<[^>]*>/g,'').trim();const license=valid.meta.LicenseShortName?.value||'Licencia libre';const link=document.createElement('a');link.href=valid.page.imageinfo[0].descriptionurl;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Ver fotografía, autor y licencia';credit.textContent=artist+' · '+license+' · ';credit.append(link);img.onerror=()=>{img.remove();credit.remove()};card.insertBefore(img,info);info.append(credit)}catch(e){console.warn('No se pudo recuperar una foto libre de Commons',e)}}const excludedUpcomingMatchStatuses=new Set(["FINISHED","FT","AET","PEN","CANCELLED","POSTPONED","ABANDONED","AWARDED","LIVE","1H","2H","HT","ET","INPLAY"]);
const matchKickoffDateFormatter=new Intl.DateTimeFormat("es-ES",{weekday:"short",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit",timeZone:"Europe/Madrid"});
function renderMatches(data,errorMessage=""){const root=document.getElementById("partidos-lista");const rawMatches=Array.isArray(data)?data:(data.partidos||data.matches||data.proximos_partidos||[]);const now=Date.now();const matches=rawMatches.filter(m=>{const kickoff=Date.parse(m.kickoff_utc||m.fecha||m.utcDate||m.date||m.kickoff||"");const status=String(m.estado||m.status||m.status_short||"").toUpperCase();return Number.isFinite(kickoff)&&kickoff>now&&!excludedUpcomingMatchStatuses.has(status)});root.replaceChildren();if(!matches.length){const e=document.createElement("div");e.className="empty";e.textContent=errorMessage||"No hay próximos partidos disponibles en este momento. El calendario se actualizará cuando se publiquen nuevos encuentros.";root.append(e);return}const fragment=document.createDocumentFragment();matches.slice(0,12).forEach(m=>{const card=document.createElement("article");card.className="card match-card";const photo=safeLink(m.imagen||m.foto||m.image);if(photo){const img=document.createElement("img");img.className="match-photo";img.width=960;img.height=540;img.src=photo;img.alt="Fotografía de "+(m.local||m.home_team||"")+" contra "+(m.visitante||m.away_team||"");img.loading="lazy";img.decoding="async";img.onerror=()=>img.remove();card.append(img)}const info=document.createElement("div");info.className="match-info";const teams=document.createElement("div");teams.className="match-teams";const home=document.createElement("div");home.className="match-team";const away=document.createElement("div");away.className="match-team";function team(node,name,crest){const src=safeLink(crest);if(src){const im=document.createElement("img");im.src=src;im.alt="";im.width=28;im.height=28;im.loading="lazy";im.decoding="async";im.referrerPolicy="no-referrer";im.onerror=()=>im.remove();node.append(im)}const label=document.createElement("span");label.textContent=name||"Por confirmar";node.append(label)}team(home,m.local||m.home_team,m.escudo_local||m.home_crest);team(away,m.visitante||m.away_team,m.escudo_visitante||m.away_crest);const vs=document.createElement("span");vs.className="match-vs";vs.textContent="VS";teams.append(home,vs,away);const meta=document.createElement("div");meta.className="match-meta";const rawKickoff=m.kickoff_utc||m.fecha||m.utcDate||m.date||m.kickoff;const kickoffDate=rawKickoff?new Date(rawKickoff):null;const readableKickoff=kickoffDate&&!Number.isNaN(kickoffDate.getTime())?matchKickoffDateFormatter.format(kickoffDate):"Fecha por confirmar";meta.textContent=[m.competicion||m.competition,readableKickoff].filter(Boolean).join(" · ");info.append(teams,meta);if(m.imagen_credito||m.imagen_licencia||m.imagen_fuente){const credit=document.createElement("small");credit.className="photo-credit";credit.textContent=[m.imagen_credito,m.imagen_licencia].filter(Boolean).join(" · ");const src=safeLink(m.imagen_fuente);if(src){const link=document.createElement("a");link.href=src;link.target="_blank";link.rel="noopener noreferrer";link.textContent="Ver fotografía y licencia";credit.append(" · ",link)}info.append(credit)}card.append(info);fragment.append(card);if(!photo)observeMatchPhoto(m,card,info)});root.append(fragment)}async function loadMatches(){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);try{const r=await fetch("./datos_proximos.json",{cache:"no-cache",signal:controller.signal});if(!r.ok)throw Error("respuesta HTTP "+r.status);const data=await r.json();renderMatches(data)}catch(e){console.warn("No se pudo cargar el calendario de próximos partidos:",e);renderMatches([],"No se ha podido cargar el calendario de partidos. Inténtalo de nuevo más tarde.")}finally{clearTimeout(timer)}}function renderMainNews(items){
 const root=document.getElementById("noticias");if(!root)return;
 document.querySelectorAll(".news-more").forEach(button=>button.remove());
 const pageSize=12;let visible=0;
 const appendNext=()=>{const fragment=document.createDocumentFragment();const end=Math.min(items.length,visible+pageSize);for(let i=visible;i<end;i++)fragment.append(card(items[i]));root.append(fragment);visible=end;if(visible>=items.length)more.remove()};
 root.replaceChildren();
 const more=document.createElement("button");more.type="button";more.className="news-more";more.textContent="CARGAR MÁS NOTICIAS";more.addEventListener("click",appendNext);
 appendNext();if(visible<items.length)root.after(more);
}
let lastNewsSignature="";
let newsLoadController=null;
async function load(){
 if(newsLoadController)newsLoadController.abort();
 const controller=new AbortController();
 newsLoadController=controller;
 const timer=setTimeout(()=>controller.abort(),12000);
 statusBox.textContent="Conectando con las noticias…";
 try{
  const [r,rf]=await Promise.all([fetch("./noticias.json",{cache:"no-cache",signal:controller.signal}).catch(()=>null),fetch("./datos_fichajes.json",{cache:"no-cache",signal:controller.signal}).catch(()=>null)]);
  let d=null,newsFromCache=false;
  if(r&&r.ok){d=await r.json();const cacheSnapshot=d;const saveNewsCache=()=>{try{localStorage.setItem("pc_news_cache_v1",JSON.stringify({savedAt:Date.now(),data:cacheSnapshot}));}catch{}};if("requestIdleCallback" in window)requestIdleCallback(saveNewsCache,{timeout:3000});else setTimeout(saveNewsCache,1800);}
  else{
   try{const cached=JSON.parse(localStorage.getItem("pc_news_cache_v1")||"null");if(cached&&cached.data&&Date.now()-cached.savedAt<7*24*60*60*1000){d=cached.data;newsFromCache=true;}}catch{}
   if(!d)throw Error("RSS sin conexión y sin respaldo local válido");
  }
  const ahora=Date.now(),antiguedadMaxima=30*24*60*60*1000;
  let fichajes=[],fichajesMeta=null;
  try{if(rf&&rf.ok){const df=await rf.json();fichajes=Array.isArray(df)?df:(df.noticias||[]);if(!Array.isArray(df))fichajesMeta=df;}}catch{}
  const signature=[d.ultima_actualizacion||"",Array.isArray(d)?d.length:(d.noticias||[]).length,fichajesMeta?.ultima_actualizacion||"",fichajes.length].join("|");
  if(signature===lastNewsSignature&&window.__pelotaNoticias?.length)return;
  const origen=[...fichajes,...(Array.isArray(d)?d:(d.noticias||[]))];
  /* Fabrizio Romano caduca a las 48 h como el resto de noticias (2026-12-21: 11 de 24 posts de datos_fichajes.json pasaban de 48 h y seguían en portada por el margen de 30 días); el histórico se conserva en el JSON, solo deja de pintarse. */
  const all=origen.filter(n=>{const fecha=Date.parse(n.fecha||"");const esFabrizio=n.tipo_contenido==="actualidad_romano"||/fabrizio\s+romano/i.test(String(n.medio||""));const limite=esFabrizio?48*60*60*1000:antiguedadMaxima;return Number.isFinite(fecha)&&fecha<=ahora&&ahora-fecha<=limite});
  if(!all.length)throw Error("Sin noticias");
  all.sort((a,b)=>(Date.parse(b.fecha)||0)-(Date.parse(a.fecha)||0));
  const edadNoticiasMin=d.ultima_actualizacion?Math.max(0,Math.round((ahora-Date.parse(d.ultima_actualizacion))/60000)):null;
  statusBox.textContent=(newsFromCache?"⚠ Noticias guardadas · puede que no estén actualizadas · ":"Actualizado automáticamente · ")+(d.ultima_actualizacion?new Date(d.ultima_actualizacion).toLocaleString("es-ES",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",timeZone:"Europe/Madrid"})+" (hora peninsular)":"última actualización")+(edadNoticiasMin!==null&&edadNoticiasMin>45?" · ⚠ sin actualizar desde hace "+(edadNoticiasMin>=120?Math.round(edadNoticiasMin/60)+" h":edadNoticiasMin+" min")+": puede no estar al día":" · fuentes revisadas cada 15 minutos");

  const editorial=all.map((n,index)=>({n,index,score:editorialScore(n)+favoriteNewsScore(n)*7})).filter(item=>safeLink(item.n.imagen)&&safeLink(item.n.enlace)&&String(item.n.titulo||"").trim()).sort((a,b)=>b.score-a.score||a.index-b.index).filter((item,index,items)=>items.findIndex(other=>(other.n.enlace||other.n.titulo)===(item.n.enlace||item.n.titulo))===index).slice(0,4).map(item=>item.n);
  renderEditorial(editorial);
  const usados=new Set(editorial.map(n=>n.enlace||n.titulo));
  const tomarUnicos=(lista,limite)=>{const salida=[];for(const n of lista){if(salida.length>=limite)break;const key=n.enlace||n.titulo;if(!key||usados.has(key))continue;usados.add(key);salida.push(n)}return salida};
  const mercado=tomarUnicos(all.filter(n=>n.tipo_contenido==="mercado_fichajes"||n.competicion==="fichajes"),8);
  const porCompeticion=key=>tomarUnicos(all.filter(n=>(n.competicion||"").toLowerCase()===key),3);
  const champions=porCompeticion("champions"),premier=porCompeticion("premier"),laliga=porCompeticion("laliga");
  const seriea=porCompeticion("seriea"),bundesliga=porCompeticion("bundesliga"),ligue1=porCompeticion("ligue1"),europa=porCompeticion("europa-league");
  // El recolector clasifica la NBA como deporte «baloncesto» y competición
  // «nba» (nunca deporte «nba»): filtrar solo por deporte dejaba la sección
  // NBA siempre vacía. Baloncesto excluye NBA para no consumir sus huecos
  // en tomarUnicos antes de pintar la sección NBA.
  const esNBA=n=>(n.deporte||"").toLowerCase()==="nba"||(n.competicion||"").toLowerCase()==="nba";
  const esACB=n=>(n.competicion||"").toLowerCase()==="acb";
  const esEuroliga=n=>(n.competicion||"").toLowerCase()==="euroliga";
  const esBaloncesto=n=>!esNBA(n)&&!esACB(n)&&!esEuroliga(n)&&((n.deporte||"").toLowerCase()==="baloncesto"||(n.competicion||"").toLowerCase()==="baloncesto");
  const euroliga=tomarUnicos(all.filter(esEuroliga),6);
  const acb=tomarUnicos(all.filter(esACB),6);
  const nba=tomarUnicos(all.filter(esNBA),6);
  // «Más baloncesto» se rellena con el resto de NBA/ACB/Euroliga
  // tras pintar sus apartados: excluyéndolas quedaba siempre
  // vacío y oculto (baloncesto genérico 0/100 el 2026-12-19),
  // aunque ACB traía 12 noticias y solo se enseñaban 6.
  const basket=tomarUnicos(all.filter(n=>esBaloncesto(n)||esNBA(n)||esACB(n)||esEuroliga(n)),6);
  const deportes=tomarUnicos(all.filter(n=>(n.deporte||"").toLowerCase()==="deportes"||["formula1","tenis","ciclismo","motor","futbol-americano","cricket","golf","rugby","hipica","hockey","boxeo"].includes((n.deporte||"").toLowerCase())),6);
  const football=tomarUnicos(all.filter(n=>(n.deporte||"").toLowerCase()==="futbol"),6);

  const mercadoHead=document.querySelector("#mercado .sectionhead h2");
  const mercadoIntro=document.querySelector("#mercado > .muted");
  const hayFabrizio=mercado.some(n=>/fabrizio romano/i.test(n.medio||""));
  if(mercadoHead)mercadoHead.textContent=hayFabrizio?"🚨 Mercado de fichajes · Fabrizio Romano":"🚨 Mercado de fichajes";
  if(mercadoIntro){let introMercado=hayFabrizio?"Publicaciones recientes de Fabrizio Romano y actualidad del mercado. Los rumores se identifican como información pendiente de confirmación y enlazan a la fuente original.":"Movimientos y actualidad del mercado de fichajes. Los rumores se identifican como información pendiente de confirmación y enlazan a la fuente original.";if(hayFabrizio&&fichajesMeta){const fmtFab=ts=>new Date(ts).toLocaleString("es-ES",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",timeZone:"Europe/Madrid"});const revisado=Date.parse(fichajesMeta.ultima_actualizacion||"");const ultimoPost=Math.max(...fichajes.filter(n=>/fabrizio romano/i.test(n.medio||"")).map(n=>Date.parse(n.fecha||"")||0));if(ultimoPost>0)introMercado+=" Último post de Fabrizio: "+fmtFab(ultimoPost)+" (hora peninsular).";if(Number.isFinite(revisado))introMercado+=" Revisado: "+fmtFab(revisado)+"."+(ahora-revisado>12*3600*1000?" ⚠ Lleva más de 12 h sin revisarse: puede faltar algún post.":"");}mercadoIntro.textContent=introMercado;}

  document.getElementById("destacada").replaceChildren();
  renderMainNews(personalizeNews(all.filter(n=>!usados.has(n.enlace||n.titulo))));
  paintWhenVisible("noticias-mercado",()=>personalizeNews(mercado),8);
  paintWhenVisible("noticias-futbol",()=>personalizeNews(football),6);
  paintWhenVisible("noticias-basket",()=>personalizeNews(basket),6);
  paintWhenVisible("noticias-euroliga",()=>personalizeNews(euroliga),6);
  paintWhenVisible("noticias-acb",()=>personalizeNews(acb),6);
  paintWhenVisible("noticias-nba",()=>personalizeNews(nba),6);
  paintWhenVisible("noticias-deportes",()=>personalizeNews(deportes),6);
  paintWhenVisible("noticias-champions",()=>personalizeNews(champions),3);
  paintWhenVisible("noticias-premier",()=>personalizeNews(premier),3);
  paintWhenVisible("noticias-laliga",()=>personalizeNews(laliga),3);
  paintWhenVisible("noticias-seriea",()=>personalizeNews(seriea),3);
  paintWhenVisible("noticias-bundesliga",()=>personalizeNews(bundesliga),3);
  paintWhenVisible("noticias-ligue1",()=>personalizeNews(ligue1),3);
  paintWhenVisible("noticias-europa",()=>personalizeNews(europa),3);
  window.__pelotaNoticias=all;
  lastNewsSignature=signature;
  renderFavoriteTeamOnHome();
 }catch(e){
  statusBox.replaceChildren();
  const message=document.createElement("span");
  message.textContent=e.name==="AbortError"?"La conexión está tardando demasiado.":"No se han podido cargar las noticias. Comprueba tu conexión.";
  const retry=document.createElement("button");
  retry.type="button";retry.className="news-retry";retry.textContent="Reintentar";
  retry.addEventListener("click",()=>load());
  statusBox.append(message,retry);
  console.warn("Noticias no disponibles y sin caché válida",e);
 }finally{
  clearTimeout(timer);
  if(newsLoadController===controller)newsLoadController=null;
 }
}


const GLOBAL_SEARCH_URL="https://dhqyayfjthubyauxfndv.supabase.co";
const GLOBAL_SEARCH_KEY="sb_publishable_s1ArZIg0iegOt8P9fMtosQ_6mXC48ls";
let globalSearchTimer=null,globalSearchSequence=0,globalSearchController=null;
const globalNewsSearchCache=new WeakMap();
function getGlobalNewsSearchFields(n){let cached=globalNewsSearchCache.get(n);if(cached)return cached;cached={title:normalizeTeamText(n.titulo||""),body:normalizeTeamText([n.resumen_propio,n.medio,n.competicion].filter(Boolean).join(" "))};globalNewsSearchCache.set(n,cached);return cached}
function globalSearchNode(tag,className,text){
 const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;
}
function globalSearchGroup(root,title,items,kind){
 if(!items.length)return;
 const group=globalSearchNode("section","global-result-group");
 group.dataset.kind=kind.toLocaleLowerCase("es");
 group.append(globalSearchNode("h3","",title));
 const list=globalSearchNode("div","global-result-list");
 items.forEach(item=>{
  const row=globalSearchNode("article","global-result");
  const mark=globalSearchNode("span","global-result-mark",kind==="Noticias"?"N":kind==="Equipos"?"⚽":"★");
  const copy=globalSearchNode("div","global-result-copy");
  copy.append(globalSearchNode("strong","",item.title),globalSearchNode("small","",item.detail||""));
  row.append(mark,copy);
  if(item.href){const link=globalSearchNode("a","global-result-link","VER ↗");link.href=item.href;if(item.external){link.target="_blank";link.rel="noopener noreferrer"}row.append(link)}
  list.append(row);
 });
 group.append(list);root.append(group);
}
async function searchGlobalCatalog(query,signal){
 const headers={apikey:GLOBAL_SEARCH_KEY,Authorization:"Bearer "+GLOBAL_SEARCH_KEY};
 const term=query.replace(/[,*()_%]/g," ").trim().slice(0,60);
 const loose=normalizeTeamText(term).replace(/[aeiou]/g,"_").replace(/ /g,"*");
 /* La ñ también: «espana» debe encontrar «España» sin aflojar
    cualquier n (segunda condición solo si hay n). */
 const looseN=loose.includes("n")?loose.replace(/n/g,"_"):null;
 const teamOr=["name.ilike.*"+loose+"*","short_name.ilike.*"+loose+"*"];
 if(looseN)teamOr.push("name.ilike.*"+looseN+"*","short_name.ilike.*"+looseN+"*");
 const teamsParams=new URLSearchParams({select:"id,name,short_name,country_code",active:"eq.true",or:"("+teamOr.join(",")+")",limit:"24"});
 const playerOr=["name.ilike.*"+loose+"*"];if(looseN)playerOr.push("name.ilike.*"+looseN+"*");
 const playersParams=new URLSearchParams({select:"id,name,position,nationality,current_club_id",active:"eq.true",or:"("+playerOr.join(",")+")",limit:"24"});
 const [tr,pr]=await Promise.all([
  fetch(GLOBAL_SEARCH_URL+"/rest/v1/career_clubs?"+teamsParams,{headers,signal}),
  fetch(GLOBAL_SEARCH_URL+"/rest/v1/career_players?"+playersParams,{headers,signal})
 ]);
 if(!tr.ok||!pr.ok)throw Error("Catálogo no disponible");
 const [rawTeams,rawPlayers]=await Promise.all([tr.json(),pr.json()]);
 const wanted=normalizeTeamText(term);
 const hits=(value)=>normalizeTeamText(value).includes(wanted);
 /* Orden útil: primero quien empieza por lo buscado y nombre más
    corto («Atlético Madrid» antes que «Sevilla Atlético»). */
 const rank=(name)=>[normalizeTeamText(name).startsWith(wanted)?0:1,String(name||"").length];
 const byRank=(a,b)=>rank(a.name)[0]-rank(b.name)[0]||rank(a.name)[1]-rank(b.name)[1];
 const teams=(Array.isArray(rawTeams)?rawTeams:[]).filter(t=>hits(t.name)||hits(t.short_name)).sort(byRank).slice(0,8);
 const players=(Array.isArray(rawPlayers)?rawPlayers:[]).filter(p=>hits(p.name)).sort(byRank).slice(0,8);
 return {teams,players};
}
async function runGlobalSearch(){
 const input=document.getElementById("busqueda-global-input"),status=document.getElementById("busqueda-global-status"),root=document.getElementById("busqueda-global-results");
 if(!input||!status||!root)return;
 const query=input.value.trim(),sequence=++globalSearchSequence;root.replaceChildren();
 if(globalSearchController)globalSearchController.abort();
 globalSearchController=new AbortController();
 const signal=globalSearchController.signal;
 if(query.length<2){status.textContent="Escribe al menos dos letras para empezar.";return}
 const normalized=normalizeTeamText(query);
 if(normalized.length<2){status.textContent="Introduce un nombre válido para buscar.";return}
 status.textContent="Buscando noticias, equipos y jugadores…";
 try{
  const tokens=normalized.split(" ").filter(Boolean),newsSource=window.__pelotaNoticias||[];
  const [catalog,news]=await Promise.all([
   searchGlobalCatalog(query,signal),
   Promise.resolve(newsSource.map(n=>{const {title,body}=getGlobalNewsSearchFields(n);const combined=title+" "+body;const hits=tokens.filter(token=>combined.includes(token)).length;const score=(tokens.length&&tokens.every(token=>title.includes(token))?8:0)+tokens.reduce((sum,token)=>sum+(title.includes(token)?3:body.includes(token)?1:0),0);return {n,hits,score}}).filter(x=>x.hits>0).sort((a,b)=>b.score-a.score||(Date.parse(b.n.fecha)||0)-(Date.parse(a.n.fecha)||0)).slice(0,8).map(({n})=>({title:n.titulo||"Noticia deportiva",detail:[n.medio,n.competicion,n.fecha?new Date(n.fecha).toLocaleDateString("es-ES"):""].filter(Boolean).join(" · "),href:safeLink(n.enlace),external:true})))
  ]);
  if(sequence!==globalSearchSequence)return;
  const teamItems=catalog.teams.map(t=>({title:t.name,detail:[t.short_name,t.country_code].filter(Boolean).join(" · "),href:"./equipos.html?buscar="+encodeURIComponent(t.name)}));
  const playerItems=catalog.players.map(p=>({title:p.name,detail:[p.position,p.nationality].filter(Boolean).join(" · "),href:"./jugador.html?id="+encodeURIComponent(p.id)}));
  globalSearchGroup(root,"Noticias",news,"Noticias");
  globalSearchGroup(root,"Equipos",teamItems,"Equipos");
  globalSearchGroup(root,"Jugadores",playerItems,"Jugadores");
  const total=news.length+teamItems.length+playerItems.length;
  status.textContent=total?total+" resultados · "+news.length+" noticias, "+teamItems.length+" equipos y "+playerItems.length+" jugadores.":"No encontramos coincidencias. Prueba con otro nombre o revisa la categoría seleccionada.";
  applyGlobalSearchFilter(document.querySelector(".global-search-filter.active")?.dataset.searchFilter||"todos");
 }catch(error){
  if(sequence!==globalSearchSequence)return;
  status.textContent="No se ha podido completar la búsqueda ahora mismo.";
  console.warn("Buscador global:",error);
 }
}
const globalSearchInput=document.getElementById("busqueda-global-input");
if(globalSearchInput)globalSearchInput.addEventListener("input",()=>{
 clearTimeout(globalSearchTimer);globalSearchSequence++;if(globalSearchController)globalSearchController.abort();globalSearchTimer=setTimeout(runGlobalSearch,280);
});
function applyGlobalSearchFilter(filter){
 document.querySelectorAll("#busqueda-global-results .global-result-group").forEach(group=>{group.hidden=filter!=="todos"&&group.dataset.kind!==filter});
 document.querySelectorAll(".global-search-filter").forEach(button=>{const active=button.dataset.searchFilter===filter;button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active))});
}
document.querySelectorAll(".global-search-filter").forEach(button=>button.addEventListener("click",()=>applyGlobalSearchFilter(button.dataset.searchFilter)));

const globalSearchClear=document.getElementById("busqueda-global-clear");
if(globalSearchClear)globalSearchClear.addEventListener("click",()=>{
 const input=document.getElementById("busqueda-global-input");input.value="";globalSearchSequence++;clearTimeout(globalSearchTimer);if(globalSearchController)globalSearchController.abort();
 document.getElementById("busqueda-global-results").replaceChildren();
 document.getElementById("busqueda-global-status").textContent="Escribe al menos dos letras para empezar.";input.focus();
});

const FAVORITE_TEAM_KEY="pelota-caliente-favorite-team";
const FAVORITE_TEAMS_KEY="pelota-caliente-favorite-teams";
const FAVORITE_TEAM_SUPABASE_URL="https://dhqyayfjthubyauxfndv.supabase.co";
const FAVORITE_TEAM_SUPABASE_KEY="sb_publishable_s1ArZIg0iegOt8P9fMtosQ_6mXC48ls";
let favoriteTeamsOnHome=[];
let favoriteTeamAliasCache=[];
const favoriteNewsTextCache=new WeakMap();
let favoriteNewsScoreCache=new WeakMap();
function favoriteNewsSearchText(n){let cached=favoriteNewsTextCache.get(n);if(cached!==undefined)return cached;cached=normalizeTeamText([n.titulo,n.resumen_propio,n.competicion].filter(Boolean).join(" "));favoriteNewsTextCache.set(n,cached);return cached}
function refreshFavoriteTeamAliasCache(){favoriteTeamAliasCache=favoriteTeamsOnHome.map(team=>teamAliases(team)).filter(aliases=>aliases.length);favoriteNewsScoreCache=new WeakMap()}
function normalizeTeamText(value){return (value||"").normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLocaleLowerCase("es").replace(/[^a-z0-9]+/g," ").trim()}
function teamAliases(team){
 const raw=[team.name,team.short_name].filter(Boolean),aliases=[];
 raw.forEach(value=>{const normalized=normalizeTeamText(value);if(normalized.length>=4)aliases.push(normalized);const simplified=normalized.replace(/\\b(cf|fc|sc|ac|sd|ud|cd|sad|club|de futbol|futbol club|football club)\\b/g," ").replace(/\\s+/g," ").trim();if(simplified.length>=4)aliases.push(simplified)});
 return [...new Set(aliases)];
}
function renderFavoriteTeamOnHome(){
 const crestHost=document.getElementById("account-favorite-crests");
 /* En portada los escudos viven dentro del botón de perfil (no puede
    anidar enlaces): llevan data-ficha y el clic se intercepta abajo
    para ir a la ficha en vez de abrir el perfil. */
 if(crestHost){crestHost.replaceChildren();favoriteTeamsOnHome.slice(0,5).forEach(team=>{if(!team.logo_url||!team.id)return;const img=document.createElement("img");img.src=team.logo_url;img.alt="Escudo de "+team.name;img.title="Ver la ficha de "+team.name;img.dataset.ficha=team.id;img.loading="lazy";img.decoding="async";img.onerror=()=>img.remove();crestHost.append(img)})}
 const fichaHost=document.getElementById("favorite-team-crests");
 if(fichaHost){fichaHost.replaceChildren();favoriteTeamsOnHome.slice(0,5).forEach(team=>{if(!team.id)return;const a=document.createElement("a");a.className="favorite-team-crest";a.href="./equipo.html?id="+encodeURIComponent(team.id);a.setAttribute("aria-label","Ver la ficha de "+team.name);if(team.logo_url){const img=document.createElement("img");img.src=team.logo_url;img.alt="";img.loading="lazy";img.decoding="async";img.onerror=()=>img.remove();a.append(img)}const copy=document.createElement("span");copy.textContent=team.name;const small=document.createElement("small");small.textContent="VER FICHA · ESTADÍSTICAS Y PRÓXIMOS PARTIDOS";copy.append(small);a.append(copy);fichaHost.append(a)})}
 const title=document.getElementById("favorite-team-title"),status=document.getElementById("favorite-team-status"),root=document.getElementById("favorite-team-news");
 if(!title||!status||!root)return;root.replaceChildren();
 if(!favoriteTeamsOnHome.length){title.textContent="Tus equipos favoritos, en primer plano";status.textContent="Elige varios clubes para reunir aquí sus noticias.";const empty=document.createElement("div");empty.className="favorite-team-empty";empty.textContent="Todavía no has seleccionado equipos. Puedes elegir, por ejemplo, Real Madrid y Girona.";root.append(empty);return}
 title.textContent=favoriteTeamsOnHome.map(t=>t.name).join(" · ");
 status.textContent="Noticias recientes de todos tus equipos favoritos. Puedes seguir varios clubes a la vez.";
 const all=window.__pelotaNoticias||[];
 const related=all.filter(n=>{const text=favoriteNewsSearchText(n);return favoriteTeamAliasCache.some(aliases=>aliases.some(alias=>text.includes(alias)))}).slice(0,8);
 if(!related.length){const empty=document.createElement("div");empty.className="favorite-team-empty";empty.textContent="Todavía no hay noticias recientes que mencionen expresamente a tus clubes. La sección se actualizará cuando lleguen nuevas noticias.";root.append(empty);return}
 const fragment=document.createDocumentFragment();related.slice(0,6).forEach(n=>fragment.append(card(n)));root.append(fragment);
}
function favoriteNewsScore(n){
 const cached=favoriteNewsScoreCache.get(n);if(cached!==undefined)return cached;
 if(!favoriteTeamAliasCache.length)return 0;
 const text=favoriteNewsSearchText(n);
 let score=0;for(const aliases of favoriteTeamAliasCache)if(aliases.some(alias=>text.includes(alias)))score++;
 favoriteNewsScoreCache.set(n,score);return score;
}
function personalizeNews(items){
 return items.map((n,index)=>({n,index,score:favoriteNewsScore(n),date:Date.parse(n.fecha)||0})).sort((a,b)=>b.score-a.score||b.date-a.date||a.index-b.index).map(item=>item.n);
}
async function loadFavoriteTeamOnHome(){
 let ids=[],authenticated=false;
 try{
  if(accountClient){
   const {data:{session}}=await accountClient.auth.getSession();
   if(session?.user){
    authenticated=true;
    const {data:profile,error:profileError}=await accountClient.from("profiles").select("favorite_team_ids,favorite_team_id").eq("id",session.user.id).maybeSingle();
    if(profileError)throw profileError;
    ids=Array.isArray(profile?.favorite_team_ids)?profile.favorite_team_ids:[];
    if(!ids.length&&profile?.favorite_team_id)ids=[profile.favorite_team_id];
    /* La cuenta autenticada manda: un perfil vacío significa cero favoritos.
       Nunca mezclar los favoritos locales que podrían ser de otra sesión. */
    localStorage.setItem(FAVORITE_TEAMS_KEY,JSON.stringify(ids));
    if(ids.length)localStorage.setItem(FAVORITE_TEAM_KEY,ids[0]);
    else localStorage.removeItem(FAVORITE_TEAM_KEY);
   }
  }
  if(!authenticated){
   try{ids=JSON.parse(localStorage.getItem(FAVORITE_TEAMS_KEY)||"[]")}catch{ids=[]}
   if(!Array.isArray(ids)||!ids.length){const legacy=localStorage.getItem(FAVORITE_TEAM_KEY);if(legacy)ids=[legacy]}
  }
  ids=[...new Set(ids.filter(x=>typeof x==="string"))];
  if(!ids.length){favoriteTeamsOnHome=[];refreshFavoriteTeamAliasCache();renderFavoriteTeamOnHome();return}
  const filter=ids.map(id=>'"'+id+'"').join(",");
  const url=FAVORITE_TEAM_SUPABASE_URL+"/rest/v1/career_clubs?id=in.("+encodeURIComponent(filter)+")&select=id,name,short_name,country_code,logo_url&active=eq.true&limit=20";
  const response=await fetch(url,{headers:{apikey:FAVORITE_TEAM_SUPABASE_KEY,Authorization:"Bearer "+FAVORITE_TEAM_SUPABASE_KEY}});
  if(!response.ok)throw new Error("No se pudieron consultar los equipos guardados.");
  favoriteTeamsOnHome=await response.json();refreshFavoriteTeamAliasCache();renderFavoriteTeamOnHome();
 }catch(error){const status=document.getElementById("favorite-team-status");if(status)status.textContent="No se han podido sincronizar tus equipos favoritos. Puedes volver a seleccionarlos.";console.warn("Equipos favoritos no disponibles en portada",error)}
}

const buscador=document.getElementById("buscador");
function buscarNoticias(){const q=buscador.value.trim().toLocaleLowerCase("es");const zona=document.getElementById("resultado-busqueda");zona.replaceChildren();if(!q){return}const halladas=(window.__pelotaNoticias||[]).filter(n=>(n.titulo+" "+(n.resumen_propio||"")+" "+n.medio+" "+n.competicion).toLocaleLowerCase("es").includes(q)).slice(0,12);if(!halladas.length){const p=document.createElement("p");p.className="empty";p.textContent="No encontramos noticias con esa búsqueda.";zona.append(p);return}halladas.forEach(n=>zona.append(card(n)));}
buscador.addEventListener("input",buscarNoticias);document.getElementById("limpiar-busqueda").addEventListener("click",()=>{buscador.value="";buscarNoticias();});

/* Registro, acceso y recuperación de cuenta */
const ACCOUNT_SUPABASE_URL="https://dhqyayfjthubyauxfndv.supabase.co";
const ACCOUNT_SUPABASE_KEY="sb_publishable_s1ArZIg0iegOt8P9fMtosQ_6mXC48ls";
let accountClient=null;
const accountBackdrop=document.getElementById("account-backdrop"),accountOpen=document.getElementById("account-open"),accountMessage=document.getElementById("account-message"),accountForm=document.getElementById("account-form");
let accountMode="signup",pendingConfirmationEmail="",accountSignedIn=false;
function accountNotice(message,type=""){accountMessage.textContent=message;accountMessage.className="account-message"+(type?" "+type:"")}
/* Supabase devuelve los errores de Auth en inglés («Invalid login
   credentials»…): se traducen a mensajes claros y accionables.
   Nunca se enseña el texto crudo del servidor. */
function accountErrorText(error){
 const msg=String(error?.message||error||"").toLowerCase();
 if(/email not confirmed|not confirmed/.test(msg))return "Tu correo aún no está confirmado. Abre el enlace que te enviamos (revisa Spam y Promociones) o pide otro con «Reenviar correo de confirmación».";
 if(/invalid login credentials|invalid credentials/.test(msg))return "Correo o contraseña incorrectos. Revisa que no haya espacios al copiar y, si no recuerdas la clave, usa «He olvidado mi contraseña».";
 if(/user already registered|already been registered|already exists/.test(msg))return "Ese correo ya tiene una cuenta. Inicia sesión o recupera tu contraseña si no la recuerdas.";
 if(/password should be|password.*at least|weak password/.test(msg))return "La contraseña es demasiado corta o débil: usa al menos 8 caracteres, mejor mezclando letras y números.";
 if(/unable to validate email|invalid email|email address.*invalid/.test(msg))return "Ese correo no parece válido. Revisa que esté bien escrito (ejemplo: tu@correo.com).";
 if(/rate limit|email rate|too many requests|over_email_send_rate_limit/.test(msg))return "El servicio de correo ha alcanzado su límite temporal. Espera unos minutos antes de volver a intentarlo.";
 if(/failed to fetch|network|load failed/.test(msg))return "Sin conexión con el servicio de cuentas. Comprueba tu red e inténtalo de nuevo.";
 if(/session|token|jwt|expired/.test(msg))return "Tu sesión ha caducado. Vuelve a iniciar sesión.";
 if(/signup.*disabled|signups not allowed/.test(msg))return "El registro está temporalmente cerrado. Inténtalo más tarde.";
 return "No se ha podido completar la solicitud. Inténtalo de nuevo en un momento.";
}
/* Reservados anti-suplantacion: misma lista que el perfil/Fantasy y el servidor; en portada faltaba el aviso y el registro caia a un nombre generico sin explicar por que. */
const RESERVED_USERNAMES=new Set(["admin","administrador","administracion","soporte","pelotacaliente","pelotacalientees","cuentaoficial","pelotacalienteoficial","oficial","moderador","moderacion","staff","sistema","root","aficionado","manager","jugador"]);
const isReservedUsername=name=>RESERVED_USERNAMES.has(String(name||"").toLowerCase().replace(/[._-]/g,""));
function accountSetMode(mode){accountMode=mode;accountSignedIn=false;const signup=mode==="signup",reset=mode==="reset";accountForm.hidden=false;document.getElementById("account-email-wrap").hidden=false;document.querySelector(".account-mode-switch").hidden=reset;document.getElementById("account-profile-editor").hidden=true;document.getElementById("account-submit").hidden=false;document.getElementById("account-title").textContent=signup?"Únete a Pelota Caliente":reset?"Recupera tu contraseña":"Qué bueno verte de nuevo";document.getElementById("account-description").textContent=signup?"Crea tu cuenta para formar parte de la comunidad y disfrutar de una experiencia más completa.":reset?"Te enviaremos un enlace para crear una contraseña nueva.":"Inicia sesión para continuar disfrutando de Pelota Caliente.";document.getElementById("account-name-wrap").hidden=!signup;document.getElementById("account-password-wrap").hidden=reset;document.getElementById("account-password").required=!reset;document.getElementById("account-password").autocomplete=signup?"new-password":"current-password";const pw=document.getElementById("account-password");pw.minLength=signup?8:0;pw.placeholder=signup?"Mínimo 8 caracteres":"Tu contraseña";document.getElementById("account-submit").textContent=signup?"CREAR MI CUENTA":reset?"ENVIAR ENLACE DE RECUPERACIÓN":"INICIAR SESIÓN";document.getElementById("account-mode").hidden=reset;document.querySelector(".account-mode-switch span").textContent=signup?"¿Ya tienes una cuenta?":"¿Aún no tienes cuenta?";document.getElementById("account-mode").textContent=signup?"INICIAR SESIÓN":"CREAR CUENTA";document.getElementById("account-reset").hidden=reset;document.getElementById("account-resend").hidden=!pendingConfirmationEmail;document.getElementById("account-logout").hidden=true;document.getElementById("account-profile-editor").hidden=true;accountNotice("")}
function accountShow(){accountBackdrop.classList.add("open");accountBackdrop.setAttribute("aria-hidden","false");if(accountSignedIn){document.getElementById("profile-username").focus();return}accountSetMode("signup");if(accountClient)accountClient.auth.getSession().then(({data})=>{if(data.session)accountSetSignedIn(data.session.user);else document.getElementById("account-name").focus()});else document.getElementById("account-name").focus()}
function accountHide(){accountBackdrop.classList.remove("open");accountBackdrop.setAttribute("aria-hidden","true")}

function accountSetSignedIn(user){const username=[user.user_metadata?.username,user.user_metadata?.display_name].find(n=>/^[A-Za-z0-9_.-]{3,24}$/.test(String(n||"").trim()))?.trim()||"Aficionado",avatar=user.user_metadata?.avatar_choice||"⚽";accountOpen.innerHTML='<span class="account-trigger-icon"></span><span class="account-user-meta"><span class="account-user-identity"><span class="account-user-name"></span><span class="account-favorite-crests" id="account-favorite-crests" aria-label="Escudos de tus equipos favoritos"></span></span><span class="account-user-points" id="account-user-points">0 PUNTOS</span></span>';accountOpen.querySelector(".account-trigger-icon").textContent=avatar;accountOpen.querySelector(".account-user-name").textContent=username;accountOpen.classList.add("signed-in");window.dispatchEvent(new Event("pelota:refresh-points"));renderFavoriteTeamOnHome();loadFavoriteTeamOnHome();accountOpen.title="Tu perfil · "+username;document.getElementById("account-title").textContent="Tu perfil";document.getElementById("account-description").textContent="Tu nombre público y avatar se muestran en Pelota Caliente. El correo solo se utiliza para gestionar el acceso.";accountSignedIn=true;accountForm.hidden=true;document.querySelector(".account-mode-switch").hidden=true;document.getElementById("account-name-wrap").hidden=true;document.getElementById("account-email-wrap").hidden=true;document.getElementById("account-password-wrap").hidden=true;document.getElementById("account-submit").hidden=true;document.getElementById("account-mode").hidden=true;document.getElementById("account-reset").hidden=true;document.getElementById("account-resend").hidden=true;document.getElementById("account-logout").hidden=false;document.getElementById("account-profile-editor").hidden=false;document.getElementById("profile-username").value=username;document.getElementById("profile-avatar").value=avatar;accountNotice("Sesión iniciada correctamente.","success")}
window.addEventListener("pelota:identidad",event=>{const id=event.detail;if(!id)return;const nameNode=accountOpen?.querySelector(".account-user-name"),avatarNode=accountOpen?.querySelector(".account-trigger-icon");if(nameNode)nameNode.textContent=id.username;if(avatarNode)avatarNode.textContent=id.avatar;if(accountOpen)accountOpen.title="Tu perfil · "+id.username;const pu=document.getElementById("profile-username"),pa=document.getElementById("profile-avatar");if(pu&&document.activeElement!==pu)pu.value=id.username;if(pa)pa.value=id.avatar;});
accountOpen?.addEventListener("click",event=>{const crest=event.target.closest?.("img[data-ficha]");if(crest){event.preventDefault();event.stopPropagation();location.href="./equipo.html?id="+encodeURIComponent(crest.dataset.ficha);return}accountShow()});document.getElementById("account-close")?.addEventListener("click",accountHide);accountBackdrop?.addEventListener("click",event=>{if(event.target===accountBackdrop)accountHide()});document.addEventListener("keydown",event=>{if(event.key==="Escape")accountHide()});
document.getElementById("account-mode").addEventListener("click",()=>accountSetMode(accountMode==="signup"?"signin":"signup"));document.getElementById("account-reset").addEventListener("click",()=>accountSetMode("reset"));
// Vista previa inmediata del nombre y avatar mientras se personaliza el perfil.
const profileUsernameInput=document.getElementById("profile-username"),profileAvatarSelect=document.getElementById("profile-avatar");
function previewAccountIdentity(){const name=profileUsernameInput?.value.trim()||"Aficionado",avatar=profileAvatarSelect?.value||"⚽",nameNode=accountOpen?.querySelector(".account-user-name"),avatarNode=accountOpen?.querySelector(".account-trigger-icon");if(nameNode)nameNode.textContent=name;if(avatarNode)avatarNode.textContent=avatar;if(accountOpen)accountOpen.title="Tu perfil · "+name}
profileUsernameInput?.addEventListener("input",previewAccountIdentity);
profileAvatarSelect?.addEventListener("change",previewAccountIdentity);
document.getElementById("account-profile-save")?.addEventListener("click",async()=>{if(!accountClient)return;const display_name=document.getElementById("profile-username").value.trim(),avatar_choice=document.getElementById("profile-avatar").value,button=document.getElementById("account-profile-save");if(!/^[A-Za-z0-9_.-]{3,24}$/.test(display_name)){accountNotice("Nombre de usuario no válido: 3 a 24 caracteres, letras, números, punto, guion o guion bajo, sin espacios.","error");return;}button.disabled=true;button.textContent="GUARDANDO…";try{if(!window.PcCuenta)throw new Error("El servicio de cuentas aún se está cargando. Espera un momento y reinténtalo.");await window.PcCuenta.setProfile(display_name,avatar_choice);const {data:{user}}=await accountClient.auth.getUser();if(user)accountSetSignedIn(user);accountNotice("Perfil actualizado: tu nombre único y avatar ya se ven en juegos, chat y amigos.","success");}catch(error){accountNotice(error.message||"No se pudo guardar el perfil.","error")}finally{button.disabled=false;button.textContent="GUARDAR MI PERFIL";}});
accountForm?.addEventListener("submit",async event=>{event.preventDefault();if(!accountClient){accountNotice("No se ha podido cargar el servicio de cuentas. Recarga la página e inténtalo de nuevo.","error");return}const email=document.getElementById("account-email").value.trim(),password=document.getElementById("account-password").value,name=document.getElementById("account-name").value.trim(),submit=document.getElementById("account-submit");if(accountMode==="signup"&&!/^[A-Za-z0-9_.-]{3,24}$/.test(name)){accountNotice("Elige un nombre de usuario válido: 3 a 24 caracteres, letras, números, punto, guion o guion bajo, sin espacios.","error");return}if(accountMode==="signup"&&isReservedUsername(name)){accountNotice("Ese nombre de usuario está reservado para Pelota Caliente. Elige otro.","error");return}submit.disabled=true;submit.textContent="UN MOMENTO…";accountNotice("Estamos procesando tu solicitud…");try{if(accountMode==="signup"){const {data,error}=await accountClient.auth.signUp({email,password,options:{data:{username:name,display_name:name,avatar_choice:"⚽"},emailRedirectTo:window.location.origin+window.location.pathname}});if(error)throw error;if(data.session){accountSetSignedIn(data.user);accountHide();}else{pendingConfirmationEmail=email;document.getElementById("account-resend").hidden=false;accountNotice("¡Ya casi está! Hemos solicitado el correo de confirmación para "+email+". Revisa también Spam y Promociones. Cuando lo confirmes, vuelve aquí e inicia sesión.","success")}}else if(accountMode==="signin"){const {data,error}=await accountClient.auth.signInWithPassword({email,password});if(error)throw error;accountSetSignedIn(data.user);accountHide()}else{const {error}=await accountClient.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin+window.location.pathname});if(error)throw error;accountNotice("Si el correo está registrado, recibirás un enlace para cambiar la contraseña. Revisa también Spam y Promociones.","success")} }catch(error){if(/email not confirmed|not confirmed/i.test(error.message||"")){pendingConfirmationEmail=email;document.getElementById("account-resend").hidden=false}accountNotice(accountErrorText(error),"error")}finally{submit.disabled=false;submit.textContent=accountMode==="signup"?"CREAR MI CUENTA":accountMode==="reset"?"ENVIAR ENLACE DE RECUPERACIÓN":"INICIAR SESIÓN"}});
document.getElementById("account-resend").addEventListener("click",async()=>{if(!accountClient||!pendingConfirmationEmail)return;const button=document.getElementById("account-resend");button.disabled=true;try{const {error}=await accountClient.auth.resend({type:"signup",email:pendingConfirmationEmail,options:{emailRedirectTo:window.location.origin+window.location.pathname}});if(error)throw error;accountNotice("Hemos solicitado otro correo. Si no aparece, revisa Spam y espera antes de volver a solicitarlo.","success")}catch(error){accountNotice(accountErrorText(error),"error")}finally{button.disabled=false}});
document.getElementById("account-logout").addEventListener("click",async()=>{const {error}=await accountClient.auth.signOut();if(error){accountNotice(accountErrorText(error),"error");return}accountOpen.innerHTML='<span class="account-trigger-icon">👤</span><span class="account-trigger-label">ACCEDER / CREAR CUENTA</span>';accountOpen.classList.remove("signed-in");accountOpen.title="";accountSetMode("signup");accountNotice("Has cerrado sesión correctamente.","success")});
function connectAccountClient(){
 if(accountClient||!window.supabase?.createClient)return;
 accountClient=window.__pcSupabaseClient||(window.__pcSupabaseClient=window.supabase.createClient(ACCOUNT_SUPABASE_URL,ACCOUNT_SUPABASE_KEY));
 accountClient.auth.getSession().then(({data})=>{if(data.session)accountSetSignedIn(data.session.user)});
 const pcRestoreSession=()=>accountClient.auth.getSession().then(({data})=>{if(data.session)accountSetSignedIn(data.session.user)});
 window.addEventListener("pageshow",pcRestoreSession);
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)pcRestoreSession()});
 accountClient.auth.onAuthStateChange((_event,session)=>{if(session)accountSetSignedIn(session.user);else{accountSignedIn=false;accountOpen.innerHTML='<span class="account-trigger-icon">👤</span><span class="account-trigger-label">ACCEDER / CREAR CUENTA</span>';accountOpen.classList.remove("signed-in");if(accountBackdrop.classList.contains("open"))accountSetMode("signup");}});
}
accountOpen?.addEventListener("click",()=>{if(!accountClient)window.dispatchEvent(new Event("pelota:need-supabase"))});
window.addEventListener("pelota:supabase-ready",connectAccountClient);
if(window.supabase?.createClient)connectAccountClient();

load();loadFavoriteTeamOnHome();loadMatches();
window.setInterval(()=>{if(!document.hidden)load()},5*60*1000);
function connectLiveChat(){const s=accountClient,p=document.getElementById("live-chat-panel"),b=document.getElementById("live-chat-launcher"),l=document.getElementById("live-chat-messages"),f=document.getElementById("live-chat-form"),i=document.getElementById("live-chat-input"),n=document.getElementById("live-chat-note");if(!s||window.__pcLiveChatConnected)return;window.__pcLiveChatConnected=true;let ch,loaded=false,loadToken=0,loading=false;const ownIds=new Set(),pendingLive=[],deletedLive=new Set();function markOwn(a){if(a.querySelector('.live-chat-del'))return;const del=document.createElement('button');del.type='button';del.className='live-chat-del';del.textContent='🗑';del.title='Borrar tu mensaje';del.setAttribute('aria-label','Borrar tu mensaje');del.addEventListener('click',async()=>{if(del.dataset.confirm!=="1"){del.dataset.confirm="1";del.textContent="¿Borrar?";del.setAttribute("aria-label","Confirmar borrado de tu mensaje");n.textContent="Pulsa otra vez para borrar tu mensaje.";setTimeout(()=>{if(del.isConnected&&del.dataset.confirm==="1"){del.dataset.confirm="";del.textContent="🗑";del.setAttribute("aria-label","Borrar tu mensaje")}},4000);return}del.disabled=true;const {error}=await s.from('live_chat_messages').delete().eq('id',a.dataset.id);if(error){del.disabled=false;n.textContent='No se pudo borrar el mensaje.';return}a.remove();ownIds.delete(String(a.dataset.id));n.textContent='Mensaje borrado.'});a.prepend(del)}function add(m){if(deletedLive.has(String(m.id)))return;if(l.querySelector(".live-chat-empty"))l.replaceChildren();if(l.querySelector('[data-id="'+m.id+'"]'))return;const a=document.createElement("article");a.className="live-chat-msg";a.dataset.id=m.id;const avatar=document.createElement("span"),name=document.createElement("b"),time=document.createElement("time"),msg=document.createElement("p");avatar.className="live-chat-avatar";avatar.textContent=["⚽","🏀","🦁","🐺","🦅","🐉","👑","🔥"].includes(m.avatar_choice)?m.avatar_choice:"⚽";avatar.setAttribute("aria-hidden","true");name.textContent=m.display_name||"Aficionado";time.textContent=new Date(m.created_at).toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit"});msg.textContent=m.message;a.append(avatar,name,time,msg);if(ownIds.has(String(m.id)))markOwn(a);const stick=l.scrollHeight-l.scrollTop-l.clientHeight<80;l.append(a);if(stick||ownIds.has(String(m.id)))l.scrollTop=l.scrollHeight;while(l.children.length>70)l.firstElementChild.remove()}async function load(){const token=++loadToken;loading=true;const [{data,error},{data:{session}}]=await Promise.all([s.from("live_chat_public").select("id,display_name,message,created_at,avatar_choice").order("created_at",{ascending:false}).limit(50),s.auth.getSession()]);if(token!==loadToken)return;if(session?.user){const {data:mine}=await s.from("live_chat_messages").select("id").eq("user_id",session.user.id).order("created_at",{ascending:false}).limit(50);if(token!==loadToken)return;(mine||[]).forEach(r=>ownIds.add(String(r.id)))}l.replaceChildren();if(error){loading=false;const pend=pendingLive.splice(0);if(pend.length)pend.forEach(add);else l.textContent="No se ha podido cargar el chat.";n.textContent="No se ha podido cargar el historial del chat: se reintentará al recuperar la red.";return}(data||[]).reverse().forEach(add);if(!data?.length)l.innerHTML='<div class="live-chat-empty">¡Sé el primero en comentar!</div>';loaded=true;loading=false;pendingLive.splice(0).forEach(add)}function open(v){p.classList.toggle("open",v);p.setAttribute("aria-hidden",String(!v));b.setAttribute("aria-expanded",String(v));if(v){if(!loaded)load();if(!ch)ch=s.channel("pelota-caliente-chat").on("postgres_changes",{event:"INSERT",schema:"public",table:"live_chat_public"},x=>{if(loading)pendingLive.push(x.new);else add(x.new)}).on("postgres_changes",{event:"DELETE",schema:"public",table:"live_chat_public"},x=>{deletedLive.add(String(x.old.id));while(deletedLive.size>200)deletedLive.delete(deletedLive.values().next().value);const el=l.querySelector('[data-id="'+x.old.id+'"]');if(el)el.remove()}).subscribe(status=>{if(status==="CHANNEL_ERROR"||status==="TIMED_OUT"){s.removeChannel(ch);ch=null;n.textContent="Chat en directo sin conexión: se reintentará al recuperar la red."}});i.focus()}else if(document.activeElement&&p.contains(document.activeElement))b.focus()}b.addEventListener("click",()=>open(!p.classList.contains("open")));if(window.__pcChatPendingOpen){window.__pcChatPendingOpen=false;open(true)}document.getElementById("live-chat-close").addEventListener("click",()=>open(false));document.addEventListener("keydown",e=>{if(e.key==="Escape"&&p.classList.contains("open"))open(false)});/* Sin conexion al abrir o canal caido: al recuperar red o volver a
   la pestana se reintenta solo, sin cerrar y reabrir el panel. */
function chatRetry(){if(!p.classList.contains("open"))return;if(!loaded&&!loading)load();if(!ch)open(true);}
window.addEventListener("online",chatRetry);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)chatRetry();});
s.auth.onAuthStateChange(ev=>{if(ev==="SIGNED_IN"||ev==="SIGNED_OUT"){ownIds.clear();l.querySelectorAll(".live-chat-del").forEach(d=>d.remove());loaded=false;if(p.classList.contains("open"))load()}});let chatBusy=false;f.addEventListener("submit",async e=>{e.preventDefault();if(chatBusy)return;const message=i.value.trim();if(!message)return;chatBusy=true;const {data:{user}}=await s.auth.getUser();if(!user){chatBusy=false;n.textContent="Inicia sesión para escribir en el chat.";accountShow();return}const btn=f.querySelector("button");btn.disabled=true;const rawName=String(window.PcCuenta?.identity?.username||user.user_metadata?.username||"");const display_name=(/^[A-Za-z0-9_.-]{3,24}$/.test(rawName.trim())?rawName.trim():"Aficionado");const {data:inserted,error}=await s.from("live_chat_messages").insert({user_id:user.id,display_name,message}).select("id,display_name,message,created_at").single();if(!error&&inserted?.id){ownIds.add(String(inserted.id));add({...inserted,avatar_choice:window.PcCuenta?.identity?.avatar||"⚽"});const el=l.querySelector('[data-id="'+inserted.id+'"]');if(el)markOwn(el)}btn.disabled=false;chatBusy=false;if(error){const m=String(error.message||"").toLowerCase();n.textContent=/rate|too many|espera|flood|spam/.test(m)?"Vas muy rápido: espera unos segundos y reenvía.":/jwt|auth|session/.test(m)?"Tu sesión ha caducado: inicia sesión de nuevo.":"No se pudo enviar el mensaje. Comprueba tu conexión e inténtalo de nuevo.";return}i.value="";n.textContent="Mensaje enviado."})}
document.getElementById("live-chat-launcher")?.addEventListener("click",()=>{if(!accountClient){window.__pcChatPendingOpen=true;window.dispatchEvent(new Event("pelota:need-supabase"))}});
window.addEventListener("pelota:supabase-ready",connectLiveChat);if(accountClient)connectLiveChat();

// Centro de partidos: consulta por fecha, navegación diaria y agrupación por competición.
(()=>{
 const box=document.getElementById("live-scoreboard-status");
 const dayLabel=document.getElementById("live-day-label");
 const daySubtitle=document.getElementById("live-day-subtitle");
 const dayNav=document.querySelector(".live-day-nav");
 const base="https://dhqyayfjthubyauxfndv.supabase.co/functions/v1/live-scores";
 const key="sb_publishable_s1ArZIg0iegOt8P9fMtosQ_6mXC48ls";
 let liveProviderUnavailable=false,nextLiveRetryAt=0,requestToken=0,liveRequestController=null,hasRenderedScores=false,liveSoon=false,scoresTimer=null,liveRequestInFlight=false;
 const esc=s=>String(s??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
 const retryControl='<button type="button" class="live-score-retry" style="margin:12px 0;padding:9px 13px;border:1px solid var(--line);border-radius:8px;background:#ffffff10;color:inherit;font-weight:800">REINTENTAR MARCADORES</button>';
 const liveStates=["LIVE","1H","2H","HT","ET","PEN","PENS","INPLAY","IN_PLAY","PAUSED"];
 const statusLabel=s=>({LIVE:"EN JUEGO","1H":"EN JUEGO","2H":"EN JUEGO",INPLAY:"EN JUEGO",IN_PLAY:"EN JUEGO",PAUSED:"DESCANSO",HT:"DESCANSO",FT:"FINAL",FINISHED:"FINAL",AWARDED:"FINAL",POSTPONED:"APLAZADO",CANCELLED:"CANCELADO",AET:"FINAL · PRÓRROGA",PEN:"PENALTIS",PENS:"PENALTIS",NS:"PRÓXIMO",TIMED:"PRÓXIMO",SCHEDULED:"PRÓXIMO",POSTP:"APLAZADO",CANC:"CANCELADO"}[String(s||"").toUpperCase()]||String(s||"POR CONFIRMAR"));
 const dateKey=date=>new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Madrid",year:"numeric",month:"2-digit",day:"2-digit"}).format(date);
 let selectedDate=dateKey(new Date());
 function shiftDate(key,amount){const [y,m,d]=key.split("-").map(Number);return new Date(Date.UTC(y,m-1,d+amount)).toISOString().slice(0,10)}
 function dateObject(key){return new Date(key+"T12:00:00Z")}
 function updateDayNav(){
  if(!dayLabel||!daySubtitle)return;
  const d=dateObject(selectedDate),today=dateKey(new Date()),tomorrow=shiftDate(today,1),yesterday=shiftDate(today,-1);
  const title=d.toLocaleDateString("es-ES",{weekday:"long",day:"numeric",month:"long",timeZone:"UTC"});
  dayLabel.textContent=selectedDate===today?"PARTIDOS DE HOY":selectedDate===tomorrow?"PARTIDOS DE MAÑANA":selectedDate===yesterday?"PARTIDOS DE AYER":"PARTIDOS DEL DÍA";
  daySubtitle.textContent=title.charAt(0).toUpperCase()+title.slice(1);
 }
 function matchDate(m){
  const raw=m.kickoff_utc||m.fecha||m.utcDate||m.date||m.fixture?.date||m.timestamp;
  if(!raw)return "";
  const d=typeof raw==="number"?new Date(raw*1000):new Date(raw);
  return Number.isNaN(d.getTime())?"":dateKey(d);
 }
 function matchTime(m){
  const raw=m.kickoff_utc||m.fecha||m.utcDate||m.date||m.fixture?.date||m.timestamp;
  if(!raw)return "Hora por confirmar";
  const d=typeof raw==="number"?new Date(raw*1000):new Date(raw);
  return Number.isNaN(d.getTime())?"Hora por confirmar":d.toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit",timeZone:"Europe/Madrid"});
 }
 function isStaleLive(m){const t=Date.parse(m.kickoff_utc||m.fecha||m.utcDate||m.date||m.fixture?.date||"");return liveStates.includes(String(m.status||m.status_short||m.estado||"").toUpperCase())&&Number.isFinite(t)&&t<Date.now()-165*60*1000}
 function isLive(m){return liveStates.includes(String(m.status||m.status_short||m.estado||"").toUpperCase())&&!isStaleLive(m)}
 function competitionName(m){return m.league_name||m.competition?.name||m.competition||m.league?.name||m.competicion||"OTRAS COMPETICIONES"}
 function teamInfo(m,side){
  const isHome=side==="home",raw=isHome?(m.home_team||m.homeTeam||m.home):(m.away_team||m.awayTeam||m.away);
  const name=typeof raw==="string"?raw:(raw?.name||raw?.shortName||raw?.team?.name||"Equipo por confirmar");
  const logo=(isHome?(m.home_logo||m.home_crest||m.escudo_local):(m.away_logo||m.away_crest||m.escudo_visitante))||raw?.logo||raw?.crest||raw?.team?.crest||"";
  return {name,logo};
 }
 function fixtureCard(m,allowEvents=true){
  const home=teamInfo(m,"home"),away=teamInfo(m,"away");
  const hs=m.home_score??m.goals?.home??m.score?.fullTime?.home??m.goles_local;
  const as=m.away_score??m.goals?.away??m.score?.fullTime?.away??m.goles_visitante;
  const status=m.status||m.status_short||m.estado||"";
  const minute=m.minute||m.elapsed||m.status?.elapsed||"";
  const id=m.id||m.fixture_id;
  const live=isLive(m),played=hs!==null&&hs!==undefined&&as!==null&&as!==undefined;
  const score=played?esc(hs)+" - "+esc(as):"VS";
  const logos=(team)=>team.logo?'<img src="'+esc(team.logo)+'" alt="" loading="lazy" decoding="async">':"";
  const eventButton=allowEvents&&id?'<button type="button" class="live-match-events" data-fixture="'+esc(id)+'" style="margin-top:10px;padding:7px 10px;border:1px solid var(--line);border-radius:8px;background:#ffffff08;color:inherit;font-size:9px">VER ACONTECIMIENTOS</button><div class="live-match-timeline" id="live-events-'+esc(id)+'" hidden></div>':"";
  const detail=isStaleLive(m)?"SIN ACTUALIZAR":live&&minute?esc(minute)+"′ · EN JUEGO":statusLabel(status);
  return '<article class="live-match-card'+(live?' is-live':'')+'" style="padding:13px;margin:9px 0;border:1px solid var(--line);border-radius:12px;background:#ffffff06"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:10px;color:#ffbf47"><span class="live-state">'+esc(detail)+'</span><span style="font-size:9px;color:var(--muted)">'+(live?'● EN DIRECTO':esc(matchTime(m)))+'</span></div><div style="display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:8px;margin-top:12px;text-align:center"><div class="live-team">'+logos(home)+'<span>'+esc(home.name)+'</span></div><strong class="live-score-value">'+score+'</strong><div class="live-team">'+logos(away)+'<span>'+esc(away.name)+'</span></div></div>'+eventButton+'</article>';
 }
 function renderMatches(matches,allowEvents=true,sourceNote=""){
  const filtered=matches.filter(m=>matchDate(m)===selectedDate);
  const groups=new Map();
  filtered.forEach(m=>{const name=competitionName(m);if(!groups.has(name))groups.set(name,[]);groups.get(name).push(m)});
  const orderedGroups=[...groups.entries()].sort((a,b)=>a[0].localeCompare(b[0],"es"));
  orderedGroups.forEach(([,items])=>items.sort((a,b)=>{
   if(isLive(a)!==isLive(b))return isLive(a)?-1:1;
   const da=new Date(a.fecha||a.utcDate||a.date||0).getTime()||0,db=new Date(b.fecha||b.utcDate||b.date||0).getTime()||0;
   return da-db;
  }));
  if(!orderedGroups.length){
   const label=dateObject(selectedDate).toLocaleDateString("es-ES",{weekday:"long",day:"numeric",month:"long",timeZone:"UTC"});
   box.innerHTML='<div class="live-score-empty">No hay partidos disponibles para el '+esc(label)+'.<br><span style="font-size:10px">Prueba con otro día usando las flechas.</span></div>'+sourceNote;
   return;
  }
  box.innerHTML=orderedGroups.map(([name,items])=>'<section class="live-competition-group"><div class="live-competition-heading"><strong>'+esc(name)+'</strong><small>'+items.length+' '+(items.length===1?'PARTIDO':'PARTIDOS')+'</small></div>'+items.map(m=>fixtureCard(m,allowEvents)).join("")+'</section>').join("")+sourceNote;
 }
 async function showScheduleFallback(message,token){
  const fallbackController=new AbortController(),fallbackTimer=setTimeout(()=>fallbackController.abort(),10000);
  try{
   const response=await fetch("./datos_proximos.json",{cache:"no-store",signal:fallbackController.signal});
   if(!response.ok)throw new Error("No se pudo cargar la programación.");
   const data=await response.json(),matches=Array.isArray(data.partidos)?data.partidos:[];
   if(token!==requestToken)return;
   const stamp=data.ultima_actualizacion?new Date(data.ultima_actualizacion).toLocaleString("es-ES",{dateStyle:"short",timeStyle:"short",timeZone:"Europe/Madrid"}):"fecha desconocida";
   renderMatches(matches,false,'<p style="font-size:10px;color:#cbd5e1;margin-top:12px">Programación de respaldo · '+esc(data.proveedor||"Football-Data.org")+' · actualizada '+esc(stamp)+'. Los marcadores en directo están temporalmente no disponibles. '+esc(message||"")+'</p>'+retryControl);
  }catch(error){
   if(token!==requestToken)return;
   box.innerHTML='<div class="live-score-empty">Los marcadores no están disponibles temporalmente para este día.</div>'+retryControl;
  }finally{clearTimeout(fallbackTimer)}
 }
 async function loadScores(force=false){
  if(!box||liveProviderUnavailable||(!force&&(liveRequestInFlight||Date.now()<nextLiveRetryAt)))return;
  const token=++requestToken,requestedDate=selectedDate;
  if(liveRequestController)liveRequestController.abort();
  liveRequestInFlight=true;
  liveRequestController=new AbortController();
  const signal=liveRequestController.signal;
  const requestTimer=setTimeout(()=>{if(token===requestToken)liveRequestController?.abort()},12000);
  updateDayNav();
  if(force||!hasRenderedScores)box.innerHTML='<div class="live-score-empty">Cargando partidos del día…</div>';
  try{
   const response=await fetch(base+"?date="+encodeURIComponent(requestedDate)+"&t="+Date.now(),{headers:{apikey:key,Accept:"application/json"},cache:"no-store",signal});
   const data=await response.json().catch(()=>({}));
   if(token!==requestToken)return;
   if(!response.ok){
    if(data.configured===false)liveProviderUnavailable=true;
    nextLiveRetryAt=Date.now()+15*1000;
    if(!hasRenderedScores)await showScheduleFallback(data.error||"",token);scheduleScores(15000);return;
   }
   nextLiveRetryAt=0;
   const matches=Array.isArray(data.fixtures)?data.fixtures:Array.isArray(data.data)?data.data:[];
   const stamp=data.fetched_at?new Date(data.fetched_at).toLocaleString("es-ES",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",timeZone:"Europe/Madrid"}):"hora no facilitada";
   const sourceLabel=data.stale?"Caché de respaldo · última actualización: ":"Datos: SportAPI · última respuesta: ";
   const staleNote=data.stale?" · puede estar desactualizada.":"";
   hasRenderedScores=true;
   liveSoon=matches.some(m=>isLive(m)||(()=>{const t=Date.parse(m.kickoff_utc||"");return Number.isFinite(t)&&t<=Date.now()+15*60*1000&&t>=Date.now()-3*3600*1000&&!["FT","AET","FINISHED","POSTPONED","CANCELLED"].includes(String(m.status||m.estado||"").toUpperCase())})());
   renderMatches(matches,true,'<p style="font-size:9px;color:#929bad;margin-top:12px">'+sourceLabel+esc(stamp)+staleNote+' Consulta automática cada 10 segundos con partidos en juego.</p>');
   scheduleScores();
  }catch(e){
   if(token!==requestToken)return;
   console.warn("Marcadores en directo:",e);
   nextLiveRetryAt=Date.now()+15*1000;
   if(!hasRenderedScores)await showScheduleFallback("No se pudo conectar con SportAPI.",token);scheduleScores(15000);
  }finally{clearTimeout(requestTimer);if(token===requestToken)liveRequestInFlight=false}
 }
 dayNav?.addEventListener("click",e=>{
  const shift=e.target.closest("[data-day-shift]");
  if(shift){selectedDate=shiftDate(selectedDate,Number(shift.dataset.dayShift));nextLiveRetryAt=0;hasRenderedScores=false;loadScores(true);return}
  if(e.target.closest("[data-day-today]")){selectedDate=dateKey(new Date());nextLiveRetryAt=0;hasRenderedScores=false;loadScores(true)}
 });
 box?.addEventListener("click",async e=>{
  const retry=e.target.closest(".live-score-retry");
  if(retry){liveProviderUnavailable=false;nextLiveRetryAt=0;hasRenderedScores=false;loadScores(true);return}
  const button=e.target.closest(".live-match-events");if(!button)return;
  const id=button.dataset.fixture,target=document.getElementById("live-events-"+id);if(!id||!target)return;
  if(!target.hidden){target.hidden=true;return}
  target.hidden=false;target.textContent="Cargando acontecimientos…";button.disabled=true;
  try{
   const response=await fetch(base+"?fixture="+encodeURIComponent(id),{headers:{apikey:key,Accept:"application/json"}});
   const data=await response.json();if(!response.ok)throw new Error(data.error||"No disponible");
   const fixture=data.fixture||data,events=fixture.events||data.events||[];
   if(!events.length)target.textContent="Todavía no hay acontecimientos disponibles para este partido.";
   else target.innerHTML=events.map(ev=>'<div style="padding:7px 0;border-top:1px solid var(--line);font-size:11px"><b>'+esc(ev.minute||ev.time||"")+'′</b> · '+esc(ev.event_type||ev.type||"Acontecimiento")+' · '+esc(ev.player_name||ev.player||"")+'</div>').join("");
  }catch(err){target.textContent=err.message||"No se pudo cargar la cronología."}
  finally{button.disabled=false}
 });
 updateDayNav();
 let scoresStarted=false;
 function scheduleScores(delay){clearTimeout(scoresTimer);scoresTimer=setTimeout(()=>{if(document.hidden){scheduleScores(60000);return}loadScores()},delay??(liveSoon?10000:60000))}
 const startScores=()=>{if(scoresStarted)return;scoresStarted=true;loadScores(true);document.addEventListener("visibilitychange",()=>{if(!document.hidden)loadScores()})};
 startScores();
})();
