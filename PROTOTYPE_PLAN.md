# Patriot Pools prototype plan

See the [refactor implementation plan](IMPLEMENTATION_PLAN.md) for the build order, code changes, acceptance tests and rollback steps.

The [demo walkthrough](README.md) covers the implemented prototype. Code links with line numbers in this review refer to the original single-file version at `5b1afea`.

**First demo goal** — The owner casts the dashboard to the lobby TV once. From his laptop, he drags a job into **Active Jobs**, assigns two crew members and moves the job to the top. The TV updates while he continues working privately on his laptop.

The current [prototype](index.html) stores records and files in one browser. Its persona switch lets the team test all three views locally. Email and SMS sends are simulated. The plan below keeps that demo workflow and identifies what it takes to use the app across devices.

## 1. Manage Active Jobs from the laptop and display them in the lobby

### 1A. Build the board and TV view first

Use **one ordered board with two views**. The owner clicks **Open lobby display** and casts just that browser tab, or places the display window on an extended screen. The original tab stays available for editing. If the equipment only mirrors the entire desktop, private laptop activity will also appear on the TV. Check this with the actual casting setup before using customer data.

| Laptop dashboard | Lobby TV |
| --- | --- |
| Search **Available jobs** on the left by customer, address or job number. Drag a card into the large **Active Jobs** area on the right. | The new card appears in the chosen position with a public project label, phase, progress and crew label. |
| Click **Assign crew** on the card. Select one or more people, a saved crew or a subcontractor. Mark the lead, remove a member or change the next task’s assignee in place. | The crew label updates when saved. The picker and individual names stay on the laptop. |
| Drag a card higher to raise its priority. Update the next task or mark it complete without opening the job. | The TV follows the saved order and progress. It stays on the board while the owner opens a job, views a quote or answers a message. |
| Drag a card back to Available or choose **Remove from board**. Offer **Undo**. | The card disappears. The job, assignments, dates and history remain intact. |

**Make the common actions fast**

- Highlight the entire drop area, show where the card will land and save on drop. Provide **Add to Active Jobs**, **Move up** and **Move down** for keyboard and touch. Keep new jobs visibly **Unassigned** until staffed. No job form or confirmation dialog is needed for routine moves.
- Make the board order the priority order. Keep urgent tasks and material reminders pinned to their job on the laptop. Preserve automatic **Needs attention** alerts and checklist order.
- The [current dashboard](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L1224) counts every unarchived job as active. Store the owner’s selection as an ordered list of unique job IDs. Initially offer all open jobs in Available and start the lobby board empty. Hide selected jobs from Available, keep all jobs searchable in Jobs and remove archived jobs from the board.

**Design for a TV that stays on all day**

- Use a full-screen 16∶9 layout with large, high-contrast text, clear status labels and no menus or editing controls. Start with six cards per page. Rotate additional pages automatically, show the page count and keep the text large. Test readability from across the lobby.
- Show only approved display fields. For example, **Pool 024 · Tile & coping · 75% · Crew A**. Default to a job number and a crew alias. Keep customer names, addresses, contact details, prices, free-text notes, messages, photos and private tasks off the TV. Let the owner preview the exact display on the laptop.
- For the prototype, serve both tabs from the same local web address in the same browser profile. Refresh the display on saved changes and reconnect. Keep the display tab read-only and separate from persona changes. Show the last successful refresh and a clear warning if updates stop. Reload directly into the lobby view without showing office screens.

**First walkthrough** — Use the sample jobs and the owner’s actual TV. Aim to add a job and assign two people in under 10 seconds without leaving the dashboard. Verify the cast reflects a saved change within two seconds. Reorder, remove and undo, then open a private message on the laptop. Verify the TV stays on the public board. Reload both tabs, try seven jobs and check that every card is readable and appears once per rotation.

### 1B. Connect the board to job pages and scheduling

