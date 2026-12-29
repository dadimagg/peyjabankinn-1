import csv
import json
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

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


class Command(BaseCommand):
    help = (
        "Import a competition from a directory with competition.json and games.csv. "
        "Safe to re-run: times and venues are updated, scores and guesses are kept."
    )

    def add_arguments(self, parser):
        parser.add_argument("directory", help="For example data/worlds_2027")
        parser.add_argument(
            "--replace",
            action="store_true",
            help="Remove the competition's games and bonus questions first. Refused if anyone has guessed.",
        )

    def clear(self, competition):
        if (
            UserGuess.objects.filter(match__competition=competition).exists()
            or UserBonusAnswer.objects.filter(question__competition=competition).exists()
        ):
            raise CommandError(f"{competition.name} already has guesses or bonus answers, nothing was changed.")

        games = Game.objects.filter(competition=competition)
        team_ids = {pk for pair in games.values_list("team_home", "team_away") for pk in pair}
        links = BonusQuestionChoices.objects.filter(question__competition=competition)
        choice_ids = set(links.values_list("choice", flat=True))

        games.delete()
        BonusQuestion.objects.filter(competition=competition).delete()
        # Only teams and choices that no other competition uses
        Team.objects.filter(pk__in=team_ids, home_matches=None, away_matches=None).delete()
        BonusChoices.objects.filter(pk__in=choice_ids, bonusquestionchoices=None).delete()

    @transaction.atomic
    def handle(self, *args, **options):
        directory = Path(options["directory"])
        try:
            config = json.loads((directory / "competition.json").read_text(encoding="utf-8"))
            with open(directory / "games.csv", encoding="utf-8", newline="") as f:
                rows = list(csv.DictReader(f))
        except FileNotFoundError as e:
            raise CommandError(f"Missing file: {e.filename}")

        tz = ZoneInfo(config["timezone"])

        def parse(value):
            return datetime.strptime(value, "%Y-%m-%d %H:%M").replace(tzinfo=tz)

        competition, _ = Competition.objects.update_or_create(
            short_name=config["short_name"],
            defaults={"name": config["name"], "start_date": parse(config["start_date"])},
        )

        if options["replace"]:
            self.clear(competition)

        teams = {
            name: Team.objects.update_or_create(name=name, defaults={"country_code": code})[0]
            for name, code in config["teams"].items()
        }

        created_games = 0
        for row in rows:
            unknown = {row["team_home"], row["team_away"]} - teams.keys()
            if unknown:
                raise CommandError(f"Teams missing from competition.json: {', '.join(sorted(unknown))}")
            # Not matched on date, so a rescheduled game is updated instead of duplicated
            _, created = Game.objects.update_or_create(
                competition=competition,
                group=row["group"],
                team_home=teams[row["team_home"]],
                team_away=teams[row["team_away"]],
                defaults={"match_date": parse(row["match_date"]), "venue": row["venue"]},
            )
            created_games += created

        choice_lists = {"teams": list(config["teams"]), **config["choice_lists"]}
        for item in config["bonus_questions"]:
            question, _ = BonusQuestion.objects.get_or_create(
                question=item["question"], competition=competition
            )
            for text in choice_lists[item["choices"]]:
                # Not get_or_create: choice text is not unique in the database
                choice = BonusChoices.objects.filter(choice=text).first()
                if choice is None:
                    choice = BonusChoices.objects.create(choice=text)
                BonusQuestionChoices.objects.get_or_create(question=question, choice=choice)

        self.stdout.write(self.style.SUCCESS(
            f"{competition.name}: {len(teams)} teams, {len(rows)} games ({created_games} new), "
            f"{len(config['bonus_questions'])} bonus questions"
        ))
