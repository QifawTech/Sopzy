import secrets
from datetime import UTC, datetime, timedelta
from typing import Any

import bcrypt
from jose import JWTError, jwt


def get_password_hash(password: str) -> str:
    password_bytes = password.encode("utf-8")[:72]
    salt = bcrypt.gensalt()
    hashed = bcrypt.hashpw(password_bytes, salt)
    return hashed.decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return bcrypt.checkpw(
        plain_password.encode("utf-8")[:72],
        hashed_password.encode("utf-8"),
    )


def create_access_token(
    subject: str,
    secret: str,
    algorithm: str,
    expires_minutes: int,
) -> str:
    expire = datetime.now(UTC) + timedelta(minutes=expires_minutes)
    to_encode = {"exp": expire, "sub": subject}
    return str(jwt.encode(to_encode, secret, algorithm=algorithm))


def verify_access_token(
    token: str,
    secret: str,
    algorithm: str,
) -> dict[str, Any] | None:
    try:
        payload: dict[str, Any] = jwt.decode(token, secret, algorithms=[algorithm])
        if payload.get("sub") is None:
            return None
        return payload
    except JWTError:
        return None


def get_token_hash(token: str) -> str:
    token_bytes = token.encode("utf-8")[:72]
    salt = bcrypt.gensalt()
    hashed = bcrypt.hashpw(token_bytes, salt)
    return hashed.decode("utf-8")


def verify_token_hash(plain_token: str, hashed_token: str) -> bool:
    return bcrypt.checkpw(
        plain_token.encode("utf-8")[:72],
        hashed_token.encode("utf-8"),
    )


def create_refresh_token() -> tuple[str, str]:
    plain_token = secrets.token_urlsafe(32)
    hashed_token = get_token_hash(plain_token)
    return plain_token, hashed_token
