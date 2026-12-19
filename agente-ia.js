/* Pelota Caliente — Agente IA: chat flotante de fútbol con datos del sitio.
   Se carga desde navegacion.js en las páginas principales. La clave de IA
   nunca llega al navegador: todo pasa por la Edge Function agente-ia. */
(function () {
  if (window.__pcAgenteIA) return;
  window.__pcAgenteIA = true;

  var ENDPOINT = "https://dhqyayfjthubyauxfndv.supabase.co/functions/v1/agente-ia";
  var history = [];
  var busy = false;

  var css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = "agente-ia.css";
  document.head.appendChild(css);

  var btn = document.createElement("button");
  btn.className = "pc-ia-btn";
  btn.type = "button";
  btn.setAttribute("aria-label", "Abrir el agente IA de Pelota Caliente");
  btn.setAttribute("aria-expanded", "false");
  btn.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg><span>IA</span>';

  var panel = document.createElement("section");
  panel.className = "pc-ia-panel";
  panel.hidden = true;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Agente IA de Pelota Caliente");
  panel.innerHTML =
    '<header class="pc-ia-head"><div><strong>Agente IA</strong><small>Fútbol con datos de Pelota Caliente</small></div>' +
    '<button type="button" class="pc-ia-close" aria-label="Cerrar el agente IA">×</button></header>' +
    '<div class="pc-ia-msgs" aria-live="polite"></div>' +
    '<div class="pc-ia-chips">' +
    ["¿Qué partidos hay hoy?", "¿Cómo va LaLiga?", "Consejo para mi Fantasy", "Ayúdame con la porra"]
      .map(function (q) { return '<button type="button" class="pc-ia-chip">' + q + "</button>"; }).join("") +
    "</div>" +
    '<form class="pc-ia-form"><input class="pc-ia-input" type="text" maxlength="600" ' +
    'placeholder="Pregunta de fútbol…" aria-label="Tu pregunta para el agente IA" autocomplete="off">' +
    '<button type="submit" class="pc-ia-send">Enviar</button></form>' +
    '<p class="pc-ia-note">La IA puede fallar: contrasta resultados y horarios en Marcadores.</p>';

  document.body.appendChild(btn);
  document.body.appendChild(panel);

  var msgs = panel.querySelector(".pc-ia-msgs");
  var input = panel.querySelector(".pc-ia-input");
  var form = panel.querySelector(".pc-ia-form");
  var send = panel.querySelector(".pc-ia-send");

  function addMsg(text, who) {
    var div = document.createElement("div");
    div.className = "pc-ia-msg pc-ia-" + who;
    div.textContent = text;
    msgs.appendChild(div);
    msgs.scrollTop = msgs.scrollHeight;
    return div;
  }

  addMsg("¡Hola! Soy el agente IA de Pelota Caliente. Pregúntame por partidos, clasificaciones, fichajes, tu Fantasy o la porra.", "bot");

  function toggle(open) {
    panel.hidden = !open;
    btn.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) input.focus({ preventScroll: true });
  }
  btn.addEventListener("click", function () { toggle(panel.hidden); });
  panel.querySelector(".pc-ia-close").addEventListener("click", function () { toggle(false); btn.focus(); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !panel.hidden) { toggle(false); btn.focus(); }
  });
  panel.querySelectorAll(".pc-ia-chip").forEach(function (chip) {
    chip.addEventListener("click", function () { ask(chip.textContent); });
  });

  function ask(question) {
    question = (question || "").trim();
    if (!question || busy) return;
    busy = true;
    send.disabled = true;
    panel.querySelectorAll(".pc-ia-chip").forEach(function (c) { c.disabled = true; });
    addMsg(question, "user");
    var thinking = addMsg("Pensando…", "bot");
    var ctrl = ("AbortController" in window) ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 35000) : null;
    fetch(ENDPOINT, {
      method: "POST",
      signal: ctrl ? ctrl.signal : undefined,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question: question,
        history: history.slice(-6),
        page: location.pathname.split("/").pop() || "index.html",
      }),
    })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        var answer = res.ok && res.d.answer ? res.d.answer
          : (res.d && res.d.error) || "El agente no ha podido responder ahora.";
        thinking.textContent = answer;
        if (res.ok) {
          history.push({ role: "user", content: question }, { role: "assistant", content: answer.slice(0, 600) });
          history = history.slice(-12);
        }
      })
      .catch(function (err) {
        thinking.textContent = err && err.name === "AbortError"
          ? "El agente está tardando demasiado. Inténtalo otra vez."
          : "Sin conexión con el agente. Revisa tu red e inténtalo otra vez.";
      })
      .finally(function () {
        if (timer) clearTimeout(timer);
        busy = false;
        send.disabled = false;
        panel.querySelectorAll(".pc-ia-chip").forEach(function (c) { c.disabled = false; });
        msgs.scrollTop = msgs.scrollHeight;
      });
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var q = input.value;
    input.value = "";
    ask(q);
  });
})();
