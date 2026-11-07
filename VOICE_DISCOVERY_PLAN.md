# Voice Agent Outside the Store — Design Report

**Status:** Proposal only. Nothing has been built or changed.
**Date:** 2026-11-03
**Goal:** A voice agent that works the moment the customer opens the app — greets
them by name, asks what they want to eat, and when they say "biriyani" tells them
which shops have it, nearest and most popular first.

## Repos involved

| Repo | Path | Role |
|---|---|---|
| Sopzy backend | `restaurant-app-backend-new-master/` | FastAPI + MongoDB. Owns stores, menus, orders. New endpoints go here. |
| Customer app | `customer_app/` | Flutter. Where the mic button lives. |
| Voice platform | `E:\Qifaw-Tech\September\Voice-Agent-backend` | FastAPI + Postgres + LiveKit. Runs the actual voice agent. Separate repo, separate database, separate server. |

---

## 1. Why the voice agent only works inside a store today

There are **four separate locks**, all saying "a call belongs to one restaurant".
Any one of them alone would block an outside-the-store agent.

### Lock 1 — the button only exists on the store page

`customer_app/lib/presentation/screens/store_screen.dart:61` is the only place it
is mounted:

```dart
floatingActionButton: VoiceAgentLauncher(store: widget.store),
```

And the widget itself demands a store:

```dart
const VoiceAgentLauncher({super.key, required this.store});
```

There is no store object on the home screen, so there is nothing to pass.

### Lock 2 — the ticket request requires a restaurant slug

`customer_app/lib/data/datasources/voice_token_datasource.dart`:

```dart
Future<VoiceToken> fetchToken({ required String slug, String? language })
```

The slug is required, and the method always sends it.

### Lock 3 — the voice platform refuses a call with no restaurant

This is the hard one. Sopzy is registered on the voice platform as a
`tenancy_type="multi"` tenant. In `app/middleware/tenant_context.py`:

```python
if not slug:
    raise HTTPException(
        status_code=401,
        detail="This account is multi-tenant, so every request must identify a sub-tenant.",
    )
```

So "open the app and just talk" returns **401** today. This is not a bug — it is a
deliberate security guard added to stop an unvalidated `restaurant_id` reaching
the logs.

### Lock 4 — every tool is restaurant-scoped

In `app/services/tool_presets.py`, all seven tools carry
`"restaurantId": "{restaurant_id}"`. On the Sopzy side,
`restaurant-app-backend-new-master/app/services/voice_agent_service.py:75`:

```python
if not restaurant_id or not restaurant_id.strip():
    raise HTTPException(status_code=404, detail="restaurantId is required.")
```

---

## 2. Do we need separate APIs?

**Yes for Sopzy — no for the voice agent.**

The important thing to know before planning anything: **the voice agent's tools
are database rows, not code.** `app/services/tool_registry.py` and
`app/services/tool_spec.py` turn a row into an HTTP call using a small template
language:

```python
{ "name": "check_menu",
  "http_method": "GET",
  "path_template": "/voice-agent/menu",
  "query_template": {"category": "{category}", "restaurantId": "{restaurant_id}"} }
```

From the header comment of `app/livekit_tools.py`:

> This is what makes a tool added in the dashboard callable on the next call
> without a deploy.

So **giving the agent a new tool = inserting a row in the dashboard.** We do not
touch the voice agent repo to add a `find_dish_nearby` tool. We only build the
Sopzy endpoint and point a row at it.

That changes the cost picture a lot. The real work is:

1. New Sopzy endpoints
2. A new tenant set up on the voice platform (configuration, not code)
3. Small Flutter changes
4. One small, isolated change in the voice repo (see section 6)

---

## 3. Recommended shape: register Sopzy a second time as "Sopzy Discovery"

This is the key design decision, and it avoids fighting Lock 3 instead of
weakening it.

Do **not** try to make the existing multi-tenant account work without a
restaurant. Instead create a second tenant on the voice platform:

| | Tenant A (today) | Tenant B (new) |
|---|---|---|
| Name | Sopzy | Sopzy Discovery |
| `tenancy_type` | `multi` | **`single`** |
| `api_base_url` | `https://api.sopzy.in/api/v1` | same |
| `api_auth_token` | Sopzy voice token | same |
| Sub-tenants | every store | none |
| Tools | the 7 ordering tools | the 2–3 discovery tools |
| Persona | "order from this restaurant" | "help me find food near you" |

