# Voice Discovery — Implementation Plan (Plain English)

**Status:** Plan only. No code written yet.
**Date:** 2026-11-03
**Companion to:** `VOICE_DISCOVERY_PLAN.md` (the design + the "why"). This file is
the step-by-step "how", in simple language, with one example followed all the way
through.

---

## 0. The whole journey in one picture

```
  ┌─────────────┐
  │  CUSTOMER   │  opens the app, taps the mic on the HOME screen
  │   (phone)   │
  └──────┬──────┘
         │  1. "give me a call ticket"
         │     sends: context = { name, lat, lng }
         ▼
  ┌──────────────────────────────┐
  │  VOICE PLATFORM               │  account = "Sopzy Discovery"
  │  (Voice-Agent-backend)        │
  │                               │  2. stores name/lat/lng with the call
  │                               │  3. starts the voice agent
  └──────┬────────────────────────┘
         │  4. agent needs data -> knocks on a Sopzy door
         │     GET /voice-agent/discover/dish?q=biriyani&lat=..&lng=..
         ▼
  ┌──────────────────────────────┐
  │  SOPZY BACKEND                │
  │  (api.sopzy.in)               │  5. finds shops with biriyani,
  │                               │     sorts by distance + popularity
  └──────┬────────────────────────┘
         │  6. returns the shop list
         ▼
  back up to the agent -> agent SPEAKS the shops
         │
         │  7. the shop list is ALSO pushed to the phone over the
         │     LiveKit data channel (already happens today)
         ▼
  ┌─────────────┐
  │  CUSTOMER   │  sees tappable shop cards -> taps one ->
  │   (phone)   │  lands on the store screen -> existing agent takes the order
  └─────────────┘
```

Two things to hold onto:

1. **One kitchen, two waiters.** Sopzy is one backend. "Sopzy" (in-store) and
   "Sopzy Discovery" (new) are two **accounts** on the voice platform that both
   call the same Sopzy — they just point at different doors.
2. **Write once, speak later.** The phone writes name/lat/lng onto the call at the
   start. The agent only tells Sopzy those values when it actually looks something
   up.

---

## 1. The example we will follow

> **Arsath** is standing in **Anna Nagar, Chennai** (lat 13.0850, lng 80.2101).
> He opens the Sopzy app and taps the mic. He says **"biriyani"**.
> Three shops near him sell biriyani:
>
> | Shop | Distance | Times ordered | Cheapest biriyani |
> |---|---|---|---|
> | Hotel Saravana | 1.2 km | 240 | ₹180 |
> | Paradise Cafe | 2.4 km | 90 | ₹150 |
> | Grand Biriyani House | 6.0 km | 500 | ₹200 |

We want the agent to say Saravana and Paradise first (near), and mention Grand
only after (far, even though it is popular). We will use this all through.

---

## 2. The pieces we will build or change

| # | Where | What | New or change |
|---|---|---|---|
| A | Sopzy backend | `/voice-agent/discover/dish` endpoint | **new code** |
| B | Sopzy backend | `/voice-agent/discover/greeting` endpoint | **new code** |
| C | Voice platform | `context` bag support (4 files) | **change, once** |
| D | Voice platform | new account "Sopzy Discovery" + 2 tool rows | **config** |
| E | Flutter app | home-screen mic + send context + shop cards | **change** |

Each is explained below with the example.

---

## PHASE 0 — The check that comes before everything

**Why:** distance sorting is impossible for a shop that has no coordinates.
`Store.lat` and `Store.lng` can both be empty.

**Do this first:** count live stores that actually have lat/lng.

```
How many visible stores have coordinates vs not?
```

- If most stores have coordinates → good, proceed.
- If most are empty → distance ranking will not work. Fix the store data first
  (get owners to set their location), or fall back to the "ask the area" version.

**One sentence:** no coordinates, no "nearest by" — so we check the data before we
build anything that depends on it.

---

## PHASE 1 — Sopzy backend endpoints (piece A and B)

This is the "kitchen" work. It can be tested on its own with a browser or curl,
before any app or voice work exists.

