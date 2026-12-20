/* Pelota Caliente · identidad visual del Modo Carrera.
   Cartas con cara, escudo del club y equipacion dibujada por codigo.
   - Caras: solo foto libre verificable de Wikimedia Commons (entidad
     unica de Wikidata con ocupacion futbolista e imagen P18, licencia
     CC BY / CC BY-SA / CC0 / dominio publico) o foto ya autorizada del
     catalogo. Si no se verifica, iniciales + equipacion: nunca la cara
     de otra persona ni imagen rota.
   - Escudo: el logo_url que la web ya muestra en Equipos/portada; si
     falta o falla, escudo propio con iniciales y colores del club.
   - Equipacion: SVG propio con colores/patron genericos del club.
     Sin marcas, sin copiar el diseno oficial exacto ni assets de
     ningun juego. La visitante es una variante propia derivada. */
(function (global) {
  "use strict";

  function pcEscapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function pcNormName(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }
  function pcInitials(name) {
    return String(name || "PC").split(/\s+/).filter(Boolean).slice(0, 2)
      .map(function (part) { return part[0] || ""; }).join("").toUpperCase() || "PC";
  }
  function pcClubName(club) {
    return (club && (club.club_name || club.name || club.short_name)) || "Tu club";
  }

  /* Colores genericos conocidos (hechos, no disenos): [patron de nombre,
     principal, secundario, patron de camiseta]. El orden importa: lo
     especifico antes que lo generico. */
  var PC_KIT_KNOWN = [
    [/real madrid/, "#f7f5ee", "#c9a227", "solid"],
    [/barcelona|barca/, "#a50044", "#004d98", "stripes"],
    [/atletico.*madrid|atletico madrid/, "#cb3524", "#f5f5f5", "stripes"],
    [/athletic/, "#e1251b", "#f5f5f5", "stripes"],
    [/real sociedad/, "#0067b1", "#f5f5f5", "stripes"],
    [/real betis|betis/, "#00954c", "#f5f5f5", "stripes"],
    [/sevilla/, "#f5f5f5", "#d80027", "solid"],
    [/valencia/, "#f5f5f5", "#1a1a1a", "solid"],
    [/villarreal/, "#ffe667", "#005187", "solid"],
    [/celta/, "#8ac3ee", "#f5f5f5", "solid"],
    [/osasuna/, "#d21034", "#0a1e46", "solid"],
    [/mallorca/, "#e20613", "#1a1a1a", "solid"],
    [/girona/, "#cd2534", "#f5f5f5", "stripes"],
    [/getafe/, "#005999", "#f5f5f5", "solid"],
    [/rayo/, "#f5f5f5", "#e1251b", "sash"],
    [/espanyol/, "#007fc8", "#f5f5f5", "stripes"],
    [/alaves/, "#0761af", "#f5f5f5", "stripes"],
    [/las palmas/, "#ffe500", "#0057a8", "solid"],
    [/leganes/, "#0057a8", "#f5f5f5", "stripes"],
    [/valladolid/, "#7b2d8b", "#f5f5f5", "stripes"],
    [/elche/, "#f5f5f5", "#007a3d", "band"],
    [/oviedo/, "#0057a8", "#f5f5f5", "solid"],
    [/levante/, "#0057a8", "#a50044", "halves"],
    [/cadiz/, "#ffe500", "#0057a8", "solid"],
    [/granada/, "#d21034", "#f5f5f5", "hoops"],
    [/almeria/, "#e1251b", "#f5f5f5", "stripes"],
    [/eibar/, "#a6192e", "#0057a8", "stripes"],
    [/sporting/, "#e1251b", "#f5f5f5", "stripes"],
    [/racing/, "#007a3d", "#f5f5f5", "solid"],
    [/zaragoza/, "#f5f5f5", "#0057a8", "solid"],
    [/malaga/, "#009fe3", "#f5f5f5", "stripes"],
    [/deportivo/, "#0057a8", "#f5f5f5", "stripes"],
    [/albacete/, "#f5f5f5", "#1a1a1a", "solid"],
    [/burgos/, "#f5f5f5", "#1a1a1a", "solid"],
    [/cordoba/, "#007a3d", "#f5f5f5", "stripes"],
    [/huesca/, "#0057a8", "#a50044", "halves"],
    [/tenerife/, "#f5f5f5", "#0057a8", "solid"],
    [/mirandes/, "#d21034", "#1a1a1a", "solid"],
    [/ceuta/, "#f5f5f5", "#1a1a1a", "solid"],
    [/arsenal/, "#ef0107", "#f5f5f5", "sleeves"],
    [/chelsea/, "#034694", "#f5f5f5", "solid"],
    [/liverpool/, "#c8102e", "#f5f5f5", "solid"],
    [/manchester city|man city/, "#6cabdd", "#f5f5f5", "solid"],
    [/manchester united|man united/, "#da291c", "#1a1a1a", "solid"],
    [/tottenham|spurs/, "#f5f5f5", "#132257", "solid"],
    [/newcastle/, "#1a1a1a", "#f5f5f5", "stripes"],
    [/aston villa/, "#670e36", "#95bfe5", "sleeves"],
    [/west ham/, "#7a263a", "#1bb1e7", "sleeves"],
    [/everton/, "#003399", "#f5f5f5", "solid"],
    [/leeds/, "#f5f5f5", "#ffcd00", "solid"],
    [/brighton/, "#0057b8", "#f5f5f5", "stripes"],
    [/wolves|wolverhampton/, "#fdb913", "#1a1a1a", "solid"],
    [/fulham/, "#f5f5f5", "#1a1a1a", "solid"],
    [/brentford/, "#e30613", "#f5f5f5", "stripes"],
    [/crystal palace/, "#1b458f", "#c4122e", "halves"],
    [/nottingham|forest/, "#dd0000", "#f5f5f5", "solid"],
    [/bournemouth/, "#da291c", "#1a1a1a", "stripes"],
    [/sunderland/, "#eb172b", "#f5f5f5", "stripes"],
    [/leicester/, "#003090", "#f5f5f5", "solid"],
    [/southampton/, "#d71920", "#f5f5f5", "stripes"],
    [/bayern/, "#dc052d", "#f5f5f5", "solid"],
    [/dortmund/, "#fde100", "#1a1a1a", "solid"],
    [/leverkusen/, "#e32221", "#1a1a1a", "solid"],
    [/leipzig/, "#f5f5f5", "#dd001f", "solid"],
    [/paris|psg/, "#004170", "#da291c", "band"],
    [/marseille|marsella/, "#f5f5f5", "#2faee0", "solid"],
    [/monaco/, "#e63312", "#f5f5f5", "sash"],
    [/inter/, "#0068a8", "#1a1a1a", "stripes"],
    [/milan/, "#fb090b", "#1a1a1a", "stripes"],
    [/juventus/, "#1a1a1a", "#f5f5f5", "stripes"],
    [/napoli|napoles/, "#12a0d7", "#f5f5f5", "solid"],
    [/roma/, "#8e1f2f", "#f0bc42", "solid"],
    [/lazio/, "#87d8f7", "#f5f5f5", "solid"],
    [/atalanta/, "#1e71b8", "#1a1a1a", "stripes"],
    [/ajax/, "#d2122e", "#f5f5f5", "band"],
    [/psv/, "#ed1c24", "#f5f5f5", "stripes"],
    [/porto/, "#003da5", "#f5f5f5", "stripes"],
    [/benfica/, "#e30613", "#f5f5f5", "solid"],
    [/sporting cp|sporting lisbon/, "#008057", "#f5f5f5", "hoops"],
    [/celtic/, "#018749", "#f5f5f5", "hoops"],
    [/rangers/, "#1b458f", "#f5f5f5", "solid"],
    [/galatasaray/, "#a90432", "#fdb912", "halves"],
    [/fenerbahce/, "#ffed00", "#002d72", "stripes"]
  ];
  var PC_KIT_PALETTES = [
    ["#c8102e", "#f5f5f5", "stripes"], ["#0057a8", "#f5f5f5", "solid"],
    ["#007a3d", "#ffda8b", "sash"], ["#132257", "#6cabdd", "halves"],
    ["#7b2d8b", "#f5f5f5", "solid"], ["#e87722", "#1a1a1a", "band"],
    ["#0e7c7b", "#f5f5f5", "stripes"], ["#8e1f2f", "#f0bc42", "solid"],
    ["#1a1a1a", "#ffda8b", "stripes"], ["#a50044", "#f5f5f5", "hoops"]
  ];

  function pcKitColors(club) {
    var name = pcNormName(pcClubName(club));
    for (var i = 0; i < PC_KIT_KNOWN.length; i++) {
      if (PC_KIT_KNOWN[i][0].test(name)) {
        return { primary: PC_KIT_KNOWN[i][1], secondary: PC_KIT_KNOWN[i][2], pattern: PC_KIT_KNOWN[i][3], known: true };
      }
    }
    var hash = 0;
    for (var j = 0; j < name.length; j++) hash = (hash * 31 + name.charCodeAt(j)) >>> 0;
    var pick = PC_KIT_PALETTES[hash % PC_KIT_PALETTES.length];
    return { primary: pick[0], secondary: pick[1], pattern: pick[2], known: false };
  }
  function pcIsLight(hex) {
    var n = parseInt(String(hex).replace("#", ""), 16);
    if (!Number.isFinite(n)) return false;
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 165;
  }

  var pcKitSeq = 0;
  function pcKitSvg(club, variant) {
    var colors = pcKitColors(club);
    var primary = colors.primary, secondary = colors.secondary, pattern = colors.pattern;
    if (variant === "away") {
      /* Variante propia derivada: colores invertidos, sin copiar la
         segunda equipacion oficial de ningun club. */
      var swap = primary; primary = secondary; secondary = swap;
      if (pattern === "sleeves") pattern = "solid";
    }
    var id = "pckit" + (++pcKitSeq);
    var shirt = "M35 16 L19 25 L9 47 L27 55 L27 88 L73 88 L73 55 L91 47 L81 25 L65 16 Q50 29 35 16 Z";
    var overlay = "";
    if (pattern === "stripes") {
      overlay = [27, 45, 63].map(function (x) {
        return '<rect x="' + x + '" y="10" width="9" height="82" fill="' + secondary + '"/>';
      }).join("");
    } else if (pattern === "hoops") {
      overlay = [34, 52, 70].map(function (y) {
        return '<rect x="8" y="' + y + '" width="84" height="9" fill="' + secondary + '"/>';
      }).join("");
    } else if (pattern === "sash") {
      overlay = '<polygon points="27,88 73,30 73,48 42,88" fill="' + secondary + '"/>';
    } else if (pattern === "halves") {
      overlay = '<rect x="50" y="10" width="42" height="82" fill="' + secondary + '"/>';
    } else if (pattern === "band") {
      overlay = '<rect x="8" y="42" width="84" height="17" fill="' + secondary + '"/>';
    } else if (pattern === "sleeves") {
      overlay = '<path d="M35 16 L19 25 L9 47 L27 55 L27 30 Z" fill="' + secondary + '"/>' +
        '<path d="M65 16 L81 25 L91 47 L73 55 L73 30 Z" fill="' + secondary + '"/>';
    }
    var ink = pcIsLight(primary) ? "#17202a" : "#ffffff";
    var label = "Equipación " + (variant === "away" ? "visitante" : "local") +
      " de " + pcClubName(club) + " (diseño Pelota Caliente)";
    return '<svg class="pc-kit-svg" viewBox="0 0 100 100" role="img" aria-label="' +
      pcEscapeHtml(label) + '"><title>' + pcEscapeHtml(label) + '</title>' +
      '<defs><clipPath id="' + id + '"><path d="' + shirt + '"/></clipPath></defs>' +
      '<path d="' + shirt + '" fill="' + primary + '"/>' +
      '<g clip-path="url(#' + id + ')">' + overlay +
      '<rect x="27" y="82" width="46" height="6" fill="' + secondary + '" opacity=".85"/></g>' +
      '<path d="' + shirt + '" fill="none" stroke="#00000055" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="M35 16 Q50 29 65 16 L60 25 Q50 33 40 25 Z" fill="' + secondary + '"/>' +
      '<text x="50" y="74" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" font-weight="900" fill="' +
      ink + '" opacity=".9">PC</text></svg>';
  }

  function pcCrestMarkup(club, className) {
    var colors = pcKitColors(club);
    var initials = pcInitials((club && (club.short_name || pcClubName(club))) || "PC");
    var fallback = '<span class="pc-crest-fallback ' + pcEscapeHtml(className || "") +
      '" style="background:linear-gradient(150deg,' + colors.primary + "," + colors.secondary +
      ');color:' + (pcIsLight(colors.primary) ? "#17202a" : "#ffffff") +
      '" aria-hidden="true">' + pcEscapeHtml(initials) + "</span>";
    var logo = club && club.logo_url;
    if (!logo) return fallback;
    return '<img class="pc-crest-img ' + pcEscapeHtml(className || "") + '" src="' +
      pcEscapeHtml(logo) + '" alt="Escudo de ' + pcEscapeHtml(pcClubName(club)) +
      '" loading="lazy" decoding="async" referrerpolicy="no-referrer" ' +
      'onerror="this.style.display=\'none\';this.nextElementSibling.hidden=false">' +
      fallback.replace('class="pc-crest-fallback', 'hidden class="pc-crest-fallback');
  }

  /* Carta de cara: foto (autorizada o libre verificada al hidratar),
     escudo del club arriba y equipacion abajo sin tapar la cara.
     Sin foto verificable quedan iniciales + escudo + equipacion. */
  function pcPlayerFace(player, club, options) {
    options = options || {};
    var name = (player && (player.player_name || player.name)) || "Jugador";
    var origin = player && player.development && player.development.origin;
    var fictional = !player || player.is_user_created || origin === "newgen" || origin === "academy" ||
      (player.development && player.development.retired);
    var photo = player && player.photo_url;
    var inner = "";
    if (photo) {
      inner += '<img class="pc-face-img" src="' + pcEscapeHtml(photo) + '" alt="Fotografía de ' +
        pcEscapeHtml(name) + '" loading="lazy" decoding="async" referrerpolicy="no-referrer" ' +
        'onerror="this.remove()">';
    }
    inner += '<span class="pc-face-fallback" aria-hidden="true">' +
      (options.fallbackHtml || pcEscapeHtml(pcInitials(name))) + "</span>";
    inner += '<span class="pc-crest-mini">' + pcCrestMarkup(club) + "</span>";
    inner += '<span class="pc-kit-mini">' + pcKitSvg(club, options.kitVariant) + "</span>";
    var attrs = "";
    if (!photo && !fictional && pcNormName(name).length >= 3) {
      attrs = ' data-pc-face="' + pcEscapeHtml(name) + '"';
    }
    return '<span class="pc-face ' + pcEscapeHtml(options.className || "") +
      (options.creditVisible ? " pc-credit-visible" : "") + '"' + attrs + ">" + inner + "</span>";
  }

  /* --- Foto libre verificada (Wikimedia Commons via Wikidata) --- */
  var pcFaceMemory = new Map();
  var pcFaceQueue = [];
  var pcFaceTimer = null;
  var pcFaceObserver = null;
  var pcFaceObserved = new Set();
  var pcFaceInFlight = new Map();
  var PC_FACE_NEGATIVE_MS = 30 * 24 * 60 * 60 * 1000;

  function pcFaceCached(name) {
    var key = pcNormName(name);
    if (pcFaceMemory.has(key)) return pcFaceMemory.get(key);
    try {
      var raw = global.localStorage && global.localStorage.getItem("pc-free-face-v1:" + key);
      if (!raw) return undefined;
      var parsed = JSON.parse(raw);
      if (!parsed || (!parsed.url && Date.now() - (parsed.ts || 0) > PC_FACE_NEGATIVE_MS)) return undefined;
      var info = parsed.url ? parsed : null;
      pcFaceMemory.set(key, info);
      return info;
    } catch (e) { return undefined; }
  }
  function pcFaceStore(name, info) {
    var key = pcNormName(name);
    pcFaceMemory.set(key, info || null);
    try {
      if (global.localStorage) {
        global.localStorage.setItem("pc-free-face-v1:" + key,
          JSON.stringify(info ? info : { url: null, ts: Date.now() }));
      }
    } catch (e) { /* sin almacenamiento: la memoria de sesion basta */ }
  }
  function pcApplyFace(el, info) {
    if (!info || !info.url || !el.isConnected) return;
    if (el.querySelector(".pc-face-img")) return;
    var img = document.createElement("img");
    img.className = "pc-face-img";
    img.src = info.url;
    img.alt = "Fotografía libre de " + (el.dataset.pcFace || "jugador");
    img.loading = "lazy";
    img.decoding = "async";
    img.referrerPolicy = "no-referrer";
    img.onerror = function () { img.remove(); };
    el.insertBefore(img, el.firstChild);
    var creditText = [info.credit, info.license, "Wikimedia Commons"].filter(Boolean).join(" · ");
    if (creditText) {
      var credit;
      if (info.page && !el.closest("button")) {
        credit = document.createElement("a");
        credit.href = info.page;
        credit.target = "_blank";
        credit.rel = "noopener noreferrer";
        credit.addEventListener("click", function (event) { event.stopPropagation(); });
      } else {
        credit = document.createElement("span");
      }
      credit.className = "pc-photo-credit";
      credit.textContent = creditText;
      credit.title = "Foto libre: " + creditText;
      el.appendChild(credit);
    }
  }
  function pcQueueFace(el) {
    if (el.dataset.pcFaceDone) return;
    el.dataset.pcFaceDone = "1";
    pcFaceQueue.push(el);
    if (pcFaceTimer) clearTimeout(pcFaceTimer);
    pcFaceTimer = setTimeout(pcFlushFaces, 180);
  }
  function pcHydrateFaces(root) {
    if (typeof document === "undefined") return;
    var scope = root && root.querySelectorAll ? root : document;
    var els = Array.prototype.slice.call(
      scope.querySelectorAll("[data-pc-face]:not([data-pc-face-done])"));
    if (!els.length) return;
    if (!("IntersectionObserver" in global)) { els.forEach(pcQueueFace); return; }
    if (!pcFaceObserver) {
      pcFaceObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            pcFaceObserver.unobserve(entry.target);
            pcFaceObserved.delete(entry.target);
            pcQueueFace(entry.target);
          }
        });
      }, { rootMargin: "240px" });
    }
    /* El partido en vivo repinta cada minuto: soltar los nodos ya
       desconectados para que el observador no acumule caras viejas. */
    pcFaceObserved.forEach(function (el) {
      if (!el.isConnected) { pcFaceObserver.unobserve(el); pcFaceObserved.delete(el); }
    });
    els.forEach(function (el) { pcFaceObserved.add(el); pcFaceObserver.observe(el); });
  }
  function pcFlushFaces() {
    var batch = pcFaceQueue.splice(0, 16);
    if (pcFaceQueue.length) pcFaceTimer = setTimeout(pcFlushFaces, 500);
    var byName = new Map();
    batch.forEach(function (el) {
      var name = el.dataset.pcFace;
      if (!byName.has(name)) byName.set(name, []);
      byName.get(name).push(el);
    });
    var need = [];
    byName.forEach(function (els, name) {
      var cached = pcFaceCached(name);
      if (cached !== undefined) {
        els.forEach(function (el) { pcApplyFace(el, cached); });
      } else if (pcFaceInFlight.has(name)) {
        /* Repintado en vivo con la resolucion aun en curso: esperar a
           la misma promesa, sin repetir la consulta a Wikidata. */
        pcFaceInFlight.get(name).then(function (info) {
          els.forEach(function (el) { pcApplyFace(el, info); });
        });
      } else need.push(name);
    });
    if (!need.length) return;
    var shared = pcResolveFreeFaces(need).catch(function () { return new Map(); });
    need.forEach(function (name) {
      pcFaceInFlight.set(name, shared.then(function (resolved) {
        return resolved.get(name) || null;
      }));
    });
    shared.then(function (resolved) {
      need.forEach(function (name) {
        var info = resolved.get(name) || null;
        pcFaceInFlight.delete(name);
        pcFaceStore(name, info);
        byName.get(name).forEach(function (el) { pcApplyFace(el, info); });
      });
    });
  }
  function pcFetchJson(url) {
    return fetch(url, { headers: { Accept: "application/json" } }).then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    });
  }
  /* Resuelve nombres a foto libre solo si hay UNA entidad exacta de
     futbolista con imagen. Ambiguo o sin licencia libre = sin foto. */
  function pcResolveFreeFaces(names) {
    var searches = new Map();
    var chain = Promise.resolve();
    names.forEach(function (name, index) {
      chain = chain.then(function () {
        if (index % 4 === 3) return new Promise(function (r) { setTimeout(r, 120); });
      }).then(function () {
        var url = "https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&origin=*&language=es&type=item&limit=8&search=" +
          encodeURIComponent(name);
        return pcFetchJson(url).then(function (data) {
          searches.set(name, (data.search || [])
            .filter(function (hit) { return pcNormName(hit.label) === pcNormName(name); })
            .map(function (hit) { return hit.id; }));
        }).catch(function () { searches.set(name, []); });
      });
    });
    return chain.then(function () {
      var ids = [];
      searches.forEach(function (list) {
        list.forEach(function (id) { if (ids.indexOf(id) === -1) ids.push(id); });
      });
      if (!ids.length) return new Map();
      var entities = {};
      var batches = [];
      for (var i = 0; i < ids.length; i += 50) batches.push(ids.slice(i, i + 50));
      return batches.reduce(function (promise, batchIds) {
        return promise.then(function () {
          var url = "https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&origin=*&props=claims&ids=" +
            encodeURIComponent(batchIds.join("|"));
          return pcFetchJson(url).then(function (data) {
            Object.assign(entities, data.entities || {});
          }).catch(function () {});
        });
      }, Promise.resolve()).then(function () {
        var fileByName = new Map();
        searches.forEach(function (list, name) {
          var good = [];
          list.forEach(function (id) {
            var claims = (entities[id] && entities[id].claims) || {};
            var occupations = (claims.P106 || []).map(function (claim) {
              return claim.mainsnak && claim.mainsnak.datavalue &&
                claim.mainsnak.datavalue.value && claim.mainsnak.datavalue.value.id;
            });
            var images = (claims.P18 || []).map(function (claim) {
              return claim.mainsnak && claim.mainsnak.datavalue && claim.mainsnak.datavalue.value;
            }).filter(Boolean);
            if (occupations.indexOf("Q937857") !== -1 && images.length) good.push(images[0]);
          });
          if (good.length === 1) fileByName.set(name, good[0]);
        });
        if (!fileByName.size) return new Map();
        var titles = Array.from(new Set(fileByName.values()))
          .map(function (file) { return "File:" + file; }).join("|");
        var commonsUrl = "https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&prop=imageinfo&iiprop=url%7Cextmetadata&iiurlwidth=420&titles=" +
          encodeURIComponent(titles);
        return pcFetchJson(commonsUrl).then(function (data) {
          var byTitle = {};
          Object.values((data.query && data.query.pages) || {}).forEach(function (page) {
            var info = page.imageinfo && page.imageinfo[0];
            if (!info) return;
            var meta = info.extmetadata || {};
            var license = (meta.LicenseShortName && meta.LicenseShortName.value) || "";
            var thumb = info.thumburl || info.url || "";
            if (!/^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(thumb)) return;
            if (!/cc by|cc0|public domain|pd-/i.test(license)) return;
            var artist = String((meta.Artist && meta.Artist.value) ||
              (meta.Credit && meta.Credit.value) || "Autor no indicado")
              .replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
            byTitle[page.title.replace(/^File:/, "")] = {
              url: thumb, credit: artist, license: license,
              page: info.descriptionurl || null
            };
          });
          var resolved = new Map();
          fileByName.forEach(function (file, name) {
            var info = byTitle[file] || byTitle[file.replace(/_/g, " ")];
            if (info) resolved.set(name, info);
          });
          return resolved;
        }).catch(function () { return new Map(); });
      });
    });
  }

  /* Escudos de partidas ya guardadas: el save nacio sin logo_url, asi
     que se completa en memoria desde el catalogo (el mismo logo que
     Equipos y portada ya muestran). No escribe en la base de datos. */
  function pcEnrichClubCrests(db, clubs, onLateUpdate) {
    if (!db || !clubs || !clubs.length) return Promise.resolve();
    var ids = [];
    clubs.forEach(function (club) {
      if (club && !club.logo_url && club.source_club_id && ids.indexOf(club.source_club_id) === -1) {
        ids.push(club.source_club_id);
      }
    });
    if (!ids.length) return Promise.resolve();
    var work = (async function () {
      for (var i = 0; i < ids.length; i += 80) {
        var result = await db.from("career_clubs").select("id,logo_url")
          .in("id", ids.slice(i, i + 80));
        if (result.error) return;
        var byId = {};
        (result.data || []).forEach(function (row) { if (row.logo_url) byId[row.id] = row.logo_url; });
        clubs.forEach(function (club) {
          if (club && !club.logo_url && byId[club.source_club_id]) {
            club.logo_url = byId[club.source_club_id];
          }
        });
      }
    })().catch(function () {});
    var capped = Promise.race([
      work,
      new Promise(function (resolve) { setTimeout(resolve, 2800); })
    ]);
    work.then(function () {
      if (onLateUpdate) { try { onLateUpdate(); } catch (e) {} }
    });
    return capped;
  }

  var api = {
    pcNormName: pcNormName,
    pcInitials: pcInitials,
    pcKitColors: pcKitColors,
    pcKitSvg: pcKitSvg,
    pcCrestMarkup: pcCrestMarkup,
    pcPlayerFace: pcPlayerFace,
    pcHydrateFaces: pcHydrateFaces,
    pcResolveFreeFaces: pcResolveFreeFaces,
    pcEnrichClubCrests: pcEnrichClubCrests
  };
  Object.keys(api).forEach(function (key) { global[key] = api[key]; });
  global.PCCarreraIdentidad = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
