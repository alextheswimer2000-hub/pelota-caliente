/* Modo Carrera: musica ambiental + sistema semanal de entrenamiento,
   extraidos de modo-carrera.html. Se carga en el mismo punto que los
   <script> inline originales (antes de Supabase/guarda/identidad y del
   script principal): las constantes globales que define las usa
   modo-carrera.js. No poner defer ni mover. */
/* Banda sonora ambiental original de Pelota Caliente. Se inicia solo tras una acción del usuario. */
const careerMusicEngine=(()=>{
 let context=null,master=null,loopTimer=null,playing=false,volume=.22;
 const progression=[
  {pad:[130.81,164.81,196.00,246.94],notes:[392.00,493.88,587.33,493.88,392.00,329.63,392.00,493.88]},
  {pad:[110.00,146.83,174.61,220.00],notes:[349.23,440.00,523.25,440.00,349.23,293.66,349.23,440.00]},
  {pad:[87.31,130.81,164.81,196.00],notes:[329.63,392.00,493.88,392.00,329.63,261.63,329.63,392.00]},
  {pad:[98.00,130.81,164.81,196.00],notes:[349.23,392.00,493.88,587.33,493.88,392.00,349.23,293.66]}
 ];
 function tone(freq,start,duration,kind,gainValue){
  const osc=context.createOscillator(),gain=context.createGain();
  osc.type=kind;osc.frequency.setValueAtTime(freq,start);
  gain.gain.setValueAtTime(.0001,start);
  gain.gain.exponentialRampToValueAtTime(Math.max(.0002,gainValue),start+.16);
  gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
  osc.connect(gain);gain.connect(master);osc.start(start);osc.stop(start+duration+.03);
 }
 function phrase(){
  if(!playing||!context)return;
  const start=context.currentTime+.12,step=.5;
  progression.forEach((chord,bar)=>{
   const barStart=start+bar*2;
   chord.pad.forEach((freq,index)=>tone(freq,barStart,2.25,"sine",index===0?.012:.008));
   chord.notes.forEach((freq,index)=>tone(freq,barStart+index*step,.62,"triangle",.014));
  });
  loopTimer=setTimeout(phrase,8000);
 }
 function updateVolume(value){volume=Math.max(0,Math.min(1,Number(value)/100));if(master)master.gain.setTargetAtTime(volume,context.currentTime,.12)}
 async function toggle(){
  if(playing){playing=false;clearTimeout(loopTimer);loopTimer=null;if(context)await context.suspend();return false}
  const AudioContextClass=window.AudioContext||window.webkitAudioContext;
  if(!AudioContextClass)throw new Error("Este navegador no permite reproducir audio.");
  if(!context){context=new AudioContextClass();master=context.createGain();master.gain.value=volume;master.connect(context.destination)}
  await context.resume();playing=true;phrase();return true;
 }
 function stop(){playing=false;clearTimeout(loopTimer);loopTimer=null;if(context)context.suspend().catch(()=>{})}
 return {toggle,stop,updateVolume,get playing(){return playing}};
})();
const careerMusicButton=document.getElementById("careerMusicToggle");
const careerMusicVolume=document.getElementById("careerMusicVolume");
careerMusicButton?.addEventListener("click",async()=>{
 careerMusicButton.disabled=true;
 try{
  const active=await careerMusicEngine.toggle();
  careerMusicButton.textContent=active?"♫ Música ON":"♫ Música OFF";
  careerMusicButton.setAttribute("aria-pressed",String(active));
  careerMusicButton.setAttribute("aria-label",active?"Pausar música ambiental":"Activar música ambiental");
 }catch(error){careerMusicButton.textContent="♫ Audio no disponible";careerMusicButton.title=error.message||"Audio no disponible"}
 finally{careerMusicButton.disabled=false}
});
careerMusicVolume?.addEventListener("input",event=>careerMusicEngine.updateVolume(event.target.value));
/* Sistema semanal de entrenamiento y gestión de cargas */
const TRAINING_TYPES={
 rest:{label:"Descanso",load:0,desc:"Recuperación completa"},
 recovery:{label:"Recuperación",load:1,desc:"Movilidad y descarga"},
 tactical:{label:"Táctico colectivo",load:2,desc:"Organización y automatismos"},
 technical:{label:"Técnico colectivo",load:2,desc:"Pase, control y finalización"},
 physical:{label:"Físico colectivo",load:4,desc:"Fuerza, resistencia y velocidad"},
 activation:{label:"Activación",load:1,desc:"Preparación ligera"}
};
const TRAINING_FOCUSES=[
 ["balanced","Equilibrado",2],["pace","Velocidad",3],["strength","Fuerza",3],
 ["stamina","Resistencia",3],["shooting","Finalización",2],["passing","Pase",2],
 ["dribbling","Regate",2],["defending","Defensa",2],["goalkeeping","Portero",2]
];
function trainingMonday(value){
 const d=new Date(value||currentCareer.save.game_date||new Date().toISOString());
 d.setUTCHours(0,0,0,0);d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10);
}
function trainingRisk(load,fitness){
 return Math.max(1,Math.min(60,Math.round(2+Math.max(0,load-11)*2.2+Math.max(0,65-fitness)*.35)));
}
async function renderTrainingWorkspace(){
 const box=$("workspaceContent"),saveId=currentCareer.save.id,week=trainingMonday(currentCareer.save.game_date);
 box.innerHTML='<section class="panel training-week-panel"><div class="panel-head"><h2>PLANIFICACIÓN SEMANAL</h2><span class="panel-kicker">MICROCICLO · '+week+'</span></div><p class="workspace-note">Organiza las sesiones colectivas y el trabajo individual. La carga se acumula durante la semana y afecta a la recuperación, la progresión y el riesgo de lesión.</p><div id="trainingStatus" class="status">Cargando planificación…</div><div id="trainingDays" class="module-grid"></div></section><section class="panel training-individual-panel"><div class="panel-head"><h2>PLAN INDIVIDUAL DE PLANTILLA</h2><span class="panel-kicker">CARGA Y PREVENCIÓN</span></div><div class="workspace-scroll"><table class="workspace-table" style="min-width:680px"><thead><tr><th>FUTBOLISTA</th><th>MEDIA</th><th>FÍSICO</th><th>ENFOQUE INDIVIDUAL</th><th>CARGA</th><th>RIESGO</th></tr></thead><tbody id="trainingPlayers"></tbody></table></div><div class="workspace-actions" style="margin-top:13px"><button class="btn" id="saveTrainingPlan">GUARDAR SEMANA Y APLICAR CARGAS</button></div><p class="workspace-note">El riesgo es una estimación del simulador, no un diagnóstico médico. Las sesiones no sustituyen la recuperación necesaria.</p></section>';
 let {data:existing,error}=await db.from("career_training_weeks").select("*").eq("save_id",saveId).eq("week_start",week).maybeSingle();
 if(error){$("trainingStatus").textContent="No se pudo cargar el plan: "+error.message;return}
 const plan=existing?.plan||{},days=plan.days||["recovery","physical","tactical","technical","activation","rest","rest"];
 const dayNames=["LUNES","MARTES","MIÉRCOLES","JUEVES","VIERNES","SÁBADO","DOMINGO"];
 $("trainingDays").innerHTML=dayNames.map((day,i)=>'<article class="module training-day-card training-day-'+(days[i]||"rest")+'"><span class="training-day-index">0'+(i+1)+'</span><b>'+day+'</b><div class="field"><select data-training-day="'+i+'">'+Object.entries(TRAINING_TYPES).map(([key,v])=>'<option value="'+key+'" '+(days[i]===key?'selected':'')+'>'+v.label+' · carga '+v.load+'</option>').join("")+'</select></div><p>'+TRAINING_TYPES[days[i]||"rest"].desc+'</p></article>').join("");
 const players=currentCareer.players.filter(p=>p.club_id===currentCareer.managerClub.id);
 $("trainingPlayers").innerHTML=players.map(p=>{
  const focus=p.development?.training_focus||"balanced",fitness=Math.max(0,Math.min(100,Number(p.fitness??100)));
  return '<tr data-training-player="'+p.id+'"><td><span class="pc-table-face">'+pcPlayerFace(p,currentCareer.managerClub,{fallbackHtml:playerAvatar(p)||undefined})+'</span><b>'+escapeHtml(p.player_name)+'</b><div class="workspace-note">'+escapeHtml(p.position||"—")+'</div></td><td class="rating">'+(p.current_overall??"—")+'</td><td>'+fitness+'/100</td><td><select data-training-focus="'+p.id+'">'+TRAINING_FOCUSES.map(([k,n])=>'<option value="'+k+'" '+(focus===k?'selected':'')+'>'+n+'</option>').join("")+'</select></td><td data-load="'+p.id+'">—</td><td data-risk="'+p.id+'">—</td></tr>';
 }).join("")||'<tr><td colspan="6">No hay jugadores en la plantilla del club.</td></tr>';
 function refresh(){
  const selected=[...document.querySelectorAll("[data-training-day]")].map(x=>x.value);
  const collective=selected.reduce((sum,key)=>sum+TRAINING_TYPES[key].load,0);
  players.forEach(p=>{
   const focus=document.querySelector('[data-training-focus="'+p.id+'"]')?.value||"balanced";
   const individual=TRAINING_FOCUSES.find(x=>x[0]===focus)?.[2]||2;
   const load=collective+individual;
   const risk=trainingRisk(load,Number(p.fitness??100));
   const l=document.querySelector('[data-load="'+p.id+'"]'),r=document.querySelector('[data-risk="'+p.id+'"]');
   if(l)l.textContent=load+" u.";if(r){r.textContent=risk+"%";r.style.color=risk>=35?"#e6a16c":"#9bd5a0";}
  });
 }
 pcHydrateFaces(box);
 $("trainingDays").addEventListener("change",refresh);
 $("trainingPlayers").addEventListener("change",refresh);
 refresh();
 $("trainingStatus").textContent=existing?"Plan semanal recuperado. Puedes modificarlo y volver a guardarlo.":"Semana nueva: configura las sesiones antes de guardar.";
 $("saveTrainingPlan").addEventListener("click",async()=>{
  const btn=$("saveTrainingPlan");btn.disabled=true;btn.textContent="GUARDANDO…";
  const selected=[...document.querySelectorAll("[data-training-day]")].map(x=>x.value);
  const focusByPlayer={};players.forEach(p=>focusByPlayer[p.id]=document.querySelector('[data-training-focus="'+p.id+'"]')?.value||"balanced");
  if(existing?.plan?.applied){
   const sameDays=JSON.stringify(selected)===JSON.stringify(existing.plan.days||[]);
   const sameFocus=JSON.stringify(focusByPlayer)===JSON.stringify(existing.plan.focusByPlayer||{});
   if(!sameDays||!sameFocus){
    $("trainingStatus").textContent="Esta semana ya está aplicada. Los cambios se podrán planificar en la siguiente semana.";
    btn.disabled=false;btn.textContent="SEMANA YA APLICADA";return;
   }
   $("trainingStatus").textContent="Esta semana ya se aplicó correctamente. Puedes planificar la siguiente cuando avance la fecha.";
   btn.disabled=false;btn.textContent="SEMANA YA APLICADA";return;
  }
  const nextPlan={days:selected,focusByPlayer,applied:false,updated_at:new Date().toISOString()};
  const {error:writeError}=await db.from("career_training_weeks").upsert({save_id:saveId,week_start:week,plan:nextPlan},{onConflict:"save_id,week_start"});
  if(writeError){$("trainingStatus").textContent="Error al guardar: "+writeError.message;btn.disabled=false;btn.textContent="GUARDAR SEMANA Y APLICAR CARGAS";return;}
  try{
   const collective=selected.reduce((sum,key)=>sum+TRAINING_TYPES[key].load,0),recoveryDays=selected.filter(x=>x==="rest"||x==="recovery").length;
   const trainingInjuries=[];
   for(const p of players){
    const focus=focusByPlayer[p.id],focusData=TRAINING_FOCUSES.find(x=>x[0]===focus)||TRAINING_FOCUSES[0];
    const load=collective+focusData[2],oldFitness=Number(p.fitness??100);
    const fatigue=Math.max(0,load-10)*1.3,fitness=Math.max(20,Math.min(100,Math.round(oldFitness+recoveryDays*2-fatigue)));
    const progressGain=Math.max(0,focusData[2]+(selected.includes("physical")?1:0)-Math.max(0,load-13));
    const {data:applied,error:applyError}=await db.rpc("career_apply_weekly_training",{
     p_save_id:saveId,p_player_id:p.id,p_week_start:week,p_fitness:fitness,p_focus:focus,p_progress_gain:progressGain
    });
    if(applyError)throw applyError;
    if(applied===false){
     const {data:latest,error:readError}=await db.from("career_save_players").select("fitness,development").eq("id",p.id).eq("save_id",saveId).single();
     if(readError)throw readError;
     p.fitness=latest.fitness;p.development=latest.development;
    }else{
     p.fitness=fitness;
     p.development={...(p.development||{}),training_focus:focus,progress_points:Math.max(0,Number(p.development?.progress_points||0)+progressGain),trainingWeeksApplied:[...(p.development?.trainingWeeksApplied||[]).slice(-59),week]};
     const injury=rollInjury(p,{minutes:90,medicalLevel:getClubInfrastructure(currentCareer.managerClub.id).medical,riskMultiplier:trainingRisk(load,oldFitness)/6});
     if(injury){
      const development={...p.development,injury:{...injury,sinceTrainingWeek:week}};
      const {error:injuryError}=await db.from("career_save_players").update({injury_status:"injured",fitness:Math.min(fitness,45),development}).eq("id",p.id).eq("save_id",saveId);
      if(!injuryError){p.injury_status="injured";p.fitness=Math.min(fitness,45);p.development=development;trainingInjuries.push(p.player_name+" ("+injury.weeks+(injury.weeks===1?" semana":" semanas")+")");}
     }
    }
   }
   nextPlan.applied=true;
   const {error:markError}=await db.from("career_training_weeks").update({plan:nextPlan}).eq("save_id",saveId).eq("week_start",week);
   if(markError)throw markError;
   existing={plan:nextPlan};
   $("trainingStatus").textContent="Semana guardada. Cada jugador ha recibido su carga y progresión una sola vez."+(trainingInjuries.length?" 🚑 Lesionados en entrenamiento: "+trainingInjuries.join(", ")+".":"");
   btn.textContent="SEMANA GUARDADA ✓";refresh();
  }catch(error){
   $("trainingStatus").textContent="El plan está guardado, pero quedan jugadores por procesar. Pulsa de nuevo para continuar sin duplicar los entrenamientos ya aplicados. "+(error.message||"");
   btn.textContent="REINTENTAR ENTRENAMIENTO";
  }finally{btn.disabled=false;}
 });
}