### 1.1 The dish-finder: `GET /voice-agent/discover/dish`

**What it does in plain words:** "Someone wants biriyani and they are standing
here. Which visible shops sell biriyani, and in what order should I read them
out?"

**It takes:**

```
q      = biriyani          (the dish, required)
lat    = 13.0850           (customer location, optional)
lng    = 80.2101           (customer location, optional)
limit  = 5                 (how many shops to return, capped)
```

**What it does, step by step:**

1. Find every menu item whose name contains "biriyani".
2. Group them by shop (one shop may have 3 kinds of biriyani → still one shop).
3. For each shop, attach: its name, its cheapest matching item, how many times it
   has been ordered (popularity), and its distance from the customer.
4. **Skip hidden shops** — reuse the app's existing rules `_in_app()` and
   `not _is_counter()` so the agent can never name a shop the app itself hides.
5. **Validate the location** (it is untrusted input from a phone):

   ```python
   try:
       lat = float(lat); lng = float(lng)
   except (TypeError, ValueError):
       lat = lng = None                   # not a number -> ignore, don't crash
   if lat is not None and not (-90 <= lat <= 90 and -180 <= lng <= 180):
       lat = lng = None                   # impossible coords -> ignore
   ```

6. **Sort** (the v1 ranking, no ratings because ratings do not exist):

   ```
   band = 0 if distance <= 2 km
          1 if distance <= 5 km
          2 otherwise
   order by (band asc, order_count desc, cheapest price asc)
   ```

7. Return the top `limit` shops.

**Our example returns:**

```json
{
  "dish": "biriyani",
  "found": 3,
  "shops": [
    { "store_id": "hotel-saravana",       "name": "Hotel Saravana",
      "distance_km": 1.2, "order_count": 240, "cheapest": 180,
      "items": ["Chicken Biriyani", "Mutton Biriyani"] },
    { "store_id": "paradise-cafe",         "name": "Paradise Cafe",
      "distance_km": 2.4, "order_count": 90,  "cheapest": 150,
      "items": ["Veg Biriyani"] },
    { "store_id": "grand-biriyani-house",  "name": "Grand Biriyani House",
      "distance_km": 6.0, "order_count": 500, "cheapest": 200,
      "items": ["Hyderabadi Biriyani"] }
  ]
}
```

Notice Grand Biriyani House is **last** even though it is the most ordered —
because it is in the far band (6 km). That is the ranking doing its job: near
beats popular, popular breaks ties inside a band.

**Graceful failure:** if the phone sent no location (or junk), step 5 sets
lat/lng to None, step 6 falls back to pure popularity, and the agent still answers
— it just cannot say "1.2 km". Never a crash.

### 1.2 The greeting: `GET /voice-agent/discover/greeting`

**What it does:** returns the one spoken opening line, already in the right
language, using the customer's name.

**It takes:**

```
name = Arsath
lat  = 13.0850      (optional - lets the line mention the area later if wanted)
lng  = 80.2101
lang = tamil        (the call's language)
```

**It returns:**

```json
{ "greeting": "வணக்கம் அர்சத்! இன்னிக்கு என்ன சாப்பிட ஆசை? பிரியாணி, தோசை, ஏதாவது சொல்லுங்க." }
```

