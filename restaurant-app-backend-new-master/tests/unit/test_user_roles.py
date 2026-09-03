import pytest

from app.models.database import UserRole, resolve_role


class TestResolveRole:
    @pytest.mark.parametrize(
        ("role", "is_super_admin", "is_store_admin", "expected"),
        [
            ("captain", False, False, "captain"),
            ("kot", False, False, "kot"),
            ("kot", True, False, "kot"),  # explicit role wins over booleans
            (None, True, False, "super_admin"),
            (None, False, True, "store_admin"),
            (None, True, True, "super_admin"),  # super_admin wins over store_admin
            (None, False, False, None),  # not staff/admin → no role
        ],
    )
    def test_resolve_role(
        self,
        role: UserRole | None,
        is_super_admin: bool,
        is_store_admin: bool,
        expected: UserRole | None,
    ) -> None:
        assert resolve_role(role, is_super_admin, is_store_admin) == expected
