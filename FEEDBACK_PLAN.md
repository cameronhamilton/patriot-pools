# Patriot Pools user feedback plan

December 30, 2026 · Compact office dashboard

**Next milestone** — An office coordinator can prioritize a job, assign its lead and next task, confirm the start, and see a crew update without losing sight of the board.

The compact dashboard includes a customizable grid with optional materials, crew and approval widgets, field suggestions, an address visibility control for the TV and casting instructions for Windows and Mac. The office calendar includes sample events and imports Google and Apple calendar files. The proposed changes below build on those features. The [existing prototype walkthrough](README.md) describes what can be tried now. Keep the 68 px desktop rows, optional dark mode, collapsible sidebar and mobile navigation. Use the selected job page for detail.

## Decisions to validate with the office

- **Always visible.** Assume staff need a private board while working in another screen. Offer a pinned summary on the same laptop and a read-only full board for a second screen. Keep the public lobby display separate. Confirm which setup staff use most before refining the layout.
- **Assignments.** One job lead coordinates the project. A crew can include several people. Each task can have a different owner. A new lead does not automatically take over existing tasks.
- **Materials.** Autocomplete now suggests saved values for each field. Staff can always type a new item without setting up a catalog. Never carry a previous order quantity forward automatically.
- **Customer communication.** Send one progress email per completed public phase. Keep SMS available for manual messages, links and updates. Do not turn on automatic texting.

## 1. Office priorities and assignments

Start here. These changes make daily work faster without adding another dashboard.

| Feedback | Current behavior | Proposed change | Acceptance check |
| --- | --- | --- | --- |
| Quick assignment per project and task | Crew initials open a form for the team and lead. The name under the next step opens the owner form. Dispatch already offers an inline picker. | Show a short lead name and crew count in the Crew column. Give the lead and step owner separate inline pickers, clear **Unassigned** labels, and Undo. Keep the full team editor available. Reuse the same assignment rules on job pages and in Dispatch. | Set Marcus as lead and Jordan as task owner without leaving the board. Change just the owner. Only unfinished visits following that owner move with it. Independently assigned visits, completed work and unrelated steps stay unchanged. Undo restores the previous assignment. |
| Drag jobs into priority order | Available jobs can be added, reordered and removed. The compact grip is easy to miss. | Keep a subtle grip visible on desktop. Highlight the insertion line and drop area during drag. Keep **+**, **Move up**, **Move down** and **Remove from board** available for touch and keyboard. | Add Heron Point Lane, move it above Maple Fern, filter, reload and verify the order on both screens. Remove it and undo. The job and history remain intact. |
| Keep project status visible | The full dashboard disappears on navigation. The lobby tab independently shows approved public data. | Offer **Pin board** on office pages. Show priority, job, step status and owner in a narrow panel. Let staff open a read-only office board on a second screen without taking the editor role. On small screens use a drawer. Show when data was last refreshed and warn after a minute without a heartbeat. | With Messages open, update a job in the editing tab. The office monitor updates without taking editing control. Test reconnection, date rollover and unsaved forms. Check that the TV shows assigned names, hides generic crew labels and excludes messages and internal tasks. Turn off **Show job addresses** to replace addresses with anonymous labels. |

**Status rule.** The dot explains the current step. The risk counter covers every open job, including later steps and jobs outside the priority board. Make the counter open the affected jobs with the specific reason. Keep the short pulse for changes only and honor reduced motion.

## 2. Job page, scheduling and warranty history

Keep the existing job URLs. Make the most frequently checked details visible before anyone opens a form.

