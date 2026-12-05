# Full-section UI/UX and workflow audit

## Verified dates still appear blocked

- [x] Identify the batch-wide check: confirming one date does not confirm other dates/cards, and the old message did not identify the remaining dates.
- [x] Show remaining workers/dates with direct card selection, distinguish verified rows from pending warnings and retain source evidence and all generation safeguards.
- [x] Twenty-two regressions pass; controlled 1206px/390px review confirms verified rows clear, remaining-card navigation works, edits reset confirmation and all verified dates allow the next step; preview build OK. These checks do not verify production saves.
- [ ] Verify the owner's real signed-in review → saved claim. Blocker: self-hosted authentication has no authorized sandbox session.

## Published PDF reader loading failure

- [x] Confirm the reported es module is pdf-lib and currently returns JavaScript with HTTP 200; this error happens before OCR, not at Gemini.
- [x] Add one bounded same-origin file-reader retry for PDF splitting/display and explicit manual refresh guidance without automatic reloads, business-request retries or settings changes.
- [x] Sixteen focused tests pass; simulated failed-module recovery opens the original five-page PDF with one fresh request. Actual split/render checks preserve five PNG previews; 1206px/390px refresh guidance retains file selection and does not overflow. Read Upload, recovery, IPA, chat attachments, native media/legacy card viewers and PWA paths; shared browser PDF readers retry while native viewers do not import this module. No database/background renderer uses this chunk.
- [ ] Verify signed-in published upload. Blocker: no authorized external-account browser session; latest changes require publication.

## Complete time-card preview and easier review

- [x] Reproduce missing handwriting in the supplied five-page PDF: PDF.js omitted JBIG2 layers without its decoder.
- [x] Supply bundled scan decoders, render lossless full-layer previews and add zoom/fit/expand controls; apply the same fix to original IPA display.
- [x] All five original pages and actual split-page PNG previews render complete handwriting without decoder warnings; 1206px/390px review zoom, scroll, expand, fit and close pass without overflow. Focused claim regressions pass. Native PDF viewers and direct file downloads retain originals; OCR sends the original PDF, and no database renderer is involved.
- [ ] Verify real signed-in upload through saved claim/download. Blocker: external-account browser session is unavailable; no production writes or OCR settings changed.

## November time-card year correction

- [x] Saved R2 jobs confirm PC-121 alone was read as November 2020 while the other four cards were November 2026; filename/batch-supported year-only reconciliation now precedes monthly source keys and stable ids, while genuine calendar-month differences remain blocked.
- [x] Added one original-card year confirmation before generation and an explicit preprinted-20 plus handwritten-year instruction; 75 focused regressions pass in isolated suites, TypeScript is clean, and controlled 1280px/390px checks show five November 2026 cards, blocked generation before confirmation and successful continuation afterward with no errors or overflow.
- [ ] Verify a fresh signed-in PDF upload and monthly R2 copy with the owner's account. Blocker: this self-hosted external Auth has no sandbox session; stored-job evidence and controlled UI do not verify a new production upload.

## Timecard upload opens idle

- [x] Remove automatic saved-job recovery on page entry; keep saved scans available through an explicit Resume previous scan control and prevent duplicate concurrent read actions.
- [x] Controlled actual-page checks at 1206px/390px confirm four saved jobs do not start reading, a new PDF can be selected, Read runs only on click, and explicit recovery failures remain retryable; no browser errors. Fourteen recovery/reference/hour regressions pass and preview build is clean.
- [ ] Verify the same flow with the owner's signed-in account and real PDF. Blocker: external authentication cannot mint an authorized sandbox session; controlled browser checks do not verify production uploads or OCR.

## Separate Chat Brain from internal AI Brain

- [x] Removed the Live Chat AI Brain control and legacy engine selection; Live Chat uses only the configured chat provider chain.
- [x] Removed every Chat Brain helper, fallback and second-opinion path from internal AI Brain requests, drafts, reviews and Settings; AI Brain works alone and Chat Brain remains chat-only.
- [x] Twenty-nine focused Brain-separation and claim/salary-review regressions pass; the latest preview build is clean.
- [ ] Verify real signed-in Settings and Live Chat delivery. Blocker: no authorized external-account browser session is available.
- [x] Restore a working AI Brain connection. Owner saved a new key in Settings; direct probe of api.bsmengg.com with the stored integration key returned HTTP 200 (model gpt-6-luna). Chat Brain unchanged and separate at api2.bsmengg.com (HTTP 200, gemini-4-hydrogen).

## Lock OCR to Gemini and OpenAI

- [x] Removed OCR Add API, hid non-official OCR rows, and rejected new/non-official OCR integrations server-side.
- [x] Restricted every OCR resolver to direct Gemini/OpenAI while preserving separate internal AI Brain advisory editing; focused regressions pass and preview build is clean. Signed-in Settings interaction remains unverified.

