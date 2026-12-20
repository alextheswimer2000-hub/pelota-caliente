const $=id=>document.getElementById(id);
function dateText(value){const d=new Date(value);return Number.isNaN(d.getTime())?"Fecha no disponible":d.toLocaleString("es-ES",{dateStyle:"medium",timeStyle:"short"})}
function render(data){
 const sources=Array.isArray(data.fuentes)?data.fuentes:[];
 const good=sources.filter(x=>x.estado==="Correcto");
 const bad=sources.filter(x=>x.estado!=="Correcto");
 $("total").textContent=Number(data.total_noticias??(data.noticias||[]).length);
 $("working").textContent=good.length+"/"+sources.length;
 $("issues").textContent=bad.length;
 $("undated").textContent=Number(data.sin_fecha_descartadas||0);
 const updated=new Date(data.ultima_actualizacion),age=Date.now()-updated.getTime();
 $("updated").textContent="Última ejecución: "+dateText(data.ultima_actualizacion)+" · "+(age>45*60*1000?"La actualización lleva más de 45 minutos sin renovarse.": "Actualización reciente.");
 $("updated").className=age>45*60*1000?"muted warn":"muted ok";
 const active=$("active-alerts");active.replaceChildren();
 const current=Array.isArray(data.incidencias_activas)?data.incidencias_activas:[];
 if(!current.length){const ok=document.createElement("article");ok.className="source";ok.textContent="No hay incidencias activas detectadas en la última ejecución.";active.append(ok)}
 current.forEach(item=>{const card=document.createElement("article");card.className="source";const head=document.createElement("div");head.className="source-head";const name=document.createElement("h3");name.textContent=item.medio||"Fuente";const status=document.createElement("span");status.className="pill warn";status.textContent=item.estado||"Incidencia";head.append(name,status);card.append(head);if(item.detalle){const detail=document.createElement("p");detail.className="muted";detail.textContent=item.detalle;card.append(detail)}active.append(card)});
 const history=$("alert-history");history.replaceChildren();
 const events=Array.isArray(data.historial_alertas)?data.historial_alertas:[];
 if(!events.length){history.textContent="Todavía no hay cambios de estado registrados desde que se activó el sistema de alertas."}
 events.slice(0,20).forEach(item=>{const card=document.createElement("article");card.className="source";const head=document.createElement("div");head.className="source-head";const name=document.createElement("h3");name.textContent=item.medio||"Fuente";const status=document.createElement("span");status.className="pill "+(item.tipo==="recuperacion"?"ok":"warn");status.textContent=item.tipo==="recuperacion"?"RECUPERADA":"INCIDENCIA";head.append(name,status);card.append(head);const detail=document.createElement("small");detail.textContent=dateText(item.fecha)+" · "+(item.estado||"");card.append(detail);history.append(card)});
 const root=$("sources");root.replaceChildren();
 sources.forEach(item=>{
  const card=document.createElement("article");card.className="source";
  const head=document.createElement("div");head.className="source-head";
  const name=document.createElement("h3");name.textContent=item.medio||"Fuente sin nombre";
  const status=document.createElement("span");status.className="pill "+(item.estado==="Correcto"?"ok":"warn");status.textContent=item.estado||"Sin estado";
  head.append(name,status);card.append(head);
  const detail=document.createElement("small");detail.textContent=Number(item.noticias||0)+" noticias válidas";
  card.append(detail);
  if(item.detalle){const error=document.createElement("p");error.className="muted";error.textContent=item.detalle;card.append(error)}
  root.append(card);
 });
 if(!sources.length)root.textContent="El informe todavía no contiene datos de fuentes.";
}
async function load(){
 $("refresh").disabled=true;
 try{const response=await fetch("./noticias.json?estado="+Date.now(),{cache:"no-store"});if(!response.ok)throw Error("No se pudo leer el informe ("+response.status+").");render(await response.json())}
 catch(error){$("updated").textContent=error.message;$("updated").className="muted bad";$("sources").textContent="No se ha podido cargar el estado. Inténtalo de nuevo en unos segundos."}
 finally{$("refresh").disabled=false}
}
$("refresh").addEventListener("click",load);load();
