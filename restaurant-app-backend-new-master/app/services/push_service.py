import logging
import os

import httpx
from beanie import PydanticObjectId

from app.models.database import User

logger = logging.getLogger(__name__)

_token_cache: dict[str, object] = {}


def _access_token() -> str | None:
    """OAuth token for FCM HTTP v1 from the service account file.

    Key file path comes from GOOGLE_APPLICATION_CREDENTIALS env.
    Place the file on the server, tell the path, never commit it.
    """
    try:
        from google.auth.transport.requests import Request
        from google.oauth2 import service_account
    except ImportError:
        logger.warning("Push sender idle: google-auth not installed")
        return None
    path = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS", "")
    if not path or not os.path.exists(path):
        return None
    cached = _token_cache.get("token")
    if cached:
        return str(cached)
    try:
        creds = service_account.Credentials.from_service_account_file(
            path, scopes=["https://www.googleapis.com/auth/firebase.messaging"]
        )
        creds.refresh(Request())
        _token_cache["token"] = creds.token
        return str(creds.token)
    except Exception:
        logger.exception("Push sender: service account failed")
        return None


def _project_id() -> str | None:
    path = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS", "")
    if not path or not os.path.exists(path):
        return None
    try:
        import json

        with open(path) as f:
            return json.load(f).get("project_id")
    except Exception:
        return None


async def send_to_user(user_id: str, title: str, body: str, data: dict | None = None) -> bool:
    """Best-effort push. False when keys missing or user has no token."""
    try:
        user = await User.get(PydanticObjectId(user_id))
    except Exception:
        return False
    if user is None or not user.fcm_tokens:
        logger.warning("Push skip: no tokens for user %s", user_id)
        return False
    token = _access_token()
    project = _project_id()
    if not token or not project:
        logger.warning("Push skip: no signing key configured")
        return False
    ok = False
    dead: list[str] = []
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            for device in user.fcm_tokens:
                resp = await client.post(
                    f"https://fcm.googleapis.com/v1/projects/{project}/messages:send",
                    headers={
                        "Authorization": f"Bearer {token}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "message": {
                            "token": device,
                            "notification": {"title": title, "body": body},
                            "data": {k: str(v) for k, v in (data or {}).items()},
                        }
                    },
                )
                if resp.status_code == 401:
                    _token_cache.pop("token", None)
                if resp.status_code == 404 or "NotRegistered" in resp.text:
                    dead.append(device)
                ok = ok or resp.status_code < 300
    except Exception:
        logger.exception("Push sender failed")
        return False
    if dead:
        try:
            user.fcm_tokens = [t for t in (user.fcm_tokens or []) if t not in dead]
            await user.save()
            logger.warning("Push pruned %d dead tokens for user %s", len(dead), user_id)
        except Exception:
            pass
    if ok:
        logger.info("Push sent to user %s: %s", user_id, title)
    else:
        logger.warning("Push failed for user %s: %s", user_id, title)
    return ok


async def add_fcm_token(user: User, token: str) -> None:
    token = (token or "").strip()
    if not token:
        return
    tokens = list(user.fcm_tokens or [])
    if token in tokens:
        return
    tokens.append(token)
    user.fcm_tokens = tokens[-5:]
    await user.save()
