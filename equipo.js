/* Con defer, Supabase llega antes de DOMContentLoaded (patron Basket/Fantasy/Juegos/Porra): el parser ya no se para a bajar/ejecutar la libreria y la navegacion inferior aparece sin esperarla. */
document.addEventListener("DOMContentLoaded",()=>{
const SUPABASE_URL="https://dhqyayfjthubyauxfndv.supabase.co",SUPABASE_KEY="sb_publishable_s1ArZIg0iegOt8P9fMtosQ_6mXC48ls";
const db=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY),$=id=>document.getElementById(id);
const labels={laliga:"LaLiga",laliga2:"LaLiga 2",premier:"Premier League",championship:"Championship",champions:"Champions League",seriea:"Serie A",bundesliga:"Bundesliga",ligue1:"Ligue 1",primeiraliga:"Primeira Liga",eredivisie:"Eredivisie",leagueone:"League One","primera-rfef":"Primera RFEF","segunda-rfef":"Segunda RFEF"};
function isRfef(slug){return slug==="primera-rfef"||slug==="segunda-rfef"}
function standingsSlug(link){if(!isRfef(link.competition_slug))return link.competition_slug;const m=String(link.group_name||"").match(/(\d+)\s*$/);return m?link.competition_slug+"-g"+m[1]:link.competition_slug}
function normName(v){return (v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim()}
// Alias RFEF tabla (Wikipedia/BDFutbol) -> career_clubs; misma lista
// cerrada que clasificaciones.html y sincronizar_clasificaciones.py.
const ALIAS_RFEF={};Object.entries({"Barça Atlètic": "Barcelona Atlètic", "C. A. Osasuna Promesas": "Osasuna B", "U. D. Logroñés \"B\"": "UD Logroñés B", "Atlético Albacete": "Albacete B", "Lugo": "CD Lugo", "Bilbao Athletic": "Athletic Club 'B'", "Avilés Industrial": "Real Avilés Industrial", "Mérida AD": "AD Mérida", "Real Unión": "Real Unión Club", "Mirandés": "CD Mirandés", "Pontevedra": "Pontevedra CF", "Ponferradina": "SD Ponferradina", "Racing de Ferrol": "Racing Club Ferrol", "Barakaldo": "Barakaldo CF", "Cultural Leonesa": "CyD Leonesa", "Zamora": "Zamora CF", "Cacereño": "CP Cacereño", "Unionistas de Salamanca": "Unionistas de Salamanca CF", "Deportivo Fabril": "RC Deportivo Fabril", "Arenas de Getxo": "Arenas Club", "Zaragoza": "Real Zaragoza", "Alcorcón": "AD Alcorcón", "Villarreal B": "Villarreal CF 'B'", "Murcia": "Real Murcia CF", "Hércules": "Hércules de Alicante CF", "Antequera": "Antequera CCF", "Jaén": "Real Jaén CF", "Sant Andreu": "UE Sant Andreu", "Huesca": "SD Huesca", "Europa": "CE Europa", "Algeciras": "Algeciras CF", "Teruel": "CD Teruel", "Rayo Majadahonda": "CF Rayo Majadahonda", "Juventud de Torremolinos": "Juventud de Torremolinos CF"}).forEach(([k,v])=>{ALIAS_RFEF[normName(k)]=v});
function standingMatches(row){const canonico=ALIAS_RFEF[normName(row.club_name)],canonicoCorto=ALIAS_RFEF[normName(row.club_short_name)],mismoProveedor=row.provider_club_id&&club.provider_club_id&&String(row.provider_club_id)===String(club.provider_club_id);return Boolean(mismoProveedor)||normName(row.club_name)===normName(club.name)||(canonico&&normName(canonico)===normName(club.name))||(club.short_name&&normName(row.club_name)===normName(club.short_name))||(row.club_short_name&&normName(row.club_short_name)===normName(club.name))||(canonicoCorto&&normName(canonicoCorto)===normName(club.name))||(club.short_name&&row.club_short_name&&normName(row.club_short_name)===normName(club.short_name))}
let club=null,links=[];
function initials(v){return (v||"PC").split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join("").toUpperCase()}
function clubInitials(v){const stop=new Set(["cd","cf","ud","sd","rc","ad","cp","ce","ue","fc","real","club","de","la","el"]);const words=(v||"PC").split(/\s+/).filter(w=>w&&!stop.has(w.toLowerCase().replace(/[^a-záéíóúñ]/gi,"")));if(!words.length)return initials(v);if(words.length===1)return words[0].slice(0,2).toUpperCase();return words.slice(0,2).map(w=>w[0]).join("").toUpperCase()}
function num(v){return v===null||v===undefined||v===""?"—":Number(v).toLocaleString("es-ES")}
function decimal(v){return v===null||v===undefined?"—":Number(v).toLocaleString("es-ES",{minimumFractionDigits:2,maximumFractionDigits:2})}
function el(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n}

const metricLabels={
 possession:"Posesión",possession_pct:"Posesión","ball possession":"Posesión",ballpossesion:"Posesión",
 shots:"Tiros",total_shots:"Tiros totales","total shots":"Tiros totales","shots on target":"Tiros a puerta",shots_on_target:"Tiros a puerta",shotsontarget:"Tiros a puerta",
 shotsofftarget:"Tiros fuera","shots off target":"Tiros fuera",corners:"Córneres",fouls:"Faltas","fouls committed":"Faltas",
 offsides:"Fueras de juego",yellow_cards:"Tarjetas amarillas","yellow cards":"Tarjetas amarillas",
 red_cards:"Tarjetas rojas","red cards":"Tarjetas rojas",
 pass_accuracy:"Precisión de pase",passes:"Pases",accurate_passes:"Pases precisos","accurate passes":"Pases precisos",
 expected_goals:"Goles esperados (xG)","expected goals (xg)":"Goles esperados (xG)","xg non-penalty":"xG sin penaltis",
 xg:"Goles esperados (xG)",big_chances:"Grandes ocasiones","big chances":"Grandes ocasiones",
 xt_total:"Valor de posesión (xT)",ppda:"PPDA",field_tilt:"Dominio territorial",
 progressive_passes:"Pases progresivos",key_passes:"Pases clave",box_entries:"Entradas al área"
};
function friendlyMetric(path){
 const key=String(path).split(".").pop().toLowerCase();
 return metricLabels[key]||String(path).replaceAll("_"," ").replaceAll("."," · ");
}
function addMetric(output,seen,label,value){
 if(value===null||value===undefined||typeof value==="object")return;
 const clean=String(label||"").trim(),key=clean.toLowerCase();
 if(!clean||!key||seen.has(key)||typeof value==="boolean")return;
 seen.add(key);output.push({label:friendlyMetric(clean),value:String(value)});
}
function collectSideMetrics(node,side,output=[],seen=new Set(),prefix=""){
 if(node===null||node===undefined)return output;
 if(Array.isArray(node)){node.forEach(x=>collectSideMetrics(x,side,output,seen,prefix));return output}
 if(typeof node!=="object")return output;
 const label=node.name||node.label||node.key||node.title||node.stat_name;
 const direct=node[side]??node[side+"_value"]??node.values?.[side]??node.value?.[side];
 if(label&&direct!==undefined&&direct!==null){
  const value=typeof direct==="object"?(direct.value??direct.display??direct.total):direct;
  addMetric(output,seen,label,value);
 }
 for(const [key,child] of Object.entries(node)){
  if(["home","away","value","team","id","image_url","logo"].includes(key))continue;
  const path=prefix?prefix+"."+key:key;
  if(child&&typeof child==="object")collectSideMetrics(child,side,output,seen,path);
  else if(typeof child==="number"||typeof child==="string"){
   if(!["name","label","key","title","stat_name","type","format_type","side","home","away","unit"].includes(key))addMetric(output,seen,path,child);
  }
 }
 return output;
}
function matchMetrics(row){
 const side=row.team_side,index=row.advanced_stats?.side_index??(side==="home"?0:1);
 const source=row.team_stats?.response,advanced=row.advanced_stats?.response;
 const metrics=collectSideMetrics(source,side);
 let advancedTeam=advanced;
 if(Array.isArray(advanced?.teams))advancedTeam=advanced.teams[index];
 else if(Array.isArray(advanced))advancedTeam=advanced[index];
 else if(advanced&&typeof advanced==="object")advancedTeam=advanced[side]||advanced;
 if(advancedTeam?.data)advancedTeam=advancedTeam.data;
 collectSideMetrics(advancedTeam,side,metrics,new Set(metrics.map(x=>x.label.toLowerCase())));
 const wanted=/possession|posesión|shots|shot|tiro|corner|córner|foul|falta|offside|fuera de juego|yellow|amarilla|red card|tarjeta roja|pass|pase|expected goals|xg|big chance|ocasión|xt|ppda|territor|box entr/i;
 const priority=[
  /possession|posesión/,/total shots|shots$|tiros/,/shots on target|tiros a puerta/,
  /expected goals|\bxg\b/,/corner|córner/,/pass accuracy|precisión de pase/,
  /accurate passes|pases precisos/,/foul|falta/,/yellow|amarilla/,/red card|tarjeta roja/,
  /ppda/,/xt|valor de posesión/,/field tilt|dominio territorial/,/progressive pass|pases progresivos/,
  /key pass|pases clave/,/box entr|entradas al área/,/offside|fuera de juego/
 ];
 return metrics.filter(x=>wanted.test(x.label))
  .map((metric,index)=>({metric,index,rank:priority.findIndex(pattern=>pattern.test(metric.label))}))
  .sort((a,b)=>(a.rank<0?priority.length:a.rank)-(b.rank<0?priority.length:b.rank)||a.index-b.index)
  .slice(0,12).map(x=>x.metric);
}
async function loadTeamMatchHistory(link){
 const root=$("matchHistory");
 root.innerHTML='<div class="match-empty">Consultando resultados y estadísticas de cada encuentro…</div>';
 const pageSize=1000,selectFields="id,provider_match_id,provider_team_id,club_id,match_date,round_label,team_side,team_name,opponent_name,score_for,score_against,match_status,team_stats,advanced_stats,source,source_type,source_updated_at";
 async function fetchHistoryBy(column,value){
  const found=[];
  for(let offset=0;offset<10000;offset+=pageSize){
   const {data,error}=await db.from("career_club_match_history")
    .select(selectFields).eq("competition_slug",link.competition_slug)
    .eq("season",link.season).eq(column,value)
    .order("match_date",{ascending:false}).range(offset,offset+pageSize-1);
   if(error)throw error;
   const batch=data||[];found.push(...batch);
   if(batch.length<pageSize)break;
  }
  return found;
 }
 // Filtros independientes: no interpolar IDs externos dentro de expresiones .or().
 const [byClub,byProvider]=await Promise.all([
  fetchHistoryBy("club_id",club.id),
  club.provider_club_id?fetchHistoryBy("provider_team_id",String(club.provider_club_id)):Promise.resolve([])
 ]);
 const unique=new Map();
 [...byClub,...byProvider].forEach(row=>unique.set(row.id||[row.provider_match_id,row.provider_team_id].join(":"),row));
 const rows=[...unique.values()].sort((a,b)=>String(b.match_date||"").localeCompare(String(a.match_date||"")));
 $("matchCount").textContent=rows.length+" encuentros registrados";
 root.replaceChildren();
 if(!rows.length){root.append(el("div","match-empty","Todavía no hay estadísticas de equipo por partido sincronizadas para esta competición y temporada. La clasificación y los resultados de la tabla superior sí son datos reales de la fuente indicada."));return}
 rows.forEach(row=>{
  const card=el("article","match-card"),top=el("div","match-top"),date=el("span","match-date");
  date.textContent=[row.round_label,row.match_date?new Date(row.match_date+"T00:00:00").toLocaleDateString("es-ES"):null].filter(Boolean).join(" · ");
  const score=el("strong","match-result",(row.score_for??"—")+" - "+(row.score_against??"—"));
  top.append(date,score);
  const opponent=el("div","match-opponent",row.opponent_name||"Rival no identificado");
  const outcome=row.score_for===null||row.score_against===null?null:row.score_for>row.score_against?"VICTORIA":row.score_for<row.score_against?"DERROTA":"EMPATE";
  const result=el("span","match-outcome",outcome||"RESULTADO NO DISPONIBLE");
  result.style.color=outcome==="VICTORIA"?"#50d6a0":outcome==="DERROTA"?"#ff6574":"#ffbf47";
  const metrics=el("div","match-metrics"),available=matchMetrics(row);
  const opponentSide=row.team_side==="home"?"away":"home";
  const opponentRow={...row,team_side:opponentSide,advanced_stats:{...(row.advanced_stats||{}),side_index:opponentSide==="home"?0:1}};
  const opponentMetrics=new Map(matchMetrics(opponentRow).map(item=>[item.label,item.value]));
  available.forEach(item=>{
   const box=el("div","match-metric"),rivalValue=opponentMetrics.get(item.label);
   box.append(el("small","",item.label),el("strong","",item.value+(rivalValue!==undefined?" · "+rivalValue:"")));
   metrics.append(box);
  });
  card.append(top,opponent,result);
  if(available.length){card.append(metrics);card.append(el("div","match-foot","Métricas: equipo · rival."))}
  else card.append(el("div","match-foot","El resultado está registrado. No hay métricas detalladas disponibles para este encuentro en la fuente consultada."));
  const sourceKind=row.source_type==="official"?"Fuente oficial":"Proveedor externo";
  card.append(el("div","match-foot","Fuente: "+(row.source||"proveedor de datos")+" · "+sourceKind+" · Partido: "+row.provider_match_id));
  root.append(card);
 });
}



/* ===== Ficha completa: liga, próximos partidos, estadio e historia =====
   Historia redactada por Pelota Caliente a partir de datos estructurados
   verificables (base de datos propia + Wikidata, CC0). La foto del
   estadio solo se muestra si viene de Wikimedia Commons con su licencia
   y autoría; si no hay foto libre verificada, no se pone ninguna. */
let clubFacts=null,historyRows=[],currentStanding=null,currentLink=null,upcomingLoaded=false;
function countryName(code){return {ESP:"España",ENG:"Inglaterra",SCO:"Escocia",FRA:"Francia",GER:"Alemania",ITA:"Italia",POR:"Portugal",NED:"Países Bajos",BEL:"Bélgica",BRA:"Brasil",ARG:"Argentina",MEX:"México",USA:"Estados Unidos"}[code]||code||null}
function formPills(value){
 const wrap=el("span","form-pills");
 String(value||"").split("").slice(-5).forEach(x=>{
  const cls=x==="W"?"w":x==="D"?"d":"l",txt=x==="W"?"V":x==="D"?"E":"D";
  wrap.append(el("span","form-pill "+cls,txt));
 });
 return wrap;
}
function renderLeagueTable(rows,link){
 const body=$("leagueBody"),note=$("leagueNote");
 $("leagueTitle").textContent="Clasificación · "+(labels[link.competition_slug]||link.competition_slug)+(link.group_name?" · "+link.group_name:"");
 $("leagueSeason").textContent="TEMPORADA "+link.season;
 const sorted=[...(rows||[])].sort((a,b)=>Number(a.position)-Number(b.position));
 body.replaceChildren();
 if(!sorted.length){
  const tr=el("tr"),td=el("td","empty","Todavía no hay clasificación sincronizada para esta competición y temporada.");
  td.colSpan=10;tr.append(td);body.append(tr);
  note.textContent="Sin tabla disponible en la fuente; no se muestran posiciones inventadas.";
  return;
 }
 sorted.forEach(row=>{
  const mine=standingMatches(row),tr=el("tr",mine?"mine":"");
  if(mine)tr.setAttribute("aria-current","true");
  tr.append(el("td","num pos-cell",num(row.position)));
  const tdTeam=el("td"),wrap=el("div","league-team");
  if(row.logo_url){
   const img=el("img","league-crest");img.src=row.logo_url;img.alt="";img.loading="lazy";img.decoding="async";img.referrerPolicy="no-referrer";
   img.onerror=()=>img.replaceWith(el("span","league-crest fallback",clubInitials(row.club_name)));
   wrap.append(img);
  }else wrap.append(el("span","league-crest fallback",clubInitials(row.club_name)));
  wrap.append(el("span","league-name",(row.club_name||"Equipo")+(mine?" · TU EQUIPO":"")));
  tdTeam.append(wrap);tr.append(tdTeam);
  [row.played,row.won,row.drawn,row.lost,row.points].forEach((v,i)=>tr.append(el("td","num"+(i===4?" pts-cell":""),num(v))));
  tr.append(el("td","num",(Number(row.goal_difference)>0?"+":"")+num(row.goal_difference)));
  const tdForm=el("td");tdForm.append(formPills(row.form));tr.append(tdForm);
  body.append(tr);
 });
 const source=sorted.find(r=>r.source)?.source,updated=sorted.map(r=>r.updated_at).filter(Boolean).sort().at(-1);
 note.textContent="Fuente: "+(source||"datos de competición")+(updated?" · Actualizado: "+new Date(updated).toLocaleString("es-ES",{timeZone:"Europe/Madrid"})+" (hora peninsular)":"")+".";
}
/* Próximos partidos desde datos_proximos.json (mismo fichero que alimenta
   el calendario): solo futuros, ordenados, con rival y competición. */
function clubAliases(){
 const values=[club.name,club.short_name].filter(Boolean),out=[];
 values.forEach(value=>{
  const n=normName(value);if(n.length>=4)out.push(n);
  const simple=n.replace(/\b(cf|fc|sc|ac|sd|ud|cd|sad|club|de futbol|futbol club|football club)\b/g," ").replace(/\s+/g," ").trim();
  if(simple.length>=4)out.push(simple);
 });
 return [...new Set(out)];
}
function matchIsClub(matchName,aliases){
 const n=normName(matchName);if(!n)return false;
 const tokens=new Set(n.split(" "));
 /* El filial no es el primer equipo: «Real Madrid Castilla» no debe
    colarse en los próximos del Real Madrid (ni al revés). */
 const filial=["castilla","atletic","promesas","fabril","femenino","juvenil","b","c"];
 const clubTokens=new Set(aliases.flatMap(a=>a.split(" ")));
 if(filial.some(t=>tokens.has(t)&&!clubTokens.has(t)))return false;
 return aliases.some(alias=>n===alias||n.includes(alias)||alias.split(" ").every(t=>tokens.has(t)));
}
const upcomingCompNames={PD:"LaLiga",PL:"Premier League",CL:"Champions League",BL1:"Bundesliga",SA:"Serie A",FL1:"Ligue 1",DED:"Eredivisie",PPL:"Primeira Liga",ELC:"Championship",BSA:"Brasileirão"};
async function loadUpcoming(){
 if(upcomingLoaded||!club)return;upcomingLoaded=true;
 const root=$("upcomingList"),note=$("upcomingNote");
 try{
  const response=await fetch("./datos_proximos.json",{cache:"no-cache"});
  if(!response.ok)throw new Error("HTTP "+response.status);
  const data=await response.json(),aliases=clubAliases(),now=Date.now();
  const rows=(data.partidos||[])
   .filter(m=>new Date(m.fecha).getTime()>=now-3*3600*1000&&!["FINISHED","AWARDED","CANCELLED","POSTPONED"].includes(m.estado))
   .filter(m=>matchIsClub(m.local,aliases)||matchIsClub(m.visitante,aliases))
   .sort((a,b)=>String(a.fecha).localeCompare(String(b.fecha)))
   .slice(0,8);
  root.replaceChildren();
  $("upcomingCount").textContent=rows.length?rows.length+" próximos encuentros":"SIN PRÓXIMOS EN LA FUENTE";
  if(!rows.length){
   root.append(el("div","match-empty","La fuente de calendario no trae próximos partidos de este club ahora mismo. En cuanto se sincronicen nuevas jornadas aparecerán aquí; mientras tanto puedes consultar el calendario completo."));
  }
  rows.forEach(m=>{
   const home=matchIsClub(m.local,aliases),rival=home?m.visitante:m.local;
   const card=el("article","upcoming-card");
   const when=new Date(m.fecha);
   const date=el("div","upcoming-date");
   date.append(el("strong","",when.toLocaleDateString("es-ES",{weekday:"short",day:"numeric",month:"short",timeZone:"Europe/Madrid"})),
               el("span","",when.toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit",timeZone:"Europe/Madrid"})+" h"));
   const info=el("div","upcoming-info");
   const comp=upcomingCompNames[m.codigo_competicion]||m.competicion||"Competición";
   info.append(el("small","",comp+(m.jornada?" · Jornada "+m.jornada:"")+(home?" · EN CASA":" · FUERA")));
   const teams=el("div","upcoming-teams");
   [[m.local,m.escudo_local],[m.visitante,m.escudo_visitante]].forEach(([name,crest],i)=>{
    if(i===1)teams.append(el("span","upcoming-vs","—"));
    const side=el("span","upcoming-side"+(matchIsClub(name,aliases)?" mine":""));
    if(crest){const img=el("img");img.src=crest;img.alt="";img.loading="lazy";img.decoding="async";img.referrerPolicy="no-referrer";img.onerror=()=>img.remove();side.append(img)}
    side.append(el("span","",name||"Por confirmar"));
    teams.append(side);
   });
   info.append(teams);
   if(m.estadio)info.append(el("span","upcoming-venue","🏟 "+m.estadio));
   card.append(date,info);
   root.append(card);
  });
  note.textContent="Calendario: "+(data.proveedor||"proveedor de datos")+(data.ultima_actualizacion?" · Actualizado: "+new Date(data.ultima_actualizacion).toLocaleString("es-ES",{timeZone:"Europe/Madrid"})+" (hora peninsular)":"")+". Horas en horario peninsular; pueden cambiar por decisión de la competición.";
 }catch(error){
  console.warn("Próximos partidos no disponibles:",error);
  root.replaceChildren(el("div","match-empty","No se ha podido cargar el calendario de próximos partidos. Inténtalo de nuevo en unos minutos."));
  note.textContent="";
 }
}
/* Datos estructurados libres (Wikidata CC0 + foto de Commons con
   licencia). Solo se acepta la entidad si su etiqueta encaja con el
   club y la descripción habla de fútbol; ante la duda, nada. */
async function wikiJson(url){
 const response=await fetch(url,{headers:{Accept:"application/json"}});
 if(!response.ok)throw new Error("HTTP "+response.status);
 return response.json();
}
function claimValues(entity,prop){
 return (entity?.claims?.[prop]||[]).map(c=>c.mainsnak?.datavalue?.value).filter(v=>v!==undefined&&v!==null);
}
async function loadClubFacts(){
 try{
  const search=new URLSearchParams({action:"wbsearchentities",search:club.name,language:"es",uselang:"es",format:"json",limit:"8",origin:"*"});
  const found=await wikiJson("https://www.wikidata.org/w/api.php?"+search);
  const clubTokens=new Set(normName(club.name).split(" ").filter(t=>!["cf","fc","club","de","futbol"].includes(t)));
  const candidate=(found.search||[]).find(item=>{
   const desc=(item.description||"").toLowerCase(),label=normName(item.label);
   if(!/fútbol|futbol|football/.test(desc))return false;
   if(/baloncesto|futsal|sala|playa|beach|femenino|reserva|filial|\bb\b/.test(desc)&&!/femenino/.test(normName(club.name)))return false;
   const labelTokens=label.split(" ").filter(t=>!["cf","fc","club","de","futbol"].includes(t));
   return labelTokens.length&&labelTokens.every(t=>clubTokens.has(t))||[...clubTokens].every(t=>labelTokens.includes(t));
  });
  if(!candidate)return;
  const getEntity=async id=>{
   const q=new URLSearchParams({action:"wbgetentities",ids:id,props:"claims|labels",languages:"es|en",format:"json",origin:"*"});
   const data=await wikiJson("https://www.wikidata.org/w/api.php?"+q);
   return data.entities?.[id]||null;
  };
  const entity=await getEntity(candidate.id);
  if(!entity)return;
  const foundedRaw=claimValues(entity,"P571")[0]?.time;
  const facts={
   wikidataId:candidate.id,
   founded:foundedRaw?Number(String(foundedRaw).slice(1,5)):null,
   stadium:null,stadiumCapacity:null,stadiumCity:null,stadiumOpened:null,photo:null
  };
  const venueId=claimValues(entity,"P115")[0]?.id;
  if(venueId){
   const venue=await getEntity(venueId);
   if(venue){
    facts.stadium=venue.labels?.es?.value||venue.labels?.en?.value||null;
    const capacity=claimValues(venue,"P1083")[0]?.amount;
    facts.stadiumCapacity=capacity?Math.abs(Number(capacity)):null;
    const opened=claimValues(venue,"P571")[0]?.time;
    facts.stadiumOpened=opened?Number(String(opened).slice(1,5)):null;
    const cityId=claimValues(venue,"P131")[0]?.id||claimValues(entity,"P159")[0]?.id;
    if(cityId){
     const city=await getEntity(cityId);
     facts.stadiumCity=city?.labels?.es?.value||city?.labels?.en?.value||null;
    }
    const imageFile=claimValues(venue,"P18")[0];
    if(imageFile){
     const q=new URLSearchParams({action:"query",titles:"File:"+imageFile,prop:"imageinfo",iiprop:"url|extmetadata",iiurlwidth:"900",format:"json",origin:"*"});
     const data=await wikiJson("https://commons.wikimedia.org/w/api.php?"+q);
     const page=Object.values(data.query?.pages||{})[0],info=page?.imageinfo?.[0];
     const meta=info?.extmetadata||{};
     const strip=v=>String(v||"").replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim();
     const thumb=info?.thumburl||info?.url;
     if(thumb&&/^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(thumb)){
      facts.photo={
       src:thumb,
       pageUrl:info.descriptionurl||("https://commons.wikimedia.org/wiki/File:"+encodeURIComponent(imageFile)),
       author:strip(meta.Artist?.value)||strip(meta.Credit?.value)||"Autor no indicado",
       license:strip(meta.LicenseShortName?.value)||"Licencia libre",
       licenseUrl:meta.LicenseUrl?.value||null
      };
     }
    }
   }
  }
  clubFacts=facts;
  renderStadiumAndHistory();
  const meta=[countryName(club.country_code),facts.stadium||club.stadium,(facts.founded||club.founded)?"Fundado en "+(facts.founded||club.founded):null].filter(Boolean);
  if(meta.length)$("clubMeta").textContent=meta.join(" · ");
 }catch(error){
  console.warn("Datos libres del club no disponibles:",error);
 }
}
/* Resumen propio: frases nuestras construidas solo con hechos de la
   base de datos y de Wikidata. Sin datos, se dice; no se inventa. */
function renderStadiumAndHistory(){
 if(!club)return;
 const facts=clubFacts||{};
 const stadiumName=facts.stadium||club.stadium||null;
 const founded=facts.founded||club.founded||null;
 $("stadiumName").textContent=stadiumName||"Estadio por confirmar en la fuente";
 const details=[];
 if(facts.stadiumCity)details.push("📍 "+facts.stadiumCity);
 if(facts.stadiumCapacity)details.push("👥 "+facts.stadiumCapacity.toLocaleString("es-ES")+" espectadores");
 if(facts.stadiumOpened)details.push("🏗 Inaugurado en "+facts.stadiumOpened);
 $("stadiumDetails").textContent=details.length?details.join(" · "):"La fuente todavía no facilita ciudad, aforo ni año de inauguración de este campo.";
 const figure=$("stadiumFigure");
 figure.replaceChildren();
 if(facts.photo){
  const img=el("img");img.src=facts.photo.src;img.alt="Foto de "+(stadiumName||"el estadio")+" (Wikimedia Commons)";
  img.loading="lazy";img.decoding="async";img.referrerPolicy="no-referrer";
  img.onerror=()=>{figure.replaceChildren(el("div","stadium-nophoto","Foto libre no disponible ahora mismo."))};
  const caption=el("figcaption");
  caption.append(document.createTextNode("Foto: "+facts.photo.author+" · "));
  const license=facts.photo.licenseUrl?el("a","",facts.photo.license):el("span","",facts.photo.license);
  if(facts.photo.licenseUrl){license.href=facts.photo.licenseUrl;license.target="_blank";license.rel="noopener noreferrer"}
  const source=el("a","","Wikimedia Commons");
  source.href=facts.photo.pageUrl;source.target="_blank";source.rel="noopener noreferrer";
  caption.append(license,document.createTextNode(" · "),source);
  figure.append(img,caption);
 }else{
  figure.append(el("div","stadium-nophoto","Sin foto libre verificada de este estadio en Wikimedia Commons; preferimos no mostrar imágenes sin licencia clara."));
 }
 const paragraphs=[];
 const country=countryName(club.country_code);
 if(founded){
  const age=new Date().getFullYear()-founded;
  paragraphs.push(club.name+" es un club"+(country?" de "+country:"")+" fundado en "+founded+(age>0?", así que suma ya "+age+" años de historia":"")+"."+(stadiumName?" Juega como local en "+stadiumName+(facts.stadiumCity?", en "+facts.stadiumCity:"")+(facts.stadiumCapacity?", un campo con capacidad para "+facts.stadiumCapacity.toLocaleString("es-ES")+" espectadores":"")+".":""));
 }else{
  paragraphs.push(club.name+" es un club"+(country?" de "+country:"")+" del catálogo de Pelota Caliente."+(stadiumName?" Juega como local en "+stadiumName+(facts.stadiumCity?", en "+facts.stadiumCity:"")+".":" La fuente aún no facilita su año de fundación ni su estadio, así que no los inventamos."));
 }
 if(currentStanding&&currentLink){
  const comp=labels[currentLink.competition_slug]||currentLink.competition_slug;
  paragraphs.push("En la temporada "+currentLink.season+" compite en "+comp+(currentLink.group_name?" ("+currentLink.group_name+")":"")+" y marcha en el puesto "+currentStanding.position+" con "+num(currentStanding.points)+" puntos en "+num(currentStanding.played)+" partidos ("+num(currentStanding.won)+" victorias, "+num(currentStanding.drawn)+" empates y "+num(currentStanding.lost)+" derrotas), con "+num(currentStanding.goals_for)+" goles a favor y "+num(currentStanding.goals_against)+" en contra.");
 }
 if(historyRows.length){
  const best=[...historyRows].sort((a,b)=>Number(a.position)-Number(b.position))[0];
  paragraphs.push("En las clasificaciones históricas que guarda Pelota Caliente aparece en "+historyRows.length+" temporada"+(historyRows.length===1?"":"s")+" anterior"+(historyRows.length===1?"":"es")+", con su mejor puesto en el "+best.position+"º de la "+best.season+". El detalle temporada a temporada está en el historial de clasificación de esta misma ficha.");
 }
 paragraphs.push("Resumen redactado por Pelota Caliente a partir de datos estructurados de su base de datos y de Wikidata (CC0); la foto del estadio, cuando aparece, es de Wikimedia Commons con la licencia indicada al pie.");
 const root=$("historyText");root.replaceChildren();
 paragraphs.forEach(text=>root.append(el("p","",text)));
}

function showStats(s){
 const root=$("teamStats");root.replaceChildren();
 const values=[["PARTIDOS",s?.played,"PJ"],["VICTORIAS",s?.won,"GANADOS"],["GOLES A FAVOR",s?.goals_for,"GOLES"],["PUNTOS",s?.points,"PUNTOS"],["EMPATES",s?.drawn,"EMPATES"],["DERROTAS",s?.lost,"DERROTAS"],["GOLES EN CONTRA",s?.goals_against,"GOLES"],["DIFERENCIA",s?.goal_difference,"GOL"]];
 values.forEach(([label,value,unit])=>{const box=el("div","stat");box.append(el("small","",label),el("strong","",num(value)),el("em","",unit));root.append(box)});
 $("position").textContent=s?.position?"PUESTO "+s.position:"SIN CLASIFICACIÓN";
}
async function loadHistoricalStandings(link){
 const panel=$("historicalStandingsPanel"),body=$("historicalStandingsBody");
 panel.hidden=true;
 try{
  const {data,error}=await db.from("football_standings").select("season,position,played,won,drawn,lost,goals_for,goals_against,goal_difference,points,source,updated_at,provider_club_id,club_name,club_short_name").eq("competition_slug",standingsSlug(link)).neq("season",link.season).order("season",{ascending:false}).limit(500);
  if(error)throw error;
  const rows=(data||[]).filter(standingMatches);
  historyRows=rows;renderStadiumAndHistory();
  if(!rows.length)return;
  body.replaceChildren();
  $("historicalStandingsCount").textContent=rows.length+" temporadas";
  rows.forEach(row=>{const tr=el("tr");tr.append(el("td","season-cell",row.season||"—"),el("td","num position-cell",num(row.position)),el("td","num",num(row.played)),el("td","num",[num(row.won),num(row.drawn),num(row.lost)].join(" · ")),el("td","num",[num(row.goals_for),num(row.goals_against)].join(" · ")),el("td","num",(Number(row.goal_difference)>0?"+":"")+num(row.goal_difference)),el("td","num",num(row.points)));body.append(tr)});
  panel.hidden=false;
 }catch(error){
  console.warn("No se pudo cargar el historial de clasificación:",error);
 }
}
async function loadCompetition(link){
 $("status").textContent="Actualizando datos de "+(labels[link.competition_slug]||link.competition_slug)+"…";
 const [standingRes,playersRes]=await Promise.all([
  db.from("football_standings").select("position,played,won,drawn,lost,goals_for,goals_against,goal_difference,points,form,source,updated_at,provider_club_id,club_name,club_short_name,logo_url").eq("competition_slug",standingsSlug(link)).eq("season",link.season).limit(60),
  db.from("career_players").select("id,name,position,nationality,photo_url,photo_rights_status,provider_player_id,metadata").eq("current_club_id",club.id).eq("active",true).order("name").limit(200)
 ]);
 await Promise.all([loadTeamMatchHistory(link),loadHistoricalStandings(link)]);
 if(standingRes.error)throw standingRes.error;
 if(playersRes.error)throw playersRes.error;
 const standing=(standingRes.data||[]).find(standingMatches)||null;
 currentStanding=standing;currentLink=link;
 showStats(standing);
 renderLeagueTable(standingRes.data||[],link);
 renderStadiumAndHistory();
 if(!club.logo_url&&standing?.logo_url)renderCrest(standing.logo_url);
 const players=playersRes.data||[];
 $("rosterCount").textContent=players.length?players.length+" jugadores registrados":"Sin jugadores registrados";
 if(!players.length){$("playersBody").innerHTML='<tr><td colspan="12" class="empty">Todavía no hay futbolistas con estadísticas sincronizadas para este equipo. No se muestran cifras inventadas.</td></tr>';$("leaders").replaceChildren();$("sourceNote").textContent=isRfef(link.competition_slug)?"Clasificación real de BDFutbol. Esa fuente no facilita escudos (se muestran las iniciales del club) y las estadísticas de jugadores de Primera/Segunda RFEF solo se publican cuando el ranking de máximos de BDFutbol las incluye; la plantilla completa aún no está sincronizada.":"Las cifras se muestran únicamente cuando el proveedor las facilita.";$("status").textContent="La clasificación está cargada. Todavía no hay plantilla con estadísticas para este club en la fuente sincronizada.";return}
 const ids=players.map(p=>p.id);
 const statsRes=await db.from("career_player_season_stats").select("player_id,appearances,minutes,goals,assists,expected_goals,expected_assists,average_rating,raw_totals,source,source_updated_at").eq("competition_slug",link.competition_slug).eq("season",link.season).in("player_id",ids);
 if(statsRes.error)throw statsRes.error;
 const stats=new Map((statsRes.data||[]).map(x=>[x.player_id,x]));
 const positionLabels={POR:"Portero",DFC:"Defensa",MC:"Centrocampista",DC:"Delantero"};
 const fmtMetric=v=>v===null||v===undefined?"—":Number(v).toLocaleString("es-ES",{maximumFractionDigits:2});
 function renderRoster(){
  const query=$("playerSearch").value.trim().toLocaleLowerCase("es"),position=$("positionFilter").value,sort=$("sortPlayers").value;
  const filtered=players.filter(p=>(!position||p.position===position)&&(!query||p.name.toLocaleLowerCase("es").includes(query)));
  filtered.sort((a,b)=>{if(sort==="name")return a.name.localeCompare(b.name,"es");const x=stats.get(a.id)||{},y=stats.get(b.id)||{};return (Number(y[sort])||0)-(Number(x[sort])||0)||a.name.localeCompare(b.name,"es")});
  const body=$("playersBody");body.replaceChildren();
  if(!filtered.length){body.append(el("tr"));const tr=body.lastChild,td=el("td","empty","No hay jugadores que coincidan con esos filtros.");td.colSpan=12;tr.append(td)}
  for(const p of filtered){
   const s=stats.get(p.id)||{},tr=el("tr"),td=el("td"),wrap=el("div","player"),avatar=el("div","avatar");
   if(p.photo_url&&p.photo_rights_status==="approved"){const img=el("img");img.src=p.photo_url;img.alt="";img.loading="lazy";img.decoding="async";img.onerror=()=>{img.remove();avatar.textContent=initials(p.name)};avatar.append(img)}else avatar.textContent=initials(p.name);
   const copy=el("div"),a=el("a","player-link",p.name);a.href="./jugador.html?id="+encodeURIComponent(p.id);const sub=el("small","",positionLabels[p.position]||p.position||"Jugador");copy.append(a,sub);wrap.append(avatar,copy);td.append(wrap);tr.append(td);
   const raw=s.raw_totals||{},rawValue=(...keys)=>{for(const key of keys)if(raw[key]!==undefined&&raw[key]!==null)return raw[key];return null};
   const statCells=[["PJ",s.appearances],["MIN",s.minutes],["GOL",s.goals],["ASI",s.assists],["TA",rawValue("yellow_cards","yellow_card")],["TR",rawValue("red_cards","red_card")],["TIROS",rawValue("total_shots","shots")],["A PUERTA",rawValue("shotsontarget","shots_on_target")],["xG",s.expected_goals],["xA",s.expected_assists],["VAL.",s.average_rating]];statCells.forEach(([label,value],i)=>{const cell=el("td","num",i>=8?fmtMetric(value):num(value));cell.dataset.label=label;tr.append(cell)});
   body.append(tr);
  }
  $("rosterCount").textContent=filtered.length+" de "+players.length+" jugadores";
 }
 const byGoals=[...players].sort((a,b)=>(stats.get(b.id)?.goals||0)-(stats.get(a.id)?.goals||0))[0];
 const byAssists=[...players].sort((a,b)=>(stats.get(b.id)?.assists||0)-(stats.get(a.id)?.assists||0))[0];
 const leaders=$("leaders");leaders.replaceChildren();
 [[byGoals,"MÁXIMO GOLEADOR","goals","goles"],[byAssists,"MÁXIMO ASISTENTE","assists","asistencias"]].forEach(([p,label,key,unit])=>{if(!p)return;const s=stats.get(p.id)||{},card=el("div","leader");card.append(el("small","",label),el("strong","",p.name),el("span","",num(s[key])+" "+unit));leaders.append(card)});
 $("playerSearch").oninput=renderRoster;$("positionFilter").onchange=renderRoster;$("sortPlayers").onchange=renderRoster;
 renderRoster();
 const updateTimes=(statsRes.data||[]).map(x=>x.source_updated_at).filter(Boolean).sort(),latest=updateTimes.at(-1);
 const statSource=(statsRes.data||[]).map(x=>x.source).filter(Boolean)[0];$("sourceNote").textContent="Fuente: "+(statSource||"proveedor externo")+". Temporada "+link.season+(latest?" · Actualizado: "+new Date(latest).toLocaleString("es-ES"):"")+". Las métricas no publicadas se muestran como «—»."+(isRfef(link.competition_slug)?" En RFEF la cobertura es parcial (rankings de máximos de BDFutbol: goleadores, minutos y tarjetas), no la plantilla completa; BDFutbol no facilita escudos, por eso se ven las iniciales.":"");
 $("status").textContent="Datos cargados para "+(labels[link.competition_slug]||link.competition_slug)+(link.group_name?" · "+link.group_name:"")+". La lista recoge futbolistas con datos en la fuente sincronizada; no se presenta como plantilla oficial completa.";
}
function renderCrest(logoUrl){const crest=$("crest");crest.replaceChildren();crest.setAttribute("aria-label",logoUrl?"Escudo de "+club.name:"Iniciales de "+club.name+" (la fuente no facilita escudo)");if(logoUrl){const img=el("img");img.src=logoUrl;img.alt="Escudo de "+club.name;img.loading="lazy";img.decoding="async";img.referrerPolicy="no-referrer";img.onerror=()=>{crest.replaceChildren();crest.textContent=clubInitials(club.name)};crest.append(img)}else crest.textContent=clubInitials(club.name)}
function showError(e){$("status").textContent="No se han podido cargar todos los datos: "+(e?.message||"error desconocido");}
async function init(){
 const id=new URLSearchParams(location.search).get("id");
 if(!id||!/^[0-9a-f-]{36}$/i.test(id))throw Error("Falta un identificador de equipo válido.");
 const clubRes=await db.from("career_clubs").select("id,name,short_name,country_code,logo_url,stadium,founded,provider,provider_club_id").eq("id",id).eq("active",true).maybeSingle();
 if(clubRes.error)throw clubRes.error;club=clubRes.data;if(!club)throw Error("No encontramos este equipo en el catálogo.");
 $("clubName").textContent=club.name;renderCrest(club.logo_url);
 /* Titulo y metas con el club real: pestana, historial, lector de
    pantalla y buscador dejan de ver todas las fichas iguales. */
 document.title=club.name+" | Pelota Caliente";
 const md=document.querySelector('meta[name="description"]');
 if(md)md.content="Clasificación, rendimiento y estadísticas de los futbolistas de "+club.name+" en Pelota Caliente.";
 const og=document.querySelector('meta[property="og:title"]');
 if(og)og.content=document.title;
 /* Canonical y og:url con el id: sin esto todas las fichas se
    canonicalizaban a la pagina generica y el buscador no podia
    indexar cada equipo por separado. Solo el id validado; el
    resto de parametros (comp) no entra en la URL canonica. */
 const canonicalUrl=location.origin+location.pathname+"?id="+encodeURIComponent(id);
 const canonical=document.querySelector('link[rel="canonical"]');
 if(canonical)canonical.href=canonicalUrl;
 const ogUrl=document.querySelector('meta[property="og:url"]');
 if(ogUrl)ogUrl.content=canonicalUrl;
 const ogDesc=document.querySelector('meta[property="og:description"]');
 if(ogDesc&&md)ogDesc.content=md.content;
 const twTitle=document.querySelector('meta[name="twitter:title"]');
 if(twTitle)twTitle.content=document.title;
 const twDesc=document.querySelector('meta[name="twitter:description"]');
 if(twDesc&&md)twDesc.content=md.content;
 $("clubMeta").textContent=[countryName(club.country_code),club.stadium,club.founded?"Fundado en "+club.founded:null].filter(Boolean).join(" · ")||"Ficha del club";
 renderStadiumAndHistory();loadClubFacts();loadUpcoming();
 const linkRes=await db.from("career_club_competitions").select("competition_slug,season,group_name").eq("club_id",club.id).order("season",{ascending:false});
 if(linkRes.error)throw linkRes.error;links=linkRes.data||[];
 const compRaw=new URLSearchParams(location.search).get("comp");const compParam=compRaw?compRaw.replace(/^(primera-rfef|segunda-rfef)-g\d+$/,"$1"):null;const preferred=[compParam,...(club.country_code==="ESP"?["laliga","laliga2","primera-rfef","segunda-rfef"]:club.country_code==="ENG"?["premier","championship"]:["champions"])].filter(Boolean);
 links.sort((a,b)=>{const pa=preferred.indexOf(a.competition_slug),pb=preferred.indexOf(b.competition_slug);return (pa<0?99:pa)-(pb<0?99:pb)||String(b.season).localeCompare(String(a.season));});
 const select=$("competitionSelect");select.replaceChildren();
 if(!links.length){renderLeagueTable([],{competition_slug:"",season:"—"});select.disabled=true;select.append(el("option","","Sin competición vinculada"));showStats(null);$("status").textContent="El equipo existe en el catálogo, pero todavía no tiene una competición enlazada.";return}
 links.forEach((link,i)=>{const option=el("option","",(labels[link.competition_slug]||link.group_name||link.competition_slug)+" · "+link.season);option.value=String(i);select.append(option)});
 select.disabled=false;select.addEventListener("change",()=>loadCompetition(links[Number(select.value)]).catch(showError));
 await loadCompetition(links[0]);
}
init().catch(showError);

});
