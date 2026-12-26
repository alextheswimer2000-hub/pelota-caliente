// Contenido/datos tras PR #178 (2026-12-19): auditoría de portada,
// marcadores, calendario, clasificaciones, agente IA y sincronizador.
// Uso: node tests/contenido-datos-179.test.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
let fallos = 0;
const ok = (cond, msg) => { if (!cond) { fallos++; console.error('FALLO:', msg); } };
const leer = (f) => { const base = fs.readFileSync(path.join(root, f), 'utf8'); const extra = ({"equipo.html":["equipo.css","equipo.js"],"marcadores.html":["marcadores.css","marcadores.js"],"calendario.html":["calendario.css","calendario.js"],"clasificaciones.html":["clasificaciones.css","clasificaciones.js"],"equipos.html":["equipos.css","equipos.js"],"estadisticas.html":["estadisticas.css","estadisticas.js"],"estadisticas-editoriales.html":["estadisticas-editoriales.css","estadisticas-editoriales.js"],"salud-fuentes.html":["salud-fuentes.css","salud-fuentes.js"]})[f]; return extra ? base + "\n" + extra.map((f2) => fs.readFileSync(path.join(root, f2), 'utf8')).join("\n") : base; }; /* v93: HTML+CSS+JS */

// Portada: tomarUnicos solo marca usadas las que pinta. Antes el filter
// marcaba toda la lista y el slice recortaba después: el resto no salía
// ni en su sección ni en «cargar más noticias».
const index = (leer('index.html')+leer('portada.css')+leer('portada.js'));
ok(index.includes('if(salida.length>=limite)break'),
   'index: tomarUnicos debe parar al llegar al límite');
ok(!index.includes('lista.filter(n=>{const key=n.enlace||n.titulo;if(!key||usados.has(key))return false;usados.add(key);return true}).slice(0,limite)'),
   'index: sigue el tomarUnicos que marcaba toda la lista como usada');

// Marcadores: la pastilla HOY es hoy en Madrid, no el día seleccionado;
// el respaldo completa a SportAPI y Real Madrid no es Atlético Madrid.
const marc = leer('marcadores.html');
ok(marc.includes('tab("HOY",fmtShort(today)') && marc.includes('keyOf(selected)===keyOf(today)'),
   'marcadores: HOY debe ser el día de hoy, no el seleccionado');
ok(marc.includes('[...fallback,...apiMatches]'),
   'marcadores: el respaldo debe completar a SportAPI, no desaparecer');
ok(marc.includes('AMBIGUOS') && marc.includes('"madrid"'),
   'marcadores: un token ambiguo suelto no debe fusionar clubes');
ok(marc.includes('(!isLive(m)&&!isDone(m))'),
   'marcadores: un 0-0 provisional de programado no es un empate');

// Calendario: día del partido en Madrid, Próximos sin pasados sin
// resolver, aviso de fútbol español caducado y un solo refresco en vuelo.
const cal = leer('calendario.html');
ok(cal.includes('function matchDayKey(m)') && cal.includes('filtered(dayKey(selectedDay))') && cal.includes('calendarMatchesByDay'),
   'calendario: el día debe agruparse en hora de Madrid');
ok(cal.includes('dateOf(m).getTime()>Date.now()-3*3600*1000'),
   'calendario: Próximos no debe traer partidos pasados sin resolver');
ok(cal.includes('edadEspanolH>24'),
   'calendario: debe avisar si el fútbol español lleva días sin sincronizar');
ok(cal.includes('liveCalEnVuelo'),
   'calendario: un solo refresco en directo en vuelo');
ok(cal.includes('spanishSinDuplicados') && cal.includes('pdLaLiga[index++]'),
   'calendario: solo se descarta el duplicado BDF que PD trae de verdad');

// Clasificaciones: sin carrera al cambiar de liga, forma saneada y
// aviso de tabla incompleta o con posiciones repetidas.
const clas = leer('clasificaciones.html');
ok(clas.includes('let loadSeq=0') && clas.includes('if(seq!==loadSeq)return'),
   'clasificaciones: falta la guarda anti-carrera');
ok(clas.includes('filter(x=>["W","D","L"].includes(x))'),
   'clasificaciones: la forma solo debe pintar V/E/D conocidos');
ok(clas.includes('tablaRara'),
   'clasificaciones: debe avisar de tabla incompleta o repetida');

// Agente IA: noticias primero con presupuesto por documento, bloque
// honesto sin tabla y próximo partido sin aplazados/cancelados.
const agente = leer('supabase/functions/agente-ia/index.ts');
ok(agente.includes('docsOrdenados') && agente.includes('docChars + raw.length > 1100'),
   'agente: el contexto debe repartir presupuesto por documento');
ok(agente.includes('no consta en los datos del sitio ahora mismo'),
   'agente: sin tabla de la competición debe decirlo, no inventarla');
ok(agente.includes('["POSTPONED", "CANCELLED", "SUSPENDED", "ABANDONED"].includes(m.status)'),
   'agente: el próximo partido no puede ser un aplazado/cancelado');

// Sincronizador: no publicar tablas incompletas ni dejar ventana vacía.
const sinc = leer('sincronizar_clasificaciones.py');
ok(sinc.includes('tabla incompleta') && sinc.includes('"equipos":20'),
   'sincronizador: debe conservar la tabla si viene incompleta');
ok(sinc.includes('resolution=merge-duplicates,return=minimal') &&
   sinc.includes('"updated_at":f"lt.{sello}"'),
   'sincronizador: upsert primero y borrado de obsoletas después');

if (fallos) { console.error(fallos + ' fallos'); process.exit(1); }
console.log('contenido-datos-179: OK');