### Why this works cleanly

- **`tenancy_type="single"` dodges the 401 with no code change.**
  In `attach_sub_tenant()`, a single-tenant account with no slug simply falls
  through to `refresh_config()` and returns. Lock 3 gone.
- **Tools are stored per tenant**, not per sub-tenant
  (`ToolRegistry.load_specs(tenant_id)`). So the discovery agent sees *only*
  discovery tools, and the in-store agent is completely untouched.
  If we instead added discovery tools to Tenant A, every in-store call would also
  be offered `find_dish_nearby` — confusing for the model and a regression risk
  on a flow that works today.
- **Separate persona, greeting, voice, language** — all from the dashboard.
- **Separate analytics** — discovery calls and ordering calls stay apart in the
  conversation logs.
- **Zero risk to the working in-store flow.** This matters most.

Cost: the app has to carry a second tenant id + API key.

---

## 4. The new Sopzy endpoints

All go in `restaurant-app-backend-new-master/app/api/v1/voice_agent.py`, behind
the same `require_voice_agent_token` bearer guard already used there.

### 4a. `GET /voice-agent/discover/dish` — the main one

Request:

```
/voice-agent/discover/dish?q=biriyani&lat=13.0827&lng=80.2707&limit=5
```

Response:

```json
{
  "dish": "biriyani",
  "found": 3,
  "shops": [
    { "store_id": "hotel-saravana", "name": "Hotel Saravana",
      "distance_km": 1.2, "order_count": 240,
      "cheapest": 180, "items": ["Chicken Biriyani", "Mutton Biriyani"] },
    { "store_id": "paradise-cafe", "name": "Paradise Cafe",
      "distance_km": 2.4, "order_count": 90,
      "cheapest": 150, "items": ["Veg Biriyani"] }
  ]
}
```

What it does inside: find matching `MenuItem` rows across all stores, group by
store, join `Store`, compute distance from the caller, sort, return the top N.

**Two existing rules it must reuse** from
`restaurant-app-backend-new-master/app/api/v1/customer.py`, otherwise the agent
will name shops the app itself hides:

- `_in_app(store)` — respects the `show_in_app` toggle.
- `not _is_counter(store)` — food-court counters are never listed as places; the
  hall is listed once and counters live inside it.

Good news: `/customer/search/items` already does the cross-store item search with
the store join. The new endpoint is roughly that query plus distance, grouping and
sorting. It is not from-scratch work.

### 4b. `GET /voice-agent/discover/greeting` — the "welcome Arsath" line

Request:

```
/voice-agent/discover/greeting?name=Arsath&lat=13.08&lng=80.27&lang=tamil
```

Response:

```json
{ "greeting": "வணக்கம் அர்சத்! இன்னிக்கு என்ன சாப்பிட ஆசை? பிரியாணி, தோசை, ஏதாவது சொல்லுங்க." }
```

The voice platform already supports exactly this. Set
`voice_config.greeting_setup.mode = "api"` and `fetch_api_greeting()` in
`app/livekit_agent.py` calls the greeting tool once at connect and **speaks the
reply verbatim**:

```python
if api_greeting and api_greeting.strip():
    return api_greeting.strip()
```

So the greeting wording stays on the Sopzy side, in any language, and changing it
never needs a voice-agent deploy. It also fails soft: if the endpoint is slow or
down, the agent still greets with the typed fallback.

### 4c. Optional — `GET /voice-agent/discover/categories`

For "what's available near me?" — returns the top dish types nearby, so the agent
can suggest instead of waiting for the customer to think of something.

---

## 5. Honest problem: rating does not exist

A grep of the whole Sopzy backend for `rating` and `review` returns **zero
matches**. There is no rating field on `Store`, no review collection, no endpoint
and no UI. So "sort by rating" **cannot be built** — there is no data to sort by.

### Options

1. **Ship v1 without rating — recommended.**
   Rank by **distance + popularity**, where popularity is the order count. Order
   data is real and already aggregated — the existing `/voice-agent/top-selling`
   endpoint proves the pattern works. The agent says *"Biriyani is at Hotel
   Saravana, 1.2 km away, it's the most ordered one."* Honest and useful on day
   one.
2. **Add ratings properly.** A review collection, a rating field, write endpoints,
   app UI to collect stars, then months of waiting before the numbers mean
   anything. This is a separate project, not part of this one.
