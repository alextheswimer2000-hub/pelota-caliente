const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

// Modo Carrera partido (v87): conjunto HTML+CSS+JS.
const html = ["modo-carrera.html", "modo-carrera.css", "modo-carrera-hub.css",
  "carrera-musica-entrenamiento.js", "modo-carrera.js"].map((f) => fs.readFileSync(f, "utf8")).join("\n");

function sliceBetween(startMarker, endMarker) {
  const start = html.indexOf(startMarker);
  assert.notEqual(start, -1, `No se encuentra ${startMarker}`);
  const end = html.indexOf(endMarker, start);
  assert.notEqual(end, -1, `No se encuentra ${endMarker}`);
  return html.slice(start, end);
}

const source = [
  sliceBetween("function buildRoundRobin", "async function insertBatches"),
  sliceBetween("async function loadAllRows", "async function buildCatalogRosterRows"),
  sliceBetween("const CAREER_CONTINENTAL_SLUGS", "// Cierra partidos de competiciones"),
  sliceBetween("async function closeBackgroundFixtures", "\nfunction buildClubChallengeProfile"),
  sliceBetween("function resolveCounterOffer", "async function makeTransferOffer"),
  "this.loadAllRows = loadAllRows;",
  "this.loadCatalogPlayersForClubs = loadCatalogPlayersForClubs;",
  "this.makeCareerFixtures = makeCareerFixtures;",
  "this.careerScheduleForNextSeason = careerScheduleForNextSeason;",
  "this.fixturesMatchExpected = fixturesMatchExpected;",
  "this.closeBackgroundFixtures = closeBackgroundFixtures;",
  "this.resolveCounterOffer = resolveCounterOffer;",
].join("\n");

function makeContext(extra = {}) {
  const context = {
    console,
    poisson: (lambda) => Math.round(lambda),
    playerMatchStrength: (player) => Number(player.current_overall) || 60,
    currentCareer: { players: [], fixtures: [] },
    db: { from: () => { throw new Error("db no configurada en este test"); } },
    ...extra,
  };
  vm.runInNewContext(source, context);
  return context;
}

test("loadAllRows pagina más allá del truncado de 1000 filas", async () => {
  const ctx = makeContext();
  const all = Array.from({ length: 3726 }, (_, i) => ({ id: i }));
  const ranges = [];
  const { data, error } = await ctx.loadAllRows(() => ({
    range: async (from, to) => {
      ranges.push([from, to]);
      // PostgREST nunca devuelve más de 1000 filas por petición.
      return { data: all.slice(from, Math.min(to + 1, from + 1000)), error: null };
    },
  }));
  assert.equal(error, null);
  assert.equal(data.length, 3726);
  assert.equal(data[3725].id, 3725);
  assert.ok(ranges.length > 1);
});

test("loadAllRows termina bien con un múltiplo exacto de página", async () => {
  const ctx = makeContext();
  const all = Array.from({ length: 1000 }, (_, i) => ({ id: i }));
  const { data, error } = await ctx.loadAllRows(() => ({
    range: async (from, to) => ({ data: all.slice(from, to + 1), error: null }),
  }));
  assert.equal(error, null);
  assert.equal(data.length, 1000);
});

test("el catálogo de jugadores se carga por trozos de clubes y paginado", async () => {
  const clubIds = Array.from({ length: 126 }, (_, i) => `club-${i}`);
  // 30 jugadores por club: 3780 en total, muy por encima del truncado.
  const catalog = clubIds.flatMap((clubId) =>
    Array.from({ length: 30 }, (_, i) => ({ id: `${clubId}-p${i}`, name: `Jugador ${i}`, current_club_id: clubId })));
  const inCalls = [];
  const db = {
    from: () => {
      let chunk = [];
      const builder = {
        select: () => builder,
        in: (column, values) => { chunk = values; inCalls.push(values.length); return builder; },
        eq: () => builder,
        not: () => builder,
        order: () => builder,
        range: async (from, to) => ({
          data: catalog.filter((p) => chunk.includes(p.current_club_id)).slice(from, to + 1),
          error: null,
        }),
      };
      return builder;
    },
  };
  const ctx = makeContext({ db });
  const { data, error } = await ctx.loadCatalogPlayersForClubs(clubIds);
  assert.equal(error, null);
  assert.equal(data.length, 3780);
  assert.ok(inCalls.every((n) => n <= 40), "ningún .in() lleva cientos de clubes");
  const clubsWithPlayers = new Set(data.map((p) => p.current_club_id));
  assert.equal(clubsWithPlayers.size, 126, "ningún club queda vacío");
});

