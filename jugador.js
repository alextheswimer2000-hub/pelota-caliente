const SUPABASE_URL="https://dhqyayfjthubyauxfndv.supabase.co",SUPABASE_KEY="sb_publishable_s1ArZIg0iegOt8P9fMtosQ_6mXC48ls";
const $=id=>document.getElementById(id);
function norm(v){return (v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("es").replace(/[^a-z0-9]+/g," ").trim()}
function addFact(label,value){if(value===null||value===undefined||value==="")return;const box=document.createElement("div");box.className="fact";const l=document.createElement("small");l.textContent=label;const v=document.createElement("strong");v.textContent=value;box.append(l,v);$("facts").append(box)}
function positionName(v){const map={GK:"Portero",DF:"Defensa",MF:"Centrocampista",FW:"Delantero",DC:"Delantero centro",DL:"Delantero",MC:"Centrocampista",MCD:"Mediocentro defensivo",MCO:"Mediapunta",EI:"Extremo izquierdo",ED:"Extremo derecho",LI:"Lateral izquierdo",LD:"Lateral derecho",DFC:"Defensa central",POR:"Portero"};return map[v]||v||"No disponible"}
function countryName(v){if(!v)return "";try{return new Intl.DisplayNames(["es"],{type:"region"}).of(v.toUpperCase())||v}catch(e){return v}}
function ageFrom(date){if(!date)return null;const d=new Date(date+"T00:00:00");if(Number.isNaN(d.getTime()))return null;const now=new Date();let age=now.getFullYear()-d.getFullYear();if(now.getMonth()<d.getMonth()||(now.getMonth()===d.getMonth()&&now.getDate()<d.getDate()))age--;return age}
async function load(){
 const id=new URLSearchParams(location.search).get("id");
 if(!id||!/^[0-9a-f-]{36}$/i.test(id)){$("status").textContent="No se ha indicado un identificador de jugador válido.";return}
 try{
  const headers={apikey:SUPABASE_KEY,Authorization:"Bearer "+SUPABASE_KEY};
  const url=SUPABASE_URL+"/rest/v1/career_players?"+new URLSearchParams({select:"id,name,birth_date,nationality,position,secondary_positions,preferred_foot,height_cm,photo_url,photo_rights_status,current_club_id,metadata",id:"eq."+id,active:"eq.true",limit:"1"});
  const response=await fetch(url,{headers});if(!response.ok)throw Error("No se pudo consultar la ficha.");
  const rows=await response.json();const p=rows[0];if(!p){$("status").textContent="No encontramos este jugador en el catálogo.";return}
  let club=null;if(p.current_club_id){const cr=await fetch(SUPABASE_URL+"/rest/v1/career_clubs?"+new URLSearchParams({select:"id,name,country_code",id:"eq."+p.current_club_id,limit:"1"}),{headers});if(cr.ok){const clubs=await cr.json();club=clubs[0]||null}}
  $("playerName").textContent=p.name;
  /* Titulo y metas con el jugador real (ver equipo.html). */
  document.title=p.name+(club?.name?" · "+club.name:"")+" | Pelota Caliente";
  const md=document.querySelector('meta[name="description"]');
  if(md)md.content="Ficha de "+p.name+": equipo, posición, nacionalidad y datos disponibles en Pelota Caliente.";
  const og=document.querySelector('meta[property="og:title"]');
  if(og)og.content=document.title;
  /* Canonical y og:url con el id validado (ver equipo.html): cada
     ficha es su propia URL indexable, no la pagina generica. */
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
  $("playerSubtitle").textContent=[positionName(p.position),club?.name].filter(Boolean).join(" · ")||"Ficha del catálogo";
  $("initials").textContent=(p.name||"PC").split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase();
  if(p.photo_url&&p.photo_rights_status==="approved"){const img=document.createElement("img");img.src=p.photo_url;img.alt="Fotografía de "+p.name;img.loading="lazy";img.decoding="async";img.onerror=()=>img.remove();$("photoWrap").replaceChildren(img)}
  const chips=[positionName(p.position),club?.name,countryName(p.nationality)].filter(Boolean);
  chips.forEach(t=>{const el=document.createElement("span");el.className="chip";el.textContent=t;$("chips").append(el)});
  addFact("Equipo actual",club?.name);addFact("Posición",positionName(p.position));addFact("Nacionalidad",countryName(p.nationality));addFact("Edad",ageFrom(p.birth_date)!==null?ageFrom(p.birth_date)+" años":(p.metadata?.age? p.metadata.age+" años":null));addFact("Fecha de nacimiento",p.birth_date?new Date(p.birth_date+"T00:00:00").toLocaleDateString("es-ES"):null);addFact("Altura",p.height_cm?p.height_cm+" cm":null);addFact("Pie preferido",p.preferred_foot);addFact("Dorsal",p.metadata?.shirt_number||null);
  if(p.secondary_positions?.length)addFact("Posiciones secundarias",p.secondary_positions.join(", "));
  if(club&&p.current_club_id){$("teamLink").href="./equipo.html?id="+encodeURIComponent(p.current_club_id);$("teamLink").hidden=false}
  $("playerHero").hidden=false;$("details").hidden=false;$("status").textContent="Ficha cargada desde el catálogo de jugadores.";
  try{
   const historyUrl=SUPABASE_URL+"/rest/v1/career_player_match_stats?"+new URLSearchParams({
    select:"competition_slug,season,provider_match_id,match_date,round_label,minutes,goals,assists,expected_goals,expected_assists,rating,raw_stats",
    player_id:"eq."+p.id,
    order:"match_date.asc",
    limit:"300"
   });
   const hr=await fetch(historyUrl,{headers});
   if(!hr.ok)throw Error("No se pudo consultar el historial por partido.");
   const history=await hr.json();
   if(history.length){
    const labels=history.map(x=>x.round_label||x.match_date||"Partido"),metricLabels={rating:"Valoración",goals:"Goles",assists:"Asistencias",minutes:"Minutos",expected_goals:"xG",expected_assists:"xA",tackles:"Entradas",recoveries:"Recuperaciones",interceptions:"Intercepciones",clearances:"Despejes",accurate_passes:"Pases precisos",chances_created:"Ocasiones creadas"},rawMetricKeys={tackles:"matchstats.headers.tackles",recoveries:"recoveries",interceptions:"interceptions",clearances:"clearances",accurate_passes:"accurate_passes",chances_created:"chances_created"};
    const competitionNames={laliga:"LaLiga",laliga2:"LaLiga 2",premier:"Premier League",championship:"Championship",champions:"Champions League"};
    const compSelect=$("historyCompetition"),seasonSelect=$("historySeason"),comps=[...new Set(history.map(x=>x.competition_slug))],seasons=[...new Set(history.map(x=>x.season).filter(Boolean))].sort((a,b)=>b.localeCompare(a));
    comps.forEach(slug=>compSelect.add(new Option(competitionNames[slug]||slug,slug)));
    seasons.forEach(season=>seasonSelect.add(new Option(season,season)));
    if(seasons.length)seasonSelect.value=seasons[0];
    let chart=null,chartLib=null,chartWanted=false;
    /* Chart.js (~200 KB) solo se descarga cuando el grafico se acerca
       a pantalla o el usuario toca un filtro: antes iba con preload +
       defer en cada ficha, compitiendo con los datos del jugador, y
       si el historial llegaba antes que la libreria, drawHistory
       salia sin pintar ni la tabla ni la nota. */
    const ensureChart=()=>{
     if(typeof Chart!=="undefined")return Promise.resolve(true);
     if(chartLib)return chartLib;
     chartLib=new Promise(resolve=>{
      const tag=document.createElement("script");
      tag.src="https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js";
      tag.onload=()=>resolve(true);
      tag.onerror=()=>{chartLib=null;resolve(false)};
      document.head.appendChild(tag);
     });
     return chartLib;
    };
    const filteredHistory=()=>{const comp=compSelect.value,season=seasonSelect.value;return history.filter(x=>(!comp||x.competition_slug===comp)&&(!season||x.season===season))};
    const drawHistory=()=>{
     const data=filteredHistory(),metric=$("historyMetric").value,labels=data.map(x=>x.round_label||x.match_date||"Partido"),values=data.map(x=>{const v=rawMetricKeys[metric]?x.raw_stats?.[rawMetricKeys[metric]]:x[metric];return v===null||v===undefined?null:Number(v)});
     if(typeof Chart!=="undefined"){
      if(chart)chart.destroy();
      const ctx=$("playerHistoryChart").getContext("2d");
      chart=new Chart(ctx,{type:"line",data:{labels,datasets:[{label:metricLabels[metric],data:values,borderColor:"#e5b84b",backgroundColor:"rgba(229,184,75,.14)",borderWidth:2,pointRadius:4,pointBackgroundColor:"#e5b84b",tension:.25,spanGaps:false,fill:true}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:ctx=>metricLabels[metric]+": "+(ctx.parsed.y===null?"Sin dato":ctx.parsed.y)}}},scales:{x:{ticks:{color:"#9ba8ba",maxRotation:35,minRotation:0},grid:{color:"rgba(155,168,186,.08)"}},y:{beginAtZero:true,ticks:{color:"#9ba8ba"},grid:{color:"rgba(155,168,186,.12)"}}}}});
     }else if(chartWanted){
      ensureChart().then(ok=>{if(ok)drawHistory()});
     }
     const rows=$("historyRows");rows.replaceChildren();
     data.slice().reverse().forEach(x=>{const tr=document.createElement("tr"),first=document.createElement("td");first.textContent=(competitionNames[x.competition_slug]||x.competition_slug)+" · "+(x.round_label||"Partido")+(x.match_date?" · "+new Date(x.match_date+"T00:00:00").toLocaleDateString("es-ES"):"");tr.append(first);[x.minutes,x.goals,x.assists,x.expected_goals,x.expected_assists,x.rating].forEach(v=>{const td=document.createElement("td");td.textContent=v===null||v===undefined?"—":String(v);tr.append(td)});rows.append(tr)});
     const finalCount=data.filter(x=>x.rating!==null||x.goals!==null||x.assists!==null||x.minutes!==null).length;
     $("historyNote").textContent=data.length+" registros de partido disponibles; "+finalCount+" con alguna métrica. La evolución se limita a los encuentros guardados por el proveedor y no representa toda la temporada si faltan partidos.";
    };
    const onFilter=()=>{chartWanted=true;drawHistory()};
    $("historyMetric").addEventListener("change",onFilter);compSelect.addEventListener("change",onFilter);seasonSelect.addEventListener("change",onFilter);drawHistory();
    $("historySection").hidden=false;
    if("IntersectionObserver" in window){
     const chartObserver=new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting)){
       chartObserver.disconnect();chartWanted=true;drawHistory();
      }
     },{rootMargin:"400px 0px"});
     chartObserver.observe($("historySection"));
    }else{chartWanted=true;drawHistory()}
   }else{
    $("historyNote").textContent="Todavía no hay historial por partido disponible para este futbolista. Se mostrará cuando la sincronización incorpore sus encuentros.";
    $("historySection").hidden=false;
   }
  }catch(e){console.warn("Historial por partido no disponible",e);$("historyNote").textContent="No se ha podido cargar el historial por partido en este momento."; $("historySection").hidden=false}
  try{
   const statsUrl=SUPABASE_URL+"/rest/v1/career_player_season_stats?"+new URLSearchParams({
    select:"competition_slug,season,appearances,minutes,goals,assists,expected_goals,expected_assists,average_rating,raw_totals,source_updated_at",
    player_id:"eq."+p.id,
    order:"season.desc"
   });
   const sr=await fetch(statsUrl,{headers});
   if(!sr.ok)throw Error("No se pudieron consultar las estadísticas de temporada.");
   const statRows=await sr.json();
   if(statRows.length){
    const labels={appearances:"Partidos",minutes:"Minutos",goals:"Goles",assists:"Asistencias",expected_goals:"Goles esperados (xG)",expected_assists:"Asistencias esperadas (xA)",average_rating:"Valoración media"};
    const fmt=v=>v===null||v===undefined?"—":typeof v==="number"?(Number.isInteger(v)?v.toLocaleString("es-ES"):v.toLocaleString("es-ES",{minimumFractionDigits:2,maximumFractionDigits:2})):String(v);
    const compName=s=>({laliga:"LaLiga",laliga2:"LaLiga 2",champions:"Champions League",premier:"Premier League",championship:"Championship"}[s]||s.replace(/_/g," ").replace(/\b\w/g,x=>x.toUpperCase()));
    const root=$("statsBlocks");
    statRows.forEach(row=>{
     const wrap=document.createElement("article");wrap.className="panel";wrap.style.marginBottom="13px";
     const heading=document.createElement("h3");heading.textContent=compName(row.competition_slug)+" · "+row.season;heading.style.marginTop="0";wrap.append(heading);
     const summary=document.createElement("div");summary.className="facts";
     Object.entries(labels).forEach(([key,label])=>{const box=document.createElement("div");box.className="fact";const l=document.createElement("small");l.textContent=label;const v=document.createElement("strong");v.textContent=fmt(row[key]);box.append(l,v);summary.append(box)});
     wrap.append(summary);
     const raw=row.raw_totals||{},coverage=raw._coverage;
     const metricLabels={yellow_cards:"Tarjetas amarillas",yellow_card:"Tarjetas amarillas",red_cards:"Tarjetas rojas",red_card:"Tarjetas rojas",tackles:"Entradas",total_shots:"Tiros totales",shotsontarget:"Tiros a puerta",shotsofftarget:"Tiros fuera",expected_goals_non_penalty:"xG sin penaltis",expected_goals_on_target_variant:"xG a puerta (xGOT)",xg_and_xa:"xG + xA",chances_created:"Ocasiones creadas",big_chance_created_team_title:"Grandes ocasiones creadas",big_chance_missed_title:"Grandes ocasiones falladas",accurate_passes:"Pases precisos",passes_into_final_third:"Pases al último tercio",long_balls_accurate:"Balones largos precisos",accurate_crosses:"Centros precisos",touches:"Toques",touches_opp_box:"Toques en área rival",dribbles_succeeded:"Regates completados",dispossessed:"Balones perdidos",offsides:"Fueras de juego",corners:"Córneres",fouls:"Faltas cometidas",was_fouled:"Faltas recibidas",duel_won:"Duelos ganados",duel_lost:"Duelos perdidos",ground_duels_won:"Duelos terrestres ganados",aerials_won:"Duelos aéreos ganados",interceptions:"Intercepciones",clearances:"Despejes",headed_clearance:"Despejes de cabeza",defensive_actions:"Acciones defensivas",recoveries:"Recuperaciones",shot_blocks:"Bloqueos",blocked_shots:"Tiros bloqueados",dribbled_past:"Regateado por rival",errors_led_to_goal:"Errores que acabaron en gol",errors_led_to_shot:"Errores que acabaron en tiro",penalties_won:"Penaltis provocados",missed_penalty:"Penaltis fallados",owngoal:"Goles en propia puerta",shots_woodwork:"Tiros al poste",saves:"Paradas",saves_inside_box:"Paradas dentro del área",goals_conceded:"Goles encajados",goals_prevented:"Goles evitados",keeper_diving_save:"Paradas en estirada",keeper_high_claim:"Balones aéreos blocados",keeper_sweeper:"Acciones de portero líbero",punches:"Despejes de puños",physical_metrics_distance_covered:"Distancia recorrida",physical_metrics_running:"Distancia corriendo",physical_metrics_sprinting:"Distancia esprintando",physical_metrics_topspeed:"Velocidad máxima",physical_metrics_number_of_sprints:"Número de esprints",fantasy_points:"Puntos fantasy",fantasy_assists:"Asistencias fantasy",clearance_off_the_line:"Despejes bajo palos",last_man_tackle:"Entradas como último hombre",conceded_penalties:"Penaltis cometidos",player_throws:"Saques de banda"};
     const duplicated=new Set(["minutes_played","goals","assists","expected_goals","expected_assists","rating_title"]);
     const details=Object.entries(raw).filter(([key,value])=>!key.startsWith("_")&&!duplicated.has(key)&&typeof value==="number"&&Number.isFinite(value));
     if(details.length){const sub=document.createElement("h4");sub.textContent="Desglose de rendimiento";sub.style.margin="20px 0 10px";wrap.append(sub);const grid=document.createElement("div");grid.className="facts";details.forEach(([key,value])=>{const box=document.createElement("div");box.className="fact";const l=document.createElement("small");l.textContent=metricLabels[key]||key.replace(/[._]/g," ").replace(/\b\w/g,x=>x.toUpperCase());const v=document.createElement("strong");v.textContent=fmt(value);box.append(l,v);grid.append(box)});wrap.append(grid)}
     if(coverage){const note=document.createElement("p");note.className="status";note.textContent="Cobertura: "+(coverage.matches_with_player_stats??"—")+" de "+(coverage.matches_finished??"—")+" partidos con estadísticas disponibles.";wrap.append(note)}
     root.append(wrap);
    });
    const updated=statRows.map(x=>x.source_updated_at).filter(Boolean).sort().at(-1);
    $("statsNote").textContent="Estadísticas de temporada procedentes de PitchAPI (proveedor externo; no fuente oficial de la competición). Los campos sin dato aparecen como «—»."+(updated?" Última actualización: "+new Date(updated).toLocaleString("es-ES")+".":"");
    $("statsSection").hidden=false;
   }else{
    $("statsNote").textContent="Todavía no hay estadísticas de temporada disponibles para este jugador.";
   }
  }catch(e){console.warn("Estadísticas de temporada no disponibles",e)}
  try{const nr=await fetch("./noticias.json");if(nr.ok){const data=await nr.json();const key=norm(p.name);const matches=(data.noticias||[]).filter(n=>norm([n.titulo,n.resumen].join(" ")).includes(key)).slice(0,6);if(matches.length){matches.forEach(n=>{const a=document.createElement("a");a.className="news-card";a.href=n.enlace||"#";a.target="_blank";a.rel="noopener noreferrer";const title=document.createElement("strong");title.textContent=n.titulo;const meta=document.createElement("small");meta.textContent=[n.medio,n.fecha?new Date(n.fecha).toLocaleDateString("es-ES"):""].filter(Boolean).join(" · ");a.append(title,meta);$("news").append(a)});$("newsSection").hidden=false}else{$("news").append(Object.assign(document.createElement("div"),{className:"empty",textContent:"No hay noticias recientes que mencionen expresamente a este jugador."}));$("newsSection").hidden=false}}}catch(e){console.warn("Noticias relacionadas no disponibles",e)}
 }catch(e){$("status").textContent="No se ha podido cargar la ficha ahora mismo. Inténtalo de nuevo más tarde.";console.error(e)}
}
load();