3. **Fake it.** Do not. A made-up 4.5 stars on every shop is worse than no stars.

### Suggested ranking for v1

Sort by distance band, then popularity inside the band — so a slightly farther but
far more popular shop can win, but a 9 km shop never beats a 1 km one:

```
band = 0 if distance <= 2 km
       1 if distance <= 5 km
       2 otherwise

sort by (band ascending, order_count descending, cheapest price ascending)
```

### Data check needed first

`Store.lat` and `Store.lng` are both `float | None` in
`restaurant-app-backend-new-master/app/models/database.py`. **Any store with empty
coordinates cannot be distance-sorted.** Before building this, count how many live
stores actually have lat/lng. If most are empty, distance ranking is dead on
arrival and fixing that data comes first.

---

## 6. The one voice-agent change: a per-call context bag

The discovery agent needs the customer's **name** and **GPS** for *this* call.
Those are per-call values, not tenant settings, so they have to travel with the
call. Today they cannot.

### Why Sopzy cannot just read the location itself

The phone never talks to Sopzy directly. The phone talks to the voice platform,
and the voice platform makes a separate server-to-server request to Sopzy:

```
Phone ───audio───▶ Voice platform ───HTTP───▶ Sopzy
                   (a data-center server)
```

So inside a Sopzy endpoint there is no customer IP (it is the platform's server
IP), no customer login, no cookie. `app/core/voice_auth.py` enforces this on
purpose — the voice path carries a single shared token and **no user identity**:

> "The Voice Agent has no user account in Sopzy ... It must never be handed a
> User, a role or a JWT."

The only way Sopzy learns the location is if the platform **carries it in the
request**. That carrying is the change, and it lives in the voice platform.

### Rejected: hardcoding the values into the platform

The quick fix would be to extend `IMPLICIT_ARGUMENTS` in
`app/services/tool_spec.py`:

```python
IMPLICIT_ARGUMENTS = ("restaurant_id", "customer_name", "lat", "lng")   # DON'T
```

This works once, then taxes every future client. The next client (say a customer
-support platform) needs its own values, and we would edit platform code and
deploy again. Wrong shape for a multi-client platform.

### Confirmed fix: a free-form `context` bag

This is how production platforms do it — Vapi (`variableValues`), Retell (dynamic
variables), ElevenLabs (`dynamic_variables`) all take an **open dictionary of
per-call values** supplied by the client at call start. The platform carries them
and never needs to know what they mean.

One new optional field on the token request:

```python
# app/routes/livekit.py
context: dict[str, str] | None = None
```

Sopzy's app sends:

```json
{ "sub_tenant_id": "hotel-saravana",
  "context": { "lat": "13.0827", "lng": "80.2707", "customer_name": "Arsath" } }
```

A future client sends whatever *they* need — `{ "room_number": "412" }`,
`{ "patient_id": "P-8891" }` — with **no platform code change, ever again.**

Tool rows reference bag values with a `context_` namespace (underscore, not a
dot: the platform's placeholder regex `\{([a-zA-Z_][a-zA-Z0-9_]*)\}` does not
allow `.`, so `{context.lat}` would not be recognised — `{context_lat}` is):

```json
query_template: { "q": "{dish}", "lat": "{context_lat}", "lng": "{context_lng}" }
```

The namespace matters:

- **No collisions.** `{context_dish}` (from the app) can never clash with
  `{dish}` (what the AI fills from speech). A flat namespace would silently
  shadow one with the other — a nasty bug.
- **Readable.** `{dish}` = from the customer's mouth; `{context_lat}` = from the
  app. Anyone reading a dashboard row sees the source at a glance.

The placeholder check in `app/schemas/tool.py` gets one rule: any blank starting
with `context_` is auto-allowed. Everything else validates exactly as today.

### Guard-rails on the bag (it is untrusted phone input)

- Strings only (Retell learned this the hard way — no numbers/booleans).
- Cap it: ~32 keys, key pattern `^[a-z][a-z0-9_]{0,39}$`, ~256 chars per value.
- Never let a `context.*` key resolve into a reserved header — `RESERVED_HEADERS`
  in `tool_spec.py` already guards `authorization`; keep that absolute.
