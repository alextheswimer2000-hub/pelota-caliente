/* Juegos/IA/seguridad tras #309: guardia IA para atributos de
   FIFA/EA FC, goles/partidos con la seleccion y tiempos de baja
   (cifras que el contexto no trae y el modelo rellena de memoria),
   y test tras298 con invariante de SW en vez de version exacta.
   Sin migracion BD: no se toca RLS en esta tanda.
   Ejecutar: node tests/juegos-ia-seguridad-tras309.test.js */
const assert=require("node:assert"),fs=require("node:fs"),path=require("node:path");
const read=n=>fs.readFileSync(path.join(__dirname,"..",n),"utf8");
const agente=read("supabase/functions/agente-ia/index.ts");
for(const p of ["ultimate team","veces internacional","tiempo de baja","atributos de FIFA/EA FC","goles con la seleccion"])
  assert.ok(agente.includes(p),"guardia IA: "+p);
assert.ok(agente.includes("footballStatsIntent && !basketNewsIntent"),"noticias exentas");
assert.ok(agente.includes("const footballStatsIntent = !basket && !gameIntent"),"juegos exentos");
assert.ok(!read("tests/juegos-ia-seguridad-tras298.test.js").includes('v110";'),"sin version exacta caducada");
assert.ok(read("marcadores.js").includes("liveSoon?10000:60000"),"directo 10 s intacto");
assert.ok(read("index.html").includes("data-pc-visitas-hoy hidden"),"contador privado intacto");
console.log("juegos-ia-seguridad-tras309 ok");
