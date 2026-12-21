(()=>{
const KEY="sb_publishable_s1ArZIg0iegOt8P9fMtosQ_6mXC48ls";
const $=id=>document.getElementById(id);
const norm=s=>String(s||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\b(fc|cf|rcd|rc|ca|cd|ud|sd|club|de|la|el)\b/g," ").replace(/[^a-z0-9]/g,"");
const el=(t,c,x)=>{const n=document.createElement(t);if(c)n.className=c;if(x!==undefined)n.textContent=x;return n};
document.querySelectorAll(".tabs button").forEach(b=>b.addEventListener("click",()=>{
 document.querySelectorAll(".tabs button").forEach(x=>{x.classList.toggle("active",x===b);x.setAttribute("aria-pressed",x===b?"true":"false")});
 ["directo","stats","fichajes"].forEach(t=>$("tab-"+t).hidden=t!==b.dataset.tab);
}));
const cache=new Map();
async function openTeam(name){
 const k=norm(name);
 try{
  if(!cache.has(k)){
   const q=encodeURIComponent("%"+String(name).replace(/[%_,()]/g," ").trim()+"%");
   const r=await fetch("https://dhqyayfjthubyauxfndv.supabase.co/rest/v1/career_clubs?select=id,name,short_name&active=eq.true&or=(name.ilike."+q+",short_name.ilike."+q+")&limit=8",{headers:{apikey:KEY,Authorization:"Bearer "+KEY}});
   const rows=r.ok?await r.json():[];
   const hit=(Array.isArray(rows)?rows:[]).find(t=>norm(t.name)===k||norm(t.short_name)===k)||(Array.isArray(rows)?rows[0]:null);
   cache.set(k,hit?hit.id:null);
  }
  const id=cache.get(k);
  if(id){location.href="./equipo.html?id="+encodeURIComponent(id);return}
 }catch(_){}
 alert("Todavía no tenemos la ficha completa de "+name+" en el catálogo.");
}
function clubRow(name,logo,score){
 const c=el("div","club"),b=el("button");b.type="button";b.title="Estadísticas completas de "+name;
 if(logo){const img=el("img");img.src=logo;img.alt="";img.loading="lazy";img.decoding="async";img.width=32;img.height=32;img.referrerPolicy="no-referrer";img.onerror=()=>img.remove();b.append(img)}
 b.append(el("span","",name));b.addEventListener("click",()=>openTeam(name));
 c.append(b,el("b","",score===null||score===undefined?"–":score));return c;
}
async function loadLive(){
 const day=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Madrid",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 let matches=[];
 try{
  const r=await fetch("https://dhqyayfjthubyauxfndv.supabase.co/functions/v1/live-scores?date="+day,{headers:{apikey:KEY,Accept:"application/json"}});
  const d=r.ok?await r.json():{};matches=Array.isArray(d.fixtures)?d.fixtures:[];
 }catch(_){}
 if(!matches.length){
  try{const r=await fetch("./datos_proximos.json");const d=r.ok?await r.json():{};
   matches=(d.partidos||[]).filter(m=>String(m.fecha||"").slice(0,10)===day).map(m=>({home_team:m.local,away_team:m.visitante,home_logo:m.escudo_local,away_logo:m.escudo_visitante,home_score:m.goles_local,away_score:m.goles_visitante,status:m.estado,kickoff_utc:m.fecha,league_name:m.competicion}));
  }catch(_){}
 }
 const live=m=>["LIVE","1H","2H","HT","INPLAY","IN_PLAY","PAUSED"].includes(String(m.status||"").toUpperCase());
 const done=m=>["FT","AET","FINISHED"].includes(String(m.status||"").toUpperCase());
 matches.sort((a,b)=>(live(b)-live(a))||String(a.kickoff_utc||a.date||"").localeCompare(String(b.kickoff_utc||b.date||"")));
 const root=$("liveList");root.replaceChildren();
 if(!matches.length){root.append(el("div","empty","No hay partidos registrados para hoy."));return}
 matches.slice(0,30).forEach(m=>{
  const row=el("div","row");
  const pill=el("span","pill"+(live(m)?" live":done(m)?" fin":""),
    live(m)?"LIVE"+(m.minute||m.elapsed?" "+(m.minute||m.elapsed)+"′":""):done(m)?"FIN":
    new Date(m.kickoff_utc||m.date||"").toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit",timeZone:"Europe/Madrid"}));
  const teams=el("div","teams");
  teams.append(clubRow(m.home_team||m.local,m.home_logo||m.escudo_local,m.home_score??m.goles_local),
               clubRow(m.away_team||m.visitante,m.away_logo||m.escudo_visitante,m.away_score??m.goles_visitante));
  row.append(pill,teams);root.append(row);
 });
}
async function loadTable(){
 try{
  const r=await fetch("./datos_clasificaciones.json");const d=r.ok?await r.json():{};
  const rows=(d.clasificaciones||[]).filter(x=>/primera division|laliga/i.test(x.competicion||"")&&!/segunda/i.test(x.competicion||""))
    .sort((a,b)=>a.posicion-b.posicion).slice(0,20);
  const wrap=$("tableWrap");wrap.replaceChildren();
  if(!rows.length){wrap.append(el("div","empty","Clasificación no disponible ahora mismo."));return}
  const table=el("table"),head=el("tr");
  ["#","Equipo","PJ","DG","Pts"].forEach(h=>head.append(el("th","",h)));table.append(head);
  rows.forEach(x=>{
   const tr=el("tr");tr.append(el("td","",x.posicion));
   const td=el("td","team"),b=el("button");b.type="button";b.title="Estadísticas completas de "+x.equipo;
   if(x.escudo){const img=el("img");img.src=x.escudo;img.alt="";img.loading="lazy";img.decoding="async";img.width=26;img.height=26;img.referrerPolicy="no-referrer";img.onerror=()=>img.remove();b.append(img)}
   b.append(el("span","",x.equipo));b.addEventListener("click",()=>openTeam(x.equipo));td.append(b);tr.append(td);
   tr.append(el("td","",x.jugados),el("td","",x.diferencia),el("td","",x.puntos));table.append(tr);
  });
  wrap.append(table);
 }catch(_){$("tableWrap").replaceChildren(el("div","empty","No se ha podido cargar la clasificación."))}
}
async function loadNews(){
 try{
  const r=await fetch("./datos_fichajes.json");const d=r.ok?await r.json():{};
  const root=$("newsList");root.replaceChildren();
  /* Misma caducidad de 48 h que en portada para Fabrizio Romano: el histórico queda en datos_fichajes.json, no se pinta caducado. */
  const items=(d.noticias||[]).filter(n=>{const f=Date.parse(n.fecha||"");return Number.isFinite(f)&&Date.now()-f<=48*60*60*1000}).slice(0,25);
  if(!items.length){root.append(el("div","empty","Sin noticias de fichajes ahora mismo."));return}
  items.forEach(n=>{
   const a=el("a");a.href=n.enlace||"#";a.target="_blank";a.rel="noopener noreferrer";
   a.append(document.createTextNode(n.titulo||"Fichaje"));
   a.append(el("small","",[n.medio,n.fecha?new Date(n.fecha).toLocaleString("es-ES",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",timeZone:"Europe/Madrid"}):""].filter(Boolean).join(" · ")));
   root.append(a);
  });
  if(d.ultima_actualizacion)$("sourceNote").textContent="Fichajes actualizados: "+new Date(d.ultima_actualizacion).toLocaleString("es-ES",{timeZone:"Europe/Madrid"})+" (hora peninsular).";
 }catch(_){$("newsList").replaceChildren(el("div","empty","No se han podido cargar los fichajes."))}
}
loadLive();loadTable();loadNews();
setInterval(()=>{if(!document.hidden)loadLive()},30000);
})();
