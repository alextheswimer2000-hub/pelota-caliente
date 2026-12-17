# Pelota Caliente Fantasy — configuración técnica

Esta carpeta contiene el esquema inicial de base de datos. El Fantasy aún no es multijugador hasta que se cree y conecte un proyecto Supabase.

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
4. En Project Settings → API, copiar la Project URL y la clave **service_role**. La service_role es privada: nunca debe ponerse en el HTML ni compartirse públicamente.

## Paso 2 — Proveedor de datos

La primera integración utiliza API-Football (API-Sports): https://www.api-football.com/

Su plan gratuito publica 100 solicitudes diarias y acceso a los endpoints de jugadores, estadísticas, partidos y eventos, con limitaciones de temporadas. El script consulta un máximo de tres páginas por competición (hasta nueve solicitudes diarias para sincronizar las tres listas).

Crear una cuenta y guardar la clave de API. Antes de abrir el juego al público o monetizarlo, revisar las condiciones de licencia y reutilización comercial del proveedor.

## Paso 3 — Secretos de GitHub

En el repositorio, abrir **Settings → Secrets and variables → Actions → New repository secret** y crear:

- `API_FOOTBALL_KEY`: clave privada de API-Football.
- `SUPABASE_URL`: URL del proyecto Supabase.
- `SUPABASE_SERVICE_ROLE_KEY`: clave privada service_role de Supabase.

No escribir estas claves en el código ni en el chat.

## Paso 4 — Actualización diaria

El workflow `.github/workflows/actualizar-fantasy.yml` está preparado para ejecutarse cada día a las 00:15 UTC y también manualmente. Si faltan secretos, el trabajo se omite. Ejecuta `actualizar_fantasy.py`, que sincroniza jugadores y crea diez ofertas por competición para el día.

## Límites actuales

- La página `fantasy.html` es un prototipo local de interfaz: usa datos de ejemplo y guarda el equipo solo en el navegador.
- El sincronizador prepara fichas de jugadores (edad, nacionalidad, club, posición, foto y disponibilidad cuando el proveedor lo facilita), estadísticas acumuladas de temporada (partidos, titularidades, minutos, valoración, goles, asistencias y tarjetas) y mercado en Supabase cuando se configuren los secretos.
- Aún falta conectar la interfaz con Supabase Auth y las funciones RPC, incorporar los datos individuales de cada partido para calcular puntos definitivos, probar el ciclo de compra/venta con usuarios reales y validar la cobertura de las tres competiciones. Las estadísticas de temporada que se importan ahora no sustituyen todavía al cálculo de puntos fantasy por jornada.
- Los precios iniciales son una valoración interna del juego basada en datos disponibles; no son cotizaciones oficiales.
- No se deben publicar puntuaciones hasta contrastar que los eventos y estadísticas están disponibles para la competición y temporada elegidas.

Este diseño separa la interfaz pública de las credenciales privilegiadas. La clave service_role solo se usa desde GitHub Actions/backend.
