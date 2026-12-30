# Zion Multi-Church Management Platform — Phase 1

A first working foundation for the Zion multi-church admin platform.

## Current Phase 1 scope
- Main Admin sign-in and one-time first-admin setup
- Main Admin dashboard with church totals and recent audit activity
- Church directory: create, search, edit, activate and deactivate
- Cloudflare Worker API with D1 database binding
- Password hashing (PBKDF2-SHA-256), hashed opaque sessions and server-side role checks
- Audit log entries for administrator and church changes
- GitHub Pages deployment workflow

This is a staging foundation, not yet approved for real member or financial records. Login throttling, password reset, stronger session/device management, security review and automated integration tests are still required before production use.

## Connected infrastructure
- GitHub repository: https://github.com/ziontechnyp/church-management-platform
- Cloudflare Worker: https://church-management-platform-api.zion-church-admin.workers.dev
- Worker health endpoint: https://church-management-platform-api.zion-church-admin.workers.dev/api/health
- D1 database: `church-management-platform`
- D1 database ID: `83044272-9809-4636-b8c8-a45c093d216b`

## One-time setup checklist
1. In GitHub, open **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions**.
2. In Cloudflare, open **Workers & Pages → church-management-platform-api → Settings → Variables and Secrets**.
3. Add `BOOTSTRAP_TOKEN` as an encrypted secret. Use a long random value and keep it private.
4. Confirm the Worker has D1 binding `DB` pointing to the database above and variable `ALLOWED_ORIGIN=https://ziontechnyp.github.io`.
5. Confirm D1 has the four Phase 1 tables from `worker/migrations/0001_phase1.sql`.
6. Open the GitHub Pages site at `https://ziontechnyp.github.io/church-management-platform/`.
7. Choose **First-time setup**, enter the bootstrap token, your name, admin email and a unique password of at least 12 characters.
8. After the first Main Admin is created, delete the `BOOTSTRAP_TOKEN` secret from Cloudflare.
9. Sign in and test creating, editing and deactivating a test church before using real records.

## Deployment notes
- GitHub Pages deploys the static site from the `docs/` directory using `.github/workflows/pages.yml`.
- The Worker configuration is in the root `wrangler.toml`.
- The browser API URL is configured in `docs/js/config.js`.
- The D1 schema migration is `worker/migrations/0001_phase1.sql`.

## Security rules
- Never commit API tokens, bootstrap tokens, passwords, real member data, attendance data or financial data.
- Do not put sensitive records in public Google Sheets.
- Do not add Phase 2 modules until Phase 1 is tested and the production security checklist is completed.
