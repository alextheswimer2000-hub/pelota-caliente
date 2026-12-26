const fs=require("fs"),assert=require("assert");
const read=f=>fs.readFileSync(f,"utf8");
for(const [html,css,js,max] of [["index.html","portada.css","portada.js",45000],["basket-arena.html","basket-arena.css","basket-arena.js",30000],["fantasy.html","fantasy.css","fantasy.js",34000]]){
 const h=read(html);
 assert.ok(Buffer.byteLength(h)<max,html+" ligero: "+Buffer.byteLength(h));
 assert.ok(h.includes(`<link rel="stylesheet" href="./${css}">`),html+" enlaza css");
 assert.ok(h.includes(`<script defer src="./${js}"></script>`),html+" enlaza js en su punto");
 assert.ok(h.includes(`<link rel="preload" as="script" href="./${js}" fetchpriority="low">`),html+" preload js");
 assert.ok(read(css).length>30000&&read(js).length>60000,html+" piezas con contenido");
 assert.ok(read("sw.js").includes(`"./${css}"`)&&read("sw.js").includes(`"./${js}"`),html+" piezas protegidas poda");
}
assert.ok(Number((read("sw.js").match(/CACHE_NAME = "pelota-caliente-v(\d+)"/)||[])[1])>=93,"SW v93 o posterior");
console.log("perf-basket-fantasy-portada-partidos OK");