- **PII note:** `app/livekit_tools.py` broadcasts full tool arguments over the
  LiveKit data channel and logs tool calls. The moment context is free-form,
  names/phones flow there. Decide up front: redact `context.*` from logs, or
  accept it. Do not discover it in an audit later.
- **Prompt-injection note:** allow context in **tool templates** (values are
  percent-encoded into a URL, so they are safe). Do **not** interpolate context
  into the **system prompt** yet — a tampered app could send a "name" that is an
  instruction. Prompt interpolation is a separate decision with its own escaping.

### The trust split — keep `sub_tenant_id` separate from `context`

The platform already has a **validated** identity slot, and it is generic. In
`app/routes/livekit.py` the field `restaurant_id` is a *legacy alias* — the real,
generic concept is `sub_tenant_id`:

```python
# restaurant_id: "Legacy name — sub_tenant_id is preferred and wins when both sent."
await context.attach_sub_tenant(payload.sub_tenant_id or payload.restaurant_id)
```

`attach_sub_tenant()` looks the slug up in the `sub_tenants` table and returns
**401** if it is unknown, not yours, or inactive. A future support platform sends
a company slug through the **same** path — no code change. So the two kinds of
value are different and must stay separate:

| | `sub_tenant_id` (= restaurant / company / branch) | `context.*` |
|---|---|---|
| Checked? | Yes — looked up in `sub_tenants`, **401 if fake** | No — carried, not understood |
| Trust | **Validated** by the platform | **Pass-through, untrusted** |
| Who validates | the platform | **Sopzy's own endpoint must** |

Do **not** fold `sub_tenant_id` into the generic bag — that would delete a real
security check (the 401) for the sake of tidiness.

### The golden rule (write it down before anyone builds a personal feature)

> **No `context.*` value may identify the customer or grant access.** It may only
> *describe* (position, display name, preference). If a feature ever needs
> customer identity (order history, reorder, loyalty points), that identity
> travels as a **short-lived token signed by Sopzy** (with an `aud` claim),
> verified by Sopzy — never as a bare id.

Why: a hacker can freely fake anything their own phone sends (proxy, repackaged
APK, or just calling the endpoint with curl — the tenant id and API key are
extractable from the app). And a bare id is guessable (Mongo ObjectIds are not
random). So an id is a *name*, never a *password*. Faking `lat` only shows the
customer the wrong shops (harmless); faking a trusted `customer_id` would leak
another customer's data (disaster). Sign identity, don't hide it.

### What v1 actually needs

v1 sends only `lat`, `lng`, `customer_name`. **None of these grant access** — they
only describe. So **v1 needs no signing at all**; the golden rule holds for free.
Signing becomes necessary only the day a personal feature is added.

Sopzy's endpoint still validates the describing values itself (untrusted input):

```python
try:
    lat = float(lat); lng = float(lng)
except (TypeError, ValueError):
    lat = lng = None                       # not a number -> skip distance sort
if lat is not None and not (-90 <= lat <= 90 and -180 <= lng <= 180):
    lat = lng = None                       # impossible coords -> ignore, don't crash
```

Note it **degrades gracefully**: bad GPS means "sort by popularity instead", never
a 500.

### Scope of the change — ✅ DONE (2026-11-03)

Additive only, done once for all future clients (5 files):

| File (voice platform) | Change |
|---|---|
| `app/routes/livekit.py` | add optional `context: dict[str,str]` + `_sanitize_context()`; carry it in room metadata |
| `app/livekit_agent.py` | read `context` from metadata, pass to the toolset and the greeting fetch |
| `app/livekit_tools.py` | toolset holds `context`, passes it to every tool call |
| `app/services/action_router.py` | inject each key as `context_<key>` into tool args, like `restaurant_id` is today |
| `app/schemas/tool.py` | allow any `{context_*}` placeholder to pass validation |

Backward compatible: old app builds send no `context`, it arrives empty, and the
seven in-store tools never reference `{context_*}` — their requests come out
byte-identical. Verified: `{context_lat}` saves, `{bogus}` still rejected,
templates resolve-or-drop, sanitizer caps enforced.

### Fallback if we want to avoid the voice repo entirely

Make `area` a spoken parameter: the agent asks *"which area are you in?"* and we
match on the `Store.address` text. No code change, but it loses the **greeting by
name** and **real distance sorting** — the two headline features you asked for —
and adds a question to every call. The context bag is the better trade.

---

## 7. The handoff is almost free

