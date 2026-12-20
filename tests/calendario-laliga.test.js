// Calendario: LaLiga (PD/BDF_spain-1) reconocible y primera (2026-12-19).
// Uso: node tests/calendario-laliga.test.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
let fallos = 0;
const ok = (cond, msg) => { if (!cond) { fallos++; console.error('FALLO:', msg); } };

const cal = ['calendario.html','calendario.css','calendario.js'].map(f=>fs.readFileSync(path.join(root,f),'utf8')).join('\n'); /* v91 */
// PD y BDF_spain-1 se normalizan a la misma competición canónica: LaLiga.
ok(cal.includes('const competitionAliases={"BDF_spain-1":"PD"}'),
   'calendario: falta el alias BDF_spain-1 -> PD');
ok(cal.includes('function normalizeCompetition(m)'),
   'calendario: falta normalizeCompetition');
ok(cal.includes('all.forEach(normalizeCompetition);'),
   'calendario: los partidos no se normalizan al cargar');
ok(!cal.includes('Primera Division') && !cal.includes('Primera División'),
   'calendario: no debe quedar el nombre Primera División');
// El catálogo manda en nombre y orden: LaLiga, Premier, Champions, grandes.
const catalogo = cal.slice(cal.indexOf('const competitionCatalog'),
                           cal.indexOf('const competitionByCode'));
const codigos = [...catalogo.matchAll(/\{code:"([^"]+)",name:"([^"]+)"/g)]
  .map(m => [m[1], m[2]]);
ok(JSON.stringify(codigos.slice(0, 3)) ===
   JSON.stringify([['PD', 'LaLiga'], ['PL', 'Premier League'],
                   ['CL', 'Champions League']]),
   'calendario: el catálogo debe empezar PD/LaLiga, PL, CL');
// populateCompetitions no sobrescribe el catálogo y ordena por prioridad.
const populate = cal.slice(cal.indexOf('function populateCompetitions()'),
                           cal.indexOf('const done='));
ok(populate.includes('!available.has(code)'),
   'populateCompetitions: los datos no deben sobrescribir el catálogo');
ok(populate.includes('competitionPriority(a.code)-competitionPriority(b.code)'),
   'populateCompetitions: debe ordenar por prioridad del catálogo');
// La vista diaria ordena por prioridad, no alfabéticamente por nombre.
const renderDay = cal.slice(cal.indexOf('function renderDay()'),
                            cal.indexOf('function renderDayShortcuts()'));
ok(renderDay.includes('competitionPriority(a.codigo_competicion)-competitionPriority(b.codigo_competicion)'),
   'renderDay: debe ordenar por prioridad del catálogo');
ok(renderDay.includes('name=code==="PD"?"LaLiga"'),
   'renderDay: la cabecera PD debe decir LaLiga');

if (fallos) { console.error(`${fallos} fallo(s)`); process.exit(1); }
console.log('OK calendario-laliga: PD/BDF_spain-1 = LaLiga y primera por prioridad');