| Feedback | Current behavior | Proposed change | Acceptance check |
| --- | --- | --- | --- |
| One page per job, clear ownership | Each address opens a dedicated job page. Team details are under **Crew & dates**. | Use the same page from Dashboard, Jobs, Calendar and search. Show lead, crew and next task owner at the top. Let staff change any task owner beside the task. Preserve the selected tab and return position. | Open the same project from two entry points, reload its direct link and change a task owner. Dashboard, job page and crew view agree. |
| Proposed and locked dates | Proposed start and end and a separate scheduled start already exist. | Show **Proposed start → end** beside **Confirmed start**, with **Not scheduled** until confirmed. Confirm or reschedule explicitly. Show the impact on visits and orders before saving a move. | Propose March 1–20, confirm March 4, then reschedule to March 6. The proposed range remains March 1–20. Verify the calendar, history, conflict warnings and review flags. |
| Ordering materials | Free-text names, previous-name suggestions, quantity, unit and pending amounts exist. | Put item, quantity and unit together. Suggest recent matching names, ignore duplicate capitalization and allow a new name. Keep supplier, order reference, needed-by date, receipt and installation details with the job. | Order 12 boxes of a new tile. Reuse its name on a second job with 8 boxes. Confirm independent quantities. A pending quantity needs a follow-up date and appears for review. |
| Recall prior jobs for warranty | **Jobs → History** searches archived jobs and saved closeout materials. Toolbar search covers open jobs only. | Add labeled **History** results to quick search. Open the matching installation record with supplier, quantity, model, serial or lot, dates and available documents. Keep prior closeouts intact after reopening. | Search by address, pump serial **TW27-63851** and tile lot **SB-4186**. Find the matching material without browsing every job. Reopen, edit and close again. Verify both original records and backup restore. |

## 3. Crew workflow on a phone

Crew already have **Today**, **My jobs** and **Calendar**. Keep edits within the selected worker’s assignments.

- **Calendar.** Put the visit time, address, owner and update action together. Allow the worker to move their own unlocked visit. For a locked start, show **Request change** and the pending decision. The confirmed date stays in effect until office approval.
- **Jobs.** Put the assigned step first. Surface start, complete, report delay and submit photo or note. Show what gets sent for office review and what stays internal.
- **Check.** As Jordan, move an unlocked visit, request a locked change, then block and resume a step. The office sees the correct owner, reason, appointment and history. Another worker cannot change that assignment. The customer sees only approved information.

## 4. Customer communication and decisions

Build on the existing homeowner portal, quote revisions and message previews. Test these together because an approved change can add work, adjust timing and affect public progress.

| Workflow | Proposed change and acceptance check |
| --- | --- |
| Phased progress | Keep the illustrated phases and step track. Prioritize **Current phase**, **Next visit** and **What to prepare**. Maple Fern should show 7 of 13 public steps while the office counts 10 of 16. Internal ordering, private notes and unapproved photos stay private. |
| Automated progress emails | Make the existing simulated queue, pause, retry and missing-address states easy to find. Completing the last public step queues one summary. Undo cancels a pending send. Internal tasks, reloads and retries must not duplicate it. |
| Add-ons and scope changes | Put the changed scope, amount, revised total and schedule impact beside **Approve** and **Decline**. Record the decision against the exact revision. Approving the $2,350 lighting change moves $68,500 to $70,850 and releases linked work and materials once. Declining leaves the original total intact. Superseded revisions cannot be accepted. |
| Keep SMS | Retain the SMS option alongside email, recipient preview, project and quote links, and message history. Test an SMS update and a customer reply. A progress email must not mark an unanswered customer question as handled. |

## Validation and rollout

1. Walk through each numbered section with the office or crew member who uses it. Start with the assignment and priority exercise. Record where someone needs help, then revise the control before adding more screens.
2. Check 1280 × 720 desktop and 390 px phone layouts, light and dark, expanded and compact navigation, keyboard and touch. Run the [existing browser and unit tests](README.md#development-checks) plus regression tests for each acceptance check. Test casting on the actual lobby TV.
3. **Separate production work.** The current app stores data in one browser profile. Roles, customer approvals and message delivery are simulations. Using separate crew phones and homeowner devices requires authenticated, job-scoped access and synchronized storage. Real messaging needs a durable delivery queue, verified recipients, channel preferences, opt-out handling, duplicate prevention and delivery records. Validate with test recipients before enabling external sends.

### Implementation references

- [Dashboard](app/board.js), [assignment forms](app/office.js), [Dispatch](app/features/dispatch.js), [editing and refresh](app/main.js), [public display](app/lobby/display.js)
- [Job pages](app/features/work.js), [materials and history](app/features/materials.js), [crew](app/features/crew.js), [calendar](app/features/schedule.js)
- [Customer timeline](app/communications/portal.js), [message queue](app/communications/messages.js), [quotes](app/communications/quotes.js), [approval and delivery rules](app/communications/rules.js)
