# Local P2P Video Call (Android)

A React Native + Kotlin app for **two-way video and audio calls between two Android devices on
the same Wi-Fi network or hotspot**, with no cloud, no external signaling server and no STUN/TURN.

One device is the **Host**: it runs a TCP signaling server inside the app and advertises itself
over Android NSD. The other is the **Client**: it discovers the host (or takes its IP), joins the
room and places the call. WebRTC then streams media directly between the two devices using host
ICE candidates only.

| | |
|---|---|
| UI | React Native 0.89 (New Architecture), TypeScript (strict) |
| Native | Kotlin: 5 TurboModules (signaling sockets, NSD, network, audio, foreground service) |
| Media | WebRTC via `react-native-webrtc` (libwebrtc M155, Camera2 capturer) |
| Signaling | TCP, length-prefixed JSON frames, native heartbeat |
| Discovery | Android NSD (mDNS/DNS-SD) `_p2pvideocall._tcp`, with manual IP fallback |

## Screenshots

| Role selection | Host lobby | Incoming call | In call |
|---|---|---|---|
| ![](screenshots/role-select.png) | ![](screenshots/host-lobby.png) | ![](screenshots/incoming-call.png) | ![](screenshots/in-call.png) |

## Features

**Startup**: a permission screen explains camera, microphone and notification access. It is
skipped automatically when the required permissions are already granted.

**Host**: start/stop local server · secure random 6-character room ID · shows IP, port and room ID ·
NSD advertising · incoming-call screen with Accept/Decline · 30 s ring timeout · rejects a second client as busy.

**Client**: live list of discovered hosts · manual IP/port/room entry with validation · join
handshake with precise error messages · start/cancel a video call.

**In call (both sides)**: full-screen remote video and local picture-in-picture · mute/unmute mic ·
camera on/off · flip front/rear · speaker/earpiece · end call · remote "muted"/"camera off" indicators.

**Resilience**:
* Native heartbeat detects a dead link within 7 s.
* Automatic reconnection with exponential backoff, plus an immediate retry when the network returns.
* The call resumes with an ICE restart if the connection comes back within 30 s.
* Video pauses in the background while audio continues, kept alive by a camera/microphone foreground service.
* Audio-focus interruption handling and headset-aware routing.
* Permission denial handling, including "don't ask again" → Settings.
* Every resource is released when a call ends.

## Quick start (APK)

1. Download `LocalP2PCall.apk` from the [latest release](../../releases/latest) (or build it, below)
   and install it on **two** Android 7.0+ devices: `adb install -r LocalP2PCall.apk`
2. Put both devices on the **same Wi-Fi network**, or turn on a hotspot on one and join it from the other.
3. Open the app on both and allow camera and microphone.
4. **Device A**: *Host a room* → *Start server*.
5. **Device B**: *Join as client* → tap the host under *Nearby hosts*
   (or enter the IP, port and room ID shown on A) → *Start video call*.
6. **Device A**: *Accept*.

## Architecture

```mermaid
flowchart LR
  subgraph A["Device A: Host"]
    AUI[React UI] --> AS[HostSession]
    AS --> AE[CallEngine]
    AS --> ASig[(LocalSignaling<br/>TCP server)]
    AS --> ANsd[(ServiceDiscovery<br/>NSD advertise)]
    AE --> AW[(react-native-webrtc<br/>libwebrtc)]
    AE --> AAud[(CallAudio)]
    AE --> AFgs[(CallService<br/>foreground service)]
  end
  subgraph B["Device B: Client"]
    BUI[React UI] --> BS[ClientSession]
    BS --> BE[CallEngine]
    BS --> BSig[(LocalSignaling<br/>TCP client)]
    BS --> BNsd[(ServiceDiscovery<br/>NSD browse)]
    BE --> BW[(react-native-webrtc<br/>libwebrtc)]
    BE --> BAud[(CallAudio)]
    BE --> BFgs[(CallService)]
  end
  BNsd -. "mDNS _p2pvideocall._tcp" .-> ANsd
  BSig == "TCP :8888<br/>length-prefixed JSON frames" ==> ASig
  BW <== "SRTP / DTLS over UDP<br/>(host candidates, LAN only)" ==> AW
```

