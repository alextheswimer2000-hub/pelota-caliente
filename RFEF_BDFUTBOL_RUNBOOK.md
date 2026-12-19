# RFEF / BDFutbol: diagnóstico y pasos pendientes

Estado comprobado el 2026-12-19 (~02:30 UTC):

- Stats RFEF sin poblar en Supabase: `career_player_season_stats` con
  `primera-rfef`/`segunda-rfef` = 0 filas; jugadores `provider='bdfutbol'` = 0.
- Clasificaciones RFEF (`football_standings`, 7 grupos, 130 equipos) paradas
  desde el 2026-12-18 00:17 UTC. `datos_futbol_espanol.json` sin publicar
  desde el 2026-12-18 00:04 UTC (19 peticiones en esa pasada, sin errores).
- El workflow `sincronizar-bdfutbol.yml` sí funcionó el 17 y el 18; desde que
  se añadió el código RFEF (#72/#73/#86) no ha publicado nada.

## Causa confirmada (2026-12-19 02:34 UTC)

Al fusionar la PR #91 el workflow corrió y el bot publicó
`datos_futbol_espanol.json` con `estado: "sin_datos"` y el error
«RapidAPI ha indicado que se ha alcanzado el límite de peticiones» en la
primera llamada. **La causa es la cuota RapidAPI Basic (100/mes) agotada**,
no (al menos esta vez) la concurrencia. Antes esto era invisible: el script
salía con error tras escribir el JSON y el paso de guardado, sin
`if: always()`, nunca publicaba el diagnóstico.

Corregido en `sincronizar_bdfutbol.py`: nunca sale con error tras escribir
el JSON, publica `estado`/`ultimo_intento`/`errores`, en modo ligero (hasta
importar leaders) gasta ~5 llamadas, y con cuota agotada espera 12 h sin
gastar llamadas (el lanzamiento manual sí reintenta).

La concurrencia sigue siendo un riesgo secundario: grupo compartido
`publicar-datos-pelota-caliente` con noticias (cada 15 min); una ejecución
en espera se cancela si llega otra del grupo. Fusionar justo después de un
commit del bot de noticias lo evita, como se hizo con la #91.

## Alternativas sin editar workflows, evaluadas

- Colgar BDFutbol de otro workflow que sí corre (clasificaciones,
  catálogo-carrera, primera-rfef): imposible tal cual. Los secretos de
  Actions solo se inyectan donde el workflow los declara en `env`, y
  `BDFUTBOL_RAPIDAPI_KEY` solo está declarado en `sincronizar-bdfutbol.yml`.
  Esos scripts solo reciben PitchAPI/API-Football + Supabase.
- PitchAPI para RFEF: no incluye Primera RFEF en su catálogo (consta en
  `sincronizar_catalogo_carrera.py`).
- API-Football (`sincronizar_primera_rfef.py`, grupo propio, diario 04:00):
  el plan gratuito no cubre la temporada en curso y no consta que el secreto
  esté configurado; sigue a 0 filas.
- Cron propio / Supabase Edge Function + pg_cron: viable, pero la clave
  BDFutbol solo vive en GitHub Secrets y no se puede leer desde fuera.
  Requeriría que Alejandro la añada también como secreto de Supabase
  (Project Settings > Edge Functions > Secrets, nombre
  `BDFUTBOL_RAPIDAPI_KEY`), nunca por chat. Hoy el proyecto no tiene
  `pg_cron`/`pg_net` activados. Es la opción B si Actions sigue sin publicar.

## Paso exacto para Alejandro (1 minuto, en GitHub web)

La integración de Muse devuelve 403 al escribir `.github/workflows/*`, así
que este cambio solo puede hacerlo el dueño del repo:

1. Abrir `.github/workflows/sincronizar-bdfutbol.yml` > lápiz (Edit).
2. Cambiar el grupo de concurrencia a uno propio:
   `group: sincronizar-bdfutbol` (mantener `cancel-in-progress: false`).
3. En el paso `Guardar calendario español`, añadir `if: always()`.
4. En `on.push.paths`, añadir `".github/workflows/sincronizar-bdfutbol.yml"`.
5. Commit directo a `main`. Después: pestaña Actions > "BDFutbol calendario
   español" > Run workflow, y comprobar que el secreto
   `BDFUTBOL_RAPIDAPI_KEY` existe en Settings > Secrets and variables >
   Actions (solo el nombre; no pegar el valor en ningún chat).
6. **Lo urgente hoy es la cuota**: en RapidAPI, revisar el plan de BDFutbol
   (Basic = 100 peticiones/mes, agotadas). Opciones: esperar al reinicio del
   ciclo mensual o subir de plan. En cuanto haya cuota, Actions > Run
   workflow importa clasificaciones + leaders en modo ligero (~5 llamadas).
   Con el plan Basic, el calendario completo (~24 llamadas) solo cabe unas
   4 veces/mes: no relanzar a mano sin necesidad.

## Verificación tras una pasada buena

- `datos_futbol_espanol.json`: `estado: "ok"`,
  `diagnostico_rfef.leaders.*.importado: true`.
- Supabase: filas en `career_player_season_stats` para
  `primera-rfef`/`segunda-rfef` y jugadores `provider='bdfutbol'` > 0.
- Cobertura: leaders es parcial (máximos), no plantilla completa; la
  interfaz debe decirlo.

## Alternativa real sin cuota (2026-12-19, tras PR #101)

Comprobado sin gastar cuota de ningún proveedor:

- **SportAPI no cubre RFEF.** La caché de la Edge Function `live-scores`
  del 2026-12-19 (197 partidos, jornada 17 de Primera Federación en
  juego) solo trae de España LaLiga (id 1) y LaLiga 2 (id 68102).
  La clave `SPORTAPI_API_KEY` de Supabase sirve para acontecimientos,
  no para clasificaciones RFEF.
- PitchAPI y Football-Data tampoco cubren Primera/Segunda Federación
  (ya constaba). API-Football gratuito no cubre la temporada en curso.
- La fuente oficial es marcadores.rfef.es (Novanet ATR, actas en tiempo
  real), pero sin API pública documentada ni códigos de competición
  verificados: queda como vía futura si se inspecciona en navegador.

**Respaldo implantado:** `sincronizar_clasificaciones.py` (workflow que
ya corre con secretos de Supabase, sin editar workflows) lee las tablas
de clasificación de Wikipedia en español —Primera Federación 2026-27
(2 grupos de 20, actualizada a partidos del 18/12) y Segunda Federación
2026-27 (5 grupos de 18)—, que citan a BeSoccer como fuente. Antes de
publicar valida posiciones 1..N, puntos=3·G+E, PJ=G+E+P y DG=GF-GC, y
solo sustituye si el avance (partidos acumulados) no va por detrás de
la tabla actual ni pisa una tabla BDFutbol fresca (<24 h) con el mismo
avance. Conserva nombre/escudo previos de cada club y atribuye la
fuente en `football_standings.source` (visible en clasificaciones.html,
que además avisa si la tabla lleva ≥2 días sin actualizar).

Límites honestos: Wikipedia puede ir horas/días por detrás en Segunda
Federación y no aporta forma (racha) ni stats de jugadores; los leaders
de Modo Carrera siguen esperando cuota BDFutbol. Cuando vuelva la
cuota, BDFutbol vuelve a ser la fuente preferente automáticamente.
