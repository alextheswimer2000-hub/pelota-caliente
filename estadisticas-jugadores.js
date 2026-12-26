/* Con defer, Supabase llega antes de DOMContentLoaded (patron Basket/Fantasy/Juegos/Porra): el parser ya no se para a bajar/ejecutar la libreria y la navegacion inferior aparece sin esperarla. */
document.addEventListener("DOMContentLoaded",()=>{
const SUPABASE_URL="https://dhqyayfjthubyauxfndv.supabase.co",SUPABASE_KEY="sb_publishable_s1ArZIg0iegOt8P9fMtosQ_6mXC48ls",db=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY),$=id=>document.getElementById(id);
const competitions={laliga:"LaLiga",laliga2:"LaLiga 2",premier:"Premier League",championship:"Championship",champions:"Champions League","primera-rfef":"Primera RFEF","segunda-rfef":"Segunda RFEF"},metricNames={goals:"Máximos goleadores",assists:"Máximos asistentes",minutes:"Más minutos",appearances:"Más partidos",average_rating:"Mejor valoración",expected_goals:"Mayor xG","matchstats.headers.tackles":"Más entradas",recoveries:"Más recuperaciones",interceptions:"Más intercepciones",clearances:"Más despejes",accurate_passes:"Más pases precisos",chances_created:"Más ocasiones creadas"},metricLabels={goals:"GOLES",assists:"ASISTENCIAS",minutes:"MINUTOS",appearances:"PARTIDOS",average_rating:"VALORACIÓN",expected_goals:"xG","matchstats.headers.tackles":"ENTRADAS",recoveries:"RECUPERACIONES",interceptions:"INTERCEPCIONES",clearances:"DESPEJES",accurate_passes:"PASES PRECISOS",chances_created:"OCASIONES"};
let allRows=[],activeMetric="goals";
let roundRows=[];
/* fmt/setStatus no estaban definidos en ningun script de la pagina: load() moria con ReferenceError antes de pintar. Mismo formato que jugador.js. */
const fmt=v=>v===null||v===undefined?"—":typeof v==="number"?(Number.isInteger(v)?v.toLocaleString("es-ES"):v.toLocaleString("es-ES",{minimumFractionDigits:2,maximumFractionDigits:2})):String(v);
function setStatus(text,error){const node=$("status");if(node){node.textContent=text||"";node.classList.toggle("error",!!error)}}
/* Rendimiento tras #333: ranking por tandas de 30 (antes 100 filas de golpe) con tope 100, y firma del conjunto del comparador para no reconstruir sus dos desplegables si no cambia. */
let rankingVisible=30,compareSignature=null;
function renderRoundRanking(){
 const date=$("roundSelect").value,metric=$("roundMetric").value,root=$("roundBody");
 const rankField=({goals:"goals_rank",assists:"assists_rank",rating:"rating_rank"})[metric];
 const rows=roundRows.filter(x=>x.match_date===date&&x[metric]!==null&&x[metric]!==undefined&&(!rankField||x[rankField]!==null)).sort((a,b)=>(rankField?(Number(a[rankField])-Number(b[rankField])):(Number(b[metric])-Number(a[metric])))||a.player_name.localeCompare(b.player_name,"es"));
 root.replaceChildren();
 if(!rows.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=6;td.className="empty";td.textContent="No hay valores disponibles para esta métrica en la fecha seleccionada.";tr.append(td);root.append(tr);return}
 rows.slice(0,30).forEach((p,i)=>{const tr=document.createElement("tr");const rankValue=rankField?p[rankField]:i+1;[rankValue].forEach(v=>{const td=document.createElement("td");td.className="rank";td.textContent=v;tr.append(td)});const name=document.createElement("td"),a=document.createElement("a");a.className="player";a.href="./jugador.html?id="+encodeURIComponent(p.player_id);a.textContent=p.player_name;name.append(a);tr.append(name);[p.minutes,p.goals,p.assists,p.rating].forEach(v=>{const td=document.createElement("td");td.className="num";td.textContent=fmt(v);tr.append(td)});root.append(tr)});
}

async function loadRoundRankings(comp,season){
 const rows=[],pageSize=1000;
 for(let offset=0;offset<20000;offset+=pageSize){
  const {data,error}=await db.from("career_player_match_rankings")
   .select("player_id,player_name,competition_slug,season,match_date,round_label,minutes,goals,assists,rating,expected_goals,expected_assists,goals_rank,assists_rank,rating_rank")
   .eq("competition_slug",comp).eq("season",season)
   .order("match_date",{ascending:false}).range(offset,offset+pageSize-1);
  if(error)throw error;
  const batch=data||[];rows.push(...batch);
  if(batch.length<pageSize)break;
 }
 roundRows=rows;
 const select=$("roundSelect");select.replaceChildren();
 const dates=[...new Set(roundRows.map(x=>x.match_date).filter(Boolean))];
 dates.forEach(date=>{
  const entry=roundRows.find(x=>x.match_date===date);
  const label=entry?.round_label&&entry.round_label!=="Partido "+date?entry.round_label:"Partido";
  const option=document.createElement("option");option.value=date;
  option.textContent=label+" · "+new Date(date+"T00:00:00").toLocaleDateString("es-ES");
  select.append(option);
 });
 if(dates.length){select.value=dates[0];$("roundCount").textContent=dates.length+" fechas · "+roundRows.length+" registros";renderRoundRanking();}
 else{
  const option=document.createElement("option");option.value="";option.textContent="Sin fechas disponibles";select.append(option);
  $("roundCount").textContent="Sin partidos registrados";
  $("roundBody").innerHTML='<tr><td colspan="6" class="empty">No hay estadísticas de partido para esta competición y temporada.</td></tr>';
 }
}

function currentRows(){const pos=$("position").value,q=$("search").value.trim().toLocaleLowerCase("es");return allRows.filter(x=>(!pos||x.position===pos)&&(!q||x.name.toLocaleLowerCase("es").includes(q)||String(x.club||"").toLocaleLowerCase("es").includes(q)))}
function render(reset=true){
 if(reset)rankingVisible=30;
 const rows=currentRows(),sorted=[...rows].sort((a,b)=>(Number(b[activeMetric])||0)-(Number(a[activeMetric])||0)||a.name.localeCompare(b.name,"es"));
 $("playerCount").textContent=fmt(rows.length);$("goalCount").textContent=fmt(rows.reduce((n,x)=>n+(Number(x.goals)||0),0));$("assistCount").textContent=fmt(rows.reduce((n,x)=>n+(Number(x.assists)||0),0));
 $("rankingTitle").textContent=metricNames[activeMetric];$("valueHeading").textContent=metricLabels[activeMetric];const body=$("rankingBody");body.replaceChildren();
 if(!sorted.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=6;td.className="empty";td.textContent="No hay estadísticas disponibles para esta selección.";tr.append(td);body.append(tr)}
 const rankingTotal=Math.min(sorted.length,100);
 sorted.slice(0,Math.min(rankingVisible,100)).forEach((p,i)=>{const tr=document.createElement("tr"),rank=document.createElement("td");rank.className="rank";rank.textContent=i+1;tr.append(rank);const td=document.createElement("td"),a=document.createElement("a");a.className="player";a.href="./jugador.html?id="+encodeURIComponent(p.player_id);a.textContent=p.name;const club=document.createElement("small");club.className="club";club.textContent=p.club||"Equipo no disponible";td.append(a,club);tr.append(td);const position=document.createElement("td");position.textContent=({POR:"POR",DFC:"DEF",MC:"MED",DC:"DEL"})[p.position]||"—";tr.append(position);[p.appearances,p.minutes,p[activeMetric]].forEach(v=>{const cell=document.createElement("td");cell.className="num";cell.textContent=fmt(v);tr.append(cell)});body.append(tr)});
 if(rankingTotal>rankingVisible){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=6;td.className="ranking-more-cell";const more=document.createElement("button");more.type="button";more.className="ranking-more";more.textContent="Mostrar más jugadores ("+(rankingTotal-rankingVisible)+" restantes)";more.addEventListener("click",()=>{rankingVisible+=30;render(false)});td.append(more);tr.append(td);body.append(tr)}
 const opts=sorted.slice().sort((a,b)=>a.name.localeCompare(b.name,"es")),signature=opts.map(p=>p.player_id+"|"+p.name+"|"+(p.club||"")).join("\n");
 if(signature!==compareSignature){compareSignature=signature;for(const id of ["compareA","compareB"]){const select=$(id),previous=select.value;select.replaceChildren(new Option("Selecciona un futbolista",""));opts.forEach(p=>select.add(new Option(p.name+" · "+(p.club||"—"),p.player_id)));if(opts.some(p=>p.player_id===previous))select.value=previous}}
 renderCompare();
}
function renderCompare(){
 const a=allRows.find(x=>x.player_id===$("compareA").value),b=allRows.find(x=>x.player_id===$("compareB").value),root=$("compareResults");root.replaceChildren();
 if(!a||!b){const e=document.createElement("div");e.className="empty";e.textContent="Selecciona dos futbolistas para ver la comparación.";root.append(e);return}
 const metrics=[["Goles","goals"],["Asistencias","assists"],["Minutos","minutes"],["Partidos","appearances"],["xG","expected_goals"],["xA","expected_assists"],["Valoración","average_rating"],["Entradas","matchstats.headers.tackles"],["Recuperaciones","recoveries"],["Intercepciones","interceptions"],["Despejes","clearances"],["Pases precisos","accurate_passes"]];
 for(const [label,key] of metrics){
  const validA=a[key]!==null&&a[key]!==undefined&&Number.isFinite(Number(a[key])),validB=b[key]!==null&&b[key]!==undefined&&Number.isFinite(Number(b[key])),av=validA?Number(a[key]):0,bv=validB?Number(b[key]):0,max=Math.max(validA?av:0,validB?bv:0,1);
  const card=document.createElement("div");card.className="compare-stat";
  const small=document.createElement("small");small.textContent=label;
  const strong=document.createElement("strong");strong.textContent=(validA?fmt(av):"—")+" / "+(validB?fmt(bv):"—");
  const names=document.createElement("div");names.className="compare-names";const nameA=document.createElement("span"),nameB=document.createElement("span");nameA.textContent=a.name;nameB.textContent=b.name;names.append(nameA,nameB);
  const trackA=document.createElement("div");trackA.className="compare-track";const fillA=document.createElement("div");fillA.className="compare-fill";fillA.style.width=(validA?Math.max(0,av)/max*100:0)+"%";trackA.append(fillA);
  const trackB=document.createElement("div");trackB.className="compare-track";const fillB=document.createElement("div");fillB.className="compare-fill b";fillB.style.width=(validB?Math.max(0,bv)/max*100:0)+"%";trackB.append(fillB);
  card.append(small,strong,names,trackA,trackB);root.append(card);
 }
}
async function load(){
 setStatus("Cargando estadísticas de "+competitions[$("competition").value]+"…");
 $("rankingBody").innerHTML='<tr><td colspan="6" class="empty">Consultando datos…</td></tr>';
 const comp=$("competition").value;
 const seasonRes=await db.from("career_player_season_stats").select("season").eq("competition_slug",comp).order("season",{ascending:false}).limit(1).maybeSingle();
 if(seasonRes.error)throw seasonRes.error;
 const season=seasonRes.data?.season;
 if(!season){
  allRows=[];roundRows=[];$("seasonLabel").textContent="Sin temporada";
  $("source").textContent=competitions[comp]+" · Todavía no hay estadísticas de jugadores sincronizadas para esta competición. No se muestran cifras inventadas.";
  $("roundCount").textContent="Sin partidos registrados";
  $("roundSelect").replaceChildren(new Option("Sin fechas disponibles",""));
  $("roundBody").innerHTML='<tr><td colspan="6" class="empty">No hay estadísticas de partido para esta competición.</td></tr>';
  render();setStatus("No hay estadísticas de temporada disponibles para "+competitions[comp]+".");return;
 }
 const [statsRes,playersRes,clubsRes]=await Promise.all([
  db.from("career_player_season_stats").select("player_id,appearances,minutes,goals,assists,expected_goals,expected_assists,average_rating,raw_totals,source,source_updated_at").eq("competition_slug",comp).eq("season",season).order("goals",{ascending:false}).range(0,1999),
  db.from("career_players").select("id,name,position,current_club_id,active").eq("active",true).limit(4000),
  db.from("career_clubs").select("id,name").eq("active",true).limit(1500)
 ]);
 if(statsRes.error)throw statsRes.error;if(playersRes.error)throw playersRes.error;if(clubsRes.error)throw clubsRes.error;
 const players=new Map((playersRes.data||[]).map(p=>[p.id,p])),clubs=new Map((clubsRes.data||[]).map(c=>[c.id,c.name]));
 allRows=(statsRes.data||[]).map(s=>{const p=players.get(s.player_id);if(!p)return null;const raw=s.raw_totals||{};return {...s,player_id:p.id,name:p.name,position:p.position,club:clubs.get(p.current_club_id)||"",total_shots:raw.total_shots??raw.shots??null,"matchstats.headers.tackles":raw["matchstats.headers.tackles"]??null,recoveries:raw.recoveries??null,interceptions:raw.interceptions??null,clearances:raw.clearances??null,accurate_passes:raw.accurate_passes??null,chances_created:raw.chances_created??null}}).filter(Boolean);
 const latest=statsRes.data?.map(x=>x.source_updated_at).filter(Boolean).sort().at(-1);
 $("seasonLabel").textContent="Temporada "+season;const statSource=(statsRes.data||[]).map(x=>x.source).filter(Boolean)[0];$("source").textContent="Fuente: "+(statSource||"PitchAPI (proveedor externo)")+" · "+competitions[comp]+" · Temporada "+season+" · "+allRows.length+" registros de futbolistas"+(latest?" · Actualizado: "+new Date(latest).toLocaleString("es-ES"):"")+". Los datos ausentes no se estiman."+((comp==="primera-rfef"||comp==="segunda-rfef")?" Cobertura parcial: solo futbolistas presentes en los rankings de máximos de BDFutbol (goleadores, minutos, tarjetas), no todas las plantillas.":"");
 const defensiveCoverage=allRows.filter(x=>x.recoveries!==null&&x.recoveries!==undefined).length;$("source").textContent+=" Cobertura de estadísticas defensivas: "+defensiveCoverage+" de "+allRows.length+" futbolistas con registro en esta competición.";
 render();await loadRoundRankings(comp,season);setStatus("Estadísticas cargadas. Mostrando datos disponibles de "+competitions[comp]+" · "+season+".");
}
$("competition").addEventListener("change",()=>load().catch(e=>setStatus("No se pudieron cargar los datos: "+e.message,true)));
$("roundSelect").addEventListener("change",renderRoundRanking);$("roundMetric").addEventListener("change",renderRoundRanking);
$("position").addEventListener("change",()=>render());$("search").addEventListener("input",()=>render());$("compareA").addEventListener("change",renderCompare);$("compareB").addEventListener("change",renderCompare);
document.querySelectorAll("[data-metric]").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll("[data-metric]").forEach(x=>x.classList.toggle("active",x===b));activeMetric=b.dataset.metric;render()}));
load().catch(e=>setStatus("No se pudieron cargar las estadísticas: "+e.message,true));

});
