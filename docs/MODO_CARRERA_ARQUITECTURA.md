# Pelota Caliente · Modo Carrera
## Arquitectura funcional y técnica — versión inicial

### Visión
Simulador de gestión futbolística que combina la profundidad de gestión de Football Manager con las medias numéricas y atributos de EA SPORTS FC 26. Identidad, interfaz, textos y motor propios. No es un producto oficial ni afiliado a EA Sports o Sports Interactive.

### Decisiones confirmadas
- Dos modos: Manager y Jugador.
- Partidos interactivos con decisiones tácticas durante el encuentro.
- Escala de valoración 1–99. EA FC 26 es referencia inicial cuando la fuente y el uso de los datos estén verificados; las temporadas de la partida mantienen una media propia que puede evolucionar.
- Competiciones iniciales: España (Primera, Segunda y Primera RFEF), Inglaterra (Premier League y Championship) y Champions League.
- El periódico, Fantasy y Modo Carrera comparten la cuenta de Pelota Caliente, pero las partidas del Modo Carrera son independientes del Fantasy.

### Arquitectura por capas
1. **Catálogo maestro**: competiciones, clubes, jugadores, fotografías y valoraciones de referencia. Los registros llevan proveedor, identificador externo, procedencia y estado de verificación.
2. **Partida guardada**: cada carrera crea su propio universo de clubes, plantillas, contratos, presupuestos, calendario y resultados. Esto permite que dos usuarios tengan carreras distintas sin modificar el catálogo maestro.
3. **Motor de temporada**: calendario, jornadas, clasificación, ascensos/descensos, contratos, desarrollo de jugadores y mercado simulado.
4. **Motor de partido**: simulación por fases/minutos. El usuario recibe decisiones contextuales (mentalidad, presión, altura defensiva, formación, sustituciones e instrucciones). Cada decisión queda registrada junto a sus efectos y eventos del partido.
5. **Interfaz**: centro de mando tipo Football Manager, tablas densas y fichas con medias 1–99; identidad gráfica propia de Pelota Caliente.
6. **Persistencia y seguridad**: Supabase Auth + PostgreSQL. RLS separa todas las partidas por propietario; claves de servicio nunca se incluyen en el navegador.

### Modelo de datos inicial
- Catálogo: `career_competitions`, `career_clubs`, `career_club_competitions`, `career_players`, `career_player_competitions`, `career_player_ratings`, `career_player_season_stats`.
- Partidas: `career_saves`, `career_save_clubs`, `career_save_players`.
- Gestión: `career_save_tactics`, `career_save_transfer_offers`.
- Temporada y partidos: `career_save_fixtures`, `career_save_match_events`, `career_save_match_decisions`, `career_save_season_history`.

### Reglas del dato
- No se cargan plantillas ni valoraciones inventadas para rellenar pantallas.
- `base_overall` conserva la referencia inicial; `current_overall` evoluciona dentro de la partida.
- Potencial y atributos se guardan por separado.
- Fotografía, club y media se muestran solo si la procedencia está validada; la base de datos registra fuente y estado de derechos de imagen y valoración.
- La cobertura de Primera RFEF se verifica competición a competición y club a club; no se presupone que una API cubra toda la categoría.
- Las valoraciones de EA FC 26 son datos de referencia sujetos a disponibilidad, derechos y condiciones de uso. EA anunció que su FC Community API está autorizada actualmente para FUT.GG, FUTBIN y FUTWIZ; no contamos con acceso propio a esa API. No se extraen imágenes de cartas ni assets propietarios del videojuego.

### Fases de desarrollo
1. **Fundación** (en curso): esquema aislado, RLS, acceso de Modo Carrera y creación de partidas.
2. **Datos reales**: comparar proveedores y derechos; cargar competiciones, clubes, plantillas, fotos y ratings con trazabilidad.
3. **Selección de club / creación de futbolista**: empezar una carrera y generar una plantilla propia para esa partida.
4. **Centro de mando**: plantilla, tácticas, calendario, clasificación y ficha individual.
5. **Mercado**: ojeadores, ofertas, negociación, salarios, cesiones y agentes.
6. **Motor interactivo**: partido minuto a minuto, decisiones, sustituciones, eventos y estadísticas.
7. **Temporadas persistentes**: evolución, renovaciones, ascensos, descensos, competiciones y palmarés.
8. **Equilibrado y pruebas**: simulaciones largas, economía, progresión, exploits y rendimiento móvil.

