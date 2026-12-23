# Patriot Pools refactor implementation plan

**First release** — The owner can cast a dedicated lobby tab, drag a job into Active Jobs, assign two people and change its priority from the laptop. Opening a quote or message leaves the TV on the board.

This plan implements the [prototype requirements and page review](PROTOTYPE_PLAN.md) against commit `5b1afea`. Keep the existing static HTML, CSS and JavaScript app running throughout. Extract shared code as each workflow changes. Keep all demo data local and all delivery simulated.

## Implementation status

The four prototype checkpoints are implemented locally. See the [demo walkthrough](README.md) for startup, casting, sample records, role switching and recovery. The static app now uses the modules below. No transitional `legacy.js` is needed.

| Verified in the local build | Evidence |
| --- | --- |
| Office board and cast tab | [Board tests](tests/board.browser.js) cover drag and keyboard ordering, crew assignment, safe display fields, seven jobs, rotation, failed saves and resuming a stale tab. |
| Job and field workflows | [Work tests](tests/work.browser.js) exercise scheduling, crew changes, site context, materials, archive and warranty lookup. |
| Customer decisions and timeline | [Customer tests](tests/customer.browser.js) cover step photos, unread status, quote revisions, released orders and simulated milestone emails. |
| Migration and recovery | [Storage tests](tests/data.test.js) and [restore walkthrough](tests/data.browser.js) cover the v4 fixture, attachments, validation and restored delivery state. |
| Navigation and layout | [Persona tests](tests/personas.browser.js) cover the 13 primary screens at desktop and phone widths, direct files, subdirectories and customer links. |

**Remaining demo check** — Cast just the lobby tab from the owner’s laptop to the actual TV. Verify legibility from the lobby, response time, rotation after inactivity and reconnection. The browser tests use two tabs on one computer. Live accounts, cross-device storage, external message delivery and the optional quote calculator remain follow-ups.

## Delivery sequence

Each numbered change should leave a working prototype. Use the checks below as pull request acceptance criteria.

