# Google Sheets storage bridge setup

This bridge lets the Cloudflare Worker access the platform's dedicated Google Sheets data store. The website does not connect to Google Sheets directly.

## 1. Create the Apps Script project

1. Open the platform data store: https://docs.google.com/spreadsheets/d/1d8aS8q_PKKGdwpqUVxRF95avsP6YjK_79BHV9KHDnJc/edit
2. Open **Extensions → Apps Script**.
3. Replace the editor contents with the repository file google-sheets-bridge.gs:
   https://github.com/ziontechnyp/church-management-platform/blob/main/google-sheets-bridge.gs
4. Save the project.

## 2. Initialize the private secret

1. In the Apps Script editor, select initializeScriptProperties and click **Run** once.
2. Approve the requested Google Sheets authorization.
3. Open the execution log and copy the generated WORKER_SECRET to a private password manager temporarily.
4. Never paste this secret into GitHub, a spreadsheet cell, or a public message.

The function also stores the spreadsheet ID in Script Properties. The project uses these Script Properties:
- SPREADSHEET_ID
- WORKER_SECRET

## 3. Deploy the bridge

1. Choose **Deploy → New deployment**.
2. Select **Web app**.
3. Set **Execute as** to your account.
4. Set **Who has access** to **Anyone** (the endpoint is protected by the shared secret in every request).
5. Deploy and copy the Web App URL ending in /exec.

The initial D1-to-Sheets copy has been completed for 26 existing members and 1 existing event. Attendance sessions, attendance records and songs were empty in D1 at migration time. The original D1 data has not been deleted. Keep the Sheets feature flag disabled until the Apps Script bridge is deployed and its read/write tests pass.

## 4. Cloudflare configuration (after the bridge is deployed)

In the Cloudflare Worker church-management-platform-api, add:
- Variable SHEETS_API_URL = the deployed Apps Script /exec URL.
- Secret SHEETS_API_SECRET = the exact WORKER_SECRET from step 2.
- Keep the Sheets feature flag disabled until migration and read/write tests are complete.

The Cloudflare Worker remains responsible for authentication, role checks, church scoping and audit logs. The Apps Script bridge performs validated data-store operations.

## Data tabs

Members, Attendance_Sessions, Attendance_Records, Songs, Quotes, and Events.

## Important

The initial data copy is complete, but this is not yet a live Sheets connection. Apps Script has not been deployed, and Cloudflare has not yet received SHEETS_API_URL or SHEETS_API_SECRET. SHEETS_STORAGE_ENABLED remains OFF. Keep D1 intact as the rollback copy until the bridge works and the Sheets routes pass read/write tests. The separate user-facing PWA is at https://ziontechnyp.github.io/church-management-platform/user/ and uses the same Cloudflare API for published songs, quotes and events.