(English equivalent: *"Hello Arsath! What would you like to eat today? Biriyani,
dosa, tell me anything."*)

**Why a separate endpoint:** the voice platform already has a "fetch the greeting
at connect and speak it word-for-word" feature (`greeting_setup.mode = "api"`).
We just point it at this door. The wording stays on Sopzy's side, so changing the
greeting never needs a voice deploy.

### 1.3 Security note for both endpoints

- They sit behind the **same bearer token** guard already used by the other
  `/voice-agent` doors (`require_voice_agent_token`). No new auth.
- They receive **no customer identity** — only `name` (for display) and location
  (for distance). Nothing here unlocks private data, so no signing is needed.
  (See the "golden rule" in the design doc — it only matters when we later add
  "my orders" type features.)

### 1.4 How we prove Phase 1 works (before touching anything else)

Run the backend locally and hit the door directly:

```
GET http://localhost:8000/api/v1/voice-agent/discover/dish?q=biriyani&lat=13.0850&lng=80.2101
    Authorization: Bearer <voice token>
```

If the JSON shows the three shops in the right order, Phase 1 is done — with zero
app or voice work existing yet.

---

## PHASE 2 — Set up the "Sopzy Discovery" account (piece D) — ✅ DONE LOCALLY (2026-11-04)

This is **configuration on the voice platform**, not code. It is done by a
re-runnable script, `setup_sopzy_discovery.py` in the Voice-Agent-backend root:

```
python setup_sopzy_discovery.py --source-slug <in-store account slug> --key-file <path>
```

It creates the account (or updates it in place on a re-run), copies the API URL,
API token and voice settings from the in-store account, deletes the 7 ordering
tools a new account is seeded with, repoints the greeting tool, adds
`find_dish_nearby`, and writes the widget key to `--key-file` without printing it.

**Local result:** account `sopzy-discovery` (id `208ec2df-8a81-4431-a520-7f3a2fc92b35`),
single-tenant, Tamil (copied from `shopy`), greeting in API mode, tools exactly
`find_dish_nearby` + `get_greeting`. Re-running it was proven safe (same id, no
duplicate). **Production: not done yet** — see section 6.

### 2.1 Create the account

| Setting | Value | Why |
|---|---|---|
| Name | Sopzy Discovery | a second "waiter" |
| `tenancy_type` | **single** | so a call needs no restaurant slug → no 401 |
| `api_base_url` | `https://api.sopzy.in/api/v1` | same kitchen as the in-store account |
| `api_auth_token` | the Sopzy voice token | same door key |

**Why a new account and not the existing one:** tools are stored per account, and
each agent only sees its own account's tools. Putting discovery tools here keeps
them away from the in-store agent, which stays exactly as it is today. (One
kitchen, two waiters, two menu cards.)

### 2.2 Add two tool rows (these are "pointers", not code)

**Tool row 1 — the dish finder:**

```
name:           find_dish_nearby
description:    "Find which shops near the customer sell a dish."
parameters:     { "dish": { "type": "string" } }      (what the AI fills from speech)
http_method:    GET
path_template:  /voice-agent/discover/dish
query_template: { "q": "{dish}",
                  "lat": "{context_lat}",
                  "lng": "{context_lng}" }
```

Read the query line: `{dish}` is filled by what Arsath **says**; `{context_lat}`
and `{context_lng}` are filled from the **bag the phone sent**. That `context_`
prefix (underscore — the placeholder regex does not allow a dot) is what Phase 3
makes possible.

**Tool row 2 — the greeting** (internal, fetched once at connect):

```
name:           get_greeting        <- must keep this exact name
path_template:  /voice-agent/discover/greeting
query_template: { "name": "{context_customer_name}",
                  "lang": "{lang}" }
```

**It must be named `get_greeting`, not a new name.** The agent looks the greeting
tool up by that name when a call connects, and that name is also what keeps it
out of the AI's tool list. A tool called anything else would be offered to the AI
as a callable tool, and the agent would silently fall back to the in-store
greeting (which needs a restaurant and fails). So the script *repoints* the
seeded `get_greeting` row rather than adding a new one.

### 2.3 Write the persona

Stored per language in `voice_config.prompts.<language>.instructions` (the
platform appends its own language rules after it). The script sets:

> "You are Sopzy's food-finder voice assistant. The customer has just opened the
> Sopzy app and is not inside any restaurant yet. ... When the customer names a
> dish or a craving, call find_dish_nearby with that dish straight away. Read out
> at most three shops, nearest first ... Never invent shops, dishes, prices or
> distances ... You cannot place orders here. When the customer picks a shop,
> tell them to tap that shop's card on the screen to open it and order there."

**One sentence:** Phase 2 is giving the new waiter its menu card (which doors it
may knock on) and its script.

---

## PHASE 3 — The `context` bag on the voice platform (piece C) — ✅ DONE (2026-11-03)

This is the **one code change** on the voice platform, done **once** for all
future clients. Full reasoning is in the design doc, section 6. Five additive
edits (one more than first estimated — the toolset needed to carry the bag too):

| File | Change | Status |
|---|---|---|
| `app/routes/livekit.py` | new optional `context` dict on the ticket request + `_sanitize_context()`; stored in the call metadata | ✅ |
| `app/livekit_agent.py` | read `context` from metadata; pass to the toolset and the greeting fetch | ✅ |
| `app/livekit_tools.py` | toolset holds `context`, passes it to every tool call | ✅ |
| `app/services/action_router.py` | inject each bag key as `context_<key>` into tool args (like `restaurant_id` today) | ✅ |
| `app/schemas/tool.py` | allow any `{context_*}` placeholder to pass validation | ✅ |

**Namespace is `context_` (underscore), not `context.`** — the placeholder regex
forbids dots.

**Guard-rails (untrusted phone input), implemented in `_sanitize_context`:**
strings only; max 32 keys; key pattern `^[a-z][a-z0-9_]{0,39}$`; values capped at
256 chars; a non-dict bag becomes empty. (PII in debug logs: not yet redacted —
noted for a later decision.)

**Verified (2026-11-03):** a tool row using `{context_lat}`/`{context_lng}` now
saves; an unknown placeholder like `{bogus}` is still rejected (no regression);
templates resolve to real values when the bag has them and drop cleanly when it
does not; the sanitizer enforces every cap above. `ActionRouter.execute` now
takes an optional `context` param (default `None`), so the in-store path and the
conversation engine are unaffected.

**Why it cannot break the in-store agent:** the field is optional, old app builds
send nothing, and the seven in-store tools never mention `{context_*}` — so their
requests come out byte-for-byte the same.

**One sentence:** we teach the "interpreter" to carry a pocket of extra notes, and
to read the right note aloud when a door asks for it.

---

## PHASE 4 — The Flutter app (piece E)

### 4.1 Put a mic on the home screen

Today the mic only lives on the store screen. Add it to the home screen too. When
there is no store (home), it runs in **discovery mode**.

### 4.2 Send the context bag when asking for the ticket

Right now the app sends a restaurant slug. In discovery mode it instead sends:

```json
{
  "context": {
    "customer_name": "Arsath",
    "lat": "13.0850",
    "lng": "80.2101"
  }
}
```

- `customer_name` comes from the logged-in profile (already available).
- `lat`/`lng` come from the phone's GPS (the `geolocator` package is already
  installed).
