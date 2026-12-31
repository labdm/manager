# Web UI

This is the shipped web shell. The signed-in screen is `Shell` in `packages/ui`, mounted by the web app at `/`. Domain mechanics live in [plan.md](plan.md). This file is the chrome, the forms, and the mobile behaviour that are on screen today.

The shell is Tailwind and shadcn/ui. Writes go through the `makeFunctionReference` refs in `packages/ui/src/homeApi.ts`. A failed mutation stays in the open form as an error, with the values still there.

A signed-out visit is a short Home page: a Sign in button (Clerk modal) and a link to `/download`. `/profile` redirects to `/`. The account control in the signed-in menu is the Clerk user button.

## What belongs in Tasks

Only checkable action items belong in Tasks. Visits, lessons, meetings, and other calendar events stay on the calendar.

A task is something a person can mark done. A calendar event is a span on the calendar. Filing a visit, a lesson, or a meeting as a task puts it on the wrong surface.

## Destinations

Messages is the home screen. The shell opens there, then Tasks, Groups, Categories, and Resources, in that order.

| Destination | What it shows | Header + |
|---|---|---|
| Messages | Every alert. Opening one marks it read. | Compose message |
| Tasks | Tasks, questions, answerable invites, progressions, and quests, under the filter chips | Create task |
| Groups | Groups the person belongs to, plus invitations waiting on them | Create group |
| Categories | Categories, with icon and color | Create category |
| Resources | Resources, with quantity and unit when the record has one | Create resource |

Messages and Tasks show a count of unseen items. On the phone bar that count sits on the icon. In the sidebar and the menu it is a badge.

The header, on every destination, is the menu button, a group switcher, and **+**. The switcher filters the board to All or one group, and marks the default group. **+** opens the create form for the destination that is showing.

Choosing a destination clears the open row, the form, and any menu page.

### Widths

| Width | Navigation | Panes |
|---|---|---|
| Under 768px | A floating bar of the five destinations, centered above the bottom safe area. The panel is frosted glass; the strip around it lets taps through to the list. The menu button stays in the header. | One pane. The list, or the detail. The last row keeps clearance so it can scroll out from under the bar. |
| 768px to 1099px | The same floating bar as the phone. The sidebar is still hidden, so the bar stays. The header menu lists all five destinations, plus Achievements and Manage. | List and detail side by side. An empty detail pane says "Select an item." The last row keeps clearance under the bar. |
| 1100px and up | A left sidebar of the five destinations. The menu button sits at the bottom of that sidebar, and the header copy of it is hidden. The destination bar is hidden once this sidebar is on screen. | The same two panes. From 1100px the list column is the narrower of the two. |

The sidebar appears at Tailwind's `lg`, which this package sets to 1100px. The destination bar stays until that width, so the two controls do not show together.

A menu page replaces the header, the chips, the list, the detail, and the destination bar. Back returns to the list.

The shell remembers its place in the query string, and a refresh returns there. `view` is the destination (omitted on Messages). `tab` is the chip (omitted on Quests). `group` is the switcher filter. `open` is the open group. `page` is the menu page. `item` is the selected row. `form` is the open form. A `task` parameter opens that task once the board has loaded. Unknown keys are left in place. The visible height follows the visual viewport, so iOS browser chrome can grow and shrink the shell without leaving a gap.

## Tasks and the filter chips

The chips are a tab row on Tasks only. A horizontal swipe on the list background moves to the next or previous chip. A swipe that starts on a row reveals that row's action instead, and the page does not scroll sideways. A mostly vertical gesture scrolls.

| Chip | Stored id | What it shows |
|---|---|---|
| Quests | `all` | The Tasks feed with repeating tasks removed. A daily, weekly, monthly, or interval task stays on its own chip. |
| Daily | `daily` | The daily slice from `board:slice` |
| Weekly | `weekly` | The weekly slice |
| Monthly | `monthly` | The monthly slice |
| Events | `events` | The product's event slice: a day, a week, a month, or a named run. A rejected call is an empty list, with no board error. A visit, a lesson, or a meeting still stays on the calendar. |

