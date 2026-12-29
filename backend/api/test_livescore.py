import json
from datetime import datetime, timedelta, timezone as dt_timezone
from io import BytesIO, StringIO
from unittest.mock import patch
from urllib.error import HTTPError

from django.core.management import CommandError, call_command
from django.test import TestCase

from api.livescore import LivescoreError, seconds_until_next, update_scores
from api.models import Competition, Game, Team

NOW = datetime(2027, 1, 13, 20, 0, tzinfo=dt_timezone.utc)


def row(home, away, status, score):
    return {
        "homeTeam": {"name": home}, "awayTeam": {"name": away},
        "state": {"description": status, "score": {"current": score}},
    }


class LivescoreTests(TestCase):
    def setUp(self):
        self.competition = Competition.objects.create(
            short_name="HM", name="HM", start_date=NOW - timedelta(hours=1), livescore_league=77
        )
        self.iceland = Team.objects.create(name="Ísland", country_code="IS")
        self.verde = Team.objects.create(name="Grænhöfðaeyjar", country_code="CV")
        self.game = self.add_game(timedelta(minutes=-30))

    def add_game(self, offset, **kwargs):
        return Game.objects.create(**{
            "team_home": self.iceland, "team_away": self.verde, "match_date": NOW + offset,
            "group": "A", "competition": self.competition, **kwargs,
        })

    def run_update(self, *rows, headers=None):
        with patch("api.livescore.urlopen") as urlopen:
            res = urlopen.return_value.__enter__.return_value
            res.read.return_value = json.dumps({"data": rows}).encode()
            res.headers = headers or {}
            result = update_scores(NOW)
        self.game.refresh_from_db()
        return result, urlopen

    def scores(self):
        g = self.game
        return (g.live_home, g.live_away, g.live_status), (g.score_home, g.score_away)

    def test_live_score_is_not_a_result(self):
        (_, left), urlopen = self.run_update(
            row("Norway", "Cape Verde", "First half", "1 - 2"),
            row("Iceland", "Cape Verde", "First half", "9 - 7"),
            headers={"x-ratelimit-requests-remaining": "42"},
        )
        self.assertEqual(self.scores(), ((9, 7, "first_half"), (None, None)))
        self.assertEqual(left, 42)
        url = urlopen.call_args.args[0].full_url
        self.assertIn("leagueId=77", url)
        self.assertIn("date=2027-01-13", url)

    def test_final_score_replaces_the_live_score(self):
        self.run_update(row("Iceland", "Cabo Verde", "Second half", "28 - 20"))
        self.run_update(row("Iceland", "Cabo Verde", "Finished", "31 - 22"))
        self.assertEqual(self.scores(), ((None, None, ""), (31, 22)))

    def test_teams_in_the_other_order(self):
        self.run_update(row("Cape Verde", "Iceland", "Finished", "22 - 31"))
        self.assertEqual(self.scores()[1], (31, 22))

    def test_extra_time_and_penalties_are_left_to_staff(self):
        for status in ("Finished after extra time", "Finished after penalties"):
            self.run_update(row("Iceland", "Cape Verde", status, "33 - 32"))
            self.assertEqual(self.scores()[1], (None, None))
            self.assertEqual(self.scores()[0][:2], (33, 32))

    def test_unusable_rows_change_nothing(self):
        for status, score in (("Not started", None), ("Finished", None), ("Finished", ""), ("Postponed", "0 - 0")):
            self.run_update(row("Iceland", "Cape Verde", status, score))
            self.assertEqual(self.scores(), ((None, None, ""), (None, None)))
        (messages, _), _ = self.run_update()
        self.assertIn("not found", messages[0])

    def test_nothing_is_asked_without_a_game_being_played(self):
        self.game.delete()
        self.game = self.add_game(timedelta(hours=1))
        self.add_game(timedelta(hours=-1), score_home=30, score_away=25)
        self.add_game(timedelta(hours=-5))
        other = Competition.objects.create(short_name="EM", name="EM", start_date=NOW)
        self.add_game(timedelta(hours=-1), competition=other)
        _, urlopen = self.run_update()
        urlopen.assert_not_called()

    def test_result_from_staff_is_kept(self):
        def staff_saves_first(*args, **kwargs):
            Game.objects.filter(pk=self.game.pk).update(score_home=30, score_away=29)
            return [row("Iceland", "Cape Verde", "Finished", "31 - 22")], None

        with patch("api.livescore.request", side_effect=staff_saves_first):
            update_scores(NOW)
        self.game.refresh_from_db()
        self.assertEqual(self.scores()[1], (30, 29))

    def test_old_live_score_is_removed(self):
        Game.objects.filter(pk=self.game.pk).update(
            match_date=NOW - timedelta(hours=5), live_home=9, live_away=7, live_status="second_half"
        )
        self.run_update()
        self.assertEqual(self.scores(), ((None, None, ""), (None, None)))

    def test_requests_last_through_the_day(self):
        self.assertEqual(seconds_until_next(7000, NOW), 60)
        # The game started 30 minutes ago and is over within two hours
        self.assertEqual(seconds_until_next(33, NOW), 90 * 60 // 30)
        self.assertGreaterEqual(seconds_until_next(0, NOW), 90 * 60)

    def test_errors_do_not_show_the_key(self):
        error = HTTPError("https://x", 403, "Forbidden", {}, BytesIO())
        with patch.dict("os.environ", {"HIGHLIGHTLY_API_KEY": "secret-key"}):
            with patch("api.livescore.urlopen", side_effect=error), self.assertRaises(LivescoreError) as e:
                update_scores(NOW)
        self.assertEqual(e.exception.status, 403)
        self.assertNotIn("secret-key", str(e.exception))

    def test_commands(self):
        out = StringIO()
        with patch.dict("os.environ", {"HIGHLIGHTLY_API_KEY": ""}):
            call_command("update_scores", "--loop", stdout=out)
            self.assertIn("off", out.getvalue())
            with self.assertRaises(CommandError):
                call_command("update_scores")
        call_command("update_scores", "--league", "99", stdout=out)
        self.competition.refresh_from_db()
        self.assertEqual(self.competition.livescore_league, 99)
        with patch.dict("os.environ", {"HIGHLIGHTLY_API_KEY": "k"}), patch(
            "api.management.commands.update_scores.request",
            return_value=([{"id": 5, "name": "World Championship", "country": None, "seasons": [{"season": 2027}]}], 9),
        ):
            call_command("update_scores", "--find", "World Championship", stdout=out)
        self.assertIn("5  World Championship  ()  2027", out.getvalue())
