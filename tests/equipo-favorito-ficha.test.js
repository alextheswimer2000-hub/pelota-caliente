/* Acceso fácil al equipo favorito + ficha completa.
   Ejecutar: node tests/equipo-favorito-ficha.test.js */
const fs = require("fs");
const assert = require("assert");
const read = (name) => { const base = fs.readFileSync(name, "utf8"); const extra = ({"equipo.html":["equipo.css","equipo.js"],"marcadores.html":["marcadores.css","marcadores.js"],"calendario.html":["calendario.css","calendario.js"],"clasificaciones.html":["clasificaciones.css","clasificaciones.js"],"equipos.html":["equipos.css","equipos.js"],"estadisticas.html":["estadisticas.css","estadisticas.js"],"estadisticas-editoriales.html":["estadisticas-editoriales.css","estadisticas-editoriales.js"],"salud-fuentes.html":["salud-fuentes.css","salud-fuentes.js"]})[name]; return extra ? base + "\n" + extra.map((f) => fs.readFileSync(f, "utf8")).join("\n") : base; }; /* v93: HTML+CSS+JS */

/* Cabecera (cuenta.js): cada escudo favorito enlaza a su ficha, también
   sin logo (iniciales), y ya no se filtran los clubes sin escudo. */
const cuenta = read("cuenta.js");
assert(cuenta.includes('link.className = "pc-id-crest-link"'), "escudo favorito es enlace");
assert(cuenta.includes('link.href = "./equipo.html?id=" + encodeURIComponent(team.id)'),
  "escudo de cabecera lleva a equipo.html?id=");
assert(cuenta.includes("Ver la ficha de "), "aria-label de la ficha en cabecera");
assert(!cuenta.includes(".filter((t) => t && t.logo_url)"),
  "favoritos sin logo también aparecen (iniciales enlazadas)");

/* Portada: escudos de cabecera pulsables sin anidar enlaces en el botón
   de perfil + fila de escudos grandes enlazados en «Tu equipo». */
const index = (read("index.html")+read("portada.css")+read("portada.js"));
assert(index.includes('img.dataset.ficha=team.id'), "escudo portada marcado con su equipo");
assert(index.includes('event.target.closest?.("img[data-ficha]")'),
  "clic en escudo de portada interceptado antes de abrir perfil");
assert(index.includes('id="favorite-team-crests"'), "fila de fichas favoritas en portada");
assert(index.includes('a.className="favorite-team-crest"'), "escudo grande enlazado en portada");

/* Equipos: escudo y nombre de cada tarjeta y escudos favoritos enlazan. */
const equipos = read("equipos.html");
assert(equipos.includes('const badge=document.createElement("a")'), "escudo de tarjeta es enlace");
assert(equipos.includes('badge.href="./equipo.html?id="'), "escudo de tarjeta lleva a la ficha");
assert(equipos.includes('link.href="./equipo.html?id="+encodeURIComponent(t.id);link.title="Ver la ficha de "'),
  "escudos favoritos de Equipos enlazan a la ficha");

/* Ficha completa: liga entera, próximos, estadio/historia, jugadores. */
const equipo = read("equipo.html");
for (const id of ["clasificacion-liga", "proximos-partidos", "estadio-historia", "jugadores"])
  assert(equipo.includes('id="' + id + '"'), "sección " + id + " en la ficha");
assert(equipo.includes("function renderLeagueTable"), "clasificación completa de la liga");
assert(equipo.includes('tr=el("tr",mine?"mine":"")'), "fila del club resaltada en su liga");
assert(equipo.includes("formPills(row.form)"), "forma reciente en la tabla");
assert(equipo.includes('fetch("./datos_proximos.json"'), "próximos partidos del calendario real");
assert(equipo.includes("matchIsClub(m.local,aliases)"), "próximos filtrados por el club");
assert(equipo.includes("El filial no es el primer equipo"), "el filial no se cuela en próximos");
assert(equipo.includes("Europe/Madrid"), "horas de próximos en horario peninsular");
/* Estadio/historia solo con fuentes libres y sin inventar. */
assert(equipo.includes("wbsearchentities") && equipo.includes("wikidata.org"),
  "datos estructurados desde Wikidata (CC0)");
assert(equipo.includes("commons.wikimedia.org"), "foto del estadio desde Commons");
assert(equipo.includes("facts.photo.license"), "licencia de la foto al pie");
assert(equipo.includes("Sin foto libre verificada"), "sin foto libre no se pone ninguna");
assert(equipo.includes("Resumen redactado por Pelota Caliente"),
  "historia resumida propia, no copiada");
assert(equipo.includes("no los inventamos"), "sin datos se dice, no se inventa");
assert(equipo.includes("renderStadiumAndHistory();loadClubFacts();loadUpcoming();"),
  "estadio, historia y próximos cargan con la ficha");
/* Lo que ya había sigue: estadísticas, partido a partido y jugadores. */
assert(equipo.includes("Rendimiento del equipo"), "estadísticas del equipo");
assert(equipo.includes("Jugadores y estadísticas"), "plantilla con estadísticas");
assert(equipo.includes("Partido a partido"), "historial partido a partido");

assert(Number((read("sw.js").match(/pelota-caliente-v(\d+)/) || [])[1]) >= 55, "caché PWA renovada");

/* Plantilla móvil: todas las métricas se leen sin deslizar la tabla de lado. */
assert(pageIncludesPlayerTable(), "tabla de jugadores identificable");
function pageIncludesPlayerTable() {
  const page = read("equipo.html");
  return page.includes('id="playersTable"') &&
    page.includes('id="playersPanel"') &&
    page.includes("cell.dataset.label=label") &&
    page.includes("Plantilla móvil: tabla completa sin desplazamiento lateral") &&
    page.includes("#playersTable tbody tr") &&
    page.includes("body:has(#jugadores) .pc-identity{display:none!important}");
}
const rosterPage = read("equipo.html");
assert(rosterPage.includes('p.photo_rights_status==="approved"'),
  "solo se muestran fotos con derechos aprobados");
assert(rosterPage.includes('photo_rights_status,provider_player_id'),
  "la consulta conserva el estado de derechos de las fotos");

console.log("equipo-favorito-ficha: OK");