- If the user denies location, send the bag without lat/lng — the backend
  degrades to popularity sorting, nothing breaks.

### 4.3 Show the shop cards

When the agent calls `find_dish_nearby`, the **result is already pushed to the
phone** over the LiveKit data channel (this happens today for debugging). The app
listens for that message and draws a tappable card per shop while the agent is
still speaking.

Tapping a card opens that store's screen → the **existing in-store agent** takes
over for ordering. That is the handoff, and it needs no backend change.

**One sentence:** the phone reads GPS + name, sends them, then listens for the
shop list and turns it into buttons.

### 4.4 What was built — ✅ DONE (2026-11-04)

| File (customer_app) | Change |
|---|---|
| `lib/core/config/voice_config.dart` | two new build values `VOICE_DISCOVERY_TENANT_ID` / `VOICE_DISCOVERY_API_KEY`, and `isDiscoveryConfigured` |
| `lib/core/location/device_location.dart` | **new** — best-effort GPS (same permission flow as PinSheet, 5 s timeout, falls back to last known, never throws) |
| `lib/data/datasources/voice_token_datasource.dart` | `slug` optional; no slug = discovery account, **no slug sent** (it would be a 401), `context` bag sent |
| `lib/presentation/blocs/voice/voice_bloc.dart` | `DiscoveredShop` model + parser; builds the context bag; listens on the data channel; keeps the shop list after hang-up |
| `lib/presentation/widgets/voice_agent_launcher.dart` | `store` optional; "Find food by talking" button; tappable shop-card strip (ends the call before opening a store) |
| `lib/presentation/screens/home_screen.dart` | mic on the **Home tab only**; captures the profile name; opens a tapped shop (home feed first, then a slug search) |
| `ios/Runner/Info.plist` | location prompt text now also says it finds shops near you |
| `run-voice.cmd` (gitignored) | passes the two discovery values; optional — without them the home mic just does not appear |
| `dev-frontend.ps1` (repo root) | writes the two discovery values into the web `.env`, which `run-voice.cmd` reads |

