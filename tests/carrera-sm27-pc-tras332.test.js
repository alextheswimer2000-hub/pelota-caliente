const test=require("node:test");const assert=require("node:assert/strict");const fs=require("node:fs");
const css=fs.readFileSync("modo-carrera-hub.css","utf8");
const block=css.slice(css.lastIndexOf("SM27-PC tras332"));
test("feed izquierda y once fijo derecha en apaisado/ordenador",()=>{
 assert.ok(block.includes('"tasks lineup" "match lineup"'));
 assert.ok(block.includes("position:sticky"));
 assert.ok(block.includes("display:flex!important"));
});
test("colores Pelota Caliente y rail difuminado",()=>{
 assert.ok(block.includes("#ff3548"));assert.ok(block.includes("#ffbf47"));
 assert.ok(block.includes("backdrop-filter:blur(18px)"));
});
test("inicio compacto en movil tumbado y once visible en vertical",()=>{
 assert.ok(block.includes("@media(orientation:landscape) and (max-height:520px)"));
 assert.ok(block.includes('"top" "match" "lineup"'));
});
