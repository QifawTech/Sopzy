# Testing the Customer App on a Real Phone (Wireless)

How to put a freshly built APK on your phone over Wi-Fi, with no USB cable.

Works on Android 11 and newer.

---

## Before you start (one time only)

1. **Phone and laptop on the same Wi-Fi.** Same router, same network. Not mobile data.
2. **Turn on Developer options** on the phone:
   Settings -> About phone -> tap **Build number** 7 times.
3. **Turn on Wireless debugging**:
   Settings -> Developer options -> **Wireless debugging** -> ON.
4. Check `adb` works on the laptop:

   ```powershell
   adb version
   ```

   If that fails, add the Android SDK platform-tools folder to your PATH:
   `C:\Users\ADMIN\AppData\Local\Android\Sdk\platform-tools`

---

## Step 1 - Find your laptop's LAN IP

The phone cannot reach `localhost`. It needs your laptop's address on the Wi-Fi.

```powershell
ipconfig | Select-String "IPv4"
```

Write down the one that looks like `192.168.x.x`. Example used below: **192.168.1.5**.

> This IP changes when you reconnect to Wi-Fi or restart the router. Check it again
> each session before you build.

---

## Step 2 - Pair the phone (first connection of the session)

On the phone: Settings -> Developer options -> Wireless debugging ->
**Pair device with pairing code**.

A box appears with:

- a 6-digit **pairing code** (example `385391`)
- an IP and a **pairing port** (example `192.168.1.9:40587`)

Keep that box open and run on the laptop:

```powershell
adb pair 192.168.1.9:40587
```

It asks for the code. Type the 6 digits and press Enter.
You want: `Successfully paired to ...`

> **Important:** the pairing port is NOT the connect port. They are two different
> numbers. Pairing uses the number inside the popup; connecting uses the number
> on the main screen.

---

## Step 3 - Connect

Close the pairing box. The main **Wireless debugging** screen shows a different
**IP address and port** (example `192.168.1.9:42541`).

```powershell
adb connect 192.168.1.9:42541
adb devices
```

You want to see your phone listed as `device` - not `offline`, not `unauthorized`.

### If the port number changed

It changes every time wireless debugging restarts. Do not guess it - ask the phone:

```powershell
adb mdns services
```

Look for the `_adb-tls-connect` line. Use that port in `adb connect`.

### If it says `offline`

```powershell
adb disconnect
adb connect 192.168.1.9:<new-port>
```

Still offline? Toggle Wireless debugging off and on, then pair again (Step 2).

---

## Step 4 - Start your local servers

Six things must be running on the laptop. The first four are Docker containers
(start Docker Desktop and they come up by themselves):