**In-store voice is unchanged:** inside a store there are never shops, so that
screen renders exactly the widget it always did.

**Verified:** `flutter analyze` — no issues in any changed file (the 16 remaining
infos are all pre-existing, in code not touched). 17/17 tests pass: the 5 old
ones, 4 new request-shape tests (discovery sends context and no slug; in-store
sends the slug and no context), and 8 new tests parsing the exact data-channel
message captured from a live local run. **Not yet run on a phone.**

---

## 5. The example, start to finish

```
1. Arsath opens the app, taps the mic on the home screen.

2. Phone reads: name = "Arsath", GPS = 13.0850, 80.2101.
   Phone asks the voice platform for a ticket, sending:
     context = { customer_name: "Arsath", lat: "13.0850", lng: "80.2101" }

3. Voice platform (account "Sopzy Discovery") stores the bag with the call,
   starts the agent.

4. At connect, the agent fetches the greeting:
     GET /voice-agent/discover/greeting?name=Arsath&lang=tamil
   Sopzy returns: "வணக்கம் அர்சத்! இன்னிக்கு என்ன சாப்பிட ஆசை?"
   Agent SPEAKS it.

5. Arsath says: "Biriyani."

6. Agent calls find_dish_nearby. The platform fills the blanks:
     {dish}        <- "biriyani"           (from his speech)
     {context_lat} <- "13.0850"            (from the bag)
     {context_lng} <- "80.2101"            (from the bag)
   Final door knock:
     GET /voice-agent/discover/dish?q=biriyani&lat=13.0850&lng=80.2101

7. Sopzy finds 3 shops, sorts them (near first), returns the list.

8. Agent SPEAKS: "Biriyani is at three places near you. Hotel Saravana, 1.2
   kilometres, the most ordered one, from 180 rupees. Paradise Cafe, 2.4
   kilometres, from 150 rupees. Grand Biriyani House is a bit far, 6 kilometres.
   Shall I open Saravana?"

   AT THE SAME TIME, the shop list is pushed to the phone -> 3 tappable cards
   appear.

9. Arsath taps the Hotel Saravana card.

10. App opens Hotel Saravana's store screen. The existing in-store agent takes
    over -> he orders his biriyani the normal way.
```

---

## 6. Order of work and how each phase is proven

| Phase | Work | Proven by | Can it break today's app? |
|---|---|---|---|
| 0 | Count stores with coordinates | a DB count | no |
| 1 | Sopzy endpoints | curl the endpoint, check the JSON | no |
| 2 | New account + tool rows | a test call to discovery agent | no |
| 3 | `context` bag (voice platform) | in-store call still works byte-identical | no (additive, optional) |
| 4 | Flutter home mic + cards | run the app, tap, talk | only the app build changes |

Nothing before Phase 4 touches the in-store flow. Phases 1 and 2 are fully
testable on their own.

---

## 7. What is NOT in this plan (on purpose)

- **Ratings / stars** — no rating data exists in Sopzy, so v1 ranks by distance +
  popularity. Adding real ratings is a separate project.
- **Signed identity tokens** — not needed, because v1 sends nothing that unlocks
  private data. Needed only the day we add "my last order / reorder / my points".
- **Prompt personalisation with context** — we put `context.*` into tool calls
  (safe), not into the system prompt (a tampered name could be an instruction).

---

## 8. Decisions — LOCKED (2026-11-03)

1. **Rating** — ✅ **ship v1 on distance + popularity.** No ratings.
2. **Phase 3** — ✅ **context bag approved** on the voice platform (no "ask the
   area" fallback).

Next deliverable: the exact file list and diffs for Phase 1, for approval before
any code is written.
