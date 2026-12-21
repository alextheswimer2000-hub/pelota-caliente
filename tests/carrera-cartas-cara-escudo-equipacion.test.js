const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

// Modo Carrera partido (v87): conjunto HTML+CSS+JS.
const html = ["modo-carrera.html", "modo-carrera.css", "modo-carrera-hub.css",
  "carrera-musica-entrenamiento.js", "modo-carrera.js"].map((f) => fs.readFileSync(f, "utf8")).join("\n");
// Crear partida partido (v103): conjunto HTML+CSS+JS.
const crear = ["crear-partida.html", "crear-partida.css", "crear-partida.js"]
  .map((f) => fs.readFileSync(f, "utf8")).join("\n");
const sw = fs.readFileSync("sw.js", "utf8");
const identidad = require("../carrera-identidad.js");

test("equipacion propia SVG con colores y patron del club", () => {
  assert.deepEqual(identidad.pcKitColors({ club_name: "Barcelona" }),
    { primary: "#a50044", secondary: "#004d98", pattern: "stripes", known: true });
  assert.equal(identidad.pcKitColors({ club_name: "Real Madrid" }).pattern, "solid");
  assert.equal(identidad.pcKitColors({ club_name: "Rayo Vallecano" }).pattern, "sash");
  const desconocido = identidad.pcKitColors({ club_name: "Club Inventado XYZ" });
  assert.equal(desconocido.known, false);
  assert.ok(desconocido.primary && desconocido.secondary && desconocido.pattern);
  const local = identidad.pcKitSvg({ club_name: "Atlético Madrid" }, "home");
  const visitante = identidad.pcKitSvg({ club_name: "Atlético Madrid" }, "away");
  assert.ok(local.includes("<svg") && local.includes("Equipación local"));
  assert.ok(visitante.includes("Equipación visitante"));
  assert.notEqual(local, visitante, "visitante es variante derivada");
  assert.ok(!/nike|adidas|puma/i.test(local), "sin marcas");
});

test("escudo del club con fallback digno de iniciales", () => {
  const conLogo = identidad.pcCrestMarkup({ club_name: "Barcelona", logo_url: "https://example.test/b.png" });
  assert.ok(conLogo.includes('alt="Escudo de Barcelona"'));
  assert.ok(conLogo.includes("pc-crest-fallback"), "fallback si el escudo falla");
  assert.ok(conLogo.includes('loading="lazy"') && conLogo.includes('decoding="async"'));
  const sinLogo = identidad.pcCrestMarkup({ club_name: "Real Sociedad" });
  assert.ok(sinLogo.includes("pc-crest-fallback") && sinLogo.includes("RS"));
  assert.ok(!sinLogo.includes("<img"), "sin imagen rota sin logo");
});

test("carta de cara: foto libre por verificar, escudo y equipacion sin tapar", () => {
  const carta = identidad.pcPlayerFace(
    { player_name: "Lamine Yamal" },
    { club_name: "Barcelona", logo_url: "https://example.test/b.png" },
    { creditVisible: true });
  assert.ok(carta.includes('data-pc-face="Lamine Yamal"'), "se hidrata con foto libre verificada");
  assert.ok(carta.includes("pc-crest-mini") && carta.includes("pc-kit-mini"));
  assert.ok(carta.includes("LY"), "iniciales mientras tanto o si no hay foto libre");
  const ficticio = identidad.pcPlayerFace(
    { player_name: "Canterano Propio", development: { origin: "academy" } },
    { club_name: "Barcelona" });
  assert.ok(!ficticio.includes("data-pc-face"), "nunca cara real para un ficticio");
  const autorizada = identidad.pcPlayerFace(
    { player_name: "Jugador", photo_url: "https://example.test/p.jpg" },
    { club_name: "Sevilla" });
  assert.ok(autorizada.includes("pc-face-img") && !autorizada.includes("data-pc-face"));
});

test("resolver de caras exige entidad unica de futbolista y licencia libre", () => {
  const src = fs.readFileSync("carrera-identidad.js", "utf8");
  assert.ok(src.includes("wbsearchentities") && src.includes("wbgetentities"));
  assert.ok(src.includes('occupations.indexOf("Q937857")'), "ocupacion futbolista");
  assert.ok(src.includes("good.length === 1"), "ambiguo = sin foto");
  assert.ok(src.includes("cc by|cc0|public domain"), "solo licencias libres");
  assert.ok(src.includes("wikimedia.org"), "solo Commons");
  assert.ok(src.includes("IntersectionObserver"), "hidratacion perezosa al verse");
  assert.ok(src.includes("pc-free-face-v1:"), "cache local de caras");
});

test("cartas aplicadas en cabecera, hub, once, Foco, plantilla y ficha", () => {
  assert.ok(html.includes("career-club-crest-big"), "escudo grande en cabecera");
  assert.ok(html.includes('pcKitSvg(club,"home")') && html.includes('pcKitSvg(club,"away")'),
    "equipaciones local y visitante en cabecera");
  assert.ok(html.includes("pcPlayerFace(p,club,{creditVisible:true})"), "protagonistas/plantilla");
  assert.ok(html.includes("pcPlayerFace(p,club)"), "once del hub");
  assert.ok(html.includes("pcPlayerFace(pcBest,club"), "Foco");
  assert.ok(html.includes("pcPlayerFace(p,marketClub"), "mercado con su club");
  assert.ok(html.includes("pcPlayerFace(player,currentCareer.managerClub)"), "once tactico");
  assert.ok(html.includes("pcPlayerFace(p,playerClub"), "ficha");
  assert.ok(html.includes("planner-slot-face") && html.includes("planner-bench-face"), "planificador");
  assert.ok(html.includes("pcEnrichClubCrests(db,currentCareer.clubs"), "escudos en partidas guardadas");
  assert.ok(html.includes("object-position:50% 16%"), "cara entera sin cortar");
  assert.ok(html.includes("safe-area-inset-left"), "safe-area en apaisado");
  assert.ok(html.includes("./carrera-identidad.js"), "modulo compartido cargado");
});

test("crear partida muestra escudo y equipacion al elegir club", () => {
  assert.ok(crear.includes("club:career_clubs(id,name,short_name,logo_url)"));
  assert.ok(crear.includes("pcKitColors(club)") && crear.includes('pcKitSvg(club,"home")'));
  assert.ok(crear.includes("./carrera-identidad.js"));
});

test("SW renovado y modulo precacheado", () => {
  assert.ok(Number((sw.match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 78);
  assert.ok(sw.includes('"./carrera-identidad.js"'));
});
