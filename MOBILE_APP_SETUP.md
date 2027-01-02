# Zion Church platform — mobile architecture and release guide

## Required platform architecture

This project uses one shared Zion backend and two client experiences:

- **Android:** one fully native Kotlin + Jetpack Compose application containing both the User experience and the secure Admin experience. The Admin panel is a native Compose screen, not a WebView or a website wrapper.
- **iOS:** web-only access. iPhone and iPad users use the responsive User and Admin websites in Safari. Do not generate or package an iOS native app for this release.
- **Shared data:** Android User, Android Admin, and the iOS websites use the same Cloudflare Worker API, D1 database, church records, content, event records, notification system and server-side permissions.

The separate Zion Android repository is:

https://github.com/ziontechnyp/zion-church-native-android

The web/Admin/backend repository is:

https://github.com/ziontechnyp/church-management-platform

The deployed API is:

https://church-management-platform-api.zion-church-admin.workers.dev

The website entry points are:

- Admin: https://ziontechnyp.github.io/church-management-platform/
- User: https://ziontechnyp.github.io/church-management-platform/user/

## Android implementation

The native project is under zion-native-android-starter/ in the Android repository.

- Application ID: com.ziontechnyp.churchplatform
- Language: Kotlin
- UI: Jetpack Compose and Material 3
- Target SDK: 36
- Backend: the shared Cloudflare Worker and D1 database
- Push: Firebase Cloud Messaging

The native app has separate User and Admin sessions. Admin authentication uses /api/login, /api/me and the existing role/permission checks. Member authentication uses the /api/app/* endpoints. The backend remains the source of truth for Main Admin and Small Admin access; the client does not grant permissions itself.

The native Admin entry is available from More → Administrator panel. It includes the dashboard for Main Admin, church selection, members, church records, attendance sessions and marking, content modules, prayer-request review, finance entries, notification history and approval actions supported by the current native implementation.

Do not use the legacy android/ Capacitor folder in the web repository as the Android application. Do not add a WebView-based Admin panel.

## Build a debug APK

From the Android repository:

1. Open the zion-native-android-starter directory in Android Studio.
2. Use JDK 17 and Android SDK 36.
3. Build app → assembleDebug, or run the GitHub Actions workflow Build Zion Church Android APK.
4. Install the generated APK on a test device and test User and Admin sign-in separately.

A successful debug build proves compilation only. It is not a production-signed build and does not prove that every screen works on physical devices.

## Firebase and push notifications

Use Firebase project zion-church-platform-2027 for the Android app. Keep sender credentials in Cloudflare Worker secrets and Firebase configuration in the Android project. Never place FCM service-account private keys or keystore passwords in source control.

Before release, test on physical Android devices:

- User token registration after church / Others selection.
- Foreground and background delivery.
- Tap-through to the correct content screen.
- Church-only, All users and Others-only targeting.
- Small Admin request approval and Main Admin notification review.
- Expired or invalid FCM token handling.

## Production signing and Google Play

The Android repository contains PLAY_STORE_RELEASE.md and a signed App Bundle workflow. Configure the following GitHub Actions secrets there:

- ANDROID_KEYSTORE_BASE64
- ANDROID_KEYSTORE_PASSWORD
- ANDROID_KEY_ALIAS
- ANDROID_KEY_PASSWORD

Keep a secure offline backup of the keystore. Do not send the keystore or passwords in chat or commit them to Git.

Run the Signed Zion Play Store App Bundle workflow only after a release candidate is tested. It produces a signed AAB artifact; it does not submit the app to Google Play automatically.

Complete the Play Console account, app listing, screenshots, privacy policy, Data safety, content rating, target audience, app access instructions and review submission separately.

## iOS web access

Do not create an iOS binary. Test both website experiences in Safari on iPhone and iPad, including login, responsive layout, forms, content playback, notifications available to the web client, and navigation. Confirm privacy/contact details and website HTTPS before public launch.

## Production acceptance checklist

- [ ] User and Admin workflows tested on physical Android devices.
- [ ] Main Admin and each Small Admin permission scope tested, including denied operations.
- [ ] User-created prayer requests appear in the right Admin church / Others views.
- [ ] Content changes made by Admin appear in Android User and iOS web clients.
- [ ] Finance entries, totals, event linkage and event-end expense rule verified.
- [ ] FCM delivered to real registered devices for each audience.
- [ ] Offline Bible downloads tested using a translation whose licence explicitly permits offline distribution.
- [ ] Audio and video providers tested on physical devices and weak networks.
- [ ] UPI app handoff tested with the recipient VPA and settlement reconciled from actual payment evidence.
- [ ] API access controls, rate limits, backups and restore procedure reviewed.
- [ ] Privacy policy, support contacts and store declarations finalised.
- [ ] Signed release AAB built, installed/tested through Play internal testing, then submitted.
