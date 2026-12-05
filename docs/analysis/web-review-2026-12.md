# Web review, December 2026

Three read-only reviews of the web shell and PWA, merged into one list. They were written against `origin/main` at `e84a44f` (`feat: polish installable mobile web shell`). Scope was `apps/web` and `packages/ui`, plus the Convex functions the shell calls. Apple, Android, desktop, and `release.yml` were not reviewed. Line numbers below are from that commit and will have moved.

Later merges are not re-reviewed here:

- The docs were rewritten. `docs/ui.md` now describes this shell (Messages home, five destinations, chips, menu, split pane). The old bottom-bar description is not an open issue.
- A calendar kind landed. A visit, lesson, meeting, or appointment is an event, not a task.
- Create now sends notes. The unused replace/stack fields were removed from the task draft. The two repeating models underneath are still an open issue below.

Issues are ordered by what a person hits. Each one names the files to change.

## 1. From 768px to 1099px, Groups, Categories, and Resources disappear

On an iPad in portrait, or any window in that range, the floating destination bar is gone and the sidebar has not appeared. The menu only offers Messages, Tasks, and Achievements. Those people cannot create a group, invite someone, or manage categories and resources. An installed PWA makes this permanent on iPad: the manifest locks portrait, so the window never reaches the sidebar.

The same records also have two doors on a wide screen. Destinations are drawn as a sidebar and a bottom bar. The menu repeats Messages and Tasks. Categories and resources are both destinations and Manage tabs, and the Manage copies drop icon and color. `MENU_ITEMS` is not what the menu renders.

`packages/ui/src/shell.css`, `packages/ui/src/styles.css`, `packages/ui/src/Shell.tsx`, `packages/ui/src/AppMenu.tsx`, `packages/ui/src/shellTypes.ts`, `packages/ui/src/ManagePage.tsx`, `apps/web/public/manifest.webmanifest`, `apps/web/index.html`.

Keep the bottom bar until the sidebar is actually on screen. Put Groups, Categories, and Resources in the menu so the drawer is a complete fallback. Draw the rail and the bar from one destination list, and drive the menu from `MENU_ITEMS` instead of a second hardcoded list. Keep Manage for events, contacts, and routings, or give those their own menu pages and delete the overlapping tabs. Drop `orientation: portrait`, or limit it to phones, and add landscape startup images before relying on rotation.

## 2. A reminder tap does not open the task it names

A reminder goes to `/?task=<id>`. The shell looks for that id only in the current board slice. The default chip is Quests, and that slice omits daily, weekly, and monthly routines, so a repeating reminder opens Messages and never shows the task. When a quest is found, Back returns to Messages because the destination was never switched. A saved group filter misses a task in another group the same way.

The installed shortcut “New task” uses `/?compose=task` and “Messages” uses `/?tab=messages`. The shell’s keys are `view`, `tab` (a chip), and `form`. `compose` is ignored. `tab=messages` is not a chip. The service worker focuses the first same-origin window and calls `navigate` only when that method exists, so an older client can stay on Downloads or a stale screen.

`packages/backend/convex/push.ts`, `packages/ui/src/Shell.tsx`, `packages/ui/src/shellLocation.ts`, `packages/ui/src/shellFacts.ts`, `packages/backend/convex/lib/boardService.ts`, `apps/web/public/sw.js`, `apps/web/public/manifest.webmanifest`.

On `task`, switch to Tasks and open the slice that contains that task, or fetch the task by id. Map shortcuts to real URLs, such as `/?view=tasks&form=task` and `/?view=messages`. If `client.navigate` is missing, open the notification URL in a window, and post the task id to an already-open client so it can switch chips without a full navigation.

## 3. A finished routine stays checked after the reset, for as long as the tab stays open

The reset label moves (“reset in 23h”) while the checks do not. The clock ticks every minute and does not reload the board. `done` is derived from completion rows on read, and only `board:slice` syncs the stored flag. The five-minute cron trusts that stored flag, so overdue `retire` and `escalate` also sit still until someone opens the board and a later tick runs.

`packages/ui/src/Shell.tsx`, `packages/ui/src/resetCountdown.ts`, `packages/backend/convex/lib/taskService.ts`, `packages/backend/convex/lib/boardService.ts`, `packages/backend/convex/recurrences.ts`, `packages/backend/convex/lib/overdueService.ts`.