A chip badge counts unseen items in that slice. Daily, Weekly, and Monthly also show a reset countdown ("reset in 4d") from the reset time in Settings. Quests and Events do not.

Above the rows, the section meter counts tasks in the visible list: done, then waiting, then open. Milestones sit at 25, 50, and 75 percent. Filling the meter unlocks the trophy. Messages, questions, invites, progressions, and quests do not move the meter.

The Tasks list, after the chip filter, is tasks, questions, answerable invites, progressions, quests, and activity records. Notes stay on Messages. Settings reads Activity on Tasks (Others, All, None) from `users:me` and saves it with `users:setActivityOnTasks`. That setting filters the activity rows on the Tasks feed. History still shows every record.

## The shared row

`ProductRow` is the only board row. A stored card presentation is ignored. Empty slots are omitted.

Each row carries, when the record has them:

- a **NEW** badge
- the category icon, drawn in the category color
- a type icon, or a routine icon on a task (one-shot, daily, weekly, monthly, interval)
- a progress fraction on a progression, or on a task that has one
- the title, an optional one-line body, and an optional hint such as a streak
- a deadline countdown when the task has a deadline: normal, soon, or overdue
- a due line when a deadline date should be read as text
- a group mark when the item sits in a group other than the default
- a resource delta badge
- the row action

A planned day is a label for organizing the task. The row does not print it.

| Row | Action on the row | Opening it |
|---|---|---|
| Task | **Done** completes it (`tasks:toggle`). A finished task shows a check stamp and drops the button. | Marks a NEW task seen (`tasks:markSeen`). Edit is available. |
| Message | None. Opening is the read action. | Marks it read (`alerts:read`). An invitation message sends you to Groups. Edit is available. |
| Question | **Answer** | Options in the detail pane (`questions:answer`) |
| Invite | **Accept**, with **Decline** beside it | `invites:accept` / `invites:decline`. A NEW invite is marked seen. |
| Progression | **Log** (one unit) | An amount field (`progressions:log`) |
| Quest | **Add step** | The step list, and a picker of existing tasks (`quests:addStep`) |

NEW means someone else made it and it has not been opened. A task is NEW when its origin is an agent or another member and it has not been seen. A message or invite is NEW when its origin is not self and it has not been seen. A thing you created yourself is never NEW. Opening clears the badge immediately; if the mutation fails, the badge returns.

A waiting task is muted and shows its waiting reason in the body. Its row claim reads Unblock and does not fire. The detail action is Unblock, which calls `tasks:setWaiting`.

A horizontal swipe on a row follows the finger and snaps open or closed. The revealed action is the one chosen in Settings for that direction: complete, waiting, edit, archive, or delete. Delete asks before `tasks:remove`. Archive calls `tasks:archive`, which sets `outcome` to `archived` and leaves the open board without setting `deletedAt`. Waiting sets the task waiting with the reason "Waiting", or clears that block. Complete uses the same toggle as Done, and says Reopen when the task is already done. A waiting task does not offer Complete. A message only offers Edit. A question, an invite, a progression, and a quest do not reveal a swipe action. The choice is stored on this device as `manager.swipeActions`. The default is swipe right to complete and swipe left to archive.

Completing a task plays a short chime (unless sound is muted), floats **+10 XP**, and offers Undo for six seconds. When that completion leaves no open task and no waiting task in the visible list, the float is **+25 XP**. Undo calls `tasks:toggle` again.

## Detail

Every detail screen puts Back on the left. Edit sits on the right at the same height for a task, a message, and a group. A question, an invite, a progression, and a quest have Back and no Edit. Destructive actions live on the edit form. Opening a message is what marks it read.

The detail pane shows the title, the body, quest steps, progress, due text, a resource delta, and the group mark. The action for that row sits under the facts.

