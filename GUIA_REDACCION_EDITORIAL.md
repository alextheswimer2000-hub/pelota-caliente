# Flujo de redacción editorial de Pelota Caliente

## Objetivo
Publicar resúmenes propios de 2–3 frases, redactados en español y basados en la publicación original enlazada. No se copian descripciones de RSS ni párrafos de otros medios.

## Cómo incorporar un resumen
1. Abre `cola_editorial.json` y elige una noticia pendiente.
2. Abre el enlace original y contrasta los datos relevantes. Si el artículo no es accesible o no aporta información suficiente, no redactes ni publiques un resumen.
3. Escribe 2–3 frases originales, normalmente entre 80 y 450 caracteres. Distingue hechos confirmados de rumores y atribuye las declaraciones cuando corresponda.
4. En `resumenes_editoriales.json`, añade un objeto dentro de `resumenes` con el enlace exacto y el texto aprobado:

```json
{
  "resumenes": [
    {
      "enlace": "https://medio-original.example/noticia",
      "resumen_propio": "Resumen original de dos o tres frases, redactado tras contrastar la publicación."
    }
  ]
}
```

5. Guarda el cambio en la rama `main`. El flujo de GitHub Actions volverá a sincronizar las noticias y aplicará el resumen a la tarjeta correspondiente.
6. Comprueba la ejecución de «Actualizar noticias de fútbol» en la pestaña Actions. Si falla, no des por publicado el resumen.

## Criterios de calidad
- No copiar ni parafrasear frase por frase el texto del medio.
- No añadir cifras, fechas, lesiones, declaraciones o acuerdos que no estén confirmados en la fuente.
- Mantener la atribución y el estado de confirmación: un rumor no se convierte en noticia oficial.
- No usar frases vacías como «gran noticia para el equipo».
- Si hay versiones contradictorias, indicarlo expresamente y no presentar una versión como definitiva.
- Mantener el resumen breve, claro y útil: qué ha ocurrido, a quién afecta y por qué importa.

## Automatización y límites
- El recolector crea automáticamente una cola de hasta 20 noticias sin resumen en `cola_editorial.json`.
- El registro `resumenes_editoriales.json` es la fuente de verdad para los resúmenes aprobados.
- Los resúmenes se conservan al actualizar los RSS mientras se mantenga el mismo enlace original.
- La cola no redacta automáticamente: no hay un modelo de IA externo ni una API de pago conectados.

## Sistema diario (actualizado 2026-12-19)
- El workflow existente «Actualizar noticias de fútbol» corre cada 15 minutos, regenera `noticias.json`/`cola_editorial.json` y ejecuta `generar_resumenes_ia.py` con Cloudflare AI: lee el artículo original, redacta 2–3 frases propias y solo publica si valida longitud y base suficiente.
- Suelo por ejecución en el script: hasta 16 artículos revisados y 10 resúmenes nuevos, priorizando las noticias más recientes con enlace directo. Vídeos, directos en vivo y enlaces indirectos de Google News no consumen hueco.
- Objetivo de cobertura: que cada noticia visible tenga resumen propio; las que el medio bloquea o no aporta texto suficiente quedan pendientes y se reintentan en ejecuciones siguientes, nunca se inventa el resumen.
- Revisión humana diaria recomendada: mirar `total_con_resumen_propio`/`pendientes_de_resumen` en `noticias.json` y completar a mano desde `cola_editorial.json` las destacadas que la IA no pudo leer.

## Pipeline v2 (2026-12-19, tras PR #101)

- Cobertura al arrancar el frente: 36/100, subiendo a 46/100 en la
  ejecución de las 12:35 UTC. El cuello de botella no era la cuota de
  IA: era el lote fijo de 16 artículos (si 10 fallaban, solo salían 6
  resúmenes) y reintentar siempre los mismos medios que bloquean.
- Ahora se escanea hasta generar la cuota (10) o 40 intentos / 8 min,
  con memoria de fallos por URL en `progreso_revision.fallos` (espera
  3-24 h según motivo) y guardado incremental atómico tras cada
  resumen.
- Validación programática antes de publicar: longitud, cierre, sin
  copia literal (8 palabras seguidas del original) y sin cifras que no
  aparezcan en titular/texto original; un reintento guiado por el
  motivo. Un 429 de la fuente ya no se confunde con cuota de IA.
- Extracción: párrafos sin ruido (cookies/suscripciones), JSON-LD y
  JSON incrustado, y versión AMP del mismo artículo si el texto es
  insuficiente.
