/* v155: Modo Carrera tras347: en vertical vuelven tareas y foco al feed del hub SM27-PC (estaban ocultos), colores PC. v154: rendimiento tras #345: noticias.json adelgaza (cache Google 500->200 entradas e historial de alertas 50->25; -45 KB, -11 KB gzip en el JSON que precarga la portada). v153: rendimiento tras #341: marcadores no reconstruye el DOM en cada refresco de directo si marcador/minuto/estado no cambian (firma de render; scroll, foco y escudos se conservan). v152: Modo Carrera SM27-PC tras337: resto de pestanas en tumbado con scroll propio y paneles en dos columnas. v151: Modo Carrera SM27-PC tras333: feed completo izquierda (hero, protagonistas y premios con area propia), campo con lineas, cartas del once con cara/escudo/equipacion legibles, once sticky dentro del hueco visible y rail fino en movil tumbado. v150: rendimiento tras #333: ranking de estadisticas-jugadores por tandas de 30 filas con mostrar mas (antes 100 de golpe, tope 100) y desplegables del comparador cacheados por firma del conjunto; fmt/setStatus definidos (faltaban y la pagina moria al cargar). v149: Modo Carrera disposicion SM27 con colores Pelota Caliente: feed izquierda, once fijo derecha, rail difuminado, inicio compacto en movil tumbado. v148: rendimiento tras #329: mercado Modo Carrera por tandas de 30 tarjetas con mostrar mas (antes todos los candidatos de golpe), content-visibility en sus tarjetas y sin desenfoque en pestanas/barra inferior de Carrera en movil. v147: rendimiento movil tras #326: content-visibility en paneles de competicion y tarjetas de portada fuera de pantalla. v146: rendimiento movil tras #322: mercado Fantasy por tandas de 24 tarjetas con mostrar mas (antes hasta 80 de golpe) y rejilla de equipos por tandas de 60 (antes 180), reset al buscar/filtrar/ordenar/cambiar de liga; content-visibility en tarjetas del mercado, secciones de jugador y clubes de crear-partida. v145: rendimiento movil tras #320: content-visibility en partidos/ranking de porra y tarjetas/filas de estadisticas. v143: rendimiento/PWA tras #315: iconos validos: manifest, apple-touch-icon y precache vuelven al SVG (icon-192/512.png son texto base64, no PNG, y la integracion no puede subir binarios ni workflows; precache -189 KB de texto roto) y content-visibility en paneles de estadisticas-jugadores, equipo y juegos en movil. v142: rendimiento movil tras #309: content-visibility en competiciones del calendario, tarjetas de equipos y tablas de clasificaciones fuera de pantalla. v138: reduce capas con desenfoque de la navegacion de Modo Carrera en movil. v137: elimina el desenfoque de la barra inferior de Fantasy en móvil; conserva la navegación táctil. v125: difiere el escaneo inicial de medios del calendario; v124: difiere los scripts principales de la portada; v123: difiere carga del script del calendario; v122: difiere scripts principales de Basket Arena y Fantasy y anticipa conexiones; v121: reduce desenfoques y sombras costosas en Basket Arena y Fantasy movil; v120: reduce animaciones decorativas continuas en movil; v119: buscadores y filtros optimizados para movil; v118: jerarquia editorial mejorada en portada movil; v117: tarjetas de noticias de portada mas legibles en movil; v116: accesos rápidos de portada en dos columnas legibles; v115: barra inferior de Fantasy vuelve a mostrarse en móvil y reserva espacio; v114: barra de controles de Basket Arena adaptada a móvil; v113: avatares en rankings secundarios de duelos/ELO y temporadas. v112: chat con avatar público derivado del perfil. v111: ranking de Basket Arena y porra con avatar del perfil. v110: juegos/IA/seguridad tras #298 (agente sin inventar aforo/capacidad de estadios, socios ni records historicos; anti-spam de chat tambien contra dominios desnudos .win/.live/.app/.tv y demas TLD de spam). v109: rendimiento tras #298 (integraciones-futuras.js, desactivado y sin slots ni usuarios de su API, ya no se carga en las 19 paginas que lo traian con defer: -7 KB y una peticion/parseo menos por pagina y sin peticion fallida sin red; el archivo queda en el repo para cuando se configure un proveedor. community-rewards.js protegido de la poda: ya no es solo de portada en idle, juegos.html precacheada lo carga con defer y la poda podia expulsarlo y obligar a rebajarlo. Clasificaciones al volver a la pestaña refresca en silencio solo si la ultima carga tiene 60 s o mas, sin flash de Cargando ni 3-5 consultas por vuelta). v108: rendimiento/tests tras #296 (proximos partidos de portada con CSS propio: escudos compactos 28px en vez de heredar .card img a ancho completo 16/9, foto con hueco 16/9 y dimensiones en JS sin salto de layout; noticias.json sin no-store para reutilizar el preload de la primera visita, la frescura la sigue dando el SWR del SW; 13 tests JS con aserciones caducadas al dia sin debilitar cobertura). v107: juegos/IA/seguridad tras #295 (porra sincronizada en servidor cada 4 h y cierre por lista blanca SCHEDULED/TIMED). v106: juegos/IA/seguridad tras #289 (Fantasy mis ligas por RPC sin exponer owner_id/invite_code de la Liga Global; agente sin inventar goles/asistencias de un jugador ni donde juega). v105: rendimiento portada/legales/Carrera: CSS inline de portada a portada-inicio.css (tras portada.css) y portada-extra.css (tras accesibilidad.css, ultimo como los bloques tardios: cabecera/drawer y vista baloncesto ganan igual), scripts inline de portada y Modo Carrera a portada-arranque.js/modo-carrera-arranque.js clasicos en el mismo punto (DOM ya parseado, antes que los defer), CSS de legales compartido en legales.css y contacto/criterios en su CSS, todo verbatim y precacheado/protegido para offline (index 44->28 KB, Carrera 29->26 KB). La 404 conserva su CSS inline a proposito: se sirve en rutas profundas. v104: juegos/IA/seguridad (entrenamiento Carrera sin crecer sin tope en development; agente sin inventar entrenador/tecnico ni campeon actual). v103: rendimiento jugador/crear-partida en CSS/JS cacheables (HTML 30/25 -> 7/5 KB, mismo orden y punto de ejecucion; registro SW sigue inline) y CSS inline de Fantasy al final de fantasy.css (HTML 29 -> 23 KB, cascada intacta). Crear partida ya iba precacheada: entran tambien sus piezas, si no sin red abriria sin estilos ni script. Jugador sigue fuera del precache: la portada lo precarga en idle con sus piezas y la poda las protege. CACHE_NAME salta de v100 a v103 porque v101/v102 solo quedaron en este comentario. v102: Modo Carrera: la fuerza inicial del equipo usa el mismo once resuelto que el editor y el simulador. v101: Modo Carrera: el editor táctico y el simulador resuelven el mismo once guardado, completando huecos de forma coherente. v100: Contratos Modo Carrera: renovación verifica escrituras y revierte salario en la partida correcta. v99: Mercado Modo Carrera: el fichaje confirma jugador y ambos presupuestos con reversión ante errores. v98: Modo Carrera: restaura cada jugador guardado en su posición original aunque haya huecos. v97: Modo Carrera: sugerencia de mejor once clasifica laterales y extremos en su línea natural. v96: Modo Carrera: el planificador distingue Vaciar once de Rellenar mejor once y conserva el estado vacío al guardar. v95: Fantasy y estadísticas de jugadores: navegación móvil en cuadrícula completa, sin carrusel horizontal. v94: portada: pestañas unificadas de baloncesto, acceso desde menú móvil y ajustes de cuenta/Basket Arena; renueva la caché para que clientes existentes descarguen index.html, portada.css, basket-arena.css/js, cuenta.js y equipos.js. v93: rendimiento clasificaciones/equipos/estadisticas/estadisticas-editoriales/salud-fuentes en CSS/JS cacheables (HTML 22/20/17/12/12 -> 9/6/7/6/6 KB, mismo orden y punto de ejecucion; registro SW y skip-link de clasificaciones siguen inline). Las cinco ya iban precacheadas: entran tambien sus piezas, si no sin red abririan sin estilos ni script; el precache apenas crece porque el HTML encoge, y APP_SHELL las protege de la poda. v92: rendimiento porra/juegos/estadisticas-jugadores en CSS/JS cacheables (HTML 32/29/28 -> 8/12/10 KB, mismo orden y punto de ejecucion; identidad temprana y registro SW siguen inline; la ruleta de juegos pasa al final de juegos.css). Las tres ya iban precacheadas: entran tambien sus piezas, si no sin red abririan sin estilos ni script; el precache apenas crece porque el HTML encoge, y APP_SHELL las protege de la poda. v91: rendimiento equipo/marcadores/calendario en CSS/JS cacheables (HTML 65/57/45 -> 11/7/9 KB, mismo orden y punto de ejecucion); marcadores y calendario precacheados ya con sus piezas (antes iban inline en el HTML precacheado: sin precachearlas, sin red abririan sin estilos ni script; el precache total apenas crece porque el HTML encoge) y portada.css/js tambien en precache (desde v90 la portada precacheada dependia de una segunda visita para tener su CSS/JS sin red). Equipo sigue fuera del precache: la portada lo precarga en idle con sus piezas y la poda las protege. v90: rendimiento Basket/Fantasy/portada partidos en CSS/JS cacheables (HTML 183/144/167 -> 25/29/40 KB; piezas protegidas de poda, precache sin crecer). v89: ficha de equipos: plantilla móvil en tarjetas sin scroll horizontal, métricas con etiquetas y cabecera simplificada. v88: juegos/seguridad (Fantasy freno de codigos y de fichajes en servidor, Carrera registro 8+ y snapshot en vivo saneado). v87: rendimiento Modo Carrera partido en archivos cacheables (HTML 510->29 KB; CSS/JS en modo-carrera.css, modo-carrera-hub.css, carrera-musica-entrenamiento.js y modo-carrera.js, enlazados en el mismo orden y punto que los inline: hub compacto, alineacion derecha, cartas y guardados intactos). Las 4 piezas quedan protegidas de la poda como el HTML visitado, para que sin red no abra un Carrera sin estilos ni script; el precache no crece, la primera visita no paga el juego. v86: rendimiento archivos grandes (los juegos monoliticos visitados una vez quedan protegidos de la poda de cache: Modo Carrera 509 KB, Basket 177 KB y Fantasy 140 KB no se vuelven a bajar enteros en movil porque la poda los expulsara, y sin red abren de verdad; la portada como index.html tambien, su clave no es la de "./". El precache no crece: la primera visita no paga los juegos). v85: rendimiento/PWA/movil (contacto, criterios editoriales, salud de fuentes y estadisticas editoriales precacheadas: enlazadas desde pie/portada, sin red y sin visita previa abrian la 404; network-first sirve la copia guardada si la red responde 404/5xx en vez de la pagina de error o el JSON de error, y los datos lentos tampoco devuelven el cuerpo de error habiendo copia). v84: hub Modo Carrera compacto y con color (barra superior fina unica escudo/club/presupuesto/Continuar, feed tareas/proximo partido/bandeja/competiciones/traspasos/instalaciones/foco desde el primer pantallazo, once fijo a la derecha, hero en banda fina, rail difuminado con musica/cerrar al pie; cartas cara/escudo/equipacion intactas). v83: rendimiento/PWA/movil (calendario, clasificaciones, equipo, equipos, estadisticas-jugadores y crear-partida al patron defer+DOMContentLoaded de Basket/Fantasy/Juegos/Porra: Supabase+guarda ya no paran el parser ni retrasan la barra inferior; paginas legales del pie precacheadas, sin red abrian la 404; registro de portada avisa de username reservado y el acceso acepta claves antiguas de 6-7 caracteres, el minimo de 8 solo al crear cuenta). v82: cuentas/juegos/comunidad (registro Fantasy con emailRedirectTo a fantasy.html, reenvio de confirmacion y recuperacion de contrasena en Fantasy y Basket con errores en espanol, Enter para entrar, usernames reservados anti-suplantacion en cliente y servidor, borrador de la porra borrado al cerrar sesion). v81: Modo Carrera identidad completa: escudo y equipacion local/visitante en Continuar, Cargar y partidas guardadas (club de settings.starting_club_id), caras con escudo/equipacion en partido en vivo (broadcast, destacados, cambios, momentos, cronica e informe), cantera, claves del rival, entrenamiento, contratos, estadisticas, despacho y scouting; equipacion en calendario, clasificacion y hub; resolucion de caras deduplicada para el repintado en vivo. v80: contenido/datos (foto del cuerpo del articulo sin og:image, portada/clasificacion/stats fuera de la ingesta, minuto a minuto no reserva cupo, Fabrizio al dia con el record del Barca). v79: rendimiento/juegos (juegos.html y porra.html al patron Basket/Fantasy: Supabase+guarda con defer y arranque en DOMContentLoaded, sin parar el parser ni retrasar la navegacion inferior; identidad temprana guardada para no perder pelota:identidad y ruleta tras la guarda para conectar sin esperar a community-points). v78: Modo Carrera cartas con cara libre verificada de Wikimedia Commons (o iniciales), escudo del club elegido y equipacion propia SVG local/visitante en cabecera, hub, once, Foco, plantilla, planificador, tacticas, mercado, ficha y crear partida (carrera-identidad.js precacheado). v77: contenido/datos (duplicados mismo hecho, ficha Forza y portada SPORT fuera, titular Yahoo en ingles fuera, Romano con resumen propio y estado, Mas baloncesto se rellena). v76: rendimiento/PWA/movil (Chart.js de jugador.html perezoso: sin preload ni descarga hasta acercarse al grafico, y la tabla del historial pinta aunque la libreria tarde o falle; precache de crear-partida.html y estadisticas-jugadores.html, destinos offline de Modo Carrera y de la pestana Estadisticas que sin red abrian la 404; objetivos tactiles de 44px donde la clase de pagina ganaba a la regla generica). v75: juegos/seguridad (Fantasy grants por columna: presupuesto/puntos solo servidor; records Basket sin user_id). v74: frente A (identidad en paralelo, mensajes de cuenta en espanol, buscador sin acentos, portada sin repintar si no cambia). v73: Modo Carrera pantalla de inicio. v72: contador de visitas privado (solo administracion, control en servidor; sin hueco para el resto). v71: marcadores Directo de madrugada (hoy+ayer) y vacio claro. v69: contenido/datos (Mas deportes incluye hockey y boxeo en portada). v67: rendimiento/PWA/movil (equipos.html precacheada: hub de
   busqueda enlazado desde estadisticas, sin red abria la 404;
   equipo/jugador protegidos de la poda porque la portada los
   precarga en idle y son el destino de cada escudo/nombre;
   aviso sin conexion en navegacion.js y 404 honesta sin red).
   v66: tests en verde tras #204 (regresiones 179 restauradas en
   portada/marcadores/calendario/clasificaciones), precache de
   calendario.html (sin red abria la 404 si nunca se habia visitado)
   y calendarios JSON sin no-cache (cache HTTP + ventana fresca SW).
   v65: juegos/IA/comunidad (agente sin inventar cuotas/apuestas, stats individuales, arbitro ni tiempo; chat pinta tu mensaje sin esperar realtime; Fantasy no pierde el guardado pendiente al recargar; Basket no rompe sin localStorage). v64: rendimiento/PWA/movil (cabecera bajo notch iOS, anclas sin tapar por barra inferior, aviso de version sin solapar botones, menu que alterna con cierre en el drawer y actualizacion que no pierde el offline: si el precache nucleo falla habiendo version anterior, la instalacion se aborta y la vieja sigue mandando; activate no borra caches anteriores si la nueva no tiene el nucleo). v63: juegos/IA/comunidad (Basket reintenta resultado, Fantasy reintenta guardado, porra borrador local, Carrera foto al salir, chat reconecta, agente estadio/V-E-D y sin inventar TV/arbitro/lesionados). v62: juegos/IA/seguridad (agente sin inventar goleadores ni
   alineaciones, chat con confirmacion y sin salto de scroll,
   rankings al volver, Fantasy sin recarga por token, Basket
   musica al volver, Carrera pausa al ocultar). v61: precargas en cabecera (noticias.json en portada y la
   libreria Supabase+guard en las 11 paginas que la cargan al final
   del body: la descarga arranca con el HTML, no al llegar el parser
   al <script>), precache sin community-rewards.js (solo la portada
   lo pide, y en idle) ni integraciones-futuras.js (configuracion
   desactivada: sin red no aporta nada) y espera de red en
   navegaciones/datos vivos de 1,5s a 1s antes de servir la copia
   en cache (en 3G la pagina guardada se ve antes; la respuesta de
   red sigue llegando y actualiza la cache). v60: juegos/IA/comunidad (chat borrar propio+Escape, porra ranking
   semana pasada, ruleta tras medianoche, Basket sin repeat, Fantasy
   safe-area lateral, Carrera apaisado de poca altura). v59: precache de porra.html (shortcut del manifest: sin red abria
   la 404), precache y refrescos en segundo plano con prioridad baja
   (no compiten con datos/fotos de la primera pantalla), barra
   inferior sin tapar el pie con safe-area y pila de botones fijos
   de la izquierda sin solaparse (cookies/chat/menu). v58: boton de menu sin solapar el logo en ninguna pagina (reserva
   compartida en navegacion.css, en movil abajo como la portada),
   icono maskable a sangre completa (icon-maskable.svg), precache de
   las pestanas de la barra inferior (clasificaciones/juegos) y sin
   desenfoques caros en movil. v57: juegos/comunidad (Basket teclado+reintentos, Fantasy safe-area,
   Carrera apaisado estrecho, chat sin doble envio). v56: instalador PWA visible (pwa-instalar.js, tarjeta en flujo
   al final del main, sin tapar chat/cookies/barra) y estadisticas.html
   al estandar de la casa (manifest, accesibilidad, SW, precache).
   v55: chat en directo visible en portada (lanzador izquierda sobre
   la barra inferior, panel 100dvh) y debate/porra visible.
   v53: pagina propia de crear partida del Modo Carrera
   (crear-partida.html, solo entrenador/liga/club en apaisado).
   v51: suscripcion por correo, compartir y huecos de publicidad
   (suscripcion-compartir.js precacheado). v50: actualizacion forzada de la PWA. El registro pasa a
   updateViaCache:"none" con registration.update() al cargar en
   todas las paginas (y chequeo al cargar en navegacion.js): la
   comprobacion de sw.js nunca sale de la cache HTTP, asi la app
   instalada deja de quedarse dias en una version vieja (rejilla
   de portada y cabecera incluidas). */
