"""Contratos de integración de las instrucciones tácticas de Modo Carrera."""
import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]


class CareerTacticalEffectsTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.source = (ROOT / "modo-carrera.js").read_text(encoding="utf-8")

    def test_selectores_tacticos_se_persisten_en_la_partida(self):
        block = self.source.split("async function saveCareerTactics()", 1)[1].split("function careerDatePlusYears", 1)[0]
        for field in ("formation", "mentality", "build_up", "pressing", "defensive_line"):
            self.assertIn(field + ':$("t', block)
        self.assertIn('lineup:{formation:$("tFormation").value,slots:getSelectedLineup()}', block)

    def test_todas_las_instrucciones_modifican_el_motor(self):
        block = self.source.split("function tacticModifiers", 1)[1].split("function liveSnapshotPayload", 1)[0]
        for token in ("very_defensive", "attacking", "short", "direct", "low", "high", "defensive_line", "formation", "attack:", "concede:", "drain:", "injuryRisk:"):
            self.assertIn(token, block)
        self.assertIn("const mods=tacticModifiers(m.tactics||{})", self.source)
        match = self.source.split("function generateMatchInterval", 1)[1].split("function chooseMatchDecision", 1)[0]
        self.assertIn("homeUser?mods.attack:mods.concede", match)
        self.assertIn("homeUser?mods.concede:mods.attack", match)

    def test_presion_alta_desgasta_y_el_riesgo_de_lesion_se_aplica_una_vez(self):
        drain = self.source.split("function drainMatchStamina", 1)[1].split("function pickMatchPlayer", 1)[0]
        self.assertIn("tacticModifiers(m.tactics).drain", drain)
        self.assertIn("club.id===m.userClub.id?drainFactor:1", drain)
        injury = self.source.split("function rollInjury", 1)[1].split("function advanceInjuryRecovery", 1)[0]
        self.assertIn('pressing==="high")probability*=1.35', injury)
        self.assertIn('pressing==="low")probability*=.8', injury)
        self.assertIn("tacticModifiers(m.tactics).injuryRisk", self.source)
        self.assertIn('pressing:"medium"', self.source)

    def test_reloj_del_partido_actualiza_desgaste_y_ocasion(self):
        clock = self.source.split("function startMatchClock", 1)[1].split("function stopMatchClock", 1)[0]
        self.assertIn("drainMatchStamina(m.minute)", clock)
        self.assertIn("generateMatchInterval(m.minute)", clock)


if __name__ == "__main__":
    unittest.main()
