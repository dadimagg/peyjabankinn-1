from datetime import datetime, timedelta, timezone as dt_timezone
from io import StringIO
from pathlib import Path

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APITestCase

from api.models import (
    BonusChoices,
    BonusQuestion,
    BonusQuestionChoices,
    Competition,
    Game,
    Team,
    UserBonusAnswer,
    UserGuess,
)

User = get_user_model()


class ApiTestCase(APITestCase):
    def setUp(self):
        self.now = timezone.now()
        self.user = User.objects.create_user("anna", "anna@example.com", "pass-1234-word")
        self.other = User.objects.create_user("bjorn", "bjorn@example.com", "pass-1234-word")
        self.staff = User.objects.create_user("admin", "admin@example.com", "pass-1234-word", is_staff=True)
        self.home = Team.objects.create(name="Iceland", country_code="IS")
        self.away = Team.objects.create(name="Japan", country_code="JP")
        self.past = Competition.objects.create(
            short_name="Past", name="Past", start_date=self.now - timedelta(days=10)
        )
        self.future = Competition.objects.create(
            short_name="Future", name="Future", start_date=self.now + timedelta(days=10)
        )

    def game(self, competition, days, **kwargs):
        return Game.objects.create(
            team_home=self.home,
            team_away=self.away,
            match_date=self.now + timedelta(days=days),
            group="A",
            competition=competition,
            **kwargs,
        )

    def question(self, competition):
        question = BonusQuestion.objects.create(question="Winner?", competition=competition)
        choices = [
            BonusQuestionChoices.objects.create(
                question=question, choice=BonusChoices.objects.create(choice=f"{competition.name} {name}")
            )
            for name in ("Iceland", "Japan")
        ]
        return question, choices


class AuthTests(ApiTestCase):
    def test_register_login_refresh_and_me(self):
        res = self.client.post("/api/auth/register/", {
            "username": "new", "email": "new@example.com", "password": "pass-1234-word",
        })
        self.assertEqual(res.status_code, 201)
        self.assertNotIn("password", res.data)

        res = self.client.post("/api/auth/login/", {"username": "new", "password": "pass-1234-word"})
        self.assertEqual(res.status_code, 200)

        res = self.client.post("/api/auth/refresh/", {"refresh": res.data["refresh"]})
        self.assertEqual(res.status_code, 200)

        res = self.client.get("/api/auth/me/", HTTP_AUTHORIZATION=f"Bearer {res.data['access']}")
        self.assertEqual(res.data["username"], "new")

    def test_password_reset_sends_mail_and_changes_password(self):
        from django.core import mail
        from django_rest_passwordreset.models import ResetPasswordToken

        res = self.client.post("/api/auth/password-reset/", {"email": self.user.email})
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        token = ResetPasswordToken.objects.get(user=self.user).key
        self.assertIn(token, mail.outbox[0].body)

        res = self.client.post(
            "/api/auth/password-reset/confirm/", {"token": token, "password": "another-pass-99"}
        )
        self.assertEqual(res.status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("another-pass-99"))


class GuessTests(ApiTestCase):
    def setUp(self):
        super().setUp()
        self.client.force_authenticate(self.user)

    def test_guess_can_be_created_and_changed_before_the_match(self):
        game = self.game(self.future, days=1)
        res = self.client.post("/api/guesses/", {"match": game.id, "guess_home": 30, "guess_away": 25})
        self.assertEqual(res.status_code, 201)
        res = self.client.patch(f"/api/guesses/{res.data['id']}/", {"guess_home": 31})
        self.assertEqual(res.status_code, 200)
        self.assertEqual(UserGuess.objects.get(user=self.user).guess_home, 31)

    def test_guess_is_locked_after_the_match_starts(self):
        game = self.game(self.past, days=-1)
        res = self.client.post("/api/guesses/", {"match": game.id, "guess_home": 30, "guess_away": 25})
        self.assertEqual(res.status_code, 403)
        guess = UserGuess.objects.create(user=self.user, match=game, guess_home=1, guess_away=1)
        res = self.client.patch(f"/api/guesses/{guess.id}/", {"guess_home": 31})
        self.assertEqual(res.status_code, 403)

    def test_users_cannot_see_each_others_guesses(self):
        guess = UserGuess.objects.create(user=self.other, match=self.game(self.future, days=1))
        self.assertEqual(self.client.get("/api/guesses/").data, [])
        self.assertEqual(self.client.get(f"/api/guesses/{guess.id}/").status_code, 404)

    def test_bonus_answers_lock_when_the_competition_starts(self):
        for competition, status in ((self.future, 201), (self.past, 403)):
            question, choices = self.question(competition)
            res = self.client.post("/api/bonus-answers/", {"question": question.id, "answer": choices[0].id})
            self.assertEqual(res.status_code, status, competition.name)

    def test_only_staff_can_set_scores(self):
        game = self.game(self.past, days=-1)
        url = f"/api/matches/{game.id}/"
        self.assertEqual(self.client.patch(url, {"score_home": 30}).status_code, 403)
        self.client.force_authenticate(self.staff)
        self.assertEqual(self.client.patch(url, {"score_home": 30}).status_code, 200)