| Area | Proposed behavior |
| --- | --- |
| Job page | Replace expanding job cards with a searchable list and a dedicated page at `#/jobs/{id}`. Show the address, customer, lead, dates, progress and next task at the top. Keep steps, materials, notes, visits, updates, quotes and history within reach. Link to the page from Dashboard, Calendar, Customers and the crew’s Today screen. Back restores the previous filter and scroll position. |
| Assignments | Reuse the board’s crew picker and show the lead, all assigned members and any unassigned tasks. Seed a reusable roster from existing names. Changing the job crew preserves explicit task assignments and flags any mismatches for review. |
| Dates | Keep **Proposed start**, **Proposed end** and **Scheduled start** separate. Reject an end before the proposed start. Let the office confirm a different start date. Create or update one linked calendar entry and flag affected visits or deliveries for review. Keep the original proposal visible. |

**Demo check** — At 740 Maple Fern Way, assign a lead and give “Drop off tile” to a different crew. Propose June 3–14, then confirm June 6. Reload and verify both assignments, the original dates and a single June 6 start on Calendar. The TV should still show the public project label.

## 2. Connect crew updates to warranty history

- **Crew jobs.** Include jobs where the worker is a member of the assigned crew, the lead or a task owner. Keep existing completion, notes, photos and delivery actions. Let the crew flag a blocked task with a reason for the office. Show the reason on the laptop only. Keep pricing and other crews’ assignments under office control.
- **Step updates.** When a crew member taps **Add a photo** or **Post update** from a step, preselect that step. From the job, offer a step picker and a general project update option. Let the crew attach multiple photos and a note. Send everything to the office for review before sharing with the homeowner.
- **Crew calendar.** Let crews add and reschedule their own visits on assigned jobs. Identify ownership by worker and task IDs. Show other visits at the same site as read-only context. A proposed move to a locked start goes to the office for approval. The original date stays in effect until approved.
- **Material orders.** Capture quantity and unit, supplier, needed-by date, linked task and order reference. Keep the existing To order → Ordered → On site workflow. Suggest product names from recent and archived jobs as the user types. Always accept new names without catalog setup. Preserve older quantity text such as “18 panels + gate.” Record the actual product installed, installation date and model, serial or lot number where relevant.
- **History.** Expand the existing Archived filter into a searchable History view. Find a job by customer, address, completion year, material, supplier or serial number. Open a read-only record with dated work, crew, material, photo and approval details. Make archiving the normal closeout action. Allow the office to reopen work while retaining the earlier record.

**Demo check** — In the mobile crew view, move a visit, confirm delivery of 12 boxes of glass waterline tile and complete the assigned task. Verify the office sees the changes and another crew cannot edit the visit. Record the installed tile and close the job. Search “glass waterline tile” and recover the supplier, quantity and installation record without reopening the job.

## 3. Get approval for changes in scope

Extend the current quote and customer Accept/Decline flow. Link each add-on or scope change to the accepted base quote. Show the customer the work added or removed, price difference, revised total, schedule impact and attachment. Send the exact revision selected by the office.

Keep proposed work out of the committed total, work list and material orders until approval. Record the revision, decision, customer, time and optional decline reason. Notify the office and retain the original quote. Revise through a new version, prevent approval of superseded versions and apply each accepted change once.

**Demo check** — Use the [sample waterfall lights](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L990), which already appear in the [materials list](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L1016). Link the $2,350 add-on and its material to the $68,500 pool quote. While pending or declined, the total stays at $68,500 and the lights stay off the order reminders. Acceptance releases the order reminder and brings the total to **$70,850** exactly once, even after a repeated click or reload.

## 4. Give homeowners a detailed project timeline

### 4A. Show where the project stands

Make the timeline the centerpiece of the customer’s [Project page](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L2565). Start with the current milestone, what the crew last completed, what happens next and the next confirmed visit. Keep the overall count of customer-visible steps. Use a vertical timeline on phones with the current milestone expanded. Let homeowners open any earlier or later milestone without losing their place.

The office can adapt this starting template to each job, rename steps in plain language and put them in the order the crew expects to do them.

| Major milestone | Smaller steps a homeowner can explore |
| --- | --- |
| Planning & permits | Confirm the layout → Submit permit application → Receive approval |
| Excavation | Mark the pool outline → Dig the pool → Prepare the base |
| Structure & utilities | Set steel reinforcement → Run plumbing → Pressure-test lines → Complete electrical work → Form the pool shell |
| Decking & finishes | Pour the concrete pad → Deliver tile → Install tile and coping → Apply the pool finish |
| Startup & handover | Set up equipment → Fill the pool → Start equipment → Walk through pool care |