const CACHE_NAME = "pelota-caliente-v155";
/* Precache minimo: solo la portada y lo imprescindible para abrirla sin red.
   El resto de paginas se guarda en cache al visitarlas (navegacion network-first),
   para no descargar juegos enteros en la primera visita desde el movil. */
const APP_SHELL = [
  "./",
  /* Piezas de la portada (v91): sin ellas la portada precacheada
     abria sin estilos ni script tras la primera visita. */
  "./portada.css",
  "./portada-inicio.css",
  "./portada-extra.css",
  "./portada.js",
  "./portada-arranque.js",
  "./404.html",
  /* Marcadores es la segunda pagina de la casa (42 KB): precachearla
     hace que sin red abra marcadores de verdad y no la portada. Los
     juegos siguen fuera a proposito (130-460 KB cada uno). */
  "./marcadores.html",
  "./marcadores.css",
  "./marcadores.js",
  /* Estadisticas es pestaña de la barra inferior: precachearla (13 KB)
     hace que sin red abra de verdad. Juegos/Carrera siguen fuera. */
  "./estadisticas.html",
  "./estadisticas.css",
  "./estadisticas.js",
  /* Pestanas de la barra inferior que faltaban (20+26 KB): sin red
     abrian la portada en vez de su pagina. Carrera sigue fuera
     (460 KB); se guarda al visitarla. */
  "./clasificaciones.html",
  "./clasificaciones.css",
  "./clasificaciones.js",
  "./juegos.html",
  "./juegos.css",
  "./juegos.js",
  /* Porra es shortcut del manifest (27 KB): sin red el acceso directo
     de la app instalada abria la 404 en vez de la porra. */
  "./porra.html",
  "./porra.css",
  "./porra.js",
  /* Calendario (43 KB) es pagina principal enlazada desde portada y
     marcadores: sin precache, sin red y sin visita previa abria la
     404. Los JSON grandes siguen fuera (ventana fresca del SW). */
  "./calendario.html",
  "./calendario.css",
  "./calendario.js",
  /* Equipos (19 KB) es el hub de busqueda enlazado desde
     estadisticas y la cabecera: sin precache, sin red y sin visita
     previa abria la 404. Equipo (61 KB) y jugador (28 KB) no
     entran: la portada los precarga en idle (ver index.html). */
  "./equipos.html",
  "./equipos.css",
  "./equipos.js",
  /* Crear partida (22 KB) es el paso siguiente a la pantalla de
     inicio de Modo Carrera y Estadisticas de jugadores (27 KB) cuelga
     de la pestana Estadisticas precacheada: sin red y sin visita
     previa ambas abrian la 404. Los juegos monoliticos (130-475 KB)
     siguen fuera; se guardan al visitarlos. */
  "./crear-partida.html",
  "./crear-partida.css",
  "./crear-partida.js",
  "./carrera-identidad.js",
  "./estadisticas-jugadores.html",
  "./estadisticas-jugadores.css",
  "./estadisticas-jugadores.js",
  /* Legales del pie de todas las paginas (8+11+8 KB): sin red y sin
     visita previa el aviso legal/privacidad/cookies abrian la 404. */
  "./legales.css",
  "./aviso-legal.html",
  "./politica-privacidad.html",
  "./politica-cookies.html",
  /* Informacion enlazada desde pie y portada (8+8+11+12 KB):
     contacto, criterios, salud de fuentes y estadisticas
     editoriales sin red y sin visita previa abrian la 404,
     igual que las legales antes de la v83. */
  "./contacto.html",
  "./contacto.css",
  "./criterios-editoriales.html",
  "./criterios-editoriales.css",
  "./salud-fuentes.html",
  "./salud-fuentes.css",
  "./salud-fuentes.js",
  "./estadisticas-editoriales.html",
  "./estadisticas-editoriales.css",
  "./estadisticas-editoriales.js",
  "./manifest.json",
  "./icon.svg",
  "./icon-maskable.svg",
  "./cookie-consent.js",
  "./visitas.js",
  "./accesibilidad.css",
  "./navegacion.css",
  "./barra-inferior.css",
  "./navegacion.js",
  "./cuenta.js",
  "./suscripcion-compartir.js",
  "./pwa-instalar.js",
  "./community-points.js",
  "./supabase-guard.js",
  "./agente-ia.js",
  "./agente-ia.css"
];
/* Nucleo offline: sin estas piezas la app instalada no abre sin
   red. Si una actualizacion no consigue precachearlas (red que se
   cae a mitad) y ya habia una version anterior, se aborta la
   instalacion y la anterior sigue controlando: antes se hacia
   skipWaiting igual y activate borraba la cache buena, dejando la
   PWA sin offline hasta la siguiente visita con red. */