Reload the board when the visible countdown crosses zero, and when the page becomes visible. Run `syncRoutineDoneFlags` in the same cron pass as overdue, per user, before `applyOverdue`. For a routine, treat the completion row as the source of truth inside `applyOverdue`.

## 4. A reminder is marked sent before it is delivered

If the device is offline, asleep, or the push service returns a transient error, the reminder is gone. `remindedAt` is written before `web-push` runs, and the TTL is 300 seconds, so a later pass will not try again. A reminder earlier than the user’s reset time is judged against the previous period: completing yesterday suppresses this morning’s push. A waiting task is still nagged. Signing out leaves the browser subscription in place, so the previous account’s titles keep arriving on a shared device.

`packages/backend/convex/push.ts`, `packages/backend/convex/pushNode.ts`, `packages/backend/convex/lib/routinePeriod.ts`, `packages/backend/convex/lib/taskService.ts`, `packages/ui/src/TasksPage.tsx`.

Schedule the next instant with the same `resetMinute` the period id uses, and skip the send while `waiting` is true. Set `remindedAt` only after the push service accepts the message. Use a TTL of at least a day. On sign-out, unsubscribe this endpoint and delete that row.

## 5. Saving an edit can leave a task waiting, replace its notes, and cannot clear a date

Unchecking Waiting and saving leaves the task blocked, because the payload omits `waiting` unless the box is checked. For a blocked task, the row body is the waiting reason, and the edit form copies that body into Notes, so Save replaces the real notes with the reason. Turning a one-shot into a repeating task stores `Europe/Warsaw` whenever the client omits `timezone`. The edit payload always omits it. Clearing planned day, deadline, or remind-at leaves the previous instant in place: the update API has no null, and the form leaves the field out. The helper comment says omitted dates are cleared. They are not.

Create used to drop notes the same way. That path now sends them. Edit is still wrong.

`packages/ui/src/shellFacts.ts`, `packages/ui/src/Shell.tsx`, `packages/ui/src/taskFacts.ts`, `packages/backend/convex/lib/taskService.ts`, `packages/backend/convex/lib/routinePeriod.ts`.

Always send `waiting`, `waitingReason`, and the browser timezone on edit. Read notes from `task.notes`, not from the row body. Give the update mutation an explicit clear for planned day, deadline, and reminder, and have the form send it when the input is empty. Use one fallback zone, the browser zone, on both create and edit.

## 6. A dropped connection freezes the board, including reading, undo, and Settings

After the first successful Convex connection, any websocket drop marks the shell offline even when the browser is online. Every child is `inert`. The person cannot scroll the list they already have, open a task, undo a completion, or reach Settings. Mutations are already rejected with “You are offline.” The freeze is extra. A brief mobile reconnect does this on every blip.

`packages/ui/src/offline.tsx`, `packages/ui/src/Shell.tsx`, `packages/ui/src/shell.css`.

Keep the banner and keep blocking writes. Leave scroll, open, and Settings available. Do not treat a reconnecting socket as offline until it has stayed down for a short grace period. Keep the undo toast clickable during that window.

## 7. The installed app paints under the notch, then clips the inset

Home Screen launch uses `viewport-fit=cover`, so the layout extends under the status bar and home indicator. The top inset is measured and then capped at 48px. Dynamic Island insets are about 59–62px, so the header sits under the island. The comment in `safeArea.ts` says the app does not request cover. The HTML does. Sheets and dialogs are portaled to `document.body`, outside `.shell-frame`, so they get none of `--shell-safe-top`. The menu drawer’s close control is 16px from the top of the screen. The signed-out page and the download page have no safe-area padding.

`apps/web/index.html`, `apps/web/src/safeArea.ts`, `packages/ui/src/components/ui/sheet.tsx`, `packages/ui/src/TasksPage.tsx`, `packages/ui/src/downloads.css`.

Delete the 48px cap. Apply the full `env(safe-area-inset-*)` on the shell, on portaled sheets, and on the signed-out and download pages. Update the comment so the next change does not “fix” the inset back to zero.

## 8. Pinch zoom is disabled, and a second tap within 300ms is cancelled

