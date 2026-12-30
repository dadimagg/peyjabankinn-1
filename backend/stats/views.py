from django.db.models import Count, Max, Q, Sum
from django.http import Http404
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from api.models import Team
from stats.models import PlayerStat

TOTALS = ("goals", "shots", "saves", "shots_faced", "penalty_saves", "suspensions")


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def team_players(request, code):
    """The players of a team with their totals, most goals first."""
    # The same country can be stored twice, under names in two languages
    teams = Team.objects.filter(country_code__iexact=code)
    if not teams.exists():
        raise Http404
    stats = PlayerStat.objects.filter(team__in=teams)
    competition_id = request.query_params.get("competition")
    if competition_id:
        stats = stats.filter(game__competition_id=competition_id)

    players = stats.order_by().values("name").annotate(
        number=Max("number"),
        matches=Count("id"),
        red_cards=Count("id", filter=Q(red_card=True)),
        **{f"total_{field}": Sum(field) for field in TOTALS},
    )
    rows = [
        {
            "name": p["name"],
            "number": p["number"],
            "matches": p["matches"],
            "red_cards": p["red_cards"],
            **{field: p[f"total_{field}"] for field in TOTALS},
        }
        for p in players
    ]
    rows.sort(key=lambda p: (-p["goals"], -p["saves"], p["name"]))
    return Response({
        "matches": stats.values("game").distinct().count(),
        "players": rows,
    })