Deleting a task asks first. On a phone that confirmation is a bottom sheet; from 768px up it is a centered dialog. Confirming calls `tasks:remove`.

## Create and edit

Create and edit open in the detail pane, with Back on the left and the title beside it. Under 768px that pane replaces the list. From 768px up the list stays put. The primary action sits at the bottom right of the form. When a form can destroy its record, Delete is a text link above that button, the same link on every edit screen, and it asks before anything is removed. Categories and Resources also put a create button at the top of their lists; it opens the same form as **+**.

A group or category appearance uses one picker: a search field, a live preview, color swatches, and a grid of Lucide icons from the installed registry. Stored values are strings. An unknown icon draws as a circle. An unknown color draws as gray.

| Form | Fields | Mutation |
|---|---|---|
| New task / Edit task | Title, category, notes, planned day, reset (never, daily, weekly, monthly, or every N days or weeks), waiting and a reason, remind at (a date and time for a one-shot, a time of day for a repeating task) | `tasks:create` / `tasks:update`. Delete on the edit form calls `tasks:remove` after the confirmation. |
| New message / Edit message | Title, body, category | `alerts:create` / `alerts:update` |
| New group / Edit group | Name, icon, color | `groups:create` / `groups:rename`. Delete, on a group that is not the default, asks you to type DELETE and calls `groups:remove`. Tasks and messages stay where they are. The Personal group cannot be deleted. |
| Invite | Email, shown against the open group | `invites:create`. The default group is private; its detail offers Create group instead. A member who cannot invite sees that, and the form refuses the send. |
| New category | Name, icon, color | `categories:create` |
| New resource | Title, quantity | `resources:create` |
| New quest | Title | `quests:create` |
| New progression | Title, target, unit | `progressions:create` |
| New routing | Name, cadence (daily, weekly, monthly), task title | `routings:create`, as a cron that creates a task. The form sits on Manage → Routines. |

Reset is the repeating schedule of that task. A finished repeating task stays visible as done until the next reset. When that time passes, the open board reconciles again, so the check clears without leaving the tab. The reset clock is the time in Settings (`users:setResetMinute`), in the person's local zone. The same tick rebuilds stored done flags from completion rows before overdue retire and escalate run.

## Menu

The menu is a left sheet, opened from the menu button. Its pages sit beside the five destinations. Those destinations stay on the bar until the sidebar takes over, and they are listed here as well.

**Go:** Messages, Tasks, Groups, Categories, Resources, Achievements. Messages and Tasks carry the same unseen counts as the bar.

**Library:** Manage.

**Footer:** Settings, About, Changelog, Support, then the account button. Support opens https://donate.labdm.dev in a new tab.

| Page | What it shows |
|---|---|
| Achievements | Counts from the board: completed, missed, and superseded tasks; progression current and target; quests active and completed. Missing counts are zero. |
| Manage | Tabs: Events, Resources, Categories, Contacts, Routines, Tracks. Events lists named events from `events:list` and explains that day, week, and month rhythms appear as you use the board. Resources and Categories can create, and they list what exists. Contacts tells you to choose a group before inviting, and lists invites. Routines lists automations and holds the new-routing form. Tracks creates a quest or a progression, and says those tracks are separate from the Quests chip and do not fill the section meter. |
| Settings | Activity on Tasks, swipe actions, theme (system, light, dark), the app-icon badge when the device supports one, reset time, sound, haptics on devices that vibrate, notifications, and sign out. |
| About | Version, commit, and build time. A check for a newer build, and Update now when one is waiting. Links to the site, the source, Downloads, and Support. |
| Changelog | The version list shipped in the client. |

Theme is applied before first paint from `manager.theme`, and the browser theme color follows light (`#fcfbf8`) or dark (`#2a2833`).

## Groups

A group row shows its icon and color, its name, a Default badge on the personal group, the viewer's role, whether they can invite, an avatar stack (up to seven), the member count, and how many people are invited.

