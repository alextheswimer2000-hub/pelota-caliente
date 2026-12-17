# Fuentes de datos — Modo Carrera

## Principio
La aplicación no debe hacer scraping de páginas que lo prohíban ni almacenar retratos, escudos, medias o estadísticas sin una base de uso documentada. Cada importador tendrá adaptadores por proveedor y guardará identificadores externos, fecha de consulta, fuente y estado de derechos.

## Medias de EA SPORTS FC 26
- EA anunció la FC Community API el 27 de julio de 2026 y señaló que, en su lanzamiento, solo FUT.GG, FUTBIN y FUTWIZ estaban autorizados. Pelota Caliente no debe presentarse como partner ni intentar autenticarse contra esa API.
- Página oficial: https://www.ea.com/es/games/ea-sports-fc/fc-26/news/pitch-notes-fc26-community-api-update
- Página oficial de ratings: https://www.ea.com/games/ea-sports-fc
- Decisión técnica: almacenar la edición de referencia (por ejemplo, FC 26), valor global, atributos, fuente y estado de derechos. No importar en masa ni republicar ratings hasta verificar las condiciones de uso de la fuente concreta. Si no existe una vía permitida, usar medias propias 1–99 calibradas como sistema original, sin atribuirlas a EA.

## Cobertura de fútbol español y Primera RFEF
- API-Football publica Primera División RFEF en su cobertura (ID 299) y ofrece metadatos de cobertura por competición/temporada; una marca de cobertura no garantiza que todos los partidos o campos estén completos.
- Cobertura: https://www.api-football.com/coverage/
- Documentación de cobertura: https://www.api-football.com/documentation-v3
- BDFutbol API v3 documenta competiciones, temporadas, plantillas, perfiles, partidos, alineaciones e incidencias. Su cobertura anunciada incluye Primera y Segunda Federación y competiciones UEFA. La API es la vía autorizada por BDFutbol para reutilizar sus datos; requiere contratar acceso según sus condiciones.
- Documentación/anuncio: https://blog.bdfutbol.com/2026/12/10/api-v3/
- Decisión técnica: evaluar ambos proveedores por temporada, campos, coste y licencia antes de seleccionar uno. No asumir que PitchAPI cubre Primera RFEF; verificar el catálogo real de ligas y plantillas antes de elegirlo como fuente principal.

## Imágenes
Prioridad: URLs de imágenes proporcionadas por el proveedor con permiso de reutilización, material con licencia abierta compatible o retratos propios/ilustrados. Registrar fuente, licencia y estado de derechos. Si no hay imagen autorizada, mostrar avatar neutro; nunca inventar una fotografía real.

## Contrato de cada adaptador
Cada proveedor debe poder entregar, cuando exista: competition id, season id, club id, player id, nombre, posición, fecha de nacimiento/edad, nacionalidad, fotografía y plantillas de una temporada. El adaptador debe tolerar campos ausentes, registrar cobertura y no escribir datos no verificados.


## Verificación operativa del catálogo (17-12-2026)

La clave PitchAPI ya configurada en GitHub Actions se ha probado desde el workflow de diagnóstico. El catálogo real devuelve 77 competiciones y confirma:
- España: LaLiga y LaLiga2.
- Inglaterra: Premier League y Championship.
- UEFA: Champions League.
- No aparece Primera RFEF / Primera Federación en el catálogo actual de PitchAPI.

El plan gratuito publicado por PitchAPI incluye las 77 ligas y endpoints, temporada actual y anterior, con 15.000 peticiones diarias. Sus términos permiten uso comercial y redistribución de los datos devueltos, pero advierten que no reclaman propiedad sobre datos de terceros. Por eso se guardan las URLs de retratos y escudos con estado de derechos pendiente y no se muestran como imágenes autorizadas hasta completar la revisión.

La importación inicial se realiza a partir de alineaciones de partidos finalizados y fichas individuales. Esto proporciona futbolistas que han aparecido en alineaciones, no una garantía de plantilla federativa completa: jugadores sin minutos, juveniles o suplentes nunca convocados pueden faltar. La interfaz debe mostrar la cobertura real y no presentar la muestra como plantilla oficial completa.

API-Football no tiene una clave configurada actualmente en GitHub Secrets, por lo que no puede utilizarse todavía como segunda fuente gratuita para Primera RFEF. BDFutbol API v3 sí publica el endpoint de plantillas por temporada y competición, pero su plan Basic cuesta 10 €/mes por 500 peticiones diarias. No se contrata sin autorización del propietario.

## Importador implementado
- Script: `sincronizar_catalogo_carrera.py`.
- Workflow: `.github/workflows/sincronizar-catalogo-carrera.yml`.
- Lee solo `PITCHAPI_API_KEY`, `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` desde secretos de GitHub Actions.
- Importa clubes, jugadores, relaciones jugador/competición y temporada. No crea valoraciones EA FC.
- Registra Primera RFEF como competición inactiva hasta encontrar una fuente compatible.
- El workflow se ejecuta al actualizar el importador, manualmente o cada día a las 02:45 UTC.


## Fuente gratuita preparada para Primera RFEF

API-Football publica cobertura para Primera División RFEF (grupos) y permite consultar equipos y plantillas por temporada. Su plan gratuito ofrece 100 peticiones diarias, 10 por minuto, acceso a los endpoints y no requiere tarjeta. La cobertura exacta se debe comprobar por grupo y temporada antes de publicar los datos.

- Cobertura oficial: https://www.api-football.com/coverage
- Planes: https://www.api-football.com/pricing
- Documentación v3: https://www.api-football.com/documentation-v3

Se ha preparado `sincronizar_primera_rfef.py` y el workflow `.github/workflows/sincronizar-primera-rfef.yml`. El importador resuelve los grupos desde el catálogo, consulta equipos y una plantilla por equipo, y limita la carga a 70 peticiones de plantillas como máximo para permanecer dentro del plan gratuito. Las imágenes quedan pendientes de revisión de derechos.

**Pendiente de activación:** el secreto `API_FOOTBALL_API_KEY` no está configurado actualmente en GitHub. El workflow se salta la importación sin fallar mientras falte esa clave. No hay suscripción ni coste contratado.


## Estadísticas de rendimiento y condiciones PitchAPI

- Documentación de estadísticas individuales por partido: https://pitchapi.dev/docs/player-stats
- Endpoint usado por el importador: `GET /v1/matches/{id}/players`. Devuelve jugadores que participaron, con grupos de estadísticas: minutos, goles, asistencias, xG, xA y métricas de ataque/defensa/duelos cuando aplican. Se deben leer las claves estables de cada estadística y respetar los tipos de valor.
- Condiciones de uso de PitchAPI (actualizadas el 11-12-2026): https://pitchapi.dev/terms. Permiten uso comercial, redistribución y obras derivadas de los datos devueltos. El proyecto conserva fuente y fecha de actualización.
- La tabla `career_player_season_stats` agrega los datos por jugador, competición y temporada. La nota media del proveedor se presenta como rendimiento observado; no se transforma ni se etiqueta como media oficial de EA FC.
- Los retratos y escudos continúan con estado de derechos pendiente. Las condiciones del API no se interpretan como una licencia independiente sobre fotografías o marcas de terceros.
