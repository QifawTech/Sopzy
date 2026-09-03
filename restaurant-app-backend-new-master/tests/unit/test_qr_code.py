from hypothesis import given
from hypothesis import settings as hypothesis_settings
from hypothesis import strategies as st

from app.utils.qr_code import generate_qr_code, generate_store_id


class TestGenerateStoreId:
    def test_simple_name(self) -> None:
        assert generate_store_id("My Store") == "my-store"

    def test_special_characters_removed(self) -> None:
        assert generate_store_id("Joe's Café!") == "joes-caf"

    def test_multiple_spaces(self) -> None:
        assert generate_store_id("The   Big   Store") == "the-big-store"

    def test_leading_trailing_spaces(self) -> None:
        assert generate_store_id("  Trimmed  ") == "trimmed"

    def test_mixed_case(self) -> None:
        assert generate_store_id("UPPER lower MiXeD") == "upper-lower-mixed"

    @given(
        st.text(
            min_size=1,
            max_size=50,
            alphabet=st.characters(whitelist_categories=("L", "N", "Zs")),
        )
    )
    @hypothesis_settings(max_examples=20, deadline=None)
    def test_output_is_lowercase_alphanumeric_hyphens(self, name: str) -> None:
        result = generate_store_id(name)
        if result:
            assert result == result.lower()
            assert all(c.isalnum() or c == "-" for c in result)


class TestGenerateQrCode:
    def test_returns_base64_data_uri(self) -> None:
        result = generate_qr_code("https://example.com/shop/test")
        assert result.startswith("data:image/png;base64,")

    def test_different_input_different_output(self) -> None:
        qr1 = generate_qr_code("https://example.com/a")
        qr2 = generate_qr_code("https://example.com/b")
        assert qr1 != qr2
