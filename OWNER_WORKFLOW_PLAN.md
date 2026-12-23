# Patriot Pools | Owner workflow plan

**Plan based on [23ddc63](https://github.com/cameronhamilton/patriot-pools/commit/23ddc634e100e48a0cfbee9de6d581f5391ce70e) · December 23, 2026**

The owner should be able to answer three questions before the first truck leaves. **Where is everyone going? Which jobs could lose a day? Who needs a decision from me?** Start with the work that needs attention. Keep the full project history one click away.

The TV instructions below describe the current build. The proposed views, rules and delivery steps are a plan for the next iteration. The [original requirements](PROTOTYPE_PLAN.md) and [first implementation plan](IMPLEMENTATION_PLAN.md) remain the baseline.

The [5.4 prototype guide](README.md#run-the-day-in-office) covers the implemented workflows and estimate pilot. The scenarios below remain the checklist for an owner walkthrough. Real delivery, shared accounts and an independent TV feed remain separate projects.

## 1. Run the lobby TV today

**Yes, the owner can keep editing privately on the laptop.** The app opens a dedicated read-only lobby tab. The owner starts casting through Chrome. The app does not initiate a Cast session or identify the physical TV.

1. Open **Dashboard → Preview**. Check anonymous job and crew labels for anything visitors should not see. Then choose **Open lobby display**. Leave the original office tab open.
2. For a Google Cast TV or receiver, connect the laptop and receiver to the same Wi-Fi network. With the **lobby tab** active in Chrome, use **⋮ → Cast, save, and share → Cast…**. Choose **Cast tab** under Sources if offered, then pick the lobby TV. Check that the Cast indicator is on the lobby tab. [Google’s tab-casting guide](https://support.google.com/chrome/answer/3228332?hl=en)
3. Return to the office tab. Drag a project into Active Jobs, change its priority, assign a lead, then open a quote. The TV should stay on the public board. **Never cast the desktop or office tab** in a public lobby. Keep the cast tab dedicated to the display.
4. If the TV works as a second Windows monitor over HDMI or a compatible wireless display, use **Win + P → Extend**. Move a separate lobby window onto the TV and maximize it. Confirm the laptop shows different content before opening customer records. [Microsoft’s display guide](https://support.microsoft.com/en-us/windows/hardware/display-graphics/screen-mirroring-and-projecting-to-your-pc-or-wireless-display)

| What the owner does | What visitors see |
| --- | --- |
| Adds, reorders or removes an Active Job | The same selection and priority, with an anonymous project label |
| Assigns a lead or changes a step owner | The saved public crew alias, or the lead’s alias by default. A step-only reassignment can leave this unchanged. |
| Completes a public step | Updated milestone and public progress. Internal ordering tasks stay private. |
| Opens messages, job notes, prices or approval forms | The lobby board stays in place. Those private fields are excluded from its snapshot. |
| Changes dark mode in Settings | The open display follows the saved theme. |

**Limits.** Keep the laptop awake and the editing and lobby tabs open in the same browser profile at the same site address and port. Saved changes update the local display through browser storage. The editor refreshes its snapshot every 12 seconds. The lobby rotates up to six projects per page every 12 seconds and warns after about a minute without fresh data. “Live project board” reports snapshot freshness only. It cannot confirm what the physical TV is showing. A TV browser opened independently cannot read this laptop’s local records.

**On-site check.** Use fictional records. From the lobby entrance, read the furthest card, reorder seven projects, open private Messages on the laptop, change the theme, interrupt the cast and reconnect. Confirm nothing private appeared. Recheck after a normal idle period. If single-tab casting or an extended screen is unavailable, keep the display off until a dedicated receiver is available.

Implementation references include [the office snapshot](app/board.js), [editor refresh](app/main.js), [lobby display](app/lobby/display.js) and [two-tab tests](tests/board.browser.js).

## 2. Design around the owner’s day

| Moment | Start here | Finish the decision in the same view |
| --- | --- | --- |
| Before dispatch | Today | Check stops in time order. Fill an unassigned step, resolve a crew conflict, then check access and delivery readiness. |
| When an inspector delays a job | Week | See the affected crew, concrete delivery and next appointment. Move the crew to a ready site. Preview any customer-facing change before confirming it. |
| Between calls | All jobs | Search by address, name, job number, phase or crew. Answer “Where are we, who is next and what are we waiting on?” from one row. |
| Before ordering | Materials | Group by supplier and need date. Confirm quantity, place orders and trace an item to the job or approved scope change. |
| Before leaving | Tomorrow | Review the first stop for each crew, unresolved prerequisites, unanswered customers and unreviewed site updates. Assign an owner and follow-up date to anything remaining. |
| During a warranty call | Jobs → History | Find the installed product and original order by serial or lot, even if the project was reopened. |

### One job record, several ways to see it

Keep **Dashboard, Jobs, Customers, Calendar, Messages and Settings** as the main office navigation. Add shortcuts to filtered views in those sections. Avoid duplicating job data or maintaining a second set of statuses.

- **Dashboard → Today / Tomorrow.** Default to Today. Show the date, global job search and four actionable counts above the fold. Use **Blocked or at risk**, **Crew gaps**, **Materials due** and **Decisions & replies**. Each opens a filtered work list. Include every open job, even one omitted from the TV board. Count distinct affected jobs within each category and show individual issues after expansion.
- **Dashboard → Active Jobs.** Preserve the operator’s drag-and-drop priority order, plus buttons, keyboard controls and Undo. Keep the Available jobs list collapsible. Use a compact two-column board on a laptop and a single column on a phone. Put the first active job above the available list on narrow screens. Offer a lobby preview and display setup help beside the board title.
- **Jobs → All jobs / By phase.** Default to a dense list with project, phase, next step, actual step owner, next visit, target finish and most urgent blocker. Group the same results by permit, excavation, structure, finishes and startup. Show awaiting handover separately. A filter or sort must never reorder the TV. Keep the full job page and restore the previous search and scroll position on Back.
- **Calendar → Crew week.** Show crews as rows with day columns and a separate unassigned row. Each visit identifies time, job, task and status. Switch to an agenda on phones. Select a visit to reassign or move it. Keep the existing month view for longer planning.
- **Materials across jobs.** Open from the dashboard count or Jobs filter. Show to order, ordered, delivery due, received and installed details, grouped by supplier or job. Keep approval holds separate from actionable purchases.
- **Office decisions.** Open the matching record directly from a count. Group crew submissions, appointment requests, customer questions and quote decisions by job. Keep the current customer thread and approval receipt accessible. A broadcast or progress update must never dismiss a question.

**Shared interaction.** Select a row to open a side panel with the next task, its owner, lead, next visit, blockers and relevant action. Keep a clear path to the full page. Use the existing job, appointment and order editors. A simple reassignment should take at most three actions from a visible row. Preview impact only for exceptions such as reassignment of a shared visit or a conflicting booking.

**First-screen targets.** At 1366 × 768, the four counts and first three dispatch rows must be visible. On a 390 × 844 phone, show the highest priority issue and first stop without scrolling. In the reviewed layout the alert counts began at 797 px on the laptop and 2,118 px on the phone.

## 3. Rules that keep those views trustworthy

| Decision | Proposed rule | Example to verify |
| --- | --- | --- |
| What happens next? | Use the same visit selection across dashboard, job, calendar, customer timeline, SMS and email. Separate a proposed start/end from the locked start. Prefer a timed appointment over a generic start marker. After its start time, a visit without an outcome needs a status update. Never infer completion from the clock. | At 2 PM the 9 AM Bramblewood walk-through remains in Today but is absent from future reminders. Heron Point shows 8:30 AM beside its confirmed date. |
| Who is going? | Show lead, step owner and appointment crew as distinct roles. Move a linked appointment with the step if unassigned or previously owned by that worker. Preserve deliberate overrides. Check simultaneous assignments on create, edit, drag and reassignment. Use overlap checks when durations exist. | Larkspur shows Jordan on backfill and Marcus as lead. A second 4:30 PM booking shows both jobs before save. |
| Can a crew start? | Evaluate only prerequisites linked to the next task. Distinguish ready, at risk, blocked and unknown. Show the reason, responsible person, due date and action. Require confirmation for a deliberate exception. | Quillan’s inspection holds the shell pour. A late tile shipment flags installation. Optional waterfall lights never hold up unrelated work. |
| Who can see a visit? | Label visits crew-only, pending review or shared. A deliberately private visit stays private. A new crew request for customer sharing enters the office queue. An edit to an already shared time previews the change and requires explicit confirmation. Moving the locked start requires office approval. | A worker can change an internal note without publishing. The homeowner keeps the confirmed visit until a proposed change clears the appropriate review. |
| What counts as progress? | Distinguish office checklist completion from public milestones. Explain each denominator in the office. Include approved work only once. Use public steps for TV, customer timeline and messages. | Maple Fern shows 10 of 16 office tasks and 7 of 13 public steps. The TV shows 54%. |
| When can we close? | Check open steps, unresolved orders, inspections, future visits and pending scope decisions before handover or archive. Resolve each item or document partial handover with a note, owner and follow-up date. Keep outstanding work visible until resolved. | At 54%, Maple Fern cannot silently become “Handed over”. A completed job retains the original products, install dates, serials, lots, photos and approvals in its closeout record. |

## 4. Make each role faster

### Crew on a phone

- In **Today**, lead with the current stop, the next timed stop, site access and delivery risks. Put unscheduled work and recent completions behind expandable sections. Sort My jobs by the next personal visit. Provide **My visits / All site activity** and combine delivery and needed-by entries when item, job and date match.
- Preserve start, report delay, complete and directions. Rename **Add a photo** to **Post update**. Allow text-only or photo submissions, linked to a step. Show the worker their pending and reviewed posts after reload. Keep internal wording and unselected images private.

### Homeowner

- Put the current milestone, next confirmed appointment, what to prepare, latest approved photo and any decision at the top. Give one-tap access to the current step and retain the complete expandable timeline. Use **Next in plan** for adjacent steps. Reserve **What happens next** for unfinished work.
- Show approved explanations for holds with a date or next check-in. Use reviewed descriptions for customer steps. Replace keyword guesses that describe installation when a step is only for approval. Demonstrate a before-and-after sequence with approved project images.
- Keep receipts and exact quote revisions. Show scope, amount before, price change, revised total and schedule impact before acceptance. Let the office link a change to existing work or add a new step. After approval, record it on the timeline, release materials once and ask the office to confirm affected dates. A decline leaves the accepted scope intact.
- Keep SMS brief with the change, next visit and a link. Use email for the detailed milestone recap. Keep the current simulated send and Undo behavior in the prototype. Show queued, paused, failed and sent states in the office. Leave customer questions open until answered or explicitly handled.

### Office purchasing and warranty

- Suggest recent items and suppliers as people type. Always allow a new description. Permit incomplete drafts. Both **Mark ordered** and the editor require an amount and unit or an explicit quantity-pending exception with a follow-up. Keep compound descriptions such as “18 panels + gate”.
- In History, return the matching product, serial or lot, installation date, supplier and order reference. Open the saved product details directly. Verify pump serial **TW27-63851** and tile lot **SB-4186**, including after reopening a job and changing its live inventory.

### Lobby visitors

Use a 2 × 2 layout for four jobs and up to 3 × 2 for six. Balance seven jobs across two pages while retaining priority. Use only approved public labels and a small set of neutral status phrases such as “Awaiting inspection”. Never copy dispatch comments onto the TV. Show the owner a last acknowledgement from the local lobby tab, separately from Chrome’s casting indicator. Do not describe a browser acknowledgement as proof that the TV is connected.

## 5. Delivery order and checks

| Order | Build | Pass before moving on |
| --- | --- | --- |
| 1 · Correct the records and decisions | Put shared visit ordering, crew conflict, visibility, prerequisites and closeout rules in [domain](app/domain/core.js) and [scheduling](app/features/schedule.js). Reuse them in messages, handover and the timeline. Add regression cases for the observed failures first. | No contradictory “next visit”, silent double booking, accidental public edit or unconditional incomplete handover. Existing v4 and v5 data loads without inventing status or losing work. |
| 2 · Give the owner a working day view | Build Today, Tomorrow, priority counts, inline ownership, job list and a by-phase grouping in [Dashboard](app/board.js), [Jobs](app/features/work.js) and [Office](app/office.js). Tune the [lobby](app/lobby/display.js) layout and labels alongside the board. | On a laptop, find a blocked job outside Active Jobs, delegate it and reorder the TV board without losing filters. Verify the first-screen targets, light and dark themes, keyboard and phone controls. |
| 3 · Connect dispatch to field work | Add Crew week, day agenda, the across-job order list, status review queue, crew updates and product search using [Crew](app/features/crew.js), [Materials](app/features/materials.js) and [Updates](app/communications/updates.js). | Move a visit, preserve an intentional crew override, see the field schedule update, catch late material, review a note and recall a warranty product. |
| 4 · Make the customer journey match the build | Update [timeline](app/communications/portal.js), [scope changes](app/communications/quotes.js) and [messages](app/communications/messages.js). Connect approval receipts, reminders and delivery status. | Approve the $2,350 lights change. Verify a $70,850 accepted total, one order and a dated link from tile installation. Reload, repeat and verify no duplication. Test a decline separately. |
| 5 · Verify with the owner | Repeat the existing automated suites, add the cases above and run the physical TV check. Use a realistic busy week and a 100-job list. Test both themes, saved filters, refresh, disconnected tabs and backup restoration. | The owner can dispatch tomorrow’s work, explain a delay, answer a warranty call and confirm what a customer can see, without editing duplicate records or exposing office data on the TV. |

**First walkthrough target.** In the opening minute, identify an inspection hold, name the worker on the next job, see an unanswered customer and move a ready project into first place. Then open its quote privately while the TV continues to show the board. Measure time and count the steps with the owner. This target is proposed for validation.

**Keep the rollout reversible.** Add optional fields with safe defaults to [the store](app/data/store.js). Preserve explicit crew overrides, locked dates, historical receipts, custom labels and existing backups. Rehearse with copies. Avoid inferring historical approvals or sending old queued messages after restore.

### Separate decisions after the owner walkthrough

- **Initial estimate calculator.** Pilot editable quantity × rate lines for pool size, decking, finish, equipment and extras using the company’s own rates. Compare results with finished projects. Create a draft for review and keep final approval tied to the issued quote.
- **Live operation.** Before real crews and homeowners use separate devices, add shared persistent records, access controls by account and job, private attachments, authenticated project links, conflict handling and an audit trail. Move real email and SMS to background delivery with channel preferences, retries and delivery tracking. The current prototype stores data locally and simulates sending.
- **Unattended lobby.** If the TV must stay current when the owner closes the laptop or leaves, plan a dedicated display device with a revocable, read-only feed limited to the approved lobby fields. This depends on shared data. For the laptop-based workflow, start with the existing tab.

**Confirm in the walkthrough.** Which jobs are appropriate for visitors? Who may confirm a shared appointment change? Which inspections or deliveries actually prevent dispatch? Does the office prefer partial handover or an open punch list until everything is resolved? Use those answers to set defaults.