The code is layered so that each layer only depends on the one below it through interfaces:

| Layer | Folder | Role |
|---|---|---|
| UI | `src/ui/` | Screens and components; rendering derives purely from session state |
| Sessions | `src/session/` | `HostSession` / `ClientSession` orchestrate signaling, calls and reconnection; `CallEngine` owns per-call media resources |
| Core | `src/core/` | Pure logic with no React Native imports: call state machine, protocol validation, backoff |
| Services | `src/services/` | Interfaces (`contracts.ts`) plus adapters over the native modules; `container.ts` is the composition root |
| Native | `android/.../com/localp2pcall/` | Kotlin TurboModules: sockets, NSD, network monitoring, audio, foreground service |

### Native Kotlin modules

| Module | Responsibility |
|---|---|
| `LocalSignaling` | TCP server/client, room ID generation, framing, heartbeat, graceful close |
| `ServiceDiscovery` | NSD advertise/browse with TXT records (`room`, `v`), Wi-Fi multicast lock |
| `NetworkInfo` | Local IPv4 address, device name, connectivity callbacks |
| `CallAudio` | Communication audio mode, audio focus, speaker/earpiece/headset/Bluetooth routing |
| `CallService` | Camera/microphone foreground service, Wi-Fi low-latency lock, keep-screen-on |

## Signaling

**Framing**: `[type: 1 byte][length: 4 bytes big-endian][UTF-8 payload]`. `DATA` carries a JSON
message (max 512 KiB); `PING`/`PONG` form a native heartbeat that never reaches JavaScript.

| Message | Direction | Purpose |
|---|---|---|
| `join {version, roomId, peerId, peerName, resumeCallId}` | C → H | Enter the room; `resumeCallId` is set when rejoining mid-call |
| `join-ack {hostName, resumedCallId}` / `join-nack {reason}` | H → C | `room-mismatch`, `busy`, `version-mismatch` |
| `call-request` / `call-cancel` | C → H | Ring the host / give up while ringing |
| `call-accept` / `call-reject {reason}` | H → C | `declined`, `busy`, `permissions`, `timeout` |
| `offer {sdp, iceRestart}` / `answer {sdp}` | C → H / H → C | SDP exchange; the client is always the offerer |
| `ice-candidate` | both | Trickle ICE (host candidates) |
| `media-state {audio, video}` | both | Show "muted" / "camera off" on the other side |
| `hangup {reason}` / `leave` | both | End the call / leave the room |

### Successful call

```mermaid
sequenceDiagram
  autonumber
  participant C as Client
  participant H as Host
  H->>H: startLocalServer(8888), advertise over NSD
  C->>C: startDiscovery() → host resolved
  C->>H: TCP connect, join {roomId, version}
  H-->>C: join-ack
  C->>H: call-request
  H->>H: Incoming call screen → Accept, open camera/mic
  H-->>C: call-accept
  C->>H: offer
  H-->>C: answer
  par Trickle ICE
    C->>H: ice-candidate
    H-->>C: ice-candidate
  end
  Note over C,H: DTLS-SRTP audio and video flow directly between devices
  C->>H: hangup
  Note over C,H: Both sides release camera, mic, peer connection, audio focus and the foreground service
```

### Network drop and resume

```mermaid
sequenceDiagram
  autonumber
  participant C as Client
  participant H as Host
  Note over C,H: Call active, then Wi-Fi drops
  C--xH: No heartbeat for 7 s → connection closed
  C->>C: Call → reconnecting (30 s grace timer)
  H->>H: Call → reconnecting (30 s grace timer)
  loop Backoff 0.5 s → 4 s, immediate retry when the network returns
    C->>H: connect (IP re-resolved over NSD by room ID)
  end
  C->>H: join {same peerId, resumeCallId}
  H-->>C: join-ack {resumedCallId}
  C->>H: offer {iceRestart: true}
  H-->>C: answer
  Note over C,H: ICE reconnects, call → active
```