### Estado actual
- Esquema inicial de 14 tablas creado en el proyecto Supabase y con RLS habilitado.
- Integridad compuesta para impedir que jugadores, clubes, partidos y ofertas de una partida se crucen con otra.
- Página `modo-carrera.html` con acceso de cuenta, selector de Modo Manager/Jugador, competición y club, vista previa de plantilla y creación de partidas.
- En Modo Jugador se puede crear un personaje propio con media inicial 60 y potencial 85, valores internos de juego, no ratings oficiales de EA.
- Acceso al Modo Carrera añadido a la portada del periódico.
- Catálogo activo de PitchAPI confirmado para LaLiga, LaLiga 2, Premier League, Championship y Champions League; Primera RFEF queda desactivada hasta conseguir otra fuente.
- El importador obtiene clubes y futbolistas a partir de alineaciones de partidos finalizados; la cobertura de plantilla es parcial, no equivale a una lista oficial completa.
- Las medias EA FC 26 no se importan hasta disponer de una vía autorizada. Las imágenes se guardan con derechos pendientes y no se muestran como autorizadas.
- La pantalla puede clonar los futbolistas disponibles a una partida; todavía no simula partidos, mercado ni temporadas completas.

### Fuera de alcance de esta primera fase
- Multiplayer online en tiempo real.
- Simulación 3D de partidos.
- Copia de interfaz, logos o assets de EA Sports / Football Manager.
- Automatizar una importación de datos sin revisar cobertura, exactitud y licencias.


## Estado funcional ampliado (17-12-2026)

### Catálogo importado
Primera sincronización real de PitchAPI completada correctamente:
- 6 competiciones registradas: LaLiga, LaLiga 2, Premier League, Championship, Champions League y Primera RFEF (esta última queda inactiva/pending en PitchAPI).
- 112 clubes y 3.082 futbolistas únicos.
- 3.350 relaciones futbolista/competición/temporada.
- La extracción de plantillas parte de alineaciones de hasta 120 partidos finalizados por competición (108 en Champions League en la muestra disponible); por tanto, son jugadores detectados en alineaciones, no una garantía de que se haya importado cada suplente no utilizado, juvenil o futbolista sin minutos.
- La sincronización ampliada a 120 partidos por competición ya se completó para el catálogo base.

### Universo de una partida
Al crear una carrera, el frontend copia a la partida todos los clubes disponibles en la competición elegida, sus futbolistas importados y genera un calendario propio:
- Ligas domésticas: doble vuelta todos contra todos.
- Competición continental: fase de liga simulada de ocho jornadas.
- Los presupuestos iniciales son parámetros internos del simulador, no datos financieros oficiales.
- Se crea una táctica principal 4-3-3 editable.

### Centro de gestión
Cada partida puede abrirse en el despacho de gestión:
- Resumen y próximo partido.
- Plantilla con posición, edad, media y potencial; los datos desconocidos aparecen como «—».
- Calendario y resultados.
- Edición y guardado de formación, mentalidad, salida de balón, presión y altura defensiva.
- Clasificación actualizada al simular partidos.
- Mercado con registro de ofertas de fichaje pendientes.

El motor de partidos actual es una primera simulación probabilística interna; no representa todavía una simulación táctica avanzada de Football Manager. Las negociaciones automáticas, desarrollo individual, lesiones, contratos, economía completa y motor de partido profundo siguen en el roadmap.

### Primera RFEF
Existe un adaptador separado para API-Football, pero la última ejecución no encontró el secreto `API_FOOTBALL_API_KEY`; por ello no consumió llamadas ni importó equipos. Primera RFEF permanece desactivada hasta configurar una clave del proveedor y validar cobertura/condiciones. No se contrata ningún servicio de pago.

Estadísticas agregadas por temporada: `career_player_season_stats` conserva apariciones, minutos, goles, asistencias, xG, xA, nota media y métricas originales por jugador/competición/temporada. El frontend muestra la nota media como rendimiento observado y reserva la media global 1–99 para valoraciones con fuente autorizada.


## Avance del motor interactivo (17-12-2026)
- El siguiente partido ya no se resuelve de golpe: se disputa en tramos de cinco minutos hasta el 90'.
- Se generan ocasiones, goles, tarjetas y eventos de descanso/final que quedan guardados en la partida.
- En los minutos 20, 45, 65 y 80 el usuario elige entre adelantar líneas, mantener el equilibrio o proteger el resultado. La decisión modifica el impulso ofensivo/defensivo de su equipo y se persiste en `career_save_match_decisions`.
- El resultado final actualiza el calendario y la clasificación; los eventos quedan en `career_save_match_events`.
- El simulador sigue siendo probabilístico y no una simulación táctica avanzada. Quedan por completar: negociaciones con respuesta de clubes, contratos y salarios, progresión individual, lesiones, sustituciones, temporadas y ascensos/descensos.
- La importación de valoraciones de plantilla filtra expresamente EA FC 26 y exige verificación y derechos válidos. La base actual todavía no contiene valoraciones EA FC 26 verificadas; por ello se conservan medias vacías en lugar de inventarlas.
