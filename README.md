# Pelota Caliente

Periódico digital independiente de fútbol y baloncesto.

## Qué incluye
- Portada adaptable a móvil y escritorio.
- Recogida automática de noticias RSS mediante GitHub Actions cada 15 minutos.
- Fuentes iniciales: Marca, AS, SPORT, Mundo Deportivo, BBC Sport, Sky Sports, Marca Internacional, Olé, Liga MX, ESPN NBA y Eurohoops.
- Secciones preparadas para clasificaciones, estadísticas, calendario, pronósticos y participación de lectores.
- Metadatos SEO, robots.txt, sitemap.xml y manifiesto web.

## Publicación
El repositorio está preparado para GitHub Pages desde la rama `main`. La URL esperada es:
https://alextheswimer2000-hub.github.io/pelota-caliente/

## Automatización
El flujo `.github/workflows/actualizar-noticias.yml` ejecuta `actualizar_noticias.py` y actualiza `noticias.json`.

## Datos deportivos estructurados
Las tablas oficiales, resultados, estadísticas avanzadas y predicciones necesitan un proveedor de datos con cobertura y licencia adecuadas. No se generan clasificaciones ni porcentajes ficticios. Para fútbol puede evaluarse football-data.org; revisa límites, competiciones y condiciones de uso antes de publicar o monetizar. Para baloncesto hay que seleccionar un proveedor que cubra explícitamente ACB, NBA y Euroliga.

## Comunidad
El formulario de pronósticos es una interfaz de demostración; todavía no guarda ni publica mensajes. Los comentarios públicos requieren backend, moderación, protección antispam y política de privacidad.

## Editorial y derechos
Se muestran titulares enlazados a las fuentes originales. No se copian artículos completos ni fotografías de terceros. Verifica los derechos y condiciones de cada feed antes de monetizar.

## Pronósticos
Las probabilidades y marcadores previstos deben etiquetarse como estimaciones, explicar su metodología y nunca presentarse como certezas ni recomendaciones de apuesta.

## Modo Carrera
Se está construyendo el Modo Carrera de Pelota Caliente en `modo-carrera.html`. La arquitectura y las fases están documentadas en `docs/MODO_CARRERA_ARQUITECTURA.md`. El núcleo de tablas está en `supabase/migrations/20261217194500_career_mode_core.sql`; no se importan plantillas ni medias sin una fuente verificada.


### Catálogo de Modo Carrera
El catálogo se sincroniza mediante `sincronizar_catalogo_carrera.py` y el workflow `sincronizar-catalogo-carrera.yml`. La cobertura activa confirmada en PitchAPI es LaLiga, LaLiga 2, Premier League, Championship y Champions League. Primera RFEF figura como pendiente porque no está en ese catálogo. No se inventan medias EA FC 26, edades ni fotografías autorizadas; los datos no verificados se dejan vacíos.


## Juegos arcade
- La sección independiente está en `juegos.html` y se enlaza desde la navegación de portada.
- Basket Challenge incluye partidas de 30, 60 y 90 segundos, con clasificación global por modalidad.
- Las puntuaciones se guardan en `public.basketball_scores` en Supabase. Se requiere iniciar sesión para publicar una marca; la clasificación es pública.
- La migración está en `supabase/migrations/20261217223000_basketball_scores.sql`.


## Basket Arena
- Juego independiente en `basket-arena.html`, enlazado desde la zona de Juegos.
- Canasta animada con movimiento según dificultad, lanzamiento por arrastre, modos de 30/60/90 segundos y niveles Fácil/Medio/Difícil.
- Progresión persistente en Supabase: monedas por canasta, bonus por superar objetivo, desbloqueo progresivo y tienda de balones cosméticos.
- Clasificación global separada por dificultad y duración. Las marcas se registran mediante RPC autenticadas; no se permite insertar puntuaciones directamente desde el navegador.
- Esquema y funciones: `basketball_profiles`, `basketball_runs`, `basketball_scores` y RPC de inicio/finalización/compra/equipamiento.


## Clasificaciones y equipos favoritos
- Nueva página `clasificaciones.html` con tablas calculadas desde resultados reales finalizados de las competiciones cubiertas por PitchAPI.
- La sincronización se ejecuta cada cuatro horas mediante `sincronizar_clasificaciones.py` y `.github/workflows/actualizar-clasificaciones.yml`.
- Competiciones objetivo: LaLiga, Segunda, Premier League, Championship, Serie A, Bundesliga, Ligue 1, Primeira Liga y Eredivisie, siempre que estén presentes en el catálogo del proveedor.
- PitchAPI publica partidos y resultados, no una tabla de posiciones lista; Pelota Caliente calcula PJ, G/E/P, goles, diferencia, puntos y forma a partir de los encuentros finalizados.
- Primera RFEF aparece en el selector separada en Grupo 1 y Grupo 2, y sus 40 clubes oficiales de 2026/27 ya están incluidos en el buscador de equipos. La tabla automática de esta categoría queda pendiente de una fuente de datos estable; mientras tanto se enlaza la página oficial de la RFEF.
- `equipos.html` permite buscar clubes y elegir equipo favorito. La selección se guarda en `profiles.favorite_team_id` para usuarios registrados y localmente para visitantes.
- El catálogo público de clubes se amplía con los equipos recuperados durante la sincronización de clasificaciones.

## Mejoras de Basket Arena
- Escenario de pabellón con gradas, focos, marcador LED, pista de parquet con vetas y reflejos, tablero de cristal, aro con profundidad y red trenzada.
- Se conserva el sistema de lanzamiento, movimiento de canasta, progresión, tienda, monedas y clasificación.


## Contacto y transparencia
- Contacto comercial y editorial: Pelotacaliente.contacto@gmail.com.
- Página pública de contacto: `contacto.html`.
- Criterios de fuentes, atribución, rumores y pronósticos: `criterios-editoriales.html`.
- El sitemap incluye las páginas públicas principales.

## PWA e iconos (pendiente manual)
- Todas las páginas enlazan `manifest.json`, favicon `icon.svg`, `apple-touch-icon` y registran el service worker; la caché va por `sw.js` (subir la versión al cambiar el shell).
- `icon-192.png` e `icon-512.png` están guardados como **texto base64**, no como PNG binario. El conector de GitHub de Muse solo escribe texto UTF-8 y no tiene permiso de workflows (403 al crear `.github/workflows/*`), por lo que no puede subir el binario. Mientras tanto (tanda tras PR #135) el manifest, el `apple-touch-icon` y la imagen Open Graph/Twitter apuntan al `icon.svg` válido en vez de al PNG roto: algunas redes no pintan SVG, pero ninguna pintaba el texto base64. Al arreglar los PNG hay que devolver esas tres referencias a `icon-192.png`/`icon-512.png` (manifest con 192/512/maskable, apple-touch 192, og/twitter 512 con `og:image:type` `image/png`).
- Arreglo en 1 minuto desde la web de GitHub, opción A: crear el archivo `.github/workflows/reparar-iconos-pwa.yml` pegando el contenido de `docs/reparar-iconos-pwa.yml.txt`; al guardarlo en `main` se ejecuta solo, decodifica los iconos a PNG real y los publica.
- Opción B: subir los PNG reales (192×192 y 512×512) con «Add file → Upload files» sustituyendo los actuales.
