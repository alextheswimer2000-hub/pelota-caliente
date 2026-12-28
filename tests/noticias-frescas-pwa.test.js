const test=require("node:test");const assert=require("node:assert");const fs=require("node:fs");const path=require("node:path");const root=path.join(__dirname,"..");const read=n=>fs.readFileSync(path.join(root,n),"utf8");
test("noticias y fichajes network-first en la app instalada",()=>{
 const sw=read("sw.js");const bloque=sw.slice(sw.indexOf("STALE_WHILE_REVALIDATE"),sw.indexOf("SLOW_DATA_FRESH_MS"));
 assert.ok(!bloque.includes('"noticias.json"'),"noticias fuera de SWR");
 assert.ok(!bloque.includes('"datos_fichajes.json"'),"fichajes fuera de SWR");
 assert.ok(sw.includes("pelota-caliente-v158"));
 assert.ok(read("portada.js").includes('fetch("./noticias.json",{cache:"no-cache"})'));
 assert.ok(read("navegacion.js").includes("controllerchange"),"aviso de version nueva");
});
