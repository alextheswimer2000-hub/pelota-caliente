"""Regresión de integridad para el cierre de fichajes en Modo Carrera."""
import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]


class CareerTransferIntegrityTests(unittest.TestCase):
    def test_presupuestos_se_guardan_antes_de_cambiar_al_jugador(self):
        source = (ROOT / "modo-carrera.js").read_text(encoding="utf-8")
        block = source.split("const contractUntil=new Date();contractUntil.setFullYear(contractUntil.getFullYear()+years);", 1)[1].split('if(ch&&ch.active)', 1)[0]
        self.assertLess(block.index('update(buyerAfter)'), block.index('update(sellerAfter)'))
        self.assertLess(block.index('update(sellerAfter)'), block.index('update({club_id:buyer.id,weekly_wage:weeklyWage'))
        self.assertIn('.eq("save_id",saveId)', block)
        self.assertIn('.select("id").maybeSingle()', block)
        self.assertIn("||!buyerUpdated", block)
        self.assertIn("||!sellerUpdated", block)
        self.assertIn("||!playerUpdated", block)

    def test_fallo_del_club_vendedor_restaura_comprador(self):
        source = (ROOT / "modo-carrera.js").read_text(encoding="utf-8")
        self.assertIn('if(sellerError||!sellerUpdated){', source)
        self.assertIn('update(buyerBefore).eq("id",buyer.id).eq("save_id",saveId)', source)

    def test_fallo_al_mover_jugador_restaura_ambos_presupuestos(self):
        source = (ROOT / "modo-carrera.js").read_text(encoding="utf-8")
        block = source.split('if(playerError||!playerUpdated){', 1)[1].split('sellingClub.budget=sellerAfter.budget;', 1)[0]
        self.assertIn('update(buyerBefore)', block)
        self.assertIn('update(sellerBefore)', block)
        self.assertIn('markOfferPending("pending_player_update")', block)

    def test_no_se_marca_fichaje_completado_antes_de_confirmar_cambios(self):
        source = (ROOT / "modo-carrera.js").read_text(encoding="utf-8")
        block = source.split("const contractUntil=new Date();contractUntil.setFullYear(contractUntil.getFullYear()+years);", 1)[1].split('if(ch&&ch.active)', 1)[0]
        self.assertLess(block.index('update({club_id:buyer.id,weekly_wage:weeklyWage'), block.index('sellingClub.budget=sellerAfter.budget;'))


if __name__ == "__main__":
    unittest.main()
