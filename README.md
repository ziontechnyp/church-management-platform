# Zion Church — Multi-Church Management Platform

Zion is a shared church platform with a protected Admin workspace, a public User experience, and one Cloudflare Worker API backed by D1.

## Required client architecture

- **Android:** User and Admin experiences in one fully native Kotlin + Jetpack Compose application. Android Admin must not be a website or WebView wrapper.
- **iOS:** website-only access. iPhone and iPad users open the responsive User and Admin websites in Safari. No native iOS app is part of this architecture.
- **Shared data:** Android User, Android Admin and the iOS websites use the same API, database, church records, content, event records, notification system and server-side permission checks.

## Live entry points

- Admin website: https://ziontechnyp.github.io/church-management-platform/
- User website (also the iOS web experience): https://ziontechnyp.github.io/church-management-platform/user/
- API health endpoint: https://church-management-platform-api.zion-church-admin.workers.dev/api/health
- Cloudflare Worker: https://church-management-platform-api.zion-church-admin.workers.dev

## Repositories

- Web/Admin/backend: https://github.com/ziontechnyp/church-management-platform
- Native Android: https://github.com/ziontechnyp/zion-church-native-android

The native Android repository contains the Kotlin/Compose app. Do not use the legacy Capacitor files or the android folder in this web repository as the Android deliverable.

## Platform capabilities

The backend and Admin website contain multi-church administration, Main Admin and Small Admin roles, church/member records, role-scoped attendance, events and content management, prayer-request review, finance transactions and event balances, notifications, approval flows, donation settings, audit records and the related public User APIs.

The native Android application contains User and Admin Compose screens and uses separate member/Admin sessions. The iOS experience remains the website.

## Infrastructure

- D1 database: church-management-platform
- D1 database ID: 83044272-9809-4636-b8c8-a45c093d216b
- Worker settings and bindings are managed in Cloudflare.
- Web pages deploy from docs/ using .github/workflows/pages.yml.
- Worker source is worker/index.js.
- Browser API base URL is docs/js/config.js.

## Security and release

- Keep passwords, service-account private keys, signing keys and API tokens out of source control.
- Admin permissions are checked by the Worker. Client-side hiding of Admin screens is not a security boundary.
- Notification delivery must be tested on real registered devices; a Firebase accepted count does not prove that a person received or opened a notification.
- Finance entries linked to events must respect the server-side event-end rule for expenses.
- Do not publish a production release until physical-device testing, role/permission testing, privacy and data-safety review, backup/recovery review, payment reconciliation and the Android signing/Play Console steps are complete.

See MOBILE_APP_SETUP.md for Android/iOS architecture and production acceptance criteria. See FCM_SETUP.md for notification setup and the device-test procedure.
