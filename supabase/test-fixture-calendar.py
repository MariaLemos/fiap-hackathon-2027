"""Run offline: python3 supabase/test-fixture-calendar.py."""
import unittest
from datetime import datetime, timezone, timedelta
from unittest.mock import patch
import fixture_calendar as fc

def stamp(value):
    return int(datetime.fromisoformat(value).timestamp())

class CalendarTests(unittest.TestCase):
    def test_boundaries_and_real_zones(self):
        for instant in ("2026-12-31T02:59:59+00:00", "2027-01-01T02:59:59+00:00",
                        "2027-01-04T02:59:59+00:00", "2027-01-04T03:00:00+00:00"):
            epoch = stamp(instant)
            manifest = fc.select(epoch)
            self.assertEqual(fc.verify(manifest, epoch + 45*60, manifest), manifest)
        self.assertEqual(fc.select(stamp("2027-01-04T02:59:59+00:00"))["timezone"], "Asia/Tokyo")
        self.assertEqual(fc.select(stamp("2027-01-04T03:00:00+00:00"))["timezone"], "America/Sao_Paulo")
    def test_preference_threshold(self):
        self.assertEqual(fc.select(stamp("2027-01-03T23:00:00+00:00"))["timezone"], "America/Sao_Paulo")
        self.assertEqual(fc.select(stamp("2027-01-03T23:00:01+00:00"))["timezone"], "Asia/Tokyo")
    def test_year_and_week(self):
        m = fc.at(stamp("2027-01-01T02:59:59+00:00"), "America/Sao_Paulo")[0]
        self.assertEqual((m["localDate"], m["weekStart"]), ("2026-12-31","2026-12-28"))
    def test_unsafe(self):
        with patch.object(fc, "at", return_value=({}, 14399)):
            with self.assertRaisesRegex(fc.CalendarError, "^fixture_calendar_unsafe$"):
                fc.select(0)
    def test_reject_unexpected_date_and_zone(self):
        epoch = stamp("2027-01-04T03:00:00+00:00")
        m = fc.select(epoch)
        for invalid in (None, {**m,"timezone":"UTC"}, {**m,"localDate":"2027-02-30"},
                        {**m,"weekStart":"2027-01-05"}, {**m,"extra":True}):
            with self.assertRaisesRegex(fc.CalendarError, "^fixture_calendar_invalid$"):
                fc.verify(invalid, epoch, m)
        with self.assertRaisesRegex(fc.CalendarError, "^fixture_calendar_mismatch$"):
            fc.verify(m, epoch, {**m,"timezone":"Asia/Tokyo"})
        with self.assertRaisesRegex(fc.CalendarError, "^fixture_calendar_mismatch$"):
            fc.verify(m, epoch, {**m,"localDate":"2027-01-05"})
        with self.assertRaisesRegex(fc.CalendarError, "^fixture_calendar_expired$"):
            fc.verify(m, epoch + 86400, m)
    def test_scope(self):
        for email in ("b04-ui-b08-web-123@example.com", "b04-ui-b09-android-123-1@example.com",
                      "b04-ui-b10-web-123@example.com"):
            self.assertTrue(fc.stable_email(email))
        for email in ("b04-ui-b07-web-123@example.com", "b04-ui-android-123@example.com",
                      "b04-ui-b11-web-123@example.com", "b04-ui-b08-web-123@gmail.com"):
            self.assertFalse(fc.stable_email(email))

if __name__ == "__main__":
    unittest.main()