The viewport sets `maximum-scale=1, user-scalable=no`. On any touch device, `zoomLock.ts` blocks pinch gestures and calls `preventDefault` on a `touchend` that follows another within 300ms. Low-vision users cannot zoom. Destination labels are 10px and header icon buttons are 36px. Someone completing two tasks quickly can lose the second tap because the browser never synthesizes the click.

`apps/web/index.html`, `apps/web/src/zoomLock.ts`, `packages/ui/src/shell.css`, `packages/ui/src/components/ui/button.tsx`, `packages/ui/src/styles.css`.

Remove `user-scalable=no`, `maximum-scale`, and the gesture and double-tap listeners. `touch-action: manipulation` is already set and is enough to suppress double-tap zoom without eating the next tap. Raise destination labels to at least 12px and icon buttons to at least 44px.

## 9. On a phone, the destination bar stays up and throws the draft away

Create and edit replace the list, but the five-button bar stays. Choosing any destination clears the form with no confirm. A thumb landing on Messages while typing a title discards the draft. The bar also covers the bottom of a short form, so the primary button can sit in the bar’s hit area.

`packages/ui/src/Shell.tsx`.

Hide the destination bar while a form, row, or group detail is open, or ignore destination changes while a form is dirty and ask before discarding. Keep the existing bottom padding so the last field and the submit button clear the home indicator.

## 10. One cron transaction walks every account, and a stack series backfills without a cap

Recurrence minting, overdue, due routings, and reminder catch-up each run as a single mutation over every user or every task. Convex rolls the whole transaction back when it exceeds read or write limits, so one oversized account stalls minting, overdue, and automations for everyone until the next tick, which fails the same way. A stack series inserts every missing period in that same transaction. A long gap can also fail that user’s `board:slice`, because the board mutation reconciles series before it returns rows. Deleting one occurrence permanently owns that period, so a mistaken delete on a replace series never mints today’s task again. Every list also loads every completion row, with no retention.

`packages/backend/convex/recurrences.ts`, `packages/backend/convex/crons.ts`, `packages/backend/convex/lib/recurrenceService.ts`, `packages/backend/convex/lib/boardService.ts`, `packages/backend/convex/lib/routingService.ts`, `packages/backend/convex/lib/taskService.ts`.

Fan the cron out to one scheduled mutation per user, and page any user with a large history. Cap stack minting (for example 14 periods per pass) and continue on the next tick. Keep “deleted periods stay deleted,” and offer an explicit restore that clears `deletedAt` for that period only. Prune completion rows older than the streak window the UI reads.

## 11. A web automation creates a new UTC quest every period

The Manage form’s daily, weekly, or monthly routing does not create a routine and does not create a replace or stack series. Each cron fire inserts another one-shot on the Quests tab. Missed runs stay open beside the new one. The trigger timezone is hard-coded to UTC, and the new task’s planned day is that UTC midnight. The Today filter compares `plannedOn` to local midnight with `===`, so outside UTC the generated task is on the wrong civil day and never appears under Today. The user’s reset time is ignored.

`packages/ui/src/Shell.tsx`, `packages/ui/src/Forms.tsx`, `packages/backend/convex/lib/clientWire.ts`, `packages/backend/convex/lib/routingService.ts`, `packages/backend/convex/lib/boardService.ts`.

Store the browser timezone and the account reset time on cron routings created from the shell. Run the period in that zone. Prefer creating or advancing one routine, or a replace series, instead of inserting a new quest per period. Match Today by civil date in that zone, not by identical epoch milliseconds.

## 12. Completing a repeating quest step unlocks another step every period

Quest steps unlock from the task’s completion, and a routine’s `wasDone` is only “this period already has a completion row.” The step’s gate stays `available`. The next period completes the same task again and unlocks the next locked step. A daily task added as step 1 unlocks step 2 today and step 3 tomorrow. Quest cards are rendered on the daily, weekly, and monthly tabs, and Add step lists whatever tasks that tab loaded. After reset, the earlier step looks open again while the later steps stay unlocked. The detail also ignores `done` and renders every step title the same way.

`packages/backend/convex/lib/questService.ts`, `packages/backend/convex/lib/taskService.ts`, `packages/ui/src/Shell.tsx`.

Reject a routine task as a quest step, or freeze the step on its first completion and stop calling unlock for later periods. Drive the step checkmark from “completed at least once,” not from the current period. Render a finished step as done.

## 13. The board is a write, and every other list is a one-shot copy