test("la siguiente temporada repite cada competición con sus clubes", () => {
  const ctx = makeContext();
  const laliga = Array.from({ length: 20 }, (_, i) => `liga-${i}`);
  const premier = Array.from({ length: 20 }, (_, i) => `prem-${i}`);
  // Champions comparte clubes con las ligas, como en la partida real.
  const champions = [...laliga.slice(0, 4), ...premier.slice(0, 4),
    ...Array.from({ length: 28 }, (_, i) => `champ-${i}`)];
  const fixtures = [];
  const pushRound = (slug, ids) => {
    for (let i = 0; i < ids.length; i += 2) {
      fixtures.push({ season: "2026/27", competition_slug: slug, home_club_id: ids[i], away_club_id: ids[i + 1], status: "finished" });
    }
  };
  pushRound("laliga", laliga);
  pushRound("premier", premier);
  pushRound("champions", champions);
  fixtures.push({ season: "2025/26", competition_slug: "laliga", home_club_id: "viejo-1", away_club_id: "viejo-2", status: "finished" });

  const schedule = ctx.careerScheduleForNextSeason(
    { competition_slug: "laliga", calendar_model: "double_round_robin" },
    fixtures, "2026/27", []);
  const bySlug = Object.fromEntries(schedule.map((e) => [e.competition.slug, e]));
  assert.equal(bySlug.laliga.clubIds.length, 20);
  assert.equal(bySlug.premier.clubIds.length, 20);
  assert.equal(bySlug.champions.clubIds.length, 36);
  assert.equal(bySlug.champions.competition.competition_type, "continental");

  const next = schedule.flatMap((entry) =>
    ctx.makeCareerFixtures(entry.clubIds, entry.competition, "2027/28")
      .map((f) => ({ ...f, competition_slug: entry.competition.slug })));
  const count = (slug) => next.filter((f) => f.competition_slug === slug).length;
  assert.equal(count("laliga"), 380);
  assert.equal(count("premier"), 380);
  assert.equal(count("champions"), 144);
  // Sin liga gigante: ningún partido de LaLiga enfrenta a clubes de fuera.
  assert.ok(next.filter((f) => f.competition_slug === "laliga")
    .every((f) => laliga.includes(f.home_club_id) && laliga.includes(f.away_club_id)));
});

test("fixturesMatchExpected detecta calendarios parciales o de otra composición", () => {
  const ctx = makeContext();
  const expected = [
    { competition_slug: "laliga" }, { competition_slug: "laliga" },
    { competition_slug: "premier" },
  ];
  assert.equal(ctx.fixturesMatchExpected([...expected], expected), true);
  assert.equal(ctx.fixturesMatchExpected(expected.slice(0, 2), expected), false);
  assert.equal(ctx.fixturesMatchExpected(
    [{ competition_slug: "laliga" }, { competition_slug: "laliga" }, { competition_slug: "laliga" }],
    expected), false);
});

test("closeBackgroundFixtures cierra solo pendientes y actualiza la memoria", async () => {
  const upserts = [];
  const db = {
    from: () => ({
      upsert: async (rows) => { upserts.push(...rows); return { error: null }; },
    }),
  };
  const pending = { id: "f1", save_id: "s1", competition_slug: "premier", season: "2026/27", round_label: "Jornada 38", kickoff_at: "2027-05-01T18:00:00Z", home_club_id: "a", away_club_id: "b", status: "scheduled", home_score: null, away_score: null, match_state: {} };
  const done = { ...pending, id: "f2", status: "finished", home_score: 2, away_score: 0 };
  const currentCareer = {
    players: [
      { club_id: "a", current_overall: 85 }, { club_id: "b", current_overall: 60 },
    ],
    fixtures: [pending, done],
  };
  const ctx = makeContext({ db, currentCareer });
  const closed = await ctx.closeBackgroundFixtures([pending, done]);
  assert.equal(closed, 1);
  assert.equal(upserts.length, 1);
  assert.equal(upserts[0].status, "finished");
  assert.equal(typeof upserts[0].home_score, "number");
  assert.equal(pending.status, "finished");
  assert.equal(done.home_score, 2, "no reescribe partidos ya cerrados");
});

test("aceptar la contraoferta cierra el fichaje sin TypeError", () => {
  const ctx = makeContext();
  const value = 10000000;
  const threshold = value * 0.82;
  const accepted = ctx.resolveCounterOffer(7000000, value, threshold, 20000000, () => true);
  assert.equal(accepted.counter, 7600000);
  assert.equal(accepted.fee, 7600000);
  assert.equal(accepted.accepted, true, "la contraoferta aceptada no debe rechazarse por el umbral");
});

test("rechazar la contraoferta o no poder pagarla mantiene el rechazo", () => {
  const ctx = makeContext();
  const value = 10000000;
  const threshold = value * 0.82;
  const rejected = ctx.resolveCounterOffer(7000000, value, threshold, 20000000, () => false);
  assert.equal(rejected.fee, 7000000);
  assert.equal(rejected.counter, null);
  assert.equal(rejected.accepted, false);
  let asked = false;
  const unaffordable = ctx.resolveCounterOffer(7000000, value, threshold, 7500000, () => { asked = true; return true; });
  assert.equal(asked, false, "no se ofrece una contraoferta que supera el presupuesto");
  assert.equal(unaffordable.accepted, false);
});

test("oferta suficiente se acepta sin contraoferta y oferta baja se rechaza", () => {
  const ctx = makeContext();
  const value = 10000000;
  const threshold = value * 0.82;
  assert.equal(ctx.resolveCounterOffer(9000000, value, threshold, 20000000, () => true).accepted, true);
  const low = ctx.resolveCounterOffer(5000000, value, threshold, 20000000, () => true);
  assert.equal(low.counter, null);
  assert.equal(low.accepted, false);
});

test("regresiones: fee reasignable y cierre de temporada solo por la competición principal", () => {
  assert.ok(!html.includes("const fee=Number(raw);"), "fee no puede ser const si la contraoferta lo reasigna");
  assert.ok(html.includes('pendingQuery=pendingQuery.eq("competition_slug",settings.competition_slug)'));
  assert.ok(html.includes("loadCatalogPlayersForClubs(sourceIds)"), "la creación usa el catálogo paginado");
  assert.ok(html.includes("repairTruncatedRoster(save,currentCareer.clubs"), "las partidas truncadas se reparan al abrir");
});
