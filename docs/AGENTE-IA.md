# Agente IA de Pelota Caliente

Chat flotante de fútbol en las páginas principales (botón «IA»). Responde con
datos del sitio (marcadores, clasificaciones, resúmenes y fichajes), explica
partidos y ayuda con el Fantasy y la porra.

## Cómo funciona

- `agente-ia.js` + `agente-ia.css`: widget en el navegador. Se carga diferido
  desde `navegacion.js`. No contiene ninguna clave.
- `supabase/functions/agente-ia/index.ts`: Edge Function que valida origen,
  limita preguntas (20/hora por IP, 400/hora global), reúne contexto de los
  JSON públicos del sitio y llama a Cloudflare Workers AI, el mismo proveedor
  de los resúmenes editoriales (`generar_resumenes_ia.py`).
- La agenda de partidos entra **completa y determinista** en el contexto:
  fusiona `datos_marcadores.json` (ventana con BDFutbol), `datos_deportivos.json`
  (resultados frescos) y `datos_proximos.json`, normaliza competiciones
  («Primera Division» = LaLiga, sin duplicados BDFutbol con fecha de jornada)
  y lista todos los partidos del día/competición pedidos en hora de Madrid.
  Antes el contexto puntuaba palabras sueltas y «partidos de hoy en LaLiga»
  recibía solo los primeros del día (citaba 1 de 4).

## Activación (una sola vez)

La clave de Cloudflare hoy vive solo en los secretos de GitHub Actions y esos
valores no se pueden leer ni copiar desde fuera. Para activar el agente hay
que pegar los mismos dos valores en Supabase:

1. Supabase → proyecto «Pelota caliente» → Edge Functions → Secrets.
2. Añadir `CLOUDFLARE_ACCOUNT_ID` con el ID de cuenta de Cloudflare.
3. Añadir `CLOUDFLARE_API_TOKEN` con un token con permiso Workers AI
   (puede ser el mismo que usa GitHub Actions, copiado desde Cloudflare).
4. Opcional: `CLOUDFLARE_AI_MODEL` si se quiere otro modelo
   (por defecto `@cf/zai-org/glm-4.7-flash`).

Sin esos secretos la función responde `503 configured:false` y el widget
muestra el aviso; no se gasta nada.

## Límites y seguridad

- Solo acepta peticiones desde el dominio de la web (CORS cerrado).
- Pregunta máxima de 600 caracteres e historial recortado en servidor.
- El prompt prohíbe inventar cifras: si el dato no está en el contexto del
  sitio, el agente debe decirlo. En la porra no garantiza resultados.