Show each milestone’s completed step count. Label each step **Completed**, **In progress**, **Up next**, **Waiting** or **Upcoming**. Mark work in progress only when the crew or office records that it started. If work overlaps, show all active steps. Display a customer-facing explanation for delays when available. If nothing is scheduled, say **Date to be confirmed**. Keep the final handover distinct from finishing the last listed task.

### 4B. Open any step for details

Tap the whole step row to open a detail panel on desktop or a full page on mobile. Show a photo thumbnail and update count on rows with shared photos or notes. **Back to timeline** returns to the same expanded milestone and scroll position.

- **What this step involves** — Give a short explanation, current status and actual completion date or confirmed appointment when known. Make future steps useful even before the crew posts an update.
- **Photos and notes** — Show dated updates for this step, newest first. Let the homeowner enlarge each photo, move through the gallery and return to the note. If nothing has been shared, say so and keep the step description visible.
- **What happens next** — Show the next step, any preparation the homeowner needs to do and a link to its details. **Ask about this step** opens the existing conversation with the step name included.

### 4C. Connect crew work, customer updates and notifications

1. **Link updates to the right step.** The [current update record](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L1997) links photos and text to a job. Add a stable step ID to that record and a milestone ID to each step. Reuse the same update in the timeline and [Updates feed](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L2599). Keep older unlinked posts in the feed until the office assigns them. Renaming a step must preserve its photos.
2. **Review before sharing.** Let the office select photos, edit the homeowner note and preview the result. Keep crew instructions, drafts, internal tasks, private visits and other customers’ data out of step details, photo links, messages and progress counts. Keep these homeowner details off the lobby TV.
3. **Automate milestone email.** On completion of the last visible step in a milestone, queue one summary with what finished, what comes next and a link to that milestone. Preserve per-job pause, preview, missing-address handling, retries, manual updates and SMS. Use the same visibility rules in every channel. Label simulated sends clearly.

**Customer walkthrough**

- Open the Maple Fern sample in the customer view. Verify **7 of 13 steps complete**, **Concrete pad** completed and **Drop off tile** up next. Link the existing [concrete pad photo](sample/concrete-pad.jpg) and curing note to the completed step. Check that the homeowner can enlarge the image and return to the same timeline position.
- Post a new tile delivery photo from the crew view. Verify it stays private until the office shares it, then appears only under the correct step and in Updates. Check that the gate code, unshared photos and internal ordering tasks remain private.
- Mark delivery complete. Verify installation moves up next, the counts change once and the timeline retains earlier work. Finish the milestone, reload and retry. Verify one email matches the timeline and SMS still works in the existing conversation.

## 5. Page-by-page review and recommended changes

This review covers the [office, crew and customer navigation](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L1075) in commit `5b1afea`. The walkthrough used the local prototype with sample records in Chrome at desktop and phone widths. The proposed lobby display and detailed timeline are covered in sections 1 and 4. The observations below describe the current app.

### What to fix first

Keep the lobby board as the first demo. Make these corrections alongside the relevant work so the new features inherit reliable behavior.

1. **Before connecting the board to job pages**, make every link open the selected record. After searching Jobs for Bramblewood, selecting Maple Fern on the dashboard still showed Bramblewood. [The current shortcut](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L1116) looks for a card inside the filtered list. Open by job ID and restore the original search, tab and scroll position on Back.
2. **Before enabling customer approvals**, make the preview match the saved quote. Editing the lights quote to $3,456.78 and immediately choosing **Send to client** produced a draft for $2,350. [Send bypasses Save](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L2029) and the [message template](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L1908) can select a different quote. Save the selected revision first, then preview its title, exact amount including cents and attachment together.
3. **Before automating notifications**, separate publishing from sending. Editing a crew note in the [message composer](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L1955) left the original wording visible in Updates. Sending that update also cleared an unanswered customer question. Publish only the reviewed text and photos. Clear [Needs reply](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L2537) only on a direct reply or an explicit **Handled** action.

### Office

The [main navigation](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L2654) switches between six screens. Customer details have their own tabs. Jobs expand in place, and most edits open dialogs. Keep assignment, priority and completion controls on the dashboard. Open the job for scheduling and work history, and the customer record for conversations and approvals.

