# Patriot Pools

A local prototype for running pool projects from the office, recording crew work and showing homeowners what happens next. The sample workspace has nine fictional projects. Four are on the lobby board, three more are available to add, and two have searchable warranty records. All email, SMS, approvals and delivery records are simulations. Use sample information for demonstrations.

## Start the demo

From the repository folder, run the following command with Node.js installed. The local server has no package dependencies.

```sh
node scripts/serve.js
```

Open [the dashboard](http://127.0.0.1:4173/) in Chrome. Keep the terminal open. To stop the server, press Ctrl+C in that terminal. For a static deployment keep `index.html`, `lobby.html`, `app/`, `assets/`, `styles/` and `sample/` together. The paths also work under `/patriot-pools/`. Opening the file directly is useful for a quick look. Use HTTP for the two-tab demonstration.

New workspaces use the day you open the demo to schedule visits, material orders and inspections. Saved projects keep their original dates. To try the new examples without changing an existing workspace, open the dashboard in a private browser window. A reset replaces all saved records in that browser profile and origin.

## Choose the display theme

In the Office view, open **Settings → Dark mode**. The switch saves immediately and updates the office, crew, and homeowner views plus any open lobby tab in the same browser profile and origin. Choose **Preview lobby display** beside it to see the TV layout. Switching the theme leaves unfinished company edits in the form. **Save settings** saves those edits separately.

New demos and older backups without a theme start in light mode. The preference survives reloads, backups and demo resets. If the TV tab was already open before this version was installed, refresh that tab once to load the new display code.

## Demonstrate the lobby board

1. Choose **Open lobby display** on Dashboard. Cast **only that tab**, or move it to an extended display. Mirroring the entire desktop exposes office activity. Keep the laptop awake with both tabs open in the same browser profile.
2. In the office tab, drag **86 Heron Point Lane** into **Active Jobs**. On a phone or keyboard, use the plus button. Four other projects are already on the board.
3. Choose **Assign crew**, select two people, set the lead and choose the next step’s owner. Save. The job lead and step owner can differ. Use **Settings → People & crews** to add individuals, crews and subcontractors.
4. Drag Bramblewood ahead of Maple Fern or use the arrows. Remove a card and use **Undo**. Removing a card keeps the job and history. Archiving the job also removes it from the board.
5. Click the TV label on a card to approve a project label, crew alias or phase. Check **Preview** before casting. Use anonymous labels. Review custom text manually since automatic checks catch only some private details.
6. Open Messages on the laptop. The display stays on the ordered board. Maple Fern starts at **10 of 16** for office staff. Homeowners see **7 of 13** and the lobby shows **54%**. The three ordering tasks are internal.

The lobby displays six jobs at once and rotates every 12 seconds. A separate snapshot contains project labels, phase, percentage, crew aliases, theme and refresh metadata. The editing tab refreshes it on save and every 12 seconds. After a minute without a refresh, the display warns that updates are paused. The remaining hardware check is readability, timing and reconnection on the owner's actual laptop and TV.

## Walk through a project

- **Office.** Open a job by address. Edit proposed dates and confirm the scheduled start independently. Moving the start flags related visits and orders for review. Use **Materials** for editable item suggestions, quantity, unit, supplier, order, delivery and installation details. Use **History** to record handover and archive the work. Search archived jobs by address, product, serial number or supplier. Try **TW27-63851** for a replacement pump or **SB-4186** for a tile lot.
- **Crew.** Use the top-right view selector to switch from **Office** to **Crew** and choose the person assigned to the step. Choose **Jordan Lee** to see the afternoon backfill visit at Larkspur Hollow on the first day. Open Today, My jobs or Calendar. Report a delay, update an assigned visit or submit a photo and note for office review. A change to a locked start needs approval.
- **Office review.** Return to Office. Choose **Crew updates** on Dashboard, review the submission, select the photos to share and edit the customer caption. Preview and publish. The original submission stays private. Messages keeps customer questions open until an explicit reply or **Handled**.
- **Homeowner.** Choose **Homeowner** and Maple Fern from the view selector. Expand a milestone and select **Concrete pad** to see an approved photo, note and the next step. Ask about the step to start a message. **Preview project** from an office contact is read-only and leaves unread counts unchanged.
- **Quotes.** In the homeowner view, inspect the pending waterfall lights add-on. Acceptance changes the project total from $68,500 to $70,850 and releases the associated order once. Declining keeps the original total. Use the office customer's **Quotes** tab to prepare a new revision or scope change.
- **Progress messages.** Completing the last public step in a milestone queues one simulated email. Undo cancels it. The simulation runs while the editing tab is in Office or Crew view, after a short delay. Use the customer’s **Messages** tab in Office to preview email or SMS, pause automatic summaries and review pending deliveries.

## Data and recovery

Records belong to one browser profile and origin, including the hostname and port. Use **Edit in this tab** to transfer control to another tab. The office, crew and customer views simulate roles locally. Anyone with access to that browser profile can access the underlying data. The lobby uses the same origin. This prototype has no account authentication, multi-device sync or live messaging.

- Use **Settings → Download backup** before changing computers, browsers, ports or hosting methods. Restore and verify the jobs and attachments in the destination browser before clearing any source data. CSV exports are for reporting.
- Startup migrates the previous `pools-and-spa.v4` records into `pools-and-spa.v5` and retains the original key. Photos and quote files use IndexedDB. Restore stages uploads with new IDs and checks references before switching the saved records. Restored queued emails wait for office review.
- To roll back, export the current data first and keep it. Use the old build from `5b1afea` with its matching backup. Its v4 records exclude later v5 changes.
- Use **Reset demo** only to replace local records with fresh examples. Company settings are retained.

## Development checks

Tested with Node.js 24 and Chrome. Install the locked development dependencies with npm. If local Chrome is unavailable, run `npx playwright install chromium` after `npm ci`.

```sh
npm ci
npm test
npm run test:e2e
```

`npm run dev` starts the same local server. Browser tests start their own temporary servers and isolated profiles. The [prototype review](PROTOTYPE_PLAN.md) describes the original design and the [implementation plan](IMPLEMENTATION_PLAN.md) lists acceptance criteria and future pilot work.
