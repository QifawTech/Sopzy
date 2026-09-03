from app.utils.html_sanitize import sanitize_page_html


class TestSanitizePageHtml:
    def test_strips_script_tags(self) -> None:
        result = sanitize_page_html("<p>hi</p><script>alert(1)</script>")
        assert "<script" not in result
        assert "alert(1)" not in result

    def test_strips_event_handlers(self) -> None:
        result = sanitize_page_html('<p onclick="alert(1)">hi</p>')
        assert "onclick" not in result

    def test_strips_javascript_href(self) -> None:
        result = sanitize_page_html('<a href="javascript:alert(1)">x</a>')
        assert "javascript:" not in result

    def test_keeps_safe_formatting(self) -> None:
        html = "<h2>Title</h2><p><strong>bold</strong> <em>italic</em></p>"
        assert sanitize_page_html(html) == html

    def test_keeps_lists_and_links(self) -> None:
        html = '<ul><li><a href="https://example.com">link</a></li></ul>'
        assert sanitize_page_html(html) == html

    def test_strips_iframe(self) -> None:
        result = sanitize_page_html('<iframe src="https://evil"></iframe>')
        assert "<iframe" not in result

    def test_strips_style_attribute(self) -> None:
        result = sanitize_page_html('<p style="color:red">hi</p>')
        assert "style=" not in result

    def test_preserves_text_content_when_stripping(self) -> None:
        result = sanitize_page_html("<p>safe</p><script>x</script>")
        assert "safe" in result
