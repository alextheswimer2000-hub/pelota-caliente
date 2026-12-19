/* Guarda del CDN de Supabase: si la librería no carga (CDN caído, red lenta
   o bloqueador), la página no debe morir con un ReferenceError/TypeError al
   crear el cliente. Se instala un cliente degradado con la misma forma:
   las consultas devuelven { data: null, error } y la sesión es nula, para
   que cada página muestre sus estados de error/vacío y el resto (contenido
   estático, JSON locales, navegación) siga funcionando.
   Debe cargarse justo después del <script> del CDN y antes del script
   principal de la página (con defer si el CDN lleva defer: el orden entre
   scripts defer se respeta y ambos corren antes de DOMContentLoaded). */
(() => {
  if (window.supabase?.createClient) return;

  const error = {
    message: "Servicio de datos no disponible ahora mismo.",
    code: "PC_CDN_UNAVAILABLE",
  };
  const result = () => ({ data: null, error, count: null });

  /* Query builder encadenable y "thenable": from().select().eq().order()
     etc. siempre devuelven el mismo objeto, y al hacer await resuelve con
     el error degradado en vez de lanzar. */
  const query = new Proxy(function () {}, {
    get(_target, prop) {
      if (prop === "then")
        return (onFulfilled, onRejected) =>
          Promise.resolve(result()).then(onFulfilled, onRejected);
      if (prop === "catch")
        return (onRejected) => Promise.resolve(result()).catch(onRejected);
      if (prop === "finally")
        return (onFinally) => Promise.resolve(result()).finally(onFinally);
      if (typeof prop === "symbol") return undefined;
      return query;
    },
    apply() {
      return query;
    },
  });

  const authResult = () => ({ data: { user: null, session: null }, error });
  const auth = {
    getSession: async () => ({ data: { session: null }, error: null }),
    getUser: async () => ({ data: { user: null }, error: null }),
    onAuthStateChange(callback) {
      if (typeof callback === "function") {
        setTimeout(() => {
          try {
            callback("INITIAL_SESSION", null);
          } catch (_ignored) {
            /* el aviso degradado ya informa del problema */
          }
        }, 0);
      }
      return { data: { subscription: { unsubscribe() {} } } };
    },
    signInWithPassword: async () => authResult(),
    signUp: async () => authResult(),
    signOut: async () => ({ error: null }),
    resetPasswordForEmail: async () => ({ data: {}, error }),
    resend: async () => ({ data: {}, error }),
    updateUser: async () => ({ data: { user: null }, error }),
    exchangeCodeForSession: async () => authResult(),
    setSession: async () => authResult(),
    refreshSession: async () => authResult(),
  };

  const client = {
    auth,
    from: () => query,
    rpc: () => query,
    channel: () => {
      const channel = {
        on: () => channel,
        subscribe: () => channel,
        unsubscribe: async () => "ok",
        send: async () => "error",
      };
      return channel;
    },
    removeChannel: async () => "ok",
    removeAllChannels: async () => [],
    functions: { invoke: async () => result() },
    storage: { from: () => query },
  };

  window.__pcSupabaseDegraded = true;
  window.supabase = { createClient: () => client };
  console.warn(
    "Pelota Caliente: no se pudo cargar Supabase desde el CDN; modo degradado."
  );

  const showNotice = () => {
    if (!document.body || document.getElementById("pc-degraded-notice"))
      return;
    const notice = document.createElement("div");
    notice.id = "pc-degraded-notice";
    notice.setAttribute("role", "status");
    notice.textContent =
      "⚠️ Sin conexión con el servicio de datos: puedes navegar, pero las cuentas y los juegos pueden no cargar. Recarga la página para reintentar.";
    notice.style.cssText =
      "position:fixed;left:12px;right:12px;bottom:12px;z-index:99999;" +
      "padding:12px 14px;border:1px solid #ffbf47;border-radius:12px;" +
      "background:#1c1608;color:#ffe9b0;font:600 13px/1.45 system-ui,sans-serif;" +
      "box-shadow:0 10px 30px rgba(0,0,0,.65)";
    document.body.append(notice);
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", showNotice, { once: true });
  } else {
    showNotice();
  }
})();
