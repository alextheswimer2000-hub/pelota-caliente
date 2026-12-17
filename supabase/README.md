# Pelota Caliente Fantasy — configuración técnica

Esta carpeta contiene el esquema de base de datos del Fantasy. El esquema ya está instalado en el proyecto Supabase **Pelota Caliente** y se ha verificado que las 13 tablas están creadas con RLS activado.

## Qué prepara el esquema

- Tres competiciones independientes: LaLiga, Premier League y Champions League.
- Perfiles y equipos de usuario, con 100 M€ iniciales.
- Plantillas de hasta 11 jugadores (límite aplicado en la compra).
- Mercado compartido por competición, con ofertas diarias.
- Transacciones de compra y venta.
- Ligas privadas con código de invitación.
- Puntos por jugador y jornada.
- Políticas RLS para separar los equipos de cada usuario y reservar las operaciones sensibles al backend.

## Paso 1 — Crear la base de datos

1. Crear un proyecto en Supabase: https://supabase.com/
2. Abrir **SQL Editor**.
3. Ejecutar el contenido completo de `supabase/schema.sql`.
4. El proyecto ya está creado. La URL y la clave publicable se usan en la página web; la clave secreta se reserva para GitHub Actions. Nunca publiques la clave secreta.

## Paso 2 — Proveedor de datos

La integración en preparación utiliza PitchAPI: https://pitchapi.dev/

La documentación del proveedor anuncia un plan gratuito con 15.000 solicitudes al día, las 77 competiciones y acceso a la temporada actual y la anterior. Incluye catálogo de ligas, partidos, alineaciones, perfiles de jugadores y estadísticas por partido. La integración usa el catálogo para resolver los IDs y la temporada real de LaLiga, Premier League y Champions League; no presupone IDs numéricos ni una temporada fija.

Crear una cuenta gratuita en https://pitchapi.dev/ y generar una API key. El proveedor indica que la clave se muestra una sola vez, empieza por `pk_live_` y debe enviarse en la cabecera `X-API-KEY`. Mantenerla solo en GitHub Actions. Antes de abrir el juego al público o monetizarlo, revisar las condiciones y la cobertura real de cada competición.

## Paso 3 — Secretos de GitHub

En el repositorio, abrir **Settings → Secrets and variables → Actions → New repository secret** y crear:

- `PITCHAPI_API_KEY`: clave privada de PitchAPI (prefijo `pk_live_`).
- `SUPABASE_URL`: URL del proyecto Supabase.
- `SUPABASE_SERVICE_ROLE_KEY`: introduce aquí la **Secret API key** moderna de Supabase, la que empieza por `sb_secret_`. Se encuentra en Project Settings → API Keys → Secret keys. No uses la Publishable key (`sb_publishable_...`). El sincronizador ya admite la clave moderna. Si solo tienes la antigua `service_role` JWT, también es compatible.

No escribir estas claves en el código ni en el chat.

## Paso 4 — Actualización diaria

El workflow `.github/workflows/actualizar-fantasy.yml` está preparado para ejecutarse cada día a las 00:15 UTC y también manualmente. Si faltan secretos, el trabajo falla indicando qué secreto falta. Ejecuta `actualizar_fantasy_pitchapi.py`, que consulta la temporada actual de las tres competiciones, importa jugadores y estadísticas de temporada y crea hasta diez ofertas compartidas por competición y día.

## Límites actuales

- La página `fantasy.html` ya está conectada a Supabase Auth y a la base de datos: permite registro/inicio de sesión, crear un equipo por competición, consultar el mercado compartido y comprar/vender mediante funciones protegidas. Las fotografías se muestran desde `photo_url` cuando se sincronizan los jugadores.
- El sincronizador prepara fichas de jugadores (club, posición, fotografía y nacionalidad cuando el proveedor lo facilita), estadísticas acumuladas de la temporada actual (apariciones, minutos, valoración, goles, asistencias y tarjetas) y mercado en Supabase cuando se configure la clave de PitchAPI. Los datos no disponibles se dejan vacíos; no se inventan fotografías ni estadísticas.
- Falta configurar `PITCHAPI_API_KEY` en GitHub Actions y ejecutar una primera sincronización real. La integración aún debe validarse con la respuesta real de la API antes de considerar operativa la cobertura completa. Después habrá que calcular y probar los puntos por partido, probar el ciclo de compra/venta con usuarios reales y validar las tres competiciones. Las estadísticas de temporada importadas no sustituyen todavía al cálculo de puntos fantasy por jornada.
- Los precios iniciales son una valoración interna del juego basada en datos disponibles; no son cotizaciones oficiales.
- No se deben publicar puntuaciones hasta contrastar que los eventos y estadísticas están disponibles para la competición y temporada elegidas.

Este diseño separa la interfaz pública de las credenciales privilegiadas. La clave service_role solo se usa desde GitHub Actions/backend.
