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