## Simplify Timecard OCR providers

- [x] Remove 9Router/AI Brain from Timecard OCR only; keep other OCR and chatbot integrations unchanged.
- [x] Make Gemini the full-card reader, restrict OpenAI to flagged cells, and retain deterministic checks plus final human confirmation.
- [x] Focused provider/dispatch/review and legacy OCR regressions pass; latest preview build is clean. Real signed-in upload→claim→Excel remains unverified.

## Authorized OCR model fallback

- [x] Confirm enabled direct-provider keys and available model IDs without changing Settings or AI Brain configuration.
- [x] Added bounded same-provider fallback (Gemini 3.8 Flash / OpenAI 6.1 Sol), actual-model diagnostics and unchanged review safeguards; rejected keys/billing/quotas do not retry models.
- [x] Real OpenAI fallback correctly read source checkout/OT (200, 7s); model-list reads 200. Gemini source and tiny main/fallback calls returned 402 / RESOURCE_EXHAUSTED. Settings and old records unchanged.
- [ ] Verify successful Gemini fallback inference. Blocker: Google requests currently return 402 / RESOURCE_EXHAUSTED; owner must check billing, budget and quota.
- [ ] Verify signed-in upload→saved claim→Excel. Blocker: external Auth has no authorized sandbox session; direct probes and tests are not this flow.

## Pre-review OCR accuracy hardening

- [x] Compared all four stored sources and re-read them through real enabled providers: all 90 date/time/GW/OT rows match prior source-checked output (120+47, 240+90, 240+90, 120+47); no existing files/results changed.
- [x] Hardened independent evidence, written-hour checks, unsupported third answers and missing corroboration; preserved date warnings and explicit source confirmation before generation, including mobile; edits reset confirmation.
- [x] 127 focused tests passed before the final confidence-score refinement; controlled 1206px/390px review tests pass and preview build OK. Real reader probes confirmed AI Brain/Gemini timeout retries, three Rakibul Sunday OT concerns and score-only Zahid warnings; differing high scores no longer count as conflicting source cells.
- [ ] Verify real signed-in upload→review→saved claim→Excel. Blocker: external Auth cannot supply an authorized sandbox session; direct real-provider four-card reading and controlled UI are not this flow.

## OCR provider failure reporting

- [x] Preserve typed provider/model failure diagnostics for unread-page review; log safe fallback failures without changing providers, model selection or claim math.
- [x] 50 provider/job/consensus/recovery tests pass; preview build OK. Controlled actual review at 1206px/390px displays named fourth-page failure with Gemini model/timeout and retry state without browser errors.
- [x] Rule checked: AI failures must be diagnosable without secrets or silent lost cards. Read provider/router/Gemini/OpenAI catches, direct and job OCR GET/POST, job sanitization, browser polling, fresh/final/reopen pipeline, Upload/Review warnings and retired time-cards redirect. Typed terminal errors now survive all user-facing paths; best-effort provider failures log safe diagnostics and uncertain cells remain flagged. No OCR database function is used; settings, models, arithmetic and existing completed records unchanged.
- [ ] Confirm the cause of historical generic failures. Blocker: their saved jobs contain no provider cause and published/preview logs for the last hour returned no OCR entries; cannot infer a model failure from those records.

## Four-card partial OCR recovery

- [x] Correct retries that reused terminal failed jobs; retain unread-page errors and offer recovery alongside successful review cards without replacing edits.
- [x] 17 focused tests pass for page retention, terminal-failure retries and non-replay recovery; preview diagnostics report build OK.
- [x] Read back the four December 5 source PDFs and completed OCR jobs from R2 without reupload or inference: Rakibul, Zahid, Rosul and Farazi Emon (PC-222); the fourth job finished at 03:41:37 UTC after the other three. Its scan shows days 1–15 crossed out and 16–31 populated, matching 15 returned working dates.
- [x] Controlled actual Review + UnreadPages rendering at 1206px and 390px shows three successful cards, the named fourth-page failure, and a disabled recovery button while retrying; no browser errors. 17 regression tests pass; preview build OK.
- [x] Rule audit: every uploaded page must return a review card or a named failure. Read fresh-upload/final-retry and reopen-recovery pipeline, Upload/Review/Claim/Export route rendering, authenticated OCR GET/POST, R2 job creation/completion and reference/polling recovery. All retain errors or return explicit failed status; no database OCR function exists on these paths. No settled records, providers or permissions changed.
- [ ] Verify the owner's signed-in review receives the fourth result. Blocker: no authorized external-app browser session; R2 confirms completion but not delivery to that browser.

