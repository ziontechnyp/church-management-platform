# Firebase Cloud Messaging Setup

> **This guide is only for the optional GitHub Pages browser preview.** It uses Firebase Web SDK script tags, a VAPID key and a browser service worker. It does not configure push notifications for the Android or iOS store apps.
>
> For the native mobile app, follow [MOBILE_APP_SETUP.md](MOBILE_APP_SETUP.md): register Android and iOS apps in Firebase, add `google-services.json` and `GoogleService-Info.plist`, configure APNs, and set the Cloudflare Worker sender credentials. Do not use the Web App config or VAPID key as a replacement for native Firebase platform files.

# Firebase Cloud Messaging setup for Zion

The push-notification code is deployed, but real delivery stays unavailable until a Firebase project and its credentials are added to the Cloudflare Worker. Keep every service-account private key in Cloudflare Secrets only. Never add it to GitHub or share it in chat.

## 1. Create or select a Firebase project

1. Open https://console.firebase.google.com/ and create a Firebase project for Zion, or select the project you already use.
2. In Project settings → General, register a Web app. Copy its Firebase configuration values.
3. In Project settings → Cloud Messaging → Web Push certificates, generate a key pair and copy the public VAPID key.
4. In the Google Cloud project, ensure the Firebase Cloud Messaging API (V1) is enabled. For older projects, also ensure the Firebase Installations / FCM registration APIs required by the Web SDK are enabled.

## 2. Give the sender service account the minimum required role

1. In Firebase Project settings → Service accounts, open Google Cloud service-account management.
2. Create a dedicated service account for the Zion Worker.
3. In Google Cloud IAM, grant that service account **Firebase Cloud Messaging API Admin** (\`roles/firebasecloudmessaging.admin\`) on the target Firebase project. This role includes permission to send through the FCM API.
4. Generate a JSON key for that service account. Keep the JSON file private. Only its \`client_email\` and \`private_key\` values are needed by this Worker.

## 3. Add variables and secrets to Cloudflare

Open the Cloudflare Dashboard → Workers & Pages → \`church-management-platform-api\` → Settings → Variables and Secrets.

Add these as ordinary text variables (Firebase web configuration values are public client identifiers):

- \`FIREBASE_API_KEY\` — \`apiKey\` from the Firebase web-app config.
- \`FIREBASE_AUTH_DOMAIN\` — \`authDomain\` (optional for FCM, but safe to add).
- \`FIREBASE_PROJECT_ID\` — \`projectId\`.
- \`FIREBASE_STORAGE_BUCKET\` — \`storageBucket\` (optional).
- \`FIREBASE_MESSAGING_SENDER_ID\` — \`messagingSenderId\`.
- \`FIREBASE_APP_ID\` — \`appId\`.
- \`FIREBASE_VAPID_KEY\` — the public Web Push certificate key from Firebase.
- \`FCM_PROJECT_ID\` — the same Firebase project ID.
- \`FCM_CLIENT_EMAIL\` — \`client_email\` from the dedicated service-account JSON.

Add this as a **Secret** (not an ordinary variable):

- \`FCM_PRIVATE_KEY\` — the complete \`private_key\` value from the service-account JSON, including the BEGIN/END lines. Preserve its line breaks.

Save the Worker settings. Do not paste the private key into GitHub, the app, or this chat.

## 4. Enable notifications on a device

1. Open https://ziontechnyp.github.io/church-management-platform/user/
2. Select the church whose announcements you want to receive.
3. Press **Enable notifications** and allow browser notifications.
4. Repeat on each device/browser that should receive notifications.

A device is subscribed to the church selected when it enabled notifications. Changing the church in the user app moves that browser's subscription to the newly selected church.

## 5. Send a test

1. Sign in to Zion Admin as Main Admin.
2. Open Church content → Push notifications.
3. Choose the church, enter a short title and message, and choose the destination screen.
4. Optionally choose a published event, song or encouragement item to open directly.
5. Send. The saved record reports how many devices FCM accepted and whether any failed.

Small Admins submit notification requests for Main Admin approval. Approving a request sends it through FCM.

## Current targeting boundary

The current user app is a public church-content app with a church selector, not a member sign-in. Push targeting is therefore to devices that opted in for a selected church (or all subscribed church devices for Main Admin). It cannot yet reliably target a named member or a ministry/group membership. That requires member authentication and linking each device subscription to a member or group membership first.

The current deep-link destinations are Church home, Events, Songs and Encouragement. A specific published item can be selected for one church; an all-church send opens the chosen section in each device's own church.
