import csv
from io import BytesIO, StringIO
from typing import Any

import pandas as pd
from beanie import PydanticObjectId
from fastapi import HTTPException, UploadFile

from app.models.database import MenuCategory, MenuItem


class MenuImporter:
    def __init__(self, store_id: str) -> None:
        self.store_id = PydanticObjectId(store_id)

    async def import_from_file(self, file: UploadFile) -> dict[str, Any]:
        if not self._is_valid_file_type(file.filename):
            raise HTTPException(
                status_code=400,
                detail="Invalid file type. Only CSV and Excel files are supported.",
            )

        content = await file.read()

        if file.filename and file.filename.endswith(".csv"):
            return await self._import_from_csv(content)
        return await self._import_from_excel(content)

    async def import_from_local_path(self, file_path: str) -> dict[str, Any]:
        if file_path.endswith(".csv"):
            return await self._import_csv_from_path(file_path)
        elif file_path.endswith((".xlsx", ".xls")):
            return await self._import_excel_from_path(file_path)
        else:
            raise HTTPException(
                status_code=400,
                detail="Invalid file type. Only CSV and Excel files are supported.",
            )

    def _is_valid_file_type(self, filename: str | None) -> bool:
        if not filename:
            return False
        return filename.lower().endswith((".csv", ".xlsx", ".xls"))

    @staticmethod
    def _normalize_row(row: dict[str, Any]) -> dict[str, Any]:
        return {
            str(key).strip().lower().lstrip("\ufeff"): value
            for key, value in row.items()
        }

    async def _import_from_csv(self, content: bytes) -> dict[str, Any]:
        content_str = content.decode("utf-8-sig")
        lines = content_str.strip().split("\n")
        if not lines:
            raise HTTPException(status_code=400, detail="Empty file")

        headers = [h.strip().lower().lstrip("\ufeff") for h in lines[0].split(",")]

        if "category_name" in headers and len(headers) == 1:
            return await self._import_categories_from_csv(content_str)
        elif "item_name" in headers and "category_name" in headers:
            return await self._import_items_from_csv(content_str)
        else:
            raise HTTPException(
                status_code=400,
                detail=(
                    "Invalid CSV format. Expected 'category_name'"
                    " or 'item_name,category_name,price'"
                ),
            )

    async def _import_from_excel(self, content: bytes) -> dict[str, Any]:
        df_dict = pd.read_excel(BytesIO(content), sheet_name=None)

        results: dict[str, Any] = {
            "categories_imported": 0,
            "items_imported": 0,
            "errors": [],
        }

        for _sheet_name, df in df_dict.items():
            df.columns = [str(c).strip().lower().lstrip("\ufeff") for c in df.columns]
            if "category_name" in df.columns and len(df.columns) == 1:
                cat_result = await self._import_categories_from_dataframe(df)
                results["categories_imported"] += cat_result["categories_imported"]
                results["errors"].extend(cat_result.get("errors", []))
            elif "item_name" in df.columns and "category_name" in df.columns:
                item_result = await self._import_items_from_dataframe(df)
                results["items_imported"] += item_result["items_imported"]
                results["errors"].extend(item_result.get("errors", []))

        return results

    async def _import_csv_from_path(self, file_path: str) -> dict[str, Any]:
        try:
            with open(file_path, encoding="utf-8") as file:
                content = file.read()
                return await self._import_from_csv(content.encode("utf-8"))
        except FileNotFoundError as e:
            raise HTTPException(
                status_code=404, detail=f"File not found: {file_path}"
            ) from e

    async def _import_excel_from_path(self, file_path: str) -> dict[str, Any]:
        try:
            with open(file_path, "rb") as f:
                content = f.read()
                return await self._import_from_excel(content)
        except FileNotFoundError as e:
            raise HTTPException(
                status_code=404, detail=f"File not found: {file_path}"
            ) from e

    async def _import_categories_from_csv(self, content: str) -> dict[str, Any]:
        reader = csv.DictReader(StringIO(content))
        categories_imported = 0
        errors: list[str] = []

        for row in reader:
            try:
                row = self._normalize_row(row)
                category_name = row.get("category_name", "").strip()
                if not category_name:
                    continue

                existing = await MenuCategory.find_one(
                    {
                        "category_name": category_name,
                        "store": self.store_id,
                    }
                )
                if not existing:
                    category = MenuCategory(
                        category_name=category_name,
                        store=self.store_id,
                    )
                    await category.insert()
                    categories_imported += 1

            except Exception as e:
                errors.append(f"Error importing category '{category_name}': {e!s}")

        return {
            "categories_imported": categories_imported,
            "items_imported": 0,
            "errors": errors,
        }

    async def _import_items_from_csv(self, content: str) -> dict[str, Any]:
        reader = csv.DictReader(StringIO(content))
        items_imported = 0
        errors: list[str] = []

        for row in reader:
            try:
                row = self._normalize_row(row)
                if await self._import_single_item(row):
                    items_imported += 1
            except Exception as e:
                item_name = row.get("item_name", "Unknown")
                errors.append(f"Error importing item '{item_name}': {e!s}")

        return {
            "categories_imported": 0,
            "items_imported": items_imported,
            "errors": errors,
        }

    async def _import_categories_from_dataframe(
        self, df: pd.DataFrame
    ) -> dict[str, Any]:
        categories_imported = 0
        errors: list[str] = []

        for _, row in df.iterrows():
            try:
                category_name = str(row.get("category_name", "")).strip()
                if not category_name or category_name == "nan":
                    continue

                existing = await MenuCategory.find_one(
                    {
                        "category_name": category_name,
                        "store": self.store_id,
                    }
                )
                if not existing:
                    category = MenuCategory(
                        category_name=category_name,
                        store=self.store_id,
                    )
                    await category.insert()
                    categories_imported += 1

            except Exception as e:
                errors.append(f"Error importing category '{category_name}': {e!s}")

        return {
            "categories_imported": categories_imported,
            "errors": errors,
        }

    async def _import_items_from_dataframe(self, df: pd.DataFrame) -> dict[str, Any]:
        items_imported = 0
        errors: list[str] = []

        for _, row in df.iterrows():
            try:
                row_dict = row.to_dict()
                if await self._import_single_item(row_dict):
                    items_imported += 1
            except Exception as e:
                item_name = str(row.get("item_name", "Unknown"))
                errors.append(f"Error importing item '{item_name}': {e!s}")

        return {
            "items_imported": items_imported,
            "errors": errors,
        }

    async def _import_single_item(self, row: dict[str, Any]) -> bool:
        item_name = str(row.get("item_name", "")).strip()
        category_name = str(row.get("category_name", "")).strip()
        price_str = str(row.get("price", "")).strip()

        if not item_name or item_name == "nan":
            return False

        if not category_name or category_name == "nan":
            raise ValueError("Category name is required")

        try:
            price = int(float(price_str)) if price_str and price_str != "nan" else 0
        except (ValueError, TypeError) as e:
            raise ValueError(f"Invalid price format: {price_str}") from e

        category = await MenuCategory.find_one(
            {"category_name": category_name, "store": self.store_id}
        )
        if not category:
            category = MenuCategory(category_name=category_name, store=self.store_id)
            await category.insert()

        existing_item = await MenuItem.find_one(
            {"name": item_name, "store": self.store_id}
        )
        if existing_item:
            return False

        description = str(row.get("description", "")).strip()
        if description == "nan":
            description = ""

        status_str = str(row.get("status", "true")).strip().lower()
        item_status = status_str in ["true", "1", "yes", "enabled"]

        image = str(row.get("image", "")).strip()
        image_val = None if image == "nan" or not image else image

        item = MenuItem(
            name=item_name,
            price=price,
            category=category.id,
            description=description if description else None,
            status=item_status,
            store=self.store_id,
            image=image_val,
        )
        await item.insert()
        return True


async def import_menu_from_file(store_id: str, file: UploadFile) -> dict[str, Any]:
    importer = MenuImporter(store_id)
    return await importer.import_from_file(file)


async def import_menu_from_local_path(store_id: str, file_path: str) -> dict[str, Any]:
    importer = MenuImporter(store_id)
    return await importer.import_from_local_path(file_path)
