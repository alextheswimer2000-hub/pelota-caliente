/* Pelota Caliente · Opinión propia
 * Alimenta la sección editorial desde opiniones.json sin mezclarla con noticias RSS.
 */
(()=>{
 const root=document.querySelector(".pc-opinion-zone");
 if(!root)return;
 const endpoint="./opiniones.json";
 const safeUrl=value=>{
  try{const u=new URL(String(value||""),location.href);return ["https:","http:"].includes(u.protocol)?u.href:""}catch{return ""}
 };
 const addText=(parent,tag,className,value)=>{
  const el=document.createElement(tag);if(className)el.className=className;el.textContent=String(value||"");parent.append(el);return el;
 };
 async function loadOpinions(){
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),10000);
  try{
   const response=await fetch(endpoint,{cache:"no-cache",signal:controller.signal});
   if(!response.ok)throw new Error("No se pudo consultar el archivo editorial");
   const payload=await response.json();
   const entries=(Array.isArray(payload)?payload:(payload.opiniones||[]))
    .filter(item=>item&&typeof item.titulo==="string"&&item.titulo.trim())
    .sort((a,b)=>(Date.parse(b.fecha)||0)-(Date.parse(a.fecha)||0))
    .slice(0,3);
   if(!entries.length)return;
   const list=document.createElement("div");list.className="pc-opinion-list";
   entries.forEach(item=>{
    const article=document.createElement("article");article.className="pc-opinion-card";
    if(item.imagen){const imageUrl=safeUrl(item.imagen);if(imageUrl){const image=document.createElement("img");image.src=imageUrl;image.alt="";image.loading="lazy";image.decoding="async";article.append(image)}}
    const copy=document.createElement("div");copy.className="pc-opinion-card-copy";
    const date=Date.parse(item.fecha);
    addText(copy,"span","pc-opinion-date",Number.isFinite(date)?new Intl.DateTimeFormat("es-ES",{day:"numeric",month:"short",year:"numeric"}).format(date):"OPINIÓN");
    addText(copy,"h3","",item.titulo.trim());
    if(item.autor)addText(copy,"p","pc-opinion-author","Por "+item.autor);
    if(item.resumen)addText(copy,"p","pc-opinion-summary",item.resumen);
    if(typeof item.contenido==="string"&&item.contenido.trim()){
     const toggle=addText(copy,"button","pc-opinion-toggle","Leer crónica completa");
     toggle.type="button";toggle.setAttribute("aria-expanded","false");
     const body=document.createElement("div");body.className="pc-opinion-body";body.hidden=true;
     item.contenido.trim().split(/\n\s*\n/).map(paragraph=>paragraph.trim()).filter(Boolean).forEach(paragraph=>addText(body,"p","",paragraph));
     toggle.addEventListener("click",()=>{const opening=body.hidden;body.hidden=!opening;toggle.setAttribute("aria-expanded",String(opening));toggle.textContent=opening?"Cerrar crónica":"Leer crónica completa"});
     copy.append(body);
    }
    const href=safeUrl(item.enlace);
    if(href){const link=addText(copy,"a","pc-opinion-link","Leer análisis ↗");link.href=href;link.target="_blank";link.rel="noopener noreferrer"}
    article.append(copy);list.append(article);
   });
   const empty=root.querySelector(".pc-opinion-empty");if(empty)empty.remove();
   const old=root.querySelector(".pc-opinion-list");if(old)old.remove();
   root.append(list);
  }catch(error){
   console.warn("Nuestra opinión:",error);
   const old=root.querySelector(".pc-opinion-empty");if(old)old.remove();
   const notice=document.createElement("div");notice.className="pc-opinion-empty";
   const copy=document.createElement("div");
   addText(copy,"strong","","No se han podido cargar las opiniones.");
   addText(copy,"p","","Comprueba la conexión e inténtalo de nuevo.");
   const retry=addText(copy,"button","pc-opinion-toggle","Reintentar");retry.type="button";retry.addEventListener("click",loadOpinions);
   notice.append(copy);root.append(notice);
  }finally{clearTimeout(timeout)}
 }
 loadOpinions();
})();
