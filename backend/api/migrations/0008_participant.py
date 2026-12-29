import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models
from django.utils import timezone


def add_existing(apps, schema_editor):
    """Add users who have already guessed in a competition that has not started."""
    Participant = apps.get_model('api', 'Participant')
    UserGuess = apps.get_model('api', 'UserGuess')
    UserBonusAnswer = apps.get_model('api', 'UserBonusAnswer')

    now = timezone.now()
    guesses = UserGuess.objects.filter(match__competition__start_date__gt=now)
    answers = UserBonusAnswer.objects.filter(question__competition__start_date__gt=now)
    pairs = set(guesses.values_list('user_id', 'match__competition_id'))
    pairs |= set(answers.values_list('user_id', 'question__competition_id'))
    Participant.objects.bulk_create(
        Participant(user_id=user_id, competition_id=competition_id) for user_id, competition_id in pairs
    )


class Migration(migrations.Migration):

    dependencies = [
        ('api', '0007_alter_game_group'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name='Participant',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('paid', models.BooleanField(default=False)),
                ('competition', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='participants', to='api.competition')),
                ('user', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='participations', to=settings.AUTH_USER_MODEL)),
            ],
            options={
                'unique_together': {('user', 'competition')},
            },
        ),
        migrations.RunPython(add_existing, migrations.RunPython.noop),
    ]
