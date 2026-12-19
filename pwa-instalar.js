/* Pelota Caliente — instalar la PWA sin tapar nada.
   Hasta ahora no habia ninguna via visible de instalacion: el
   navegador podia ofrecerla por su cuenta (o no), y en iOS no hay
   prompt automatico. Esta tarjeta va EN FLUJO al final del <main>
   (nunca fija: las esquinas ya llevan chat en directo, agente IA,
   cookies y barra inferior, y un banner fijo taparia contenido en
   el movil). Solo aparece si el navegador declara la app instalable
   (beforeinstallprompt, Android/Chrome) o en Safari iOS con las
   instrucciones de Compartir. Si ya esta instalada (standalone),
   si el usuario la cerro hace menos de 30 dias o si ya la instalo
   desde aqui, no se pinta nada. No roba el foco ni bloquea: es una
   region con botones de 48px y cierre con nombre accesible. */
(function () {
  "use strict";
  var KEY = "pc_pwa_instalar_v1";
  var DIAS = 30 * 24 * 60 * 60 * 1000;
  var deferred = null;
  var card = null;

  function standalone() {
    return (window.matchMedia &&
      (window.matchMedia("(display-mode: standalone)").matches ||
       window.matchMedia("(display-mode: fullscreen)").matches)) ||
      window.navigator.standalone === true;
  }
  function estado() {
    try { return JSON.parse(localStorage.getItem(KEY) || "null"); }
    catch (e) { return null; }
  }
  function guardar(valor) {
    try { localStorage.setItem(KEY, JSON.stringify(valor)); } catch (e) {}
  }
  function silenciado() {
    var e = estado();
    if (!e) return false;
    if (e.instalada) return true;
    return typeof e.cerrado === "number" && Date.now() - e.cerrado < DIAS;
  }
  function esIosSafari() {
    var ua = navigator.userAgent || "";
    var ios = /iPhone|iPad|iPod/.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    /* Chrome/Firefox/Edge en iOS no pueden anadir a inicio igual. */
    return ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  }

  function cerrar(recordar) {
    if (card && card.parentNode) card.parentNode.removeChild(card);
    card = null;
    if (recordar) guardar({ cerrado: Date.now() });
  }

  function pintar(esIos) {
    if (card || standalone() || silenciado()) return;
    var main = document.querySelector("main");
    if (!main) return;
    if (!document.getElementById("pc-pwa-instalar-estilos")) {
      var style = document.createElement("style");
      style.id = "pc-pwa-instalar-estilos";
      style.textContent =
        ".pc-pwa-instalar{display:flex;align-items:center;gap:14px;flex-wrap:wrap;" +
        "margin:30px auto 10px;padding:18px 20px;max-width:860px;border:1px solid #6c5935;" +
        "border-radius:16px;color:#f5f7fb;background:linear-gradient(115deg,#211e19,#141821 70%)}" +
        ".pc-pwa-instalar img{width:48px;height:48px;flex:none;border-radius:12px}" +
        ".pc-pwa-instalar .pc-pwa-texto{flex:1 1 220px;min-width:0}" +
        ".pc-pwa-instalar h2{margin:0 0 4px;font-size:17px;line-height:1.25}" +
        ".pc-pwa-instalar p{margin:0;color:#c1c8d4;font-size:13px;line-height:1.55}" +
        ".pc-pwa-instalar .pc-pwa-acciones{display:flex;align-items:center;gap:8px;margin-left:auto}" +
        ".pc-pwa-instalar button{min-height:48px;border-radius:10px;font:inherit;cursor:pointer}" +
        ".pc-pwa-instalar .pc-pwa-ok{padding:12px 20px;border:0;font-weight:1000;color:#25190a;" +
        "background:linear-gradient(110deg,#ffb43f,#ffdc85)}" +
        ".pc-pwa-instalar .pc-pwa-no{min-width:48px;padding:12px;border:1px solid #42495a;" +
        "background:transparent;color:#f5f7fb;font-weight:900}" +
        "@media(max-width:560px){.pc-pwa-instalar{padding:16px}" +
        ".pc-pwa-instalar .pc-pwa-acciones{margin-left:0;width:100%}" +
        ".pc-pwa-instalar .pc-pwa-ok{flex:1}}";
      document.head.appendChild(style);
    }
    card = document.createElement("section");
    card.className = "pc-pwa-instalar";
    card.setAttribute("role", "region");
    card.setAttribute("aria-label", "Instalar Pelota Caliente");
    var img = document.createElement("img");
    img.src = "./icon.svg";
    img.alt = "";
    img.width = 48;
    img.height = 48;
    img.loading = "lazy";
    img.decoding = "async";
    var texto = document.createElement("div");
    texto.className = "pc-pwa-texto";
    var h = document.createElement("h2");
    h.textContent = "Lleva Pelota Caliente en tu móvil";
    var p = document.createElement("p");
    p.textContent = esIos
      ? "Toca Compartir y después «Añadir a pantalla de inicio»: se abre como una app, sin pasar por la tienda."
      : "Instálala como app: acceso directo, pantalla completa y marcadores sin conexión. Ocupa muy poco.";
    texto.append(h, p);
    var acciones = document.createElement("div");
    acciones.className = "pc-pwa-acciones";
    if (!esIos) {
      var ok = document.createElement("button");
      ok.type = "button";
      ok.className = "pc-pwa-ok";
      ok.textContent = "Instalar app";
      ok.addEventListener("click", function () {
        if (!deferred) { cerrar(true); return; }
        var prompt = deferred;
        deferred = null;
        prompt.prompt();
        Promise.resolve(prompt.userChoice).then(function (choice) {
          if (choice && choice.outcome === "accepted") {
            guardar({ instalada: true });
            cerrar(false);
          } else {
            cerrar(true);
          }
        }).catch(function () { cerrar(true); });
      });
      acciones.appendChild(ok);
    }
    var no = document.createElement("button");
    no.type = "button";
    no.className = "pc-pwa-no";
    no.textContent = "✕";
    no.setAttribute("aria-label", "Cerrar aviso de instalación");
    no.addEventListener("click", function () { cerrar(true); });
    acciones.appendChild(no);
    card.append(img, texto, acciones);
    main.appendChild(card);
  }

  if (standalone() || silenciado()) return;
  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault();
    deferred = event;
    pintar(false);
  });
  window.addEventListener("appinstalled", function () {
    guardar({ instalada: true });
    cerrar(false);
  });
  if (esIosSafari()) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function () { pintar(true); });
    } else {
      pintar(true);
    }
  }
})();
