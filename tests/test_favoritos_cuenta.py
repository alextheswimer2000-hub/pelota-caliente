"""Los favoritos de usuarios autenticados deben proceder de su perfil."""
import pathlib
import unittest

RAIZ = pathlib.Path(__file__).resolve().parents[1]


class FavoritosCuentaTests(unittest.TestCase):
    def test_portada_no_importa_favoritos_locales_en_sesion(self):
        cuenta = (RAIZ / "cuenta.js").read_text(encoding="utf-8")
        self.assertIn("No recuperar localStorage", cuenta)
        self.assertNotIn('localStorage.getItem("pelota-caliente-favorite-teams")', cuenta)

    def test_selector_usa_perfil_y_no_mezcla_sesiones(self):
        equipos = (RAIZ / "equipos.js").read_text(encoding="utf-8")
        self.assertIn('favoriteIds=Array.isArray(profile?.favorite_team_ids)&&profile.favorite_team_ids.length?profile.favorite_team_ids:(profile?.favorite_team_id?[profile.favorite_team_id]:[])', equipos)
        self.assertIn("no importar favoritos locales que podrían ser de otra sesión", equipos)
        self.assertIn("const previous=[...favoriteIds]", equipos)
        self.assertIn("favoriteIds=previous", equipos)


if __name__ == "__main__":
    unittest.main()
