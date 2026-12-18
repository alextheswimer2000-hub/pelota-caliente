# Guía de integraciones futuras — Pelota Caliente

## Estado actual

Este documento prepara la incorporación futura de servicios externos sin activarlos ni enviar datos a terceros.

- Comentarios: hueco reservado en portada mediante `#pc-comments-slot`. Proveedores previstos: Giscus o Disqus. Ninguno está conectado.
- Analítica: configuración central en `integraciones-futuras.js`. Proveedores previstos: Plausible, Cloudflare Web Analytics o Google Analytics 4. No hay identificadores configurados ni etiquetas activas.
- Newsletter: hueco reservado en el pie de portada mediante `#pc-newsletter-slot`. Proveedores previstos: Buttondown o Mailchimp. No hay formulario, lista ni transferencia de direcciones activa.

El archivo `integraciones-futuras.js` se carga en las páginas HTML del sitio. Sus tres integraciones están marcadas `enabled: false`; los huecos de comentarios y newsletter permanecen ocultos. El archivo no carga SDKs ni realiza peticiones a esos proveedores mientras las integraciones sigan desactivadas.

## Reglas antes de activar cualquier servicio

1. No activar un proveedor hasta que Pelota Caliente tenga cuenta, identificadores y configuración verificados.
2. Actualizar antes los textos de privacidad y cookies con el proveedor real, finalidades, datos tratados, conservación y enlaces a sus políticas.
3. Para analítica, exigir consentimiento afirmativo de la categoría `analytics`. Utilizar la API `window.PCConsent` y comprobar el comportamiento al aceptar, rechazar y retirar el consentimiento.
4. No cargar scripts de comentarios ni newsletter por el mero hecho de visitar la página. Informar al usuario antes de transferir datos al proveedor; valorar consentimiento y protección frente a cargas de terceros.
5. No incluir claves privadas, tokens de API ni secretos en JavaScript público.
6. Probar en móvil y escritorio, con consentimiento nuevo, aceptado, rechazado y revocado.

## Configuración prevista

### Comentarios
- Giscus: requiere repositorio público, GitHub Discussions habilitado, `repoId`, `category` y `categoryId`.
- Disqus: requiere `shortname` y configuración del sitio.
- Antes de mostrar comentarios, decidir moderación, normas de comunidad, tratamiento de IP y mecanismo para reportar contenido.

### Analítica
- Plausible: dominio verificado y script oficial con su atributo `data-domain`.
- Cloudflare Web Analytics: token del sitio y script oficial facilitado por Cloudflare.
- Google Analytics 4: ID de medición y configuración de Consent Mode; no basta con descargar el script, hay que inicializarlo correctamente tras el consentimiento.
- No habilitar más de un proveedor de analítica sin una razón documentada.

### Newsletter
- Buttondown: publicación/lista y formulario oficial o endpoint autorizado.
- Mailchimp: audiencia y formulario embebido oficial.
- Informar claramente de la finalidad, responsable, frecuencia, baja y política de privacidad. No añadir usuarios automáticamente ni reutilizar direcciones de contacto.

## Validación de esta fase

La preparación se considera correcta mientras:
- todos los HTML carguen `integraciones-futuras.js`;
- comentarios y newsletter no se muestren ni envíen datos;
- analítica no cargue ningún script con la configuración actual;
- la web siga funcionando si el archivo de integraciones no está disponible.

La activación real de cada servicio será una tarea separada y requerirá una nueva revisión legal y técnica.
