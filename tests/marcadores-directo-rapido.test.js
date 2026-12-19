// Marcadores en directo rápidos (2026-12-19): Valencia-Espanyol se quedó
// en 0-1 porque el workflow no publicaba datos_marcadores.json, el
// calendario pintaba el IN_PLAY estático sin overlay y la portada
// congelaba el refresco 5 minutos ante cualquier error.
// Uso: node tests/marcadores-directo-rapido.test.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
let fallos = 0;
const ok = (cond, msg) => { if (!cond) { fallos++; console.error('FALLO:', msg); } };
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

const workflow = read('.github/workflows/sincronizar-futbol.yml');
ok(workflow.includes('datos_marcadores.json "$RUNNER_TEMP/football-data-output/"'),
   'workflow: debe copiar datos_marcadores.json a la salida');
ok(workflow.includes('git add datos_deportivos.json datos_proximos.json datos_clasificaciones.json datos_marcadores.json'),
   'workflow: debe publicar datos_marcadores.json');
ok(workflow.includes('cron: "17 * * * *"'),
   'workflow: respaldo estático cada hora');

const edge = read('supabase/functions/live-scores/index.ts');
ok(edge.includes('function ttlForPayload'), 'edge: falta TTL adaptativo');
ok(edge.includes('if (LIVE_STATUSES.has(status)) return 8;'),
   'edge: con partidos en juego la caché compartida debe ser de 8 s');
ok(!edge.includes('max-age=5'), 'edge: sin caché HTTP que retrase el marcador');
ok(edge.includes('p_ttl_seconds: ttlSeconds'), 'edge: debe guardar el TTL calculado');

const marcadores = read('marcadores.html');
ok(marcadores.includes('liveSoon?10000:60000'),
   'marcadores: polling de 10 s solo con partidos en juego');
ok(marcadores.includes('lastGoodMatches'),
   'marcadores: ante un fallo debe conservar el último marcador conocido');
ok(!marcadores.includes('setInterval(()=>{if(!document.hidden&&keyOf(selected)===madridDate())load()},60000)'),
   'marcadores: no debe quedar el polling fijo de 60 s');

const index = read('index.html');
ok(index.includes('liveSoon?10000:60000'),
   'portada: polling de 10 s solo con partidos en juego');
ok(!index.includes('nextLiveRetryAt=Date.now()+5*60*1000'),
   'portada: un error no debe congelar los marcadores 5 minutos');
ok(index.includes('m.kickoff_utc||m.fecha'),
   'portada: debe usar kickoff_utc de SportAPI, no la fecha sin hora');

const calendario = read('calendario.html');
ok(calendario.includes('async function refreshLiveCalendar()'),
   'calendario: falta el overlay en directo de SportAPI');
ok(calendario.includes('liveSoonCal?10000:60000'),
   'calendario: refresco de 10 s solo con partidos en juego');
ok(calendario.includes('target.minuto_directo=minuto'),
   'calendario: debe pintar el minuto en directo');

if (fallos) { console.error(fallos + ' fallos'); process.exit(1); }
console.log('OK marcadores-directo-rapido');