`board:slice` is a mutation because a read also reconciles routines, syncs done flags, and ensures rhythm events. The shell cannot subscribe to it. It then treats the pure queries the same way: alerts, groups, invites, categories, resources, routings, `users:me`, and events are fetched once into `useState`. A task completed from MCP, or a message created on another device, stays invisible until this client mutates again.

The shell calls those functions through string `makeFunctionReference`s. Download already uses the generated `api` with `useQuery`. The string refs were a way to call functions before they were deployed. A renamed argument now fails only at runtime. Identity is loaded twice: `groups:list` may set `me`, then `users:me` sets it again. `users:me` already returns activity and reset time. Only `resetMinute` is applied.

`packages/backend/convex/board.ts`, `packages/backend/convex/lib/boardService.ts`, `packages/ui/src/Shell.tsx`, `packages/ui/src/homeApi.ts`, `packages/ui/src/DownloadPage.tsx`.

Keep `board:slice` as an explicit refresh, because it writes. Move the pure lists and `users:me` to `useQuery(api.*)` and delete the matching `useState` copies. Hydrate activity and reset time from that one `me` query.

## 14. `Shell` is navigation, data, forms, and game feedback in one function

`packages/ui/src/Shell.tsx` is about 2,000 lines and owns roughly twenty-five pieces of state. The visible pane is four independent flags (`form`, `menuPage`, `selected`, `selectedGroup`). Each opener clears a slightly different subset. That is why a successful routing submit can leave the form open, and why sending a message invents `local-${Date.now()}` and never reloads, so the optimistic row never receives the server id. Mark-seen is copied three times. `FeedRow` is one interface with optional ids. `rowAction` and `RowDetail` then hope the matching id is set.

`packages/ui/src/Shell.tsx`, `packages/ui/src/shellTypes.ts`, `packages/ui/src/Forms.tsx`.

One screen value: list, detail row, group, form, or menu page. A `useBoardData` hook owns the Convex reads and the reload of `slice`. Fold the three mark-seen blocks into one helper. Close every successful submit the same way: clear the form, then reload the query that owns that record. Make `FeedRow` a discriminated union.

## 15. The web has two repeating models, and only one of them is on the form

A routine is one task (`daily`, `weekly`, `monthly`, `interval`) with a completion row per period. Replace and stack are a second model: a `recurrences` row that mints a new task per period. The web form only creates a routine. “Daily” on the web forgets a missed day. There is no superseded occurrence and no leftover open day. An agent can still create either series through MCP, and the web will mint it. Those series reset at civil midnight in the series timezone and never read `users.resetMinute`, so a replace series and a routine with the same title roll at different times once the user sets a reset clock.

The unused `series` and `cadence` fields were removed from the task draft after this review. `recurrences` and the board’s reconcile of them are still there. The server already decides which chip a task belongs on. The client filters again and drops routine tasks from the Quests chip.

`packages/ui/src/Forms.tsx`, `packages/ui/src/Shell.tsx`, `packages/ui/src/ManagePage.tsx`, `packages/backend/convex/lib/recurrenceService.ts`, `packages/backend/convex/lib/routinePeriod.ts`, `packages/backend/convex/lib/boardService.ts`, `packages/backend/convex/mcpBoard.ts`, `apps/mcp/src/handle-mcp.ts`.

Either expose behavior (`replace` or `stack`) and cadence on the web form, including the account timezone and reset time, or stop reconciling series from the web board and keep routines as the only repeating model the shell mints. If both stay, run series period math through the same reset shift as routines. Trust the server chip filter. Stop re-filtering routine tasks on the client.

## 16. The activity setting is saved and then ignored

`activity` starts as `"others"` and changes only when Settings saves it. It is never read back from `users:me.activityOnTasks`. The client filter only applies to messages, and the tasks feed does not include messages, so the filter does nothing there. The messages destination shows the merged history and does not use the filter. The server does filter activity rows inside `board:slice`. The client then merges `board.alerts` with `alerts:history` and lets history win, which puts the filtered rows back. The Settings copy still says “Messages always show in History.” There is no History screen, and the choices are the unexplained words Others, All, and None.

`packages/ui/src/Shell.tsx`, `packages/ui/src/shellFacts.ts`, `packages/ui/src/Forms.tsx`, `packages/backend/convex/lib/boardService.ts`.

