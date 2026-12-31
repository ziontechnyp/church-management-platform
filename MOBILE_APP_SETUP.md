# Zion Church mobile app

The mobile release is the **User App only**. The Admin Panel is not bundled into the public app.

## Current packaging choice

- Native container: Capacitor 9
- Android and iOS share the existing User App in `docs/user`
- App display name: `Zion Church`
- Provisional application/bundle identifier: `com.ziontechnyp.churchplatform`
- API: the existing Cloudflare Worker
- Push: Firebase Cloud Messaging through `@capacitor-firebase/messaging`

The bundle identifier is a release identity. Confirm it before the first store submission; do not change it after publishing.

## Project prerequisites

- Node.js 24 or newer and npm
- Android: Android Studio 2026.1.4 or newer, Android SDK and a test device/emulator
- iOS: a Mac with the Xcode version required by Capacitor 9
- Install the repository dependencies with `npm install`

## Create native projects

From the repository root:

```bash
npm install
npm run cap:add:android
npm run cap:sync
npm run cap:open:android
```

For iOS, run on macOS:

```bash
npm run cap:add:ios
npm run cap:sync
npm run cap:open:ios
```

Capacitor copies the contents of `docs/user` into the native app. Keep the app's entry page at `docs/user/index.html`.

## Firebase native push setup

**Use npm/native Firebase configuration for the store app.** The Web App script-tag configuration and VAPID key described in `FCM_SETUP.md` are only for the optional GitHub Pages browser preview; they are not a substitute for Android/iOS Firebase registration.

The browser push code remains for the web preview. Store builds use the native Firebase Messaging plugin from `mobile/native-push.js`, bundled into `docs/user/native-push.bundle.js` during `npm run build`.

1. Create/select one Firebase project for Zion.
2. Register an Android app using package name `com.ziontechnyp.churchplatform`.
3. Download `google-services.json` and place it in `android/app/`.
4. Register an iOS app using the same bundle identifier. Download `GoogleService-Info.plist` and add it to the iOS app target in Xcode.
5. In Apple Developer, create an APNs authentication key and upload it to Firebase Project Settings → Cloud Messaging.
6. Enable Firebase Cloud Messaging API v1 for the project.
7. Do not enable Firebase Installation ID mode in the native plugin configuration while the Worker is still storing FCM registration tokens. The native integration will register an FCM token with the existing `/api/push/register` endpoint.
8. Add platform-specific push permission strings/capabilities and test notifications on real devices. iOS push requires a paid Apple Developer account and APNs configuration.

Never commit APNs private keys, signing certificates, keystores, or passwords. Keep them in the relevant secret manager.

## App features implemented in the native scaffold

- Native FCM registration, foreground notification handling and notification-tap routing to the selected Church, Events, Songs or Encouragement destination
- Optional notification opt-in and opt-out, with token refresh handling
- Android back-button handling, safe external links and the native share sheet
- Local Saved library for songs, encouragement and events, stored on the device
- Device-local event reminders scheduled 30 minutes before an event
- Offline cache for previously loaded churches and public content
- App icon and native splash resources generated for Android
- Privacy and support pages linked from the User App (publisher/contact placeholders still need replacement)

## Remaining release work

- Generate and compile the iOS native project on a macOS/Xcode runner
- Configure Firebase Android and iOS app registrations and test FCM on physical devices
- Configure APNs and the Cloudflare FCM service-account secret
- Replace all publisher/contact placeholders in the privacy and support pages
- Complete accessibility and device-size testing, release signing and store screenshots
- Complete Google Play and App Store metadata and production policy declarations

## Store-release notes

As of 31 August 2026, Google Play requires new apps and app updates to target Android 16 (API level 36) or higher. Keep the Android target SDK at API 36 or higher and re-check the Play Console policy immediately before submission.

Apple requires an accessible privacy policy link in the app and in App Store Connect metadata. It must explain collection, use, third-party sharing, retention, and deletion/request processes. Apple also reviews minimum app functionality; the release must provide a useful native app experience rather than only acting as a thin website wrapper.

## Current status

The repository now contains the Capacitor configuration, pinned npm dependencies, native FCM registration bridge, native notification-tap routing, and a Pages build step for the shared web/native bridge. The Worker now labels each device subscription as web, Android or iOS so native notifications can be delivered with an OS-visible notification payload while browser subscriptions retain data-only delivery. The `0006_native_push_platform.sql` migration has been applied and verified in D1. The Android project folder and native app resources have been generated and committed; the CI debug APK compile is the next verification. The iOS project is still waiting for its macOS generation job. Firebase Android/iOS registrations, APNs key upload, production sender secrets, app-store signing and submissions are not yet configured or verified.
