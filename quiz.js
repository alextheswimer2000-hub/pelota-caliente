/* Quiz Pelota Caliente, dos modos con dificultad progresiva:
   1) Preguntas  2) ¿Quién es? (escudos de su trayectoria).
   Nivel 1 Fácil -> 2 Media -> 3 Difícil -> 4 Experto: acertar sube de
   nivel, el primer fallo mantiene y el segundo seguido baja uno (sin
   frustrar). Puntos por nivel + rapidez + racha. Récord por modo en el
   dispositivo; no otorga puntos de comunidad desde el cliente. */
(() => {
  const NIVELES = ["", "Fácil", "Media", "Difícil", "Experto"];
  const BASE = [0, 100, 150, 220, 320], TIEMPO = [0, 20, 18, 16, 14];
  // n = nivel 1..4
  const PREGUNTAS = [
    { n:1,q:"¿Cuántos jugadores de un equipo hay en el campo en fútbol 11?",o:["9","10","11","12"],a:2,e:"Once, incluido el portero." },
    { n:1,q:"¿Cuánto dura un partido reglamentario sin prórroga?",o:["80 minutos","90 minutos","100 minutos","60 minutos"],a:1,e:"Dos tiempos de 45 minutos." },
    { n:1,q:"¿Qué selección ganó el Mundial de 2010 en Sudáfrica?",o:["España","Países Bajos","Alemania","Brasil"],a:0,e:"España ganó 1-0 a Países Bajos con gol de Iniesta en la prórroga." },
    { n:1,q:"¿Qué selección ganó el Mundial de 2022 en Catar?",o:["Francia","Argentina","Croacia","Marruecos"],a:1,e:"Argentina ganó la final a Francia en los penaltis." },
    { n:1,q:"¿En qué ciudad está el estadio de Wembley?",o:["Mánchester","Liverpool","Londres","Glasgow"],a:2,e:"Wembley está en Londres." },
    { n:1,q:"¿Qué selección es conocida como la Azzurra?",o:["Francia","Italia","Uruguay","Grecia"],a:1,e:"Italia, por el azul de su camiseta." },
    { n:1,q:"¿Cómo se llama hoy la antigua Copa de Europa de clubes?",o:["Liga Europa","Champions League","Recopa","Conference League"],a:1,e:"Hoy es la UEFA Champions League." },
    { n:1,q:"¿Cuántos Mundiales ha ganado Brasil?",o:["3","4","5","6"],a:2,e:"Cinco: 1958, 1962, 1970, 1994 y 2002." },
    { n:2,q:"¿Quién marcó el gol de la final del Mundial 2010?",o:["David Villa","Andrés Iniesta","Fernando Torres","Xavi Hernández"],a:1,e:"Iniesta marcó en el minuto 116." },
    { n:2,q:"¿Qué club tiene más Copas de Europa / Champions League?",o:["AC Milan","Liverpool","Real Madrid","Bayern Múnich"],a:2,e:"El Real Madrid es el club con más títulos de la competición." },
    { n:2,q:"¿En qué año ganó España su primera Eurocopa?",o:["1964","1984","2008","2012"],a:0,e:"España ganó la Eurocopa de 1964 ante la URSS." },
    { n:2,q:"¿Qué país ganó el primer Mundial, en 1930?",o:["Argentina","Brasil","Uruguay","Italia"],a:2,e:"Uruguay ganó el Mundial que organizó en 1930." },
    { n:2,q:"¿Quién es el máximo goleador histórico de la Champions League?",o:["Lionel Messi","Cristiano Ronaldo","Robert Lewandowski","Karim Benzema"],a:1,e:"Cristiano Ronaldo lidera la tabla histórica de la Champions." },
    { n:2,q:"¿Qué club ha ganado más Copas del Rey?",o:["Real Madrid","Athletic Club","FC Barcelona","Atlético de Madrid"],a:2,e:"El Barça es el club con más Copas del Rey." },
    { n:2,q:"¿Quién ha ganado más Balones de Oro?",o:["Cristiano Ronaldo","Lionel Messi","Michel Platini","Johan Cruyff"],a:1,e:"Messi suma ocho Balones de Oro." },
    { n:2,q:"¿Qué selección ganó la Eurocopa 2024?",o:["Inglaterra","Francia","España","Alemania"],a:2,e:"España ganó 2-1 a Inglaterra en la final de Berlín." },
    { n:3,q:"¿Quién es el máximo goleador histórico de los Mundiales?",o:["Ronaldo Nazário","Miroslav Klose","Pelé","Gerd Müller"],a:1,e:"Klose marcó 16 goles en Mundiales." },
    { n:3,q:"¿Quién ganó el primer Balón de Oro, en 1956?",o:["Alfredo Di Stéfano","Stanley Matthews","Raymond Kopa","Pelé"],a:1,e:"Stanley Matthews, con 41 años." },
    { n:3,q:"¿Qué club ganó la primera Copa de Europa, en 1956?",o:["Stade de Reims","Real Madrid","AC Milan","Benfica"],a:1,e:"El Real Madrid ganó 4-3 al Stade de Reims en París." },
    { n:3,q:"¿Quién marcó 5 goles en 8 minutos y 59 segundos saliendo del banquillo en 2015?",o:["Thomas Müller","Robert Lewandowski","Mario Götze","Pierre-Emerick Aubameyang"],a:1,e:"Lewandowski, con el Bayern ante el Wolfsburgo." },
    { n:3,q:"¿Qué selección ganó el Mundial de 1954, el «Milagro de Berna»?",o:["Hungría","Alemania Occidental","Brasil","Austria"],a:1,e:"Alemania Occidental remontó 3-2 a la Hungría favorita." },
    { n:3,q:"¿Quién marcó el gol más rápido de la historia de los Mundiales?",o:["Hakan Şükür","Clint Dempsey","Bryan Robson","Ernst Lehner"],a:0,e:"Şükür marcó a los 11 segundos ante Corea del Sur en 2002." },
    { n:3,q:"¿Qué club ganó la primera Premier League, en 1992-93?",o:["Arsenal","Liverpool","Manchester United","Leeds United"],a:2,e:"El Manchester United ganó la primera edición." },
    { n:3,q:"¿Quién es el jugador con más partidos en la historia de los Mundiales?",o:["Lothar Matthäus","Lionel Messi","Paolo Maldini","Rafael Márquez"],a:1,e:"Messi suma 26 partidos mundialistas." },
    { n:4,q:"¿Quién marcó el primer gol de la historia de los Mundiales, en 1930?",o:["Lucien Laurent","Guillermo Stábile","Pedro Cea","Bert Patenaude"],a:0,e:"Lucien Laurent, de Francia, ante México." },
    { n:4,q:"¿Quién es el goleador más veterano en un Mundial?",o:["Roger Milla","Pelé","Cristiano Ronaldo","Gunnar Nordahl"],a:0,e:"Roger Milla marcó con 42 años en 1994." },
    { n:4,q:"¿Qué selección ganó la primera Eurocopa, en 1960?",o:["Yugoslavia","URSS","Checoslovaquia","Francia"],a:1,e:"La URSS ganó 2-1 a Yugoslavia en la prórroga." },
    { n:4,q:"¿Qué portero jugó la final de la FA Cup 1956 con un hueso del cuello roto?",o:["Gordon Banks","Bert Trautmann","Peter Shilton","Lev Yashin"],a:1,e:"Bert Trautmann, del Manchester City." },
    { n:4,q:"¿Quién marcó 13 goles en un solo Mundial, en 1958?",o:["Pelé","Just Fontaine","Sándor Kocsis","Gerd Müller"],a:1,e:"Just Fontaine, con Francia en Suecia 1958." },
    { n:4,q:"¿Qué club ganó la primera Copa de la UEFA, en 1972?",o:["Wolverhampton","Tottenham Hotspur","Liverpool","Feyenoord"],a:1,e:"El Tottenham ganó la final inglesa ante el Wolverhampton." },
    { n:4,q:"¿Quién fue el primer jugador en ganar el Mundial tres veces?",o:["Pelé","Cafú","Franz Beckenbauer","Ronaldo Nazário"],a:0,e:"Pelé: 1958, 1962 y 1970." },
    { n:4,q:"¿En qué año se jugó el primer partido internacional de la historia?",o:["1863","1872","1888","1904"],a:1,e:"Escocia-Inglaterra, 0-0 en Glasgow en 1872." }
  ];
  // Escudos: id de crests.football-data.org (ya usado en la web) o null ->
  // fallback con iniciales, nunca imagen rota. Trayectorias en orden.
  const C = (nombre, id) => ({ nombre, id: id || null });
  const JUGADORES = [
    { n:1,j:"Lionel Messi",o:["Cristiano Ronaldo","Lionel Messi","Neymar","Luis Suárez"],a:1,t:[C("FC Barcelona",81),C("PSG",524),C("Inter Miami")],e:"Barça, PSG e Inter Miami: Messi." },
    { n:1,j:"Cristiano Ronaldo",o:["Cristiano Ronaldo","Karim Benzema","Gareth Bale","Kylian Mbappé"],a:0,t:[C("Sporting CP"),C("Manchester United",66),C("Real Madrid",86),C("Juventus",109),C("Manchester United",66),C("Al-Nassr")],e:"Sporting, United, Real Madrid, Juventus, United y Al-Nassr: Cristiano." },
    { n:1,j:"Kylian Mbappé",o:["Erling Haaland","Vinícius Júnior","Kylian Mbappé","Jude Bellingham"],a:2,t:[C("AS Monaco"),C("PSG",524),C("Real Madrid",86)],e:"Mónaco, PSG y Real Madrid: Mbappé." },
    { n:1,j:"Robert Lewandowski",o:["Harry Kane","Robert Lewandowski","Thomas Müller","Erling Haaland"],a:1,t:[C("Borussia Dortmund",4),C("Bayern Múnich",5),C("FC Barcelona",81)],e:"Dortmund, Bayern y Barça: Lewandowski." },
    { n:1,j:"Mohamed Salah",o:["Sadio Mané","Mohamed Salah","Kevin De Bruyne","Riyad Mahrez"],a:1,t:[C("Chelsea",61),C("AS Roma",100),C("Liverpool",64)],e:"Chelsea, Roma y Liverpool: Salah." },
    { n:1,j:"Neymar",o:["Neymar","Philippe Coutinho","Vinícius Júnior","Rodrygo"],a:0,t:[C("Santos"),C("FC Barcelona",81),C("PSG",524),C("Al-Hilal")],e:"Santos, Barça, PSG y Al-Hilal: Neymar." },
    { n:2,j:"Antoine Griezmann",o:["Álvaro Morata","Antoine Griezmann","João Félix","Memphis Depay"],a:1,t:[C("Real Sociedad",92),C("Atlético de Madrid",78),C("FC Barcelona",81),C("Atlético de Madrid",78)],e:"Real Sociedad, Atlético, Barça y vuelta al Atlético: Griezmann." },
    { n:2,j:"Gareth Bale",o:["Gareth Bale","Eden Hazard","James Rodríguez","Ángel Di María"],a:0,t:[C("Southampton"),C("Tottenham",73),C("Real Madrid",86),C("Tottenham",73),C("LAFC")],e:"Southampton, Tottenham, Real Madrid, Tottenham y LAFC: Bale." },
    { n:2,j:"Zlatan Ibrahimović",o:["Edinson Cavani","Zlatan Ibrahimović","Mario Balotelli","Samuel Eto'o"],a:1,t:[C("Ajax"),C("Juventus",109),C("Inter",108),C("FC Barcelona",81),C("AC Milan",98),C("PSG",524),C("Manchester United",66),C("AC Milan",98)],e:"Ajax, Juventus, Inter, Barça, Milan, PSG, United y Milan: Ibrahimović." },
    { n:2,j:"Ronaldinho",o:["Kaká","Rivaldo","Ronaldinho","Robinho"],a:2,t:[C("Grêmio"),C("PSG",524),C("FC Barcelona",81),C("AC Milan",98),C("Flamengo"),C("Atlético Mineiro")],e:"Grêmio, PSG, Barça, Milan, Flamengo y Atlético Mineiro: Ronaldinho." },
    { n:2,j:"Xabi Alonso",o:["Xabi Alonso","Sergio Busquets","Toni Kroos","Luka Modrić"],a:0,t:[C("Real Sociedad",92),C("Liverpool",64),C("Real Madrid",86),C("Bayern Múnich",5)],e:"Real Sociedad, Liverpool, Real Madrid y Bayern: Xabi Alonso." },
    { n:2,j:"Eden Hazard",o:["Kevin De Bruyne","Eden Hazard","Willian","Pedro Rodríguez"],a:1,t:[C("Lille"),C("Chelsea",61),C("Real Madrid",86)],e:"Lille, Chelsea y Real Madrid: Hazard." },
    { n:3,j:"Ángel Di María",o:["Ángel Di María","Paulo Dybala","Lautaro Martínez","Gonzalo Higuaín"],a:0,t:[C("Benfica"),C("Real Madrid",86),C("Manchester United",66),C("PSG",524),C("Juventus",109),C("Benfica")],e:"Benfica, Real Madrid, United, PSG, Juventus y Benfica: Di María." },
    { n:3,j:"Philippe Coutinho",o:["Oscar","Philippe Coutinho","Willian","Douglas Costa"],a:1,t:[C("Inter",108),C("RCD Espanyol",80),C("Liverpool",64),C("FC Barcelona",81),C("Bayern Múnich",5),C("Aston Villa",58)],e:"Inter, Espanyol, Liverpool, Barça, Bayern y Aston Villa: Coutinho." },
    { n:3,j:"Alexis Sánchez",o:["Arturo Vidal","Alexis Sánchez","Eduardo Vargas","Charles Aránguiz"],a:1,t:[C("Udinese",115),C("FC Barcelona",81),C("Arsenal",57),C("Manchester United",66),C("Inter",108),C("Olympique Marsella",516),C("Inter",108)],e:"Udinese, Barça, Arsenal, United, Inter, Marsella e Inter: Alexis." },
    { n:3,j:"Radamel Falcao",o:["James Rodríguez","Radamel Falcao","Jackson Martínez","Carlos Bacca"],a:1,t:[C("River Plate"),C("FC Porto"),C("Atlético de Madrid",78),C("AS Monaco"),C("Manchester United",66),C("Chelsea",61),C("Rayo Vallecano",87)],e:"River, Porto, Atlético, Mónaco, United, Chelsea y Rayo: Falcao." },
    { n:3,j:"Thiago Silva",o:["Marquinhos","Thiago Silva","David Luiz","Dante"],a:1,t:[C("Fluminense"),C("AC Milan",98),C("PSG",524),C("Chelsea",61),C("Fluminense")],e:"Fluminense, Milan, PSG, Chelsea y Fluminense: Thiago Silva." },
    { n:3,j:"Arturo Vidal",o:["Arturo Vidal","Gary Medel","Mauricio Isla","Marcelo Díaz"],a:0,t:[C("Colo-Colo"),C("Bayer Leverkusen",3),C("Juventus",109),C("Bayern Múnich",5),C("FC Barcelona",81),C("Inter",108),C("Flamengo")],e:"Colo-Colo, Leverkusen, Juventus, Bayern, Barça, Inter y Flamengo: Vidal." },
    { n:4,j:"Wesley Sneijder",o:["Rafael van der Vaart","Wesley Sneijder","Arjen Robben","Klaas-Jan Huntelaar"],a:1,t:[C("Ajax"),C("Real Madrid",86),C("Inter",108),C("Galatasaray"),C("OGC Nice"),C("Al-Gharafa")],e:"Ajax, Real Madrid, Inter, Galatasaray, Niza y Al-Gharafa: Sneijder." },
    { n:4,j:"Klaas-Jan Huntelaar",o:["Klaas-Jan Huntelaar","Robin van Persie","Dirk Kuyt","Ruud van Nistelrooy"],a:0,t:[C("PSV"),C("Ajax"),C("Real Madrid",86),C("AC Milan",98),C("Schalke 04",6),C("Ajax")],e:"PSV, Ajax, Real Madrid, Milan, Schalke y Ajax: Huntelaar." },
    { n:4,j:"Ricardo Quaresma",o:["Nani","Ricardo Quaresma","Simão Sabrosa","Hélder Postiga"],a:1,t:[C("Sporting CP"),C("FC Barcelona",81),C("FC Porto"),C("Chelsea",61),C("Inter",108),C("Beşiktaş"),C("FC Porto"),C("Beşiktaş")],e:"Sporting, Barça, Porto, Chelsea, Inter, Beşiktaş, Porto y Beşiktaş: Quaresma." },
    { n:4,j:"Robinho",o:["Robinho","Alexandre Pato","Adriano","Júlio Baptista"],a:0,t:[C("Santos"),C("Real Madrid",86),C("Manchester City",65),C("AC Milan",98),C("Guangzhou Evergrande"),C("Atlético Mineiro")],e:"Santos, Real Madrid, City, Milan, Guangzhou y Atlético Mineiro: Robinho." },
    { n:4,j:"Raúl González",o:["Fernando Morientes","Raúl González","Guti","Fernando Torres"],a:1,t:[C("Real Madrid",86),C("Schalke 04",6),C("Al Sadd"),C("New York Cosmos")],e:"Real Madrid, Schalke, Al Sadd y New York Cosmos: Raúl." },
    { n:4,j:"Gianluigi Buffon",o:["Iker Casillas","Gianluigi Buffon","Petr Čech","Manuel Neuer"],a:1,t:[C("Parma",112),C("Juventus",109),C("PSG",524),C("Juventus",109),C("Parma",112)],e:"Parma, Juventus, PSG, Juventus y Parma: Buffon." }
  ];
  const $ = (id) => document.getElementById(id);
  let modo = "preguntas", i = 0, puntos = 0, aciertos = 0, racha = 0, nivel = 1, fallosSeguidos = 0, nivelMax = 1;
  let timer = null, queda = 20, total = 20, bloqueado = false, usados = new Set(), actual = null;
  const TOTAL = 10;
  const record = () => { try { return Number(localStorage.getItem("pc-quiz-record-" + modo) || localStorage.getItem("pc-quiz-record") || 0); } catch (e) { return 0; } };
  function mezclar(x) { const a = [...x]; for (let n = a.length - 1; n > 0; n--) { const j = Math.floor(Math.random() * (n + 1)); [a[n], a[j]] = [a[j], a[n]]; } return a; }
  function banco() { return modo === "escudos" ? JUGADORES : PREGUNTAS; }
  function elegir() {
    const b = banco();
    for (const n of [nivel, nivel + 1, nivel - 1, nivel + 2, nivel - 2, nivel + 3, nivel - 3]) {
      if (n < 1 || n > 4) continue;
      const libres = b.filter((p, idx) => p.n === n && !usados.has(idx));
      if (libres.length) { const p = libres[Math.floor(Math.random() * libres.length)]; usados.add(b.indexOf(p)); return p; }
    }
    return b[0];
  }
  function iniciales(nombre) { return nombre.replace(/^(FC|AC|AS|RC|RCD|OGC|CD)\s+/i, "").split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase(); }
  function pintarEscudos(p) {
    const caja = $("escudos"); caja.innerHTML = ""; caja.hidden = modo !== "escudos";
    if (modo !== "escudos") return;
    p.t.forEach((club, idx) => {
      if (idx) { const f = document.createElement("span"); f.className = "flecha"; f.textContent = "→"; caja.appendChild(f); }
      const d = document.createElement("div"); d.className = "club";
      if (club.id) {
        const img = document.createElement("img");
        img.src = "https://crests.football-data.org/" + club.id + ".png";
        img.alt = "Escudo del " + club.nombre; img.loading = "lazy"; img.decoding = "async"; img.referrerPolicy = "no-referrer";
        img.onerror = () => { const s = document.createElement("span"); s.className = "ini"; s.textContent = iniciales(club.nombre); img.replaceWith(s); };
        d.appendChild(img);
      } else { const s = document.createElement("span"); s.className = "ini"; s.textContent = iniciales(club.nombre); d.appendChild(s); }
      const n = document.createElement("small"); n.textContent = club.nombre; d.appendChild(n);
      caja.appendChild(d);
    });
  }
  function pintarHud() {
    $("hudPregunta").textContent = "Pregunta " + Math.min(i + 1, TOTAL) + "/" + TOTAL;
    $("hudNivel").textContent = "🎚 " + NIVELES[nivel];
    $("hudPuntos").textContent = puntos + " pts";
    $("hudRacha").textContent = "🔥 Racha " + racha;
    $("hudTiempo").textContent = "⏱ " + queda + "s";
    $("barra").style.width = Math.max(0, queda / total * 100) + "%";
  }
  function empezar(m) {
    if (m) modo = m;
    i = 0; puntos = 0; aciertos = 0; racha = 0; nivel = 1; nivelMax = 1; fallosSeguidos = 0; usados = new Set();
    $("inicio").hidden = true; $("final").hidden = true; $("juego").hidden = false;
    pregunta();
  }
  function pregunta() {
    bloqueado = false; actual = elegir(); total = queda = TIEMPO[actual.n];
    $("pregunta").textContent = modo === "escudos" ? "¿Qué jugador ha jugado en estos equipos?" : actual.q;
    $("feedback").textContent = "";
    pintarEscudos(actual);
    const caja = $("opciones"); caja.innerHTML = "";
    mezclar(actual.o.map((t, n) => ({ t, ok: n === actual.a }))).forEach((op) => {
      const b = document.createElement("button"); b.type = "button"; b.className = "opt"; b.textContent = op.t;
      b.addEventListener("click", () => responder(b, op.ok, actual)); caja.appendChild(b);
    });
    pintarHud(); clearInterval(timer);
    timer = setInterval(() => { if (document.hidden) return; queda--; pintarHud(); if (queda <= 0) responder(null, false, actual); }, 1000);
  }
  function responder(btn, ok, p) {
    if (bloqueado) return; bloqueado = true; clearInterval(timer);
    document.querySelectorAll(".opt").forEach((b) => { b.disabled = true; if (b.textContent === p.o[p.a]) b.classList.add("ok"); });
    let nota = "";
    if (ok) {
      aciertos++; racha++; fallosSeguidos = 0;
      const suma = BASE[p.n] + queda * 5 + Math.max(0, racha - 1) * 20; puntos += suma;
      if (nivel < 4) { nivel++; nivelMax = Math.max(nivelMax, nivel); nota = " ⬆ Subes a " + NIVELES[nivel] + "."; }
      $("feedback").textContent = "✅ ¡Correcto! +" + suma + " pts (" + NIVELES[p.n] + "). " + p.e + nota;
    } else {
      racha = 0; fallosSeguidos++;
      if (btn) btn.classList.add("bad");
      if (fallosSeguidos >= 2 && nivel > 1) { nivel--; fallosSeguidos = 0; nota = " ⬇ Bajas a " + NIVELES[nivel] + ", a remontar."; }
      else if (nivel > 1) nota = " Te mantienes en " + NIVELES[nivel] + ".";
      $("feedback").textContent = (btn ? "❌ No. " : "⏰ ¡Tiempo! ") + p.e + nota;
    }
    pintarHud();
    (function avanzar(){ setTimeout(() => { if (document.hidden) { avanzar(); return; } i++; if (i >= TOTAL) terminar(); else pregunta(); }, 2400); })();
  }
  function terminar() {
    $("juego").hidden = true; $("final").hidden = false;
    const antes = record(); const nuevo = puntos > antes;
    if (nuevo) { try { localStorage.setItem("pc-quiz-record-" + modo, String(puntos)); } catch (e) {} }
    $("finalPuntos").textContent = puntos;
    $("finalTexto").textContent = "Has acertado " + aciertos + " de " + TOTAL + " y llegaste a nivel " + NIVELES[nivelMax] + (nuevo ? ". ¡Nuevo récord personal! 🏆" : ". Tu récord es " + Math.max(antes, puntos) + " pts.");
    pintarRecord();
  }
  function pintarRecord() {
    const r1 = (() => { try { return Number(localStorage.getItem("pc-quiz-record-preguntas") || 0); } catch (e) { return 0; } })();
    const r2 = (() => { try { return Number(localStorage.getItem("pc-quiz-record-escudos") || 0); } catch (e) { return 0; } })();
    const partes = [];
    if (r1) partes.push("Preguntas: " + r1 + " pts");
    if (r2) partes.push("Escudos: " + r2 + " pts");
    $("recordInicio").textContent = partes.length ? "Tus récords · " + partes.join(" · ") : "";
  }
  $("empezar").addEventListener("click", () => empezar("preguntas"));
  $("empezarEscudos").addEventListener("click", () => empezar("escudos"));
  $("otra").addEventListener("click", () => empezar());
  $("cambiarModo").addEventListener("click", () => { $("final").hidden = true; $("inicio").hidden = false; });
  pintarRecord();
  window.__pcQuiz = { preguntas: PREGUNTAS.length, jugadores: JUGADORES.length };
})();
