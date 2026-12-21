// Perfil con sesión + nombres en clasificación (fallos 2026-12-19).
// Uso: node tests/perfil-clasificacion.test.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
let fallos = 0;
const ok = (cond, msg) => { if (!cond) { fallos++; console.error('FALLO:', msg); } };

const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8')+fs.readFileSync(path.join(root, 'portada.css'), 'utf8')+fs.readFileSync(path.join(root, 'portada.js'), 'utf8')+fs.readFileSync(path.join(root, 'portada-inicio.css'), 'utf8');
// El CSS de labels (display:grid) y del switch (display:flex) pisaba [hidden].
ok(index.includes('.account-dialog [hidden]{display:none!important}'),
   'index: falta la regla [hidden] que gana a display:grid/flex');
// El correo no tenía contenedor identificable y nunca se ocultaba.
ok(index.includes('<label id="account-email-wrap">Correo electrónico'),
   'index: el correo debe tener id account-email-wrap');
// Con sesión: formulario completo y switch ocultos, editor visible.
const signedIn = index.slice(index.indexOf('function accountSetSignedIn'),
                             index.indexOf('window.addEventListener("pelota:identidad"'));
ok(signedIn.includes('accountSignedIn=true'), 'index: accountSetSignedIn debe marcar la sesión');
ok(signedIn.includes('accountForm.hidden=true'), 'index: con sesión se oculta el formulario entero');
ok(signedIn.includes('document.querySelector(".account-mode-switch").hidden=true'),
   'index: con sesión se oculta el switch de acceso');
ok(signedIn.includes('document.getElementById("account-email-wrap").hidden=true'),
   'index: con sesión se oculta el correo');
ok(signedIn.includes('document.getElementById("account-profile-editor").hidden=false'),
   'index: con sesión se muestra el editor de perfil');
// Sin sesión: registro/login intactos.
const setMode = index.slice(index.indexOf('function accountSetMode'),
                            index.indexOf('function accountShow'));
ok(setMode.includes('accountForm.hidden=false'), 'index: sin sesión el formulario vuelve a verse');
ok(setMode.includes('document.getElementById("account-email-wrap").hidden=false'),
   'index: sin sesión el correo vuelve a verse');
ok(setMode.includes('document.getElementById("account-profile-editor").hidden=true'),
   'index: sin sesión el editor queda oculto');
// Abrir «Tu perfil» con sesión conocida no repinta el registro.
const show = index.slice(index.indexOf('function accountShow'),
                         index.indexOf('function accountHide'));
ok(show.indexOf('if(accountSignedIn)') > -1 &&
   show.indexOf('if(accountSignedIn)') < show.indexOf('accountSetMode("signup")'),
   'index: accountShow debe respetar la sesión antes de pintar el registro');

const clasif = ['clasificaciones.html','clasificaciones.css','clasificaciones.js'].map(f=>fs.readFileSync(path.join(root,f),'utf8')).join('\n'); /* v93 */
// Causa raíz: el enlace a la ficha solo recibía el escudo, no el nombre.
ok(clasif.includes('link.append(...wrap.childNodes,name)'),
   'clasificaciones: el enlace a la ficha debe incluir escudo y nombre');
ok(!clasif.includes('link.append(...wrap.childNodes);'),
   'clasificaciones: queda el append sin nombre');
ok(clasif.includes('name.textContent=r.club_name||"Equipo sin nombre"'),
   'clasificaciones: el nombre sale de club_name con respaldo');
ok(clasif.includes('link.href="./equipo.html?id="'),
   'clasificaciones: se conserva el enlace a la ficha del equipo');
ok(clasif.includes('else wrap.append(name)'),
   'clasificaciones: sin ficha, el nombre también se pinta');

if (fallos) { console.error(`${fallos} fallo(s)`); process.exit(1); }
console.log('OK perfil-clasificacion: sin formulario con sesión y nombres con enlace a ficha');
