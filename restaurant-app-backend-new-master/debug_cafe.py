import asyncio
import sys
sys.path.insert(0, r"C:\Users\Rasheed Rahman\Qifaw Technologies\Sopzy\restaurant-app-backend-new-master")
from motor.motor_asyncio import AsyncIOMotorClient
from app.core.config import get_settings

async def main():
    s = get_settings()
    c = AsyncIOMotorClient(s.mongodb_string)
    db = c[s.database_name]
    store = await db.stores.find_one({"store_type": "cafe"})
    if store:
        print("Store:", store.get("_id"), store.get("name"), store.get("store_type"))
        menu_count = await db.menu_items.count_documents({"store_id": store["_id"]})
        print("Menu items in store:", menu_count)
        cats = await db.categories.count_documents({"store_id": store["_id"]})
        print("Categories in store:", cats)
        # Show one item
        item = await db.menu_items.find_one({"store_id": store["_id"]})
        print("Sample item keys:", list(item.keys()) if item else "none")
        if item:
            print("  is_active:", item.get("is_active"))
            print("  category:", item.get("category"))
    else:
        print("No cafe store found")
        # Show all stores
        async for st in db.stores.find({}):
            print(" Store:", st.get("_id"), st.get("name"), st.get("store_type"), st.get("type"))
    c.close()

asyncio.run(main())
