import pytest

from app.utils.slug import RESERVED_SLUGS, is_reserved_slug, slugify


class TestSlugify:
    @pytest.mark.parametrize(
        ("title", "expected"),
        [
            ("About Us", "about-us"),
            ("Refund Policy!", "refund-policy"),
            ("  Leading and trailing  ", "leading-and-trailing"),
            ("Multiple   Spaces", "multiple-spaces"),
            ("UPPER lower MiXeD", "upper-lower-mixed"),
            ("Joe's Café", "joes-caf"),
            ("FAQ — General", "faq-general"),
            ("page---with--multiple-hyphens", "page-with-multiple-hyphens"),
            ("123 numbers ok", "123-numbers-ok"),
        ],
    )
    def test_slugify_outputs(self, title: str, expected: str) -> None:
        assert slugify(title) == expected

    def test_slugify_empty_string(self) -> None:
        assert slugify("") == ""

    def test_slugify_only_special_chars(self) -> None:
        assert slugify("!!!@@@###") == ""


class TestIsReservedSlug:
    @pytest.mark.parametrize("slug", sorted(RESERVED_SLUGS))
    def test_known_reserved_slugs(self, slug: str) -> None:
        assert is_reserved_slug(slug) is True

    @pytest.mark.parametrize("slug", ["about-us", "faq", "refund-policy", "contact"])
    def test_user_slugs_allowed(self, slug: str) -> None:
        assert is_reserved_slug(slug) is False

    def test_case_insensitive(self) -> None:
        assert is_reserved_slug("CART") is True
