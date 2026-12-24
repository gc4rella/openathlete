# OpenAthlete for Apple Watch (live coach, first version)

A small, independent watchOS app that records a run with HealthKit and coaches
the athlete while they run:

- **Instant cues on the watch** (`Coach/CueEngine.swift`): heart rate above or
  below the chosen target zone, a safety warning above the top zone, and a
  split every kilometre. These run offline and never wait for the network.
- **AI coach** (`Coach/LiveCoach.swift`): every 4 minutes, or when the athlete
  taps *Ask coach*, the watch sends a small snapshot (time, distance, heart
  rate, pace, power, cues already given) to `POST /live-coach/cue`. The API
  asks the configured language model for one sentence, and the watch speaks it
  and taps the wrist. If the answer takes more than about 4 seconds, or the
  watch is offline, it simply stays quiet.
- The workout is saved to Apple Health when it ends.

Running only for now. No planned-session steps yet: the athlete picks a target
heart rate zone (or a free run) before starting.

## Privacy

The AI coach only works after the athlete turns on **Settings > Live coaching
on Apple Watch > Send live workout data to the coaching model** in the
OpenAthlete web app. Only the athlete can change it, not their coach. The API
returns 403 without it, and the watch then falls back to on-watch cues only.
Snapshots are not stored or logged on the server, and no name, email or
account id is sent to the model.

The model provider is configurable (`LIVE_COACH_BASE_URL`, `LIVE_COACH_API_KEY`,
`LIVE_COACH_MODEL` in `apps/api/.env`). Any OpenAI-compatible endpoint works,
so an EU-hosted provider such as Mistral, or a self-hosted model, can be used.
Live coaching stays off until `LIVE_COACH_MODEL` is set.

## Pairing

The watch has no keyboard-friendly sign-in, so it pairs with a code:

1. In OpenAthlete (web or iPhone app), open **Settings**, turn on live
   coaching and tap **Show pairing code**.
2. On the watch, open OpenAthlete and type the 6-digit code. It is valid for
   10 minutes and works once.

The watch then keeps a normal access/refresh token pair in its Keychain.

## Build and run (needs a Mac)

Requirements: a Mac with Xcode 15 or later, an Apple Developer account
($99 a year; needed for TestFlight and the App Store, and the safe choice for
HealthKit on a real device), and an Apple Watch on watchOS 10 or later paired
with an iPhone.

```sh
brew install xcodegen
cd apps/watch
xcodegen            # creates OpenAthleteWatch.xcodeproj from project.yml
open OpenAthleteWatch.xcodeproj
```

In Xcode:

1. Select the `OpenAthleteWatch` target > *Signing & Capabilities*, choose your
   team, and change the bundle identifier if `org.openathlete.watch` is taken
   (it is if you are not the upstream maintainer).
2. To use your own API, change `OAApiBaseURL` in `project.yml` (for a local
   API on your Mac, use your Mac's LAN address, e.g. `http://192.168.1.20:3000`,
   and allow it in App Transport Security) and run `xcodegen` again.
3. Run the `OpenAthleteWatchTests` scheme (Cmd+U) to test the cue rules.
4. Run on the watch simulator: *Features > Workout* in the simulator can
   simulate a run with heart rate and distance. Then run on your real watch.

## What to test on a real watch

- Pair with a code from the web settings page.
- Start a run in zone 2, push the pace, and check the "Above zone 2" cue comes
  after about 30 seconds, with a haptic.
- With live coaching on and `LIVE_COACH_MODEL` set on the API, check a spoken
  AI cue arrives after about 4 minutes, and on *Ask coach*.
- Turn consent off in settings mid-run: the next AI call should stop and the
  watch should say "Live coaching is off".
- Leave the phone at home (Wi-Fi or cellular watch): cues on the watch keep
  working, AI cues resume when the watch is online.
- End the run and check it appears in the Health and Fitness apps.
