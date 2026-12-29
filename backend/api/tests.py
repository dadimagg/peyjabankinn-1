from datetime import datetime, timedelta, timezone as dt_timezone
from io import StringIO
from pathlib import Path

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.management import CommandError, call_command
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APITestCase

from api.models import (
    BonusChoices,
    BonusQuestion,
    BonusQuestionChoices,
    Competition,
    Game,
    Participant,
    Team,
    UserBonusAnswer,
    UserGuess,
)

User = get_user_model()


class ApiTestCase(APITestCase):
    def setUp(self):
        cache.clear()  # login attempts are counted in the cache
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
            "full_name": "Anna  Sif Jónsdóttir ",
        })
        self.assertEqual(res.status_code, 201)
        user = User.objects.get(username="new")
        self.assertEqual((user.first_name, user.last_name), ("Anna Sif", "Jónsdóttir"))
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
            "/api/auth/password-reset/confirm/", {"token": token, "password": "anna77"}
        )
        self.assertEqual(res.status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("anna77"))

    def test_weak_passwords_are_rejected(self):
        for password in ("1", "abc12", "password", "12345678901"):
            res = self.client.post("/api/auth/register/", {
                "username": "weak", "email": "weak@example.com", "password": password, "full_name": "Weak User",
            })
            self.assertEqual(res.status_code, 400, password)
            self.assertIn("password", res.data)
        self.assertFalse(User.objects.filter(username="weak").exists())

    def test_short_and_simple_passwords_are_accepted(self):
        for username, password in (("jonas", "jonas7"), ("gudrun", "peyji1")):
            res = self.client.post("/api/auth/register/", {
                "username": username, "email": f"{username}@example.com", "password": password,
                "full_name": "Test User",
            })
            self.assertEqual(res.status_code, 201, res.data)

    def login(self, username, password="pass-1234-word"):
        res = self.client.post("/api/auth/login/", {"username": username, "password": password})
        if res.status_code != 200:
            return res.status_code
        me = self.client.get("/api/auth/me/", HTTP_AUTHORIZATION=f"Bearer {res.data['access']}")
        return me.data["username"]

    def test_login_with_username_or_email_ignoring_case(self):
        for name in ("anna", "Anna", " anna ", "anna@example.com", "Anna@Example.com"):
            self.assertEqual(self.login(name), "anna", name)
            self.assertEqual(self.login(name, "wrong"), 401, name)
        self.assertEqual(self.login("nobody@example.com"), 401)

    def test_exact_username_comes_first(self):
        User.objects.create_user("Anna", "other@example.com", "different-pass-1")
        self.assertEqual(self.login("anna"), "anna")
        self.assertEqual(self.login("Anna", "different-pass-1"), "Anna")
        self.assertEqual(self.login("ANNA"), 401)  # matches both

    def test_shared_email_needs_the_username(self):
        User.objects.create_user("anna2", "anna@example.com", "pass-1234-word")
        self.assertEqual(self.login("anna@example.com"), 401)
        self.assertEqual(self.login("anna2"), "anna2")

    def test_someone_elses_email_as_username_gives_no_access(self):
        User.objects.create_user("anna@example.com", "x@example.com", "different-pass-1")
        self.assertEqual(self.login("anna@example.com"), "anna")
        self.assertEqual(self.login("anna@example.com", "different-pass-1"), "anna@example.com")

    def test_inactive_user_and_missing_email_cannot_log_in(self):
        User.objects.create_user("noemail", password="pass-1234-word")
        self.assertIn(self.login(" "), (400, 401))
        User.objects.filter(pk=self.user.pk).update(is_active=False)
        self.assertEqual(self.login("anna@example.com"), 401)

    def test_full_name_is_required_when_registering(self):
        data = {"username": "new", "email": "new@example.com", "password": "pass-1234-word"}
        for name in ({}, {"full_name": " "}):
            res = self.client.post("/api/auth/register/", {**data, **name})
            self.assertEqual(res.status_code, 400)
            self.assertIn("full_name", res.data)
        res = self.client.post("/api/auth/register/", {**data, "full_name": "Björk"})
        self.assertEqual(res.status_code, 201)
        self.assertEqual(User.objects.get(username="new").get_full_name(), "Björk")

    def test_login_attempts_are_limited_per_user_and_address(self):
        def login(username, password, ip="10.0.0.1"):
            return self.client.post(
                "/api/auth/login/", {"username": username, "password": password}, HTTP_X_FORWARDED_FOR=ip
            ).status_code

        self.assertEqual([login("anna", "wrong") for _ in range(10)], [401] * 10)
        self.assertEqual(login("Anna ", "wrong"), 429)
        self.assertEqual(login("anna", "pass-1234-word"), 429)
        # Others on the same network, and the same user elsewhere, are not affected
        self.assertEqual(login("bjorn", "pass-1234-word"), 200)
        self.assertEqual(login("anna", "pass-1234-word", ip="10.0.0.2"), 200)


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

    def test_guess_cannot_be_moved_to_another_match(self):
        played = self.game(self.past, days=-1, score_home=30, score_away=25)
        upcoming = self.game(self.future, days=1)
        guess = UserGuess.objects.create(user=self.user, match=upcoming, guess_home=30, guess_away=25)
        for method in (self.client.patch, self.client.put):
            res = method(f"/api/guesses/{guess.id}/", {"match": played.id, "guess_home": 30, "guess_away": 25})
            self.assertEqual(res.status_code, 400)
        res = self.client.patch(f"/api/guesses/{guess.id}/", {"match": upcoming.id, "guess_home": 31})
        self.assertEqual(res.status_code, 200)
        guess.refresh_from_db()
        self.assertEqual((guess.match_id, guess.guess_home), (upcoming.id, 31))

    def test_bonus_answer_cannot_be_moved_to_another_question(self):
        upcoming, upcoming_choices = self.question(self.future)
        locked, locked_choices = self.question(self.past)
        answer = UserBonusAnswer.objects.create(user=self.user, question=upcoming, answer=upcoming_choices[0])
        url = f"/api/bonus-answers/{answer.id}/"
        res = self.client.patch(url, {"question": locked.id, "answer": locked_choices[0].id})
        self.assertEqual(res.status_code, 400)
        self.assertEqual(self.client.patch(url, {"answer": locked_choices[0].id}).status_code, 400)
        self.assertEqual(self.client.patch(url, {"answer": upcoming_choices[1].id}).status_code, 200)
        answer.refresh_from_db()
        self.assertEqual((answer.question, answer.answer), (upcoming, upcoming_choices[1]))

    def test_bonus_answer_must_belong_to_the_question(self):
        question, _ = self.question(self.future)
        _, other_choices = self.question(self.future)
        res = self.client.post("/api/bonus-answers/", {"question": question.id, "answer": other_choices[0].id})
        self.assertEqual(res.status_code, 400)

    def test_staff_can_add_a_bonus_choice(self):
        question, _ = self.question(self.future)
        self.client.force_authenticate(self.staff)
        choice = self.client.post("/api/bonus-choices/", {"choice": "Norway"}).data
        res = self.client.post("/api/bonus-question-choices/", {"question": question.id, "choice": choice["id"]})
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.data["choice"], choice)
        choices = self.client.get(f"/api/bonus-questions/{question.id}/").data["choices"]
        self.assertEqual([c["choice"]["choice"] for c in choices][-1], "Norway")

    def test_only_staff_can_set_scores(self):
        game = self.game(self.past, days=-1)
        url = f"/api/matches/{game.id}/"
        self.assertEqual(self.client.patch(url, {"score_home": 30}).status_code, 403)
        self.client.force_authenticate(self.staff)
        self.assertEqual(self.client.patch(url, {"score_home": 30}).status_code, 200)


