from django.contrib.auth import get_user_model
from django.contrib.auth.backends import ModelBackend
from django.db.models import Q


class UsernameOrEmailBackend(ModelBackend):
    """
    Log in with username or email, ignoring case.
    The exact username is tried first. If several accounts match, none is used.
    """

    def authenticate(self, request, username=None, password=None, **kwargs):
        user = super().authenticate(request, username=username, password=password, **kwargs)
        if user or not username or password is None:
            return user

        name = username.strip()
        matches = get_user_model().objects.filter(
            Q(username__iexact=name) | Q(email__iexact=name)
        ).exclude(username=username)[:2]
        if len(matches) != 1:
            return None

        user = matches[0]
        if user.check_password(password) and self.user_can_authenticate(user):
            return user
        return None