const CORE_SHELL = [
  "./",
  "./404.html",
  "./manifest.json",
  "./accesibilidad.css",
  "./navegacion.css",
  "./navegacion.js"
];
/* CDN y fuentes de terceros con URL versionada/inmutable: Supabase JS y
   Chart.js (jsDelivr, cache-control immutable de 1 ano) y los woff2 de
   Google Fonts. Hasta la v39 el SW dejaba pasar todo lo cross-origin:
   en cada visita se dependia solo de la cache HTTP (que el movil puede
   expulsar) y sin red esas librerias no existian aunque la pagina si
   estuviera precacheada. Cache propia, separada de la principal, para
   que la poda de paginas/datos no la toque ni al reves; sobrevive a
   los cambios de version del SW (ver activate). Solo esta lista de
   hosts: la API de Supabase (datos/sesion) NUNCA se cachea.
   Los <script> de CDN van sin crossorigin, asi que su respuesta seria
   opaca (status 0, con relleno de cuota enorme en Chrome): se pide la
   copia CORS (jsDelivr y Google Fonts mandan ACAO:*) y se guarda esa.
   Si la copia CORS falla o no es 200, se repite la peticion original
   tal cual: nunca peor que sin SW. */
const CDN_CACHE = "pelota-caliente-cdn-v1";
const CDN_HOSTS = new Set([
  "cdn.jsdelivr.net",
  "fonts.gstatic.com"
]);
/* El CSS de Google Fonts no es inmutable (cambia segun navegador y
   pesos pedidos): stale-while-revalidate, copia al instante y refresco
   en segundo plano. Los woff2 que referencia si son inmutables. */