Either show the server’s filtered activity rows on Tasks and stop merging full history over them, or remove the client filter and the Settings control until that screen exists. When the control stays, initialize it from `users:me.activityOnTasks` and rewrite the labels in plain language. Delete the History sentence, or add the History surface it describes.

## 17. The planned day is stored and then never shown

The planned day is saved, then `plannedLabel` is hardcoded to null, and the row’s date line renders only when a deadline exists. The form has no deadline, location, or priority controls, so a task created on the web looks undated. An agent-set deadline would show, which makes two tasks with dates look inconsistent. Update still sends location, deadline, and priority even though the form does not show them.

`packages/ui/src/shellFacts.ts`, `packages/ui/src/taskFacts.ts`, `packages/ui/src/Forms.tsx`.

Show the planned day on the row as its own label, separate from a deadline countdown. Add deadline as its own field. Do not copy it into the planned day. Do not send location, deadline, or priority from a form that does not collect them, unless the edit path is preserving values the form did not touch.

## 18. Categories, resources, and events can be created and then never changed

Category and resource rows are static text. There is a Create button and no edit, delete, or quantity correction. A misspelled category or a wrong stock count stays that way. Named events in Manage are the same: title and kind, no open action.

`packages/ui/src/Shell.tsx`, `packages/ui/src/ManagePage.tsx`, `packages/ui/src/Forms.tsx`.

Make each category, resource, and event row open an edit sheet with the same fields as create, including delete where the backend allows it.

## 19. The task row is a button that contains more buttons, and focus stays in the hidden list

`ProductRow` is `role="button"` and also contains Done, Unblock, and Decline. That nested control is invalid for assistive tech. On a phone, opening a row sets `display: none` on the list without moving focus into the detail heading. Focus remains on a control that is no longer on screen. The shell has no `main` landmark and no `h1`. Back does not return focus to the row that was opened.

`packages/ui/src/Row.tsx`, `packages/ui/src/Shell.tsx`, `packages/ui/src/shell.css`.

Make the row a single control, and put Done and Decline outside it. When the phone pane becomes detail, focus the Back button or the detail heading, and restore focus to the list row on Back. Add one `h1` for the current destination.

## 20. “Groups” in the header is not the Groups destination

Every destination shows a button whose visible label is “Groups” or a group name, with accessible name “Group switcher.” It filters the task slice only. On Messages, Groups, Categories, or Resources, changing it does nothing visible. It sits next to a real Groups tab that uses the same word.

`packages/ui/src/Shell.tsx`.

Show the switcher only on Tasks, and label it with the current filter (“All groups” or the group name) rather than “Groups.”

## 21. Opening an invite message leaves the message

An invite alert sets `url` to `/?view=groups`. Opening any row with a `url` forces the Groups destination and clears the selection. The person taps the message to read it and lands on the group list. The message body is never shown. The invite can still be answered from the Groups list.

`packages/ui/src/shellFacts.ts`, `packages/ui/src/Shell.tsx`.

Open the message detail first. Put “View group” on that screen, and only then switch destination. Do not treat a truthy `url` as “leave immediately.”

## 22. Web completion is a toggle, and a waiting one-shot can still be completed through update

The row button, the undo toast, and a lost-response retry all call `tasks:toggle`. Toggle reads the current period and writes the opposite. A second tap, or a client retry after the first commit, reopens the task. The button stays enabled while the mutation is in flight. `setDone` exists so a retried checkbox cannot invert, and the web does not use it. Separately, `updateTask` applies `done` for a one-shot before the waiting guard. The edit form does not send `done` today. Any other caller of `tasks:update` can mark a waiting quest done and still apply its stock effect.

`packages/backend/convex/tasks.ts`, `packages/ui/src/Shell.tsx`, `packages/ui/src/Row.tsx`, `packages/backend/convex/lib/taskService.ts`.

Have the web call `setDone` with the intended value, and ignore clicks until that mutation settles. Route every `done` write, including `updateTask`, through `setTaskDone` so a waiting task cannot complete.

## 23. Interval edits orphan completions, and the chip countdown describes a different period

