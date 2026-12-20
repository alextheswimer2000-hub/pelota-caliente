const fs=require('fs'),assert=require('assert');
const idx=(fs.readFileSync(__dirname+'/../index.html','utf8')+fs.readFileSync(__dirname+'/../portada.css','utf8')+fs.readFileSync(__dirname+'/../portada.js','utf8'));
const py=fs.readFileSync(__dirname+'/../actualizar_noticias.py','utf8');
for(const m of ['ESPN Deportes · NBA','AS · NBA','MARCA · NBA','Mundo Deportivo · NBA'])assert(py.includes(m),m);
assert(py.includes('_en_espanol'));
assert(idx.indexOf('id="nba"')<idx.indexOf('id="competiciones"'),'NBA antes que competiciones');
assert(idx.includes('zona-baloncesto')&&idx.includes('en-baloncesto'));
assert(idx.includes('noticias-nba'));
console.log('nba-espanol-zona OK');
