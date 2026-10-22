"""Voice Agent authentication. One shared bearer token, nothing else.

The Voice Agent has no user account in Sopzy. It presents a single token
(VOICE_AGENT_API_TOKEN) and that buys access to the /voice-agent routes only.
It must never be handed a User, a role or a JWT, so nothing here imports
get_current_user, get_current_store_admin or require_roles.
"""

import logging
import secrets

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import get_settings

logger = logging.getLogger(__name__)

_bearer = HTTPBearer()


async def require_voice_agent_token(
    credentials: HTTPAuthorizationCredentials = Depends(_bearer),
) -> None:
    configured = get_settings().voice_agent_api_token

    # Fail closed. An unset token means "the voice API is off", never "open".
    if not configured:
        raise HTTPException(
            status_code=503, detail="Voice agent API is not configured."
        )

    # Constant-time compare: never `==`. Never log the token, not even a prefix.
    if not secrets.compare_digest(credentials.credentials, configured):
        logger.warning("Voice agent authentication attempt failed")
        raise HTTPException(
            status_code=401,
            detail="Invalid or missing voice agent token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return None
