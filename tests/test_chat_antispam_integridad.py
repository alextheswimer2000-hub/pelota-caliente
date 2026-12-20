"""Chat anti-spam: la fecha la pone el servidor y borrar no reinicia frenos.

Regresion de la migracion 20261220080000: el cliente con sesion podia
insertar en live_chat_messages con created_at en el pasado (saltaba el
freno de 5 s, el de duplicado y el de volumen) o en el futuro (mensaje
clavado arriba del espejo publico), y borrar su ultimo mensaje para
repostear sin esperar. El guardia ahora fuerza created_at = now() y
mira un registro privado de intentos que no se borra con el mensaje.
"""
import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
MIGRATION = ROOT / "supabase" / "migrations" / "20261220080000_chat_antispam_integridad.sql"


class ChatAntispamIntegridadTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.sql = MIGRATION.read_text(encoding="utf-8")

    def test_servidor_pone_la_fecha(self):
        self.assertIn("new.created_at := now();", self.sql)

    def test_registro_privado_sin_grants(self):
        self.assertIn("create table if not exists public.live_chat_rate_log", self.sql)
        self.assertIn("enable row level security", self.sql)
        self.assertIn(
            "revoke all on table public.live_chat_rate_log from anon, authenticated",
            self.sql,
        )

    def test_frenos_miran_el_registro_no_los_mensajes(self):
        self.assertIn("from public.live_chat_rate_log", self.sql)
        self.assertNotIn("from public.live_chat_messages\n  where user_id", self.sql)

    def test_solo_hash_del_texto(self):
        self.assertIn("pg_catalog.md5(lower(new.message))", self.sql)

    def test_guardia_security_definer_con_search_path(self):
        self.assertIn("security definer", self.sql)
        self.assertIn("set search_path to ''", self.sql)

    def test_nombre_publico_sigue_siendo_el_username(self):
        self.assertIn("from public.profiles p", self.sql)
        self.assertIn("new.display_name := left(chosen_name, 32);", self.sql)


if __name__ == "__main__":
    unittest.main()