The detail lists members (you are marked You) and pending invites. An owner or admin of a shared group sees Invite people. The personal group tells you to create a group. Anyone else is told that only an owner or admin can invite.

Invitations addressed to you, for a group you are not in yet, sit above the list with Accept and Decline. They also appear in the Tasks feed.

## Mobile and PWA

The web app is an installable standalone app. The manifest name is Manager, display is standalone, and the icon set includes a maskable icon. The manifest does not lock orientation. Phone launch images are portrait only, so a phone home-screen app stays portrait. iPad launch images include landscape, so an installed iPad can rotate. The viewport uses `viewport-fit=cover`. The page background, the manifest, and the theme color are the same paper color so the browser chrome matches the canvas. Thin fixed slivers at the top and bottom edges give Safari a color to sample.

### Safe area and zoom

`installSafeArea` measures `safe-area-inset-top` and writes `--shell-safe-top` with no cap, so a Dynamic Island keeps the header below it. The shell also pads the left and right insets. Full-height sheets sit inside the top, bottom, and side insets. A bottom sheet keeps its background on the screen edge and pads its content clear of the home indicator. The signed-out page and the download page use the same insets. The destination bar sits above `safe-area-inset-bottom`.

On a touch device, pinch, gesture, and double-tap zoom are cancelled so the fixed shell does not scale under an accidental gesture. Text and layout stay sized for the default scale.

### Splash

An animated first-paint splash (`#boot-splash`) covers boot on every platform. React adds `boot-done` on the first frame and the overlay fades. iOS also has static light and dark `apple-touch-startup-image` assets for the phone and tablet sizes the app ships. `prefers-reduced-motion` and a Save Data or 2g connection (`html[data-saver="true"]`) collapse animations and transitions, including the splash and the completion motion.

### Offline

Offline blocks every write until the connection returns. The shell treats the browser as offline, or Convex as disconnected after it has connected once, as offline. A banner says changes are disabled. The shell is dimmed, desaturated, and `inert`, and every mutation throws before it is sent. Coming back online lifts the block. Nothing is stored to replay later.

The service worker precaches the shell, the icons, the launch images, and the hashed build assets, so a reload can paint before the network returns. A navigation that fails falls back to the cached `/index.html`. Later successful `/assets/` responses are added to that cache.

### Push and the icon badge

Permission is requested from Settings → Notifications, on Turn on. It is not requested at launch. The badge reads the real state: **On**, **Off**, **Blocked**, **Install required**, **Not supported**, or **Not configured**.

iPhone and iPad Web Push requires the Home Screen app. Until Manager is launched from that icon, the state is Install required and Turn on stays hidden. A missing VAPID key is Not configured. A browser without Web Push is Not supported. A denied permission is Blocked, and the hint points at system notification settings. On can be turned off for this device (`push:unsubscribe`) and can send a test (`push:sendTest`). A test that arrives reports queue, network, and display time on that screen.

The app keeps the message count and the new-task count separate. A device icon can show one number, so Settings offers Both, Messages, Tasks, or Off when the Badging API exists. The default is Both. iOS can hide badges in system Settings; the page cannot see that.

### Updates

The service worker registers at `/sw.js`. When a new build is waiting, a toast at the top offers Update for about twelve seconds, and it can be dismissed. About keeps the durable status: checking, up to date, a ready update, or unavailable in this browser.

## Checking an interface change

An interface change is not done until it has been looked at, and the author has written what is wrong with the picture.

For this shell, cover a signed-in Messages screen, Tasks with the chips and the section meter, a create form, the menu, a phone width (about 390px) with the destination bar, and a wide window (about 1200px) with the sidebar and the empty "Select an item" pane. A green test run does not replace that pass. If the picture shows a typed icon name, a form that pushes the list sideways on a phone, a destination that cannot be reached on a phone, or a calendar event filed as a task, fix it before calling the change done.