| Checkpoint | Changes | Ready to demonstrate |
| --- | --- | --- |
| [A. Office and lobby](#a-office-and-lobby) | 01–04 | Two views of one ordered board, fast crew assignment and a private office workspace |
| [B. Office and field](#b-office-and-field) | 05–08 | Dedicated job pages, scheduling, mobile crew actions and searchable warranty records |
| [C. Customer decisions](#c-customer-decisions) | 09–10 | Reviewed updates, reliable conversations and approved scope changes |
| [D. Customer timeline](#d-customer-timeline-and-communication) | 11–12 | Milestones, step details, photos and simulated progress notifications |

**Parallel work.** Follow the numbered order for a single developer. After 05, the messaging work in 09 can start with a sample crew submission. After 06, crew work in 07 and material tracking in 08 can proceed together. Integrate both before 10 so approval controls the work list and order reminders. Enable automation only after the timeline and communication checks pass.

## Target code structure

The [original entry point](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html) contained the markup, styles, storage, business rules and screen handlers. The [current entry point](index.html) loads relative stylesheets and ordered deferred scripts. `app/office.js` and `app/board.js` handle the office workspace and the editable board. `index.html` and `sample/` retain their original paths.

| Proposed location | Responsibility | Existing code to move |
| --- | --- | --- |
| `index.html`, `styles/`, `app/main.js` | Office, crew and customer shell, startup, shared controls and responsive styles | Inline CSS, `renderChrome`, final startup block |
| `app/data/` | Versioned records, migrations, attachments, sample fixtures, imports and backups | `load`, `save`, `DB`, `seed*`, `importSheet`, `impPlan`, `CSV` |
| `app/domain/` | Permission checks, state changes, progress calculations and per-role data selection | `mine`, `myJobs`, `setStatus`, `setMat`, `buckets`, `attention`, `awaiting` |
| `app/navigation.js`, `app/features/` | Routes, tab-local state, pages and dialogs grouped by workflow | `show`, `refresh`, `flashJob`, `openCustomer`, `RENDER` and related listeners |
| `app/communications/` | Approved content, quote previews, message templates and simulated delivery | `shareUpdate`, `tplBody`, `openMsg`, `emailBody`, `emailText` |
| `lobby.html`, `app/lobby/` | Read-only display, freshness indicator and rotation | New entry point that loads only the public board data and display renderer |
| `tests/` | Synthetic fixtures, domain tests and browser walkthroughs | New development-only test suite |

**One write path.** A user action passes the actor, target IDs and expected record revision to a command. Check access and relationships, calculate the next state, persist it, then refresh affected views and notify the lobby. If saving fails, preserve the previous view and draft, explain the error and allow retry. Move one workflow at a time behind this path and remove its old handlers in the same change.

## A. Office and lobby

### 01. Capture the baseline and extract the shell

- [x] Add a local static test server, Playwright as a development dependency and a lockfile. Provide `npm run dev`, `npm test` for business rules and `npm run test:e2e` for browser journeys. Exercise the six office screens, three crew screens and four homeowner screens on desktop and at 390 px. Turn the [page review](PROTOTYPE_PLAN.md#5-page-by-page-review-and-recommended-changes) findings into named regression cases. Track known failures separately until their fixes land.
- [x] Save a synthetic legacy backup with a real uploaded photo, thumbnail, quote file and the bundled concrete pad image. Include an archived job, an unread conversation, pending approval and mixed quantity text.
- [x] Move CSS and the existing script into separate files without changing handler order. Leave the inline `const VERSION` marker where `latestVersion()` expects it. Version extracted assets together. Keep the remaining script in `app/legacy.js` during extraction.

**Pass when** the existing workflows still load from the site root and a subdirectory. Check the direct-file demo, valid and unknown `?c=<jobId>` links, today's appointment count, sample photo and an update from an already-open older tab. Unknown customer links must stay outside the office.

### 02. Protect records and isolate sessions

- [x] Read `pools-and-spa.v4` and the existing `pools-and-spa-files` IndexedDB store. Add an explicit schema version and a monotonically increasing save revision. Use the same ordered migrations for startup and restore. Preserve record IDs, dates, attachments, existing settings and legacy quantities. Seed samples only for a new demo or explicit reset.
- [x] Validate a copy before saving to `pools-and-spa.v5`. Keep v4 intact. Stage imported blobs under fresh IDs, verify references and switch the active snapshot only after all writes succeed. Preserve bundled `asset:` references. Retain previously referenced files for rollback. Refuse incomplete exports and unsupported newer backups with a clear explanation.
- [x] Move persona, preview, filters, drafts and navigation into tab-local state. Keep one editing tab for the demo, reject stale saves, and make the display and office customer preview read-only. Preview must never consume unread items or approve quotes.

**Pass when** running a migration twice produces the same result. Round-trip the fixture including attachments. Simulate a broken attachment, a full storage quota and a stale editing tab. The last good records remain usable and the display receives no failed change.

### 03. Build the editable Active Jobs board

- [x] Create people, crews and subcontractors with stable IDs from existing assignment names. Preserve ambiguous names for review. Add job member IDs, a lead ID and task owner IDs. Keep explicit task owners when the lead changes and flag mismatches.
- [x] Add `board.jobIds` as an ordered list of unique open job IDs. Start empty. Derive Available from open jobs outside that list. Implement add, move, remove, undo and archive cleanup. Keep board order independent of checklist order and job status.
- [x] Replace the top of `renderDash` with searchable Available jobs and Active Jobs. Support drag insertion, touch and keyboard controls, inline crew selection, next-step assignment and completion. Keep urgent tasks and material reminders with the job. Split reply, decision and crew-review counts into links. Only labeled actions should change data. Until 05 replaces the card view, resolve job links by ID and temporarily clear any conflicting filter.
- [x] Add approved display labels, a safe phase label and a shared visible-step progress calculation. Use a generated project number and anonymous crew alias as defaults. Show **No steps yet** for empty jobs. The initial phase can be selected by the office until milestone mapping arrives in 11.

**Pass when** assignment and reordering survive reload, duplicate drops are harmless, and removal leaves the job intact. Changing the lead preserves the assigned tile crew. Maple Fern shows 10 of 16 steps complete for the office and 7 of 13 for the homeowner.

### 04. Ship the castable display

- [x] Open `lobby.html` in a separate tab at the same HTTP origin and browser profile. Publish a small, versioned snapshot containing only ordered public labels, phase, progress, crew aliases and refresh metadata. Use the identical renderer for laptop preview. Never pass the full job object to the display.
- [x] Read the latest snapshot on load and resume. Refresh on storage changes. Use a periodic office heartbeat to distinguish an idle board from a disconnected laptop tab. Show last refresh, a stale warning and a safe empty state. Handle unavailable or incompatible snapshots without navigating to office screens.
- [x] Use a full-screen 16∶9 layout, six jobs per page, automatic rotation and a page count. Keep office controls, names, addresses, notes, photos and messages out of the display data and markup.

**Demo gate** — Test two tabs with seven jobs, then use the actual laptop and TV with sample data. Target under 10 seconds to add a job and assign two people, and under two seconds for a saved change to appear. Verify rotation, undo, archive removal, idle time, reconnection and reload. Open a private message on the laptop. Cast only the display tab or use an extended screen. Whole-desktop mirroring exposes the laptop.

## B. Office and field

### 05. Give jobs and customers reliable navigation

- [x] Replace `flashJob` with ID-based routes such as `#/jobs/{id}/materials`. Route dashboard, customer, inbox, calendar and crew links to the exact record. Preserve origin, list filters, selected day, tab, scroll and focus on Back. Keep existing customer query links scoped to that job.
- [x] Render compact job summaries and build a checklist only on the selected page. Show lead, members, dates, progress and next action above Steps, Materials, Notes and History. Link visits, updates and quotes directly. Label visibility and distinguish empty, active, ready for handover and archived jobs.
- [x] Introduce a contacts collection and `job.customerId`. Preserve job IDs and job-specific addresses, conversations and files. Start with one contact per legacy job and offer reviewed merges. Split **Save contact** from **Start a job**. Keep job deletion out of contact editing.

**Pass when** a Bramblewood search cannot hide Maple Fern opened from Dashboard. Back restores the originating screen. A 100-job list renders zero hidden checklist rows. Two jobs for one contact retain separate customer links, attachments and conversations.

### 06. Make scheduling consistent

- [x] Store proposed start and end independently. Validate date order. Give a confirmed job start one linked appointment ID. Use that appointment as the scheduled date everywhere. Rescheduling updates it once and flags related visits and material deadlines for review.
- [x] Replace title matching with explicit job, step and crew IDs. Clear stale links and site instructions when the job changes. Show every event for a selected day, including overflow. Reset the agenda on month changes. Separate **Needed by** from confirmed delivery.

**Pass when** a June 3–14 proposal survives confirmation on June 6 and a subsequent move. Changing a visit from Maple Fern to Bramblewood removes the original step and access instructions. Desktop and phone agendas show the same events.

### 07. Connect crew work to the office

- [x] Base Today, My jobs and Calendar on job membership, lead and explicit step assignments. Group scheduled stops by time and address. Separate later and unscheduled work. Put personal tasks first and retain site context.
- [x] Allow edits to owned visits, with office approval for locked dates. Support starting, blocking, completing and undoing a step. Restore any automatically promoted successor on Undo. Keep recently completed steps available for photos.
- [x] Capture private submissions with job ID, optional step ID, author, timestamp, note and photo IDs. Preselect the step when launched from Today. Validate the assignment when saving. Require a named recipient and preview for crew sheets.

**Pass when** one crew can move its visit and report a delay while another cannot edit it. A locked start stays unchanged pending approval. Completion and Undo restore the prior sequence. A submitted photo reaches office review and stays private.

### 08. Record material orders and warranty history

- [x] Add quantity, unit, supplier, order reference, needed-by and confirmed delivery dates. Suggest editable product names from past jobs. Retain unparsed legacy text. Record installed product, date and applicable serial, lot or model information. Use explicit status actions and separate corrections.
- [x] Record dated work, assignments, material changes, photos and approval references against the job, independently of the capped message log. Add handover, archive, read-only history and reopen actions. Search by customer, address, completion year, product, supplier or serial number. Preserve earlier closeout details.
- [x] Share mapping, preview and undo between contact and job imports. Recognize headers, validate whole status values and flag ambiguous matches. Update CSV exports alongside the new fields.

**Pass when** the office can find the archived supplier, quantity and installation record for 12 boxes of glass waterline tile. Importing “Incomplete” leaves the step open and a header creates no job. Reopening preserves the original closeout.

## C. Customer decisions

### 09. Separate crew submissions, published updates and replies

- [x] Build a review screen with editable customer wording, selected photos and a preview. Create a separate publication referencing the submission, job and step. Only publications feed customer screens. Keep already shared legacy updates available. Leave unlinked updates in the feed until assigned. Opening an office alert should select and acknowledge only that item.
- [x] Use one job conversation and composer with App, SMS and Email choices. Preserve drafts and recipient context. Resolve a customer question only through a direct reply or **Handled**. Track unread updates separately from messages. Link notices to the exact post. Label simulated sends before confirmation.

**Pass when** the crew submits two photos and an internal note, the office publishes one photo and a revised caption, and only those approved items appear. Opening Messages first leaves Updates unread. Publishing leaves an outstanding question in Needs reply.

### 10. Add versioned quote and scope approval

- [x] Save amounts in cents. Persist edits and attachments before preview. Bind the preview, message and approval to one immutable revision ID. Show scope, price difference, resulting total, scheduling impact and an option to ask a question. Carry legacy acceptance records forward without fabricating a decision date or releasing work a second time.
- [x] Link a change to its accepted base and proposed work. Exclude pending or declined scope from committed totals, scheduling, crew instructions, progress and ordering. Link the seeded waterfall lights explicitly. Flag uncertain legacy links for review.
- [x] Save the decision, reason, actor, timestamp and release of approved work together. Reject superseded revisions and repeated decisions. Show a receipt, alert the office and acknowledge only the reviewed item. Corrections create a new revision.

**Pass when** two drafts cannot cross-populate a message. A $3,456.78 edit appears identically in preview and approval. In a separate fixture, accepting $2,350 of lights changes $68,500 to $70,850 exactly once and releases one order reminder. A decline retains the original total.

## D. Customer timeline and communication

### 11. Build milestone and step details

- [x] Extend the checklist template with ordered milestones and stable step IDs. Map existing steps without changing IDs or completion dates. Preserve unmapped steps under a reviewable group. Use the same visible, committed steps for Project, email and SMS. Derive the lobby phase from an approved label.
- [x] Expand the current milestone first. Show overlapping work, waiting reasons cleared for customers, next confirmed visit and pending handover. Open a step by ID with its description, status, known dates, published notes, photo gallery, next step and **Ask about this step**. Back restores the timeline position.

**Pass when** Maple Fern shows 7 of 13 across customer channels. Link the bundled concrete pad photo to its step, rename the step and verify the photo still opens. Quillan Ridge retains its pending inspection. Private steps and other jobs' files stay out of all customer views.

### 12. Automate progress summaries and finish the walkthrough

- [x] Queue a simulated summary when an incomplete milestone's last visible step is completed. Store a durable send key per job and milestone outside the message log. Cancel pending messages on Undo. Suppress duplicates on retry, reload and repeat completion. Import, preview, restore and visibility changes must never trigger a send.
- [x] Add pause, preview, missing-address and retry states. Keep manual email and SMS. Link each message to the correct milestone. Retire replaced legacy handlers and rerun all persona journeys, including keyboard navigation, icon sizing, touch controls and draft preservation.

**Pass when** a completion produces one matching summary, an internal task produces none and a failed attempt can be retried without duplicates. The office question, update badge and approval history remain correct after restore.

## Release and recovery

- **Every change** — Add tests for the new rule and its failure case. Include new fields in migration, backup, restore and reset. Check relevant exports. Move the corresponding known failure into the passing suite. Use synthetic data only.
- **Every checkpoint** — Run all three persona journeys, the two-tab privacy test and a backup round trip. Test an older open tab against the new version. Preserve relative paths, legacy customer links and the latest known-good static folder.
- **Rollback** — Stop editing, export the latest valid snapshot and keep its files. Restore the prior build with its matching verified backup. A rollback to v4 uses the untouched v4 data and excludes later edits. Retain the newer export for recovery. Moving from a local file to HTTP, or changing host or port, requires a verified backup transfer.
- **Before a live pilot** — Add shared durable storage, authenticated role and job access, a public-only display endpoint, server-side approval checks and a background sender with delivery tracking and channel preferences. Test separate devices and designated recipients. Browser persona switching and a same-origin lobby tab provide demo separation only.
- **Optional follow-up** — After 10, validate quantity × rate lines, options and exclusions against prior estimates. Generate an office-reviewed draft revision only. Keep the calculator outside the first four checkpoints.