class ParticipantTests(ApiTestCase):
    def test_created_once_on_first_guess_or_bonus_answer(self):
        self.client.force_authenticate(self.user)
        for days in (1, 2):
            self.client.post("/api/guesses/", {"match": self.game(self.future, days).id, "guess_home": 1, "guess_away": 0})
        Participant.objects.update(paid=True)
        question, choices = self.question(self.future)
        self.client.post("/api/bonus-answers/", {"question": question.id, "answer": choices[0].id})
        participant = Participant.objects.get()
        self.assertEqual((participant.user, participant.competition), (self.user, self.future))
        self.assertTrue(participant.paid)

        self.client.force_authenticate(self.other)
        self.client.post("/api/bonus-answers/", {"question": question.id, "answer": choices[0].id})
        self.assertFalse(Participant.objects.get(user=self.other).paid)

    def test_not_created_when_the_guess_is_refused(self):
        self.client.force_authenticate(self.user)
        self.client.post("/api/guesses/", {"match": self.game(self.past, -1).id, "guess_home": 1, "guess_away": 0})
        self.assertFalse(Participant.objects.exists())

    def test_only_staff_can_mark_as_paid_in_the_api(self):
        row = Participant.objects.create(user=self.user, competition=self.future)
        url = f"/api/participants/{row.id}/"
        self.assertEqual(self.client.patch(url, {"paid": True}).status_code, 401)
        self.client.force_authenticate(self.user)
        self.assertEqual(self.client.patch(url, {"paid": True}).status_code, 403)
        row.refresh_from_db()
        self.assertFalse(row.paid)

        self.client.force_authenticate(self.staff)
        for paid in (True, False):
            res = self.client.patch(url, {"paid": paid, "user": self.other.id})
            self.assertEqual((res.status_code, res.data), (200, {"id": row.id, "paid": paid}))
            row.refresh_from_db()
            self.assertEqual((row.paid, row.user), (paid, self.user))
        self.assertEqual(self.client.delete(url).status_code, 405)

    def test_admin_can_filter_and_mark_as_paid(self):
        User.objects.create_superuser("boss", "boss@example.com", "pass-1234-word")
        self.client.login(username="boss", password="pass-1234-word")
        row = Participant.objects.create(user=self.user, competition=self.future)
        Participant.objects.create(user=self.other, competition=self.future, paid=True)
        url = "/admin/api/participant/"

        res = self.client.get(url, {"competition__id__exact": self.future.id, "paid__exact": 0}, secure=True)
        self.assertContains(res, "anna@example.com")
        self.assertNotContains(res, "bjorn@example.com")

        res = self.client.post(f"{url}?paid__exact=0", {
            "form-TOTAL_FORMS": 1, "form-INITIAL_FORMS": 1, "form-0-id": row.id, "form-0-paid": "on", "_save": "Save",
        }, secure=True)
        self.assertEqual(res.status_code, 302)
        row.refresh_from_db()
        self.assertTrue(row.paid)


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

    def test_user_with_only_bonus_answers_is_listed(self):
        question, choices = self.question(self.past)
        question.correct_choice = choices[0]
        question.save()
        UserBonusAnswer.objects.create(user=self.user, question=question, answer=choices[0])
        UserGuess.objects.create(user=self.other, match=self.game(self.past, days=-1), guess_home=1, guess_away=0)
        res = self.client.get("/api/scores/", {"competition": self.past.id})
        self.assertEqual([(r["user"], r["points"]) for r in res.data], [("anna", 6), ("bjorn", 0)])

    def test_payment_status_is_only_sent_to_staff(self):
        game = self.game(self.past, days=-1)
        for user in (self.user, self.other, self.staff):
            UserGuess.objects.create(user=user, match=game, guess_home=1, guess_away=0)
        Participant.objects.create(user=self.user, competition=self.past, paid=True)
        Participant.objects.create(user=self.other, competition=self.past)
        Participant.objects.create(user=self.other, competition=self.future, paid=True)

        for user in (None, self.user):
            self.client.force_authenticate(user)
            res = self.client.get("/api/scores/", {"competition": self.past.id})
            self.assertEqual(len(res.data), 3)
            self.assertFalse(any("paid" in row or "participant" in row for row in res.data))

        self.client.force_authenticate(self.staff)
        res = self.client.get("/api/scores/", {"competition": self.past.id})
        self.assertEqual({r["user"]: r["paid"] for r in res.data}, {"anna": True, "bjorn": False, "admin": None})


