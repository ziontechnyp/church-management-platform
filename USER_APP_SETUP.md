# Zion User App

The user app is a separate, installable PWA at:

`https://ziontechnyp.github.io/church-management-platform/user/`

It is part of the same Pages deployment as the Admin app but is a separate user-facing route. Both apps use the same Cloudflare Worker API; the Admin app authenticates administrators, while the user app reads only published public content.

## Shared architecture

- Admin UI: GitHub Pages `/church-management-platform/`
- User PWA: GitHub Pages `/church-management-platform/user/`
- API: `https://church-management-platform-api.zion-church-admin.workers.dev`
- Operational data: Google Sheets after the Apps Script bridge is deployed and enabled
- Authentication, church directory, permissions, transfers, approvals and audit: Cloudflare D1 + Worker

## User app features currently implemented

- Loads active churches from `GET /api/public/churches`
- Lets a user choose their church
- Reads published songs, quotes and events from `GET /api/public/content?type=songs|quotes|events&church_id=...`
- Searches content and provides song audio/video links
- Installable PWA shell with basic offline caching
- Never exposes member records or attendance through anonymous endpoints

## Public API

`GET /api/public/churches`

Returns only active church IDs, display names, short codes, city, state and country.

`GET /api/public/content?type=songs&church_id=<id>&q=<search>&limit=50`

Supported types: `songs`, `quotes`, `events`. Only records with status `PUBLISHED` are returned. The endpoint deliberately omits private member/attendance information and admin-only metadata.

## Member sign-in and private features

Do not expose members or attendance through public endpoints. Member account sign-in, member profile, personal attendance, giving/finance, prayer requests and notifications need a dedicated member identity and church-membership verification flow before implementation. Reuse the Worker as the single API and enforce church_id ownership on every authenticated request.

## Deploy

Changes to the `docs/` folder publish through the repository's existing GitHub Pages workflow. Open the user app URL above after the Actions run succeeds.

## Current data readiness

The existing D1 member and event records have been copied into the new Google Sheets tabs with their original identifiers. D1 remains intact for rollback. Songs currently have no migrated records, and the existing event remains in DRAFT status, so it will not show publicly until an administrator publishes it. Quotes are stored in the Sheets data store, which becomes available to the public API after the Apps Script bridge is deployed and the Worker Sheets feature flag is enabled.
