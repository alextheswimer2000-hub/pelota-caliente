const fs=require("fs"),assert=require("assert");
const css=fs.readFileSync("modo-carrera-hub.css","utf8");
assert.ok(css.includes("SM27-PC tras359"),"bloque tras359");
assert.ok(css.includes('#workspaceContent:not([data-tab="overview"]){\n  height:100%!important'),"scroll propio resto pestañas >=700px");
assert.ok(css.includes(".workspace-tabs button{min-height:44px}"),"objetivos táctiles pestañas");
console.log("carrera-tras359 OK");