## Connection and lifecycle handling

| Area | Behaviour |
|---|---|
| Failure detection | Socket EOF (immediate) · heartbeat timeout (7 s) · bounded outbox overflow · malformed frames closed or dropped · WebRTC ICE `failed` · `ConnectivityManager` network callback |
| Reconnection | Client-driven exponential backoff with jitter (up to 10 attempts); call resumes with an ICE restart within a 30 s grace period. A media-only failure triggers an ICE restart after 1.5 s |
| Termination | Either side can end the call; the other side is told via `hangup` and both release everything |
| Background / foreground | Foreground service of type `camera\|microphone`; outgoing video pauses in the background, audio continues; video resumes only if the user had it on |
| Audio interruptions | Audio focus loss (phone call, other VoIP app) pauses the mic and shows a banner; regaining focus restores it |
| Permissions | Launch screen requests camera and microphone (notifications optional); "don't ask again" leads to Settings and the app continues automatically on return |
| Resources | Every subscription and timer lives in a `Disposables` bag; `CallEngine` re-checks disposal after every `await`; native modules clean up in `invalidate()` |

## Build from source

### Prerequisites

| Tool | Version |
|---|---|
| Node.js | ≥ 22.11 |
| JDK | 17 |
| Android SDK | Platform 37, Build-Tools 37.0.0 |
| Android NDK | 28.2.13676358 (Gradle installs it automatically) |

Set `ANDROID_HOME` (e.g. `~/Library/Android/sdk`).

### Run in development

```bash
npm install
npm start                 # Metro bundler
npm run android           # build + install the debug app on a connected device
```

### Build the APK

```bash
npm install
cd android && ./gradlew assembleRelease
# → android/app/build/outputs/apk/release/app-release.apk
```

The release build bundles the JS (no Metro needed) and is signed with the debug keystore so it can
be sideloaded directly. To ship it, configure a real keystore in `android/app/build.gradle`.

> **Slow first build?** React Native 0.89 downloads `react-android` (~176 MB) and `hermes-android`
> from `repo.reactnative.dev`. If that host is slow from your network, fetch the AARs from Google's
> Maven Central mirror into a local repo and point the React Native Gradle plugin at it:
>
> ```bash
> G=https://maven-central-asia.storage-download.googleapis.com/maven2   # or maven-central / -eu
> R=$HOME/rn-maven
> for p in com/facebook/react/react-android/0.89.0/react-android-0.89.0 \
>          com/facebook/hermes/hermes-android/260318099.0.9/hermes-android-260318099.0.9; do
>   for ext in .pom .module -release.aar; do
>     mkdir -p "$R/$(dirname $p)"; curl -fL -o "$R/$p$ext" "$G/$p$ext"
>   done
> done
> cd android && ./gradlew assembleRelease -Preact.internal.mavenLocalRepo=$R
> ```

### Quality checks

```bash
npm run validate                                  # TypeScript typecheck + ESLint (0 warnings)
cd android && ./gradlew :app:testDebugUnitTest    # Kotlin unit tests (framing, room IDs)
```

## Project structure