const CDN_SWR_HOSTS = new Set(["fonts.googleapis.com"]);
const MAX_CDN_ENTRIES = 48;
let cdnStoresSinceTrim = 0;
async function trimCdnCache() {
  try {
    const cache = await caches.open(CDN_CACHE);
    const keys = await cache.keys();
    let excess = keys.length - MAX_CDN_ENTRIES;
    for (const key of keys) {
      if (excess <= 0) break;
      if (await cache.delete(key)) excess -= 1;
    }
  } catch (error) { /* podar nunca debe romper la respuesta */ }
}
async function fetchAndStoreCdn(request) {
  const response = await fetch(request.url, {
    mode: "cors",
    credentials: "omit"
  });
  if (!response || response.status !== 200) return null;
  try {
    const cache = await caches.open(CDN_CACHE);
    await cache.put(request.url, response.clone());
    cdnStoresSinceTrim += 1;
    if (cdnStoresSinceTrim >= 10) { cdnStoresSinceTrim = 0; trimCdnCache(); }
  } catch (error) { /* sin cache esta vez; la respuesta sigue */ }
  return response;
}
async function cdnResponse(event, request, staleWhileRevalidate) {
  const cache = await caches.open(CDN_CACHE);
  const cached = await cache.match(request.url);
  if (cached && !staleWhileRevalidate) return cached;
  const refresh = fetchAndStoreCdn(request).catch(() => null);
  if (cached) {
    event.waitUntil(refresh);
    return cached;
  }
  const fresh = await refresh;
  if (fresh) return fresh;
  /* La copia CORS no llego (red caida u host sin ACAO): peticion
     original, con su modo y credenciales, como antes de la v40. */
  return fetch(request);
}
/* Imagenes de terceros (fotos de noticias y escudos): hasta la v43 el
   SW las dejaba pasar y cada visita dependia solo de la cache HTTP,
   que el movil expulsa con facilidad. Se cachean SOLO si el host
   responde CORS (copia legible, sin relleno de cuota opaco): se pide
   la copia CORS sin referrer (como ya hacen las fotos de noticias) y
   si el host no da CORS o no devuelve una imagen, se repite la
   peticion original tal cual y ese host se recuerda durante la vida
   del SW para no pagar el intento fallido en cada foto. Cache propia
   con tope, separada de la principal y de la CDN; sobrevive a los
   cambios de version (ver activate). Supabase queda fuera siempre:
   ni API, ni directo, ni contador de visitas se interceptan. */
