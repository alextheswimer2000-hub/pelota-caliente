/* Pelota Caliente — Agente IA: chat flotante de fútbol con datos del sitio.
   Se carga desde navegacion.js en las páginas principales. La clave de IA
   nunca llega al navegador: todo pasa por la Edge Function agente-ia. */
(function () {
  if (window.__pcAgenteIA) return;
  window.__pcAgenteIA = true;

  var ENDPOINT = "https://dhqyayfjthubyauxfndv.supabase.co/functions/v1/agente-ia";
  var history = [];
  var busy = false;
  var stopCurrent = null;

  /* Sugerencias según la página: en Fantasy/porra/juegos se pregunta
     por el juego, en marcadores/clasificaciones por el directo. */
  function chipsForPage() {
    var page = location.pathname.split("/").pop() || "index.html";
    /* En portada, si vienes al apartado de baloncesto (#acb/#nba/
       #euroliga/#baloncesto), las sugerencias son de baloncesto. */
    if ((page === "index.html" || page === "") &&
        ["#acb", "#nba", "#euroliga", "#baloncesto"].indexOf(location.hash) >= 0) {
      return ["¿Qué noticias hay de la Liga ACB?", "¿Qué noticias hay de la NBA?",
        "¿Qué noticias hay de la Euroliga?", "¿Qué noticias de baloncesto hay hoy?"];
    }
    var byPage = {
      "fantasy.html": ["Consejo para mi Fantasy", "¿Qué partidos hay hoy?", "¿Cómo va LaLiga?", "¿Quién va líder?"],
      "porra.html": ["Ayúdame con la porra", "¿Qué partidos hay hoy?", "¿Qué hay en directo ahora?", "¿Cómo va LaLiga?"],
      "juegos.html": ["¿Cómo funciona la ruleta diaria?", "Ayúdame con la porra", "Consejo para mi Fantasy", "¿Qué noticias hay de la NBA?"],
      "marcadores.html": ["¿Qué hay en directo ahora?", "¿Qué partidos hay hoy?", "¿Qué partidos hay mañana?", "¿Cómo va LaLiga?"],
      "clasificaciones.html": ["¿Cómo va LaLiga?", "¿Quién va líder de la Premier?", "¿Qué hay en directo ahora?", "¿Qué partidos hay hoy?"],
      "modo-carrera.html": ["Consejo para mi Modo Carrera", "¿Cómo va LaLiga?", "¿Qué partidos hay hoy?", "Ayúdame con la porra"],
      "basket-arena.html": ["¿Cómo funciona Basket Arena?", "¿Qué noticias hay de la NBA?", "¿Qué noticias hay de la Liga ACB?", "¿Qué noticias de baloncesto hay hoy?"],
    };
    return byPage[page] || ["¿Qué hay en directo ahora?", "¿Qué partidos hay hoy?", "¿Cómo va LaLiga?", "Ayúdame con la porra"];
  }

  /* El chat pinta texto plano: si el modelo cuela markdown, fuera. */
  function cleanAnswer(text) {
    return String(text || "")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/__([^_]+)__/g, "$1")
      .replace(/(^|\s)\*([^\n*]+)\*/g, "$1$2")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/^#{1,6}\s+/gm, "")
      .trim();
  }

  var css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = "agente-ia.css";
  document.head.appendChild(css);

  var btn = document.createElement("button");
  btn.className = "pc-ia-btn";
  btn.type = "button";
  btn.setAttribute("aria-label", "Abrir el agente IA de Pelota Caliente");
  btn.setAttribute("aria-expanded", "false");
  btn.setAttribute("aria-controls", "pc-ia-panel");
  btn.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg><span>IA</span>';

  var panel = document.createElement("section");
  panel.className = "pc-ia-panel";
  panel.id = "pc-ia-panel";
  panel.hidden = true;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Agente IA de Pelota Caliente");
  panel.innerHTML =
    '<header class="pc-ia-head"><div><strong>Agente IA</strong><small>Fútbol y baloncesto con datos de Pelota Caliente</small></div>' +
    '<span class="pc-ia-head-actions"><button type="button" class="pc-ia-clear" aria-label="Nueva conversación" title="Nueva conversación">↻</button>' +
    '<button type="button" class="pc-ia-close" aria-label="Cerrar el agente IA">×</button></span></header>' +
    '<div class="pc-ia-msgs" aria-live="polite"></div>' +
    '<div class="pc-ia-chips">' +
    chipsForPage()
      .map(function (q) { return '<button type="button" class="pc-ia-chip">' + q + "</button>"; }).join("") +
    "</div>" +
    '<form class="pc-ia-form"><input class="pc-ia-input" type="text" maxlength="600" ' +
    'placeholder="Pregunta de fútbol o baloncesto…" aria-label="Tu pregunta para el agente IA" autocomplete="off" enterkeyhint="send" autocapitalize="sentences">' +
    '<button type="submit" class="pc-ia-send">Enviar</button></form>' +
    '<p class="pc-ia-note"><span>La IA puede fallar: contrasta resultados y horarios en Marcadores.</span><span class="pc-ia-count" aria-hidden="true"></span></p>';

  document.body.appendChild(btn);
  document.body.appendChild(panel);

  var msgs = panel.querySelector(".pc-ia-msgs");
  var input = panel.querySelector(".pc-ia-input");
  var form = panel.querySelector(".pc-ia-form");
  var send = panel.querySelector(".pc-ia-send");
  var clearBtn = panel.querySelector(".pc-ia-clear");
  var count = panel.querySelector(".pc-ia-count");

  function addMsg(text, who) {
    var div = document.createElement("div");
    div.className = "pc-ia-msg pc-ia-" + who;
    div.textContent = text;
    msgs.appendChild(div);
    msgs.scrollTop = msgs.scrollHeight;
    return div;
  }

  var GREETING = "¡Hola! Soy el agente IA de Pelota Caliente. Pregúntame por partidos, clasificaciones, fichajes, la NBA, la Liga ACB, tu Fantasy o la porra.";
  addMsg(GREETING, "bot");

  /* Precalienta la Edge Function (isolate + datos) para que la primera
     pregunta no pague el arranque en frío, pero solo con intencion de
     usarlo (pasar el raton, enfocar, tocar el boton o abrir el panel):
     antes era un POST a los 4 s en cada visita aunque nadie abriera
     el chat, gastando red, bateria e invocaciones de Supabase. */
  var warmed = false;
  function warm() {
    if (warmed) return;
    warmed = true;
    fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ping: true }),
    }).catch(function () { warmed = false; });
  }
  btn.addEventListener("pointerover", warm, { passive: true, once: true });
  btn.addEventListener("focus", warm, { once: true });
  btn.addEventListener("touchstart", warm, { passive: true, once: true });

  function toggle(open) {
    panel.hidden = !open;
    btn.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) { warm(); renderChips(); input.focus({ preventScroll: true }); }
  }
  btn.addEventListener("click", function () { toggle(panel.hidden); });
  panel.querySelector(".pc-ia-close").addEventListener("click", function () { toggle(false); btn.focus(); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !panel.hidden) { toggle(false); btn.focus(); }
  });
  /* Chips segun la seccion actual: en portada, pasar de futbol a
     #acb/#nba sin recargar debe cambiar las sugerencias (antes se
     quedaban las de futbol de la primera carga). */
  var chipsBox = panel.querySelector(".pc-ia-chips");
  function renderChips() {
    chipsBox.innerHTML = "";
    chipsForPage().forEach(function (q) {
      var chip = document.createElement("button");
      chip.type = "button";
      chip.className = "pc-ia-chip";
      chip.textContent = q;
      chip.disabled = busy;
      chip.addEventListener("click", function () { ask(chip.textContent); });
      chipsBox.appendChild(chip);
    });
  }
  renderChips();
  window.addEventListener("hashchange", renderChips);
  /* Nueva conversación: historial y burbujas fuera, sin recargar.
     Durante una respuesta no se puede (el botón va deshabilitado). */
  clearBtn.addEventListener("click", function () {
    if (busy) return;
    history = [];
    msgs.innerHTML = "";
    addMsg(GREETING, "bot");
    input.value = "";
    updateCount();
    input.focus({ preventScroll: true });
  });
  function updateCount() {
    var left = 600 - input.value.length;
    count.textContent = left <= 100 ? "Te quedan " + left + " caracteres" : "";
  }
  input.addEventListener("input", updateCount);

  /* Reintentar sin reescribir ni duplicar tu mensaje en el chat. */
  function addRetry(bubble, question) {
    var retry = document.createElement("button");
    retry.type = "button";
    retry.className = "pc-ia-chip pc-ia-retry";
    retry.textContent = "↻ Reintentar";
    retry.style.display = "block";
    retry.style.marginTop = "8px";
    retry.addEventListener("click", function () {
      bubble.remove();
      ask(question, true);
    });
    bubble.appendChild(retry);
  }

  /* Copiar la respuesta para pegarla donde quieras (grupo, notas…). */
  function addCopy(bubble, answer) {
    var copy = document.createElement("button");
    copy.type = "button";
    copy.className = "pc-ia-chip pc-ia-copy";
    copy.textContent = "Copiar respuesta";
    copy.style.display = "block";
    copy.style.marginTop = "8px";
    copy.addEventListener("click", function () {
      function done() {
        copy.textContent = "¡Copiada! ✓";
        setTimeout(function () { copy.textContent = "Copiar respuesta"; }, 2000);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(answer).then(done).catch(function () {});
      } else {
        var ta = document.createElement("textarea");
        ta.value = answer;
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand("copy"); done(); } catch (e) { /* sin portapapeles */ }
        ta.remove();
      }
    });
    bubble.appendChild(copy);
  }

  function ask(question, isRetry) {
    question = (question || "").trim();
    if (!question || busy) return;
    /* El servidor exige 2+ caracteres: avisar aqui evita un error
       con boton de reintento que volveria a fallar igual. */
    if (question.length < 2) {
      addMsg(question, "user");
      addMsg("Escribe una pregunta un poco más larga, por ejemplo: ¿qué partidos hay hoy?", "bot");
      return;
    }
    /* Un reintento viejo no debe reenviarse tras otra pregunta:
       duplicaría la pareja pregunta/respuesta en el historial. */
    panel.querySelectorAll(".pc-ia-retry").forEach(function (b) { b.remove(); });
    busy = true;
    clearBtn.disabled = true;
    send.disabled = false;
    send.textContent = "Parar";
    send.setAttribute("aria-label", "Parar la respuesta del agente IA");
    msgs.setAttribute("aria-busy", "true");
    panel.querySelectorAll(".pc-ia-chip").forEach(function (c) { c.disabled = true; });
    if (!isRetry) addMsg(question, "user");
    var thinking = addMsg("Pensando…", "bot");
    /* Durante el streaming el lector de pantalla no debe oír cada
       trozo: la burbuja se oculta a accesibilidad hasta el texto final. */
    thinking.setAttribute("aria-hidden", "true");
    var ctrl = ("AbortController" in window) ? new AbortController() : null;
    var stoppedByUser = false, partialText = "";
    stopCurrent = function () { stoppedByUser = true; if (ctrl) ctrl.abort(); };
    /* Timeout por inactividad: 20 s hasta el primer texto y 15 s entre
       trozos; con streaming la respuesta se va pintando según llega. */
    var timer = null;
    function armTimer(ms) {
      if (!ctrl) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () { ctrl.abort(); }, ms);
    }
    armTimer(20000);
    function finish(answer, ok) {
      thinking.removeAttribute("aria-hidden");
      void thinking.offsetWidth;
      thinking.textContent = answer;
      if (ok) {
        history.push({ role: "user", content: question }, { role: "assistant", content: answer.slice(0, 600) });
        history = history.slice(-8);
        addCopy(thinking, answer);
      } else {
        addRetry(thinking, question);
      }
    }
    fetch(ENDPOINT, {
      method: "POST",
      signal: ctrl ? ctrl.signal : undefined,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question: question,
        history: history.slice(-4),
        page: location.pathname.split("/").pop() || "index.html",
        section: (location.hash || "").replace("#", ""),
        stream: true,
      }),
    })
      .then(function (r) {
        var ctype = r.headers.get("content-type") || "";
        if (!r.ok || ctype.indexOf("text/event-stream") < 0 || !r.body || !r.body.getReader) {
          return r.json().then(function (d) {
            finish(r.ok && d.answer ? cleanAnswer(d.answer)
              : (d && d.error) || "El agente no ha podido responder ahora.", r.ok && !!d.answer);
          }).catch(function () {
            finish(r.status === 429
              ? "Has alcanzado el límite de preguntas por hora. Vuelve en un rato."
              : "El agente no ha podido responder ahora. Inténtalo en unos segundos.", false);
          });
        }
        var reader = r.body.getReader();
        var dec = new TextDecoder();
        var buf = "", text = "", streamError = "";
        function pump() {
          return reader.read().then(function (res) {
            if (res.done) {
              /* Si el stream se corta a mitad, lo ya recibido no se
                 pierde: se enseña con el aviso y botón de reintento. */
              finish(streamError
                ? (text ? cleanAnswer(text) + "\n(" + streamError + ")" : streamError)
                : (text ? cleanAnswer(text) : "El agente no ha podido responder ahora."),
                !streamError && !!text);
              return;
            }
            armTimer(15000);
            buf += dec.decode(res.value, { stream: true });
            var lines = buf.split("\n");
            buf = lines.pop();
            lines.forEach(function (line) {
              if (line.indexOf("data:") !== 0) return;
              try {
                var j = JSON.parse(line.slice(5).trim());
                if (j.t) {
                  text += j.t;
                  partialText = text;
                  var stick = msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 80;
                  thinking.textContent = cleanAnswer(text);
                  if (stick) msgs.scrollTop = msgs.scrollHeight;
                } else if (j.error) {
                  streamError = String(j.error);
                }
              } catch (e) { /* línea parcial */ }
            });
            return pump();
          });
        }
        return pump();
      })
      .catch(function (err) {
        if (stoppedByUser) {
          finish(partialText.trim()
            ? cleanAnswer(partialText) + "\n(Respuesta interrumpida.)"
            : "Respuesta interrumpida.", false);
        } else {
          finish(err && err.name === "AbortError"
            ? "El agente está tardando demasiado. Inténtalo otra vez."
            : "Sin conexión con el agente. Revisa tu red e inténtalo otra vez.", false);
        }
      })
      .finally(function () {
        if (timer) clearTimeout(timer);
        busy = false;
        clearBtn.disabled = false;
        stopCurrent = null;
        send.disabled = false;
        send.textContent = "Enviar";
        send.removeAttribute("aria-label");
        msgs.removeAttribute("aria-busy");
        panel.querySelectorAll(".pc-ia-chip").forEach(function (c) { c.disabled = false; });
        msgs.scrollTop = msgs.scrollHeight;
      });
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (busy) { if (stopCurrent) stopCurrent(); return; }
    var q = input.value.trim();
    if (!q) return;
    input.value = "";
    updateCount();
    ask(q);
  });
})();
