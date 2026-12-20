from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1]


class BasketArenaBalanceSyncTests(unittest.TestCase):
    def test_basket_arena_notifies_shared_identity_after_balance_render(self):
        source = (ROOT / "basket-arena.js").read_text(encoding="utf-8")
        wallet = source.split("function renderWallet()", 1)[1].split("\nfunction ", 1)[0]
        self.assertIn("pelota:refresh-points", wallet)

    def test_shared_account_listens_and_debounces_balance_refresh(self):
        source = (ROOT / "cuenta.js").read_text(encoding="utf-8")
        self.assertIn('window.addEventListener("pelota:refresh-points"', source)
        self.assertIn("clearTimeout(identityRefreshTimer)", source)
        self.assertIn("loadIdentity(data.user, { force: true })", source)

    def test_service_worker_cache_version_is_bumped(self):
        source = (ROOT / "sw.js").read_text(encoding="utf-8")
        match = re.search(r'const CACHE_NAME = "pelota-caliente-v(\\d+)";', source)
        self.assertIsNotNone(match, "service worker debe declarar versión de caché")
        self.assertGreaterEqual(int(match.group(1)), 95)


if __name__ == "__main__":
    unittest.main()
