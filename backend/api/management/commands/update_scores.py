import os
import time

from django.core.management.base import BaseCommand, CommandError
from django.db import DatabaseError, close_old_connections

from api.livescore import LivescoreError, games_being_played, request, seconds_until_next, update_scores
from api.models import Competition


class Command(BaseCommand):
    help = (
        "Fetch scores for games being played from Highlightly. Needs HIGHLIGHTLY_API_KEY. "
        "Link the competition to a league first: --find NAME lists leagues and --league ID links one."
    )

    def add_arguments(self, parser):
        parser.add_argument("--find", metavar="NAME", help='List leagues, for example --find "World Championship"')
        parser.add_argument("--league", type=int, metavar="ID", help="Link the newest competition to this league")
        parser.add_argument("--loop", action="store_true", help="Keep running, and only ask while games are played")

    def handle(self, *args, **options):
        if options["league"]:
            return self.link(options["league"])
        if not os.getenv("HIGHLIGHTLY_API_KEY"):
            if options["loop"]:
                self.stdout.write("HIGHLIGHTLY_API_KEY is not set, live scores are off.")
                return
            raise CommandError("HIGHLIGHTLY_API_KEY is not set.")
        if options["loop"]:
            return self.loop()
        try:
            if options["find"]:
                return self.find(options["find"])
            self.report(*update_scores())
        except LivescoreError as e:
            raise CommandError(e)

    def link(self, league):
        competition = Competition.objects.order_by("-start_date").first()
        if competition is None:
            raise CommandError("There is no competition.")
        competition.livescore_league = league
        competition.save(update_fields=["livescore_league"])
        self.stdout.write(self.style.SUCCESS(f"{competition} is linked to league {league}."))

    def find(self, name):
        rows, left = request("leagues", leagueName=name)
        for row in rows:
            country = (row.get("country") or {}).get("name", "")
            seasons = ", ".join(str(s.get("season")) for s in row.get("seasons") or [])
            self.stdout.write(f"{row.get('id')}  {row.get('name')}  ({country})  {seasons}")
        self.stdout.write(f"{len(rows)} leagues. Requests left today: {left}")

    def report(self, messages, left):
        for message in messages or ["No games are being played."]:
            self.stdout.write(message)
        if left is not None:
            self.stdout.write(f"Requests left today: {left}")

    def loop(self):
        self.stdout.write("Waiting for games.")
        while True:
            wait = 60
            try:
                close_old_connections()
                if games_being_played().exists():
                    messages, left = update_scores()
                    self.report(messages, left)
                    wait = seconds_until_next(left)
            except LivescoreError as e:
                self.stderr.write(str(e))
                # A wrong key or no requests left will not fix itself in a minute
                wait = 900 if e.status in (401, 403, 429) else 240
            except DatabaseError as e:
                self.stderr.write(f"Database: {e}")  # starting up, or not migrated yet
            time.sleep(wait)
