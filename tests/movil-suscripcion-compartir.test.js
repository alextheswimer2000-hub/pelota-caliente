/* Móvil, velocidad, suscripción por correo, compartir y huecos de
   publicidad. Ejecutar: node tests/movil-suscripcion-compartir.test.js */
const fs = require("fs");
const assert = require("assert");
const read = (name) => fs.readFileSync(name, "utf8");
const pages = fs.readdirSync(".").filter((f) => f.endsWith(".html"));

/* Todas las páginas: viewport, script nuevo con defer una sola vez,
   sin ids duplicados y sin enlaces internos rotos. */
for (const page of pages) {
  const html = read(page);
  assert(html.includes('name="viewport"'), page + " con viewport");
  /* La 404 va sin scripts externos a propósito (rendimiento) y
     crear-partida es solo crear la partida, sin suscripción ni compartir. */
  assert.strictEqual(
    html.split('<script defer src="./suscripcion-compartir.js"></script>').length - 1,
    page === "404.html" || page === "crear-partida.html" ? 0 : 1,
    page + " carga suscripcion-compartir.js una vez y con defer");
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  assert.strictEqual(new Set(ids).size, ids.length, page + " sin ids duplicados");
  for (const m of html.matchAll(/href="(\.\/[^"#?]+)"/g)) {
    assert(fs.existsSync(m[1].slice(2)), page + " enlace roto: " + m[1]);
  }
  const anchors = [...html.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
  for (const a of anchors) {
    assert(ids.includes(a), page + " ancla rota: #" + a);
  }
}

/* Portada: formulario completo, compartir y dos huecos de publicidad
   en flujo; fuera el hueco oculto antiguo de newsletter. */
const index = (read("index.html")+read("portada.css")+read("portada.js"));
assert(index.includes("Recibe lo mejor del día"));
assert(index.includes("data-pc-suscripcion"));
assert(index.includes('type="email"') && index.includes('autocomplete="email"'));
assert(index.includes("data-pc-consentimiento"));
assert(!/data-pc-consentimiento[^>]*checked/.test(index),
  "consentimiento nunca marcado por defecto");
assert(index.includes("./politica-privacidad.html"));
assert(index.includes("Date de baja"), "baja visible en el formulario");
assert(index.includes("data-pc-compartir"));
assert.strictEqual(index.split("data-pc-publicidad").length - 1, 2,
  "dos huecos de publicidad en portada");
assert(!index.includes("pc-newsletter-slot"), "sin hueco duplicado oculto");

/* Cliente: RPC de Supabase, compartir sin SDKs, publicidad sin
   anuncios ni SDK, lazy de imágenes y pintura al acercarse. */
const js = read("suscripcion-compartir.js");
assert(js.includes("suscribir_correo") && js.includes("baja_correo"));
assert(js.includes("https://wa.me/?text="), "compartir en WhatsApp");
assert(js.includes("twitter.com/intent/tweet"), "compartir en X");
assert(js.includes("facebook.com/sharer/sharer.php"), "compartir en Facebook");
assert(!/adsbygoogle|googlesyndication|connect\.facebook|platform\.twitter/.test(js),
  "sin SDKs de publicidad ni de redes");
assert(js.includes("IntersectionObserver"), "pintado perezoso al acercarse");
assert(js.includes('img.loading = "lazy"') && js.includes('img.decoding = "async"'));
assert(js.includes("data-pc-trampa"), "campo trampa anti-bots");
assert(!/document\.cookie/.test(js), "sin cookies nuevas");

/* CSS compartido: sin desbordamiento lateral, hueco de publicidad en
   flujo con altura reservada (nunca fijo) y objetivos táctiles. */
const css = read("accesibilidad.css");
assert(css.includes("html,body{overflow-x:clip}"));
assert(css.includes(".pc-ad-slot{") && css.includes("min-height:100px"));
assert(!/\.pc-ad-slot\{[^}]*position:\s*fixed/.test(css),
  "la publicidad nunca tapa el contenido");
assert(css.includes(".pc-correo-fila button{min-height:48px"));
assert(css.includes("@media (max-width:560px)"));

/* SW: JS nuevo precacheado y versión subida para que llegue al móvil. */
const sw = read("sw.js");
assert(sw.includes('"./suscripcion-compartir.js"'));
assert(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 51,
  "caché v51 o posterior");

/* Migración: RLS sin políticas, consentimiento exigido en servidor,
   token de baja hasheado, respuesta genérica y tope por red. */
const sql = read("supabase/migrations/20261219260001_suscripciones_correo.sql");
for (const table of ["suscripciones_correo", "suscripciones_sal",
                     "suscripciones_red_dia"]) {
  assert(sql.includes("alter table public." + table + " enable row level security"),
    table + " con RLS");
  assert(sql.includes("revoke all on table public." + table),
    table + " sin grants para anon/authenticated");
}
assert(!/create policy/i.test(sql), "sin políticas: solo RPC");
assert(sql.includes("p_consentimiento is distinct from true"));
assert(sql.includes("extensions.digest(v_token, 'sha256')"),
  "token de baja guardado hasheado");
assert(sql.includes("conteo < 5"), "tope de 5 altas/bajas por red y día");
assert(sql.includes("security definer set search_path to ''"));
assert(sql.includes(
  "grant execute on function public.suscribir_correo(text, boolean, text)"));
assert(sql.includes("grant execute on function public.baja_correo(text, text)"));

/* Privacidad: suscripción, baja, compartir y publicidad explicados. */
const privacidad = read("politica-privacidad.html");
assert(privacidad.includes("Recibe lo mejor del día"));
assert(privacidad.includes("doble opt-in"));
assert(privacidad.includes("Publicidad"));

console.log("movil-suscripcion-compartir: OK (" + pages.length + " páginas)");