## Remove Mapbox

- [x] Remove Mapbox from map controls, tile loading, server geocoding and token access; preserve Google/OSM and normalize retired browser choices.
- [x] Delete the unused project token; 14 focused tests pass and preview build is clean. Both actual map components render OSM tiles at 1206/390px, migrate retired browser choices and make no Mapbox requests in isolated browser checks. Read attendance maps, live driver maps/replay, check-in auto-assignment and chosen-site API; database/settings/settled records unchanged. Signed-in and deployed VPS checks remain outside this isolated verification.

## Inline claim-sheet preview

- [x] Show the exact generated template automatically in Claim sheet step 3, retaining existing workbook calculations and download behavior.
- [x] Remove the unavailable PDF-preview placeholder and verify the populated inline preview on desktop and mobile.
- [x] Render DATE/WEEKDAY/CHOOSE headers correctly instead of false formula errors; 35 focused tests pass, controlled desktop/mobile preview and Excel download succeed without browser errors or page overflow, and preview build is clean.
- [ ] Verify the real signed-in saved-card flow. Blocker: external authentication cannot mint an authorized sandbox session; controlled browser data was used.

## AI Brain test recovery

- [x] Add explicit manual retry and visible failure diagnostics without changing provider credentials, order or timeouts.
- [x] Nine focused tests pass; controlled desktop/mobile Settings timeout → retry → success checks pass without page errors or overflow, and preview build is clean.
- [ ] Verify real signed-in Settings provider test. Blocker: external authentication cannot mint an authorized sandbox session; controlled UI checks do not verify the live provider.

## OCR disconnect recovery and latency

- [x] Run independent targeted checks in groups of three after router/Gemini; preserve models, row order, review flags and hours, and pause later groups on denial/quota responses.
- [x] Store only owner-scoped 24-hour job/source references in sessionStorage; bounded read-only status recovery tolerates temporary failures and reopening the same tab restores OCR cards for human review without another upload or paid read. Conditional R2 create/ETag claims prevent duplicate execution; ambiguous running jobs are never replayed.
- [ ] Connect durable execution for jobs that must finish after the browser closes. Blocker: owner declined the Inngest connection; no durable service was added and browser-independent completion cannot be promised.
- [x] 86 focused tests pass, including 37 existing review/template regressions. Real R2 concurrent-start test executed the actual OCR once, recovered completed output and denied another owner; temporary source/job deleted with 404 verification. Controlled browser status failures + reload restore 8+4 hours and uncertainty with one POST and no page errors.
- [ ] Verify real signed-in disconnect/reload and published execution. Blocker: external Auth cannot mint an authorized sandbox session; publication and an approved durable runner are still needed for fully unattended completion.

## Activate three-stage time-card OCR

- [x] Route all time-card reads through 9Router → mandatory Gemini → flagged-only OpenAI using enabled Settings credentials; preserve background jobs, review rows and Excel.
- [x] 42 focused tests pass; real PNG/PDF router+Gemini extraction, targeted OpenAI correction and active scans-R2 → consensus → main-R2 result read-back/owner-denial pass. Temporary fixtures removed and absence verified; no worker files touched.
- [ ] Verify signed-in real upload and published Worker execution. Blocker: external Auth cannot mint an authorized sandbox session; updated code must be published for production.

## OCR Settings model correction

- [x] Update saved OCR Gemini/OpenAI models to gemini-4-carbon / gpt-6.2-sol and category-specific presets; exact database read-back confirms models, unchanged toggles/order, and official model availability GETs return HTTP 200. Keys and chatbot settings are untouched.
- [ ] Verify signed-in Settings display and real OCR inference. Blocker: external Auth cannot mint an authorized sandbox session; model availability does not establish successful document reading or activate consensus.

## Automatic claim and salary advisory review

- [x] Automatically recheck visible Claim Summary/Combined Claim and saved Salary Sheet records; show concerns separately without changing downloads, formulas or data. Debounced identity-scoped requests cover every visible worker in bounded batches; failed/incomplete reviews never claim verification.
- [x] 54 focused tests pass, including existing template/workbook and saved-pay regressions. Controlled desktop/mobile UI verifies automatic requests, unchanged-input reuse, changed salary scope and explicit failure states. Real upstream returned HTTP 200 and flagged missing payroll in a fictional fixture.
- [ ] Verify real signed-in Claim Summary and Salary Sheet → AI results → Excel download. Blocker: the external authentication service cannot mint an authorized sandbox session; actual route redirects to /auth. Controlled UI and provider tests are not real-account verification.

## Chatbot connection and response speed

