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
