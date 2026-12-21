(()=>{let started=false;const load=()=>{if(started)return;started=true;const seq=["./community-points.js","./community-rewards.js"];const next=()=>{const src=seq.shift();if(!src){window.dispatchEvent(new Event("pelota:need-supabase"));return}const t=document.createElement("script");t.src=src;t.onload=next;t.onerror=next;document.head.appendChild(t)};next()};window.addEventListener("pelota:need-supabase",()=>{if(!started)load()});document.addEventListener("click",e=>{if(e.target.closest&&e.target.closest("#account-open,#live-chat-launcher"))load()},{capture:true});let hasSession=false;try{hasSession=Object.keys(localStorage).some(k=>/^sb-.*-auth-token$/.test(k))}catch(e){}if(hasSession||/access_token=|type=(signup|recovery|magiclink|invite)/.test(location.hash))load()})();
(()=>{const mark=img=>{if(!(img instanceof HTMLImageElement)||img.closest(".featured")||img.loading==="eager"||img.fetchPriority==="high"||img.hasAttribute("data-pc-eager"))return;img.loading="lazy";img.decoding="async"};document.querySelectorAll("img").forEach(mark);if("MutationObserver" in window){const observer=new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(node=>{if(node.nodeType!==1)return;if(node.matches?.("img"))mark(node);node.querySelectorAll?.("img").forEach(mark)})));observer.observe(document.body,{childList:true,subtree:true});}})();
(function(){/* Marcadores/clasificaciones ya estan en el precache del SW:
   precargarlas en idle no aportaba nada. En su lugar, las fichas
   de equipo y jugador (destino de cada escudo/nombre, fuera del
   precache por peso): quedan en cache para el primer toque y
   para abrirlas sin red. Equipo (v91) y jugador (v103) ya van en CSS/JS cacheables:
   se precargan tambien o sin red abririan sin estilos ni script. Mismo peso aprox. que antes en gzip. */
var pages=["equipo.html","jugador.html"];var assets=[["equipo.css","style"],["equipo.js","script"],["jugador.css","style"],["jugador.js","script"]];
function prefetch(){var c=navigator.connection;if(c&&(c.saveData||/2g|3g/.test(c.effectiveType||"")))return;pages.forEach(function(p){var l=document.createElement("link");l.rel="prefetch";l.as="document";try{l.fetchPriority="low";}catch(e){}l.href="./"+p;document.head.appendChild(l);});assets.forEach(function(a){var l=document.createElement("link");l.rel="prefetch";l.as=a[1];try{l.fetchPriority="low";}catch(e){}l.href="./"+a[0];document.head.appendChild(l);});}
if("requestIdleCallback" in window)requestIdleCallback(prefetch,{timeout:4000});else setTimeout(prefetch,2500);})();
(function(){var zonas=document.querySelectorAll(".zona-baloncesto");if(!zonas.length)return;
function aplicar(){var h=location.hash;document.body.classList.toggle("en-baloncesto",h==="#baloncesto"||h==="#nba"||h==="#acb"||h==="#euroliga");}
window.addEventListener("hashchange",aplicar);aplicar();
if("IntersectionObserver" in window){var dentro=new Set();var obs=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting)dentro.add(e.target);else dentro.delete(e.target);});document.body.classList.toggle("en-baloncesto",dentro.size>0);},{rootMargin:"-35% 0px -45% 0px"});zonas.forEach(function(z){obs.observe(z);});}})();
(function(){
 const basketballHashes=new Set(['#baloncesto','#nba','#acb','#euroliga']);
 function syncBasketballView(){
  const active=basketballHashes.has((location.hash||'').toLowerCase());
  document.body.classList.toggle('vista-baloncesto',active);
  document.querySelectorAll('header nav a[href="#baloncesto"],header nav a[href="#nba"],header nav a[href="#acb"],header nav a[href="#euroliga"]').forEach(function(link){
   const selected=active&&link.getAttribute('href').toLowerCase()===(location.hash||'').toLowerCase();
   if(selected)link.setAttribute('aria-current','page');else if(link.closest('header'))link.removeAttribute('aria-current');
  });
 }
 window.addEventListener('hashchange',syncBasketballView);
 document.addEventListener('DOMContentLoaded',syncBasketballView);
 syncBasketballView();
})();
(function(){
 const tabs=Array.from(document.querySelectorAll("[data-basket-tab]"));
 const panels=Array.from(document.querySelectorAll("[data-basket-panel]"));
 if(!tabs.length||!panels.length)return;
 const hashToPanel={"#nba":"panel-basket-nba","#acb":"panel-basket-acb","#euroliga":"panel-basket-euroliga","#baloncesto":"panel-basket-general"};
 function activate(panelId,focus){
  tabs.forEach(function(tab){const selected=tab.dataset.basketTab===panelId;tab.classList.toggle("active",selected);tab.setAttribute("aria-selected",String(selected));tab.tabIndex=selected?0:-1;if(selected&&focus)tab.focus();});
  panels.forEach(function(panel){panel.hidden=panel.id!==panelId;});
 }
 tabs.forEach(function(tab){tab.addEventListener("click",function(){activate(tab.dataset.basketTab,false);});});
 const tablist=document.querySelector(".basket-tabs");
 tablist.addEventListener("keydown",function(event){
  if(!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
  event.preventDefault();const current=tabs.indexOf(document.activeElement);
  const next=event.key==="Home"?0:event.key==="End"?tabs.length-1:(current+(event.key==="ArrowRight"?1:-1)+tabs.length)%tabs.length;
  activate(tabs[next].dataset.basketTab,true);
 });
 function syncHash(){activate(hashToPanel[(location.hash||"").toLowerCase()]||"panel-basket-general",false);}
 window.addEventListener("hashchange",syncHash);syncHash();
})();
