import re

RESERVED_SLUGS: frozenset[str] = frozenset(
    {
        "cart",
        "checkout",
        "orders",
        "order",
        "menu",
        "admin",
        "login",
        "logout",
        "register",
        "page",
    }
)


def slugify(text: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9\s-]", "", text)
    cleaned = re.sub(r"[\s-]+", "-", cleaned.strip())
    return cleaned.strip("-").lower()


def is_reserved_slug(slug: str) -> bool:
    return slug.lower() in RESERVED_SLUGS
