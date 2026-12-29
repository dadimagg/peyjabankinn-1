import hashlib

from rest_framework.throttling import SimpleRateThrottle


class LoginThrottle(SimpleRateThrottle):
    """
    Limits login attempts per username and IP address.
    Not per IP alone, since many players can share one network.
    """
    scope = "login"

    def get_cache_key(self, request, view):
        username = request.data.get("username", "") if hasattr(request.data, "get") else ""
        ident = f"{self.get_ident(request)}:{str(username).strip().lower()}"
        return self.cache_format % {
            "scope": self.scope,
            "ident": hashlib.sha256(ident.encode()).hexdigest(),
        }
