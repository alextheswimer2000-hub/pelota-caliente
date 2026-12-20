// Contenido/datos: estados Football-Data y frescura honesta (2026-12-19).
// Uso: node tests/contenido-datos-frescura.test.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
let fallos = 0;
const ok = (cond, msg) => { if (!cond) { fallos++; console.error('FALLO:', msg); } };
const leer = (f) => { const base = fs.readFileSync(path.join(root, f), 'utf8'); const extra = ({"equipo.html":["equipo.css","equipo.js"],"marcadores.html":["marcadores.css","marcadores.js"],"calendario.html":["calendario.css","calendario.js"],"clasificaciones.html":["clasificaciones.css","clasificaciones.js"],"equipos.html":["equipos.css","equipos.js"],"estadisticas.html":["estadisticas.css","estadisticas.js"],"estadisticas-editoriales.html":["estadisticas-editoriales.css","estadisticas-editoriales.js"],"salud-fuentes.html":["salud-fuentes.css","salud-fuentes.js"]})[f]; return extra ? base + "\n" + extra.map((f2) => fs.readFileSync(path.join(root, f2), 'utf8')).join("\n") : base; }; /* v93: HTML+CSS+JS */

// Football-Data usa IN_PLAY/PAUSED; SportAPI, INPLAY/HT. Ambos deben contar
// como en juego en marcadores y en el centro de partidos de la portada.
const marc = leer('marcadores.html');
ok(marc.includes('"INPLAY","IN_PLAY","PAUSED"'),
   'marcadores: isLive debe reconocer IN_PLAY/PAUSED');
ok(marc.includes('const isStaleLive=') && marc.includes('165*60*1000'),
   'marcadores: falta la guarda de directo congelado (>2 h 45)');
ok(marc.includes('return isStaleLive(m)||'),
   'marcadores: un directo congelado debe salir SIN ACTUALIZAR');
ok(marc.includes('scheduleUpdatedAt=ja.ultima_actualizacion'),
   'marcadores: el respaldo debe sellar su fecha, no "fecha desconocida"');
ok(marc.includes('último marcador conocido'),
   'marcadores: la ficha debe avisar de marcador sin actualizar');

const index = (leer('index.html')+leer('portada.css')+leer('portada.js'));
ok(index.includes('"INPLAY","IN_PLAY","PAUSED"'),
   'index: liveStates debe reconocer IN_PLAY/PAUSED');
ok(index.includes('IN_PLAY:"EN JUEGO"') && index.includes('FINISHED:"FINAL"'),
   'index: statusLabel debe traducir IN_PLAY/FINISHED');
ok(index.includes('function isStaleLive(m)') && index.includes('"SIN ACTUALIZAR"'),
   'index: falta la guarda de directo congelado');

const cal = leer('calendario.html');
ok(cal.includes('const enJuego=m.estado==="IN_PLAY"') &&
   cal.includes('(done(m)||enJuego)&&m.goles_local!==null'),
   'calendario: el marcador en juego debe verse, no solo el final');
ok(cal.includes('congelado?"SIN ACTUALIZAR"'),
   'calendario: un en-juego congelado debe avisarse');

const clas = leer('clasificaciones.html');
ok(clas.includes('timeZone:"Europe/Madrid"') && clas.includes('horasSinActualizar>=8'),
   'clasificaciones: sello en hora peninsular y aviso a las 8 h');

// Resúmenes: extractor con más material verificable del artículo original.
const gen = leer('generar_resumenes_ia.py');
ok(gen.includes('MIN_TEXTO_ORIGINAL = 350'),
   'resúmenes: umbral de texto original en 350');
ok(gen.includes('"description", "abstract", "summary"'),
   'resúmenes: JSON-LD description/abstract/summary aprovechables');
ok(gen.includes('tag in ("p", "h2")'),
   'resúmenes: la entradilla h2 cuenta como texto editorial');

// Imágenes RSS: ni vídeos ni placeholders; manda el mayor ancho declarado.
const act = leer('actualizar_noticias.py');
ok(act.includes('".mp4"') && act.includes('/default.jpg'),
   'noticias: url_imagen_valida debe rechazar vídeo y placeholder');
ok(act.includes('sorted(candidatos, key=lambda c: -c[0])'),
   'noticias: debe preferirse la imagen de mayor ancho');

if (fallos) { console.error(fallos + ' fallos'); process.exit(1); }
console.log('contenido-datos-frescura: OK');
