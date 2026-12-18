# Pelota Caliente Fantasy — configuración técnica

Esta carpeta contiene el esquema y las migraciones de Supabase del Fantasy. El proyecto **Pelota Caliente** está conectado y dispone de mercado, jornadas, puntos por partido y ajustes persistentes de cada equipo.

## Qué incluye

- Tres competiciones independientes: LaLiga, Premier League y Champions League.
- Perfiles y equipos de usuario, con 100 M€ iniciales.
- Plantillas de hasta 11 jugadores y mercado compartido.
- Compra y venta protegidas mediante funciones de base de datos.
- Ligas privadas y clasificación global.
- Estadísticas de temporada y puntuaciones por futbolista y partido.
- Jornadas registradas en `fantasy_rounds` y puntos desglosados en `player_match_points`.
- Ajustes por equipo en `fantasy_team_settings`: formación, once titular, capitán y táctica.
- RLS para que cada manager solo gestione sus propios ajustes y equipos.

## Proveedor y sincronización

El sincronizador usa PitchAPI desde GitHub Actions. Lee la API key y las credenciales de Supabase exclusivamente desde secretos de GitHub; nunca se guardan en los archivos del repositorio.

El workflow `.github/workflows/actualizar-fantasy.yml` se ejecuta diariamente a las 00:15 UTC o manualmente. Para cada competición analiza los ocho partidos finalizados más recientes disponibles, importa los datos de jugadores y guarda las métricas de partido que el proveedor realmente entrega. Las jornadas se agrupan con el identificador de jornada del proveedor cuando está disponible; si no, se usa una etiqueta de partido y fecha.

## Reglas actuales de puntuación

- Participar: +2 puntos.
- Jugar 60 minutos o más: +1 adicional.
- Gol: portero/defensa +6, centrocampista +5, delantero +4.
- Asistencia: +3.
- Amarilla: −1; roja: −3; gol en propia puerta: −2.
- Portero: +1 por cada tres paradas; penalti parado +5.
- Penalti fallado: −2.
- Portería a cero: +4 para porteros/defensas cuando la fuente aporta ese dato.
- Capitán: +50% sobre sus puntos del once.
- Bonus táctico: posesión +5% a centrocampistas; contraataque +5% a delanteros; presión +3% a centrocampistas/delanteros; bloque bajo +5% a porteros/defensas.
- Intensidad alta: +2% al once; conservadora: −2%.

Solo se puntúan estadísticas reconocidas y explícitas del proveedor. No se inventan minutos, eventos ni datos ausentes. Los puntos finales se recalculan en servidor y alimentan `fantasy_teams.total_points`, por lo que sirven también para las clasificaciones globales y privadas.

## Base de datos

- `schema.sql`: esquema completo para una instalación nueva.
- `migrations/`: cambios incrementales aplicados al proyecto conectado.
- La migración `20261218040000_career_match_event_retry_keys.sql` añade claves estables a eventos y decisiones del partido para que un reintento tras una respuesta de red perdida no duplique registros.
- La migración `20261218050000_career_match_retry_keys_full_unique.sql` deja los índices de esas claves como índices únicos no parciales, compatibles con `ON CONFLICT` de PostgREST.
- La migración `20261218030000_career_weekly_training_focus_validation.sql` amplía la validación del entrenamiento semanal para aceptar todos los enfoques individuales y colectivos del planificador.
- La migración `20261218010000_fantasy_lineups_and_scoring.sql` crea los ajustes persistentes, sus políticas RLS y el recálculo seguro de puntos.
- La migración `20261218020000_fantasy_recalculate_on_points_change.sql` recalcula automáticamente los totales y las clasificaciones al insertar, corregir o eliminar puntos de partido; usa triggers por sentencia para evitar recálculos repetidos durante importaciones masivas.
- La función `recalculate_fantasy_points` solo es ejecutable por `service_role`; la página web no puede modificar directamente las puntuaciones globales.

## Estado y límites conocidos

- La sincronización ya ha guardado jornadas y puntos para las tres competiciones. La cobertura se limita por ahora a los ocho partidos finalizados más recientes de cada competición en cada ejecución.
- La página permite consultar puntos por jornada, desglose por jugador y bonus de capitán/táctica.
- La alineación, formación, capitán y tácticas se guardan en la cuenta del manager y se usan en el cálculo global.
- El equipo que existe actualmente en la base de datos todavía no tiene jugadores fichados ni ajustes de alineación; por eso su puntuación total permanece en cero hasta que se complete y guarde un once.
- Los precios del mercado son valoraciones internas, no cotizaciones oficiales.
