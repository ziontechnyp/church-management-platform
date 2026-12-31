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

The current browser push code is for the web preview. Store builds must use the native Firebase Messaging plugin.

1. Create/select one Firebase project for Zion.
2. Register an Android app using package name `com.ziontechnyp.churchplatform`.
3. Download `google-services.json` and place it in `android/app/`.
4. Register an iOS app using the same bundle identifier. Download `GoogleService-Info.plist` and add it to the iOS app target in Xcode.
5. In Apple Developer, create an APNs authentication key and upload it to Firebase Project Settings → Cloud Messaging.
6. Enable Firebase Cloud Messaging API v1 for the project.
7. Do not enable Firebase Installation ID mode in the native plugin configuration while the Worker is still storing FCM registration tokens. The native integration will register an FCM token with the existing `/api/push/register` endpoint.
8. Add platform-specific push permission strings/capabilities and test notifications on real devices. iOS push requires a paid Apple Developer account and APNs configuration.

Never commit APNs private keys, signing certificates, keystores, or passwords. Keep them in the relevant secret manager.

## App features required before release

- Native FCM registration, foreground notifications and notification-tap routing to the matching Church, Events, Songs or Encouragement screen
- Android back-button behavior and safe external-link handling
- Loading, offline, empty and API-error states
- Stable app icon, adaptive Android icon, splash screen and store screenshots
- Privacy policy, support contact and accurate store privacy disclosures
- Accessibility checks, small-screen testing and release signing
- App Store / Play Store metadata and production testing

## Store-release notes

Google Play requires new apps and updates to target an Android API level within the current policy window. Re-check the exact target API requirement immediately before submission.

Apple requires an accessible privacy policy link in the app and in App Store Connect metadata. It must explain collection, use, third-party sharing, retention, and deletion/request processes. Apple also reviews minimum app functionality; the release must provide a useful native app experience rather than only acting as a thin website wrapper.

## Current status

This commit establishes the Capacitor configuration and package dependencies. Native platform folders, Firebase Android/iOS registrations, app signing, and store submissions are not created or verified yet.
