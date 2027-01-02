# Firebase Cloud Messaging setup for Zion

Zion uses one Firebase project for the native Android app and the optional browser/PWA push experience. The Android app contains both User and Admin screens. iOS access is web-only; do not create or configure an iOS native app or APNs key for this architecture.

The Cloudflare Worker sends notifications using the Firebase Cloud Messaging HTTP v1 API. Keep the service-account private key in Cloudflare Secrets only. Never commit it to GitHub or share it in chat.

## 1. Firebase project

Use the existing Firebase project for Zion (the current Android configuration is registered to zion-church-platform-2027).

For Android:
1. In Firebase Project settings → General, register the Android app with package name com.ziontechnyp.churchplatform.
2. Download google-services.json and place it at zion-native-android-starter/app/google-services.json in the native Android repository.
3. Keep the Firebase Messaging dependency and service declarations in the native Android project.
4. Rebuild the Android app after replacing Firebase configuration.

For the optional browser/PWA push:
1. Register a Web app in the same Firebase project.
2. Copy its public Firebase config values.
3. In Project settings → Cloud Messaging → Web Push certificates, create a VAPID key pair and copy the public key.

The Web App config and VAPID key are only for browser subscriptions. They are not substitutes for google-services.json in Android.

## 2. Sender service account

1. In Firebase Project settings → Service accounts, open Google Cloud service-account management.
2. Create or select a dedicated service account for the Zion Worker.
3. Grant it Firebase Cloud Messaging API Admin (roles/firebasecloudmessaging.admin) on the Firebase project.
4. Generate a JSON key. Keep the JSON file private; only its client_email and private_key values are used by the Worker.

## 3. Cloudflare Worker variables and secrets

Open Cloudflare Dashboard → Workers & Pages → church-management-platform-api → Settings → Variables and Secrets.

Set these ordinary text variables:

- FCM_PROJECT_ID — Firebase project ID.
- FCM_CLIENT_EMAIL — client_email from the service-account JSON.
- FIREBASE_API_KEY — apiKey from the Web app config (browser push only).
- FIREBASE_AUTH_DOMAIN — authDomain from the Web app config (browser push only).
- FIREBASE_PROJECT_ID — projectId (browser push only).
- FIREBASE_STORAGE_BUCKET — storageBucket if provided (browser push only).
- FIREBASE_MESSAGING_SENDER_ID — messagingSenderId (browser push only).
- FIREBASE_APP_ID — appId (browser push only).
- FIREBASE_VAPID_KEY — public Web Push key (browser push only).

Set this as a Cloudflare Secret:

- FCM_PRIVATE_KEY — the complete private_key value, including BEGIN/END lines. Preserve line breaks.

Save the Worker settings. Never paste the private key into GitHub, the Android app, or chat.

## 4. Register devices

### Native Android

The native app handles Firebase Messaging registration after the user chooses a church or continues as Others. There is no separate in-app notification enable screen. Android itself controls notification permission; on eligible Android versions the app requests it automatically on first launch.

Test on a physical device:
- Fresh install and notification permission.
- User chooses a church, then receives a church notification.
- User continues as Others, then receives an Others-only notification.
- Foreground and background notification display.
- Tap notification and confirm it opens the correct content destination.
- Change church and verify the subscription audience changes.
- Token refresh and invalid-token cleanup.

### iOS website

iOS uses the responsive User website in Safari, not a native iOS app. Browser push is optional and uses the Web SDK/VAPID configuration above. Use the website's own notification opt-in flow and test it on supported Safari/iOS configurations. No APNs native app configuration is part of this release.

## 5. Send and review notifications

1. Sign in to Zion Admin as Main Admin.
2. Open Church content → Push notifications, or use Notify users on a published content item.
3. Confirm the audience: the selected church, Others, or All users (church and non-church devices).
4. Send. The saved request reports how many device tokens FCM accepted and how many failed.

Small Admins can request notifications only within their assigned church and need notification permission. Main Admin can approve or reject pending requests. Main Admin can send published-content notifications to the saved audience of that item.

An FCM accepted count means Firebase accepted the send request; it is not proof that a person opened or read the notification. A successful device test is still required.

## Targeting boundary

Push targeting currently uses device subscriptions and their saved audience (church ID or Others). It does not yet support targeting an individual named member or arbitrary ministry membership. That needs a deliberate member-device and group-membership model before being enabled.

Notification links route to supported User app destinations, including events, songs, encouragement, quizzes, verses, groups, videos and audiobooks where configured.