| # | What | How | Port |
|---|---|---|---|
| 1 | MongoDB (Sopzy's data) | container `sopzy-mongo` | 27017 |
| 2 | Postgres (voice platform) | container `voice_agent_postgres` | 5432 |
| 3 | Redis (voice platform) | container `voice_agent_redis` | 6379 |
| 4 | **LiveKit** (carries the audio) | container `voice_agent_livekit` — `docker start voice_agent_livekit` | 7880 |
| 5 | Sopzy backend | `.\dev-backend.ps1` (from repo root) | 8000 |
| 6 | Voice API | `uvicorn app.main:app --reload --host 0.0.0.0 --port 8001` | 8001 |
| 7 | **Voice agent worker** | `python -m app.livekit_agent dev` (own terminal, same folder as #6) | — |

**#4 and #7 are the ones people forget.** Without LiveKit there is no audio path.
Without the agent worker the call connects and then nobody talks — silence.

**`--host 0.0.0.0` is not optional for #6.** Without it the server listens only on
`127.0.0.1`, which means "this laptop only", and the phone gets a timeout.
(`dev-backend.ps1` already passes it for #5.)

Check they are listening on the network address, not just localhost:

```powershell
netstat -ano | Select-String ":8000|:8001|:7880" | Select-String "LISTENING"
```

You want `0.0.0.0:8000`, `0.0.0.0:8001` and `0.0.0.0:7880`.

### Prove it from the phone itself

```powershell
adb shell curl -s -o /dev/null -w "%{http_code}\n" http://192.168.1.5:8000/docs
adb shell curl -s -o /dev/null -w "%{http_code}\n" http://192.168.1.5:8001/
```

Two `200`s means the network is fine. If you get nothing, it is the Windows
Firewall - allow Python on **Private** networks.

---

## Step 5 - Build the debug APK

Run from the `customer_app` folder.

LAN testing values live in **`customer_app/voice.local.env`** (gitignored), so
you do not type them out. Three files, three jobs:

| File | Used for | In git |
|---|---|---|
| `voice.env` | dummy template, shows the 5 key names | yes (no secrets) |
| `voice.local.env` | **this guide** — LAN testing on your phone | no |
| `voice.prod.env` | the release APK, read by `distribute.ps1` | no |

```powershell
flutter build apk --debug --dart-define-from-file=voice.local.env
```

`voice.local.env` must have all five values. Two accounts, one shared server address:

| Key | Which agent |
|---|---|
| `VOICE_BASE_URL` | shared — the voice server, as `ws://<LAN-IP>:8001` |
| `VOICE_TENANT_ID` / `VOICE_API_KEY` | **in-store** → the "Order by talking" button |
| `VOICE_DISCOVERY_TENANT_ID` / `VOICE_DISCOVERY_API_KEY` | **home screen** → the "Find food by talking" button |

If the two `VOICE_DISCOVERY_*` values are missing, the app still builds and the
in-store button still works — the **home-screen button simply will not appear.**

Notes:

- Use the **LAN IP** in `VOICE_BASE_URL`, never `localhost` - the phone would be
  calling itself. This is the one part that really matters. `VoiceConfig` only
  reads the host and port out of it, and converts the scheme itself, so
  `ws://192.168.1.5:8001` and `http://192.168.1.5:8001` both work.
- Re-check your IP each session (Step 1) and fix `voice.local.env` if it changed.
- Takes roughly 30 seconds after the first build. The very first build is slower.
- Output lands at `build\app\outputs\flutter-apk\app-debug.apk`.
- To run attached instead of installing an APK, `run-voice.cmd` reads the same
  `voice.local.env` and prints which of the two voices came out ON.

### Why debug and not release

Your local servers are plain `http://`, which Android blocks by default.
`android/app/src/debug/AndroidManifest.xml` allows cleartext **for debug builds
only**. A release APK still refuses `http://`, so customers stay protected.

---

## Step 6 - Install

```powershell
adb install -r build\app\outputs\flutter-apk\app-debug.apk
```

`-r` means replace. Your login and saved settings survive.

You want: `Success`.

### If it says signature mismatch (`INSTALL_FAILED_UPDATE_INCOMPATIBLE`)

The phone has a *release* build and you are installing a *debug* build. Different
signing keys. You must remove the old one - **this wipes the login**:

```powershell
adb uninstall in.sopzy.sopzy_customer
adb install build\app\outputs\flutter-apk\app-debug.apk
```

Check the real package name first if unsure:

```powershell
adb shell pm list packages | Select-String sopzy
```

---

## Step 7 - Launch and point it at your laptop

```powershell
adb shell monkey -p in.sopzy.sopzy_customer -c android.intent.category.LAUNCHER 1
```

Or just tap the icon on the phone.

**On the login screen** there is a field: **"Backend URL (temp for testing)"**.

1. Type `http://192.168.1.5:8000`
2. **Tap the "Save URL" button.**

Typing alone does nothing. The button is what stores it. Without this the app
falls back to `10.0.2.2`, which only works on an emulator, and you get
"cannot connect to server".

You only do this once per install - it is saved on the phone.

---

## Step 8 - Test the two voices

There are **two** separate voice buttons. Test them in this order.

### 8a. Home screen - "Find food by talking"

1. Stay on the **Home** tab (the button only exists there).
2. Tap **Find food by talking**.
3. Allow the **microphone** when asked.
4. Allow **location** when asked. Say no and it still works — you just get no
   distances, and shops are ranked by popularity instead of nearest.
5. The agent should greet you **by name** (it reads your profile name).
6. Say a dish, e.g. **"biriyani"**.
7. Expect: the agent names the nearest shops, **and cards appear on screen** for
   the same shops, nearest first.
8. Tap a card. The call ends and that shop's page opens.

### 8b. Inside a shop - "Order by talking"

Once a shop is open, the button at the bottom becomes **Order by talking**. That
is the original ordering agent and should behave exactly as before.

### What each failure means

| What happens | Cause |
|---|---|
| No button on Home at all | `VOICE_DISCOVERY_*` missing from `voice.local.env` when you built |
| "Could not reach the voice service" | Voice API not started with `--host 0.0.0.0`, or wrong LAN IP |
| Connects, then silence | The **agent worker** (#7) is not running |
| Agent talks but no cards appear | Cards come from the agent's tool result over the data channel — check `adb logcat` |
| Agent says it cannot find any shop | The shops have no `lat`/`lng`, or no menu item matches the dish |
| Distances never spoken | Location permission denied, or shops have no coordinates. Working as designed |

---

## Step 9 - Watch the logs

```powershell
adb logcat -c
adb logcat -s flutter:V
```

`-c` clears the old noise first.

---

## Quick reference

```powershell
# where am I on the network
ipconfig | Select-String "IPv4"

# connect
adb mdns services                 # find the current port
adb connect 192.168.1.9:<port>
adb devices                       # must say "device"

# build (reads all 5 voice values from voice.local.env)
flutter build apk --debug --dart-define-from-file=voice.local.env

# install + run
adb install -r build\app\outputs\flutter-apk\app-debug.apk
adb shell monkey -p in.sopzy.sopzy_customer -c android.intent.category.LAUNCHER 1

# logs
adb logcat -c
adb logcat -s flutter:V
```

---

## Common problems

| What you see | What is actually wrong |
|---|---|
| "Cannot connect to server" on sign-in | Backend URL not **saved** (Step 7), or wrong LAN IP |
| "Could not connect to the voice service" | Voice server started without `--host 0.0.0.0` |
| No "Find food by talking" button on Home | `VOICE_DISCOVERY_*` missing from `voice.local.env` at build time |
| Call connects, then total silence | Agent worker not running: `python -m app.livekit_agent dev` |
| Voice fails only inside a shop | In-store values in `voice.local.env` are wrong or still dummy |
| Sign-in hangs then fails | IP changed since you built. Re-check `ipconfig`, rebuild |
| Agent speaks the wrong language | Set it in the dashboard's Voice Config tab. The app no longer forces English |
| `adb devices` shows `offline` | Port changed. `adb disconnect`, get the new port, reconnect |
| Device drops during a long build | Normal. Reconnect after the build, before installing |
| Avatar shows a mic icon, not a face | Video assets missing from the APK. Check `assets/voice/` is listed in `pubspec.yaml` |

---

## Deployment scripts for Flutter

Yes, there is one per app:

- `customer_app/distribute.ps1`
- `delivery_app/distribute.ps1`

```powershell
pwsh -File ./distribute.ps1 -Notes "what changed"
```

It does two things: `flutter build apk` (release), then uploads to **Firebase App
Distribution** so testers get it by email. No cable, no WhatsApp. If the build
fails it stops and does not upload the old APK.

**Two things to know before you rely on it:**

1. **APKs from it have no working voice feature.** The script runs a plain
   `flutter build apk` with no `--dart-define`, so every `VoiceConfig` value
   comes out empty and neither voice button appears. To fix it, the script needs
   all **five** values (both accounts), pointing at the **production** voice host
   (`wss://...`, not your LAN IP) and the **production** voice accounts — the
   local account ids and keys do not exist there.
2. **Release builds refuse plain `http://`.** That is correct and intended. A
   release APK can only talk to `https://api.sopzy.in`, never your local
   backend. For local testing always use the debug flow above.

For comparison, the scripts in the repo root ship the web app and the API:

| Script | Ships |
|---|---|
| `deploy-frontend.ps1` | React app -> S3 + CloudFront |
| `deploy-backend.ps1` | FastAPI -> ECR + ECS |
| `deploy-all.ps1` | both of the above |
| `customer_app/distribute.ps1` | customer APK -> Firebase App Distribution |
| `delivery_app/distribute.ps1` | delivery APK -> Firebase App Distribution |
