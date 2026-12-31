"""Regresión de respaldo offline y pestañas perezosas en portada."""
import pathlib
import unittest

RAIZ = pathlib.Path(__file__).resolve().parents[1]


class PortadaResilienciaTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.js = (RAIZ / "portada.js").read_text(encoding="utf-8")

    def test_respaldo_local_de_noticias_hasta_siete_dias(self):
        self.assertIn('pc_news_cache_v1', self.js)
        self.assertIn('Date.now()-cached.savedAt<7*24*60*60*1000', self.js)
        self.assertIn('Noticias guardadas · puede que no estén actualizadas', self.js)

    def test_paneles_ocultos_no_se_desocultan_al_preparar_contenido(self):
        self.assertIn('const panel=el.closest("[data-basket-panel]")', self.js)
        self.assertIn('if(!panel)target.hidden=false', self.js)
        self.assertIn('if(panel)paint(id,[])', self.js)

    def test_carga_de_proximos_partidos_tiene_timeout(self):
        self.assertIn('setTimeout(()=>controller.abort(),10000)', self.js)
        self.assertIn('load();loadFavoriteTeamOnHome();loadMatches();', self.js)

    def test_marcadores_en_directo_tienen_timeout_y_fallback_independiente(self):
        self.assertIn('setTimeout(()=>{if(token===requestToken)liveRequestController?.abort()},12000)', self.js)
        self.assertIn('setTimeout(()=>fallbackController.abort(),10000)', self.js)
        self.assertIn('finally{clearTimeout(requestTimer);if(token===requestToken)liveRequestInFlight=false}', self.js)

    def test_favoritos_autenticados_proceden_del_perfil(self):
        self.assertIn('let ids=[],authenticated=false', self.js)
        self.assertIn('if(!authenticated)', self.js)
        self.assertIn('if(profileError)throw profileError', self.js)
        self.assertIn('Nunca mezclar los favoritos locales que podrían ser de otra sesión', self.js)

    def test_fabrizio_no_se_presenta_como_resumen_propio(self):
        self.assertIn(r'const esFabrizio=/fabrizio\s+romano/i', self.js)
        self.assertIn('Publicación original de Fabrizio Romano.', self.js)
        self.assertIn('if(n.resumen_propio&&!esFabrizio)', self.js)


if __name__ == "__main__":
    unittest.main()
