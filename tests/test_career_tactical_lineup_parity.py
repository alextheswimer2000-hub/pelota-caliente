"""Regresión de paridad entre el once táctico visible y el simulador."""
import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]


class CareerTacticalLineupParityTests(unittest.TestCase):
    def test_editor_y_simulador_comparten_resolvedor_de_once(self):
        source = (ROOT / "modo-carrera.js").read_text(encoding="utf-8")
        self.assertIn("function resolveTacticalLineup(tactic,players,formationOverride=null)", source)
        self.assertIn("resolveTacticalLineup(tactic,players,formation)", source)
        self.assertIn("resolveTacticalLineup(tactics,fitSquad)", source)

    def test_el_resolvedor_rellena_huecos_sin_repetir_ni_usar_lesionados(self):
        source = (ROOT / "modo-carrera.js").read_text(encoding="utf-8")
        block = source.split("function resolveTacticalLineup", 1)[1].split("function renderLineupBuilder", 1)[0]
        self.assertIn("players.filter(player=>!isPlayerInjured(player))", block)
        self.assertIn("if(!player)player=eligible.find(candidate=>!used.has(String(candidate.id)))||null", block)
        self.assertIn("used.add(String(player.id))", block)
        self.assertIn("String(candidate.id)===String(stored)", block)

    def test_fuerza_inicial_usa_el_mismo_once_resuelto_que_el_motor(self):
        source = (ROOT / "modo-carrera.js").read_text(encoding="utf-8")
        block = source.split("function positionalStrength", 1)[1].split("async function saveCareerTactics", 1)[0]
        self.assertIn("resolveTacticalLineup(tactic,fitSquad)", block)
        self.assertIn("resolved.map(slot=>slot.player).filter(Boolean).slice(0,11)", block)
        self.assertNotIn("selected.length>=7", block)
    def test_el_motor_no_sustituye_un_once_parcial_por_otro_ordenado_por_media(self):
        source = (ROOT / "modo-carrera.js").read_text(encoding="utf-8")
        block = source.split("async function simulateNextMatch", 1)[1].split("// Restaura un partido", 1)[0]
        self.assertIn("resolved.map(slot=>slot.player).filter(Boolean).slice(0,11)", block)
        self.assertNotIn("selected.length>=7?selected.slice(0,11):available.slice(0,11)", block)


if __name__ == "__main__":
    unittest.main()
