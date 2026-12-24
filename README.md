# Patriot Pools

A local prototype for running pool projects from the office, recording crew work and showing homeowners what happens next. The sample workspace has nine fictional projects. Four are on the lobby board, three more are available to add, and two have searchable warranty records. All email, SMS, approvals and delivery records are simulations. Use sample information for demonstrations.

## Start the demo

From the repository folder, run the following command with Node.js installed. The local server has no package dependencies.

```sh
node scripts/serve.js
```

Open [the dashboard](http://127.0.0.1:4173/) in Chrome. Keep the terminal open. To stop the server, press Ctrl+C in that terminal. For a static deployment keep `index.html`, `lobby.html`, `app/`, `assets/`, `styles/` and `sample/` together. The paths also work under `/patriot-pools/`. Opening the file directly is useful for a quick look. Use HTTP for the two-tab demonstration.

New workspaces use the day you open the demo to schedule visits, material orders and inspections. Saved projects keep their original dates. To try the new examples without changing an existing workspace, open the dashboard in a private browser window. A reset replaces all saved records in that browser profile and origin.

## Find the right view in 5.5

- **Dashboard** opens on Active jobs. Drag projects into priority order, choose the step owner beside the next action or select the crew initials to edit the team. Use the three-dot menu to move, complete or remove work. The bell opens items needing review.
- **Dispatch** shows today's stops and tomorrow's schedule. Select a project to see its blockers and visit details. The four filters count affected projects across all open jobs, including jobs outside the lobby board.
- **Jobs** supports search, grouping by phase and History. Inside a job, open **Crew & dates** for the proposed dates and scheduled start. Use **Step actions** for changes, completion and site updates. A partial handover requires a follow-up owner, date and note.
- **Calendar → Crew week** shows a weekly grid or a daily agenda on a phone. Select a visit to edit its status or duration. Review overlapping visits before accepting a conflict.
- **Materials** opens on outstanding orders. Group by supplier or job. Switch to **Received** or **All** for earlier deliveries. Enter an amount and unit, a descriptive quantity, or a follow-up date for a pending quantity.
- **Customers → Quotes** includes a draft calculator for the office's own rates. Use **Use estimate** to apply the result to a draft. Approved changes can link to a public step, release an order and flag affected dates for review.

## Explore the homeowner timeline

Choose **Office → Homeowner** and select Maple Fern. The header keeps the current phase, public progress and next confirmed visit visible while you browse. Select an illustration to explore a phase. The second track lists that phase's steps. Use the arrows, keyboard or horizontal scrolling to explore. Advancing past the final step in a phase opens the next one.

Select **Concrete pad** to open the approved note and photo. Use **Jump to current step** to return to the tile drop-off and see preparation instructions. **Ask about this step** starts a message with the step name. Use **All visits** for additional appointments when available.

## Choose the display theme

In the Office view, open **Settings → Dark mode**. The switch saves immediately and updates the office, crew, and homeowner views plus any open lobby tab in the same browser profile and origin. Choose **Preview lobby display** beside it to see the TV layout. Switching the theme leaves unfinished company edits in the form. **Save settings** saves those edits separately.

New demos and older backups without a theme start in light mode. The preference survives reloads, backups and demo resets. If the TV tab was already open before this version was installed, refresh that tab once to load the new display code.

## Demonstrate the lobby board

1. Choose **Open lobby display** on Dashboard. Cast **only that tab**, or move it to an extended display. Mirroring the entire desktop exposes office activity. Keep the laptop awake with both tabs open in the same browser profile.
2. In the office tab, drag **86 Heron Point Lane** into **Active Jobs**. On a phone or keyboard, use the plus button. Four other projects are already on the board.
3. Choose **Assign crew**, select two people, set the lead and choose the next step’s owner. Save. The job lead and step owner can differ. Use **Settings → People & crews** to add individuals, crews and subcontractors.
4. Drag Bramblewood ahead of Maple Fern or use **Move up** in its card menu. Remove a card and use **Undo**. Removing a card keeps the job and history. Archiving the job also removes it from the board.
5. Click the TV label on a card to set the project label, crew alias, milestone and illustration. You can also pick a preset activity for the current public step. This choice stays with that step after completion. Check **Preview** before casting. Use anonymous labels. Review custom text manually since automatic checks catch only some private details.
6. Open Messages on the laptop. The display stays on the ordered board. Maple Fern starts at **10 of 16** for office staff. Homeowners see **7 of 13** and the lobby shows **54%**. The three ordering tasks are internal.

The lobby shows up to six jobs per page and rotates every 12 seconds. Seven jobs split into pages of four and three. The dashboard confirms when the local lobby tab responds. Check the physical TV to confirm casting. The header counts jobs and completed public steps across all pages. Cards show the most recently completed dated step and the current or upcoming activity. Only preset activity categories and illustration codes travel with the public counts, status, labels, phase, crew aliases, theme and refresh metadata. The illustrations represent pool styles. No job photos, custom task titles, appointments or notes are sent to the display. The editing tab refreshes it on save and every 12 seconds. After a minute without a refresh, the display warns that updates are paused. The remaining hardware check is readability, timing and reconnection on the owner's actual laptop and TV.

## Walk through a project

- **Office.** Open a job by address. Edit proposed dates and confirm the scheduled start independently. Moving the start flags related visits and orders for review. Use **Materials** for editable item suggestions, quantity, unit, supplier, order, delivery and installation details. Use **History** to record handover and archive the work. Search archived jobs by address, product, serial number or supplier. Try **TW27-63851** for a replacement pump or **SB-4186** for a tile lot.
- **Crew.** Use the top-right view selector to switch from **Office** to **Crew** and choose the person assigned to the step. Choose **Jordan Lee** to see the afternoon backfill visit at Larkspur Hollow on the first day. Open Today, My jobs or Calendar. Report a delay, update an assigned visit or submit a photo and note for office review. A change to a locked start needs approval.
- **Office review.** Return to Office. Open the dashboard bell and choose **Crew updates**, review the submission, select the photos to share and edit the customer caption. For exactly two selected images, optionally enable the Before and After comparison. Preview and publish. The original submission stays private. Messages keeps customer questions open until an explicit reply or **Handled**.
- **Homeowner.** Choose **Homeowner** and Maple Fern from the view selector. Select a milestone and then choose **Concrete pad** to see an approved photo, note and the next step. Ask about the step to start a message. **Preview project** from an office contact is read-only and leaves unread counts unchanged.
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
