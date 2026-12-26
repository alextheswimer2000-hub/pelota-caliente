import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED_ORIGINS = new Set(["https://pelotacaliente.es","https://www.pelotacaliente.es","https://alextheswimer2000-hub.github.io"]);
const corsHeaders = (origin: string | null) => ({
  ...(origin && ALLOWED_ORIGINS.has(origin) ? { "Access-Control-Allow-Origin": origin } : {}),
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin",
});

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
let SECRET_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
try {
  const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
  SECRET_KEY = keys.default ?? SECRET_KEY;
} catch (_error) {}
const admin = SUPABASE_URL && SECRET_KEY
  ? createClient(SUPABASE_URL, SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
  : null;

// IP del cliente sin fiarse de cabeceras que el cliente puede inventar:
// probado en produccion (visitas, 2026-12-19) que cf-connecting-ip y
// sb-forwarded-for las pone el borde de Supabase/Cloudflare y que la
// ULTIMA entrada de x-forwarded-for coincide con cf-connecting-ip,
// mientras la primera entrada y x-real-ip si las puede falsear quien
// llama. Usar la primera dejaba rotar el limite por IP a voluntad si
// faltaba cf-connecting-ip.
function clientIp(req: Request): string {
  const parts = (req.headers.get("x-forwarded-for") || "")
    .split(",").map((s) => s.trim()).filter(Boolean);
  const ip = req.headers.get("cf-connecting-ip")?.trim() ||
    req.headers.get("sb-forwarded-for")?.trim() ||
    parts[parts.length - 1] || "unknown";
  return ip.length <= 64 && !/\s/.test(ip) ? ip : "unknown";
}

function reply(body: unknown, status = 200, origin: string | null = null, cacheControl = "no-store", extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(origin),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": cacheControl,
      ...extraHeaders,
    },
  });
}

