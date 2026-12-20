"""Regresión de acciones del planificador de plantilla en Modo Carrera."""
import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]


class CareerSquadPlannerTests(unittest.TestCase):
    def test_vaciar_once_no_activa_autorrelleno(self):
        source = (ROOT / "modo-carrera.js").read_text(encoding="utf-8")
        self.assertIn('lineupCleared=true;autoFillMissing=false;draw()', source)
        self.assertIn('if(!autoFillMissing)return "";', source)

    def test_rellenar_once_activa_autorrelleno(self):
        source = (ROOT / "modo-carrera.js").read_text(encoding="utf-8")
        self.assertIn('lineupCleared=false;autoFillMissing=true;draw()', source)
        self.assertIn('if(!autoFillMissing)return "";', source)

    def test_estado_vacio_se_guarda_en_la_partida(self):
        source = (ROOT / "modo-carrera.js").read_text(encoding="utf-8")
        self.assertIn('lineup_cleared:lineupCleared', source)
        self.assertIn('let lineupCleared=!!savedPlanner.lineup_cleared;', source)


if __name__ == "__main__":
    unittest.main()
