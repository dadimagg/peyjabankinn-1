"""Live scores and results from the Highlightly handball API."""
import json
import os
import re
import unicodedata
from datetime import datetime, timedelta, timezone as dt_timezone
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from django.utils import timezone

from api.models import Game

BASE_URL = "https://handball.highlightly.net"

# A match with extra time and penalties is over well within this time
MATCH_WINDOW = timedelta(hours=4)

LIVE_STATUSES = {
    "First half": "first_half",
    "Half time": "half_time",
    "Second half": "second_half",
    "Extra time": "extra_time",
    "Break time": "extra_time",
    "Penalties": "penalties",
    "Suspended": "interrupted",
    "Interrupted": "interrupted",
    # The score that counts here is for staff to decide and enter
    "Finished after extra time": "after_extra_time",
    "Finished after penalties": "after_penalties",
}

# The API has English names and no country codes for national teams
TEAM_NAMES = {
    "AO": ["Angola"], "AR": ["Argentina"], "AT": ["Austria"], "BA": ["Bosnia and Herzegovina", "Bosnia"],
    "BE": ["Belgium"], "BH": ["Bahrain"], "BR": ["Brazil"], "BY": ["Belarus"], "CH": ["Switzerland"],
    "CL": ["Chile"], "CU": ["Cuba"], "CV": ["Cape Verde", "Cabo Verde", "Cape Verde Islands"],
    "CZ": ["Czech Republic", "Czechia"], "DE": ["Germany"], "DK": ["Denmark"], "DZ": ["Algeria"],
    "EE": ["Estonia"], "EG": ["Egypt"], "ES": ["Spain"], "FI": ["Finland"],
    "FO": ["Faroe Islands", "Faroes", "Faroe"], "FR": ["France"], "GE": ["Georgia"], "GN": ["Guinea"],
    "GR": ["Greece"], "HR": ["Croatia"], "HU": ["Hungary"], "IL": ["Israel"], "IR": ["Iran"], "IS": ["Iceland"],
    "IT": ["Italy"], "JP": ["Japan"], "KR": ["South Korea", "Korea Republic", "Korea"], "KW": ["Kuwait"],
    "LT": ["Lithuania"], "LV": ["Latvia"], "MA": ["Morocco"], "ME": ["Montenegro"],
    "MK": ["North Macedonia", "Macedonia", "FYR Macedonia"], "NL": ["Netherlands", "Holland"], "NO": ["Norway"],
    "PL": ["Poland"], "PT": ["Portugal"], "QA": ["Qatar"], "RO": ["Romania"], "RS": ["Serbia"],
    "RU": ["Russia"], "SA": ["Saudi Arabia"], "SE": ["Sweden"], "SI": ["Slovenia"], "SK": ["Slovakia"],
    "TN": ["Tunisia"], "TR": ["Turkey", "Turkiye"], "UA": ["Ukraine"],
    "US": ["USA", "United States", "United States of America"], "UY": ["Uruguay"],
}


class LivescoreError(Exception):
    def __init__(self, message, status=None):
        super().__init__(message)
        self.status = status


def request(path, **params):
    """Returns the rows and how many requests are left today, or None if the API does not say."""
    req = Request(
        f"{BASE_URL}/{path}?{urlencode(params)}",
        headers={
            "x-rapidapi-key": os.getenv("HIGHLIGHTLY_API_KEY", ""),
            "Accept": "application/json",
            "User-Agent": "livescore-client/1.0",
        },
    )
    try:
        with urlopen(req, timeout=20) as res:
            body = json.load(res)
            left = res.headers.get("x-ratelimit-requests-remaining")
    except HTTPError as e:
        raise LivescoreError(f"Highlightly answered {e.code} {e.reason}", status=e.code) from e
    except (OSError, ValueError) as e:
        raise LivescoreError(f"No usable answer from Highlightly: {e}") from e
    rows = body.get("data", []) if isinstance(body, dict) else body
    return rows, int(left) if left and left.isdigit() else None


def _key(name):
    plain = unicodedata.normalize("NFKD", name or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z]", "", plain)


def _is_team(team, api_name):
    names = TEAM_NAMES.get((team.country_code or "").upper(), []) + [team.name]
    return _key(api_name) in {_key(n) for n in names}


def _parse_score(text):
    match = re.fullmatch(r"\s*(\d+)\s*[-–:]\s*(\d+)\s*", text or "")
    return (int(match[1]), int(match[2])) if match else None


def games_being_played(now=None):
    """Started games without a result, in competitions that are linked to a league."""
    now = now or timezone.now()
    return Game.objects.filter(
        competition__livescore_league__isnull=False,
        match_date__lte=now,
        match_date__gt=now - MATCH_WINDOW,
        score_home=None,
        score_away=None,
    ).select_related("team_home", "team_away", "competition")


def _score_for(game, row):
    """The score as (home, away) for our game, () if there is none yet, or None if the row is another match."""
    home, away = (row.get(side, {}).get("name") for side in ("homeTeam", "awayTeam"))
    swapped = _is_team(game.team_home, away) and _is_team(game.team_away, home)
    if not swapped and not (_is_team(game.team_home, home) and _is_team(game.team_away, away)):
        return None
    score = _parse_score(((row.get("state") or {}).get("score") or {}).get("current"))
    if score is None:
        return ()
    return score[::-1] if swapped else score


def _apply(game, status, score):
    if status == "Finished" and score:
        values = {
            "score_home": score[0], "score_away": score[1],
            "live_home": None, "live_away": None, "live_status": "",
        }
    elif status in LIVE_STATUSES and score:
        values = {"live_home": score[0], "live_away": score[1], "live_status": LIVE_STATUSES[status]}
    else:
        return False
    # Not if staff entered a result in the meantime
    return bool(Game.objects.filter(pk=game.pk, score_home=None, score_away=None).update(**values))


def update_scores(now=None):
    """Returns (messages, requests left)."""
    now = now or timezone.now()
    messages, left = [], None

    # Nothing more will come for these, staff can still enter the result
    Game.objects.filter(match_date__lte=now - MATCH_WINDOW).exclude(live_status="").update(
        live_home=None, live_away=None, live_status=""
    )

    by_request = {}
    for game in games_being_played(now):
        day = game.match_date.astimezone(dt_timezone.utc).date()
        by_request.setdefault((game.competition.livescore_league, day), []).append(game)

    for (league, day), games in by_request.items():
        rows, left = request("matches", leagueId=league, date=day.isoformat(), timezone="Etc/UTC")
        for game in games:
            for row in rows:
                score = _score_for(game, row)
                if score is None:
                    continue
                status = (row.get("state") or {}).get("description")
                changed = _apply(game, status, score)
                messages.append(f"{game.team_home} - {game.team_away}: {status} {score or ''}{'' if changed else ' (unchanged)'}")
                break
            else:
                messages.append(f"{game.team_home} - {game.team_away}: not found in the API")
    return messages, left


def seconds_until_next(left, now=None):
    """Every minute, or slower so that the day's requests last until the last game of the day is over."""
    now = now or timezone.now()
    if left is None:
        return 240
    midnight = datetime.combine(now.date() + timedelta(days=1), datetime.min.time(), dt_timezone.utc)
    last = Game.objects.filter(
        competition__livescore_league__isnull=False, match_date__gt=now - MATCH_WINDOW, match_date__lt=midnight
    ).order_by("-match_date").values_list("match_date", flat=True).first()
    if last is None:
        return 60
    remaining = (min(last + timedelta(hours=2), midnight) - now).total_seconds()
    return max(60, int(remaining / max(left - 3, 1)))
