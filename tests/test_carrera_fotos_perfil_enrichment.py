from pathlib import Path
import unittest


class TestCareerPlayerPhotoEnrichment(unittest.TestCase):
    def test_missing_photos_get_one_individual_profile_retry(self):
        source = Path("sincronizar_catalogo_carrera.py").read_text(encoding="utf-8")
        self.assertIn('not player.get("photo_url")', source)
        self.assertIn('not (existing_map.get(pid,{}).get("metadata") or {}).get("photo_profile_checked")', source)
        self.assertIn('"photo_profile_checked":True', source)
        self.assertIn('"photo_profile_checked_at":now_iso()', source)

    def test_profile_photo_does_not_auto_approve_image_rights(self):
        source = Path("sincronizar_catalogo_carrera.py").read_text(encoding="utf-8")
        self.assertIn('"photo_rights_status":"pending"', source)
        self.assertNotIn('photo_rights_status"] = "approved"', source)
        self.assertNotIn('photo_rights_status"]="approved"', source)


if __name__ == "__main__":
    unittest.main()
