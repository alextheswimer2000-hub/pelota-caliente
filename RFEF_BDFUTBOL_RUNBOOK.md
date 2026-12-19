# RFEF / BDFutbol: diagnóstico y pasos pendientes

Estado comprobado el 2026-12-19 (~02:30 UTC):

- Stats RFEF sin poblar en Supabase: `career_player_season_stats` con
  `primera-rfef`/`segunda-rfef` = 0 filas; jugadores `provider='bdfutbol'` = 0.
- Clasificaciones RFEF (`football_standings`, 7 grupos, 130 equipos) paradas
  desde el 2026-12-18 00:17 UTC. `datos_futbol_espanol.json` sin publicar
  desde el 2026-12-18 00:04 UTC (19 peticiones en esa pasada, sin errores).
- El workflow `sincronizar-bdfutbol.yml` sí funcionó el 17 y el 18; desde que
  se añadió el código RFEF (#72/#73/#86) no ha publicado nada.

## Causas posibles (no verificables sin ver Actions)

1. Concurrencia: comparte grupo `publicar-datos-pelota-caliente` con noticias
   (cada 15 min) y fútbol (cada 3 h). Con `cancel-in-progress: false`, una
   ejecución en espera se cancela si llega otra del mismo grupo.
2. Cuota RapidAPI Basic (100 peticiones/mes): una pasada completa usa ~24.
   Si la cuota se agotó, clasificaciones y partidos fallaban, el script
   salía con error tras escribir el JSON y el paso de guardado (sin
   `if: always()`) nunca publicaba el diagnóstico. Esto ya está corregido
   en `sincronizar_bdfutbol.py`: nunca sale con error tras escribir el JSON,
   publica `estado`/`ultimo_intento`/`errores`, y en modo ligero (hasta
   importar leaders) solo gasta ~5 llamadas y ocupa segundos el grupo.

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
6. Si la ejecución falla por 429/límite, es la cuota mensual de RapidAPI:
   esperar al reinicio del ciclo o subir de plan. El diagnóstico quedará en
   `datos_futbol_espanol.json` (`estado`, `errores`, `diagnostico_rfef`).

## Verificación tras una pasada buena

- `datos_futbol_espanol.json`: `estado: "ok"`,
  `diagnostico_rfef.leaders.*.importado: true`.
- Supabase: filas en `career_player_season_stats` para
  `primera-rfef`/`segunda-rfef` y jugadores `provider='bdfutbol'` > 0.
- Cobertura: leaders es parcial (máximos), no plantilla completa; la
  interfaz debe decirlo.
