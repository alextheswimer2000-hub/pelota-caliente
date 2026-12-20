"""Regresión de integridad para renovaciones de contratos en Modo Carrera."""
import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]


class CareerContractRenewalTests(unittest.TestCase):
    def test_renovacion_verifica_que_jugador_y_club_existen(self):
        source = (ROOT / "modo-carrera.js").read_text(encoding="utf-8")
        block = source.split("async function renewPlayerContract", 1)[1].split("function estimatedPlayerValue", 1)[0]
        self.assertIn('.eq("save_id",saveId).select("id").maybeSingle()', block)
        self.assertIn("||!playerUpdated", block)
        self.assertIn("||!clubUpdated", block)
        self.assertIn("playerError?.message", block)

    def test_fallo_de_presupuesto_revierte_contrato_en_la_misma_partida(self):
        source = (ROOT / "modo-carrera.js").read_text(encoding="utf-8")
        block = source.split("async function renewPlayerContract", 1)[1].split("function estimatedPlayerValue", 1)[0]
        self.assertIn('update({weekly_wage:storedWage,contract_until:player.contract_until}).eq("id",player.id).eq("save_id",saveId)', block)
        self.assertIn("rollback.error", block)


if __name__ == "__main__":
    unittest.main()
