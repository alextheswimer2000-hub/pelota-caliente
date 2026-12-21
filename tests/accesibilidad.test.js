// Accesibilidad/móvil: capa compartida + landmark main + enlace de salto.
// Uso: node tests/accesibilidad.test.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
let fallos = 0;
const ok = (cond, msg) => { if (!cond) { fallos++; console.error('FALLO:', msg); } };

const css = fs.readFileSync(path.join(root, 'accesibilidad.css'), 'utf8');
ok(/:focus-visible/.test(css), 'accesibilidad.css: falta foco visible');
ok(/pointer:coarse[\s\S]*min-height:44px/.test(css), 'accesibilidad.css: faltan objetivos táctiles 44px');
ok(/max-width:820px[\s\S]*font-size:16px!important/.test(css), 'accesibilidad.css: faltan inputs 16px anti-zoom iOS');
ok(/\.pc-skip/.test(css) && /\.skip-link/.test(css), 'accesibilidad.css: faltan estilos de enlace de salto');

ok(/\[class\*="eyebrow"\][\s\S]*font-size:11px!important/.test(css), 'accesibilidad.css: faltan suelos de etiqueta 11px');
ok(/\.tag,\.market-chip[\s\S]*font-size:10px!important/.test(css), 'accesibilidad.css: faltan suelos de etiqueta 10px');
ok(/^th\{font-size:11px!important\}/m.test(css), 'accesibilidad.css: falta suelo th 11px en cualquier ancho');

const paginas = fs.readdirSync(root).filter(f => f.endsWith('.html'));
ok(paginas.length >= 20, 'se esperaban al menos 20 páginas HTML');
for (const f of paginas) {
  const s = fs.readFileSync(path.join(root, f), 'utf8');
  // Portada: portada-extra.css va tras accesibilidad.css a proposito
  // (v105: eran los bloques inline tardios y deben seguir ganando la
  // cascada); en el resto accesibilidad.css cierra el head.
  const cierre = f === 'index.html'
    ? /accesibilidad\.css"><link rel="stylesheet" href="\.\/portada-extra\.css">\s*<\/head>/
    : '<link rel="stylesheet" href="./accesibilidad.css"></head>';
  ok(cierre.test ? cierre.test(s) : s.includes(cierre),
     `${f}: accesibilidad.css no cierra el head (portada: con portada-extra.css detras)`);
  ok((s.match(/<main[\s>]/g) || []).length === 1, `${f}: debe haber exactamente un <main>`);
  ok((s.match(/id="contenido"/g) || []).length === 1, `${f}: debe haber exactamente un id="contenido"`);
  ok(/<main[^>]*id="contenido"[^>]*tabindex="-1"/.test(s) ||
     /<main[^>]*tabindex="-1"[^>]*id="contenido"/.test(s),
     `${f}: el main debe ser destino enfocable del salto`);
  ok(/class="(pc-skip|skip-link)" href="#contenido"/.test(s),
     `${f}: falta enlace de salto a #contenido`);
  // Ningún elemento con id duplicado en la misma etiqueta (p. ej. el antiguo
  // <main id="contenido" ... id="inicio"> de modo-carrera.html).
  for (const tag of s.match(/<[a-z][^>]*>/gi) || []) {
    ok((tag.match(/\sid=/g) || []).length <= 1, `${f}: id duplicado en ${tag.slice(0, 80)}`);
  }
}

const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
ok(sw.includes('"./accesibilidad.css"'), 'sw.js: accesibilidad.css fuera del precache');

if (fallos) { console.error(`${fallos} fallo(s)`); process.exit(1); }
console.log(`OK accesibilidad: ${paginas.length} páginas con main, salto, foco, 44px e inputs 16px`);
