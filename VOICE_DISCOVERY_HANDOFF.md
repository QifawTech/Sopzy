# Voice Discovery — Handoff (what was built, how to run it, what's left)

**Last updated:** 2026-11-04
**Status:** Built and proven on the **local** machine. **Not on production. Not
committed. Not yet tried on a phone.**

Read this first in a new session. Design and reasoning live in
`VOICE_DISCOVERY_PLAN.md`; the step-by-step plan in
`VOICE_DISCOVERY_IMPLEMENTATION.md`. This file records what was actually done.

---

## 1. The feature in one paragraph

On the app's **Home tab** the customer taps **"Find food by talking"**, the agent
greets them by name ("வணக்கம் Arsath! இன்னிக்கி என்ன சாப்பிட ஆசை?"), they say a dish
("biriyani"), and the agent reads out the nearby shops that sell it — nearest
first, then most ordered, then cheapest. The same shops appear on screen as
tappable cards. Tapping a card ends the call and opens that store, where the
existing in-store ordering agent takes over. **No ratings** (Sopzy has no rating
data); ranking is distance + popularity.

---

## 2. Three repos, five pieces

| Piece | Repo | What | Status |
|---|---|---|---|
| A, B | Sopzy backend `restaurant-app-backend-new-master/` | `/voice-agent/discover/dish`, `/voice-agent/discover/greeting` | ✅ local (Phase 1) |
| C | Voice platform `E:\Qifaw-Tech\September\Voice-Agent-backend` | per-call `context` bag (5 files) | ✅ local (Phase 3) |
| D | Voice platform | "Sopzy Discovery" account + its 2 tools | ✅ local (Phase 2) — **this session** |
| E | `customer_app/` (Flutter) | Home mic, context, shop cards | ✅ code + tests (Phase 4) — **this session** |

---

## 3. Task 1 — the "Sopzy Discovery" voice account (Phase 2)

### 3.1 How it was created

A new, re-runnable script in the voice repo root:
`E:\Qifaw-Tech\September\Voice-Agent-backend\setup_sopzy_discovery.py`

```
cd E:\Qifaw-Tech\September\Voice-Agent-backend
python setup_sopzy_discovery.py --source-slug shopy --key-file <path-outside-git>
```