const IMG_CACHE = "pelota-caliente-img-v1";
const MAX_IMG_ENTRIES = 80;
/* Foto/escudo con mas de 7 dias en cache: se sirve al instante y se
   refresca en segundo plano (un escudo puede cambiar de URL de
   destino sin cambiar la suya). Sin cabecera Date parseable no se
   refresca: no se paga red por una edad que no se puede probar. */
const IMG_FRESH_MS = 7 * 24 * 60 * 60 * 1000;
const noCorsImgHosts = new Set();
let imgStoresSinceTrim = 0;
async function trimImgCache() {
  try {
    const cache = await caches.open(IMG_CACHE);
    const keys = await cache.keys();
    let excess = keys.length - MAX_IMG_ENTRIES;
    for (const key of keys) {
      if (excess <= 0) break;
      if (await cache.delete(key)) excess -= 1;
    }
  } catch (error) { /* podar nunca debe romper la respuesta */ }
}
async function fetchCorsImage(url) {
  try {
    const response = await fetch(url.href, {
      mode: "cors",
      credentials: "omit",
      referrerPolicy: "no-referrer"
    });
    const type = response.headers.get("content-type") || "";
    if (response.status !== 200 || !type.startsWith("image/")) {
      noCorsImgHosts.add(url.hostname);
      return null;
    }
    try {
      const cache = await caches.open(IMG_CACHE);
      await cache.put(url.href, response.clone());
      imgStoresSinceTrim += 1;
      if (imgStoresSinceTrim >= 10) { imgStoresSinceTrim = 0; trimImgCache(); }
    } catch (error) { /* sin cache esta vez; la imagen sigue */ }
    return response;
  } catch (error) {
    noCorsImgHosts.add(url.hostname);
    return null;
  }
}
async function crossOriginImage(event, request, url) {
  const cache = await caches.open(IMG_CACHE);
  const cached = await cache.match(url.href);
  if (cached) {
    const stored = Date.parse(cached.headers.get("date") || "");
    if (Number.isFinite(stored) && Date.now() - stored > IMG_FRESH_MS &&
        !noCorsImgHosts.has(url.hostname)) {
      event.waitUntil(fetchCorsImage(url).catch(() => null));
    }
    return cached;
  }
  if (noCorsImgHosts.has(url.hostname)) return fetch(request);
  const fresh = await fetchCorsImage(url);
  if (fresh) return fresh;
  return fetch(request);
}
const DATA_FILES = new Set([
  "noticias.json",
  "datos_deportivos.json",
  "datos_proximos.json",
  "datos_futbol_espanol.json",
  "datos_clasificaciones.json",
  "datos_marcadores.json",
  "datos_fichajes.json",
  "resumenes_editoriales.json",
  "cola_editorial.json"
]);
const isDataFile = (pathname) => DATA_FILES.has(pathname.split("/").pop());
/* Datos lentos: se sirve la copia en cache al instante y se refresca en
   segundo plano (stale-while-revalidate). Marcadores y proximos partidos
   siguen network-first para no mostrar resultados viejos. */
