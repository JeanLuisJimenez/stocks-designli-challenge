# Stock Tracker Designli

An Expo + React Native app with Firebase authentication, Firestore, and push notifications via FCM. Built with Expo SDK 54, React Native 0.81.5, and the New Architecture enabled.

---

## Table of Contents

1. [Prerequisites](#1-prerequisites)
2. [Environment Variables & Secrets](#2-environment-variables--secrets)
3. [Firebase Setup](#3-firebase-setup)
4. [Expo Prebuild & Android Native Files](#4-expo-prebuild--android-native-files)
5. [patch-package — react-native-worklets Fix](#5-patch-package--react-native-worklets-fix)
6. [EAS Build Configuration](#6-eas-build-configuration)
7. [Local Android Development](#7-local-android-development)
8. [Development Workflow](#8-development-workflow)
9. [Docker Development](#9-docker-development)
10. [Firebase Cloud Functions](#10-firebase-cloud-functions)
11. [Troubleshooting](#11-troubleshooting)

---

## 1. Prerequisites

Make sure you have the following installed before getting started:

| Tool | Version |
|---|---|
| Node.js | >= 18 |
| npm | >= 9 |
| Java (JDK) | 17 (required by Gradle for RN 0.81) |
| Android Studio | Latest stable |
| Android SDK Platform | API 35 (Android 15) |
| EAS CLI | `npm install -g eas-cli` >= 20.3.0 |
| Firebase CLI | `npm install -g firebase-tools` |

Set the following environment variables in your shell profile:

```bash
export ANDROID_HOME=$HOME/Library/Android/sdk        # macOS
# or
export ANDROID_HOME=C:\Users\<you>\AppData\Local\Android\Sdk  # Windows

export PATH=$PATH:$ANDROID_HOME/emulator
export PATH=$PATH:$ANDROID_HOME/platform-tools
```

Verify Android setup:

```bash
adb --version
sdkmanager --list | grep "platforms;android-35"
```

---

## 2. Environment Variables & Secrets

This project uses one environment variable that affects the native build:

| Variable | Purpose |
|---|---|
| `GOOGLE_SERVICES_JSON` | JSON contents of `google-services.json` for Android EAS builds |

### Local development

Place `google-services.json` (Android) and `GoogleService-Info.plist` (iOS) directly in the project root. These files are gitignored — never commit them.

### EAS Cloud builds

The `eas-build-pre-install.sh` hook writes the file before the native build starts:

```bash
# eas-build-pre-install.sh
if [ -n "$GOOGLE_SERVICES_JSON" ]; then
  echo "$GOOGLE_SERVICES_JSON" > android/app/google-services.json
fi
```

To configure the secret in EAS:

```bash
eas secret:create --scope project --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json
```

The `app.config.ts` reads it at config-evaluation time:

```ts
googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? './google-services.json',
```

When `GOOGLE_SERVICES_JSON` is set (EAS environment), it uses the path written by the pre-install hook. Locally it falls back to the root file.

---

## 3. Firebase Setup

### Obtain config files

1. Go to the [Firebase Console](https://console.firebase.google.com) and open the project.
2. Under **Project Settings > Your apps**, download:
   - `google-services.json` for Android
   - `GoogleService-Info.plist` for iOS
3. Place both files in the project root (they are gitignored).

### Firebase project reference

The project is linked via `.firebaserc`:

```json
{ "projects": { "default": "<your-firebase-project-id>" } }
```

### Services used

- **Authentication** — email/password via `@react-native-firebase/auth`
- **Firestore** — stock watchlist data via `@react-native-firebase/firestore`
- **Cloud Messaging (FCM)** — push notifications via `@react-native-firebase/messaging`

---

## 4. Expo Prebuild & Android Native Files

The `android/` directory is **generated** by Expo's managed workflow. Do not manually edit files inside it unless you know they won't be overwritten on the next prebuild.

### When to run prebuild

Run `expo prebuild --clean` any time you:

- Add, remove, or change an Expo plugin in `app.config.ts`
- Change Firebase config files
- Update `expo-build-properties` settings
- Upgrade the Expo SDK or React Native version

```bash
npx expo prebuild --clean
```

The `--clean` flag deletes the existing `android/` and `ios/` folders before regenerating them, which avoids stale native config.

### New Architecture

This project has `newArchEnabled: true` in `app.config.ts`. The New Architecture (Fabric + TurboModules) is enabled by default. All dependencies in use are compatible.

### iOS static frameworks

Firebase on iOS requires static linking. This is configured via `expo-build-properties`:

```ts
['expo-build-properties', { ios: { useFrameworks: 'static' } }]
```

This setting is applied automatically during prebuild — no manual `Podfile` edits needed.

---

## 5. patch-package — react-native-worklets Fix

`react-native-reanimated` depends on `react-native-worklets`. The version in use (`0.8.3`) has a CMake configuration bug that breaks Android native compilation on some environments.

### What the patch fixes

File patched: `node_modules/react-native-worklets/android/CMakeLists.txt`

- Adds `set(CMAKE_SUPPRESS_REGENERATION true)` to prevent CMake from re-running during the build and causing conflicts.
- Removes `CONFIGURE_DEPENDS` from two `file(GLOB_RECURSE ...)` calls, which was causing incremental rebuild loops.

### How it is applied

The `postinstall` script in `package.json` runs `patch-package` automatically after every `npm install`:

```json
"postinstall": "patch-package"
```

You do not need to apply the patch manually.

### If the patch fails

A patch failure after updating `react-native-reanimated` usually means the worklets package was updated and the patched lines no longer exist at the same location. To regenerate:

1. Manually apply the fix to the new `CMakeLists.txt`.
2. Run `npx patch-package react-native-worklets` to create a new patch file.
3. Commit the updated file in `patches/`.

---

## 6. EAS Build Configuration

Builds are managed through `eas.json`. There are three profiles:

### `development`

```json
{ "developmentClient": true, "distribution": "internal" }
```

Produces a **dev client** build distributed internally. This is the build you install on your device or emulator to run the app during development. Required because Firebase native modules are not available in Expo Go.

### `preview`

```json
{ "distribution": "internal", "android": { "buildType": "apk" } }
```

Produces an APK for internal testing. Useful for sharing a testable build without going through the Play Store.

### `production`

```json
{ "autoIncrement": true }
```

Produces an AAB (Android) / IPA (iOS) for store submission. Version code/build number is auto-incremented by EAS (`appVersionSource: remote`).

### Triggering builds

```bash
# Development build
eas build --profile development --platform android

# Preview APK
eas build --profile preview --platform android

# Production
eas build --profile production --platform android
```

---

## 7. Local Android Development

### Initial setup

```bash
npm install
npx expo prebuild --clean
```

This generates the `android/` folder with all native configuration applied.

### Running on a device or emulator

```bash
npm run android
# equivalent to: npx expo run:android
```

This command:
1. Compiles the native Android project with Gradle.
2. Installs the resulting APK on the connected device or running emulator.
3. Starts the Metro bundler.

Ensure a device is connected (`adb devices`) or an AVD is running in Android Studio before running this command.

### `local.properties`

If you see an error like `SDK location not found`, create `android/local.properties` manually:

```
sdk.dir=C\:\\Users\\<you>\\AppData\\Local\\Android\\Sdk
```

This file is gitignored and may not be present after a fresh `prebuild --clean`.

---

## 8. Development Workflow

### Why you cannot use `expo start` alone

This project depends on `@react-native-firebase/app`, `auth`, `firestore`, and `messaging`. These are **native modules** — they require native code compiled into the app binary. Expo Go does not include them, so the app will crash on launch if opened through Expo Go.

You must use a **dev client** build: a custom version of Expo Go that includes this project's native dependencies.

### Correct workflow

**First time (or after native changes):**

```bash
npm install
npx expo prebuild --clean   # regenerate android/ with current config
npm run android             # compile native + install dev client on device
```

**Subsequent JS-only changes:**

Once the dev client APK is installed on the device, Metro handles JS updates over the air. You only need to recompile natively when:

- A new native dependency is added
- `app.config.ts` plugins change
- Firebase config files change

To restart Metro without recompiling:

```bash
npx expo start --dev-client
```

Then open the already-installed dev client app on your device and connect to the Metro server.

---

## 9. Docker Development

Docker runs the Metro bundler and Expo web server inside a container so you don't need Node.js installed locally. iOS/Android native compilation still requires the host machine.

### Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) installed and running.

### Files

| File | Purpose |
|---|---|
| `Dockerfile` | Node 22 Alpine image that installs deps and starts Expo |
| `docker-compose.yml` | Port mappings, volume mounts, and env file loading |
| `.dockerignore` | Excludes `node_modules`, `android`, `ios`, `.expo` from the build context |

### Starting the dev server

```bash
npm run docker:build   # build the image (first time or after dependency changes)
npm run docker:start   # start the container
```

Or in one step:

```bash
docker compose up --build
```

### Stopping

```bash
npm run docker:stop
# or
docker compose down
```

### Ports exposed

| Port | Service |
|---|---|
| `8081` | Metro bundler |
| `19000` | Expo dev server |
| `19001` | Expo dev tools |
| `19002` | Expo dev tools (legacy) |

### Connecting a device

The container starts Expo with `--host lan`, which broadcasts its LAN IP. To connect:

- **Web:** open `http://localhost:8081` in your browser.
- **Expo Go / dev client:** scan the QR code printed in the container logs. Your device must be on the same network as your host machine.

### Hot reload

Source files are mounted as a volume (`- .:/app`), so edits on the host are reflected immediately inside the container without rebuilding the image. `node_modules` lives in an anonymous volume inside the container and is never overwritten by the host mount.

### Rebuilding after dependency changes

Any time you add or remove an npm package, rebuild the image:

```bash
npm run docker:build
npm run docker:start
```

---

## 10. Firebase Cloud Functions

Cloud Functions are located in the `functions/` directory and are deployed separately from the mobile app.

### Structure

```
functions/
  src/index.ts      # function definitions
  package.json      # independent Node.js dependencies
  tsconfig.json
```

### Deploy

```bash
cd functions
npm install
firebase deploy --only functions
```

### What the functions do

- **Webhook function** — receives stock price alerts from an external service and sends FCM push notifications to subscribed users via `@react-native-firebase/messaging`.

### Local emulation

```bash
firebase emulators:start --only functions
```

---

## 11. Troubleshooting

### Android build fails: CMake error in react-native-worklets

**Symptom:** Build fails with a CMake configuration error inside `react-native-worklets`.

**Cause:** The patch was not applied, or `npm install` was run without triggering `postinstall`.

**Fix:**
```bash
npm install              # triggers postinstall → patch-package
npx expo prebuild --clean
npm run android
```

---

### Build fails: `google-services.json` not found

**Symptom:** Gradle fails with `File google-services.json is missing`.

**Cause:** The file was not placed in the project root before running prebuild, or the EAS secret `GOOGLE_SERVICES_JSON` is not set.

**Fix (local):** Download `google-services.json` from the Firebase Console and place it in the project root.

**Fix (EAS):** Ensure the secret is created:
```bash
eas secret:list   # verify GOOGLE_SERVICES_JSON appears
```

---

### iOS build fails: Firebase framework linking error

**Symptom:** CocoaPods build error related to Firebase dynamic vs. static frameworks.

**Cause:** `useFrameworks: 'static'` is missing or was overridden.

**Fix:** Verify `app.config.ts` contains:
```ts
['expo-build-properties', { ios: { useFrameworks: 'static' } }]
```
Then run `npx expo prebuild --clean` to regenerate the Podfile.

---

### App crashes on launch in Expo Go

**Cause:** Expo Go does not include the Firebase native modules this project requires.

**Fix:** Install the dev client build instead. See [Development Workflow](#8-development-workflow) or [Docker Development](#9-docker-development) for web target.

---

### `SDK location not found` on Android

**Fix:** Create `android/local.properties` with:
```
sdk.dir=C\:\\Users\\<you>\\AppData\\Local\\Android\\Sdk
```
Replace the path with your actual Android SDK location. This file is regenerated each time you run `expo prebuild`.