What it does (uses the platform's own services, not raw SQL):

1. Reads the **source** in-store account (`--source-slug`) and copies its API base
   URL, API token (decrypted then re-encrypted) and voice settings (`language`,
   `tone`, `tts_provider`, `elevenlabs_model`, `elevenlabs_voice_id`, etc.).
2. Creates the account through `TenantService.create_tenant` (as the super admin)
   — or, if `sopzy-discovery` already exists, **updates it in place** and clears
   its Redis config cache.
3. Sets `voice_config`: copied voice settings + `greeting_setup = {"mode": "api"}`
   + a food-finder persona in `prompts.<language>.instructions` for english,
   tamil, telugu, kannada, malayalam, hindi.
4. **Deletes the 7 ordering tools** a new account is auto-seeded with
   (check_menu, get_item_details, get_item_price, create_order, get_order,
   cancel_order, get_payment_info).
5. **Repoints** the seeded `get_greeting` tool at `/voice-agent/discover/greeting`.
6. Validates `find_dish_nearby` with `ToolCreate` (exactly what the dashboard
   would do), then creates/updates it.
7. Writes the widget API key to `--key-file` — **never prints it**.

Re-running was proven safe: second run said "updated", same id, still 2 tools,
exactly one discovery account.

### 3.2 Local result

| Field | Value |
|---|---|
| Name / slug | Sopzy Discovery / `sopzy-discovery` |
| Account id | `208ec2df-8a81-4431-a520-7f3a2fc92b35` |
| tenancy_type | `single` (so a call needs **no** restaurant slug) |
| api_base_url | `http://localhost:8000/api/v1` (copied from `shopy`) |
| language | `tamil` (copied from `shopy`) |
| greeting_setup | `{"mode": "api", "configured": true}` |
| Tools | exactly `find_dish_nearby` + `get_greeting` |
| Widget API key | in `dev-frontend.ps1` as `VITE_VOICE_DISCOVERY_API_KEY` (not repeated here) |

`shopy` (`fa0abee3-5fd0-4de2-a45c-22a006f563d8`) is the in-store account the app
uses locally — confirmed from `dev-frontend.ps1`. There is also an older `sopzy`
account (English, no API greeting) that the app does not use.

### 3.3 The two tool rows

```
find_dish_nearby   (offered to the AI)
  parameters:     { dish: string, required }
  GET             /voice-agent/discover/dish
  query_template: { "q": "{dish}", "lat": "{context_lat}", "lng": "{context_lng}" }

get_greeting       (internal — fetched once at connect, never offered to the AI)
  GET             /voice-agent/discover/greeting
  query_template: { "name": "{context_customer_name}", "lang": "{lang}" }
```

### 3.4 Dashboard login for this account (local only)

| | |
|---|---|
| Email | `discovery@sopzy.in` |
| Role | `tenant_admin`, tied to `sopzy-discovery` only |
| Password | **not stored here.** Given to the owner in chat on 2026-11-04. If lost, reset it (below). |

Proven: login → 200; `/api/v1/auth/me` → this account; wrong password → 401.
The super admin `admin@example.com` was **not** changed.

To reset the password: set `hashed_password = hash_password("<new>")` on the
`AdminUser` with that email (see `app/services/security.py`; pattern in
`create_super_admin.py`), or use the dashboard's change-password once logged in.

### 3.5 Gotchas learned (do not regress)

1. **The greeting tool must be named exactly `get_greeting`.** The agent looks it
   up by that name at connect, and that name is also what keeps it out of the
   AI's tool list (`INTERNAL_TOOL_NAMES`). A new name would be offered to the AI
   as a callable tool, and the greeting would silently fall back to the in-store
   preset (which needs a restaurant and fails). So the script *repoints* the
   seeded row instead of adding a new one.
2. **`get_greeting` cannot be created through `ToolCreate`** — its `{lang}` is
   not a declared parameter, so validation rejects it. That's fine because it is
   *updated* (the update path has no placeholder check) or seeded from the preset.
3. **A single-tenant account rejects any slug with 401** ("This account is
   single-tenant and has no sub-tenants"). The app must send **no**
   `sub_tenant_id`/`restaurant_id` for discovery calls.
4. **Placeholders use `context_` (underscore), never `context.`** — the
   placeholder regex `\{([a-zA-Z_][a-zA-Z0-9_]*)\}` does not allow dots.
5. **`create_tenant` auto-seeds all 8 presets** — they must be removed for
   discovery, or the AI is offered ordering tools that 404 without a restaurant.
6. **`create_tenant` does not commit** — the caller must.

### 3.6 End-to-end proof (real HTTP, 2026-11-04)

Voice API on `:8001`, Sopzy backend on `:8000`:

| Check | Result |
|---|---|
| Discovery ticket, no slug, with context | **200**; call metadata carries `{customer_name, lat, lng}`, `restaurant_id: null` |
| Discovery ticket **with** a slug | **401** (single-tenant) |
| In-store `shopy`, no slug | **401** (unchanged guard) |
| In-store `shopy`, with slug | **200**, `context: {}` (unchanged) |
| Tools offered to the AI | `["find_dish_nearby"]` only |
| Greeting fetch (Tamil) | `வணக்கம் Arsath! இன்னிக்கி என்ன சாப்பிட ஆசை?` |
| `find_dish_nearby("biriyani")` with location | Arsath Shop 0.1 km (3 orders, ₹100) → My Test Store 8.9 km (0 orders, ₹150) |
| Same, without location | both `distance_km: null`, ranked by popularity |

---

## 4. Task 2 — the app (Phase 4)

### 4.1 Files changed in `customer_app/`

| File | Change |
|---|---|
| `lib/core/config/voice_config.dart` | new build values `VOICE_DISCOVERY_TENANT_ID`, `VOICE_DISCOVERY_API_KEY`; `isDiscoveryConfigured` |
| `lib/core/location/device_location.dart` | **new.** Best-effort GPS: same permission flow as `PinSheet`, 5 s timeout, falls back to last known position, never throws, returns `null` if unavailable |
| `lib/data/datasources/voice_token_datasource.dart` | `slug` now optional. Slug → in-store account + slug sent. No slug → discovery account, **no slug**, `context` sent (only if non-empty) |
| `lib/presentation/blocs/voice/voice_bloc.dart` | `DiscoveredShop` model + `fromToolResult` parser; builds the context bag (name + GPS); listens for `DataReceivedEvent`; `VoiceIdle`/`VoiceLive` carry `shops`; shops survive hang-up; new `VoiceShopsDismissed` event; `VoiceBloc(tokens, {location})` — existing `VoiceBloc(sl())` still works |
| `lib/presentation/widgets/voice_agent_launcher.dart` | `store` optional (none = discovery); new `customerName`, `onOpenShop`; button "Find food by talking"; horizontal shop-card strip with a close button; tapping a card stops the call, clears cards, then calls `onOpenShop(slug)` |
| `lib/presentation/screens/home_screen.dart` | captures `profile.name` from the existing `GetProfile` call; mic as `floatingActionButton` **on the Home tab only** (switching tabs removes it and ends the call); `_openDiscoveredShop(slug)` — looks in the home feed first, then `SearchStores(slug)`; food courts open `HallScreen`, others `StoreScreen` |
| `ios/Runner/Info.plist` | location prompt text now: "Finds shops near you and centers the delivery pin on your current location." |
| `test/voice_token_datasource_test.dart` | +4 request-shape tests |
| `test/discovered_shop_test.dart` | **new**, 8 parsing tests using the exact message captured live |

**In-store voice is unchanged:** inside a store `shops` is always empty, so the
launcher returns exactly the widget it always did.

### 4.2 How the shop cards get their data

No backend change was needed. The voice platform already publishes every tool
result to the LiveKit room (`livekit_tools.py`, `broadcast_debug`):

```json
{"type":"debug","event":"tool_result","function":"find_dish_nearby",
 "result":{"dish":"biriyani","found":2,"shops":[{"store_id":"arsath-shop", ...}],"success":true}}
```

`DiscoveredShop.fromToolResult` picks out only `find_dish_nearby` results and
ignores everything else (other tools, `tool_call` messages, non-JSON).
**Risk:** this rides on a *debug* broadcast. If it is ever removed, the cards stop
appearing (the spoken answer still works).

### 4.3 How the build gets the discovery values

Follows the owner's existing pattern:

```
dev-frontend.ps1  --writes-->  restaurant-app-react-frontend-master/.env
                                 VITE_VOICE_DISCOVERY_TENANT_ID=...
                                 VITE_VOICE_DISCOVERY_API_KEY=...
customer_app/run-voice.cmd  --reads .env-->  flutter run --dart-define=VOICE_DISCOVERY_TENANT_ID=... --dart-define=VOICE_DISCOVERY_API_KEY=...
```

- `dev-frontend.ps1` (tracked): 2 lines added after `VITE_VOICE_API_KEY`. Parse-
  checked with the PowerShell parser: 0 errors.
- `run-voice.cmd` (gitignored): reads the two values; **optional** — if missing it
  prints "Home-screen voice OFF" and still launches the in-store voice. Dry-run
  tested both ways. (A `)` inside a batch `( … )` block must be escaped `^)`.)
- `voice.env` (tracked, dummy values) was **not** touched — its header forbids
  real keys.
- The web `.env` was **not** hand-edited (AGENTS.md rule). It gets the new values
  the next time `dev-frontend.ps1` runs.

### 4.4 Verification

- `flutter analyze` on every changed file: **No issues found.** The whole app
  shows 16 `info`s — all pre-existing, in code this work did not touch
  (`app_image.dart`, `remote_datasources.dart`, `scratch_cards_screen.dart`,
  `pin_sheet.dart`, and 3 old lines in `home_screen.dart`). Treat 16 as the
  baseline.
- Tests — **17/17 pass** (5 old + 12 new):

```
cd customer_app
flutter test test/voice_token_datasource_test.dart test/discovered_shop_test.dart ^
  --dart-define=VOICE_BASE_URL=ws://192.168.1.5:8001 ^
  --dart-define=VOICE_TENANT_ID=store-tenant --dart-define=VOICE_API_KEY=store-key ^
  --dart-define=VOICE_DISCOVERY_TENANT_ID=discovery-tenant ^
  --dart-define=VOICE_DISCOVERY_API_KEY=discovery-key
```

- **Not done:** no run on a real phone, no full `flutter build`.

---

## 5. Running the whole thing locally

| What | How | Port |
|---|---|---|
| Docker Desktop | start it; containers auto-start | — |
| MongoDB (Sopzy) | container `sopzy-mongo` | 27017 |
| Postgres (voice) | container `voice_agent_postgres` | 5432 |
| Redis (voice) | container `voice_agent_redis` (a native `redis-server.exe` service also listens on 6379) | 6379 |
| LiveKit server | container `voice_agent_livekit` | 7880 |
| Sopzy backend | `.\dev-backend.ps1` | 8000 |
| Voice API | `cd E:\Qifaw-Tech\September\Voice-Agent-backend` → `uvicorn app.main:app --reload --port 8001` | 8001 |
| Voice agent worker | same folder → `python -m app.livekit_agent dev` | — |
| Web `.env` refresh | `.\dev-frontend.ps1` (once, to write the discovery values) | 5173 |
| App with voice | `customer_app\run-voice.cmd` → should print "Home-screen voice ON" | — |

The voice repo's `.env` must be in **local** mode (`env-switch.txt` explains
switching). The local Sopzy DB is `stores_saas_app_v1`.

**To try it on a phone:** start everything above, connect the phone the same way
you do for in-store voice (see `customer_app/PHONE_TESTING.md`), open the Home tab,
tap "Find food by talking", say "biriyani".

### Local test data (added for proofs — remove when done)

In the local Sopzy DB only:
- `arsath-shop` → lat 13.0845, lng 80.2110 (near)
- `my-test-store` → lat 13.0300, lng 80.2700 (far)
- a "Veg Biriyani" (₹150) menu item on `my-test-store`

---

## 6. Watch for in the first real call

1. **Built-in ordering rules leak into the discovery agent.** `build_instruction_text`
   in `livekit_agent.py` always appends restaurant rules ("call check_menu…",
   "ALWAYS confirm the order…", and for Tamil the "call create_order immediately"
   rules). The discovery agent has no ordering tool, so it *cannot* order, but it
   may *talk* about ordering. If it does, those mandatory rules need to become
   conditional on the account's tools — a small voice-platform change.
2. **Name pronunciation:** the name is sent as typed ("Arsath"); TTS handles it.
3. **No location permission:** cards show without km and ranking falls back to
   popularity. Expected.

---

## 7. Not done — next steps (each needs the owner's yes)

1. **Phone test** of the full flow.
2. **Production, in this order** (doing it out of order makes the tools 404):
   1. Deploy the Sopzy backend (`.\deploy-backend.ps1`) — Phase 1 endpoints.
   2. Deploy the voice platform code — Phase 3 context bag + `setup_sopzy_discovery.py`.
   3. On production: `python setup_sopzy_discovery.py --source-slug <prod in-store slug> --key-file <path>`.
   4. Create a production dashboard login for the account.
   5. Put the production discovery id + key into the production app build.
3. **Store coordinates:** real stores need lat/lng for "nearest" to mean
   anything. Phase 0 found the local stores had none.
4. **Commit** (owner's call). Nothing in any repo is committed.
5. **Remove the local test data** (section 5).
6. Optional: decide on redacting `context_*` (names) from the voice platform's
   debug broadcast / tool-call logs.

---

## 8. How to revert

| What | How |
|---|---|
| App code | `git checkout -- customer_app/lib customer_app/test/voice_token_datasource_test.dart customer_app/ios/Runner/Info.plist`, then delete `customer_app/lib/core/location/` and `customer_app/test/discovered_shop_test.dart` |
| `dev-frontend.ps1` | **Do not** `git checkout` it — it also holds the owner's own uncommitted local voice values. Delete only the two `VITE_VOICE_DISCOVERY_*` lines. |
| `run-voice.cmd` | gitignored — remove the `VDTEN`/`VDKEY`/`VDISC` lines by hand |
| Discovery account | delete the `sopzy-discovery` tenant and the `discovery@sopzy.in` admin user from the local voice DB (super-admin dashboard or SQL) |
| Voice platform code | `git checkout --` the 5 Phase 3 files; delete `setup_sopzy_discovery.py`. **Do not** checkout `app/main.py` — it had unrelated changes before this work. |
| Sopzy backend | `git checkout -- restaurant-app-backend-new-master/app/` |

Files that were already modified/untracked **before** this work and are not part
of it: `customer_app/distribute.ps1`, `customer_app/PHONE_TESTING.md`,
`restaurant-app-react-frontend-master/.env.production`,
`restaurant-app-backend-new-master/test_elevenlabs/`, and in the voice repo
`app/main.py`, `docs/*`, `docker-compose.prod.yml`, `.env.prod.example`.
