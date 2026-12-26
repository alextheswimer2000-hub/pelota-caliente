// Marcadores veloz + escudos + orden (2026-12-19): LaLiga arriba, luego
// europeas, luego el resto; Celta y CD Extremadura destacados.
const fs=require('fs'),path=require('path'),root=path.join(__dirname,'..');
let f=0;const ok=(c,m)=>{if(!c){f++;console.error('FALLO:',m)}};
const s=['marcadores.html','marcadores.css','marcadores.js'].map(f=>fs.readFileSync(path.join(root,f),'utf8')).join('\n'); /* v91 */
ok(s.includes('EUROPEAN_LEAGUES')&&s.includes('if(famous===0)return [0,'),'orden: LaLiga primera');
ok(s.includes('isFavMatch')&&s.includes('fav-star'),'favoritos destacados con estrella');
ok(s.includes('"celtavigo","celta","extremadura"'),'favoritos por defecto Celta y Extremadura');
ok(s.includes('crests.football-data.org/558.png'),'escudo real Celta');
ok(s.includes('CD_Extremadura_logo.svg'),'escudo real CD Extremadura');
ok(s.includes('--crest-hue')&&s.includes('clip-path:polygon'),'fallback escudo bonito con color por equipo');
ok(!s.includes('cache:"no-store"')&&!s.includes('"&t="+Date.now()'),'sin cache-buster que frenaba la carga');
ok(s.includes('Promise.allSettled([fetchJson("./datos_proximos.json")'),'calendarios en paralelo');
ok(s.includes('const apiPromise=load();'),'directo en paralelo, no en serie');
ok(s.includes('[...fallback,...apiMatches]'),'fusion API+calendario: RFEF no desaparece y el directo prevalece');
ok(s.includes('content-visibility:auto'),'render ligero de ligas fuera de pantalla');
ok(s.includes('rel="preload" as="fetch" href="./datos_proximos.json"'),'preload calendario');
if(f){console.error(f+' fallos');process.exit(1)}console.log('OK marcadores-veloz-escudos');
