/* Pelota Caliente — navegación compartida: marca activa la pestaña de
   la barra inferior y abre/cierra el menú lateral (drawer) de las 7
   páginas principales. En Modo Carrera el drawer lleva botones de
   pestaña (data-pc-drawer-tab) que llaman a renderWorkspaceTab si la
   página la define; en el resto son enlaces y ese bloque no actúa.
   Se carga al final del body, tras el markup del drawer. */
(()=>{const here=location.pathname.split("/").pop()||"index.html";document.querySelectorAll("#pcSiteNav a").forEach(a=>a.classList.toggle("active",a.dataset.pc===here));})();
(function(){var b=document.getElementById("pcDrawerBtn"),d=document.getElementById("pcDrawer"),k=document.getElementById("pcDrawerBackdrop");
function t(o){d.classList.toggle("open",o);k.classList.toggle("open",o);b.setAttribute("aria-expanded",o?"true":"false");if(o)d.removeAttribute("inert");else d.setAttribute("inert","")}
b.addEventListener("click",function(){t(true)});k.addEventListener("click",function(){t(false)});document.addEventListener("keydown",function(e){if(e.key==="Escape")t(false)});d.addEventListener("click",function(e){
var x=e.target.closest("[data-pc-drawer-tab]");if(!x)return;
d.querySelectorAll("button").forEach(function(y){y.classList.toggle("active",y===x)});
t(false);
if(typeof renderWorkspaceTab==="function")renderWorkspaceTab(x.dataset.pcDrawerTab);
window.scrollTo({top:0,behavior:"smooth"});
});
})();