const STALE_WHILE_REVALIDATE = new Set([
  "noticias.json",
  "resumenes_editoriales.json",
  "datos_fichajes.json",
  "datos_clasificaciones.json",
  "cola_editorial.json"
]);
/* Ventanas de frescura sin red (segun la cabecera Date de la copia):
   - Datos lentos: si la copia tiene menos de 3 min no se refresca en
     segundo plano. Navegar portada -> marcadores pedia noticias.json
     (317 KB) dos veces seguidas; los bots publican cada ~15 min, asi
     que 3 min no se nota y ahorra red y bateria en cada salto.
   - Calendarios grandes (datos_deportivos 2,1 MB + espanol 339 KB):
     Calendario los pide en cada visita y Marcadores como respaldo.
     El JSON estatico se sincroniza cada hora y el directo de hoy lo
     corrige la Edge Function cada 10 s, asi que servir la copia de
     menos de 30 min sin bajar 2,4 MB es seguro. Marcadores y
     proximos NO entran: siguen network-first siempre. */
const SLOW_DATA_FRESH_MS = 3 * 60 * 1000;
const BIG_CALENDAR = new Set([
  "datos_deportivos.json",
  "datos_futbol_espanol.json"
]);
const BIG_CALENDAR_FRESH_MS = 30 * 60 * 1000;
/* Cada JSON tiene una forma distinta: si no hay red ni cache, responder
   con la forma que la pagina espera evita errores en cadena y permite
   pintar el estado vacio en vez de romper la seccion. */
function unavailableJson(pathname) {
  const file = pathname.split("/").pop();
  const shapes = {
    "noticias.json": { noticias: [], total_noticias: 0 },
    "resumenes_editoriales.json": { resumenes: [] },
    "datos_fichajes.json": { noticias: [] },
    "datos_clasificaciones.json": { competiciones: [] },
    "cola_editorial.json": { noticias: [], total_pendientes: 0 }
  };
  const body = shapes[file] || { partidos: [] };
  return new Response(
    JSON.stringify({ ...body, error: "Datos temporalmente no disponibles" }),
    { status: 503, headers: { "Content-Type": "application/json" } }
  );
}
/* Clave sin query: equipo.html?id=1 e id=2 comparten el mismo HTML y no
   deben guardar dos copias de una pagina monolitica en cache. */
const cacheKeyFor = (url) => new Request(url.origin + url.pathname, { method: "GET" });
/* Poda de la cache runtime: sin limite, paginas/imagenes/JSON se quedan
   para siempre y el movil expulsa la cache entera por cuota, precache
   incluido. Se conserva app shell + datos y se borra lo mas antiguo
   (orden de insercion) hasta bajar del tope: al activar y cada 20
   guardados, no en cada uno. */
