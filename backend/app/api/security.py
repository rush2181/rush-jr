"""Permission check between the app and the backend.

If RUSH_APP_TOKEN is set, every /api/v1 request must send
`Authorization: Bearer <token>`. This is a single-user shared secret, not a
full user account system (see ARCHITECTURE.md, "Security").
"""

import hmac

from fastapi import HTTPException, Request, status


def require_app_token(request: Request) -> None:
    expected = request.app.state.settings.app_token
    if expected is None or not expected.get_secret_value():
        return
    header = request.headers.get("authorization", "")
    scheme, _, token = header.partition(" ")
    if scheme.lower() != "bearer" or not hmac.compare_digest(token, expected.get_secret_value()):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Missing or invalid app token.")