class LeaderboardTests(ApiTestCase):
    def test_match_points(self):
        # (guess, expected points) for a 30-25 result
        cases = [((30, 25), 5), ((30, 20), 3), ((28, 25), 3), ((28, 20), 1), ((25, 30), 0), ((30, 31), 0)]
        for i, ((home, away), _) in enumerate(cases):
            user = User.objects.create_user(f"case{i}", password="x")
            game = self.game(self.past, days=-1 - i, score_home=30, score_away=25)
            UserGuess.objects.create(user=user, match=game, guess_home=home, guess_away=away)

        res = self.client.get("/api/scores/", {"competition": self.past.id})
        points = {row["user"]: row["points"] for row in res.data}
        self.assertEqual(points, {f"case{i}": expected for i, (_, expected) in enumerate(cases)})
        self.assertEqual(res.data[0]["user"], "case0")

    def test_unplayed_match_gives_no_points(self):
        UserGuess.objects.create(
            user=self.user, match=self.game(self.future, days=1), guess_home=30, guess_away=25
        )
        res = self.client.get("/api/scores/", {"competition": self.future.id})
        self.assertEqual(res.data[0]["points"], 0)

    def test_bonus_points_count_only_within_the_competition(self):
        UserGuess.objects.create(
            user=self.user,
            match=self.game(self.past, days=-1, score_home=30, score_away=25),
            guess_home=30, guess_away=25,
        )
        for competition in (self.past, self.future):
            question, choices = self.question(competition)
            question.correct_choice = choices[0]
            question.save()
            UserBonusAnswer.objects.create(user=self.user, question=question, answer=choices[0])

        res = self.client.get("/api/scores/", {"competition": self.past.id})
        self.assertEqual(res.data[0]["match_points"], 5)
        self.assertEqual(res.data[0]["bonus_points"], 6)
        self.assertEqual(res.data[0]["points"], 11)


class CompetitionTests(ApiTestCase):
    def test_newest_competition_is_listed_first(self):
        self.client.force_authenticate(self.user)
        res = self.client.get("/api/competitions/")
        self.assertEqual([c["name"] for c in res.data], ["Future", "Past"])


class ImportWorlds2027Tests(TestCase):
    directory = Path(settings.BASE_DIR) / "data" / "worlds_2027"

    def run_import(self):
        call_command("import_competition", str(self.directory), stdout=StringIO())

    def test_import(self):
        self.run_import()
        competition = Competition.objects.get(short_name="HM 2027")
        games = Game.objects.filter(competition=competition)
        self.assertEqual(games.count(), 48)
        self.assertEqual(Team.objects.count(), 32)
        self.assertEqual(competition.start_date, games.earliest("match_date").match_date)
        for group in "ABCDEFGH":
            in_group = games.filter(group=group)
            pairs = {frozenset((g.team_home_id, g.team_away_id)) for g in in_group}
            self.assertEqual(len(pairs), 6, group)
            self.assertEqual(len(frozenset().union(*pairs)), 4, group)

        iceland = games.get(team_home__name="Iceland", team_away__name="Bahrain")
        self.assertEqual(iceland.match_date, datetime(2027, 1, 15, 19, 30, tzinfo=dt_timezone.utc))
        self.assertEqual(iceland.venue, "GETEC Arena, Magdeburg")

        sizes = {q.question: q.available_question_choices.count() for q in BonusQuestion.objects.all()}
        self.assertEqual(len(sizes), 7)
        self.assertEqual(sizes["1. sæti"], 32)
        self.assertEqual(sizes["Markahæstur"], 18)

    def test_rerun_updates_times_and_keeps_scores(self):
        self.run_import()
        before = (Game.objects.count(), Team.objects.count(), BonusQuestionChoices.objects.count())
        game = Game.objects.get(team_home__name="Iceland", team_away__name="Bahrain")
        Game.objects.filter(pk=game.pk).update(match_date=timezone.now(), score_home=30)
        self.run_import()
        self.assertEqual(
            (Game.objects.count(), Team.objects.count(), BonusQuestionChoices.objects.count()), before
        )
        game.refresh_from_db()
        self.assertEqual(game.score_home, 30)
        self.assertEqual(game.match_date, datetime(2027, 1, 15, 19, 30, tzinfo=dt_timezone.utc))