class PlayerGuessesTests(ApiTestCase):
    url = "/api/scores/bjorn/guesses/"

    def test_only_started_matches_are_shown(self):
        started, upcoming = self.game(self.past, days=-1), self.game(self.past, days=1)
        for game in (started, upcoming):
            UserGuess.objects.create(user=self.other, match=game, guess_home=30, guess_away=25)
        UserGuess.objects.create(user=self.user, match=started, guess_home=1, guess_away=2)

        for viewer in (self.user, self.other, self.staff):
            self.client.force_authenticate(viewer)
            res = self.client.get(self.url, {"competition": self.past.id})
            self.assertEqual(res.data, [{"match": started.id, "guess_home": 30, "guess_away": 25}])
            self.assertEqual(self.client.get(self.url).data, res.data)
        self.assertEqual(self.client.get(self.url, {"competition": self.future.id}).data, [])

    def test_needs_login_and_an_existing_player(self):
        self.assertEqual(self.client.get(self.url).status_code, 401)
        self.client.force_authenticate(self.user)
        self.assertEqual(self.client.get("/api/scores/nobody/guesses/").status_code, 404)
        self.assertEqual(self.client.post(self.url).status_code, 405)


class CompetitionTests(ApiTestCase):
    def test_newest_competition_is_listed_first(self):
        self.client.force_authenticate(self.user)
        res = self.client.get("/api/competitions/")
        self.assertEqual([c["name"] for c in res.data], ["Future", "Past"])


