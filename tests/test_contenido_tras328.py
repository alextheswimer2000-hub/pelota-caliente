"""Tope por medio 25 en el top-100 (MD 32/100 el 2026-12-26)."""
import pathlib
import unittest

RAIZ = pathlib.Path(__file__).resolve().parents[1]


class TestTopePorMedio(unittest.TestCase):
    def test_tope_25(self):
        fuente = (RAIZ / "actualizar_noticias.py").read_text(encoding="utf-8")
        self.assertIn("TOPE_POR_MEDIO = 25", fuente)


if __name__ == "__main__":
    unittest.main()