After the agent says *"Biriyani is at Hotel Saravana and Paradise Cafe"*, the
customer says *"order from Saravana"*. The agent **cannot** switch restaurants
mid-call — `restaurant_id` is fixed when the room token is minted.

But `app/livekit_tools.py` already does this on **every** tool call:

```python
await broadcast_debug("tool_result", {"function": function_name, "result": result})
```

which publishes over the LiveKit data channel:

```python
payload = json.dumps({"type": "debug", "event": event_type, **details}).encode()
await self.room.local_participant.publish_data(payload, reliable=True)
```

The full tool result is already being sent to the app. So the Flutter app can
listen for the `find_dish_nearby` result and **draw tappable shop cards while the
agent is still speaking**. The customer hears the shops and sees them, taps one,
lands on the store screen, and the existing in-store agent takes over.

This needs **no backend change at all** — only a data-channel listener in Flutter.
`customer_app/lib/presentation/blocs/voice/voice_bloc.dart` handles audio only
today, so the listener is new, but it is around 30 lines.

This is the nicest part of the design: voice finds the shop, the screen confirms
it, the tap is the handoff. No mid-call scope switching and no new navigation
protocol to invent.

---

## 8. Flutter changes

| File | Change |
|---|---|
| `lib/core/config/voice_config.dart` | add `discoveryTenantId` / `discoveryApiKey` dart-defines |
| `lib/data/datasources/voice_token_datasource.dart` | make `slug` optional; send `customer_name`, `lat`, `lng`; use whichever tenant key applies |
| `lib/presentation/widgets/voice_agent_launcher.dart` | make `store` optional — no store means discovery mode |
| `lib/presentation/screens/home_screen.dart` | mount the launcher with no store |
| `lib/presentation/blocs/voice/voice_bloc.dart` | listen for `tool_result` data messages, emit shop cards |

No new dependencies needed:

- `geolocator: ^14.0.3` — already in `pubspec.yaml`
- `livekit_client: ^2.13.1` — already in `pubspec.yaml`
- `permission_handler: 12.0.0` — already in `pubspec.yaml`
- `CustomerProfileModel` already has a `name` field

---

## 9. Example of the finished conversation

```
(customer opens the app, taps the mic on the home screen)

Agent: Hello Arsath! What would you like to eat today?

User:  Biriyani.

Agent: Biriyani is at three places near you. Hotel Saravana, 1.2 kilometres,
       it's the most ordered one, starts at 180 rupees. Paradise Cafe is
       2.4 kilometres, from 150 rupees. Shall I open Saravana?

       (shop cards appear on screen at the same moment, from the
        tool_result data message)

User:  Yes, Saravana.

       (customer taps the card -> store screen -> the existing in-store
        agent takes the order)
```

---

## 10. Suggested order of work

**Phase 0 — one check before anything.**
Count live stores with non-null `lat` / `lng`. If that number is low, distance
ranking is not viable yet and the data gets fixed first.

**Phase 1 — Sopzy backend.**
`/voice-agent/discover/dish` and `/voice-agent/discover/greeting`. Verifiable on
its own with curl against `http://localhost:8000`. No app or voice work needed to
prove it.

**Phase 2 — voice platform setup.**
Create the "Sopzy Discovery" tenant, add the tool rows in the dashboard, write the
persona and greeting. Mostly configuration, no deploy.

**Phase 3 — the voice-platform `context` bag (section 6).**
One open per-call dictionary, carried through to tool calls. Done once; every
future client and discovery tool reuses it with no further platform change.

**Phase 4 — Flutter.**
Home-screen launcher, optional slug, data-channel shop cards.

Each phase is testable by itself, and nothing before Phase 4 can affect the
in-store agent that works today.

---

## 11. Decisions — LOCKED (2026-11-03)

1. **Rating** — ✅ ship v1 on distance + order-count popularity. No ratings.
2. **Per-call context** — ✅ context bag approved on the voice platform.

(Original open-questions text kept below for the record.)

### Original open decisions

1. **Rating** — ship v1 with distance + order-count popularity, or hold the
   feature until real ratings exist?
2. **Per-call context** — approve the small change in the Voice-Agent-backend repo
   (Phase 3 — the `context` bag), or take the zero-touch `area`-question version
   instead (loses the name greeting and real distance sorting)?

Once these two are settled, the next step is the exact file list and diffs for
Phase 1.
