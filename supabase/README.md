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

La primera integración utiliza API-Football (API-Sports): https://www.api-football.com/

Su plan gratuito publica 100 solicitudes diarias y acceso a los endpoints de jugadores, estadísticas, partidos y eventos, con limitaciones de temporadas. El script consulta un máximo de tres páginas por competición (hasta nueve solicitudes diarias para sincronizar las tres listas).

Crear una cuenta y guardar la clave de API. Antes de abrir el juego al público o monetizarlo, revisar las condiciones de licencia y reutilización comercial del proveedor.

## Paso 3 — Secretos de GitHub

En el repositorio, abrir **Settings → Secrets and variables → Actions → New repository secret** y crear:

- `API_FOOTBALL_KEY`: clave privada de API-Football.
- `SUPABASE_URL`: URL del proyecto Supabase.
- `SUPABASE_SERVICE_ROLE_KEY`: introduce aquí la **Secret API key** moderna de Supabase, la que empieza por `sb_secret_`. Se encuentra en Project Settings → API Keys → Secret keys. No uses la Publishable key (`sb_publishable_...`). El sincronizador ya admite la clave moderna. Si solo tienes la antigua `service_role` JWT, también es compatible.

No escribir estas claves en el código ni en el chat.

## Paso 4 — Actualización diaria

El workflow `.github/workflows/actualizar-fantasy.yml` está preparado para ejecutarse cada día a las 00:15 UTC y también manualmente. Si faltan secretos, el trabajo se omite. Ejecuta `actualizar_fantasy.py`, que sincroniza jugadores y crea diez ofertas por competición para el día.

## Límites actuales

- La página `fantasy.html` ya está conectada a Supabase Auth y a la base de datos: permite registro/inicio de sesión, crear un equipo por competición, consultar el mercado compartido y comprar/vender mediante funciones protegidas. Las fotografías se muestran desde `photo_url` cuando se sincronizan los jugadores.
- El sincronizador prepara fichas de jugadores (edad, nacionalidad, club, posición, foto y disponibilidad cuando el proveedor lo facilita), estadísticas acumuladas de temporada (partidos, titularidades, minutos, valoración, goles, asistencias y tarjetas) y mercado en Supabase cuando se configuren los secretos.
- Falta configurar los secretos `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` en GitHub Actions para que comience la sincronización automática. Después habrá que incorporar estadísticas individuales por partido para calcular puntos definitivos, probar el ciclo de compra/venta con usuarios reales y validar la cobertura de las tres competiciones. Las estadísticas de temporada importadas no sustituyen todavía al cálculo de puntos fantasy por jornada.
- Los precios iniciales son una valoración interna del juego basada en datos disponibles; no son cotizaciones oficiales.
- No se deben publicar puntuaciones hasta contrastar que los eventos y estadísticas están disponibles para la competición y temporada elegidas.

Este diseño separa la interfaz pública de las credenciales privilegiadas. La clave service_role solo se usa desde GitHub Actions/backend.
