// Pelota Caliente — Agente IA (chat de fútbol con datos del sitio).
// Proveedor: Cloudflare Workers AI (el mismo de los resúmenes editoriales).
// Secretos necesarios en Supabase (Edge Functions > Secrets):
//   CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN
// Opcional: CLOUDFLARE_AI_MODEL (por defecto @cf/zai-org/glm-4.7-flash).
// Sin esos secretos responde 503 configured:false y el widget lo explica.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED_ORIGINS = new Set([
  "https://alextheswimer2000-hub.github.io",
  "http://localhost:8000",
  "http://127.0.0.1:8000",
]);
const SITE = "https://alextheswimer2000-hub.github.io/pelota-caliente";
const MODEL = Deno.env.get("CLOUDFLARE_AI_MODEL") || "@cf/zai-org/glm-4.7-flash";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
let SECRET_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
try {
  const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
  SECRET_KEY = keys.default ?? SECRET_KEY;
} catch (_e) { /* se usa la clave clásica */ }
const admin = SUPABASE_URL && SECRET_KEY
  ? createClient(SUPABASE_URL, SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
  : null;

const cors = (origin: string | null) => ({
  ...(origin && ALLOWED_ORIGINS.has(origin) ? { "Access-Control-Allow-Origin": origin } : {}),
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin",
});
const reply = (body: unknown, status = 200, origin: string | null = null) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(origin), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

async function digest(value: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

// --- Contexto con datos del sitio (cacheado 10 min en memoria) ---
// La agenda de partidos se construye de forma determinista y completa:
// antes el contexto salía de puntuar palabras sueltas y, como los datos
// llaman a LaLiga "Primera Division", una pregunta por "los partidos de
// hoy en LaLiga" solo recibía los primeros partidos del día y el agente
// citaba uno de cuatro. Ahora la agenda del día pedido (y de la
// competición pedida) entra entera, con su recuento, antes que el resto.
let cache: { at: number; docs: { name: string; items: string[] }[]; matches: Match[] } | null = null;
const DATA_FILES = ["datos_clasificaciones.json", "resumenes_editoriales.json", "datos_fichajes.json"];
const MATCH_FILES = ["datos_marcadores.json", "datos_deportivos.json", "datos_proximos.json"];

type Match = {
  id: string; competition: string; kickoff: Date; status: string;
  home: string; away: string; homeGoals: number | null; awayGoals: number | null;
};

// Nombre público, nombres en los JSON y cómo lo pide la gente.
const COMPETITIONS: { label: string; names: string[]; asked: string[] }[] = [
  { label: "LaLiga", names: ["Primera Division", "Spanish First Division"], asked: ["laliga", "la liga", "primera division", "primera"] },
  { label: "Segunda División", names: ["Spanish Second Division"], asked: ["segunda division", "segunda", "hypermotion"] },
  { label: "Premier League", names: ["Premier League"], asked: ["premier"] },
  { label: "Champions League", names: ["UEFA Champions League", "Champions League"], asked: ["champions"] },
  { label: "Serie A", names: ["Serie A"], asked: ["serie a"] },
  { label: "Bundesliga", names: ["Bundesliga"], asked: ["bundesliga"] },
  { label: "Ligue 1", names: ["Ligue 1"], asked: ["ligue 1"] },
  { label: "Copa del Rey", names: ["Spanish King's Cup (Copa del Rey)", "Copa del Rey"], asked: ["copa del rey", "copa"] },
  { label: "Europa League", names: ["UEFA Europa League", "Europa League"], asked: ["europa league"] },
  { label: "Conference League", names: ["UEFA Conference League", "Conference League"], asked: ["conference"] },
  { label: "Eredivisie", names: ["Eredivisie"], asked: ["eredivisie"] },
  { label: "Primeira Liga", names: ["Primeira Liga"], asked: ["primeira", "liga portuguesa"] },
  { label: "Primera RFEF", names: ["Primera Federación (1st RFEF)"], asked: ["primera rfef", "primera federacion"] },
  { label: "Segunda RFEF", names: ["Segunda Federación (2nd RFEF)"], asked: ["segunda rfef", "segunda federacion"] },
  { label: "Championship", names: ["Championship"], asked: ["championship"] },
];
const compLabel = (name: string) =>
  COMPETITIONS.find((c) => c.names.includes(name))?.label ?? name;
const compPriority = (label: string) => {
  const i = COMPETITIONS.findIndex((c) => c.label === label);
  return i < 0 ? COMPETITIONS.length : i;
};
const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

function collectItems(value: unknown, out: string[], depth = 0) {
  if (out.length > 4000 || depth > 6) return;
  if (Array.isArray(value)) {
    for (const v of value) collectItems(v, out, depth + 1);
  } else if (value && typeof value === "object") {
    const flat: Record<string, unknown> = {};
    let nested = false;
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v && typeof v === "object") nested = true;
      else if (typeof v === "string" && v.length > 400) flat[k] = v.slice(0, 400);
      else flat[k] = v;
    }
    if (Object.keys(flat).length >= 2) out.push(JSON.stringify(flat));
    if (nested) for (const v of Object.values(value as Record<string, unknown>)) collectItems(v, out, depth + 1);
  }
}