- Diagnóstico honesto en `noticias.json.diagnostico_resumenes`:
  pendientes resumibles frente a no resumibles automáticos (directos
  en vivo, vídeos/galerías, enlaces indirectos de Google News,
  páginas de datos). Esos últimos no reciben resumen inventado; la
  cobertura realista se mide sobre los resumibles.
- El recolector deduplica tras resolver Google News (enlace canónico
  sin parámetros de seguimiento y titular sin sufijo del medio): el
  mismo artículo ya no entra dos veces dejando una copia sin resumen.

## Pipeline v3 (2026-12-19, tanda A contenido/RFEF)

- **Cifras en palabras**: la validación ya no solo mira dígitos.
  «Tres goles», «treinta y cinco millones», «thirty-five», ordinales
  («segundo») y colectivos («doblete») cuentan como cifra y deben
  estar respaldados por el titular o el texto original, en dígitos o
  en palabras y en español o inglés. «Un/una» no cuenta (artículo).
- **Segunda pasada**: si tras escanear los pendientes no se completa
  la cuota de la ejecución, los artículos que fallaron validación o
  salieron no publicables se reintentan en la misma ejecución con
  instrucción guiada por el motivo, sin releer la fuente. Solo si la
  segunda pasada también falla se registra la espera por URL.
- **Diagnóstico coherente**: `actualizar_noticias.py` y
  `generar_resumenes_ia.py` usan el mismo filtro de no resumibles y
  la misma forma de `diagnostico_resumenes`, de modo que siempre
  cuadra: total = con resumen propio + pendientes resumibles +
  no resumibles automáticos. Incluye `cobertura_sobre_resumibles_pct`
  y el detalle de la segunda pasada en `ultima_ejecucion`. El
  recolector ya no borra el diagnóstico ni la última ejecución.
- **Alias RFEF 130/130**: las tablas Primera/Segunda RFEF enlazan la
  ficha de los 130 clubes. Faltaban Barça Atlètic, C. A. Osasuna
  Promesas, U. D. Logroñés "B" y Atlético Albacete (126/130); la
  lista cerrada de alias vive en `clasificaciones.html`,
  `equipo.html` y `sincronizar_clasificaciones.py` (que además
  publica el nombre canónico en `club_short_name`). Sin matching
  difuso: SD Logroñés y UD Logroñés siguen siendo clubes distintos.
  La página de clasificaciones muestra «N/N con ficha enlazada».

## Pipeline v4 (2026-12-19, tanda A v2 tras la PR #114)

- **Cifras, segunda vuelta**: «50 por ciento» ya no exige un 100
  inventado; «millones de euros» sin cantidad es vago y no exige un
  millón exacto («un millón» y «medio millón» sí cuentan);
  femeninas y compuestos («doscientas», «treinta y una»,
  «cuarenta y un millones», «veintiuna») cuentan; colectivos
  («docena», «media docena», «hat-trick», «póker», «manita»)
  cuentan; separadores es/en («1.000», «1,000», «35,5»,
  «35.5 million») se leen bien; y el periodo o la competición
  («segunda parte», «Primera RFEF», «second half») no son una cifra
  que haya que respaldar.
- **No resumibles**: también «minuto a minuto», directos con el
  titular empezando por «Directo», liveblogs y rutas `/watch/` o
  `/multimedia/`, con el mismo filtro espejo en recolector y
  generador.
- **Segunda pasada sin penalizar**: el tope de artículos revisados
  ya no impide la segunda pasada, y si esta no se hace por cuota de
  IA, tiempo o cuota de resúmenes completa, el artículo no recibe
  espera ni cuenta como descarte: consta como
  `aplazados_segunda_pasada` en `ultima_ejecucion` y se reintenta
  en la siguiente ejecución. `en_espera_omitidos` es el total en
  espera al empezar, no solo los alcanzados por el escaneo.
- **Alias RFEF en las cuatro listas**: `sincronizar_bdfutbol.py`
  tenía 30 alias frente a 34 en `clasificaciones.html`,
  `equipo.html` y `sincronizar_clasificaciones.py`; al volver la
  cuota BDFutbol habría creado duplicados de Barça Atlètic,
  Osasuna Promesas, UD Logroñés B y Atlético Albacete. Ahora las
  cuatro listas son idénticas y el test lo exige. En `equipo.html`
  la fila de clasificación también casa por `club_short_name` y
  su alias, y un `provider_club_id` vacío en ambos lados ya no
  casa con la primera fila de la tabla.