class ImportWorlds2027Tests(TestCase):
    directory = Path(settings.BASE_DIR) / "data" / "worlds_2027"

    def run_import(self, **options):
        call_command("import_competition", str(self.directory), stdout=StringIO(), **options)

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

        iceland = games.get(team_home__name="Ísland", team_away__name="Barein")
        self.assertEqual(iceland.match_date, datetime(2027, 1, 15, 19, 30, tzinfo=dt_timezone.utc))
        self.assertEqual(iceland.venue, "GETEC Arena, Magdeburg")

        sizes = {q.question: q.available_question_choices.count() for q in BonusQuestion.objects.all()}
        self.assertEqual(len(sizes), 9)
        self.assertEqual(sizes["Hversu mörg rauð spjöld fáum við?"], 11)
        self.assertEqual(sizes["1. sæti"], 32)
        self.assertEqual(sizes["Markahæstur"], 18)

    def test_rerun_updates_times_and_keeps_scores(self):
        self.run_import()
        before = (Game.objects.count(), Team.objects.count(), BonusQuestionChoices.objects.count())
        game = Game.objects.get(team_home__name="Ísland", team_away__name="Barein")
        Game.objects.filter(pk=game.pk).update(match_date=timezone.now(), score_home=30)
        self.run_import()
        self.assertEqual(
            (Game.objects.count(), Team.objects.count(), BonusQuestionChoices.objects.count()), before
        )
        game.refresh_from_db()
        self.assertEqual(game.score_home, 30)
        self.assertEqual(game.match_date, datetime(2027, 1, 15, 19, 30, tzinfo=dt_timezone.utc))

    def test_replace_removes_wrong_data_but_not_other_competitions(self):
        euro = Competition.objects.create(short_name="Euro", name="Euro", start_date=timezone.now())
        worlds = Competition.objects.create(short_name="HM 2027", name="HM 2027", start_date=timezone.now())
        iceland, denmark = (Team.objects.create(name=n) for n in ("Ísland", "Danmörk"))
        wrong, shared = Team.objects.create(name="Iceland"), Team.objects.create(name="Sviss")
        for competition, home, away in ((euro, iceland, denmark), (euro, shared, denmark), (worlds, wrong, shared)):
            Game.objects.create(
                competition=competition, team_home=home, team_away=away, group="A", match_date=timezone.now()
            )
        for competition, text in ((euro, "Ísland"), (euro, "Sviss"), (worlds, "Iceland"), (worlds, "Sviss")):
            question, _ = BonusQuestion.objects.get_or_create(question="1. sæti", competition=competition)
            choice, _ = BonusChoices.objects.get_or_create(choice=text)
            BonusQuestionChoices.objects.create(question=question, choice=choice)

        self.run_import(replace=True)

        self.assertEqual(Game.objects.filter(competition=euro).count(), 2)
        self.assertEqual(Game.objects.filter(competition=worlds).count(), 48)
        self.assertFalse(Team.objects.filter(name="Iceland").exists())
        self.assertFalse(BonusChoices.objects.filter(choice="Iceland").exists())
        self.assertTrue(Team.objects.filter(name="Sviss").exists())
        self.assertTrue(Game.objects.filter(competition=worlds, team_home=iceland).exists())
        euro_choices = BonusQuestionChoices.objects.filter(question__competition=euro)
        self.assertEqual({c.choice.choice for c in euro_choices}, {"Ísland", "Sviss"})

    def test_replace_is_refused_after_someone_has_guessed(self):
        self.run_import()
        user = User.objects.create_user("anna")
        guess = UserGuess.objects.create(user=user, match=Game.objects.first(), guess_home=1, guess_away=0)
        with self.assertRaises(CommandError):
            self.run_import(replace=True)
        self.assertTrue(UserGuess.objects.filter(pk=guess.pk).exists())
        self.assertEqual(Game.objects.count(), 48)