| Page | Current friction | Recommended change |
| --- | --- | --- |
| [Dashboard](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L1229) | **Waiting on you** counts messages and quote decisions but opens Messages. Clicking anywhere on some alert rows can mark materials ordered or archive a job. | Put Active Jobs first. Give **Needs reply**, **Quote decisions** and **Crew updates** separate links to the matching items. A row opens details. Only its labeled action changes data. Offer Undo for accidental changes. |
| [Jobs](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L1359) | The heading says **Work to do**. Search expands every match. **Hide completed** hides individual steps. A job with no steps can read as complete on the dashboard. | Use **Jobs** and **Hide completed steps**. Keep search results compact. Show lead, next action and scheduled date. Distinguish **No steps yet**, **In progress**, **Ready for handover** and **Archived**. |
| [Job steps, materials and notes](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L2088) | An eye icon controls what customers see. Tapping **On site** can [cycle a delivery back to To order](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L2055). Crew sheets include site instructions even when the recipient field is blank. | Label each step **Customer visible** or **Internal**. Separate status from actions such as **Mark ordered**. Put corrections under Edit. Require a named recipient and preview the crew sheet before sharing. |
| [Customers](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L1755) | Customer rows come from jobs. **New customer** creates an open job with a checklist by default. A waiting message replaces the address. | Make **Save contact** and **Start a job** explicit choices. Keep the address beside the name and reply indicator. Let the office find a returning customer’s current and past jobs without duplicating contact details. |
| [Customer overview](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L1803) | Contact, notes and materials push the project down the phone screen. The contact editor also exposes job deletion. | Lead with the next visit, outstanding decision and **Open job**. Link to the job’s Materials and Notes tabs. Keep contact editing separate from job closeout. Open the specific quote or update from an alert and acknowledge only the item reviewed. |
| [Calendar](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L1481) | On desktop, **+ more** opens New appointment. On a phone, changing months can leave the previous day’s agenda visible. An unordered item can say **Arrives**. | Selecting a date or **+ more** should show that day’s full agenda on either device. Give **Add appointment** its own button. Reset the day when changing months. Label material deadlines **Needed by** until delivery is confirmed. |
| [Appointment editor](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L1519) | Changing a Maple Fern visit to Bramblewood retained the Maple Fern step and access instructions. | Choose job, then step, then crew. On job change, clear incompatible selections, reload the site instructions and show the address and crew beside Save. |
| [Messages](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L2262) | Opening a conversation leaves the inbox. Back leads to All customers. Switching tabs loses an unfinished reply. Text and email use a separate composer. | Keep one conversation with an **App / SMS / Email** selector, recipient and saved draft per job. Show **Simulated** before sending. Return to the same filtered inbox and position after replying. |
| [Settings and preview](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L2298) | Selecting a role changes the saved persona before **Open this view**. **See what the customer sees** can affect unread counts and allow quote decisions. | Separate the interactive demo switch from a read-only customer preview. Give preview a clear **Return to office** action that restores the same customer tab. |
| [Imports](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L2323) and [backups](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L2442) | Pasting jobs can create a job called “Address” from a header and mark “Incomplete” as done. Restore clears existing files before all replacements have loaded. | Reuse the customer import preview for jobs. Detect headers, match whole status values and offer Undo. Validate records and attachments before replacing data. Report missing files and separate reset from everyday exports. |

### Crew

| Page | Current friction | Recommended change |
| --- | --- | --- |
| [Today](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L2470) | The first open step for each job appears separately from visits, warnings and deliveries, even when unscheduled. Undo can turn **Next up** into **To do**. | Group today’s stops by time and address with site instructions and materials beside the step. Separate **Later** and **Unscheduled**. Keep recently finished work available for photos. Undo should restore the previous step order and statuses. |
| [My jobs](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L1328) | The card can show another crew’s next step even under **Your steps here are finished**. | Show **Your next step**, the worker’s remaining count and next visit first. Keep the full site checklist available under **All work**. |
| [Calendar](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L1504) | A visit or delivery opens the general job card. The worker has to locate the item again. | Open the specific visit or material with its time, assignment and directions. Show **Edit my visit** or **Request change** as appropriate. Return to the selected day. |

