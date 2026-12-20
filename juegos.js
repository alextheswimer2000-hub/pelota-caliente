/* Con defer, Supabase llega antes de DOMContentLoaded (patron Basket/Fantasy): el parser ya no se para a bajar/ejecutar la libreria y la navegacion inferior aparece sin esperarla. */
document.addEventListener("DOMContentLoaded",()=>{
const SUPABASE_URL="https://dhqyayfjthubyauxfndv.supabase.co";
const SUPABASE_KEY="sb_publishable_s1ArZIg0iegOt8P9fMtosQ_6mXC48ls";
const db=window.__pcSupabaseClient||(window.__pcSupabaseClient=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY));
let activeLeader=30,activeLeaderDiff='easy',leaderToken=0,leaderStarted=false,communityStarted=false;
function withTimeout(promise,ms=12000){return Promise.race([promise,new Promise(resolve=>setTimeout(()=>resolve({data:null,error:{message:'timeout'}}),ms))]);}
function publicName(n){const s=String(n||'').trim().slice(0,40);return(!s||s.includes('@'))?'Aficionado':s;}
/* Posiciones con empates compartidos (1, 2, 2, 4): dos marcas iguales
   no deben llevar medallas distintas solo por el orden de llegada. */
function rankPositions(data,key){let pos=0,prev=null;return data.map((r,i)=>{const v=Number(r[key])||0;if(prev===null||v!==prev){pos=i+1;prev=v;}return pos;});}
/* Tu sitio en el ranking y cuánto te falta para el de arriba: el
   gancho de comunidad, solo con tu username (nunca el correo). */
function paintRankSummary(id,data,nameKey,scoreKey,unit,hint){const el=document.getElementById(id);if(!el)return;if(!myUsername){el.textContent='';return;}const i=data.findIndex(r=>publicName(r[nameKey])===myUsername);if(i<0){el.textContent='No apareces entre los primeros de este ranking. '+hint;return;}const pos=rankPositions(data,scoreKey)[i],mine=Number(data[i][scoreKey])||0;const above=data.slice(0,i).reverse().find(r=>(Number(r[scoreKey])||0)>mine);el.textContent=above?('Estás #'+pos+' · te faltan '+((Number(above[scoreKey])||0)-mine).toLocaleString('es-ES')+' '+unit+' para alcanzar a '+publicName(above[nameKey])+'.'):('👑 ¡Vas líder de este ranking con '+mine.toLocaleString('es-ES')+' '+unit+'!');}
function stampRankings(){const el=document.getElementById('rankingsUpdated');if(el)el.textContent='Actualizado a las '+new Date().toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'});}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
let myUsername=window.__pcIdentidadUsername||'';window.addEventListener('pelota:identidad',e=>{myUsername=String(e.detail?.username||'');if(lastLeaderRows)paintLeaderboard(lastLeaderRows);if(lastCommunityRows)paintCommunityLeaderboard(lastCommunityRows);});
let lastLeaderRows=null;
function paintLeaderboard(data){const medals=['🥇','🥈','🥉'];const positions=rankPositions(data,'score');document.getElementById('leaderboard').innerHTML=data.map((r,i)=>{const name=publicName(r.player_name);const you=myUsername&&name===myUsername;const pos=positions[i];return '<div class="rank'+(you?' is-you':'')+'"><b>'+(medals[pos-1]||('#'+pos))+'</b><span>'+escapeHtml(name)+(you?'<span class="you-chip">TÚ</span>':'')+'</span><strong>'+(Number(r.score)||0)+' canastas</strong></div>';}).join('');paintRankSummary('leaderSummary',data,'player_name','score','canastas','Juega una partida de Basket Arena y estrena tu marca.');}
async function loadLeaderboard(n){activeLeader=n;const token=++leaderToken;const box=document.getElementById('leaderboard');box.textContent='Cargando…';const {data,error}=await withTimeout(db.rpc('basketball_leaderboard_progress',{p_difficulty:activeLeaderDiff,p_mode_seconds:n}));if(token!==leaderToken)return;if(error){document.getElementById('leaderSummary').textContent='';box.innerHTML='No se pudo cargar la clasificación. <button type="button" class="retry-btn" id="leaderRetry">REINTENTAR</button>';document.getElementById('leaderRetry').addEventListener('click',()=>loadLeaderboard(activeLeader));return;}if(!data||!data.length){lastLeaderRows=null;document.getElementById('leaderSummary').textContent='';box.innerHTML='Todavía no hay puntuaciones en '+({easy:'fácil',medium:'medio',hard:'difícil'}[activeLeaderDiff]||activeLeaderDiff)+' · '+n+' segundos. <a href="./basket-arena.html" style="color:var(--gold);font-weight:900">¡Sé el primero en aparecer! ↗</a>';return;}lastLeaderRows=data;paintLeaderboard(data);stampRankings();}
document.querySelectorAll('[data-leader]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('[data-leader]').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b));});loadLeaderboard(Number(b.dataset.leader));}));
document.querySelectorAll('[data-leader-diff]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('[data-leader-diff]').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',String(x===b));});activeLeaderDiff=b.dataset.leaderDiff;loadLeaderboard(activeLeader);}));
/* Ranking de puntos de comunidad: lo sirve una RPC de solo lectura
   (username + avatar + puntos; nunca el correo). Si aún no está
   desplegada, aviso con reintento en vez de hueco roto. */