async function renderManagerRoulette(){
 const box=$("workspaceContent"),saveId=currentCareer.save.id,club=currentCareer.managerClub;
 box.innerHTML=`<section class="panel manager-wheel-panel"><div class="panel-head"><h2>🎡 RULETA DIARIA DEL MANAGER</h2><span class="panel-kicker">UNA TIRADA GRATIS CADA DÍA</span></div><p class="workspace-note">Consigue pequeñas ayudas económicas, bebidas energéticas o botiquines para tu plantilla. Sin pagos y con premios equilibrados.</p><div class="manager-wheel-layout"><div class="wheel-stage"><div class="wheel-pointer">▼</div><div class="manager-wheel" id="managerWheel"><div class="wheel-center">PC</div></div></div><div class="wheel-info"><div class="wheel-prize-preview" id="wheelPrize">¿Qué te tocará hoy?</div><button class="btn" id="spinManagerWheel">🎡 GIRAR RULETA GRATIS</button><small id="wheelStatus">Cargando…</small><div class="wheel-inventory"><div><b id="energyInventory">0</b><span>🥤 Bebidas energéticas</span></div><div><b id="medicalInventory">0</b><span>🧰 Botiquines</span></div><div><b id="moraleInventory">0</b><span>💪 Packs motivación</span></div></div></div></div><div class="wheel-rewards"><span>50.000 €</span><span>100.000 €</span><span>200.000 €</span><span>1–2 bebidas</span><span>1 botiquín</span></div></section>
 <section class="panel manager-points-shop"><div class="panel-head"><h2>🛒 TIENDA DEL MANAGER</h2><span class="panel-kicker">SE PAGA CON PUNTOS DE PELOTA CALIENTE</span></div><div class="manager-shop-balance">TU SALDO: <strong id="managerShopPoints">… PUNTOS</strong></div><p class="workspace-note">Los puntos se consiguen usando la web. No se descuentan del presupuesto del club.</p><div class="manager-shop-grid">
 <article class="manager-shop-item"><div class="shop-item-icon">🥤</div><b>Bebida energética</b><p>Recupera 20 puntos de forma física a un jugador.</p><strong>10 puntos</strong><button class="btn secondary" data-shop="energy_drink">COMPRAR</button></article>
 <article class="manager-shop-item"><div class="shop-item-icon">🧰</div><b>Botiquín médico</b><p>Trata una lesión y devuelve al jugador al estado disponible.</p><strong>25 puntos</strong><button class="btn secondary" data-shop="medical_kit">COMPRAR</button></article>
 <article class="manager-shop-item"><div class="shop-item-icon">💪</div><b>Pack de motivación</b><p>Aumenta 15 puntos la moral de un jugador.</p><strong>18 puntos</strong><button class="btn secondary" data-shop="morale_pack">COMPRAR</button></article>
 </div><small class="shop-status" id="managerShopStatus" aria-live="polite"></small></section>
 <section class="panel"><div class="panel-head"><h2>RECUPERACIÓN DE LA PLANTILLA</h2></div><p class="workspace-note">Usa tus recursos para recuperar forma física, tratar lesiones o mejorar la moral.</p><div id="managerRecoveryPlayers"></div></section>`;
 const [{data:resource,error},{data:wallet,error:walletError}]=await Promise.all([
  db.from("career_manager_resources").select("energy_drinks,medical_kits,morale_packs,last_spin_date,last_reward").eq("save_id",saveId).maybeSingle(),
  db.from("user_point_wallets").select("points").eq("user_id",session.user.id).maybeSingle()
 ]);
 if(!$("spinManagerWheel"))return; /* el usuario cambió de pestaña cargando */
 if(error){$("wheelStatus").textContent="No se pudieron cargar tus recursos. Inténtalo de nuevo.";return}
 if(walletError){$("managerShopStatus").textContent="No se ha podido cargar tu saldo: "+walletError.message;return}
 const r=resource||{energy_drinks:0,medical_kits:0,morale_packs:0,last_spin_date:null,last_reward:null};
 const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Madrid",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 let points=Number(wallet?.points||0);
 const showPoints=()=>{$("managerShopPoints").textContent=points+" PUNTOS"};
 showPoints();
 $("energyInventory").textContent=r.energy_drinks;$("medicalInventory").textContent=r.medical_kits;$("moraleInventory").textContent=r.morale_packs||0;
 if(r.last_reward)$("wheelPrize").textContent=r.last_reward.emoji+" "+r.last_reward.label;
 const spin=$("spinManagerWheel"),used=r.last_spin_date===today;spin.disabled=used;spin.textContent=used?"✓ VUELVE MAÑANA":"🎡 GIRAR RULETA GRATIS";$("wheelStatus").textContent=used?"Ya has usado tu tirada de hoy.":"Tu tirada gratuita está lista.";
 $("workspaceContent").querySelectorAll("[data-shop]").forEach(button=>button.addEventListener("click",async()=>{
  button.disabled=true;const item=button.dataset.shop;const status=$("managerShopStatus");status.textContent="Procesando compra…";
  const {data,error}=await db.rpc("buy_career_manager_shop_item",{p_save_id:saveId,p_item_key:item,p_quantity:1});
  if(error){status.textContent="No se pudo completar la compra. Inténtalo otra vez.";button.disabled=false;return}
  points=Number(data.points);showPoints();
  $("energyInventory").textContent=data.energy_drinks;$("medicalInventory").textContent=data.medical_kits;$("moraleInventory").textContent=data.morale_packs;
  status.textContent="¡"+data.item_name+" añadido al inventario! Se han descontado "+data.total_price+" puntos.";
  button.textContent="COMPRADO ✓";setTimeout(()=>{if(button.isConnected){button.textContent="COMPRAR";button.disabled=false}},1300);
 }));
 const eligible=currentCareer.players.filter(p=>p.club_id===club.id&&(Number(p.fitness??100)<100||String(p.injury_status||"fit")!=="fit"||Number(p.morale??75)<100)).sort((a,b)=>(String(b.injury_status||"fit")!=="fit")-(String(a.injury_status||"fit")!=="fit")||Number(a.fitness??100)-Number(b.fitness??100));
 const list=$("managerRecoveryPlayers");
 list.innerHTML=eligible.map(p=>{const injured=String(p.injury_status||"fit")!=="fit";return '<article class="manager-recovery-row"><div><b>'+escapeHtml(p.player_name)+'</b><small>'+ (injured?'LESIONADO':'Forma '+Number(p.fitness??100)+'/100')+' · Moral '+Number(p.morale??75)+'/100</small></div><div class="manager-recovery-actions">'+(injured?'<button class="btn secondary" data-medical="'+p.id+'" '+(r.medical_kits<1?'disabled':'')+'>🧰 Botiquín</button>':'')+(Number(p.fitness??100)<100?'<button class="btn secondary" data-energy="'+p.id+'" '+(r.energy_drinks<1?'disabled':'')+'>🥤 +20 forma</button>':'')+(Number(p.morale??75)<100?'<button class="btn secondary" data-morale="'+p.id+'" '+(Number(r.morale_packs||0)<1?'disabled':'')+'>💪 +15 moral</button>':'')+'</div></article>'}).join("")||'<div class="empty">Toda la plantilla está en plena forma y moral.</div>';
 list.querySelectorAll("[data-energy]").forEach(b=>b.addEventListener("click",async()=>{b.disabled=true;const {data,error}=await db.rpc("use_career_energy_drink",{p_save_id:saveId,p_player_id:b.dataset.energy});if(error){alert(error.message);b.disabled=false;return}const p=currentCareer.players.find(x=>x.id===b.dataset.energy);if(p)p.fitness=data.fitness;renderManagerRoulette()}));
 list.querySelectorAll("[data-medical]").forEach(b=>b.addEventListener("click",async()=>{if(!confirm("¿Usar un botiquín para tratar esta lesión?"))return;b.disabled=true;const {data,error}=await db.rpc("use_career_medical_kit",{p_save_id:saveId,p_player_id:b.dataset.medical});if(error){alert(error.message);b.disabled=false;return}const p=currentCareer.players.find(x=>x.id===b.dataset.medical);if(p){p.injury_status="fit";p.fitness=data.fitness;if(p.development)delete p.development.injury}renderManagerRoulette()}));
 list.querySelectorAll("[data-morale]").forEach(b=>b.addEventListener("click",async()=>{b.disabled=true;const {data,error}=await db.rpc("use_career_morale_pack",{p_save_id:saveId,p_player_id:b.dataset.morale});if(error){alert(error.message);b.disabled=false;return}const p=currentCareer.players.find(x=>x.id===b.dataset.morale);if(p)p.morale=data.morale;renderManagerRoulette()}));
 spin.addEventListener("click",async()=>{if(spin.disabled)return;spin.disabled=true;spin.textContent="GIRANDO…";let data,error;try{({data,error}=await db.rpc("spin_career_manager_roulette",{p_save_id:saveId}));}catch(e){error=e}if(error||!data){$("wheelStatus").textContent="No se pudo girar la ruleta. Comprueba tu conexión e inténtalo otra vez.";spin.disabled=false;spin.textContent="🎡 GIRAR RULETA GRATIS";return}const reduced=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;const wheel=$("managerWheel");if(wheel&&!reduced)wheel.style.transform="rotate(1800deg)";setTimeout(()=>{if(!spin.isConnected)return;const reward=data.reward||{};$("wheelPrize").textContent=((reward.emoji||"🎁")+" "+(reward.label||"Premio conseguido")).trim();$("wheelStatus").textContent="¡Premio añadido a tu club!";$("energyInventory").textContent=data.energy_drinks??$("energyInventory").textContent;$("medicalInventory").textContent=data.medical_kits??$("medicalInventory").textContent;const morale=$("moraleInventory");if(morale&&data.morale_packs!==undefined)morale.textContent=data.morale_packs;spin.textContent="✓ VUELVE MAÑANA";},reduced?0:2100)});
}
