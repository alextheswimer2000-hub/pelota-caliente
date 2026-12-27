const test=require('node:test');const assert=require('node:assert');const fs=require('node:fs');
const css=fs.readFileSync('modo-carrera-hub.css','utf8');const sw=fs.readFileSync('sw.js','utf8');
test('pestanas no overview con scroll propio en tumbado',()=>{assert.match(css,/workspaceContent:not\(\[data-tab="overview"\]\)\{\s*max-height:calc\(100dvh - 66px\);overflow-y:auto/)});
test('paneles dos columnas squad market academy facilities',()=>{for(const t of['squad','market','academy','facilities'])assert.ok(css.includes(`data-tab="${t}"]`));assert.match(css,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/)});
test('SW v152 o posterior',()=>{assert.match(sw,/v152:/);assert.ok(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/)||[])[1])>=152,"SW v152 o posterior")});
