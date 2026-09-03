from hypothesis import given
from hypothesis import settings as hypothesis_settings
from hypothesis import strategies as st

from app.core.security import (
    create_access_token,
    create_refresh_token,
    get_password_hash,
    get_token_hash,
    verify_access_token,
    verify_password,
    verify_token_hash,
)

JWT_SECRET = "test-secret-key-for-unit-tests"
JWT_ALGORITHM = "HS256"


class TestPasswordHashing:
    def test_hash_returns_bcrypt_string(self) -> None:
        hashed = get_password_hash("mypassword")
        assert hashed.startswith("$2b$")

    def test_verify_correct_password(self) -> None:
        password = "correct-horse-battery-staple"
        hashed = get_password_hash(password)
        assert verify_password(password, hashed) is True

    def test_verify_incorrect_password(self) -> None:
        hashed = get_password_hash("realpassword")
        assert verify_password("wrongpassword", hashed) is False

    @given(st.text(min_size=1, max_size=72))
    @hypothesis_settings(max_examples=5, deadline=None)
    def test_hash_roundtrip_property(self, password: str) -> None:
        hashed = get_password_hash(password)
        assert verify_password(password, hashed) is True


class TestAccessToken:
    def test_create_and_verify(self) -> None:
        token = create_access_token(
            subject="user123",
            secret=JWT_SECRET,
            algorithm=JWT_ALGORITHM,
            expires_minutes=30,
        )
        payload = verify_access_token(token, JWT_SECRET, JWT_ALGORITHM)
        assert payload["sub"] == "user123"
        assert "exp" in payload

    def test_verify_invalid_token(self) -> None:
        result = verify_access_token("not.a.token", JWT_SECRET, JWT_ALGORITHM)
        assert result is None

    def test_verify_wrong_secret(self) -> None:
        token = create_access_token(
            subject="user123",
            secret=JWT_SECRET,
            algorithm=JWT_ALGORITHM,
            expires_minutes=30,
        )
        result = verify_access_token(token, "wrong-secret", JWT_ALGORITHM)
        assert result is None

    def test_expired_token(self) -> None:
        token = create_access_token(
            subject="user123",
            secret=JWT_SECRET,
            algorithm=JWT_ALGORITHM,
            expires_minutes=-1,
        )
        result = verify_access_token(token, JWT_SECRET, JWT_ALGORITHM)
        assert result is None


class TestRefreshToken:
    def test_create_returns_plain_and_hash(self) -> None:
        plain, hashed = create_refresh_token()
        assert isinstance(plain, str)
        assert isinstance(hashed, str)
        assert plain != hashed
        assert hashed.startswith("$2b$")

    def test_two_tokens_are_different(self) -> None:
        plain1, _ = create_refresh_token()
        plain2, _ = create_refresh_token()
        assert plain1 != plain2

    def test_verify_token_hash_correct(self) -> None:
        plain, hashed = create_refresh_token()
        assert verify_token_hash(plain, hashed) is True

    def test_verify_token_hash_incorrect(self) -> None:
        plain, _ = create_refresh_token()
        _, other_hash = create_refresh_token()
        assert verify_token_hash(plain, other_hash) is False


class TestTokenHash:
    def test_hash_returns_bcrypt_string(self) -> None:
        hashed = get_token_hash("some-token-value")
        assert hashed.startswith("$2b$")

    @given(st.text(min_size=1, max_size=43))
    @hypothesis_settings(max_examples=5, deadline=None)
    def test_hash_roundtrip_property(self, token: str) -> None:
        hashed = get_token_hash(token)
        assert verify_token_hash(token, hashed) is True
