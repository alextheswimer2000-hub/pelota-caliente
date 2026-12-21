(()=>{const bar=document.getElementById("pcBottomNav"),ws=document.getElementById("careerWorkspace");if(!bar||!ws)return;
const sync=()=>{const open=!ws.classList.contains("hidden");bar.classList.toggle("visible",open);document.body.classList.toggle("pc-workspace-open",open);
 const active=document.querySelector("#workspaceTabs button.active")?.dataset.tab;
 bar.querySelectorAll("button").forEach(b=>b.classList.toggle("active",b.dataset.pcTab===active&&!b.dataset.pcPlay));};
new MutationObserver(sync).observe(ws,{attributes:true,attributeFilter:["class"]});
new MutationObserver(sync).observe(document.getElementById("workspaceTabs"),{attributes:true,subtree:true,attributeFilter:["class"]});
bar.addEventListener("click",e=>{const btn=e.target.closest("button[data-pc-tab]");if(!btn)return;if(navigator.vibrate)navigator.vibrate(12);
 document.querySelector('#workspaceTabs button[data-tab="'+btn.dataset.pcTab+'"]')?.click();
 window.scrollTo({top:ws.offsetTop-70,behavior:"smooth"});
 if(btn.dataset.pcPlay)setTimeout(()=>document.getElementById("playNext")?.scrollIntoView({behavior:"smooth",block:"center"}),350);});
sync();})();
document.querySelectorAll("[data-pc-start]").forEach(function(b){b.addEventListener("click",function(){
 /* Continuar entra directo al hub con la partida mas reciente (la lista
    viene ordenada por updated_at); sin partida o sin sesion, baja a
    Mis carreras, donde se ve el estado real. */
 if(b.dataset.pcStart==="continue"){
  var open=document.querySelector("#saveList .pc-save-open");
  if(open){open.click();return}
 }
 var target=document.getElementById(b.dataset.pcStart==="create"?"nueva-carrera":"mis-carreras")||document.getElementById("mis-carreras");
 if(target)target.scrollIntoView({behavior:"smooth",block:"start"});
});});
(function(){
 var status=document.getElementById("pcLandscapeStatus");
 document.getElementById("pcPortraitBtn")?.addEventListener("click",function(){document.body.classList.add("pc-portrait-ok")});
 /* Escape = seguir en vertical; Tab queda atrapado en la puerta
    mientras tapa la pantalla (dialogo modal de verdad). */
 document.addEventListener("keydown",function(e){
  var gateEl=document.getElementById("careerLandscapeGate");
  if(!gateEl||getComputedStyle(gateEl).display==="none")return;
  if(e.key==="Escape"){document.body.classList.add("pc-portrait-ok");return;}
  if(e.key!=="Tab")return;
  var btns=[document.getElementById("pcLandscapeBtn"),document.getElementById("pcPortraitBtn")].filter(Boolean);
  if(!btns.length)return;
  var i=btns.indexOf(document.activeElement);
  e.preventDefault();
  btns[(i+(e.shiftKey?-1:1)+btns.length)%btns.length].focus();
 });
 /* La puerta tapa todo en vertical: el foco va a su boton al aparecer
    (girar o entrar en partida), no se queda detras del overlay. */
 var gate=document.getElementById("careerLandscapeGate");
 function focusGate(){if(gate&&getComputedStyle(gate).display!=="none")document.getElementById("pcLandscapeBtn")?.focus({preventScroll:true});}
 window.addEventListener("orientationchange",function(){setTimeout(focusGate,80);});
 if(gate&&"MutationObserver" in window)new MutationObserver(function(){setTimeout(focusGate,80);}).observe(document.body,{attributes:true,attributeFilter:["class"]});
 document.getElementById("pcLandscapeBtn")?.addEventListener("click",async function(){
  try{
   if(document.documentElement.requestFullscreen&&!document.fullscreenElement)await document.documentElement.requestFullscreen();
   if(screen.orientation&&screen.orientation.lock)await screen.orientation.lock("landscape");
   if(status)status.textContent="Gira el movil si aun no ha girado solo.";
  }catch(e){
   if(status)status.textContent="Tu navegador no deja bloquearlo: gira el movil y entra en horizontal.";
  }
 });
})();
