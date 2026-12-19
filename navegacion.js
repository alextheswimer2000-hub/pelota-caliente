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
  b.addEventListener("click", function () { t(true); });
  k.addEventListener("click", function () { t(false); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") t(false);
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

/* Agente IA: se carga diferido para no frenar la página. */
(function () {
  function load() {
    var s = document.createElement("script");
    s.src = "agente-ia.js";
    s.defer = true;
    document.body.appendChild(s);
  }
  if ("requestIdleCallback" in window) requestIdleCallback(load, { timeout: 3000 });
  else setTimeout(load, 1200);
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
    var pre = document.createElement("link");
    pre.rel = "preconnect";
    pre.href = "https://dhqyayfjthubyauxfndv.supabase.co";
    pre.crossOrigin = "anonymous";
    document.head.appendChild(pre);
  } catch (e) { /* sin preconnect se sigue igual */ }

  var conn = navigator.connection || {};
  if (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || "")) return;
  var done = new Set();
  function intent(event) {
    var a = event.target && event.target.closest
      ? event.target.closest("a[href]") : null;
    if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
    var url;
    try { url = new URL(a.href, location.href); } catch (e) { return; }
    if (url.origin !== location.origin) return;
    if (!/(\.html|\/)$/.test(url.pathname)) return;
    if (url.pathname === location.pathname) return;
    if (done.has(url.pathname)) return;
    done.add(url.pathname);
    var link = document.createElement("link");
    link.rel = "prefetch";
    link.as = "document";
    link.href = url.pathname;
    document.head.appendChild(link);
  }
  document.addEventListener("pointerover", intent, { passive: true });
  document.addEventListener("focusin", intent);
  document.addEventListener("touchstart", intent, { passive: true });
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
    }
  }
  function scan(root) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll("img,iframe").forEach(tuneMedia);
    root.querySelectorAll('a[target="_blank"]').forEach(tuneLink);
    if (root.tagName === "IMG" || root.tagName === "IFRAME") tuneMedia(root);
    if (root.tagName === "A") tuneLink(root);
  }
  scan(document);
  if ("MutationObserver" in window) {
    var pending = [];
    var queued = false;
    var observer = new MutationObserver(function (mutations) {
      mutations.forEach(function (m) {
        m.addedNodes.forEach(function (n) {
          if (n.nodeType === 1) pending.push(n);
        });
      });
      if (queued || !pending.length) return;
      queued = true;
      /* Agrupar en el siguiente frame: inyectar 100 tarjetas no debe
         lanzar 100 escaneos ni bloquear el hilo principal. */
      requestAnimationFrame(function () {
        queued = false;
        var nodes = pending; pending = [];
        nodes.forEach(scan);
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }
})();
