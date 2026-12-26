// Tanda tras PR #213: juegos/IA/comunidad/seguridad.
// Ejecutar: node tests/tanda-214-juegos-ia-seguridad.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (n) => fs.readFileSync(path.join(root, n), "utf8");

// Chat: espejo publico sin user_id para carga y realtime; el original
// (con user_id) sale de la publicacion realtime. Insertar/borrar y los
// propios siguen en el original con sesion.
const mig = read("supabase/migrations/20261220010000_chat_publico_sin_user_id.sql");
assert.ok(mig.includes("create table if not exists public.live_chat_public"), "espejo chat creado");
assert.ok(!/live_chat_public \([^)]*user_id/.test(mig), "espejo sin user_id");
assert.ok(mig.includes("alter publication supabase_realtime add table public.live_chat_public"), "realtime en el espejo");
assert.ok(mig.includes("alter publication supabase_realtime drop table public.live_chat_messages"), "original fuera de realtime");
assert.ok(mig.includes("pg_advisory_xact_lock"), "freno chat sin carrera");
assert.ok(mig.includes("grant select on table public.live_chat_public to anon, authenticated"), "espejo lectura publica");
assert.ok(!/grant (insert|update|delete)[^;]*live_chat_public/.test(mig), "espejo sin escritura cliente");
const index = (read("index.html")+read("portada.css")+read("portada.js"));
assert.ok(index.includes('from("live_chat_public").select("id,display_name,message,created_at,avatar_choice")'), "chat carga del espejo");
assert.strictEqual((index.match(/table:"live_chat_public"/g) || []).length, 2, "chat realtime del espejo");
assert.ok(index.includes('from("live_chat_messages").insert('), "chat inserta en el original");
assert.ok(index.includes("from('live_chat_messages').delete()"), "chat borra en el original");

// Migraciones recientes sin version duplicada (la 260000 de la PR #211
// y la 180000): segundos archivos renombrados a version unica, ya
// registrados en produccion para que el CLI no los reaplique. Las del
// 17 son historicas del dashboard y no casan con el registro: fuera.
const migs = fs.readdirSync(path.join(root, "supabase/migrations"))
  .filter((f) => f.endsWith(".sql") && f >= "20261219");
const versions = migs.map((f) => f.split("_")[0]);
assert.strictEqual(new Set(versions).size, versions.length,
  "versiones de migracion recientes unicas: " + migs.join(","));
assert.ok(migs.includes("20261219180001_basket_arena_criticos.sql"), "basket criticos renombrada");
assert.ok(migs.includes("20261219260001_suscripciones_correo.sql"), "suscripciones renombrada");
assert.ok(migs.includes("20261219260000_juegos_auditoria.sql"), "juegos auditoria conserva version");

// Edge: IP no falseable (cf/sb/ultima XFF, nunca x-real-ip ni la
// primera XFF) en agente y live-scores.
for (const fn of ["supabase/functions/agente-ia/index.ts",
                  "supabase/functions/live-scores/index.ts"]) {
  const src = read(fn);
  assert.ok(src.includes("function clientIp(req: Request)"), fn + " clientIp");
  assert.ok(src.includes('req.headers.get("sb-forwarded-for")'), fn + " sb-forwarded-for");
  assert.ok(src.includes("parts[parts.length - 1]"), fn + " ultima XFF");
  assert.ok(!src.includes('get("x-real-ip")'), fn + " sin x-real-ip");
  assert.ok(!src.includes('split(",")[0]'), fn + " sin primera XFF");
}

// Agente IA: autor/minuto del gol, palmares, equipo actual y
// altura/peso/nacimiento en corte determinista sin inventar.
const agente = read("supabase/functions/agente-ia/index.ts");
for (const needle of ["autor del gol", "quien metio", "minuto del gol",
    "palmares", "cuantas champions", "en que equipo juega",
    "campeon (de|del)", "cuanto mide", "cuanto pesa", "cuando nacio"]) {
  assert.ok(agente.includes(needle), "agente corte: " + needle);
}

// SW v70 o posterior para que la PWA recoja el cliente del chat.
assert.ok(Number((read("sw.js").match(/CACHE_NAME = "pelota-caliente-v(\d+)"/) || [])[1]) >= 70, "SW v70+");

console.log("tanda-214-juegos-ia-seguridad: OK");