const MAX_CACHE_ENTRIES = 140;
const PROTECTED_PATHS = new Set([
  ...APP_SHELL.map((u) => new URL(u, self.location.href).pathname),
  /* Fichas precargadas en idle desde la portada: la poda no debe
     tirarlas, son el destino offline de escudos y nombres. */
  ...["./equipo.html", "./jugador.html"].map(
    (u) => new URL(u, self.location.href).pathname),
  /* Juegos monoliticos ya visitados y portada por su nombre: la
     poda (140 entradas, lo mas antiguo primero) podia expulsar
     Modo Carrera (509 KB) tras unas cuantas fotos/noticias y la
     siguiente visita en movil lo bajaba entero otra vez, o sin
     red abria la 404. Protegidos una vez guardados; el precache
     no los incluye, la primera visita sigue sin pagarlos. */
  ...["./index.html", "./modo-carrera.html", "./fantasy.html",
    "./basket-arena.html",
    /* Piezas de Modo Carrera partido (v87): proteger el HTML sin
       su CSS/JS dejaria sin red un Carrera roto; se guardan al
       visitarlo y la poda no las expulsa. */
    "./modo-carrera.css", "./modo-carrera-hub.css",
    "./carrera-musica-entrenamiento.js", "./modo-carrera.js",
    "./modo-carrera-arranque.js",
    "./portada.css", "./portada.js", "./basket-arena.css",
    "./basket-arena.js", "./fantasy.css", "./fantasy.js",
    "./equipo.css", "./equipo.js",
    "./jugador.css", "./jugador.js",
    /* Recompensas: fuera del precache (necesita Supabase), pero
       juegos.html precacheada lo carga con defer y la portada en
       idle; una vez guardado, la poda no lo expulsa. */
    "./community-rewards.js"].map(
    (u) => new URL(u, self.location.href).pathname),
  ...[...DATA_FILES].map((f) => new URL("./" + f, self.location.href).pathname)
]);
let storesSinceTrim = 0;
async function trimCache() {
  try {
    const cache = await caches.open(CACHE_NAME);
    const keys = await cache.keys();
    let excess = keys.length - MAX_CACHE_ENTRIES;
    if (excess <= 0) return;
    for (const key of keys) {
      if (excess <= 0) break;
      if (PROTECTED_PATHS.has(new URL(key.url).pathname)) continue;
      if (await cache.delete(key)) excess -= 1;
    }
  } catch (error) { /* podar nunca debe romper la respuesta */ }
}
async function storeResponse(key, response) {
  /* Solo 200 completos: un 206 (rango) no se puede guardar y un 404 no
     debe sustituir a la copia buena. Si la cuota de cache se agota, el
     fallo al guardar no debe tumbar la respuesta que ya llego de red. */
  if (response && response.status === 200) {
    try {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(key, response.clone());
      storesSinceTrim += 1;
      if (storesSinceTrim >= 20) { storesSinceTrim = 0; trimCache(); }
    } catch (error) { /* sin cache esta vez; la pagina sigue */ }
  }
  return response;
}
/* Edad de la copia en cache segun su cabecera Date (GitHub Pages la
   manda siempre). Sin Date parseable se considera vieja y se revalida. */
function cacheAgeMs(response) {
  const date = response && response.headers.get("date");
  const parsed = date ? Date.parse(date) : NaN;
  return Number.isFinite(parsed) ? Date.now() - parsed : Infinity;
}
/* Red primero con limite de espera: con cache se sirve la copia si la red
   tarda. Sin cache el limite NO abandona: antes, en una red lenta la
   primera visita a una pagina caia a la portada (y los datos a un 503)
   aunque la respuesta estuviera a punto de llegar. */
