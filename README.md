# Patriot Pools

A local prototype for running pool projects from the office, recording crew work and showing homeowners what happens next. The sample workspace has nine fictional projects. Four are on the lobby board, three more are available to add, and two have searchable warranty records. All email, SMS, approvals and delivery records are simulations. Use sample information for demonstrations.

## Start the demo

From the repository folder, run the following command with Node.js installed. The local server has no package dependencies.

```sh
node scripts/serve.js
```

Open [the dashboard](http://127.0.0.1:4173/) in Chrome. Keep the terminal open. To stop the server, press Ctrl+C in that terminal. For a static deployment keep `index.html`, `lobby.html`, `app/`, `assets/`, `styles/` and `sample/` together. The paths also work under `/patriot-pools/`. Opening the file directly is useful for a quick look. Use HTTP for the two-tab demonstration.

New workspaces use the day you open the demo to schedule visits, material orders and inspections. Saved projects keep their original dates. To try the new examples without changing an existing workspace, open the dashboard in a private browser window. A reset replaces all saved records in that browser profile and origin.

## Find the right view

The office has four main pages: **Jobs**, **Calendar**, **Messages** and **Lobby TV**. Materials, Customers and Settings are under **More**.

- **Jobs** is the home screen. Each row shows the current step and its owner, the next visit, the crew and progress. Choose **Mark done** to finish the step, select the crew to change it, or use **TV** to show the job in the lobby. Items such as replies, orders and crew updates sit under **to review** on their job. **Needs attention** lists only those jobs, and **Closed** searches past work.
- **+ New job** asks for the customer, address, scheduled start and crew, and puts the job on the lobby TV unless you untick it. Everything else is under **More details**.
- **Crew.** Tick the people on the job. The first one ticked is the lead until you choose another. The lead has every open step you haven't given to someone else. Select the owner beside a step to give it away.
- Inside a job, crew and dates are always visible. Select a step's name to edit it, report a delay, post an update or move it. **Customer** leads to that homeowner's messages, updates and quotes. **Notes & history** holds site notes, warranty records and **Hand over or close**. Handing over with work still open requires a follow-up owner, date and note.
- **Calendar** opens on this week by crew. Drag a visit to another day or person. Moves the homeowner will see, and moves that add someone to a job, ask first. A phone shows a daily list instead of the grid, so select a visit there to change it. **Today** shows the day's visits and what could hold them up. **Month** shows starts, visits and deliveries.
- **Lobby TV** sets which jobs are on the TV and in what order, with a live preview and the **Cast to TV** button.
- **More → Materials** opens on outstanding orders. Group by supplier or job. Switch to **Received** or **All** for earlier deliveries. Enter an amount and unit, a descriptive quantity, or a follow-up date for a pending quantity.
- **Customers → Quotes** includes a draft calculator for the office's own rates. Use **Use estimate** to apply the result to a draft. Approved changes can link to a public step, release an order and flag affected dates for review.

## Explore the homeowner timeline

Choose **Office → Homeowner** and select Maple Fern. The header keeps the current phase, public progress and next confirmed visit visible while you browse. Select an illustration to explore a phase. The second track lists that phase's steps. Use the arrows, keyboard or horizontal scrolling to explore. Advancing past the final step in a phase opens the next one.

Select **Concrete pad** to open the approved note and photo. Use **Jump to current step** to return to the tile drop-off and see preparation instructions. **Ask about this step** starts a message with the step name. Use **All visits** for additional appointments when available.

## Choose the display theme

In the Office view, open **Settings → Dark mode**. The switch saves immediately and updates the office, crew, and homeowner views plus any open lobby tab in the same browser profile and origin. Choose **Preview lobby display** beside it to see the TV layout. Switching the theme leaves unfinished company edits in the form. **Save settings** saves those edits separately.

New demos and older backups without a theme start in light mode. The preference survives reloads, backups and demo resets. If the TV tab was already open before this version was installed, refresh that tab once to load the new display code.

## Put the jobs on the lobby TV

1. Open **Lobby TV** in Chrome or Edge and choose **Cast to TV**. Pick the TV. Only the lobby board is sent, so the laptop can be used for anything else. Keep the office tab open and the laptop awake. Choose **Stop casting** to end.
2. If the TV is not listed, choose **Open in a tab** and cast **only that tab** from Chrome's menu, or move it to a connected display. Mirroring the entire desktop exposes office activity.
3. Choose **Add** beside a job, or drag it. Drag or use the arrows to change the order. Taking a job off the TV keeps the job and its history. Closing a job also takes it off.
4. Choose **Edit** to set the project label, illustration, crew label, milestone or current activity. Review custom text, since automatic checks catch only some private details.

The TV shows each job's label, stage, latest completed and current activity, assigned crew and progress. People appear as a first name and last initial; crews and subcontractors appear by name. Turn off **Show crew names** to use labels such as Crew A. Customer names, addresses, custom step titles, notes, visits and photos are never sent.

Up to six jobs fit on a page and pages rotate every 12 seconds. Changes appear on save. After a minute without a refresh the TV says updates are paused. Progress counts public steps only: Maple Fern is **63%** (10 of 16) in the office and **54%** (7 of 13) on the TV because three ordering tasks are internal.

The automated tests simulate the TV connection. Check casting, legibility and reconnection on the actual laptop and TV.

## Walk through a project

- **Office.** Open a job by address. Edit proposed dates and confirm the scheduled start independently. Moving the start flags related visits and orders for review. Use **Materials** for editable item suggestions, quantity, unit, supplier, order, delivery and installation details. Use **Notes & history → Hand over or close** to finish the job. Search closed jobs by address, product, serial number or supplier. Try **TW27-63851** for a replacement pump or **SB-4186** for a tile lot.
- **Crew.** Use the top-right view selector to switch from **Office** to **Crew** and choose the person assigned to the step. Choose **Jordan Lee** to see the afternoon backfill visit at Larkspur Hollow on the first day. Open Today, My jobs or Calendar. Report a delay, update an assigned visit or submit a photo and note for office review. A change to a locked start needs approval.
- **Office review.** Return to Office. Open **Jobs → Needs attention** and review the submission, select the photos to share and edit the customer caption. For exactly two selected images, optionally enable the Before and After comparison. Preview and publish. The original submission stays private. Messages keeps customer questions open until an explicit reply or **Handled**.
- **Homeowner.** Choose **Homeowner** and Maple Fern from the view selector. Select a milestone and then choose **Concrete pad** to see an approved photo, note and the next step. Ask about the step to start a message. **Preview as homeowner** from an office contact is read-only and leaves unread counts unchanged.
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