```
App.tsx                         Root: permission screen → role selection → Host / Client
src/
  config/constants.ts           Ports, timeouts, backoff, RTC config, video constraints
  core/                         Pure logic, no React Native imports
    callMachine.ts              Call state machine (pure reducer)
    protocol.ts                 Signaling message types + runtime validation
    backoff.ts · Store.ts · Disposables.ts · ids.ts · errors.ts
  native/specs/                 TurboModule codegen specs (the JS ↔ Kotlin contract)
  services/
    contracts.ts                Interfaces every session depends on
    Native*.ts                  Adapters over the Kotlin TurboModules
    container.ts                Composition root (dependency injection)
  media/                        Media interfaces + react-native-webrtc adapters
  session/
    BaseSession.ts              Shared call logic, timers, lifecycle, permissions
    HostSession.ts              Server, room, join validation, accept/reject
    ClientSession.ts            Discovery, join, dialing, reconnection + call resume
    CallEngine.ts               Per-call resources: media, peer connection, audio, foreground service
    PermissionGate.ts           Launch-time permission check
  ui/                           Screens and components
android/app/src/main/java/com/localp2pcall/
  signaling/                    Frame, FramedConnection, SignalingTransport, RoomIdGenerator, LocalSignalingModule
  discovery/                    NsdServiceAdvertiser, NsdServiceBrowser, ServiceDiscoveryModule
  network/                      LocalNetworkResolver, NetworkMonitor, NetworkInfoModule
  audio/                        CallAudioManager, CallAudioModule
  service/                      CallForegroundService, CallServiceModule
  LocalCallPackage.kt           Registers the TurboModules
```

## Dependencies

### Runtime

| Package | Version | Why |
|---|---|---|
| `react-native` | 0.89.0 | UI framework (New Architecture / TurboModules) |
| `react` | 19.3.0 | |
| `react-native-webrtc` | 155.0.2 | WebRTC peer connection, Camera2 capture, `RTCView` renderer (wraps `org.jitsi:webrtc`) |
| `react-native-safe-area-context` | 5.x | Edge-to-edge insets for the call UI |

### Android (Gradle)

| Artifact | Why |
|---|---|
| `org.jetbrains.kotlinx:kotlinx-coroutines-android` 1.10.2 | Socket I/O loops, heartbeat, async module methods |
| `androidx.core:core-ktx` 1.15.0 | `ServiceCompat`, `NotificationCompat`, `ContextCompat` |
| `org.jitsi:webrtc` 155.x | (transitive via `react-native-webrtc`) libwebrtc |

### Development

TypeScript, ESLint (`@react-native/eslint-config`), Prettier. No other libraries: navigation,
state management and event handling are deliberately small and built in
(`Store` + `useSyncExternalStore`, a state-derived screen switch).

## Android permissions

| Permission | Purpose |
|---|---|
| `CAMERA`, `RECORD_AUDIO` | Call media (runtime) |
| `POST_NOTIFICATIONS` | Ongoing-call notification (runtime, optional, API 33+) |
| `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE` | Local sockets, IP lookup, connectivity callbacks |
| `CHANGE_WIFI_MULTICAST_STATE` | `MulticastLock` for reliable mDNS discovery |
| `MODIFY_AUDIO_SETTINGS` | Communication mode, audio routing |
| `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_CAMERA`, `FOREGROUND_SERVICE_MICROPHONE` | Keep the call alive in background (Android 14 typed services) |
| `WAKE_LOCK` | Wi-Fi low-latency lock during calls |

## Known limitations

* **Same local network required.** Only host ICE candidates are used (no STUN/TURN), so calls
  don't work across subnets, VPNs, or Wi-Fi with client/AP isolation (common on guest networks).
* **mDNS can be blocked.** Some routers drop multicast, so *Nearby hosts* stays empty.
  Manual IP + room ID entry always works when the devices can reach each other.
* **Signaling is not encrypted.** Media is encrypted (DTLS-SRTP), but signaling is plaintext JSON
  on the LAN. Production would add TLS with a key exchanged by QR code.
* **One-to-one only**, portrait only, IPv4 only.
* **Reconnection window is 30 s**; after that the call ends and must be placed again.
* **No incoming-call alert while the Host app is fully in the background** before a call.
* **Bluetooth headset routing** uses `setCommunicationDevice` (Android 12+); older versions use platform defaults.
* **APK is signed with the debug keystore** for easy sideloading; it is not a Play Store release signature.
