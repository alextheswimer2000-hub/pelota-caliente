# Contenido, tests y marcadores — 2026-12-19

## 1. Fabrizio Romano (@fabriziorom): sin mercado nuevo

Revisados los posts recientes de @fabriziorom el 2026-12-19 (madrugada, Europe/Madrid).
Lo más reciente son resultados (Inter, Bayern y Lazio, 2026-12-18 por la tarde), no mercado.
La última noticia de mercado ya está en `datos_fichajes.json`
(ultima_actualizacion 2026-12-19T00:31:00+01:00): Beni Valverde a la cantera del
Real Madrid, Roberto Martínez (EE. UU./Qatar), Silvia Tuya al Manchester United,
Endrick, Antonio Nusa, André al Nápoles y Cristiano Jr.
Por tanto no se modifica `datos_fichajes.json` en esta tanda.

## 2. Borrador Instagram «¿Separados al nacer? — Parte 2» (SIN publicar)

Estado: borrador para aprobación de Alejandro. No publicar sin su sí.
Formato acordado: carrusel visual tipo Post United, fotos de mucha calidad con las
caras enteras y visibles, nombres sobre cada foto y el símbolo «=» pequeño abajo,
entre los nombres, sin tapar ninguna cara. Sin enlace a la web en la cuenta de momento.
Parejas de la parte 1 (no repetir): Vinícius–Diatta, David Luiz–Guendouzi,
Suárez–Makaay, Cavani–Bentancourt, Pogba–Tchouaméni y Messi–Mac Allister.

Seis parejas nuevas propuestas:

1. Erling Haaland = Alexander Sørloth — dos delanteros nórdicos, rubios y de melena recogida.
2. Zinedine Zidane = Pep Guardiola — calva, barba canosa y misma generación de genios del banquillo.
3. Sandro Tonali = Andrea Pirlo — melena y barba italianas, regista contra regista.
4. Cole Palmer = Phil Foden — ingleses pálidos, flequillo y cara de niño.
5. Declan Rice = Mason Mount — morenos ingleses de la misma quinta, gesto casi calcado.
6. Federico Valverde = Darwin Núñez — uruguayos de melena oscura y sonrisa ancha.

Orden sugerido del carrusel: portada «¿SEPARADOS AL NACER? PARTE 2», una lámina por
pareja en el orden anterior y cierre «¿Cuál es el parecido más fuerte?».
Antes de montar: verificar cada foto en alta calidad, cara entera, y que el parecido
se ve a primer vistazo; si una pareja flojea, sustituirla antes de enseñar el borrador.

Caption propuesta:

¿Separados al nacer? Parte 2 👀⚽

Seis parejas que podrían pasar por hermanos… o por la misma persona con otra camiseta.
Desliza y dinos en comentarios: ¿cuál es el parecido más fuerte? 👇

#Futbol #PelotaCaliente #SeparadosAlNacer #Haaland #Guardiola #Zidane #Palmer #Foden #Valverde

## 3. Tests SQL de solo lectura en producción (Supabase)

Ejecutados el 2026-12-19 contra el proyecto de producción con consultas SELECT
sobre catálogos del sistema (sin escribir datos):

- Tablas en esquema public: 71; con RLS activa: 71 de 71.
- Políticas RLS en public: 60.
- Triggers de usuario (no internos): 24.
- Funciones SECURITY DEFINER en public: 70.
- RLS activa confirmada en basketball_scores, basketball_shots,
  fantasy_round_snapshots y profiles.
- Funciones críticas SECURITY DEFINER confirmadas con su nombre real:
  basketball_register_shot, basketball_finish_run, lock_fantasy_round,
  validate_fantasy_lineup y recalculate_fantasy_points.
- Triggers Fantasy presentes: fantasy_team_settings_validate_lineup,
  fantasy_team_settings_validate_bench y fantasy_settings_recalculate_points,
  además de los de recálculo en player_match_points y team_players.
- basketball_scores solo tiene política SELECT («Anyone can read basketball
  leaderboards»): sigue sin política INSERT, coherente con la ruta legacy rota.
- Migraciones registradas desde 20261219010000: 12.
- No probado: gameplay con sesión real de usuario (pendiente con Alejandro).

Esto amplía `docs/TESTS-SQL-2026-12-19.md` (PR #44), donde register_shot/finish_run
quedaron citados sin el prefijo basketball_.

## 4. Marcadores: comparación PR #8 frente a la solución actual

La PR #8 («Mejora de rendimiento: marcadores por jornada y caché PWA», rama
chatgpt/performance-mobile-cache) sigue abierta, sin fusionar, con estado
mergeable «dirty» (conflictos con main) y 5 archivos (+107/−8). No se fusiona ni
se cierra en esta tanda: la gestiona el orquestador.

Qué propone la PR #8:

- Generador `generar_particiones_calendario.py`: parte los JSON históricos en
  `datos/partidos/football-data/` y `datos/partidos/bdfutbol/`, un JSON por día
  más un `index.json` ligero por proveedor (índices estimados: 5,3 KB en total;
  partición de un día de ejemplo: unos 2,2 KB).
- `marcadores.html` descarga primero los índices y solo el día elegido, con
  fallback a los JSON completos mientras los workflows generan las particiones.
- Workflows de sincronización generan y publican `datos/partidos/`.
- Service worker v10 con normalización de rutas bajo `/pelota-caliente/` y
  app-shell ampliado.

Solución actual en main (PR #10, ya fusionada):

- `datos_marcadores.json` único y ligero: ventana −14/+21 días, campos mínimos,
  199.889 caracteres (unos 200 KB frente a los 3,2 MB históricos), generado por
  `sincronizar_futbol.py` en cada sincronización; `marcadores.html` lo usa con
  fallback a los JSON completos.
- Service worker ya en v12, con el mismo app-shell ampliado que proponía la PR #8
  y detección de archivos de datos por nombre base (funciona bajo GitHub Pages).
- Nota de la PR #10 pendiente de verificar: añadir `datos_marcadores.json` al
  cp/git add de `.github/workflows/sincronizar-futbol.yml` para que el bot lo
  publique en cada sincronización (la app de Muse no tenía permiso de workflows).

Comparación honesta:

- Descarga inicial: PR #8 gana (índices de ~5 KB + día de ~2 KB frente a ~200 KB),
  pero solo si las particiones existen y están al día.
- Cobertura: PR #8 conserva todo el histórico por días; la solución actual solo
  cubre −14/+21 días y fuera de esa ventana depende del fallback pesado.
- Complejidad y riesgo: la solución actual es un solo archivo y ya está en
  producción; la PR #8 añade cientos de archivos diarios, toca dos workflows y
  hoy tiene conflictos con main (base antigua, sw v10 frente a v12 actual).
- Conclusión: no fusionar la PR #8 tal cual. Si se quiere su ventaja, rescatar
  solo la idea de particiones sobre el main actual en una rama nueva, o aceptar
  los 200 KB actuales, que ya son una mejora de ~16× frente a 3,2 MB.
