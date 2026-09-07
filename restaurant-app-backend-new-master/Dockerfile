FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1

RUN pip install --no-cache-dir uv

RUN uv pip install --system fastapi uvicorn "motor>=3.6,<3.7" "beanie>=1.27,<2.0" pydantic pydantic-settings python-jose bcrypt cryptography python-multipart python-dotenv "qrcode[pil]" pillow pandas openpyxl slowapi email-validator "setuptools<81" bleach

COPY app /app

EXPOSE 8080

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8080"]