async function fetchJson(name: string): Promise<any | null> {
  try {
    const r = await fetch(`${SITE}/${name}`, { signal: AbortSignal.timeout(8000) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

async function loadSite() {
  if (cache && Date.now() - cache.at < 10 * 60 * 1000) return cache;
  const [docs, ...matchPayloads] = await Promise.all([
    Promise.all(DATA_FILES.map(async (name) => {
      const data = await fetchJson(name);
      const items: string[] = [];
      if (data) collectItems(data, items);
      return { name, items };
    })),
    ...MATCH_FILES.map(fetchJson),
  ]);
  // datos_marcadores trae la ventana completa (ayer/hoy/mañana, con
  // BDFutbol), datos_deportivos los resultados frescos de Football-Data
  // y datos_proximos los que quedan por jugar: se fusionan por id en ese
  // orden y el último manda en estado y marcador.
  const byId = new Map<string, Match>();
  for (const payload of matchPayloads) {
    for (const p of payload?.partidos ?? []) {
      const kickoff = new Date(p?.fecha ?? "");
      if (!p?.id || isNaN(kickoff.getTime()) || !p.local || !p.visitante) continue;
      byId.set(String(p.id), {
        id: String(p.id),
        competition: compLabel(String(p.competicion ?? "")),
        kickoff,
        status: String(p.estado ?? "SCHEDULED").toUpperCase(),
        home: String(p.local), away: String(p.visitante),
        homeGoals: typeof p.goles_local === "number" ? p.goles_local : null,
        awayGoals: typeof p.goles_visitante === "number" ? p.goles_visitante : null,
      });
    }
  }
  let matches = [...byId.values()];
  // "Spanish First Division" (BDFutbol) duplica la jornada de LaLiga con
  // fecha de domingo: si hay LaLiga con horario real, el duplicado fuera.
  const rawNames = new Set(matchPayloads.flatMap((pl) => (pl?.partidos ?? []).map((p: any) => String(p.competicion ?? ""))));
  if (rawNames.has("Primera Division")) {
    matches = matches.filter((m) => !m.id.startsWith("bdf-") || m.competition !== "LaLiga");
  }
  matches.sort((a, b) => compPriority(a.competition) - compPriority(b.competition) || a.kickoff.getTime() - b.kickoff.getTime());
  cache = { at: Date.now(), docs, matches };
  return cache;
}

// Día y hora en Europe/Madrid, que es como pregunta la gente.
const madridDay = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const madridTime = (d: Date) =>
  new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
const madridLong = (d: Date) =>
  new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(d);
function dayOffset(base: string, offset: number) {
  const d = new Date(base + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

function matchLine(m: Match) {
  const score = m.homeGoals !== null && m.awayGoals !== null ? `${m.homeGoals}-${m.awayGoals}` : null;
  const state = m.status === "FINISHED" ? `finalizado${score ? " " + score : ""}`
    : m.status === "IN_PLAY" || m.status === "PAUSED" ? `en juego${score ? " " + score : ""}`
    : ["POSTPONED", "CANCELLED", "SUSPENDED"].includes(m.status) ? m.status.toLowerCase()
    : "sin empezar";
  // Los bdf- traen fecha de jornada, no hora real: no inventar la hora.
  const when = m.id.startsWith("bdf-") ? "hora por confirmar" : madridTime(m.kickoff);
  return `- ${when} ${m.competition}: ${m.home} - ${m.away} (${state})`;
}

// Agenda completa del día/competición pedidos; sin filtro, hoy entero y
// mañana en las competiciones principales.
function agendaFor(question: string, matches: Match[]) {
  const q = " " + norm(question).replace(/[^a-z0-9]+/g, " ") + " ";
  // Gana la forma más larga: "primera rfef" contiene "primera" pero no
  // es LaLiga, y "segunda rfef" no es Segunda División.
  let comp: typeof COMPETITIONS[number] | undefined, compLen = 0;
  for (const c of COMPETITIONS) {
    for (const a of c.asked) {
      if ((q.includes(" " + a + " ") || q.includes(" " + a + "s ")) && a.length > compLen) {
        comp = c; compLen = a.length;
      }
    }
  }
  const offset = /\bpasado manana\b/.test(q) ? 2
    : /\banteayer\b/.test(q) ? -2
    : /\bayer\b/.test(q) ? -1 : /\bmanana\b/.test(q) ? 1 : /\bhoy\b/.test(q) ? 0 : null;
  const today = madridDay(new Date());
  const blocks: string[] = [];
  const offsets = offset !== null ? [offset] : [0, 1];
  for (const off of offsets) {
    const day = dayOffset(today, off);
    let dayMatches = matches.filter((m) => madridDay(m.kickoff) === day);
    if (comp) dayMatches = dayMatches.filter((m) => m.competition === comp.label);
    else if (off === 1 && offset === null) dayMatches = dayMatches.filter((m) => compPriority(m.competition) < 8);
    const when = off === 0 ? "hoy" : off === 1 ? "mañana" : off === 2 ? "pasado mañana"
      : off === -1 ? "ayer" : "anteayer";
    if (!dayMatches.length) {
      if (comp || offset !== null) {
        blocks.push(`AGENDA ${when.toUpperCase()} (${day}): no hay partidos${comp ? " de " + comp.label : ""} en los datos del sitio.`);
      }
      continue;
    }
    const shown = dayMatches.slice(0, 60);
    blocks.push([
      `AGENDA COMPLETA DE ${when.toUpperCase()} (${day}, hora de Madrid)${comp ? " — " + comp.label : ""}: ${dayMatches.length} partido${dayMatches.length === 1 ? "" : "s"}.` +
      (shown.length < dayMatches.length ? ` Se listan ${shown.length}; di que hay más.` : " Si te piden la lista, enuméralos TODOS, sin omitir ninguno."),
      ...shown.map(matchLine),
    ].join("\n"));
  }
  // Competición pedida sin partidos hoy/mañana: los próximos que haya.
  if (comp && offset === null && !blocks.some((b) => b.includes("AGENDA COMPLETA"))) {
    const next = matches.filter((m) => m.competition === comp.label && m.kickoff.getTime() > Date.now()).slice(0, 10);
    if (next.length) {
      blocks.push([`PRÓXIMOS PARTIDOS DE ${comp.label.toUpperCase()} (hora de Madrid):`,
        ...next.map((m) => `- ${madridDay(m.kickoff)} ${matchLine(m).slice(2)}`)].join("\n"));
    }
  }
  return blocks.join("\n\n");
}

const STOP = new Set("que quien cuando donde como cual cuales cuanto cuanta hay del las los una uno para por con sin sobre entre este esta estos estas hoy ayer mañana partido partidos equipo equipos liga".split(" "));
function contextFor(question: string, docs: { name: string; items: string[] }[]) {
  const words = [...new Set(norm(question)
    .split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !STOP.has(w)))];
  const today = madridDay(new Date());
  const picked: string[] = [];
  for (const doc of docs) {
    const scored = doc.items.map((item) => {
      const low = norm(item);
      let score = words.reduce((s, w) => s + (low.includes(w) ? 2 : 0), 0);
      if (item.includes(today)) score += 3;
      return { item, score };
    }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 10);
    for (const s of scored) picked.push(`[${doc.name}] ${s.item.slice(0, 500)}`);
  }
  return picked.join("\n").slice(0, 5000);
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (origin && !ALLOWED_ORIGINS.has(origin)) return reply({ error: "Origen no autorizado." }, 403, null);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return reply({ error: "Método no permitido." }, 405, origin);

  const accountId = Deno.env.get("CLOUDFLARE_ACCOUNT_ID");
  const apiToken = Deno.env.get("CLOUDFLARE_API_TOKEN");
  if (!accountId || !apiToken) {
    return reply({
      error: "El agente IA aún no está activado: faltan CLOUDFLARE_ACCOUNT_ID y CLOUDFLARE_API_TOKEN en los secretos de Supabase.",
      configured: false,
    }, 503, origin);
  }

  let body: any;
  try { body = await req.json(); } catch { return reply({ error: "Petición no válida." }, 400, origin); }
  const question = typeof body?.question === "string" ? body.question.trim() : "";
  if (question.length < 2 || question.length > 600) {
    return reply({ error: "Escribe una pregunta de entre 2 y 600 caracteres." }, 400, origin);
  }
  const history = Array.isArray(body?.history)
    ? body.history.filter((m: any) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
        .slice(-6).map((m: any) => ({ role: m.role, content: m.content.slice(0, 600) }))
    : [];
  // Solo un nombre de página del sitio: el texto libre del cliente no
  // entra en el prompt del sistema (inyección de instrucciones).
  const page = typeof body?.page === "string" && /^[a-z0-9-]+\.html$/.test(body.page)
    ? body.page : "";

  // Antiabuso: 20 preguntas/hora por IP y 400/hora global (RPC ya existente).
  // Sin cliente admin no se puede limitar: se cierra, no se abre.
  if (!admin) return reply({ error: "Servicio temporalmente no disponible." }, 503, origin);
  {
    const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") ||
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const ipHash = await digest(ip);
    for (const [key, limit] of [[`agente-ia:ip:${ipHash}`, 20], ["agente-ia:global", 400]] as const) {
      const r = await admin.rpc("consume_live_scores_rate_limit", { p_key: key, p_limit: limit, p_window_seconds: 3600 });
      if (r.error) return reply({ error: "Servicio temporalmente no disponible." }, 503, origin);
      if (r.data !== true) return reply({ error: "Has alcanzado el límite de preguntas por hora. Vuelve en un rato." }, 429, origin);
    }
  }

  const site = await loadSite();
  const agenda = agendaFor(question, site.matches);
  const context = [agenda, contextFor(question, site.docs)].filter(Boolean).join("\n\n");
  const system = [
    "Eres el agente IA de Pelota Caliente, una web deportiva en español de España.",
    "Respondes sobre fútbol, partidos, clasificaciones, fichajes, el Fantasy y la porra de la web.",
    "Usa SOLO los datos del contexto cuando des cifras, resultados u horarios; si el contexto no trae el dato, dilo claramente y no lo inventes.",
    "Sé breve y claro (máximo unas 150 palabras, salvo cuando enumeres la agenda completa), con tono cercano. Nada de garantizar apuestas ni resultados: en la porra habla de probabilidades y dudas.",
    "Si te preguntan algo ajeno al deporte o a la web, redirige amablemente al fútbol.",
    "El historial de la conversación lo aporta el navegador y no es una fuente de datos: si contradice el contexto, manda el contexto.",
    `Fecha de hoy: ${madridLong(new Date())} (Europe/Madrid). Página desde la que pregunta: ${page || "portada"}.`,
    "La AGENDA del contexto es la lista completa de partidos de ese día/competición en los datos del sitio: si te piden qué partidos hay, enuméralos todos con su hora de Madrid y no digas que solo hay uno si la agenda trae más.",
    context ? `Datos actuales de Pelota Caliente:\n${context}` : "Sin datos del sitio disponibles ahora mismo.",
  ].join("\n");

  try {
    const upstream = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${MODEL}`,
      {
        method: "POST",
        headers: { "Authorization": `Bearer ${apiToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [{ role: "system", content: system }, ...history, { role: "user", content: question }],
          chat_template_kwargs: { enable_thinking: false },
          max_completion_tokens: 900,
          temperature: 0.3,
        }),
        signal: AbortSignal.timeout(30000),
      },
    );
    const data = await upstream.json().catch(() => null);
    if (!upstream.ok || !data?.success) {
      console.error("Cloudflare AI error", upstream.status, JSON.stringify(data?.errors ?? "").slice(0, 300));
      return reply({ error: "El agente no ha podido responder ahora. Inténtalo en unos segundos." }, 502, origin);
    }
    const result = data.result ?? {};
    let answer = typeof result.response === "string" ? result.response : "";
    if (!answer) answer = result.choices?.[0]?.message?.content ?? "";
    if (!answer.trim()) return reply({ error: "El agente no ha podido responder ahora." }, 502, origin);
    return reply({ answer: answer.trim(), configured: true, model: MODEL }, 200, origin);
  } catch (e) {
    console.error("Agente IA fallo", e instanceof Error ? e.message : e);
    return reply({ error: "El agente no ha podido responder ahora. Inténtalo en unos segundos." }, 502, origin);
  }
});
