// Marcadores, pestaña Directo de madrugada (2026-12-20 00:14 CET):
// Alejandro vio la pestaña vacía. SportAPI confirmaba que no había ningún
// partido en juego (2026-12-20: 104 Scheduled; 2026-12-19: 190 FT, 3 PENS
// congelados de la tarde y 1 Suspended), pero el cliente solo pedía la
// fecha de hoy: un partido de las 23:00 sigue vivo pasada medianoche y
// SportAPI lo guarda en la fecha de ayer (UTC), así que de madrugada el
// Directo perdía partidos reales. Además el vacío era una caja pequeña
// con subtítulo "PARTIDOS DE HOY" que se leía como pantalla en blanco.
// Uso: node tests/marcadores-directo-madrugada.test.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
let fallos = 0;
const ok = (cond, msg) => { if (!cond) { fallos++; console.error('FALLO:', msg); } };
const read = (f) => { const base = fs.readFileSync(path.join(root, f), 'utf8'); const extra = ({"equipo.html":["equipo.css","equipo.js"],"marcadores.html":["marcadores.css","marcadores.js"],"calendario.html":["calendario.css","calendario.js"]})[f]; return extra ? base + "\n" + extra.map((f2) => fs.readFileSync(path.join(root, f2), 'utf8')).join("\n") : base; }; /* v91: HTML+CSS+JS */
const marcadores = read('marcadores.html');

// Directo pide hoy + ayer y fusiona; el resto de pestañas, solo su día.
ok(marcadores.includes('async function fetchDay(day)'), 'fetchDay por fecha');
ok(marcadores.includes('if(liveOnly){const y=new Date(selected);y.setDate(y.getDate()-1);days.push(keyOf(y))}'),
   'en Directo se pide también ayer');
ok(marcadores.includes('Promise.all(days.map(fetchDay))'), 'ambas fechas en paralelo');
ok(marcadores.includes('if(liveOnly)selected=parseDay(madridDate())'),
   'Directo sigue el día de Madrid tras medianoche');
// Respaldo estático también de ayer en Directo, sin pisar el Directo en init.
ok(marcadores.includes('staticForDay(new Date(selected.getTime()-86400000))'),
   'respaldo estático de ayer en Directo');
ok(marcadores.includes('if(!liveOnly&&!apiRendered'), 'init no pisa el Directo');
// Pintado inmediato al tocar DIRECTO y render garantizado en Directo
// (nunca pantalla en blanco ni "cargando" eterno).
ok(marcadores.includes('if(lastRendered)render(lastRendered.matches,lastRendered.source);renderPicker();load()'),
   'DIRECTO pinta al instante con lo ya cargado');
ok(marcadores.includes('matches.length||scheduleReady||liveOnly'),
   'en Directo siempre se pinta, aunque no haya partidos');
// Vacío claro en español: título, hora peninsular, próximo partido real
// de los datos (sin inventar) y botón a la jornada.
ok(marcadores.includes('Ahora mismo no hay partidos en directo'), 'título del vacío');
ok(marcadores.includes('ningún partido de hoy ni de anoche sigue en juego'), 'explicación del vacío');
ok(marcadores.includes('El próximo que empieza es '), 'próximo partido desde los datos');
ok(marcadores.includes('VER LA JORNADA DE HOY'), 'botón a la jornada');
ok(marcadores.includes('"EN JUEGO AHORA"') && marcadores.includes('en directo"'),
   'subtítulo y contador propios del Directo');
// Estados con espacios ("In Play") cuentan como en juego.
ok(marcadores.includes('.replace(/[\\s-]+/g,"_")'), 'normStatus normaliza espacios/guiones');

// Simulación del filtro con el payload real de esa madrugada: los PENS
// congelados de la tarde no son directo; un LIVE de anoche sí lo es.
const normStatus = m => String(m.status || '').toUpperCase().replace(/[\s-]+/g, '_');
const isLive = m => ['LIVE','1H','2H','HT','ET','PEN','PENS','INPLAY','IN_PLAY','PAUSED'].includes(normStatus(m));
const ahora = Date.parse('2026-12-19T23:14:00Z'); // 00:14 CET
const isStaleLive = m => isLive(m) && Date.parse(m.kickoff_utc) < ahora - 165 * 60 * 1000;
const enDirecto = m => isLive(m) && !isStaleLive(m);
ok(!enDirecto({ status: 'PENS', kickoff_utc: '2026-12-19T14:30:00Z' }),
   'PENS congelado de la tarde no es directo');
ok(enDirecto({ status: 'IN_PLAY', kickoff_utc: '2026-12-19T22:00:00Z' }),
   'partido de las 23:00 CET sigue en directo a las 00:14');
ok(enDirecto({ status: 'In Play', kickoff_utc: '2026-12-19T22:30:00Z' }),
   '"In Play" cuenta como en juego');
ok(!enDirecto({ status: 'Scheduled', kickoff_utc: '2026-12-20T00:00:00Z' }),
   'el próximo (01:00 CET) aún no es directo');

const sw = read('sw.js');
ok(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 71,
   'SW v71+ para que la PWA recoja el arreglo');

if (fallos) { console.error(fallos + ' fallos'); process.exit(1); }
console.log('OK marcadores-directo-madrugada');
