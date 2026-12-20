// Contenido/datos tras PR #128 (2026-12-19): dedup de directos del
// mismo partido, deportes que se colaban, prioridad IA y sello propio.
// Uso: node tests/contenido-datos-129.test.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
let fallos = 0;
const ok = (cond, msg) => { if (!cond) { fallos++; console.error('FALLO:', msg); } };
const leer = f => fs.readFileSync(path.join(root, f), 'utf8');

const act = leer('actualizar_noticias.py');
ok(act.includes('def deduplicar_directos(noticias):') &&
   act.includes('directos_duplicados_descartados'),
   'noticias: falta dedup de directos del mismo partido');
ok(act.includes('noticias, directos_duplicados_descartados = deduplicar_directos(noticias)'),
   'noticias: el dedup debe aplicarse antes del top-100');
ok(act.includes('"futbol-americano"') && act.includes('"cricket"') &&
   act.includes('"hipica"'),
   'noticias: NFL/cricket/hípica deben clasificarse como su deporte');
ok(act.includes('deporte_noticia = "futbol"'),
   'noticias: competición futbolística debe dar deporte fútbol');
// Espejo motivo_no_resumible: «LIVE BLOG:» es directo en ambos scripts.
const gen = leer('generar_resumenes_ia.py');
ok(act.includes('"live blog" in titulo') && gen.includes('"live blog" in titulo'),
   'directos: LIVE BLOG debe contar como directo en recolector y generador');
ok(gen.includes('def prioridad_resumen(noticia):') &&
   gen.includes('prioridad_resumen(n)'),
   'resúmenes: la cuota IA debe ir primero a fútbol/baloncesto');

const index = (leer('index.html')+leer('portada.css')+leer('portada.js'));
ok(index.includes('RESUMEN PROPIO · PELOTA CALIENTE') &&
   index.includes('summary-seal'),
   'index: falta sello de resumen propio');
ok(index.includes('"futbol-americano":"FÚTBOL AMERICANO"') &&
   index.includes('badgeKey'),
   'index: badge por deporte cuando la competición es genérica');
ok(index.includes('"futbol-americano","cricket","golf","rugby","hipica"'),
   'index: Más deportes debe incluir los deportes recién clasificados');

if (fallos) { console.error(fallos + ' fallos'); process.exit(1); }
console.log('contenido-datos-129: OK');
