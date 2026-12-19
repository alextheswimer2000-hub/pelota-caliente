/* Contador de visitas diarias de Pelota Caliente, PRIVADO.
   La cifra solo la ve la cuenta administradora: el servidor
   (Supabase, RPC registrar_visita / visitas_hoy) no devuelve el
   total a visitantes ni a cuentas normales, asi que aqui solo se
   pinta si la respuesta trae la cifra. Contar sigue siendo para
   todo el mundo y con la misma privacidad: sin cookies, sin
   fingerprinting y sin identificador; en el navegador solo se
   guarda la fecha del ultimo dia contado (pc_visita_dia_v1) y el
   token que se envia al contar es aleatorio, efimero y no se
   guarda. En servidor solo queda el total agregado por dia (ver
   supabase/migrations/20261219250000_visitas_diarias.sql y
   20261220040000_visitas_solo_admin.sql). Si hay sesion iniciada,
   su token viaja en la peticion para que el servidor sepa si puede
   devolver la cifra; sin sesion no se pide la cifra nunca. Si el
   servidor no responde, el contador se queda oculto: nunca se
   inventa una cifra. */
(function () {
  "use strict";
  var SUPABASE_URL = "https://dhqyayfjthubyauxfndv.supabase.co";
  var SUPABASE_KEY = "sb_publishable_s1ArZIg0iegOt8P9fMtosQ_6mXC48ls";
  var MARKER_KEY = "pc_visita_dia_v1";

  function placeholders() {
    var nodes = document.querySelectorAll("[data-pc-visitas-hoy]");
    if (nodes.length) return Array.prototype.slice.call(nodes);
    /* Pagina sin hueco preparado: pastilla en el pie, oculta hasta
       que el servidor devuelva la cifra (solo administracion). Sin
       hueco reservado: para el resto no queda ningun hueco. */
    var footer = document.querySelector("footer");
    if (!footer) return [];
    var pill = document.createElement("p");
    pill.setAttribute("data-pc-visitas-hoy", "");
    pill.hidden = true;
    pill.style.cssText = "display:none;margin:12px 0 0;color:#ffda8b;font-size:12px;font-weight:800";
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

  /* Sesion de Supabase guardada por supabase-js (cuenta.js). Solo se
     lee el token para enviarlo al servidor, que es quien decide si
     la cuenta puede ver la cifra: aqui no hay ninguna lista de
     administradores ni ningun correo. */
  function sessionKey() {
    try {
      var keys = Object.keys(localStorage);
      for (var i = 0; i < keys.length; i++) {
        if (/^sb-.*-auth-token$/.test(keys[i])) return keys[i];
      }
    } catch (e) { /* sin almacenamiento */ }
    return null;
  }
  function sessionToken() {
    var key = sessionKey();
    if (!key) return null;
    try {
      var parsed = JSON.parse(localStorage.getItem(key));
      var session = parsed && parsed.currentSession ? parsed.currentSession : parsed;
      if (session && session.access_token &&
          (!session.expires_at || session.expires_at * 1000 > Date.now() + 5000)) {
        return session.access_token;
      }
    } catch (e) { /* sesion ilegible: como si no hubiera */ }
    return null;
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

  var painted = false;
  function paint(nodes, visits) {
    var formatted = Number(visits).toLocaleString("es-ES");
    var text = "👁 " + formatted + (Number(visits) === 1 ? " visita hoy" : " visitas hoy");
    painted = true;
    nodes.forEach(function (node) {
      node.textContent = text;
      node.title = "Visitas de hoy a Pelota Caliente (solo visible para ti; una por navegador y día, conteo agregado sin cookies)";
      node.hidden = false;
      node.style.display = node.tagName === "SPAN" ? "inline-block" : "block";
      node.style.visibility = "visible";
    });
  }
  function hide(nodes) {
    painted = false;
    nodes.forEach(function (node) {
      node.textContent = "";
      node.hidden = true;
      node.style.display = "none";
    });
  }

  function rpc(name, body, token) {
    return fetch(SUPABASE_URL + "/rest/v1/rpc/" + name, {
      method: "POST",
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: "Bearer " + (token || SUPABASE_KEY),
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
  /* Sesion guardada pero token caducado al cargar: cuenta.js /
     community-points.js lo refrescan en segundo plano. Se reintenta
     unas pocas veces hasta que haya token valido, solo en ese caso
     (sin sesion no se reintenta ni se pide la cifra). */
  var retries = 0;
  var retryTimer = null;
  function scheduleRetry() {
    if (retryTimer || retries >= 8 || !sessionKey()) return;
    retries += 1;
    retryTimer = window.setTimeout(function () {
      retryTimer = null;
      if (sessionToken()) run();
      else scheduleRetry();
    }, 700);
  }

  function run() {
    if (running) return;
    var nodes = placeholders();
    if (!nodes.length) return;
    var token = sessionToken();
    var alreadyCounted = readMarker() === madridToday();
    /* Ya contado hoy y sin sesion: nada que hacer. La cifra es
       privada y visitas_hoy ni siquiera esta concedida a anon. */
    if (alreadyCounted && !token) { scheduleRetry(); return; }
    running = true;
    var request = alreadyCounted
      ? rpc("visitas_hoy", {}, token)
      : rpc("registrar_visita", { p_token: ephemeralToken() }, token);
    request.then(function (data) {
      if (!data || !data.dia) return;
      /* Solo la fecha, ningun identificador: manana vuelve a contar. */
      saveMarker(String(data.dia));
      paintedDay = String(data.dia);
      if (typeof data.visitas === "number") {
        paint(nodes, data.visitas);
      } else {
        /* Respuesta privada (visitante o cuenta normal): oculto.
           Si habia sesion pero el token estaba caducado, al
           refrescarse se vuelve a pedir solo la lectura. */
        hide(nodes);
        if (!token) scheduleRetry();
      }
    }).catch(function () {
      /* Sin respuesta del servidor no se muestra ninguna cifra. */
      if (!token) scheduleRetry();
    }).then(function () { running = false; });
  }

  /* Portada abierta a medianoche: al volver a la pestana con el dia
     cambiado se cuenta/lee el dia nuevo, sin recargar. Y si la
     sesion administradora llego despues de cargar (inicio de sesion
     en otra pestana o token refrescado), al volver se pinta. */
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible" &&
        ((paintedDay && paintedDay !== madridToday()) ||
         (!painted && sessionToken()))) run();
  });

  /* Inicio/cierre de sesion en otra pestana: pintar u ocultar ya. */
  window.addEventListener("storage", function (event) {
    if (!event || !event.key || !/^sb-.*-auth-token$/.test(event.key)) return;
    if (!event.newValue) {
      hide(Array.prototype.slice.call(
        document.querySelectorAll("[data-pc-visitas-hoy]")));
    } else {
      retries = 0;
      run();
    }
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
