from django.urls import path

from stats.views import team_players

urlpatterns = [
    path("teams/<str:code>/players/", team_players),
]