Changing “every N” or the unit builds a new period id. Today’s completion no longer matches, so the task looks open, the streak restarts, and a resource effect whose `appliedPeriod` was the old id runs again on the next check. Streaks stop at 24 even when the history is longer, and the row then says “24 in a row.” The daily and weekly chips count down to local midnight or Monday, including for interval tasks that sit on those tabs and reset only every N days or weeks. That countdown uses the device zone, while each task resets in the timezone stored at create. `TIMEZONE` is captured once at module load, so a timezone change without a reload keeps stamping the old zone on new tasks.

`packages/backend/convex/lib/routinePeriod.ts`, `packages/backend/convex/lib/taskService.ts`, `packages/backend/convex/lib/resourceService.ts`, `packages/ui/src/resetCountdown.ts`, `packages/ui/src/Shell.tsx`.

Keep the anchor and treat an interval edit as a new schedule generation: either preserve the current period id until the next boundary, or migrate the open period’s completion and `appliedPeriod`. Count streaks until a gap. Drive the chip countdown from the soonest real period end in the task timezone, and refresh `TIMEZONE` when the page becomes visible.

## 24. Group invites trust the email string on the JWT

Accepting an invite and copying pending invites into the inbox both match `users.email` to the invite address. That email is copied from the Clerk identity with no `email_verified` check. The same file already says email matching is unsafe because the default Convex template omits `email` and `email_verified`. A token that includes an unverified address can attach someone else’s pending invite and accept it. Admin promotion is also one-way: removing a Clerk id from `ADMIN_CLERK_USER_IDS` never demotes an existing `users.role`.

`packages/backend/convex/users.ts`, `packages/backend/convex/lib/inviteService.ts`.

Persist `users.email` and run invite sync and accept only when the identity says `email_verified`. Recompute `role` from `ADMIN_CLERK_USER_IDS` on each `ensure`, including demotion.

## 25. Dark theme does not cover account chrome, and the update toast gives up after 12 seconds

Theme toggles the document class and the `theme-color` meta. The Clerk account button is hardcoded to a light cream card, so in dark mode the account popover is a light panel. The manifest `theme_color` stays cream, so the installed status bar can flash cream before script runs. The update toast hides itself after 12 seconds while the waiting worker remains. It shares the top-center slot with the offline banner, which has a higher z-index. After the toast is gone, the only control is About → Update now.

`packages/ui/src/theme.ts`, `apps/web/src/router.tsx`, `apps/web/public/manifest.webmanifest`, `apps/web/src/pwa.tsx`, `apps/web/src/index.css`, `packages/ui/src/shell.css`.

Drive Clerk colors from the resolved theme. Keep the update notice until the person updates or dismisses it, and stack it under the offline banner. About can stay as the durable control.

## 26. Offline shell install fails silently, and nothing offers Add to Home Screen

The service worker precaches the shell, icons, every splash, and the hashed assets, but `cache.addAll` swallows a single failure. One missing splash means the whole offline cache is skipped, and a later airplane-mode reload does not paint the app. There is no install button. The only install sentence is inside notification settings, and only when iOS push needs a Home Screen icon. Android’s `beforeinstallprompt` is unused.

`apps/web/public/sw.js`, `packages/ui/src/MenuPages.tsx`, `packages/ui/src/pushClient.ts`.

Let an `addAll` failure surface in About, and precache icons and `index.html` even if a splash 404s. Add an Install row in Settings when `beforeinstallprompt` fires, and keep the existing iOS “add to Home Screen” copy next to it.

## 27. The boot splash covers the screen and then disappears before the board exists

`#boot-splash` is `aria-hidden` and sits at z-index 200. `boot-done` is added on the first animation frame, which is before Clerk and Convex have a board. The person gets a one-frame animation, then “Loading…” or the sign-in wall. Reduced motion and Save Data already collapse the animation. The problem is timing and the hidden overlay.

`apps/web/index.html`, `apps/web/src/index.css`, `apps/web/src/main.tsx`, `packages/ui/src/styles.css`.

Remove `boot-done` only after the first signed-in shell paint or the signed-out screen, and do not leave an `aria-hidden` layer on top of live content. If the splash stays for more than a frame, give it a status text that is not hidden from assistive tech.

## 28. The minute clock does not move the rows

A timer sets `clock` every 60 seconds and passes it only to the section-meter reset text. Row mapping calls `taskToRow` with `Date.now()`, and `clock` is not a dependency of that memo. `boardToRows` is the helper that threads `now` through, and production never calls it. Tests do.

