import base64
import re
from io import BytesIO

import qrcode
from qrcode.constants import ERROR_CORRECT_L


def generate_store_id(store_name: str) -> str:
    store_id = re.sub(r"[^a-zA-Z0-9\s]", "", store_name)
    store_id = re.sub(r"\s+", "-", store_id.strip())
    return store_id.lower()


def generate_qr_code(data: str) -> str:
    qr = qrcode.QRCode(
        version=1,
        error_correction=ERROR_CORRECT_L,
        box_size=10,
        border=4,
    )
    qr.add_data(data)
    qr.make(fit=True)

    img = qr.make_image(fill_color="black", back_color="white")

    buffer = BytesIO()
    img.save(buffer, format="PNG")
    buffer.seek(0)

    qr_code_base64 = base64.b64encode(buffer.getvalue()).decode()
    return f"data:image/png;base64,{qr_code_base64}"
