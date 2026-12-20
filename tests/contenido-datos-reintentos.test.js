// Contenido/datos tras PR #123: reintento en espera, og:image y
// frescura honesta de noticias/Fabrizio (2026-12-19).
// Uso: node tests/contenido-datos-reintentos.test.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
let fallos = 0;
const ok = (cond, msg) => { if (!cond) { fallos++; console.error('FALLO:', msg); } };
const leer = f => fs.readFileSync(path.join(root, f), 'utf8');

// Resúmenes: con cuota sobrante no puede haber una ejecución a cero
// mientras queden resumibles en espera reintentables.
const gen = leer('generar_resumenes_ia.py');
ok(gen.includes('MAX_REINTENTOS_EN_ESPERA = 8') &&
   gen.includes('en_espera_reintentables'),
   'resúmenes: falta la fase de reintento en espera');
ok(gen.includes('SUELO_REINTENTO_BLOQUEO_HORAS = 3') &&
   gen.includes('detalle == "HTTP 403"'),
   'resúmenes: el 403 debe tener suelo largo entre reintentos');
ok(gen.includes('"reintentos_espera": dict(reintentos_espera)'),
   'resúmenes: el diagnóstico debe contar los reintentos en espera');
// La foto del artículo original rellena la noticia sin imagen del RSS.
ok(gen.includes('"og:image"') && gen.includes('imagen_original_valida') &&
   gen.includes('imagenes_nuevas'),
   'resúmenes: falta aprovechar og:image del artículo original');
ok(gen.includes('return texto[:12000], respuesta.url, imagen'),
   'resúmenes: obtener_texto_original debe devolver también la imagen');

// Noticias: srcset con mayor ancho y foto conservada entre pasadas.
const act = leer('actualizar_noticias.py');
ok(act.includes('srcset|data-srcset'),
   'noticias: extraer_imagen debe leer srcset/data-srcset');
ok(act.includes('imagenes_anteriores') &&
   act.includes('url_imagen_valida(\n        imagenes_anteriores.get(enlace_original))'),
   'noticias: la imagen conseguida no debe perderse entre pasadas');

// Portada: frescura honesta (noticias >45 min y Fabrizio >12 h sin revisar).
const index = (leer('index.html')+leer('portada.css')+leer('portada.js'));
ok(index.includes('edadNoticiasMin>45') &&
   index.includes('puede no estar al día'),
   'index: debe avisar si las noticias llevan >45 min sin actualizar');
ok(index.includes('Último post de Fabrizio:') &&
   index.includes('Lleva más de 12 h sin revisarse'),
   'index: mercado debe sellar último post y revisión de Fabrizio');
ok(index.includes('fichajesMeta'),
   'index: debe conservar los metadatos de datos_fichajes.json');

if (fallos) { console.error(fallos + ' fallos'); process.exit(1); }
console.log('contenido-datos-reintentos: OK');