async function digest(value: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

function staleReply(cache: any, origin: string | null) {
  return reply(
    { ...cache.payload, configured: true, source: "SportAPI", fetched_at: cache.fetched_at, stale: true, cache_hit: true },
    200, origin, "no-store",
  );
}

// TTL de la caché compartida (Supabase): 8 s si hay partidos en juego o a
// punto de empezar (máximo ~7,5 consultas/min al proveedor por clave, muy
// por debajo del límite global de 30/min), 45 s el resto del día. La caché
// HTTP se desactiva (no-store): la capa compartida ya protege la cuota y
// cualquier max-age solo añade retraso al marcador.
const LIVE_STATUSES = new Set(["LIVE", "1H", "2H", "HT", "ET", "PEN", "PENS", "INPLAY", "IN_PLAY", "PAUSED"]);
const DONE_STATUSES = new Set(["FT", "AET", "FINISHED", "AWARDED", "POSTPONED", "CANCELLED", "CANCELED", "SUSPENDED", "POSTP", "CANC"]);
function ttlForPayload(providerData: any): number {
  const list = Array.isArray(providerData?.data) ? providerData.data
    : Array.isArray(providerData?.fixtures) ? providerData.fixtures
    : [providerData?.fixture || providerData];
  const now = Date.now();
  for (const m of list) {
    if (!m || typeof m !== "object") continue;
    const status = String(m.status || m.status_short || m.estado || "").toUpperCase();
    if (LIVE_STATUSES.has(status)) return 8;
    if (DONE_STATUSES.has(status)) continue;
    const kickoff = Date.parse(m.kickoff_utc || m.fecha || m.utcDate || "");
    if (Number.isFinite(kickoff) && kickoff <= now + 15 * 60 * 1000 && kickoff >= now - 3 * 3600 * 1000) return 8;
  }
  return 45;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (origin && !ALLOWED_ORIGINS.has(origin)) return reply({ error: "Origen no autorizado." }, 403, null);
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (req.method !== "GET") return reply({ error: "Método no permitido." }, 405, origin, "no-store", { Allow: "GET, OPTIONS" });
  if (!admin) return reply({ error: "El servicio de caché no está configurado correctamente." }, 503, origin);

  const url = new URL(req.url);
  const fixtureId = url.searchParams.get("fixture");
  const date = url.searchParams.get("date") || new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return reply({ error: "Fecha no válida. Usa AAAA-MM-DD." }, 400, origin);
  const parsedDate = new Date(`${date}T00:00:00.000Z`);
  if (!Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) return reply({ error: "La fecha indicada no existe." }, 400, origin);
  if (fixtureId && !/^\d{1,12}$/.test(fixtureId)) return reply({ error: "Identificador de partido no válido." }, 400, origin);

  const ip = clientIp(req);
  const ipHash = await digest(ip);
  const ipLimit = await admin.rpc("consume_live_scores_rate_limit", { p_key: `ip:${ipHash}`, p_limit: 120, p_window_seconds: 60 });
  if (ipLimit.error) {
    console.error("No se pudo validar el límite por IP:", ipLimit.error.message);
    return reply({ error: "Servicio temporalmente no disponible." }, 503, origin);
  }
  if (ipLimit.data !== true) return reply({ error: "Demasiadas consultas. Espera un minuto antes de volver a intentarlo." }, 429, origin, "no-store", { "Retry-After": "60" });

  const cacheKey = fixtureId ? `fixture:${fixtureId}` : `date:${date}`;
  const cachedResult = await admin.rpc("get_live_scores_cache", { p_key: cacheKey });
  if (cachedResult.error) {
    console.error("No se pudo consultar la caché:", cachedResult.error.message);
    return reply({ error: "No se pudo consultar el servicio de resultados." }, 503, origin);
  }
  const cached = cachedResult.data;
  if (cached?.fresh === true && cached.payload) {
    return reply({ ...cached.payload, cache_hit: true }, 200, origin, "no-store");
  }

  // Freno por IP a los fallos de cache: sin el, una sola IP pidiendo
  // fechas o fixtures distintos quemaba la cuota global del proveedor
  // (30/min) y dejaba sin directo a todo el mundo. Navegar dias en
  // Marcadores gasta unos pocos fallos; 15/min por IP sobra.
  const ipUpstream = await admin.rpc("consume_live_scores_rate_limit",
    { p_key: `upstream:ip:${ipHash}`, p_limit: 15, p_window_seconds: 60 });
  if (ipUpstream.error) {
    console.error("No se pudo validar el limite de proveedor por IP:", ipUpstream.error.message);
    if (cached?.payload) return staleReply(cached, origin);
    return reply({ error: "Servicio temporalmente no disponible." }, 503, origin);
  }
  if (ipUpstream.data !== true) {
    if (cached?.payload) return staleReply(cached, origin);
    return reply({ error: "Demasiadas consultas nuevas. Espera un minuto antes de volver a intentarlo." }, 429, origin, "no-store", { "Retry-After": "60" });
  }

  const globalLimit = await admin.rpc("consume_live_scores_rate_limit", { p_key: "upstream:global", p_limit: 30, p_window_seconds: 60 });
  if (globalLimit.error) {
    console.error("No se pudo validar el límite global:", globalLimit.error.message);
    if (cached?.payload) return staleReply(cached, origin);
    return reply({ error: "Servicio temporalmente no disponible." }, 503, origin);
  }
  if (globalLimit.data !== true) {
    if (cached?.payload) return staleReply(cached, origin);
    return reply({ error: "El proveedor está temporalmente ocupado. Inténtalo en unos segundos." }, 429, origin, "no-store", { "Retry-After": "60" });
  }

  const apiKey = Deno.env.get("SPORTAPI_API_KEY");
  if (!apiKey) {
    if (cached?.payload) return staleReply(cached, origin);
    return reply({ error: "Falta configurar SPORTAPI_API_KEY en los secretos de Supabase.", configured: false }, 503, origin);
  }

  const endpoint = fixtureId ? `https://sportapi.ai/api/fixtures/${fixtureId}` : `https://sportapi.ai/api/fixtures/date/${date}`;
  try {
    const upstream = await fetch(endpoint, {
      headers: { "X-Api-Key": apiKey, "Accept": "application/json", "Cache-Control": "no-cache" },
      signal: AbortSignal.timeout(12000),
    });
    if (!upstream.ok) {
      if (cached?.payload) return staleReply(cached, origin);
      return reply({
        error: upstream.status === 401 ? "La clave de SportAPI no es válida."
          : upstream.status === 429 ? "Se ha alcanzado el límite de consultas de SportAPI."
          : "El proveedor de resultados no está disponible temporalmente.",
        provider_status: upstream.status,
      }, upstream.status === 429 ? 429 : 502, origin, "no-store",
      upstream.status === 429 ? { "Retry-After": "60" } : {});
    }

    const body = await upstream.json().catch(() => null);
    const providerData = body && typeof body === "object" && !Array.isArray(body) ? body : { data: body };
    const fetchedAt = new Date().toISOString();
    const payload = { ...providerData, configured: true, source: "SportAPI", fetched_at: fetchedAt };
    const ttlSeconds = ttlForPayload(providerData);
    const saved = await admin.rpc("put_live_scores_cache", {
      p_key: cacheKey, p_payload: payload, p_fetched_at: fetchedAt, p_ttl_seconds: ttlSeconds,
    });
    if (saved.error) console.error("No se pudo guardar la caché:", saved.error.message);
    return reply({ ...payload, cache_hit: false, cache_ttl_seconds: ttlSeconds }, 200, origin, "no-store");
  } catch (error) {
    console.error("Error consultando SportAPI:", error instanceof Error ? error.message : "unknown");
    if (cached?.payload) return staleReply(cached, origin);
    return reply({ error: "No se ha podido conectar con el proveedor de resultados." }, 502, origin);
  }
});
