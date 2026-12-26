/* Con defer, Supabase llega antes de DOMContentLoaded (patron Basket/Fantasy/Juegos/Porra): el parser ya no se para a bajar/ejecutar la libreria y la navegacion inferior aparece sin esperarla. */
document.addEventListener("DOMContentLoaded",()=>{
const SUPABASE_URL="https://dhqyayfjthubyauxfndv.supabase.co",SUPABASE_KEY="sb_publishable_s1ArZIg0iegOt8P9fMtosQ_6mXC48ls";
const db=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY),$=id=>document.getElementById(id);
let teams=[],country="all",favoriteIds=[],user=null,teamsVisible=60;
const localKey="pelota-caliente-favorite-teams",legacyKey="pelota-caliente-favorite-team";
function initials(name){return (name||"PC").split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join("").toUpperCase()}
function showFavorite(){
 const selected=teams.filter(t=>favoriteIds.includes(t.id)),crest=$("favoriteBox").querySelector(".crest");
 $("favoriteName").textContent=selected.length?selected.map(t=>t.name).join(" · "):"Todavía no has elegido equipo";$("finishSelection").disabled=!selected.length;
 $("favoriteHelp").textContent=selected.length?(user?"Tus equipos están guardados en tu cuenta.":"Guardados en este dispositivo. Inicia sesión para sincronizarlos."):"Puedes elegir varios clubes, por ejemplo Real Madrid y Girona.";
 crest.replaceChildren();
 if(!selected.length){crest.textContent="★";return}
 /* Cada escudo favorito es un enlace directo a la ficha del equipo. */
 selected.slice(0,5).forEach(t=>{
  const link=document.createElement("a");link.href="./equipo.html?id="+encodeURIComponent(t.id);link.title="Ver la ficha de "+t.name;link.setAttribute("aria-label",link.title);
  if(t.logo_url){const img=document.createElement("img");img.src=t.logo_url;img.alt="";img.loading="lazy";img.decoding="async";img.onerror=()=>{link.replaceChildren();const f=document.createElement("span");f.className="crest-fallback";f.textContent=initials(t.short_name||t.name);link.append(f)};link.append(img)}
  else{const fallback=document.createElement("span");fallback.className="crest-fallback";fallback.textContent=initials(t.short_name||t.name);link.append(fallback)}
  crest.append(link);
 });
}
async function saveFavorite(id){
 const previous=[...favoriteIds];
 const next=previous.includes(id)?previous.filter(x=>x!==id):[...previous,id];
 favoriteIds=next;
 localStorage.setItem(localKey,JSON.stringify(next));
 if(next.length)localStorage.setItem(legacyKey,next[0]);else localStorage.removeItem(legacyKey);
 showFavorite();render();
 if(user){
  const {error}=await db.from("profiles").update({favorite_team_ids:next,favorite_team_id:next[0]||null}).eq("id",user.id);
  if(error){
   favoriteIds=previous;localStorage.setItem(localKey,JSON.stringify(previous));
   if(previous.length)localStorage.setItem(legacyKey,previous[0]);else localStorage.removeItem(legacyKey);
   showFavorite();render();
   $("status").textContent="No se han podido sincronizar los cambios con tu cuenta. No hemos modificado tus favoritos guardados.";
   return;
  }
  $("status").textContent="¡Tus "+next.length+" equipos favoritos se han guardado en tu cuenta!";
 }else{
  $("status").textContent="Seleccionados "+next.length+" equipos. Inicia sesión para sincronizarlos con tu cuenta.";
 }
}
function render(){const q=$("teamSearch").value.trim().toLocaleLowerCase("es");const found=teams.filter(t=>(country==="all"||t.country_code===country)&&(!q||(t.name+" "+(t.short_name||"")).toLocaleLowerCase("es").includes(q)));const root=$("teamsGrid");root.replaceChildren();if(!found.length){const e=document.createElement("div");e.className="empty";e.textContent="No encontramos ese club en el catálogo actual. Prueba con otro nombre o vuelve más tarde.";root.append(e);return}found.slice(0,teamsVisible).forEach(t=>{const card=document.createElement("article");card.className="team";const badge=document.createElement("a");badge.className="crest";badge.href="./equipo.html?id="+encodeURIComponent(t.id);badge.title="Ver la ficha de "+t.name;badge.setAttribute("aria-label",badge.title);if(t.logo_url){const img=document.createElement("img");img.src=t.logo_url;img.alt="Escudo de "+t.name;img.loading="lazy";img.decoding="async";img.onerror=()=>{badge.textContent=initials(t.short_name||t.name)};badge.append(img)}else badge.textContent=initials(t.short_name||t.name);const info=document.createElement("div");info.className="team-info";const nameLink=document.createElement("a");nameLink.href="./equipo.html?id="+encodeURIComponent(t.id);const name=document.createElement("strong");name.textContent=t.name;nameLink.append(name);const meta=document.createElement("small");meta.textContent=t.country_code||"Club";info.append(nameLink,meta);const button=document.createElement("button");button.textContent=favoriteIds.includes(t.id)?"✓ SELECCIONADO":"+ AÑADIR";if(favoriteIds.includes(t.id))button.className="selected";button.addEventListener("click",()=>saveFavorite(t.id));const statsLink=document.createElement("a");statsLink.className="stats-link";statsLink.href="./equipo.html?id="+encodeURIComponent(t.id);statsLink.textContent="VER FICHA";card.append(badge,info,button,statsLink);root.append(card)});if(found.length>teamsVisible){const more=document.createElement("button");more.type="button";more.className="teams-more";more.textContent="Mostrar más equipos ("+(found.length-teamsVisible)+" restantes)";more.addEventListener("click",()=>{teamsVisible+=60;render()});root.append(more)}}
async function init(){
 try{
  const {data:auth}=await db.auth.getUser();user=auth?.user||null;
  const {data,error}=await db.from("career_clubs").select("id,name,short_name,country_code,logo_url").eq("active",true).order("name").limit(1000);
  if(error)throw error;teams=data||[];
  let local=[];
  try{local=JSON.parse(localStorage.getItem(localKey)||"[]")}catch{}
  if(!Array.isArray(local))local=[];
  if(!local.length){const legacy=localStorage.getItem(legacyKey);if(legacy)local=[legacy]}
  if(user){
   const {data:profile,error:profileError}=await db.from("profiles").select("favorite_team_id,favorite_team_ids").eq("id",user.id).maybeSingle();
   if(profileError)throw profileError;
   favoriteIds=Array.isArray(profile?.favorite_team_ids)&&profile.favorite_team_ids.length?profile.favorite_team_ids:(profile?.favorite_team_id?[profile.favorite_team_id]:[]);
   /* La cuenta autenticada manda: no importar favoritos locales que podrían ser de otra sesión. */
   localStorage.setItem(localKey,JSON.stringify(favoriteIds));
   if(favoriteIds.length)localStorage.setItem(legacyKey,favoriteIds[0]);else localStorage.removeItem(legacyKey);
  }else favoriteIds=local;
  showFavorite();
  const requested=new URLSearchParams(window.location.search).get("buscar");
  if(requested)$("teamSearch").value=requested;
  $("status").textContent=teams.length+" clubes en el catálogo. Puedes buscar y seleccionar varios equipos. Pulsa de nuevo para quitarlos.";
  render();
 }catch(e){
  $("status").textContent="No se pudo cargar o sincronizar el catálogo. "+(e.message||"");
  $("teamsGrid").innerHTML='<div class="empty">El catálogo no está disponible ahora mismo. Vuelve a intentarlo en unos minutos.</div>';
 }
}
$("finishSelection").addEventListener("click",async()=>{if(!favoriteIds.length){$("status").textContent="Selecciona al menos un equipo antes de continuar.";return}const button=$("finishSelection");button.disabled=true;button.textContent="GUARDANDO…";$("status").textContent="Confirmando tus equipos favoritos…";try{localStorage.setItem(localKey,JSON.stringify(favoriteIds));if(favoriteIds.length)localStorage.setItem(legacyKey,favoriteIds[0]);else localStorage.removeItem(legacyKey);if(user){const {error}=await db.from("profiles").update({favorite_team_ids:favoriteIds,favorite_team_id:favoriteIds[0]||null}).eq("id",user.id);if(error)throw error}window.location.href="./index.html"}catch(error){$("status").textContent="No se pudo confirmar la sincronización. Tus equipos siguen guardados en este dispositivo. "+(error.message||"");button.disabled=false;button.textContent="✓ LISTO · VOLVER AL MENÚ"}});$("teamSearch").addEventListener("input",()=>{teamsVisible=60;render()});$("filters").addEventListener("click",e=>{const b=e.target.closest("button[data-country]");if(!b)return;country=b.dataset.country;teamsVisible=60;document.querySelectorAll("#filters button").forEach(x=>x.classList.toggle("active",x===b));render()});db.auth.onAuthStateChange((_event,session)=>{user=session?.user||null;if(user)init()});init();

});