async function networkFirst(event, request, key, timeoutMs) {
  /* Navigation preload: el navegador ya lanzo la peticion de la pagina
     en paralelo al arranque del SW; reutilizarla quita ese arranque
     del camino critico de cada navegacion. Si no hay preload (o
     falla), se pide a red como siempre. */
  const network = (async () => {
    if (request.mode === "navigate" && event.preloadResponse) {
      const preloaded = await event.preloadResponse.catch(() => null);
      if (preloaded) return storeResponse(key, preloaded);
    }
    return fetch(request).then((response) => storeResponse(key, response));
  })();
  event.waitUntil(network.catch(() => null));
  const cached = await caches.match(key);
  let timer;
  const slow = new Promise((resolve) => {
    if (cached) timer = setTimeout(() => resolve(cached), timeoutMs);
  });
  try {
    const winner = await Promise.race([network, slow]);
    /* Red que responde error (404/5xx de un despliegue a medias o
       de GitHub Pages) no debe tapar la copia buena: navegacion y
       datos sirven la guardada. Sin copia, el error se devuelve
       tal cual para que la pagina pinte su estado vacio/404. */
    if (winner && !winner.ok && cached) return cached;
    if (winner) return winner;
    throw new Error("network-timeout");
  } catch (error) {
    if (cached) return cached;
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
self.addEventListener("install", (event) => {
  /* allSettled: un archivo que falle no debe tumbar toda la instalacion.
     cache:"reload" salta la cache HTTP (GitHub Pages manda max-age=600):
     sin esto, instalar/actualizar el SW justo tras un despliegue podia
     precachear la portada de hace 10 minutos como si fuera la nueva. */
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(async (cache) => {
        /* priority:"low": el precache (~703 KB, 65 entradas) no debe competir en
           la primera visita con noticias/marcadores ni con las fotos
           de la primera pantalla; donde no se soporta, se ignora. */
        const add = (url) => cache.add(new Request(
          new URL(url, self.location.href),
          { cache: "reload", priority: "low" }));
        let pending = APP_SHELL;
        for (let attempt = 0; attempt < 2 && pending.length; attempt += 1) {
          const results = await Promise.allSettled(pending.map(add));
          pending = pending.filter((_, i) => results[i].status === "rejected");
        }
        /* Un fallo suelto no tumba la instalacion, salvo que sea del
           nucleo offline y ya exista una version anterior con su
           cache: entonces se aborta (throw) y la anterior sigue
           mandando con su offline intacto; el navegador reintentara
           la actualizacion en la siguiente visita con red. En la
           primera instalacion no hay nada que preservar y se sigue
           con lo que haya llegado. */
        const coreFailed = pending.filter((u) => CORE_SHELL.includes(u));
        if (coreFailed.length) {
          const keys = await caches.keys();
          const hadPrevious = keys.some((key) =>
            key.startsWith("pelota-caliente-") && key !== CACHE_NAME &&
            key !== CDN_CACHE && key !== IMG_CACHE);
          if (hadPrevious) {
            throw new Error("precache nucleo incompleto: " +
              coreFailed.join(","));
          }
        }
      })
      .then(() => self.skipWaiting())
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      if (self.registration.navigationPreload) {
        try { await self.registration.navigationPreload.enable(); }
        catch (error) { /* sin preload se sigue igual */ }
      }
    })()
      .then(async () => {
        /* No borrar las caches anteriores si la nueva no tiene el
           nucleo offline (instalacion parcial): caches.match busca
           en todas y la copia anterior sigue sirviendo sin red. */
        const cache = await caches.open(CACHE_NAME);
        const core = await Promise.all(CORE_SHELL.map((u) =>
          cache.match(new URL(u, self.location.href))));
        if (core.some((hit) => !hit)) return;
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((key) => key.startsWith("pelota-caliente-") &&
            key !== CACHE_NAME && key !== CDN_CACHE &&
            key !== IMG_CACHE)
            .map((key) => caches.delete(key))
        );
      })
      .then(() => trimCache())
      .then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  /* only-if-cached fuera de same-origin lanza error en Chrome si el SW
     intenta responder: se deja pasar a la red/navegador. */
  if (request.cache === "only-if-cached" && request.mode !== "same-origin") return;
  /* Peticiones de rango (audio/video): directas a red, sin cache. */
  if (request.headers.has("range")) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    if (CDN_HOSTS.has(url.hostname)) {
      event.respondWith(cdnResponse(event, request, false));
    } else if (CDN_SWR_HOSTS.has(url.hostname)) {
      event.respondWith(cdnResponse(event, request, true));
    } else if (request.destination === "image" &&
        !url.hostname.endsWith(".supabase.co")) {
      event.respondWith(crossOriginImage(event, request, url));
    }
    return;
  }
  if (isDataFile(url.pathname)) {
    const key = cacheKeyFor(url);
    if (STALE_WHILE_REVALIDATE.has(url.pathname.split("/").pop())) {
      event.respondWith((async () => {
        const cached = await caches.match(key);
        if (cached && cacheAgeMs(cached) < SLOW_DATA_FRESH_MS) return cached;
        const refresh = fetch(request, { priority: "low" })
          .then((response) => storeResponse(key, response))
          .catch(() => null);
        event.waitUntil(refresh);
        if (cached) return cached;
        const fresh = await refresh;
        return (fresh && fresh.ok) ? fresh : unavailableJson(url.pathname);
      })());
      return;
    }
    if (BIG_CALENDAR.has(url.pathname.split("/").pop())) {
      event.respondWith((async () => {
        const cached = await caches.match(key);
        if (cached && cacheAgeMs(cached) < BIG_CALENDAR_FRESH_MS) {
          return cached;
        }
        return networkFirst(event, request, key, 1000).catch(async () =>
          (await caches.match(key)) || unavailableJson(url.pathname)
        );
      })());
      return;
    }
    event.respondWith(
      networkFirst(event, request, key, 1000).catch(async () => {
        const cached = await caches.match(key);
        return cached || unavailableJson(url.pathname);
      })
    );
    return;
  }
  if (request.mode === "navigate") {
    const key = cacheKeyFor(url);
    event.respondWith(
      networkFirst(event, request, key, 1000).catch(async () =>
        (await caches.match(key)) ||
        /* Sin red y pagina nunca visitada: la 404 precacheada (con
           enlaces a portada/marcadores/juegos) en vez de servir la
           portada bajo la URL pedida, que parecia que el enlace
           llevaba a otro sitio. La portada queda de ultimo recurso
           si ni la 404 estuviera en cache. */
        (await caches.match("./404.html")) ||
        (await caches.match("./")) ||
        Response.error()
      )
    );
    return;
  }
  /* Estaticos: copia en cache al instante. Antes se revalidaba TODO en
     cada visita (una peticion por CSS/JS/imagen aunque no hubiera
     cambiado nada); ahora solo se refresca si la copia pasa su ventana:
     imagenes y fuentes 7 dias, CSS/JS y resto 10 minutos (el max-age
     que ya manda GitHub Pages). Asi un icono reparado o un CSS nuevo
     entra solo, pero sin gastar datos ni bateria en cada carga. */
  event.respondWith((async () => {
    /* Clave sin query para assets conocidos: un ?v= distinto no debe
       guardar otra copia del mismo CSS/JS/imagen en cache. La ventana
       de frescura sigue mandando cuando se refresca de red. */
    const isAsset = /\.(?:css|js|json|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf)$/i.test(url.pathname);
    const key = isAsset ? cacheKeyFor(url) : request;
    const cached = await caches.match(key);
    const isMedia = /\.(?:png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf)$/i.test(url.pathname);
    const freshMs = isMedia ? 7 * 24 * 60 * 60 * 1000 : 10 * 60 * 1000;
    if (cached && cacheAgeMs(cached) < freshMs) return cached;
    const refresh = fetch(request, { priority: "low" })
      .then((response) => storeResponse(key, response))
      .catch(() => null);
    event.waitUntil(refresh);
    return cached || (await refresh) || Response.error();
  })());
});