- [x] All four real chatbot providers returned HTTP 200/OK: Gemini 14–15s, Groq 0.4s, OpenRouter 1s; no keys exposed or settings changed.
- [x] Shared cancellable staggered selection bypasses slow providers in replies and training; later rounds retain tool results/prefer their winner and independent caller-authorized reads run in parallel. Real engine OK reply took 2.8s; 20 focused tests pass and preview build is clean.
- [ ] Verify real signed-in chatbot message → saved reply → reload. Blocker: external authentication cannot supply an authorized sandbox session; actual provider/engine requests and signed-out access checks are verified, not an authenticated UI flow. See docs/CHATBOT-SPEED-CHECK.md.

## AI Brain in the chatbot

- [x] Verify the AI Brain endpoint can drive the assistant: explicit `stream: false` returns JSON, the supplied tool list produced a real `count_rows` tool call, and the tool result round trip returned a final answer. Recorded in docs/HR_BRAIN.md.
- [x] Wire AI Brain into the chatbot as an admin-only optional toggle (owner's choice: optional extra, default chain unchanged). Live chat send accepts `engine: "hr-brain"` for admins; `runAssistant` calls the AI Brain upstream with the same tools. Recorded in docs/HR_BRAIN.md.
- [ ] Open the AI Brain toggle to non-admin staff. Blocker: waiting for the owner's answer on who may use AI Brain (paid endpoint per message).

## Reusable AI Brain

- [x] Reproduce Worker Illegal invocation caused by bound fetch; detach upstream fetch, verify real provider HTTP 200 in workerd, pass 14 tests and inspect sibling network paths without changing their settings/data.

- [x] Add authenticated admin-only AI Brain forwarding with JSON/SSE, validated options and server-only credentials.
- [x] Add reusable browser helper and Settings connection test; leave existing HR AI flows unchanged.
- [x] 13 tests verify forwarding rules, stream passthrough and access denial; direct provider Say OK returned HTTP 200 and OK.
- [ ] Verify the Settings button with a real signed-in admin. Blocker: no authorized app session is available.

## Dormitory rent billing

- [x] Add dormitory/month invoice creation, unpaid-invoice edits/void, PDF/Excel, payment history and overdue balances with verified writes.
- [x] Add fixed admin-only database setup and company-scoped billing permissions; nine focused tests pass, isolated PostgreSQL checks verify idempotency/payment limits/company denial, and controlled desktop/mobile invoice → payment → reload/PDF/Excel checks pass; preview build clean.
- [ ] Enable billing and verify real authenticated invoice → payment → reload. Blocker: no authorized external-account session; administrator must use Rent & Payments → Enable billing once. Controlled checks do not verify production writes. Existing unrelated phase1-data test expects an outdated assets dependency list and fails; it was not changed in this request.

## MOM Compliance permit register

- [x] Add current Work Permit register, company/status/search filters, pagination, edit, profile/document actions and filtered exports; repair stale compliance data after store hydration/updates.
- [x] Add existing-worker Excel bulk updates with identity matching, date validation and confirmed caller-authorized writes; preserve unsupplied data and reject unknown/conflicting identities.
- [x] Thirteen focused tests pass; controlled populated desktop/mobile UI verifies company filtering, edit/read-back, Excel preview with rejected unknown worker, valid-row import and downloaded export; preview build clean.
- [ ] Verify real account permit edit/import and saved-data read-back. Blocker: external account has no authorized session; controlled UI checks do not verify production writes or a MOM connection.

## Onboard & Issuence

- [x] Add six isolated interactive sample records with stage updates, company/stage filters, reset and a separate Live records switch; never create real workers or upload files in demo mode.
- [x] Add separate workforce section with IPA registration, Excel/CSV worksheet and positional column mapping, company/stage filters and booking/issuance controls.
- [x] Keep one employee ID and IPA reference throughout; block worker-roster availability until onboarding completes, preserve actual permit data and validate tracking server-side.
- [x] Run 26 focused regression tests; preview build clean and live signed-out access redirects to sign-in without page errors.
- [ ] Verify real signed-in IPA registration, Excel import, status save and read-back. Blocker: no authorized external-account session is available; no production test workers were created.

## Pluto branch prefixes

- [x] Keep Pluto Pte 01 linked to P and add Pluto Pte 02 linked to PC under the existing Pluto company; no employee rows or other branches changed.
- [x] Both branches read back correctly; twelve prefix/company tests pass and preview build is clean. Real signed-in worker creation remains unverified without an authorized account session.

## Permission verification recovery

- [x] Retry transient role-read failures without bypassing permissions; show recoverable errors instead of a blank page or unassigned-user view, with SDK retries disabled to keep attempts bounded.
- [x] Twelve permission/access tests pass; controlled browser failure shows Try again and a successful retry opens Settings without page errors; preview build clean.
- [ ] Verify real account permission recovery. Blocker: no authorized external-account browser session is available.

## Unified storage settings

- [x] Merge Storage, Media and Archive & Clean into one Storage & Media page, with file browsing first; preserve existing admin restrictions and all file actions without deleting files.
- [x] Preview build is clean; 19 media/archive safety tests pass; live Settings redirects to sign-in without page errors.
- [ ] Verify combined-page layout with real account access. Blocker: no authorized external-account browser session.

## Media file management

- [x] Rename the Media folder label to Particulars; delete the exact five screenshot PDFs, verify absence, clear exact employee references and confirm both claim-template objects unchanged.
- [x] Add admin-only bucket-specific upload/delete, preserve claim templates and storage placement, and verify writes before success; seven focused tests pass, unauthenticated GET/POST/DELETE return 401.
- [x] Add all-file browsing, image/PDF/Excel previews, downloads and delete confirmation; controlled upload/CSV preview/cancel/delete and mobile layout pass without page errors; preview build clean.
- [ ] Verify real signed-in upload, preview and deletion. Blocker: external account has no authorized browser session.

## Claim workflow filter bar

- [x] Add one filter bar (claim month, search, company, payroll status) above the three steps; search matches worker name, P-File, project, site or client and narrows the rows inside each company.
- [x] Filters drive the Excel too: combined and salary downloads contain only the filtered rows, and the file name names the selected company. Seven focused filter tests pass; project typecheck is clean.
- [ ] Verify signed-in filter interaction and browser downloads. Blocker: external account has no authorized session; live route redirects to /auth.

## Three-stage claim and salary workflow

- [x] Show company claim summaries, an all-company combined claim sheet, then a salary sheet; remove billing and AP/AR steps.
- [x] Six aggregation/workbook/payroll tests pass; combined Excel recalculates 51 formulas with zero errors, preserving claim templates and saved payroll.
- [ ] Verify signed-in workflow and browser downloads. Blocker: external account has no authorized session; live route redirects to /auth without runtime errors.
- [x] Owner confirmed Salary Sheet uses saved payroll, not recalculated claim-hour pay.
- [x] Show BSM Group followed by every registered company, including companies with no claims; preserve claim-only downloads and salary calculations.

## Dashboard chart placement and compliance overview

- [x] Move all charts and overview sections below operational items; add CSOC, confirmed Work Permit, passport and IPA issuance counts using existing records.
- [x] Seven focused count tests pass; controlled populated desktop/mobile chart rendering has no overflow or page errors and the preview build is clean.
- [ ] Verify real signed-in dashboard counts. Blocker: no authorized external-account browser session is available; the live dashboard redirects to sign-in.

## Dashboard company overview

- [x] Replace the welcome strip with BSM Group and automatically listed company cards sharing scoped issuance, confirmed expiry and recorded annual-wage metrics.
- [x] Connect group/company details; nine focused tests pass, controlled populated desktop/mobile cards and group/company link destinations verified without overflow or browser errors; preview build is clean.
- [ ] Verify real signed-in dashboard and company detail read-back. Blocker: no authorized external-account browser session is available.

## IPA side-by-side verification and duplicate warnings

- [x] Show original IPA pages beside extracted particulars and the editable form; require review confirmation and preserve missing/additional readings without invented confidence.
- [x] Check FIN, passport and P-File against fresh paginated caller-visible employee records before saving; require explicit identity-match acknowledgement and retain the existing unique P-File rule.
- [x] Validate isolated desktop/mobile image and two-page PDF rendering, page navigation and review confirmation with no overflow or page errors; focused matching/mapping/read-failure tests pass.
- [ ] Verify real signed-in IPA upload, source access, duplicate acknowledgement and employee save/read-back. Blocker: no authorized external-account browser session is available.

## Worker punch and returning-session reliability

- [x] Fix stale portal punch state, safe repeated punches, confirmed attendance read-back and auth refresh callback locking; 265 regression tests pass, signed-out portal redirects to /auth and attendance GET/POST return 401 with no browser page errors.
- [ ] Verify a real worker session through check-in, browser restart, checkout and read-back. Blocker: external account service has no authorized test browser session.

## Workforce section review — 18 November 2026

- [x] Review all eight Workforce menu sections, trace their connected actions and identify current defects without changing business records or application behaviour; recorded prioritized findings in docs/WORKFORCE-SECTIONS-REVIEW-2026-11-18.md.
- [x] Run existing regression tests and check live route access: 272 tests passed; all eight routes redirected to sign-in with no browser page errors. Authenticated save/OCR/download checks remain explicitly unverified; no authorized external-account browser session is available.

## Updated Antigravity Android handoff

- [x] Replace the old Android prompt with current worker login, blue–sky UI, attendance/leave/payslip/profile flows, secure WebView requirements and APK/AAB deliverables; distinguish unavailable push/offline-event features and outdated API examples.
- [x] Validate documentation against current source and provide a downloadable copy without modifying application behaviour; 14-section handoff checks passed and preview build is clean.

## Worker attendance submission error

- [x] Investigate the reported pre-handler 502: current direct requests reach the handler; daemon logs contain no underlying transform error.
- [x] Remove the absent event-table/proof-column dependency from direct portal punches only; retain QR/offline safeguards and existing authorization.
- [x] Verify 22 focused punch/data regressions; running endpoint reaches authentication rather than a pre-handler 502.
- [x] Trace captured 502s to gateway HTML, not a logged transform failure; handle non-JSON/malformed/error responses as unconfirmed saves without replaying attendance writes.
- [ ] Verify real signed-in worker check-in/check-out and UI read-back. Blocker: no authorized external-account browser session is available.

## User account lists

- [x] Make worker Username edits authoritative over alias-email fields, require account/profile read-back and show the saved login ID; 12 focused tests pass, preview build is clean and unauthenticated updates return 401. Real worker sign-in remains blocked by unavailable external account session below.

- [x] Shorten worker login IDs to names with collision suffixes, generate exactly 8-character passwords, and convert old generated IDs when admin sets a new password; focused tests cover length, names, collisions and old-ID conversion. Real external-account read-back remains blocked below.

- [x] Replace confusing pending badges with per-worker Create login & password controls; controlled desktop/mobile checks verified creation action and private credential dialog, with 17 tests passing. Real external-account login remains blocked below.

- [x] Show existing workers without logins, add admin-controlled account backfill and name-based login identifiers, and auto-create accounts after confirmed worker saves. Passwords are unique, not shared defaults.
- [x] Verify account retry/link rules, existing-account preservation, login identifiers and desktop/mobile controls with 17 passing tests and a controlled populated browser check; unauthenticated provisioning returns 401.
- [ ] Verify real signed-in account creation and worker login. Blocker: external account service has no authorized browser session; existing worker backfill awaits the admin's Create missing logins action.

- [x] Separate Admin & Staff, Worker App and Unassigned account tabs; preserve existing login and permissions.
- [x] Verify controlled populated tab separation, Employee creation default and desktop/mobile layout; 11 grouping/access tests pass and preview build is clean. Real signed-in account creation/login remains unverified because no authorized external account session is available.

## Navy brand colour

- [x] Replace the pink/rose accent with deep navy across buttons, links, sidebar overlay, charts and dashboard cards; keep semantic status colours (green present/available, red absent, amber leave).
- [x] Verify the isolated dashboard at 1206 and 390px: navy button and card inks measured, no overflow, no page errors, populated pie/bar/area charts intact.

## Colourful full dashboard

- [x] Apply the new SmartHR-inspired dashboard: saturated metric cards, subtle layered overlays, colour-coded operational panels and richer charts; preserve records and calculations.
- [x] Verify isolated populated bar/area/donut charts and empty states at desktop/mobile sizes, with no overflow or page errors; 12 data regression checks pass and preview build is clean. Real signed-in account data remains unverified because no external session is available.

## Zenova dashboard presentation

- [x] Match the newly supplied screenshot colours across sidebar, header and all pages; remove dark sidebar and dashboard-only pink overrides, preserving layouts and business logic.
- [x] Verify the isolated real sidebar is white, collapse/reopen works, and desktop/mobile layouts have no overflow or page errors; 12 data-loading tests pass and preview build is clean. Live account read-back remains unavailable without an authorized session.

- [x] Apply the selected light dashboard reference with compact coloured metrics, pending approvals and prominent charts; preserve all data and navigation.
- [x] Check isolated desktop/mobile layout (1280, 1206 and 390px), with no overflow or page errors; 12 data-loading tests pass and preview build is clean. Real signed-in dashboard remains unverified: no external account session is available.

## Workforce deep audit

- [x] Audit worker create/edit/remove/import, IPA autofill, documents/downloads and shared employee data; record findings in docs/WORKFORCE-AUDIT.md.
- [x] Fix confirmed save/company/partial-import/skill-field/filter/download defects with focused tests; preserve schema and permissions, without production writes.
- [x] Verify controlled populated tab edits, PDF/ZIP downloads, cancellation and failed/successful removal; 240 tests pass.
- [ ] Verify real signed-in IPA → worker/documents → cross-section read-back, import project links and iOS downloads. Blocker: no authorized external account browser session or controlled real test batch/device is available.

## ClaimSheet Generator only: batch reliability and UX

- [x] Add per-card CSV download for original readings, verified revisions, pending corrections and validation result/time; controlled browser download verified 30 CSV rows and exact original/corrected hours and UTC timestamps; 235 tests passed. Live account checks remain blocked below.

- [x] Ensure revalidated corrections reach Excel: 30-card saved-workbook read-back passed; original OCR and timestamped revision history survive entry mapping, manual values survive retry, and controlled desktop/mobile edit/revalidate/reopen checks passed with 232 regression tests. Live account read-back remains blocked below.

- [x] Add in-card manual correction/revalidation and shared filters for errors, retries and uncertain readings; controlled desktop/mobile tests cover edits, invalid dates, rechecking and fresh approval. Live account/OCR checks remain blocked below.

- [x] Add per-card OCR results, validation/retry status and explicit uncertainty confirmation; verify with controlled cards. Live provider/account checks remain blocked below.

- [x] Audit upload, review, approval, restoration, previews and Excel output for 20–30+ workers.
- [x] Fix confirmed page/workbook issues with focused regression tests and clear batch recovery states.
- [x] Verify actual-template 20/30/50-worker workbooks and isolated 30-card sequential review at three sizes; document live OCR/authentication limitations separately.
- [ ] Verify a real signed-in uploaded batch through saved claims and download. Blocker: no authorized external account-service session or controlled real test batch is available.

## Colour contrast

- [x] Improve shared text, control boundaries and semantic status contrast while preserving the palette.
- [x] Measure contrast and actual warning ink, inspect three desktop/mobile sizes and run 202 regression tests; signed-in populated pages remain blocked as documented below.

## Accessibility across updated sections

- [x] Audit keyboard access, accessible names and focus visibility in shared controls and updated pages.
- [x] Fix confirmed presentation issues without changing permissions, records or calculations.
- [x] Verify keyboard flows in shared controls and public pages at three sizes; document signed-in verification limitations in docs/UI-UX-AUDIT.md. 202 tests pass.

## Visible layouts across remaining sections

- [x] Give every operational section a prominent heading and section context, matching the clearer attendance page.
- [x] Replace floating summary tiles with open metric strips and make section tabs and data tables clearly differentiated; add page-specific refinements to workers, payroll, billing, clients, leave, quotations, training and Settings.
- [x] Verify shared layouts and controls at three desktop/mobile sizes; 202 tests pass and 50 routes retain metadata. Business logic, data and Excel templates unchanged; authenticated populated-page checks remain blocked as noted below.

## Second-pass premium usability audit

- [x] Re-audit every content section in three coverage groups plus a dashboard/company/reports deep pass; distinguish source findings from authenticated verification.
- [x] Improve shared visual hierarchy, form/table ergonomics, navigation and page-specific usability without changing business calculations or stored records.
- [x] Apply concrete safe fixes from each coverage group and record remaining functional blockers.
- [x] Run regression tests (202 passing), isolated desktop/mobile browser checks at three sizes and metadata coverage (50 content routes); update docs/UI-UX-AUDIT.md with improvements and remaining functional blockers.

- [x] Inventory all 48 authenticated route files and public account pages; trace section controls, dependencies and connected actions without changing business records.
- [x] Run automated checks: 202 passed; inspect public desktop/mobile pages and isolated shared controls, with no page errors or viewport clipping.
- [x] Improve shared navigation, quick-create, tabs, dialogs, retry/search states, employee links, honest settings/payroll/audit/delivery labels and MOM panel data dependencies; preserve calculations, templates, roles and storage.
- [x] Document coverage and remaining findings in docs/UI-UX-AUDIT.md; latest preview build is clean.
- [ ] Verify signed-in section flows and record read-back, then repair remaining persistence/approval/renewal/conversion/quantity issues under controlled tests. Blocker: external account service has no authorized browser test session or isolated business-record test environment available; no production writes or authentication bypass performed.

# Claim sheet dated preview

- [x] Add a worker-by-worker, date-ordered preview before generation using the same approved rows as Excel.
- [x] Test holidays, partial-month ranges, approved edits and visibly excluded rows (22 tests passed).
- [x] Verify isolated desktop/mobile preview, sorted Sunday hours, and review/generate controls; real signed-in generation remains unverified because no session is available.

## Claim expansion total correction

- [x] Reproduce the last original worker's range total absorbing added workers.
- [x] Keep per-worker ranges bounded while extending sheet-wide totals.
- [x] Verify generated and saved Excel totals with 15 original slots and 25 workers: each worker totals 11 hours, grand total 275; all 16 related tests pass.

## AI Brain OCR option

- [x] Add AI Brain below Claude using the existing server secret, preserving all other provider toggles; verify database read-back.
- [x] Verify fictional image/PDF reading through the shared OCR service and run 35 focused tests.
- [ ] Verify signed-in Settings and a real uploaded time-card batch. Blocker: no authorized external account-service session is available.

## Remove Claude from OCR

- [x] Remove document-reader and time-card tie-break calls, reject stale Claude rows and preserve other provider settings.
- [x] Verify removed-provider and time-card regressions: 38 focused tests pass; source audit covers every shared OCR entry point. Real signed-in upload remains blocked by unavailable external-account session.

## Backend consensus OCR verification

- [x] Prepare 9Router → mandatory official Gemini → deterministic checks → targeted official OpenAI verification, preserving current result format and Excel calculations.
- [x] Test nulls, normalization, 0.8 confidence, 0.25-hour tolerance, provider failures and targeted-only merging.
- [x] Activate consensus in all time-card dispatch paths using enabled Settings overrides. Real fictional PNG/PDF and targeted OpenAI requests pass; active reader processes real R2 source/result with owner-scoped read-back. Real signed-in handwritten upload and published runtime remain unverified as noted above; no model substitutions.
- [x] Add authenticated owner/source-checked R2 job status and approved invisible heartbeat/result polling for the existing reader; 67 focused tests and real fictional-job R2 read-back/removal verify behavior without changing screens or upload/Excel flows.
- [ ] Verify signed-in uploaded-card background execution in the published Worker. Blocker: no authorized external-Auth browser session; completely unattended crash-resumable execution would additionally require an external durable workflow/queue, not waitUntil alone.
## AI Brain endpoint and credential replacement

- [x] Replace the shared AI Brain URL with https://hr.seobdshop.com/v1 and request the replacement key securely.
- [x] Update the existing AI Brain OCR row to the new URL and server-secret key fallback, preserving model/order/toggle; verified database read-back, 35 tests and real HTTP 200 / OK without worker data.
- [ ] Verify Settings → Test AI Brain with a real signed-in account. Blocker: external authentication cannot mint a sandbox session; publish the changed URL before testing the live site.

## AI Brain address move to api.bsmengg.com

- [x] Point the shared AI Brain URL, the saved OCR provider row and the docs at https://api.bsmengg.com/v1; migration 0080_ai_brain_url.sql updates the stored row idempotently and database read-back confirms it.
- [ ] Store the API key that api.bsmengg.com accepts. Blocker: the saved key is rejected there with "API key required for remote API access", so the owner must supply the new 9Router key through the secure secret form.
- [ ] Verify Settings → Test AI Brain with a real signed-in account after the new key is stored.

## Dual-runtime VPS deployment

- [x] Add runtime SMTP adapter, shared Supabase configuration, Node scripts, health endpoint and VPS documentation without database changes.
- [x] 58 focused/regression tests pass; preview health/discovery and unsigned access verified. Isolated bundled SMTP runs on actual Node and workerd without eager native imports.
- [ ] Verify full Node build/deployment and signed-in production flows. Blocker: Lovable sandbox forces its Cloudflare target; VPS/CI and real-account smoke tests must run externally.

## AI chatbot gets its own AI Brain address

- [x] Route the chatbot's AI Brain engine to https://api2.bsmengg.com/v1 (optional HR_BRAIN_CHATBOT_BASE_URL override) while OCR and advisory checks keep https://api.bsmengg.com/v1; 18 AI Brain tests pass, typecheck clean.
- [ ] Store the API key api2.bsmengg.com accepts. Blocker: the saved HR_BRAIN_API_KEY is rejected there with 401, so the owner must supply that 9Router key through the secure secret form.
- [ ] Verify the chatbot's AI Brain reply in a real signed-in session after the key is stored.

## Monthly claim workspace

- [x] Organize new scans and generated claim/summary/salary files by claim month in the existing R2 buckets; preserve old files and recovery references. Monthly uploads use owner/content keys and hash-verified read-back.
- [x] Generate and retain a full-month claim summary from refreshed paginated saved claims without search filters; keep multiple projects for the same worker, deduplicate identical rows and block conflicts.
- [x] Save the existing payroll-based salary workbook in the selected month's folder, after refreshing the full-month summary; downloads also retain monthly files. Month files dialog provides four grouped lists and downloads.
- [ ] Fill the owner's salary template from the monthly summary. Blocker: awaiting the salary template and its field/calculation mapping.
- [x] 41 focused tests pass, including 50 projects/200 cards, month isolation, duplicate/conflict rules, existing templates and saved-payroll behavior. Controlled desktop/mobile file dialog renders without overflow; unsigned file-list/upload return 401 and live page redirects to sign-in without errors; preview build is clean.
- [ ] Verify real signed-in scan → saved claim → full-month summary → salary → R2 read-back/download. Blocker: external authentication cannot mint an authorized sandbox session; controlled UI/tests are not production persistence verification.
