from rest_framework import serializers

from .models import (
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


class BonusChoicesSerializer(serializers.ModelSerializer):
    class Meta:
        model = BonusChoices
        fields = ["id", "choice"]


class BonusQuestionChoicesSerializer(serializers.ModelSerializer):
    class Meta:
        model = BonusQuestionChoices
        fields = ["id", "choice", "question"]

    def to_representation(self, instance):
        # Written as an id, returned as an object
        data = super().to_representation(instance)
        data["choice"] = BonusChoicesSerializer(instance.choice).data
        return data


class BonusQuestionSerializer(serializers.ModelSerializer):
    choices = BonusQuestionChoicesSerializer(
        source="available_question_choices", many=True, read_only=True
    )

    correct_answer = serializers.SerializerMethodField()

    class Meta:
        model = BonusQuestion
        fields = ["id", "question", "competition", "choices", "correct_answer"]

    def get_correct_answer(self, obj):
        if obj.correct_choice:
            return BonusQuestionChoicesSerializer(obj.correct_choice).data
        return None


class ParticipantSerializer(serializers.ModelSerializer):
    class Meta:
        model = Participant
        fields = ["id", "paid"]


class CompetitionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Competition
        fields = ["id", "name", "start_date"]


class UserBonusAnswerSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserBonusAnswer
        fields = ["id", "user", "question", "answer"]
        read_only_fields = ["user"]

    def validate_question(self, question):
        # Otherwise an open answer could be moved to a question that is already locked
        if self.instance and self.instance.question_id != question.id:
            raise serializers.ValidationError("The question of an answer cannot be changed.")
        return question

    def validate(self, attrs):
        question = attrs.get("question") or self.instance.question
        answer = attrs.get("answer")
        if answer and answer.question_id != question.id:
            raise serializers.ValidationError({"answer": "Invalid choice for this question."})
        return attrs


class TeamSerializer(serializers.ModelSerializer):

    class Meta:
        model = Team
        fields = ['name', 'country_code', 'flag_url']

class GameSerializer(serializers.ModelSerializer):
    team_home = TeamSerializer(read_only=True)
    team_away = TeamSerializer(read_only=True)

    class Meta:
        model = Game
        fields = '__all__'

class UserGuessSerializer(serializers.ModelSerializer):
    match = GameSerializer(read_only=True)

    class Meta:
        model = UserGuess
        fields = '__all__'

class PlayerGuessSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserGuess
        fields = ['match', 'guess_home', 'guess_away']

class UserGuessCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserGuess
        fields = ['id', 'match', 'guess_home', 'guess_away']

    def validate_match(self, match):
        # Otherwise an open guess could be moved to a match that is already played
        if self.instance and self.instance.match_id != match.id:
            raise serializers.ValidationError("The match of a guess cannot be changed.")
        return match

