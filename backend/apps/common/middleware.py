"""Small response-hardening middleware."""


class ApiNoStoreMiddleware:
    """Mark every /api/ response as non-cacheable.

    The API returns per-user, per-tenant data (grades, rosters, exam
    attempts). Without an explicit header a browser or shared proxy may
    keep and re-serve it, including after logout.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        if request.path.startswith("/api/") and "Cache-Control" not in response:
            response["Cache-Control"] = "no-store"
            response["Pragma"] = "no-cache"
        return response