const COMMUNITY_LEVELS=[[10000,'💎 Mito'],[6000,'👑 Inmortal'],[3000,'🏆 Leyenda'],[1500,'⭐ Referente'],[750,'🔥 Ultra'],[300,'📣 Hincha'],[100,'⚽ Aficionado'],[0,'🌱 Canterano']];
let lastCommunityRows=null;
function paintCommunityLeaderboard(data){const medals=['🥇','🥈','🥉'];const positions=rankPositions(data,'points');document.getElementById('communityLeaderboard').innerHTML=data.map((r,i)=>{const name=publicName(r.username);const you=myUsername&&name===myUsername;const pts=Number(r.points)||0;const pos=positions[i];const level=(COMMUNITY_LEVELS.find(l=>pts>=l[0])||COMMUNITY_LEVELS[COMMUNITY_LEVELS.length-1])[1];return '<div class="rank'+(you?' is-you':'')+'"><b>'+(medals[pos-1]||('#'+pos))+'</b><span>'+escapeHtml(Array.from(String(r.avatar||'⚽')).slice(0,4).join(''))+' '+escapeHtml(name)+(you?'<span class="you-chip">TÚ</span>':'')+' <small style="color:var(--muted)">'+level+'</small></span><strong>'+pts.toLocaleString('es-ES')+' pts</strong></div>';}).join('');paintRankSummary('communitySummary',data,'username','points','pts','Gira la ruleta diaria y suma tus primeros puntos.');}
let communityToken=0;async function loadCommunityLeaderboard(){const token=++communityToken;const box=document.getElementById('communityLeaderboard');try{const {data,error}=await withTimeout(db.rpc('community_points_leaderboard'));if(token!==communityToken)return;if(error)throw error;if(!data||!data.length){lastCommunityRows=null;document.getElementById('communitySummary').textContent='';box.innerHTML='Todavía nadie ha sumado puntos. Inicia sesión, gira la <a href="#ruleta" style="color:var(--gold);font-weight:900">ruleta diaria</a> y estrena el ranking.';return;}lastCommunityRows=data;paintCommunityLeaderboard(data);stampRankings();}catch(e){if(token!==communityToken)return;document.getElementById('communitySummary').textContent='';box.innerHTML='No se pudo cargar el ranking de la comunidad. <button type="button" class="retry-btn" id="communityRetry">REINTENTAR</button>';document.getElementById('communityRetry').addEventListener('click',loadCommunityLeaderboard);}}
/* Actualizar a mano y al volver la conexión, sin recargar la página:
   los tokens de carga ya evitan que una respuesta vieja pise a otra. */
document.getElementById('leaderRefresh').addEventListener('click',()=>{leaderStarted=true;loadLeaderboard(activeLeader);});
document.getElementById('communityRefresh').addEventListener('click',()=>{communityStarted=true;loadCommunityLeaderboard();});
window.addEventListener('online',()=>{if(document.visibilityState!=='visible')return;if(leaderStarted)loadLeaderboard(activeLeader);if(communityStarted)loadCommunityLeaderboard();});
/* Al volver a la pestaña tras un rato, rankings al dia sin recargar
   (freno de 5 min para no parpadear mientras los lees). */
let rankingsVisibleAt=0;
document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='visible')return;const now=Date.now();if(now-rankingsVisibleAt<300000)return;rankingsVisibleAt=now;if(leaderStarted)loadLeaderboard(activeLeader);if(communityStarted)loadCommunityLeaderboard();});
/* Tras girar la ruleta o sumar puntos, el ranking se pone al día sin
   recargar (con freno para no pedirlo en cada heartbeat). */
let communityRefreshAt=0,communityRefreshTimer=null;
window.addEventListener('pelota:refresh-points',()=>{
 if(!communityStarted)return; /* aún no se ha visto: cargará fresco al bajar */
 const now=Date.now(),wait=20000-(now-communityRefreshAt);
 /* Con freno, pero sin perder el último aviso: si giras la ruleta
    dentro de la ventana, el ranking se refresca al salir de ella. */
 if(wait>0){if(!communityRefreshTimer)communityRefreshTimer=setTimeout(()=>{communityRefreshTimer=null;communityRefreshAt=Date.now();loadCommunityLeaderboard();},wait+1200);return;}
 communityRefreshAt=now;
 setTimeout(loadCommunityLeaderboard,1200);
});
/* Rendimiento: los dos rankings piden a Supabase solo cuando su panel
   se acerca a la pantalla (antes, dos RPC en cada visita aunque solo
   vinieras a jugar). Sin IntersectionObserver cargan como antes. */
function loadRankingWhenVisible(id,start){const el=document.getElementById(id);if(!el||!('IntersectionObserver' in window)){start();return;}const ob=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting)){ob.disconnect();start();}},{rootMargin:'320px 0px'});ob.observe(el.closest('.panel')||el);}
loadRankingWhenVisible('leaderboard',()=>{if(!leaderStarted){leaderStarted=true;loadLeaderboard(activeLeader);}});
loadRankingWhenVisible('communityLeaderboard',()=>{if(!communityStarted){communityStarted=true;loadCommunityLeaderboard();}});
});
