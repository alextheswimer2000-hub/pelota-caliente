const test=require("node:test");const assert=require("node:assert/strict");const fs=require("node:fs");
const css=fs.readFileSync("modo-carrera-hub.css","utf8");
const js=fs.readFileSync("modo-carrera.js","utf8");
const sw=fs.readFileSync("sw.js","utf8");
const block=css.slice(css.lastIndexOf("SM27-PC tras333"));
test("feed completo izquierda: hero, protagonistas y premios con area propia",()=>{
 assert.ok(block.includes('"hero lineup" "players lineup"'));
 assert.ok(block.includes('"streak lineup" "awards lineup"'));
 assert.ok(block.includes(">.career-game-hero{grid-area:hero;display:grid!important"));
 assert.ok(block.includes(">.career-players-feature{grid-area:players;display:block!important"));
 assert.ok(block.includes(".pc-lineup-panel:not(.pc-lineup-pitch-panel){grid-area:awards;display:block!important"));
 // Las piezas que pinta el JS siguen existiendo (no se borra funcion).
 for(const clase of ["career-game-hero","career-players-feature","pc-lineup-pitch-panel","pc-tasks","pc-foco","pc-board"])
  assert.ok(js.includes(clase),clase);
});
test("once fijo derecha con campo dibujado y altura dentro del hueco visible",()=>{
 assert.ok(block.includes("max-height:calc(100dvh - 76px)"));
 assert.ok(block.includes("radial-gradient(ellipse 34% 17% at 50% 54%"),"circulo central");
 assert.ok(block.includes("repeating-linear-gradient(90deg,#14532d"),"franjas del campo");
 assert.ok(css.includes("position:sticky"),"once fijo al hacer scroll del feed");
});
test("cartas del once: cara vertical, escudo y equipacion legibles",()=>{
 assert.ok(block.includes(".pc-lineup-player .pc-face{flex:0 0 46px;width:46px;height:56px"));
 assert.ok(block.includes(".pc-crest-mini{width:30%"));
 assert.ok(block.includes(".pc-kit-mini{width:44%"));
 assert.ok(js.includes("pcPlayerFace(p,club)"),"cara con escudo/equipacion en el once");
});
test("movil tumbado: rail fino difuminado, feed y once sin apretarse, inicio en un pantallazo",()=>{
 assert.ok(block.includes("@media(orientation:landscape) and (min-width:700px) and (max-height:560px)"));
 assert.ok(block.includes("grid-template-columns:118px minmax(0,1fr)"),"rail fino");
 assert.ok(block.includes("minmax(266px,.94fr)"),"once derecha sin comerse el feed");
 assert.ok(block.includes("max-height:calc(100dvh - 66px)"),"once bajo la barra compacta sin tapar");
 assert.ok(block.includes(".hero.pc-title{grid-template-columns:minmax(0,1.02fr) minmax(0,.98fr)"),"inicio menu izquierda cartas derecha");
 assert.ok(css.includes("backdrop-filter:blur(18px)"),"rail difuminado");
});
test("colores Pelota Caliente, sin pago/anuncios y SW renovado",()=>{
 assert.ok(block.includes("#ffbf47"));
 assert.ok(!/premium|anuncio/i.test(block));
 assert.ok(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/)||[])[1])>=151,"SW v151 o posterior");
});
