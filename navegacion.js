/* Pelota Caliente — navegación compartida: marca activa la pestaña de
   la barra inferior y abre/cierra el menú lateral (drawer) de las 7
   páginas principales. En Modo Carrera el drawer lleva botones de
   pestaña (data-pc-drawer-tab) que llaman a renderWorkspaceTab si la
   página la define; en el resto son enlaces y ese bloque no actúa.
   Se carga al final del body, tras el markup del drawer. */
(() => {
  const here = location.pathname.split("/").pop() || "index.html";
  document.querySelectorAll("#pcSiteNav a").forEach((a) => {
    const active = a.dataset.pc === here;
    a.classList.toggle("active", active);
    if (active) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
})();
(function () {
  var b = document.getElementById("pcDrawerBtn");
  var d = document.getElementById("pcDrawer");
  var k = document.getElementById("pcDrawerBackdrop");
  /* Páginas sin drawer: la navegación inferior ya quedó marcada y no
     debe lanzarse ningún error que rompa el resto de scripts. */
  if (!b || !d || !k) return;
  var lastFocus = null;
  function isOpen() { return d.classList.contains("open"); }
  function t(o) {
    if (o === isOpen()) return;
    d.classList.toggle("open", o);
    k.classList.toggle("open", o);
    b.setAttribute("aria-expanded", o ? "true" : "false");
    b.setAttribute("aria-label", o ? "Cerrar menú" : "Abrir menú");
    document.documentElement.classList.toggle("pc-drawer-open", o);
    d.setAttribute("aria-hidden", o ? "false" : "true");
    if (o) {
      lastFocus = document.activeElement;
      d.removeAttribute("inert");
      var first = d.querySelector("a,button");
      if (first) first.focus({ preventScroll: true });
    } else {
      d.setAttribute("inert", "");
      if (lastFocus && document.contains(lastFocus)) {
        lastFocus.focus({ preventScroll: true });
      }
    }
  }
  d.setAttribute("aria-hidden", isOpen() ? "false" : "true");
  if (!isOpen()) d.setAttribute("inert", "");
  /* El boton alterna: antes solo abria (t(true)) y cerrar dependia
     del fondo, Escape o un enlace. */
  b.addEventListener("click", function () { t(!isOpen()); });
  /* Cierre visible dentro del drawer: al abrir, el hamburguesa queda
     bajo el fondo y el propio drawer lo tapa. */
  if (!d.querySelector(".pc-drawer-close")) {
    var closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "pc-drawer-close";
    closeBtn.textContent = "\u2715 Cerrar men\u00fa";
    closeBtn.addEventListener("click", function () { t(false); });
    d.insertBefore(closeBtn, d.firstChild);
  }
  k.addEventListener("click", function () { t(false); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") t(false);
    /* Trampa de foco: con el drawer abierto, Tab no debe escapar a la
       pagina tapada por el fondo (teclado/lector de pantalla). */
    if (e.key !== "Tab" || !isOpen()) return;
    var items = Array.prototype.filter.call(
      d.querySelectorAll("a[href],button:not([disabled])"),
      function (el) { return el.offsetParent !== null; }
    );
    if (!items.length) return;
    var first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault(); last.focus({ preventScroll: true });
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault(); first.focus({ preventScroll: true });
    } else if (!d.contains(document.activeElement)) {
      e.preventDefault(); first.focus({ preventScroll: true });
    }
  });
  d.addEventListener("click", function (e) {
    var x = e.target.closest("[data-pc-drawer-tab]");
    if (!x) {
      if (e.target.closest("a")) t(false);
      return;
    }
    d.querySelectorAll("button").forEach(function (y) {
      y.classList.toggle("active", y === x);
    });
    t(false);
    if (typeof renderWorkspaceTab === "function") {
      renderWorkspaceTab(x.dataset.pcDrawerTab);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
})();

/* Agente IA: se carga diferido para no frenar la página. Se espera al
   evento load y luego a un hueco idle: antes el idle podia caer en
   plena carga de datos/fotos y el agente (JS+CSS) competia con el
   contenido principal por red e hilo en movil. */
(function () {
  function load() {
    var s = document.createElement("script");
    s.src = "agente-ia.js";
    s.defer = true;
    document.body.appendChild(s);
  }
  function idle() {
    if ("requestIdleCallback" in window) {
      requestIdleCallback(load, { timeout: 3000 });
    } else setTimeout(load, 1200);
  }
  if (document.readyState === "complete") idle();
  else window.addEventListener("load", idle, { once: true });
})();

/* Rendimiento: prefetch por intencion + preconnect a Supabase.
   - Al pasar el raton, enfocar con teclado o tocar un enlace interno se
     precarga esa pagina (una sola vez por URL): al hacer clic ya esta en
     cache HTTP/SW y la navegacion se siente instantanea. No se precarga
     nada sin intencion, ni con ahorro de datos o red 2G.
   - La conexion a Supabase (cuenta, porra, agente) se abre en cuanto
     carga este script, antes de que los scripts diferidos la pidan. */
(function () {
  try {
    /* La portada (y otras paginas) ya traen el preconnect en el head:
       anadir otro igual solo duplica la conexion. */
    if (!document.querySelector(
      'link[rel="preconnect"][href="https://dhqyayfjthubyauxfndv.supabase.co"]')) {
      var pre = document.createElement("link");
      pre.rel = "preconnect";
      pre.href = "https://dhqyayfjthubyauxfndv.supabase.co";
      pre.crossOrigin = "anonymous";
      document.head.appendChild(pre);
    }
  } catch (e) { /* sin preconnect se sigue igual */ }

  var conn = navigator.connection || {};
  if (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || "")) return;
  var done = new Set();
  function targetPath(event) {
    var a = event.target && event.target.closest
      ? event.target.closest("a[href]") : null;
    if (!a || a.target === "_blank" || a.hasAttribute("download")) return null;
    var url;
    try { url = new URL(a.href, location.href); } catch (e) { return null; }
    if (url.origin !== location.origin) return null;
    if (!/(\.html|\/)$/.test(url.pathname)) return null;
    if (url.pathname === location.pathname) return null;
    return url.pathname;
  }
  function prefetch(path) {
    if (!path || done.has(path)) return;
    done.add(path);
    var link = document.createElement("link");
    link.rel = "prefetch";
    link.as = "document";
    /* Prioridad baja: precargar la siguiente pagina nunca debe
       quitar ancho de banda a los datos/fotos de la actual. */
    try { link.fetchPriority = "low"; } catch (e) { /* sin soporte */ }
    link.href = path;
    document.head.appendChild(link);
  }
  /* Hover sostenido (70 ms), no barrido: pasar el raton por el menu
     precargaba cada pagina rozada (Modo Carrera pesa ~448 KB). Con
     teclado la intencion ya es clara; al tacto se espera a que el
     dedo se quede quieto (ver bloque touch de abajo). */
  var hoverTimer = null, hoverPath = null;
  /* Juegos monoliticos: rozar el menu no debe bajar 130-460 KB; con
     hover sostenido (250 ms) si. El resto mantiene 70 ms. */
  var HEAVY = { "/modo-carrera.html": 1, "/basket-arena.html": 1,
    "/fantasy.html": 1 };
  function hoverDelay(path) {
    var file = "/" + path.split("/").pop();
    return HEAVY[file] ? 250 : 70;
  }
  document.addEventListener("pointerover", function (event) {
    /* En tactil pointerover salta al apoyar el dedo (tambien para
       hacer scroll): eso no es hover, lo trata el bloque touch. */
    if (event.pointerType && event.pointerType !== "mouse" &&
        event.pointerType !== "pen") return;
    var path = targetPath(event);
    if (!path || path === hoverPath) return;
    hoverPath = path;
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(function () { prefetch(path); }, hoverDelay(path));
  }, { passive: true });
  document.addEventListener("pointerout", function (event) {
    if (event.pointerType && event.pointerType !== "mouse" &&
        event.pointerType !== "pen") return;
    if (targetPath(event) !== hoverPath) return;
    var a = event.target.closest("a[href]");
    if (a && event.relatedTarget && a.contains(event.relatedTarget)) return;
    clearTimeout(hoverTimer);
    hoverPath = null;
  }, { passive: true });
  /* Tabular por el menu no precarga cada enlace rozado: 150 ms de foco
     sostenido si es intencion; al salir antes, se cancela. */
  var focusTimer = null, focusPath = null;
  document.addEventListener("focusin", function (event) {
    var path = targetPath(event);
    if (!path || path === focusPath) return;
    focusPath = path;
    clearTimeout(focusTimer);
    focusTimer = setTimeout(function () { prefetch(path); }, 150);
  });
  document.addEventListener("focusout", function (event) {
    if (targetPath(event) !== focusPath) return;
    clearTimeout(focusTimer);
    focusPath = null;
  });
  /* Tactil: apoyar el dedo para hacer scroll sobre un enlace no es
     intencion de abrirlo. Se espera 70 ms con el dedo quieto (un toque
     de verdad sigue precargando antes del click) y cualquier
     desplazamiento o cancelacion lo anula. Los juegos pesados no se
     precargan al tacto: rozarlos en el menu bajaba 130-460 KB por
     nada; si se tocan, la propia navegacion los carga. */
  var touchTimer = null, touchPath = null;
  function cancelTouchPrefetch() {
    clearTimeout(touchTimer);
    touchTimer = null;
    touchPath = null;
  }
  document.addEventListener("touchstart", function (event) {
    var path = targetPath(event);
    cancelTouchPrefetch();
    if (!path || hoverDelay(path) > 70) return;
    touchPath = path;
    touchTimer = setTimeout(function () {
      touchTimer = null;
      prefetch(touchPath);
      touchPath = null;
    }, 70);
  }, { passive: true });
  document.addEventListener("touchmove", cancelTouchPrefetch,
    { passive: true });
  document.addEventListener("touchcancel", cancelTouchPrefetch,
    { passive: true });
})();

/* Rendimiento + accesibilidad en medios y enlaces externos.
   - Imagenes/iframes fuera de la primera pantalla pasan a carga
     diferida (loading=lazy) y decodificacion asincrona si la pagina
     no dijo otra cosa; lo visible o con fetchpriority=high /
     data-pc-eager no se toca, para no frenar el LCP. Un observador
     cubre el contenido que cada pagina inyecta tras pedir datos
     (tarjetas de noticias, escudos, fotos), que es la mayoria.
   - Enlaces a otra pestana (target=_blank): rel=noopener noreferrer
     siempre (seguridad y no bloquear el hilo de la pagina origen) y,
     si ya llevan aria-label, aviso de que abren pestana nueva. */
(function () {
  function farBelow(el) {
    try {
      var r = el.getBoundingClientRect();
      return r.top > window.innerHeight * 1.25;
    } catch (e) { return false; }
  }
  function tuneMedia(el) {
    if (!el || el.dataset.pcTuned) return;
    el.dataset.pcTuned = "1";
    var eager = el.getAttribute("fetchpriority") === "high" ||
      el.hasAttribute("data-pc-eager");
    if (el.tagName === "IMG" && !el.hasAttribute("decoding")) {
      el.setAttribute("decoding", "async");
    }
    if (!eager && !el.hasAttribute("loading") && farBelow(el)) {
      el.setAttribute("loading", "lazy");
      if (el.tagName === "IMG" && !el.hasAttribute("fetchpriority")) {
        el.setAttribute("fetchpriority", "low");
      }
    }
  }
  function tuneLink(a) {
    if (!a || a.dataset.pcTuned) return;
    a.dataset.pcTuned = "1";
    if (a.target !== "_blank") return;
    var rel = (a.getAttribute("rel") || "").split(/\s+/).filter(Boolean);
    ["noopener", "noreferrer"].forEach(function (t) {
      if (rel.indexOf(t) === -1) rel.push(t);
    });
    a.setAttribute("rel", rel.join(" "));
    var label = a.getAttribute("aria-label");
    if (label && label.indexOf("pesta") === -1) {
      a.setAttribute("aria-label",
        label + " (se abre en una pesta\u00f1a nueva)");
    } else if (!label) {
      /* Sin aria-label el lector anunciaba solo el texto y el cambio
         de pestana pillaba por sorpresa: se compone la etiqueta con
         el texto visible (recortado) mas el aviso. Enlaces solo con
         imagen (sin texto) se dejan como estan: su alt ya manda. */
      var text = (a.textContent || "").replace(/\s+/g, " ").trim();
      if (text && text.indexOf("pesta") === -1) {
        a.setAttribute("aria-label",
          text.slice(0, 120) + " (se abre en una pesta\u00f1a nueva)");
      }
    }
  }
  function scan(root) {
    if (!root || !root.querySelectorAll) return;
    /* Una sola pasada por el subarbol insertado (antes tres consultas):
       en paginas que inyectan tarjetas cada pocos segundos se nota. */
    root.querySelectorAll('img,iframe,a[target="_blank"]').forEach(function (el) {
      if (el.tagName === "A") tuneLink(el); else tuneMedia(el);
    });
    if (root.tagName === "IMG" || root.tagName === "IFRAME") tuneMedia(root);
    if (root.tagName === "A") tuneLink(root);
  }
  /* El calendario no contiene imágenes estáticas y crea sus escudos
     con loading=lazy. Evitamos recorrer todo su DOM en el arranque:
     el observer inferior cubre inmediatamente los nodos dinámicos y
     la pasada general se hace en idle para no competir con el directo. */
  if (document.body.hasAttribute("data-pc-skip-initial-media-scan")) {
    /* Esta página no tiene medios estáticos: sus escudos dinámicos ya
       nacen con loading=lazy y el observador inferior cubre inserciones. */
  } else if (document.body.hasAttribute("data-pc-defer-initial-media-scan")) {
    var initialScan = function () { scan(document); };
    if ("requestIdleCallback" in window) {
      requestIdleCallback(initialScan, { timeout: 1500 });
    } else {
      setTimeout(initialScan, 300);
    }
  } else {
    scan(document);
  }
  /* El calendario ya crea todos sus escudos con loading=lazy y sus enlaces
     externos estáticos tienen rel/aria-label. No necesita observador: además
     sus grandes tandas de partidos disparaban un escaneo DOM costoso en móvil.
     Marcamos el servicio como cubierto para que suscripcion-compartir.js no
     instale un segundo observador redundante. El resto de páginas sí lo usa. */
  if (document.body.hasAttribute("data-pc-skip-initial-media-scan")) {
    window.__pcNavigationMediaObserver = true;
  } else if ("MutationObserver" in window) {
    var pending = new Set();
    var queued = false;
    var fallbackTimer = null;
    var observer = new MutationObserver(function (mutations) {
      mutations.forEach(function (m) {
        m.addedNodes.forEach(function (n) {
          if (n.nodeType === 1) pending.add(n);
        });
      });
      if (queued || !pending.size) return;
      queued = true;
      /* Agrupa inserciones del mismo frame, elimina subarboles
         redundantes y cancela el respaldo cuando rAF ya ha vaciado
         la cola. Asi una tanda de tarjetas no repite consultas DOM
         ni deja temporizadores pendientes durante sesiones largas. */
      var flushed = false;
      function flush() {
        if (flushed) return;
        flushed = true;
        if (fallbackTimer !== null) {
          clearTimeout(fallbackTimer);
          fallbackTimer = null;
        }
        queued = false;
        var nodes = Array.from(pending);
        pending.clear();
        var nodeSet = new Set(nodes);
        var roots = nodes.filter(function (node) {
          for (var parent = node.parentElement; parent; parent = parent.parentElement) {
            if (nodeSet.has(parent)) return false;
          }
          return true;
        });
        roots.forEach(scan);
      }
      requestAnimationFrame(flush);
      fallbackTimer = setTimeout(flush, 1000);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    /* Suscripcion-compartir reutiliza este observador para no duplicar el escaneo de imágenes. */
    window.__pcNavigationMediaObserver = true;
  }
})();

/* PWA: sesiones largas (app instalada abierta todo el dia) nunca
   comprobaban si habia service worker nuevo, y cuando el nuevo
   tomaba el control la pagina seguia con el HTML/JS viejos sin
   avisar: mezcla de versiones hasta cerrar del todo.
   - Al cargar la pagina, al volver a la pestana o recuperar
     conexion se pide registration.update(), como mucho una vez
     cada 30 min. El registro se hace con updateViaCache:"none"
     en cada pagina: la comprobacion nunca sale de la cache HTTP,
     que en GitHub Pages podia servir un sw.js viejo y retrasar
     la actualizacion dias en la app instalada.
   - Si el controlador cambia y ya habia uno (no es la primera
     instalacion), se ofrece recargar con un aviso descartable.
     Nunca se recarga solo: en pleno directo o partida seria peor. */
(function () {
  if (!("serviceWorker" in navigator)) return;
  var hadController = !!navigator.serviceWorker.controller;
  var lastCheck = 0;
  function checkUpdate() {
    var now = Date.now();
    if (now - lastCheck < 30 * 60 * 1000) return;
    lastCheck = now;
    navigator.serviceWorker.getRegistration()
      .then(function (reg) {
        if (reg) return reg.update();
        /* Aun no hay registro (navegacion.js diferido puede correr
           antes del registro en load): no gastar el cupo de 30 min,
           el chequeo de load lo reintenta ya registrado. */
        lastCheck = 0;
      })
      .catch(function () { lastCheck = 0; /* sin red se reintenta */ });
  }
  /* Chequeo al cargar: sin esto, abrir la app instalada no buscaba
     version nueva hasta cambiar de pestana o de conexion. */
  checkUpdate();
  if (document.readyState !== "complete") {
    window.addEventListener("load", checkUpdate);
  }
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") checkUpdate();
  });
  window.addEventListener("online", checkUpdate);

  var toastShown = false;
  navigator.serviceWorker.addEventListener("controllerchange", function () {
    if (!hadController || toastShown) return;
    toastShown = true;
    if (!document.body || document.getElementById("pc-update-toast")) return;
    var toast = document.createElement("div");
    toast.id = "pc-update-toast";
    toast.setAttribute("role", "status");
    toast.style.cssText =
      "position:fixed;left:12px;right:12px;z-index:99990;" +
      "bottom:calc(96px + env(safe-area-inset-bottom));" +
      "max-width:520px;margin:auto;display:flex;flex-wrap:wrap;" +
      "align-items:center;gap:10px;padding:12px 14px;" +
      "border:1px solid #39465b;border-radius:12px;background:#141821;" +
      "color:#f5f7fb;box-shadow:0 16px 55px #0009;" +
      "font:600 13px/1.45 system-ui,sans-serif";
    var text = document.createElement("span");
    text.textContent = "Hay una versión nueva de Pelota Caliente.";
    text.style.cssText = "flex:1 1 180px";
    var reload = document.createElement("button");
    reload.type = "button";
    reload.textContent = "Recargar";
    reload.style.cssText =
      "min-height:44px;padding:10px 16px;border:1px solid #ffbf47;" +
      "border-radius:8px;background:#ffbf47;color:#171717;" +
      "font:inherit;font-weight:800;cursor:pointer";
    reload.addEventListener("click", function () { location.reload(); });
    var dismiss = document.createElement("button");
    dismiss.type = "button";
    dismiss.textContent = "Ahora no";
    dismiss.style.cssText =
      "min-height:44px;padding:10px 14px;border:1px solid #566176;" +
      "border-radius:8px;background:#202a3a;color:#fff;" +
      "font:inherit;font-weight:700;cursor:pointer";
    dismiss.addEventListener("click", function () { toast.remove(); });
    toast.append(text, reload, dismiss);
    document.body.appendChild(toast);
  });
})();

/* Aviso de conexion (PWA/movil): sin red, la pagina precacheada se
   veia igual que con red y los datos viejos parecian de ahora; el
   usuario no sabia si el directo estaba parado o era su conexion.
   Pildora fija arriba (bajo el notch, sin tapar la pila de botones
   de abajo ni el aviso de version), role=status para lector de
   pantalla, sin capturar toques. Al recuperar la conexion se
   confirma unos segundos y desaparece; nunca se recarga solo. */
(function () {
  var pill = null;
  var hideTimer = null;
  var wasOffline = false;
  function ensurePill() {
    if (pill || !document.body) return pill;
    pill = document.createElement("div");
    pill.id = "pc-offline-pill";
    pill.setAttribute("role", "status");
    pill.style.cssText =
      "position:fixed;left:50%;transform:translateX(-50%);" +
      "top:calc(10px + env(safe-area-inset-top,0px));z-index:99991;" +
      "max-width:calc(100vw - 24px);padding:9px 16px;" +
      "border:1px solid #39465b;border-radius:999px;" +
      "background:#141821f2;color:#f5f7fb;pointer-events:none;" +
      "box-shadow:0 10px 34px #0009;text-align:center;" +
      "font:700 13px/1.35 system-ui,sans-serif";
    pill.hidden = true;
    document.body.appendChild(pill);
    return pill;
  }
  function show(text, autoHideMs) {
    var el = ensurePill();
    if (!el) return;
    el.textContent = text;
    el.hidden = false;
    clearTimeout(hideTimer);
    if (autoHideMs) {
      hideTimer = setTimeout(function () { el.hidden = true; },
        autoHideMs);
    }
  }
  function onOffline() {
    wasOffline = true;
    show("Sin conexión · estás viendo la copia guardada", 0);
  }
  function onOnline() {
    if (!wasOffline) return;
    wasOffline = false;
    show("Conexión recuperada", 2600);
  }
  window.addEventListener("offline", onOffline);
  window.addEventListener("online", onOnline);
  if (navigator.onLine === false) {
    if (document.body) onOffline();
    else document.addEventListener("DOMContentLoaded", onOffline,
      { once: true });
  }
})();