### Homeowner

| Page | Current friction | Recommended change |
| --- | --- | --- |
| [Project](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L2575) | On phones, Questions appears before the plan. Maple Fern shows 2 of 4 steps here and 5 of 7 in the [progress text](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L1904). Quillan Ridge reports completion with a steel inspection still scheduled. | Put the current milestone and next confirmed visit first. Use the same customer-visible steps for the timeline, SMS and email. Label the count **Steps complete** and show pending inspections until handover. |
| [Updates](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L2599) | Opening Messages first can clear a new update’s [unread indicator](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L2555). The feed lacks step names. | Track unread updates independently. Show the milestone, step, date and photo count. Open the selected update and provide **View step** back to the timeline. |
| [Messages](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L2515) | A text-only update can say **Photo update sent**. Its link opens the whole feed. | Use the step or update title and link to that exact post. Label the reply channel, carry the step name into the draft and preserve it while the homeowner checks photos. |
| [Quotes](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L2612) | The decision buttons appear before a scope breakdown. [Undoing a decline](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L2640) leaves the reason in Messages. | Open **Review changes** before confirmation. Show scope, price and schedule impact together. Let the homeowner ask a question first. Save the decision and reason together and show a dated receipt. |

### Make common actions faster

- **Load details on demand.** In a local test with 100 sample jobs and every card collapsed, [Jobs](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L1334) still built all 1,400 step rows. Search the underlying records, render only matching summaries and build the checklist when a job opens. After an assignment, update the affected row and counts while preserving focus.
- **Make actions easy to reach.** At 390 pixels wide, **Send us a message** was 173 pixels tall and **Send to crew** exceeded 230 pixels. Give [icons inside buttons](https://github.com/cameronhamilton/patriot-pools/blob/5b1afea57aea083b254d3301495f4aa9f0aa1bcf/index.html#L1723) a consistent size and keep a comfortable tap target. Use keyboard-accessible links and buttons for dashboard cards, calendar days and list rows.

### Checks for the next walkthrough

- **Office** — Filter Jobs to Bramblewood, go to Dashboard and open Maple Fern. Verify the correct address and instructions. Back should return to Dashboard. Reopening Jobs should restore the Bramblewood filter.
- **Quotes** — Edit the lights amount, choose Send and compare the preview with the saved revision and the homeowner’s approval screen. Repeat with a second draft on the same job.
- **Crew** — Open a visit, complete its step, undo it and attach a photo. Confirm the original next step returns and the photo reaches the office for review.
- **Homeowner** — Leave a question unanswered, publish an edited update, then open Messages before Updates. Confirm the office still sees the question, the homeowner still sees the update badge and only the approved content appears.
- **Across screens** — Use a keyboard to open dashboard cards and list rows. On a phone, verify the current step is visible without scrolling past contact controls.

## Before a live pilot

- **Preserve data throughout the prototype work.** Update loading, backup, restore and exports as fields are introduced. Test an older backup and round-trip the roster, Active Jobs order, display labels, milestones, step updates, history, approvals and attachments. Keep warranty records independent of the current 200-message log limit.
- **Verify across devices.** Move records and files to shared, backed-up storage with sign-in, role checks and customer access limited to the correct job. Test a crew phone updating an open office dashboard and a homeowner opening their project link on a separate device.
- **Enable real delivery.** Connect a background email sender and SMS provider. Track queued, sent and failed messages, retry safely and honor channel preferences. Test with designated recipients before enabling customer sends.

## Optional follow-up — initial quote calculator

Review representative completed estimates with the office to identify pricing inputs and exceptions. Trial editable quantity × rate lines for the pool, decking, equipment and options. Show assumptions, exclusions and the subtotal. Compare results against past quotes and explain differences before using the calculator to create an office-reviewed draft.

## Decisions to validate in the walkthrough

The plan treats Active Jobs as a selection the owner controls. Confirm which project and crew labels visitors should see, how many jobs usually run at once and whether the laptop can cast a single tab.

The plan treats the locked date as the job start, “order amount” as quantity and unit, and phase completion as the email trigger. Confirm whether the office also needs material costs, which visits crews may move directly and whether customers prefer a weekly digest.
