FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1

RUN pip install --no-cache-dir uv

RUN uv pip install --system fastapi uvicorn websockets "motor>=3.6,<3.7" "beanie>=1.27,<2.0" pydantic pydantic-settings python-jose bcrypt cryptography python-multipart python-dotenv "qrcode[pil]" pillow pandas openpyxl slowapi email-validator "setuptools<81" bleach boto3 httpx "google-auth>=2.30" requests

# Keep the `app` package importable: app/main.py uses `from app.api...`,
# so the workdir must be the PARENT of the `app` folder.
COPY app /code/app

WORKDIR /code

EXPOSE 8080

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8080"]
