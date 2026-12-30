# Church Management Platform — Phase 1
Main Admin dashboard and Church Management, hosted on GitHub Pages with a Cloudflare Worker API and D1 database.

## Current deployment
- D1 database: church-management-platform (APAC)
- D1 ID: 83044272-9809-4636-b8c8-a45c093d216b
- Do not store member, attendance, finance or permission data in public Google Sheets.
- Do not put secrets in this repository.

## Next deployment steps
1. Confirm the D1 migration is applied.
2. Deploy the Worker with D1 binding DB and configure a private BOOTSTRAP_TOKEN secret.
3. Set docs/js/config.js to the deployed Worker URL.
4. Enable GitHub Pages using Actions (Settings → Pages → Source: GitHub Actions).
5. Bootstrap the first Main Admin with POST /api/setup using the private bootstrap token.
6. Test /api/health, login, dashboard and church CRUD before using real data.

This repository is the Phase 1 baseline. Do not add Phase 2 modules until Phase 1 tests pass.
