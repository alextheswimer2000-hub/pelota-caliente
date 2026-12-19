# Cuentas y autenticación

Pelota Caliente usa Supabase Auth real (registro, confirmación por correo, inicio de sesión y recuperación de contraseña) en la portada y en los tres juegos. Las contraseñas no se guardan en el navegador; solo se conserva el token de sesión de Supabase. El nombre público es el username elegido, nunca el correo.
