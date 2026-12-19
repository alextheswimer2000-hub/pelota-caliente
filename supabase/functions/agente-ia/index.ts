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
let cache: { at: number; docs: { name: string; items: string[] }[] } | null = null;
const DATA_FILES = ["datos_marcadores.json", "datos_clasificaciones.json", "resumenes_editoriales.json", "datos_fichajes.json"];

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

async function loadDocs() {
  if (cache && Date.now() - cache.at < 10 * 60 * 1000) return cache.docs;
  const docs = await Promise.all(DATA_FILES.map(async (name) => {
    try {
      const r = await fetch(`${SITE}/${name}`, { signal: AbortSignal.timeout(8000) });
      if (!r.ok) return { name, items: [] as string[] };
      const items: string[] = [];
      collectItems(await r.json(), items);
      return { name, items };
    } catch { return { name, items: [] as string[] }; }
  }));
  cache = { at: Date.now(), docs };
  return docs;
}

const STOP = new Set("que quien cuando donde como cual cuales cuanto cuanta hay del las los una uno para por con sin sobre entre este esta estos estas hoy ayer mañana partido partidos equipo equipos liga".split(" "));
function contextFor(question: string, docs: { name: string; items: string[] }[]) {
  const words = [...new Set(question.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !STOP.has(w)))];
  const today = new Date().toISOString().slice(0, 10);
  const picked: string[] = [];
  for (const doc of docs) {
    const scored = doc.items.map((item) => {
      const low = item.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      let score = words.reduce((s, w) => s + (low.includes(w) ? 2 : 0), 0);
      if (item.includes(today)) score += 3;
      return { item, score };
    }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 14);
    for (const s of scored) picked.push(`[${doc.name}] ${s.item.slice(0, 500)}`);
  }
  return picked.join("\n").slice(0, 9000);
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
        .slice(-6).map((m: any) => ({ role: m.role, content: m.content.slice(0, 800) }))
    : [];
  const page = typeof body?.page === "string" ? body.page.slice(0, 80) : "";

  // Antiabuso: 20 preguntas/hora por IP y 400/hora global (RPC ya existente).
  if (admin) {
    const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") ||
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const ipHash = await digest(ip);
    for (const [key, limit] of [[`agente-ia:ip:${ipHash}`, 20], ["agente-ia:global", 400]] as const) {
      const r = await admin.rpc("consume_live_scores_rate_limit", { p_key: key, p_limit: limit, p_window_seconds: 3600 });
      if (r.error) return reply({ error: "Servicio temporalmente no disponible." }, 503, origin);
      if (r.data !== true) return reply({ error: "Has alcanzado el límite de preguntas por hora. Vuelve en un rato." }, 429, origin);
    }
  }

  const context = contextFor(question, await loadDocs());
  const system = [
    "Eres el agente IA de Pelota Caliente, una web deportiva en español de España.",
    "Respondes sobre fútbol, partidos, clasificaciones, fichajes, el Fantasy y la porra de la web.",
    "Usa SOLO los datos del contexto cuando des cifras, resultados u horarios; si el contexto no trae el dato, dilo claramente y no lo inventes.",
    "Sé breve y claro (máximo unas 150 palabras), con tono cercano. Nada de garantizar apuestas ni resultados: en la porra habla de probabilidades y dudas.",
    "Si te preguntan algo ajeno al deporte o a la web, redirige amablemente al fútbol.",
    `Fecha de hoy: ${new Date().toISOString().slice(0, 10)}. Página desde la que pregunta: ${page || "portada"}.`,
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
          max_completion_tokens: 500,
          temperature: 0.4,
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
