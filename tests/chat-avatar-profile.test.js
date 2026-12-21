// El chat público usa el avatar guardado en profiles, nunca uno enviado por el cliente.
// Ejecutar: node tests/chat-avatar-profile.test.js
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

const portada = read("portada.js");
assert.ok(portada.includes('live_chat_public").select("id,display_name,message,created_at,avatar_choice")'),
  "el chat lee el avatar desde el espejo público");
assert.ok(portada.includes("live-chat-avatar") && portada.includes("m.avatar_choice"),
  "el chat pinta el avatar recibido");
assert.ok(portada.includes("identity?.avatar"),
  "el mensaje propio muestra la identidad local mientras llega realtime");

const migration = read("supabase/migrations/20261221231000_chat_avatar_desde_perfil.sql");
assert.ok(migration.includes("alter table public.live_chat_public"),
  "la migración amplía el espejo público");
assert.ok(migration.includes("from public.profiles p"),
  "el avatar se obtiene desde profiles");
assert.ok(migration.includes("create or replace function public.sync_live_chat_public()"),
  "el trigger sincroniza avatar en insert/update");
assert.ok(migration.includes("check (avatar_choice in"),
  "la base de datos limita el catálogo de avatares");
assert.ok(!migration.includes("new.avatar_choice"),
  "el trigger no confía en un avatar enviado por el cliente");
console.log("chat-avatar-profile.test.js OK");
