/* Pelota Caliente — suscripción por correo, compartir y huecos de
   publicidad. Sin SDKs ni peticiones hasta que la persona actúa:
   - El formulario «Recibe lo mejor del día» solo llama a Supabase
     (RPC suscribir_correo / baja_correo) al enviarlo, con
     consentimiento expreso sin marcar por defecto.
   - Compartir son enlaces normales (WhatsApp, X y Facebook): no se
     carga ningún script de esas redes ni se les envía nada hasta
     que se pulsa.
   - Los huecos de publicidad reservan su espacio en el flujo de la
     página (nunca fijos ni sobre el contenido) y hoy no cargan
     ningún anuncio: cuando haya proveedor, solo se activarán con
     el consentimiento de publicidad y sin tapar texto ni botones.
   - Las imágenes que aparecen después (tarjetas de noticias,
     escudos…) pasan a loading="lazy" + decoding="async", salvo la
     destacada/eager, para que el móvil no descargue todo de golpe. */
(function () {
  "use strict";
  if (window.__pcSuscripcionCompartir) return;
  window.__pcSuscripcionCompartir = true;

  var SUPABASE_URL = "https://dhqyayfjthubyauxfndv.supabase.co";
  var SUPABASE_KEY = "sb_publishable_s1ArZIg0iegOt8P9fMtosQ_6mXC48ls";
  var TOKEN_KEY = "pc_baja_correo_token_v1";
  var EMAIL_KEY = "pc_baja_correo_email_v1";
  /* Páginas de juego a pantalla completa: ahí no se inyecta nada al
     final para no descuadrar el campo ni la cancha. */
  var SIN_INYECCION = /(modo-carrera|basket-arena|404|aviso-legal|politica-privacidad|politica-cookies)\.html$/;
  /* Los dos juegos a pantalla completa no muestran suscripción, compartir ni anuncios. Su navegación compartida ya gestiona la carga diferida de imágenes: evita ejecutar este módulo entero en estas páginas pesadas. */
  if (/(modo-carrera|basket-arena)\.html$/.test(location.pathname)) return;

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

  function guardar(clave, valor) {
    try {
      if (valor) localStorage.setItem(clave, valor);
      else localStorage.removeItem(clave);
    } catch (e) { /* sin almacenamiento: el enlace de baja sigue valiendo */ }
  }
  function leer(clave) {
    try { return localStorage.getItem(clave) || ""; } catch (e) { return ""; }
  }

  /* ---------- Compartir (WhatsApp, X, Facebook) ---------- */
  function enlacesCompartir() {
    var url = location.origin + location.pathname;
    var titulo = (document.title || "Pelota Caliente").trim();
    var texto = titulo + " — Pelota Caliente";
    return [
      ["WhatsApp", "https://wa.me/?text=" +
        encodeURIComponent(texto + " " + url)],
      ["X", "https://twitter.com/intent/tweet?text=" +
        encodeURIComponent(texto) + "&url=" + encodeURIComponent(url)],
      ["Facebook", "https://www.facebook.com/sharer/sharer.php?u=" +
        encodeURIComponent(url)]
    ];
  }

  function pintarCompartir(nodo) {
    if (!nodo || nodo.dataset.pcListo === "true") return;
    nodo.dataset.pcListo = "true";
    var etiqueta = document.createElement("span");
    etiqueta.className = "pc-compartir-etiqueta";
    etiqueta.textContent = "Compartir";
    nodo.appendChild(etiqueta);
    enlacesCompartir().forEach(function (par) {
      var a = document.createElement("a");
      a.href = par[1];
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = par[0];
      a.setAttribute("aria-label",
        "Compartir esta página en " + par[0] + " (se abre en otra pestaña)");
      nodo.appendChild(a);
    });
    if (navigator.share) {
      var boton = document.createElement("button");
      boton.type = "button";
      boton.textContent = "Más opciones";
      boton.addEventListener("click", function () {
        navigator.share({
          title: document.title,
          text: document.title + " — Pelota Caliente",
          url: location.origin + location.pathname
        }).catch(function () { /* la persona canceló: nada que hacer */ });
      });
      nodo.appendChild(boton);
    }
  }

  /* ---------- Huecos de publicidad (en flujo, sin tapar) ---------- */
  function pintarPublicidad(nodo) {
    if (!nodo || nodo.dataset.pcListo === "true") return;
    nodo.dataset.pcListo = "true";
    /* Sin proveedor configurado no se carga ningún anuncio ni SDK.
       El hueco queda identificado y con su altura reservada para
       que, si un día entra publicidad con consentimiento, no empuje
       ni tape el contenido (CLS cero y nada fijo sobre la página). */
    nodo.setAttribute("aria-label", "Espacio reservado para publicidad");
    var etiqueta = document.createElement("span");
    etiqueta.textContent = "Publicidad";
    nodo.appendChild(etiqueta);
  }

  /* ---------- Formulario de suscripción / baja ---------- */
  function montarFormulario(form) {
    if (!form || form.dataset.pcListo === "true") return;
    form.dataset.pcListo = "true";
    var email = form.querySelector("[data-pc-correo]");
    var consentimiento = form.querySelector("[data-pc-consentimiento]");
    var trampa = form.querySelector("[data-pc-trampa]");
    var enviar = form.querySelector("[data-pc-enviar]");
    var estado = form.querySelector("[data-pc-estado]");
    var alternar = form.querySelector("[data-pc-alternar]");
    var titulo = form.querySelector("[data-pc-titulo]");
    var modo = "alta";

    function decir(mensaje, tipo) {
      if (!estado) return;
      estado.textContent = mensaje;
      estado.dataset.tipo = tipo || "";
    }
    function pintarModo() {
      var baja = modo === "baja";
      if (titulo) {
        titulo.textContent = baja
          ? "Date de baja del correo diario"
          : "Recibe lo mejor del día";
      }
      if (enviar) enviar.textContent = baja ? "Confirmar baja" : "Suscribirme";
      if (alternar) {
        alternar.textContent = baja
          ? "¿Quieres volver a suscribirte?"
          : "¿Ya estás suscrito? Date de baja";
      }
      var filaConsentimiento = consentimiento &&
        consentimiento.closest("label");
      if (filaConsentimiento) filaConsentimiento.hidden = baja;
      if (baja && email && !email.value) email.value = leer(EMAIL_KEY);
      decir("");
    }
    if (alternar) {
      alternar.addEventListener("click", function () {
        modo = modo === "alta" ? "baja" : "alta";
        pintarModo();
        if (email) email.focus();
      });
    }

    /* Enlace de baja (?baja=TOKEN&correo=...): abre el formulario
       en modo baja ya rellenado; la baja solo se hace al confirmar,
       nunca al abrir el enlace (los escáneres de correo lo abren). */
    var params = new URLSearchParams(location.search);
    var tokenEnlace = params.get("baja") || "";
    if (tokenEnlace) {
      guardar(TOKEN_KEY, tokenEnlace);
      if (params.get("correo")) guardar(EMAIL_KEY, params.get("correo"));
      modo = "baja";
      pintarModo();
      decir("Pulsa «Confirmar baja» para dejar de recibir el correo diario.");
      form.scrollIntoView({ block: "center" });
    } else {
      pintarModo();
    }

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      /* Campo trampa: una persona nunca lo rellena. */
      if (trampa && trampa.value) {
        decir("Gracias. Si el correo es válido, quedará registrado.", "ok");
        return;
      }
      var correo = (email && email.value || "").trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo) || correo.length > 254) {
        decir("Escribe un correo válido, por ejemplo nombre@ejemplo.com.", "error");
        if (email) email.focus();
        return;
      }
      if (modo === "alta" && consentimiento && !consentimiento.checked) {
        decir("Marca la casilla de consentimiento para poder suscribirte.", "error");
        consentimiento.focus();
        return;
      }
      if (enviar) enviar.disabled = true;
      decir(modo === "alta" ? "Guardando tu suscripción…" : "Procesando la baja…");
      var peticion = modo === "alta"
        ? rpc("suscribir_correo", {
            p_email: correo,
            p_consentimiento: true,
            p_origen: location.pathname.split("/").pop() || "index.html"
          })
        : rpc("baja_correo", {
            p_email: correo,
            p_token: leer(TOKEN_KEY)
          });
      peticion.then(function (data) {
        if (modo === "alta") {
          guardar(EMAIL_KEY, correo);
          if (data && data.token_baja) guardar(TOKEN_KEY, data.token_baja);
          decir("¡Ya estás dentro! Recibirás lo mejor del día en " + correo +
            ". Puedes darte de baja cuando quieras desde este mismo formulario.", "ok");
          form.reset();
          pintarModo();
          decir("¡Ya estás dentro! Recibirás lo mejor del día en " + correo +
            ". Puedes darte de baja cuando quieras desde este mismo formulario.", "ok");
        } else {
          guardar(TOKEN_KEY, "");
          guardar(EMAIL_KEY, "");
          decir("Baja procesada. Si ese correo estaba suscrito con este " +
            "dispositivo o enlace, ya no recibirá el correo diario. " +
            "También puedes pedir la baja escribiendo al correo de contacto.", "ok");
          form.reset();
          pintarModo();
          decir("Baja procesada. Si ese correo estaba suscrito con este " +
            "dispositivo o enlace, ya no recibirá el correo diario. " +
            "También puedes pedir la baja escribiendo al correo de contacto.", "ok");
        }
      }).catch(function () {
        decir("No se ha podido completar ahora mismo. Revisa tu conexión " +
          "e inténtalo de nuevo en un momento.", "error");
      }).then(function () {
        if (enviar) enviar.disabled = false;
      });
    });
  }

  /* ---------- Inyección al final en páginas sin bloque propio ---------- */
  function bloqueAutomatico() {
    if (SIN_INYECCION.test(location.pathname)) return;
    if (document.querySelector("[data-pc-suscripcion]")) return;
    var main = document.querySelector("main");
    if (!main) return;
    var seccion = document.createElement("section");
    seccion.className = "pc-suscripcion";
    seccion.setAttribute("aria-labelledby", "pc-suscripcion-titulo-auto");
    seccion.innerHTML =
      '<div class="pc-ad-slot" data-pc-publicidad="pie"></div>' +
      '<h2 data-pc-titulo id="pc-suscripcion-titulo-auto">Recibe lo mejor del día</h2>' +
      "<p>Un correo al día con los titulares, los resultados y lo que " +
      "no te puedes perder. Sin spam y con baja en un toque.</p>" +
      '<form data-pc-suscripcion novalidate>' +
      '<label class="pc-correo-etiqueta" for="pc-correo-auto">Tu correo electrónico</label>' +
      '<div class="pc-correo-fila">' +
      '<input id="pc-correo-auto" data-pc-correo type="email" name="email" ' +
      'autocomplete="email" inputmode="email" placeholder="nombre@ejemplo.com" required>' +
      '<button type="submit" data-pc-enviar>Suscribirme</button></div>' +
      '<label class="pc-consentimiento"><input type="checkbox" data-pc-consentimiento> ' +
      "<span>Acepto recibir el correo diario de Pelota Caliente y que mi " +
      'correo se guarde para enviarlo, según la <a href="./politica-privacidad.html">' +
      "política de privacidad</a>. Puedo darme de baja cuando quiera.</span></label>" +
      '<input data-pc-trampa type="text" name="empresa" tabindex="-1" ' +
      'autocomplete="off" aria-hidden="true" class="pc-trampa">' +
      '<p class="pc-estado" data-pc-estado role="status" aria-live="polite"></p>' +
      '<button type="button" class="pc-alternar" data-pc-alternar>' +
      "¿Ya estás suscrito? Date de baja</button></form>" +
      '<nav class="pc-compartir" data-pc-compartir aria-label="Compartir esta página"></nav>';
    main.appendChild(seccion);
  }

  /* ---------- Lazy de imágenes tardías en todas las páginas ---------- */
  function marcarLazy(img) {
    if (!(img instanceof HTMLImageElement)) return;
    if (img.loading === "eager" || img.fetchPriority === "high" ||
        img.hasAttribute("data-pc-eager")) return;
    if (!img.hasAttribute("loading")) img.loading = "lazy";
    if (!img.hasAttribute("decoding")) img.decoding = "async";
  }
  function vigilarImagenes() {
    document.querySelectorAll("img").forEach(marcarLazy);
    if (!("MutationObserver" in window)) return;
    var observador = new MutationObserver(function (registros) {
      registros.forEach(function (registro) {
        registro.addedNodes.forEach(function (nodo) {
          if (nodo.nodeType !== 1) return;
          if (nodo.matches && nodo.matches("img")) marcarLazy(nodo);
          if (nodo.querySelectorAll) {
            nodo.querySelectorAll("img").forEach(marcarLazy);
          }
        });
      });
    });
    observador.observe(document.body, { childList: true, subtree: true });
  }

  function iniciar() {
    bloqueAutomatico();
    document.querySelectorAll("[data-pc-suscripcion]").forEach(montarFormulario);
    /* Compartir y publicidad se pintan solo cuando se acercan a la
       pantalla: cero trabajo (y cero peticiones) si nadie baja. */
    var objetivos = document.querySelectorAll(
      "[data-pc-compartir],[data-pc-publicidad]");
    function pintar(nodo) {
      if (nodo.hasAttribute("data-pc-compartir")) pintarCompartir(nodo);
      else pintarPublicidad(nodo);
    }
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entradas) {
        entradas.forEach(function (entrada) {
          if (!entrada.isIntersecting) return;
          pintar(entrada.target);
          io.unobserve(entrada.target);
        });
      }, { rootMargin: "240px 0px" });
      objetivos.forEach(function (nodo) { io.observe(nodo); });
    } else {
      objetivos.forEach(pintar);
    }
    /* navegacion.js ya optimiza imágenes estáticas y dinámicas; solo usamos el respaldo si no está presente. */
    if (!window.__pcNavigationMediaObserver) vigilarImagenes();
  }

  /* El bloque de suscripción y compartir no forma parte del primer
     contenido visible. Se prepara en tiempo idle para no competir con
     el mercado, la plantilla ni el primer pintado en móviles. El timeout
     garantiza que también se inicialice si la página permanece ocupada. */
  function programarInicio() {
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(iniciar, { timeout: 1800 });
    } else {
      window.setTimeout(iniciar, 900);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", programarInicio, { once: true });
  } else {
    programarInicio();
  }
})();
