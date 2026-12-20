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

    def test_mejor_once_clasifica_laterales_y_extremos_en_su_linea(self):
        source = (ROOT / "modo-carrera.js").read_text(encoding="utf-8")
        self.assertIn("const group=plannerPositionGroup(position);", source)
        groups = source.split("function plannerPositionGroup(position)", 1)[1].split("\n}", 1)[0]
        self.assertIn("LD|LI|RB|LB|LATERAL", groups)
        self.assertIn("EI|ED|EXT|WING", groups)

    def test_carga_usa_el_indice_original_de_cada_posicion(self):
        source = (ROOT / "modo-carrera.js").read_text(encoding="utf-8")
        self.assertIn('slot.slot===undefined||slot.slot===null?index:Number(slot.slot)', source)
        self.assertIn('selected[slotIndex]=slot.player_id||""', source)
        self.assertIn('Array.from({length:formationSlots.length},()=>"")', source)

    def test_estado_vacio_se_guarda_en_la_partida(self):
        source = (ROOT / "modo-carrera.js").read_text(encoding="utf-8")
        self.assertIn('lineup_cleared:lineupCleared', source)
        self.assertIn('let lineupCleared=!!savedPlanner.lineup_cleared;', source)


if __name__ == "__main__":
    unittest.main()