`packages/ui/src/Shell.tsx`, `packages/ui/src/shellFacts.ts`.

Build task rows with `boardToRows(..., clock)`. The existing timer then updates deadline countdowns without a second clock.

## 29. PWA chrome is copied in several places

Update status is declared in `apps/web/src/update.tsx` and again in `packages/ui/src/shellTypes.ts`. The first-paint theme script in `apps/web/index.html` duplicates `THEME_BOOTSTRAP_SCRIPT` in `packages/ui/src/theme.ts`, which the web app does not use. The cream, dark, and accent colors are repeated in that script, in `theme.ts`, in the Clerk appearance, and as CSS fallbacks. iOS launch images are a dozen `<link>` tags in `index.html` and again as `SPLASH_SIZES` in `sw.js`. Update, offline, and undo are three hand-built toasts. `apps/web/src/preview.tsx` is a third board with its own chips, complete path, and CSS imports.

`apps/web/src/update.tsx`, `packages/ui/src/shellTypes.ts`, `apps/web/index.html`, `packages/ui/src/theme.ts`, `apps/web/src/router.tsx`, `apps/web/src/index.css`, `apps/web/public/sw.js`, `apps/web/src/pwa.tsx`, `packages/ui/src/shell.css`, `packages/ui/src/offline.tsx`, `packages/ui/src/Shell.tsx`, `apps/web/src/preview.tsx`.

Export one `UpdateStatus` from `packages/ui` and use it in `update.tsx`. Emit the head theme script from `THEME_BOOTSTRAP_SCRIPT` and read colors from the CSS variables. Generate the splash `<link>` tags and the service-worker list from one size table. One small notice component for update, offline, and undo. Point `/preview` at `Shell` with a fake board, or delete the copied interaction.

## 30. Smaller misses

**Sign-in can stick on the first error, and a skipped civil hour shifts a reminder.** If `users:ensure` runs before the Convex client has the Clerk token, the shell sets an error and leaves `ready` false. It does not retry, so the board stays on “Could not sign in” until a reload. Separately, `utcFromZoned` resolves a wall time with two offset guesses. On a spring-forward day, a remind time that falls in the missing hour comes back an hour earlier.

`packages/ui/src/Shell.tsx`, `packages/backend/convex/lib/civilDates.ts`.

Retry `ensure` when the Convex auth token becomes available, and clear the error on success. For a non-existent local time, pick the next valid instant and add a regression test around a DST transition.

**Phone polish.** Countdown chips for “soon” use light amber with no dark variant (`packages/ui/src/Row.tsx`). A horizontal swipe changes chips and also clears the open pane, with no announcement (`packages/ui/src/Shell.tsx`, `packages/ui/src/chipSwipe.ts`). The group mark is an icon plus visually hidden “Group,” with no group name (`packages/ui/src/Row.tsx`). Undo lasts six seconds and is part of the frozen tree in issue 6. `display_override` includes `minimal-ui` (`apps/web/public/manifest.webmanifest`). If the browser falls back to that, its toolbar overlaps the floating bar.

Add a dark-mode countdown chip, announce chip changes with `aria-live`, include the group name in the row’s accessible name, and drop `minimal-ui` from `display_override` unless the bar is tested with browser chrome visible.

**URL state is query keys, not routes.** TanStack Router only has `/`, `/download`, `/preview`, and a `/profile` redirect (`apps/web/src/router.tsx`). Signed-in navigation is `replaceState` in `packages/ui/src/shellLocation.ts`. Refresh restores the screen. Browser Back does not, because the shell never pushes history. That is a reasonable choice for an overlay shell. Keep it one module. Do not also grow routes for the same screens.

## Already in good shape

Push permission is requested from Settings, not on launch, and the capability labels match the iOS Home Screen limitation. Offline copy is honest that writes do not queue, and `useOnlineMutation` is a guard rather than a queue. `theme-color` and the canvas background match in light and dark after the boot script. Reduced motion and Save Data are applied globally. The service worker is network-first for navigations and does not cache the Convex API. Task inputs are 16px on narrow screens, which avoids iOS focus zoom on those fields. Detail screens put Back on the left and Edit on the right. `apps/web` is a thin host. Row mapping, countdown math, and theme preference are already pure functions with tests. Download uses the generated API. That is the pattern the rest of the shell should copy.
