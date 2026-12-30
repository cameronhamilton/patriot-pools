# Patriot Pools

A local prototype for running pool projects from the office, recording crew work and showing homeowners what happens next. The sample workspace has nine fictional projects. Four are on the lobby board, three more are available to add, and two have searchable warranty records. All email, SMS, approvals and delivery records are simulations. Use sample information for demonstrations.

## Start the demo

From the repository folder, run the following command with Node.js installed. The local server has no package dependencies.

```sh
node scripts/serve.js
```

Open [the dashboard](http://127.0.0.1:4173/) in Chrome. Keep the terminal open. To stop the server, press Ctrl+C in that terminal. For a static deployment keep `index.html`, `lobby.html`, `app/`, `assets/`, `styles/` and `sample/` together. The paths also work under `/patriot-pools/`. Opening the file directly is useful for a quick look. Use HTTP for the two-tab demonstration.

New workspaces use the day you open the demo to schedule visits, material orders and inspections. The calendar includes 46 sample events across the surrounding weeks, plus 16 fixed appointments in January 2027 and 20 in February 2027. Saved projects keep their original dates. In an existing workspace, use **Calendar → Import calendar → Preview sample events** to review the examples, then **Import selected**. The preview skips duplicates and shows which events match demo jobs and crew. Unmatched examples stay in the office. Homeowners never see these sample events.

To try the examples without changing an existing workspace, [open the walkthrough](https://cameronhamilton.github.io/patriot-pools/?demo=dashboard) or [preview the TV display](https://cameronhamilton.github.io/patriot-pools/?demo=tv). Walkthrough links for the TV, dashboard, homeowner, job, dispatch and crew share a separate set of sample records in this browser. The walkthrough has its own TV display, layout and preferences. Use the regular dashboard URL to return to your office workspace. A reset replaces the records in the workspace you have open.

See the [user feedback plan](FEEDBACK_PLAN.md) for the next office, crew and homeowner changes and how to verify them. The [published workspace](https://cameronhamilton.github.io/patriot-pools/) and [earlier design concepts](https://cameronhamilton.github.io/patriot-pools/mockups/) are available on GitHub Pages.

## Find the right view

- **Office navigation** starts with an expanded sidebar on desktop. Use the button beside **Office** to switch between labels and icons. This browser remembers the width. On phones, the bottom tabs open Dashboard, Jobs, Calendar, Messages and More. Choose **More** for Dispatch, Materials, Customers, Crew members and Settings. Select the magnifying glass or press **Ctrl+K** to search open jobs by address, customer or job number.
- **Dashboard** opens on Active jobs. Pick a day in the seven-day schedule to see upcoming visits. Select a visit to edit it or **View calendar** to open that date. Drag projects into priority order, choose the step owner beside the next action or select the assigned names to change who works on the job. Use the three-dot menu to move, complete or remove work. Select a step status to see the reason. In-progress jobs pulse gently unless reduced motion is enabled.
- **Needs attention** highlights urgent work across open jobs, including blocked steps, crew conflicts, material delays and overdue replies. **View all** and the bell open the complete list of reminders.
- **Dispatch** shows today's stops and tomorrow's schedule. Select a project to see its blockers and visit details. The four filters count affected projects across all open jobs, including jobs outside the lobby board. New demos have at least three timed stops per day for nine weeks, including weekend service visits. Opening Dispatch in an older, recognized demo fills the upcoming schedule for matching sample jobs and preserves existing appointments. If you later clear a day, **Add sample stops** can refill the gaps.
- **Crew** below Customers opens the office directory. Add or edit individual names, phone numbers, email addresses and default roles. Select a person’s job count to see their active assignments. In older demos, **Settings → Fill sample assignments** lets you preview missing assignments for matching example jobs before applying them.
- **Jobs** supports search, grouping by phase and History. Inside a job, open **Crew & dates** for the proposed dates and scheduled start. Select a step’s assignee or visit time to change it. The current step shows **Start**, **Resume** or **Mark complete**. Use its three-dot menu to report a delay, post an update, edit or reorder the step, or mark it complete directly. A partial handover requires a follow-up owner, date and note.
- **Calendar → Week view** shows a weekly grid or a daily agenda on a phone. Select a visit to edit its status or duration. Review overlapping visits before accepting a conflict.
- **Materials** opens on outstanding orders. Choose **+ Add**, select an open job and enter the item and quantity. Use **To order** for a planned purchase or **Ordered** to record an existing purchase. Group by supplier or job. Switch to **Received** or **All** for earlier deliveries.
- **Customers → Quotes** includes a draft calculator for the office's own rates. Use **Use estimate** to apply the result to a draft. Approved changes can link to a public step, release an order and flag affected dates for review.

## Personalize the dashboard

Choose **Dashboard → Customize** to edit the dashboard in place. Drag a widget to move it, pull an edge to change its width or height, or drag a corner to change both. Nearby widgets adjust as you drag. Wider lists show more columns. Taller Active jobs widgets show more jobs while keeping the rows compact. On phones, widgets stack in one column. Drag the top grip to reorder them and the bottom edge to resize them.

Drag a widget to **Drop here to start a new row** to keep it below the others. Use **×** to hide a widget. Open **Widgets** to restore it, set exact sizes, move it to a new row or choose **Reset defaults**. Optional widgets include **Lobby display**, **Customer replies**, **Materials due**, **Crew gaps** and **Pending approvals**. Choose **Save layout** to keep the changes in this browser, or **Cancel** to discard them. Editing the layout preserves job priority and the TV board.

By default, **Today’s schedule** takes up two-thirds of the desktop row beside **Needs attention**. A wide schedule groups the selected day’s events into **Morning**, **Afternoon** (from noon) and **Evening** (from 5 PM). All-day events appear below the timed visits. Narrow schedules show a single chronological list.

## Reuse previous entries

Type part of a saved value in an editable field or click an empty field. Press **Alt + ↓** for available suggestions, including dates, times, quantities and recent searches. Use **↑** or **↓** and **Enter** to select a value, or press **Escape** to keep typing. Selecting a suggestion changes only that field. Check quantities, dates and contact details before saving.

Suggestions come from saved records for the same kind of field. Canceled edits, failed saves and undone additions stay out. Conversations use the same sender, job and channel. Search history stays in memory for this tab. Company settings keep up to five prior values per text field. File pickers, bulk imports and fixed-choice controls retain their own controls.

## Import a Google or Apple calendar

1. In [Google Calendar on a computer](https://support.google.com/calendar/answer/37111), open the calendar’s menu and select **Settings and sharing → Export calendar**. Extract the .ics file if the download is a ZIP. In [Apple Calendar on Mac](https://support.apple.com/guide/calendar/import-or-export-calendars-icl1023/mac), select one calendar and choose **File → Export → Export**.
2. In the office view, open **Calendar → Import calendar** and choose one .ics file. Review dates, local times and warnings. Select individual events, **Today onward**, or **Select all**.
3. Choose **Import selected**. The calendar opens on the first imported date. **Undo** reverses the batch. Appointments start as **Office only**. Open one to link it to a job and assign crew. Check the notes and visibility when linking work.

The browser processes the file locally. Import makes a one-time copy. Reimporting skips previously imported event IDs and occurrences, including ones edited since the first import. It does not synchronize edits or deletions. The limit is 5 MB and 5,000 events. Common repeating events become individual appointments. Open-ended series cover up to a year from today or the future start. Multi-day events appear on their first day. Review the warnings for unsupported rules and dates.

## Explore the homeowner timeline

Choose **Office → Homeowner** and select Maple Fern. The header keeps the current phase, public progress and next confirmed visit visible while you browse. Select an illustration to explore a phase. The second track lists that phase's steps. Use the arrows, keyboard or horizontal scrolling to explore. Advancing past the final step in a phase opens the next one.

The homeowner menu contains **Project** and **Quotes**. Select **Concrete pad** on the project timeline to open the approved note and photo. Use **Jump to current step** to return to the tile drop-off and see preparation instructions. **Ask about this step** opens an email question with the step name as its subject. Use **All visits** for additional appointments when available.

## Choose the display theme

Use the moon or sun in the Office toolbar or open **Settings → Dark mode**. The change saves immediately and updates the office, crew and homeowner views. The TV and its preview always use a dark navy background with a subtle wave pattern. Choose **Preview lobby display** in Settings to see the TV layout. Switching the theme leaves unfinished company edits in the form. **Save settings** saves those edits separately.

New demos and older backups without a theme start in light mode. The preference survives reloads, backups and demo resets. If the TV tab was already open before this version was installed, refresh that tab once to load the new display code.

## Demonstrate the lobby board

1. Select **Lobby preview** at the top of the dashboard. Job addresses are shown by default. Turn off **Show job addresses** to use anonymous labels on every TV. Assigned names stay visible. Choose **How to cast**, select **Windows** or **Mac**, then **Open TV display**. Share only the separate lobby tab or window. Keep both tabs open in the same browser profile and the laptop awake.
   - For [Google Cast](https://support.google.com/chromecast/answer/3228332?hl=en), open the new tab in Chrome and choose **⋮ → Cast, save, and share → Cast → Sources → Cast tab**. Select your TV.
   - For [Apple TV on a Mac](https://support.apple.com/guide/mac-help/stream-video-and-audio-with-airplay-mchld7e543a0/mac), drag the lobby tab into a separate window. Use **Control Center → Screen Mirroring** to share that window or extend the display.
   - For HDMI, extend the desktop using [Windows + P](https://support.microsoft.com/en-us/windows/hardware/display-graphics/how-to-use-multiple-monitors-in-windows) or [Mac display settings](https://support.apple.com/guide/mac-help/displays-settings-on-mac-mh40768/mac). Move only the lobby window onto the TV.
2. In the office tab, drag **86 Heron Point Lane** into **Active Jobs**. On a phone or keyboard, use the plus button. Four other projects are already on the board.
3. Choose **Assign crew**. Select a crew member or enter a new name. The optional role starts with the last role you saved for that person. Use **+ Add** to include more people, then **Save assignment**. Select an assigned name to change their role for this job. The first person is used for scheduling when a job needs a lead. Assign individual steps separately by selecting the name on a step.
4. Drag Bramblewood ahead of Maple Fern or use **Move up** in its card menu. Remove a card and use **Undo**. Removing a card keeps the job and history. Archiving the job also removes it from the board.
5. Open a job’s three-dot menu and select **TV display settings** or its current anonymous label. Edit the fallback label, milestone or activity. Pool illustrations are off unless selected for a job. Check names and labels before casting.
6. Open Messages on the laptop. The display stays on the ordered board. Maple Fern starts at **10 of 16** for office staff. Homeowners see **7 of 13** and the lobby shows **54%**. The three ordering tasks are internal.

The lobby keeps a fixed grid of three columns and two rows. Jobs fill the grid from left to right. The seventh job starts at the top left of the next page. A brief fade marks each page change unless the device prefers reduced motion. The dashboard confirms when the local lobby tab responds. Check the physical TV to confirm casting.

Pages rotate every 12 seconds by default. To change the interval, open **Settings → Lobby display**, enter **Seconds per page** (5–120 whole seconds) and select **Save timer**. The new interval applies to the preview and any open TV tab in the same browser profile.

Each card shows the phase, current or upcoming activity, latest completed public step, named job assignments with the lead first, and public progress. If no public completion has a date, **Completed** shows the last finished public step in checklist order. Long rosters cycle through names. The generic in-house assignment stays hidden. A job with no assignments displays **Unassigned**. The display receives the chosen heading, roster names, preset activities, optional illustration code, status, counts, theme, page interval and refresh time. It excludes customer names, contact fields, custom task titles, photos, appointments and private notes. The editing tab refreshes it on save and every 12 seconds. After a minute without a refresh, the display warns that updates are paused.

## Walk through a project

- **Office.** Open a job by address. Edit proposed dates and confirm the scheduled start independently. Moving the start flags related visits and orders for review. Use **Materials** for editable item suggestions, quantity, unit, supplier, order, delivery and installation details. Use **History** to record handover and archive the work. Search archived jobs by address, product, serial number or supplier. Try **TW27-63851** for a replacement pump or **SB-4186** for a tile lot.
- **Crew.** Choose **Switch view** in the upper right. Select **Crew** and an assigned person, then **Open view**. Choose **Jordan Lee** to see the afternoon backfill visit at Larkspur Hollow on the first day. Open Today, My jobs or Calendar. Report a delay, update an assigned visit or submit a photo and note for office review. A change to a locked start needs approval.
- **Office review.** Return to Office. Open the dashboard bell and choose **Crew updates**, review the submission, select the photos to share and edit the customer caption. For exactly two selected images, optionally enable the Before and After comparison. Preview and publish. The original submission stays private. Messages keeps customer questions open until an explicit reply or **Handled**.
- **Homeowner.** Choose **Homeowner** and Maple Fern from the view selector. The timeline shows all shared steps grouped by phase. Unfinished steps are gray and the current phase and step pulse unless reduced motion is enabled. Choose **Concrete pad** to see an approved photo, note and the next step. Ask about the step to start a message. **Preview project** from an office contact is read-only and leaves unread counts unchanged.
- **Quotes.** In the homeowner view, inspect the pending waterfall lights add-on. Acceptance changes the project total from $68,500 to $70,850 and releases the associated order once. Declining keeps the original total. Use the office customer's **Quotes** tab to prepare a new revision or scope change.
- **Customer questions.** Homeowners can ask about a step or a quote. Each question arrives as a simulated email in **Office → Messages → Needs reply**. The office can choose SMS or email for replies, quotes and shared updates. Reopen a simulated delivery preview from the office conversation or **Messages → Sent**. The simulation stays in this browser.
- **Progress messages.** Completing the last public step in a milestone queues one simulated email. Undo cancels it. The simulation runs while the editing tab is in Office or Crew view, after a short delay. Use the customer’s **Messages** tab in Office to preview email or SMS, pause automatic summaries and review pending deliveries.
- **Email signature.** In **Settings → Company**, enter a multiline signature or leave it blank to use the sign-off, sender and contact details. Progress emails show the project address, completion percentage, next steps and a link to the homeowner view. SMS uses the sender name only.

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
