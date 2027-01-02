"""Synthetic UI calendar policy only; never alters product clocks or data."""
from datetime import date, datetime, time, timedelta, timezone
import re
from zoneinfo import ZoneInfo

ZONES = ("America/Sao_Paulo", "Asia/Tokyo")
MIN_WINDOW = 4 * 60 * 60
ERRORS = frozenset(("fixture_calendar_invalid", "fixture_calendar_unsafe",
                    "fixture_calendar_mismatch", "fixture_calendar_expired"))

class CalendarError(RuntimeError):
    pass

def stable_email(email):
    return isinstance(email, str) and re.fullmatch(
        r"b04-ui-b(?:08|09|10)-(?:web|android)-[a-z0-9-]+@example\.com", email) is not None

def at(epoch, zone):
    if type(epoch) is not int or zone not in ZONES:
        raise CalendarError("fixture_calendar_invalid")
    local = datetime.fromtimestamp(epoch, timezone.utc).astimezone(ZoneInfo(zone))
    day = local.date()
    tomorrow = datetime.combine(day + timedelta(days=1), time.min, tzinfo=ZoneInfo(zone))
    return ({"timezone": zone, "localDate": day.isoformat(),
             "weekStart": (day - timedelta(days=day.weekday())).isoformat()},
            int(tomorrow.timestamp()) - epoch)

def select(epoch):
    for zone in ZONES:
        manifest, remaining = at(epoch, zone)
        if remaining >= MIN_WINDOW:
            return manifest
    raise CalendarError("fixture_calendar_unsafe")

def validate(manifest):
    if not isinstance(manifest, dict) or set(manifest) != {"timezone", "localDate", "weekStart"}:
        raise CalendarError("fixture_calendar_invalid")
    try:
        day = date.fromisoformat(manifest["localDate"])
        if (manifest["timezone"] not in ZONES or day.isoformat() != manifest["localDate"]
                or (day - timedelta(days=day.weekday())).isoformat() != manifest["weekStart"]):
            raise ValueError()
    except (ValueError, TypeError, OverflowError):
        raise CalendarError("fixture_calendar_invalid") from None

def verify(manifest, epoch, actual):
    validate(manifest)
    if actual.get("timezone") != manifest["timezone"]:
        raise CalendarError("fixture_calendar_mismatch")
    current, remaining = at(epoch, manifest["timezone"])
    if current != manifest or remaining <= 0:
        raise CalendarError("fixture_calendar_expired")
    if any(actual.get(key) != value for key, value in manifest.items()):
        raise CalendarError("fixture_calendar_mismatch")
    return manifest
