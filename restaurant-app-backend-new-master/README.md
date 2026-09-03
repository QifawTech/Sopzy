# Restaurant App Backend

A FastAPI-based multi-store restaurant management backend with order processing, menu management, payment integration, and dashboard analytics. Built with async-first architecture using MongoDB (Beanie ODM) and containerized for Google Cloud Run deployment.

## Tech Stack

- **Framework**: FastAPI 0.115+ / Python 3.12
- **Database**: MongoDB with Motor (async driver) + Beanie (ODM)
- **Auth**: JWT (python-jose) + bcrypt password hashing
- **Payments**: PhonePe payment gateway SDK
- **Package Manager**: [uv](https://docs.astral.sh/uv/)
- **Linting/Formatting**: ruff, mypy (strict mode)
- **Testing**: pytest + pytest-asyncio + hypothesis

## Project Structure

```
app/
├── main.py                  # FastAPI app entry point, lifespan, middleware
├── api/
│   ├── dependencies.py      # Auth & role-based access dependencies
│   └── v1/                  # Version 1 API routes
│       ├── auth.py          # Register, login, logout, refresh, me
│       ├── store.py         # Store CRUD, menu import
│       ├── menu.py          # Menu items & categories CRUD
│       ├── orders.py        # Order creation, status, filtering
│       ├── quotes.py        # Quote management
│       ├── payments.py      # PhonePe initiation, status, webhook
│       └── dashboard.py     # Analytics & summary stats
├── core/
│   ├── config.py            # Pydantic settings from .env
│   └── security.py          # JWT creation/validation, password hashing
├── models/
│   ├── database.py          # Beanie document models (MongoDB)
│   └── schemas.py           # Pydantic request/response schemas
├── services/                # Business logic layer
│   ├── user_service.py
│   ├── store_service.py
│   ├── menu_service.py
│   ├── order_service.py
│   ├── quote_service.py
│   ├── payment_service.py
│   └── dashboard_service.py
└── utils/
    ├── menu_import.py       # CSV/Excel menu bulk import
    └── qr_code.py           # QR code generation
tests/
├── conftest.py              # Async fixtures (test DB, HTTP client)
├── unit/                    # Pure-logic unit tests
└── integration/             # DB-touching / endpoint tests
```

## Features

- **Multi-store management** with store-specific settings, QR codes, and payment configs
- **Role-based access control**: regular users, store admins, super admins
- **JWT authentication** with refresh token rotation
- **Menu management** with categories, bulk import (CSV/Excel), and image support
- **Order lifecycle**: quote -> order -> payment -> status tracking
- **PhonePe payment gateway** with webhook processing (sandbox + production)
- **Dashboard analytics**: daily trends, hourly distribution, top items, order type split
- **Rate limiting** on auth endpoints (SlowAPI)
- **CORS** middleware with configurable origins

## Getting Started

### Prerequisites

- Python 3.12+
- MongoDB (local or Atlas)
- [uv](https://docs.astral.sh/uv/) package manager

### Setup

```bash
# Clone and navigate to the project
cd Backend_New

# Install dependencies
uv sync

# Install dev dependencies
uv sync --dev

# Copy environment file and configure
cp .env.example .env
```

### Environment Variables

| Variable | Default | Description |
|---|---|---|
| `MONGODB_STRING` | `mongodb://localhost:27017` | MongoDB connection string |
| `DATABASE_NAME` | `restaurant_application` | Database name |
| `JWT_SECRET` | `Secret` | JWT signing secret (**change in production**) |
| `JWT_ALGORITHM` | `HS256` | JWT algorithm |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `30` | Access token TTL |
| `REFRESH_TOKEN_EXPIRE_DAYS` | `7` | Refresh token TTL |
| `FRONTEND_APP_URL` | `http://localhost:5173` | Frontend URL for redirects |

### Run

```bash
# Development with hot reload
uv run uvicorn app.main:app --reload

# Or using the dev entry point
uv run python main.py
```

The API will be available at `http://localhost:8000`. Interactive docs at `/docs` (Swagger) and `/redoc`.

## API Endpoints

### Auth (`/api/v1/auth`)
| Method | Endpoint | Description | Auth |
|---|---|---|---|
| POST | `/register` | Register user | Public |
| POST | `/register-super-admin` | Register super admin | Public (one-time) |
| POST | `/login` | Login | Public |
| POST | `/logout` | Logout & revoke token | Bearer |
| POST | `/refresh` | Refresh access token | Refresh token |
| GET | `/me` | Current user info | Bearer |

### Stores (`/api/v1`)
| Method | Endpoint | Description | Auth |
|---|---|---|---|
| POST | `/store/register` | Register new store | Public |
| GET | `/store/{store_id}` | Public store info | Public |
| GET | `/stores` | List all stores | Super Admin |
| POST | `/store` | Create store | Super Admin |
| PUT | `/store/{store_id}` | Update store | Store Admin |
| PATCH | `/store/{store_id}/payment-config` | Update payment config | Store Admin |
| POST | `/store/{store_id}/import-menu-file` | Import menu (upload) | Store Admin |

### Menu (`/api/v1/menu`)
| Method | Endpoint | Description | Auth |
|---|---|---|---|
| GET | `/store/{store_id}` | Public menu (active items) | Public |
| GET | `/store/{store_id}/admin` | All menu items (paginated) | Store Admin |
| POST | `/store/{store_id}` | Create item | Store Admin |
| PUT | `/{item_id}` | Update item | Store Admin |
| POST | `/store/{store_id}/categories` | Create category | Store Admin |
| GET | `/store/{store_id}/categories/public` | Public categories | Public |

### Orders (`/api/v1/orders`)
| Method | Endpoint | Description | Auth |
|---|---|---|---|
| POST | `/create` | Create order | Public |
| GET | `/store/{store_id}` | List orders (paginated) | Store Admin |
| GET | `/store/{store_id}/today` | Today's orders | Store Admin |
| PATCH | `/{order_id}/status` | Update order status | Store Admin |
| GET | `/store/{store_id}/filter` | Filter by date range | Store Admin |

### Payments (`/api/v1/payments`)
| Method | Endpoint | Description | Auth |
|---|---|---|---|
| POST | `/initiate` | Initiate PhonePe payment | Public |
| GET | `/status/{order_id}` | Check payment status | Public |
| POST | `/webhook` | PhonePe callback | Webhook |

### Dashboard (`/api/v1/dashboard`)
| Method | Endpoint | Description | Auth |
|---|---|---|---|
| GET | `/store/{store_id}/today` | Today's summary | Store Admin |
| GET | `/store/{store_id}/date/{date}` | Summary by date | Store Admin |
| GET | `/store/{store_id}/date-range/{start}/{end}` | Summary by range | Store Admin |
| GET | `/store/{store_id}/analytics` | Detailed analytics | Store Admin |

### Health
| Method | Endpoint | Description |
|---|---|---|
| GET | `/health` | Application health check |

## Testing

```bash
# Run all tests
uv run pytest

# Unit tests only
uv run pytest tests/unit/

# Integration tests only
uv run pytest tests/integration/

# Verbose with output
uv run pytest -v -s
```

> Integration tests require a running MongoDB instance. Tests use a separate `restaurant_app_test` database that is cleaned up after each run.

## Code Quality

```bash
# Format
uv run ruff format .

# Lint
uv run ruff check .

# Type check
uv run mypy .
```

## Docker

```bash
# Build
docker build -t restaurant-backend .

# Run
docker run -p 8080:8080 \
  -e MONGODB_STRING=mongodb://host.docker.internal:27017 \
  -e JWT_SECRET=your-production-secret \
  restaurant-backend
```

The Docker image is optimized for Google Cloud Run (port 8080, 2 workers).

## License

Private - All rights reserved.
