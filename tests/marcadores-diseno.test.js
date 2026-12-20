// Diseño marcadores tipo BeSoccer con identidad propia (2026-12-19).
const fs=require('fs'),path=require('path'),root=path.join(__dirname,'..');
let f=0;const ok=(c,m)=>{if(!c){f++;console.error('FALLO:',m)}};
const s=['marcadores.html','marcadores.css','marcadores.js'].map(f=>fs.readFileSync(path.join(root,f),'utf8')).join('\n'); /* v91 */
['"AYER"','"HOY"','DIRECTO','"MAÑANA"','liveOnly'].forEach(x=>ok(s.includes(x),'pestaña '+x));
ok(s.includes('leagueFlag')&&s.includes('🇪🇸')&&s.includes('lg-flag'),'liga con bandera y país');
ok(s.includes('.club img{width:34px'),'escudos grandes');
ok(s.includes('pill fin')&&s.includes('"FIN"'),'resultado FIN');
ok(s.includes('pill live')&&s.includes('||"LIVE")'),'LIVE con minuto');
ok(s.includes('tvOf')&&s.includes('tv-chip'),'TV solo si hay dato');
ok(!s.includes('Tus favoritos'),'sin seccion de favoritos abajo');ok(s.includes('openTeamStats'),'pulsar equipo abre estadisticas completas');
ok(!/besoccer/i.test(s),'sin assets ni marca BeSoccer');
const est=['estadisticas.html','estadisticas.css','estadisticas.js'].map(f=>fs.readFileSync(path.join(root,f),'utf8')).join('\n'); /* v93 */
['DIRECTO','ESTADÍSTICAS','FICHAJES','datos_fichajes.json','datos_clasificaciones.json','live-scores','equipo.html?id='].forEach(x=>ok(est.includes(x),'estadisticas: '+x));
['classifyEvent','Gol de penalti','Penalti fallado','Penalti parado','Expulsión','Sustitución','🧤🎯','❌🎯'].forEach(x=>ok(s.includes(x),'eventos: '+x));
ok(!s.includes('EVENT_LABELS'),'eventos: sin VAR/descanso/final en la lista');
if(f){console.error(f+' fallos');process.exit(1)}console.log('OK marcadores-diseno');
