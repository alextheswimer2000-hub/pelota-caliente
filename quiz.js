/* Quiz de fútbol Pelota Caliente: 10 preguntas por partida de un banco
   verificado, 20 s por pregunta, racha y récord personal en el dispositivo.
   No otorga puntos de comunidad desde el cliente (eso lo decide el servidor
   en sus flujos); la identidad compartida la pinta cuenta.js con el username. */
(() => {
  const PREGUNTAS = [
    { q: "¿Qué selección ganó el Mundial de 2010 en Sudáfrica?", o: ["España", "Países Bajos", "Alemania", "Brasil"], a: 0, e: "España ganó 1-0 a Países Bajos con gol de Iniesta en la prórroga." },
    { q: "¿Cuántos Mundiales ha ganado Brasil?", o: ["3", "4", "5", "6"], a: 2, e: "Brasil suma cinco estrellas: 1958, 1962, 1970, 1994 y 2002." },
    { q: "¿Quién marcó el gol de la final del Mundial 2010?", o: ["David Villa", "Andrés Iniesta", "Fernando Torres", "Xavi Hernández"], a: 1, e: "Iniesta marcó en el minuto 116." },
    { q: "¿Qué club tiene más Copas de Europa / Champions League?", o: ["AC Milan", "Liverpool", "Real Madrid", "Bayern Múnich"], a: 2, e: "El Real Madrid es el club con más títulos de la competición." },
    { q: "¿En qué año ganó España su primera Eurocopa?", o: ["1964", "1984", "2008", "2012"], a: 0, e: "España ganó la Eurocopa de 1964 ante la URSS." },
    { q: "¿Quién es el máximo goleador histórico de los Mundiales?", o: ["Ronaldo Nazário", "Miroslav Klose", "Pelé", "Gerd Müller"], a: 1, e: "Klose marcó 16 goles en Mundiales." },
    { q: "¿Cuántos jugadores de un equipo hay en el campo en fútbol 11?", o: ["9", "10", "11", "12"], a: 2, e: "Once, incluido el portero." },
    { q: "¿Qué selección ganó el Mundial de 2022 en Catar?", o: ["Francia", "Argentina", "Croacia", "Marruecos"], a: 1, e: "Argentina ganó la final a Francia en los penaltis." },
    { q: "¿Quién ganó el primer Balón de Oro, en 1956?", o: ["Alfredo Di Stéfano", "Stanley Matthews", "Raymond Kopa", "Pelé"], a: 1, e: "Stanley Matthews, con 41 años." },
    { q: "¿Qué club ganó la primera Copa de Europa, en 1956?", o: ["Stade de Reims", "Real Madrid", "AC Milan", "Benfica"], a: 1, e: "El Real Madrid ganó 4-3 al Stade de Reims en París." },
    { q: "¿Cuánto dura un partido reglamentario sin prórroga?", o: ["80 minutos", "90 minutos", "100 minutos", "60 minutos"], a: 1, e: "Dos tiempos de 45 minutos." },
    { q: "¿Qué selección es conocida como la Azzurra?", o: ["Francia", "Italia", "Uruguay", "Grecia"], a: 1, e: "Italia, por el azul de su camiseta." },
    { q: "¿Quién marcó 5 goles en 8 minutos y 59 segundos saliendo del banquillo en 2015?", o: ["Thomas Müller", "Robert Lewandowski", "Mario Götze", "Pierre-Emerick Aubameyang"], a: 1, e: "Lewandowski, con el Bayern ante el Wolfsburgo." },
    { q: "¿En qué ciudad está el estadio de Wembley?", o: ["Mánchester", "Liverpool", "Londres", "Glasgow"], a: 2, e: "Wembley está en Londres." },
    { q: "¿Qué país ganó el primer Mundial, en 1930?", o: ["Argentina", "Brasil", "Uruguay", "Italia"], a: 2, e: "Uruguay ganó el Mundial que organizó en 1930." },
    { q: "¿Cómo se llama la competición europea de clubes creada en 1955 como Copa de Europa?", o: ["Liga Europa", "Champions League", "Recopa", "Conference League"], a: 1, e: "Hoy es la UEFA Champions League." }
  ];
  const $ = (id) => document.getElementById(id);
  let partida = [], i = 0, puntos = 0, aciertos = 0, racha = 0, timer = null, queda = 20, bloqueado = false;
  const record = () => { try { return Number(localStorage.getItem("pc-quiz-record") || 0); } catch (e) { return 0; } };
  function mezclar(x) { const a = [...x]; for (let n = a.length - 1; n > 0; n--) { const j = Math.floor(Math.random() * (n + 1)); [a[n], a[j]] = [a[j], a[n]]; } return a; }
  function pintarHud() {
    $("hudPregunta").textContent = "Pregunta " + Math.min(i + 1, partida.length) + "/" + partida.length;
    $("hudPuntos").textContent = puntos + " pts";
    $("hudRacha").textContent = "🔥 Racha " + racha;
    $("hudTiempo").textContent = "⏱ " + queda + "s";
    $("barra").style.width = Math.max(0, queda / 20 * 100) + "%";
  }
  function empezar() {
    partida = mezclar(PREGUNTAS).slice(0, 10); i = 0; puntos = 0; aciertos = 0; racha = 0;
    $("inicio").hidden = true; $("final").hidden = true; $("juego").hidden = false;
    pregunta();
  }
  function pregunta() {
    bloqueado = false; queda = 20;
    const p = partida[i];
    $("pregunta").textContent = p.q; $("feedback").textContent = "";
    const caja = $("opciones"); caja.innerHTML = "";
    mezclar(p.o.map((t, n) => ({ t, ok: n === p.a }))).forEach((op) => {
      const b = document.createElement("button"); b.type = "button"; b.className = "opt"; b.textContent = op.t;
      b.addEventListener("click", () => responder(b, op.ok, p)); caja.appendChild(b);
    });
    pintarHud(); clearInterval(timer);
    timer = setInterval(() => { queda--; pintarHud(); if (queda <= 0) responder(null, false, p); }, 1000);
  }
  function responder(btn, ok, p) {
    if (bloqueado) return; bloqueado = true; clearInterval(timer);
    document.querySelectorAll(".opt").forEach((b) => { b.disabled = true; if (b.textContent === p.o[p.a]) b.classList.add("ok"); });
    if (ok) { aciertos++; racha++; const suma = 100 + queda * 5 + Math.max(0, racha - 1) * 20; puntos += suma; $("feedback").textContent = "✅ ¡Correcto! +" + suma + " pts. " + p.e; }
    else { racha = 0; if (btn) btn.classList.add("bad"); $("feedback").textContent = (btn ? "❌ No. " : "⏰ ¡Tiempo! ") + p.e; }
    pintarHud();
    setTimeout(() => { i++; if (i >= partida.length) terminar(); else pregunta(); }, 2100);
  }
  function terminar() {
    $("juego").hidden = true; $("final").hidden = false;
    const antes = record(); const nuevo = puntos > antes;
    if (nuevo) { try { localStorage.setItem("pc-quiz-record", String(puntos)); } catch (e) {} }
    $("finalPuntos").textContent = puntos;
    $("finalTexto").textContent = "Has acertado " + aciertos + " de " + partida.length + (nuevo ? ". ¡Nuevo récord personal! 🏆" : ". Tu récord es " + Math.max(antes, puntos) + " pts.");
  }
  $("empezar").addEventListener("click", empezar);
  $("otra").addEventListener("click", empezar);
  const r = record(); if (r) $("recordInicio").textContent = "Tu récord personal: " + r + " pts";
  window.__pcQuizPreguntas = PREGUNTAS.length;
})();
