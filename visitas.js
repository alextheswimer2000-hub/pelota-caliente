/* Contador de visitas diarias de Pelota Caliente.
   Privacidad: sin cookies, sin fingerprinting y sin identificador.
   En el navegador solo se guarda la fecha del ultimo dia contado
   (pc_visita_dia_v1) para no contar dos veces el mismo navegador el
   mismo dia; el token que se envia al contar es aleatorio, efimero
   y no se guarda. En servidor (Supabase, RPC registrar_visita /
   visitas_hoy) solo queda el total agregado por dia: la red se
   hashea con una sal que rota a diario para el tope anti-inflado y
   los hashes se borran al pasar un dia completo. Ver la migracion
   supabase/migrations/20261219250000_visitas_diarias.sql y la
   politica de privacidad. Si el servidor no responde, el contador
   se queda oculto: nunca se inventa una cifra. */
(function () {
  "use strict";
  var SUPABASE_URL = "https://dhqyayfjthubyauxfndv.supabase.co";
  var SUPABASE_KEY = "sb_publishable_s1ArZIg0iegOt8P9fMtosQ_6mXC48ls";
  var MARKER_KEY = "pc_visita_dia_v1";

  function placeholders() {
    var nodes = document.querySelectorAll("[data-pc-visitas-hoy]");
    if (nodes.length) return Array.prototype.slice.call(nodes);
    /* Pagina sin hueco preparado: pastilla discreta en el pie. */
    var footer = document.querySelector("footer");
    if (!footer) return [];
    var pill = document.createElement("p");
    pill.setAttribute("data-pc-visitas-hoy", "");
    /* Hueco reservado desde el principio: al pintar la cifra no
       empuja el pie (CLS). Si el servidor no responde queda un
       hueco invisible de una linea, nunca una cifra inventada. */
    pill.style.cssText = "visibility:hidden;min-height:18px;margin:10px 0 0;color:#a2aaba;font-size:12px;font-weight:700";
    footer.appendChild(pill);
    return [pill];
  }

  function madridToday() {
    try {
      return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Europe/Madrid", year: "numeric",
        month: "2-digit", day: "2-digit"
      }).format(new Date());
    } catch (e) {
      return new Date().toISOString().slice(0, 10);
    }
  }

  function readMarker() {
    try { return localStorage.getItem(MARKER_KEY); } catch (e) { return null; }
  }
  function saveMarker(day) {
    try { localStorage.setItem(MARKER_KEY, day); } catch (e) { /* sin almacenamiento: el tope por red sigue protegiendo */ }
  }

  function ephemeralToken() {
    var bytes = new Uint8Array(16);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(bytes);
    } else {
      for (var i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    return Array.prototype.map.call(bytes, function (b) {
      return ("0" + b.toString(16)).slice(-2);
    }).join("");
  }

  function paint(nodes, visits) {
    var formatted = Number(visits).toLocaleString("es-ES");
    var text = "👁 " + formatted + (Number(visits) === 1 ? " visita hoy" : " visitas hoy");
    nodes.forEach(function (node) {
      node.textContent = text;
      node.title = "Visitas de hoy a Pelota Caliente (una por navegador y día, conteo agregado sin cookies)";
      node.hidden = false;
      node.style.visibility = "visible";
    });
  }

  function rpc(name, body) {
    return fetch(SUPABASE_URL + "/rest/v1/rpc/" + name, {
      method: "POST",
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: "Bearer " + SUPABASE_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body || {})
    }).then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    });
  }

  var running = false;
  var paintedDay = "";
  function run() {
    if (running) return;
    var nodes = placeholders();
    if (!nodes.length) return;
    running = true;
    var alreadyCounted = readMarker() === madridToday();
    var request = alreadyCounted
      ? rpc("visitas_hoy", {})
      : rpc("registrar_visita", { p_token: ephemeralToken() });
    request.then(function (data) {
      if (!data || typeof data.visitas !== "number" || !data.dia) return;
      /* Solo la fecha, ningun identificador: manana vuelve a contar. */
      saveMarker(String(data.dia));
      paintedDay = String(data.dia);
      paint(nodes, data.visitas);
    }).catch(function () {
      /* Sin respuesta del servidor no se muestra ninguna cifra. */
    }).then(function () { running = false; });
  }

  /* Portada abierta a medianoche: al volver a la pestana con el dia
     cambiado se cuenta/lee el dia nuevo, sin recargar. */
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" && paintedDay &&
        paintedDay !== madridToday()) run();
  });

  /* En idle para no competir con la carga de la portada. */
  if (window.requestIdleCallback) {
    window.requestIdleCallback(run, { timeout: 2000 });
  } else if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      window.setTimeout(run, 300);
    }, { once: true });
  } else {
    window.setTimeout(run, 300);
  }
})();
