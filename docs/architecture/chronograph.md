# Chronograph: architecture and plan

- Status: **Draft for user agreement** (2026-12-10)
- Inputs: `PLAN.md` (requirements R1-R7, UI Direction C "One line"), `CLAUDE.md` (rules, ASVS 4.0.3 L1)
- Contract (v2.0.0): `contracts/storage.schema.json`, `contracts/assets.schema.json`, `contracts/modules.md`
- Decisions: `docs/adr/0001-stack.md` (needs confirmation), `0002-timer-accuracy.md`, `0003-persistence.md`, `0004-offline-strategy.md`, `0005-hosting-github-pages.md`, `0006-adjust-running-timer.md`, `0007-display-preferences-key.md`, `0008-background-rotation-clock.md`, `0009-pinned-timers-key.md`, `0010-audio-session-policy.md`, `0011-static-tab-icons.md`, `0012-several-timers-key.md`
- Backlog (2026-12-20): B16 "Several timers at once" designed in contract 2.0.0 (up to 4 timers in an equal grid, a
  start adds and never replaces, one alert and one sound for every finished timer; new key `chronograph.timers` v1 with
  per-change re-reads, ADR 0012; 1, 2, 2.1, 2.2, 2.3, 3.17, 5, 7, T23; tasks B16a-B16m in section 11; Q63, Q64)
- Backlog (2026-12-15): B29 "Test offline mode in WebKit in CI" designed in 10.1 (the WebKit project runs over HTTPS
  on localhost with a per-run, name-constrained CA trusted on the CI runner, so the shipped CSP, `upgrade-insecure-requests`
  included, is tested unchanged; the `localhostUpgrade` shim and the three WebKit skips go; CI only, never on a
  developer machine; T21; tasks B29a (devsecops), B29b-B29c (ux-frontend) in section 11; Q57-Q61). No contract,
  storage or CSP change and no ADR (a CI harness, reverted by reverting its files)
- Backlog (2026-12-15): B26 "Keep the screen awake while focus view is on" designed in contract 1.19.0 (a screen wake
  lock held exactly while focus view is on and the tab is visible, re-acquired on wake, silent where unsupported or
  refused; no setting; 2.3, 3.15, T20, 8.1; tasks B26a-B26e in section 11; Q54-Q56). No storage change, no CSP change
  and no ADR (nothing hard to reverse)
- Backlog (2026-12-15): B9 "Focus view" designed in contract 1.18.0 (a "Focus view" button in the top bar and
  Alt+Shift+F hide the top bar, command bar and recents and show the timer large; fullscreen is requested where the
  browser allows it and is never required, so iPhone Safari gets the same view without it; Esc, Alt+Shift+F or a
  "Leave focus view" button leave, and Esc in focus view never stops the timer; in memory only; 2, 2.1, 2.2, 2.3, 3.14,
  7, T19, 8.1; tasks B9a-B9g in section 11; Q49-Q53). No storage change, no CSP change and no ADR (nothing hard to
  reverse)
- Backlog (2026-12-15): B12 "Clear all recents" designed in contract 1.17.0 (a "Clear" button beside the "Recent"
  heading, inside the sheet on phones, opening a "Clear recent timers?" confirmation; it removes `chronograph.recents`
  and keeps pins, presets and the running timer; open tabs re-read the lists on wake so a stale tab can't write the
  cleared names back; 2, 2.1, 2.2, 2.3, 3.4, 3.4c, 4, 5, T2, T11; tasks B12a-B12e in section 11; Q44-Q48). No
  storage change and no ADR (nothing hard to reverse)
- Backlog (2026-12-14): B10 "Rename a recent timer" designed in contract 1.16.0 (a Rename button on every card, pinned
  or not, opening a small "Rename timer" dialog; a collision merges as the storage guards' dedupe does; the running
  timer keeps its name; 2, 2.1, 2.2, 2.3, 3.4, 3.4b, 4, 5, T2, T3, T11; tasks B10a-B10e in section 11; Q40-Q43). No
  storage change and no ADR (nothing hard to reverse)
- Backlog (2026-12-14): B8 "A second restart shortcut that works on Linux" designed in contract 1.15.0 (Alt+Shift+1-0 everywhere; plain Alt+1-0 no longer taken where the browser or desktop uses it; 1, 2, 2.1, 2.3, 2.3.1, 10, T11, T18; tasks B8a-B8f in section 11; Q7 resolved, Q36-Q39). No storage change and no ADR (nothing hard to reverse)
- Backlog (2026-12-14): B25 "Claim iOS media playback only while a sound plays" and B24 "Warn when something could stop the alarm sound" designed together in contract 1.14.0 (ADR 0010; 2, 2.1, 3.6, 3.13, T11, T17, T18; tasks B25a-B25c and B24a-B24d in section 11; Q31-Q35), each agreeable or droppable on its own
- Backlog (2026-12-13): B19 done; B1 "Adjust a running timer" designed in contract 1.10.0 (2.1, 2.2, 3.2, 3.3, T2, tasks B1a-B1d in section 11); B22 "Clear a timer's label, keep its time" designed in contract 1.11.0 (2.1, 2.2, 3.2, 3.3, 3.4, 5, T2, T11, tasks B22a-B22d in section 11); B20 "Progress bar counts up or down" and B18 "Rotate backgrounds automatically" designed together in contract 1.12.0 (ADR 0007, 0008; 2.1, 2.2, 3.5, 3.11, 5, 7, T2; tasks BDa, B20a-B20c, B18a-B18d in section 11), each agreeable or droppable on its own; B4 "Pin recent timers" and B7 "Editable preset chips" designed together in contract 1.13.0 (ADR 0009; 2.1, 2.2, 3.4, 3.4a, 3.11, 5, T2, T11; tasks B4a-B4e and B7a-B7d in section 11), each agreeable or droppable on its own
- Hosting (Q2, user 2026-12-11): GitHub Pages, project site `https://<user>.github.io/chronograph/` (ADR 0005, sections 6.1, 6.2, 8.1)

---

## 1. Problem, goals, non-goals

**Problem.** Setting a kitchen, focus or break timer on a desktop should take one line of typing. It should ring reliably
even when the tab is in the background, and it should work with no network and no account.

**Goals**
1. One command bar takes a name and a duration together (`tea 4m`, `focus 25`, `1:30`, `90s`, `1h30`, `1h 15m`) and shows a live preview of how it was read (R1).
2. Rings on time: Web Audio loop until Stop, tab title flash, optional system notification (R2). Accurate through throttling, sleep and reload (ADR 0002).
3. 7 code-synthesised sounds (origin `original`, CC0-1.0) with preview and volume (R3). User decision 2026-12-10: no
   third-party sound files (section 9).
4. Fully offline and installable once loaded (R4, ADR 0004).
5. Last 10 timers on the device: newest first, duplicates merged, restart with one click or Alt+Shift+1-0 (also Alt+1-0 where the browser and desktop leave it free, B8), delete one (R5).
6. 6-8 bundled CC0 or public-domain background photos plus Plain (R6). Light, Dark and System theme from tokens (R7).
7. Desktop-first (1024 px and up), usable down to 360 px with 44 px targets, fully keyboard-operable, axe-clean.
8. 100% unit coverage. Every asset has a licence entry that a test checks.

**Non-goals**
- Accounts, sync between devices, any backend or runtime network call (same-origin static files served by the SW are the only fetches).
- Ringing while the browser is closed or the device sleeps. The app rings as soon as it's running and awake (ADR 0002).
- More than 4 timers at once (B16, contract 2.0.0, reopened this non-goal for up to 4; 3.17), stopwatch or lap mode,
  alarms at a clock time, pomodoro sequences.
- Coordinating multiple tabs beyond mirroring shared storage (both tabs show the same timer).
- Localisation. The UI is English, and number formats are fixed (`1:30`, `4 min`).
- User-uploaded sounds or backgrounds.

---

## 2. Page: component tree in reading order

All components are function components with CSS Modules (`*.module.css`) that use theme tokens only (section 7).
Landmarks: `header`, `main`, then dialogs. Breakpoints: **desktop** 1024 px and up, **tablet** 640-1023 px, **phone** 360-639 px.
Media queries for them are written only as section 7.1 says (`MEDIA` strings from `src/theme/breakpoints.ts`).

```
<App>                                      ErrorBoundary + AppServicesProvider + theme
├─ <Background/>                           decorative layer, aria-hidden
├─ <TopBar/>              <header>         app name · <StatusChips/> · Focus view button (B9) · Settings button
├─ <FocusViewLeave/>      (B9) "Leave focus view" button, fixed top inline-end, only in focus view (3.14)
│  In focus view TopBar, CommandBar and RecentsArea stay mounted inside wrappers with the `hidden` attribute (3.14)
├─ <main>
│  ├─ <CountdownBlock/>   idle: <section aria-labelledby="timer-label">; B16: one <TimerTile/> per timer (1-4, grid, 3.17.4)
│  │    each tile <section data-timer-id>: label · Clear label (B22) · digits (role="timer") · <ProgressBar/> · Pause|Resume · Reset · Stop (B16) · −1 min · +1 min (B1)
│  │    after the tiles: <SoundCheckNotice/> (B24) · <MissedNote/> per missed timer; several: visually hidden h1#timers-heading first
│  ├─ <CommandBar/>       <form aria-label="New timer">
│  │    <input> · Start button · <ParsePreview/> (id referenced by aria-describedby)
│  └─ <RecentsArea/>      <section aria-labelledby="recents-heading">
│       desktop/tablet: <RecentsGrid/> inline; phone: <RecentsSheet/> (disclosure) wrapping <RecentsGrid/>
│       always first: <PresetChips/> (aria-label "Presets"; on phone above the sheet handle); empty: + hint
│       <ClearRecents/> (B12): "Clear" beside the "Recent" heading (phone: top of the open sheet), only while there is something to clear
│       each card: Restart · Rename (B10) · Pin/Unpin (B4) · Delete; pinned cards first; all 10 pinned: + "all pinned" hint
│       <RenameDialog/> (B10) <dialog> modal, one per grid, open while a card is being renamed
│       <ClearRecentsDialog/> (B12) <dialog role="alertdialog"> modal, open while confirming a clear
├─ <SettingsDialog/>      <dialog> modal   right panel (desktop/tablet) · bottom sheet (phone)
│    Sound (radio group + preview) · Volume (slider) · Sound check (B24) · Notifications (switch) · Background (radio thumbnails, Plain, Rotate (B18)) · Change every (radio, B18, only while rotating) · Theme (radio) · Progress bar (radio, B20) · Presets (editor, B7) · Keyboard shortcuts (disclosure, B8) · Credits
├─ <TimesUpAlert/>        <dialog role="alertdialog"> modal, full window
├─ <Toasts/>              role="status"    "Ready to work offline" · "New version ready · Reload"
└─ <LiveAnnouncer/>       aria-live="polite" visually hidden
```

### 2.1 Roles and behaviour

| Component | Role / semantics | Behaviour |
|---|---|---|
| Background | `div` with `aria-hidden="true"`, image set with `element.style.setProperty('--bg-image', url)` (CSSOM, CSP-safe), scrim overlay from tokens | Cross-fades on change (none under `prefers-reduced-motion`). Plain uses `--color-bg`. `tone` from the manifest picks `--scrim-on-light-photo` or `--scrim-on-dark-photo` so text keeps contrast. **Which photo (B18, contract 1.12.0, ADR 0008)**: `shownBackgroundId(settings, rotationPhotoIds(manifest), clock.now())`, held in the component's own state, so a rotation step re-renders only Background (never CountdownBlock or any other subscriber of `useSettings`). While `settings.rotation !== null` the component arms one `services.scheduler` timeout for `msUntilNextRotation(rotation, now)` and subscribes to `services.visibility.onWake`. When the timeout fires it recomputes only if `visibility.isVisible()` and then re-arms. In a hidden tab it does nothing more, and the wake handler recomputes and re-arms. A recompute sets state only when the id changed. Both are cleared on unmount and whenever `rotation` changes (null: nothing armed). No `setInterval`, no storage writes. **Crossfade between two photos (1.12.0, also used for a manual change)**: each photo is one layer `div` (keyed by a change counter, not the id) that wraps **both** its photo and its own tone scrim. The opacity animation (`fade-in`, `--duration-crossfade`) runs on the wrapper, so the incoming photo and scrim fade in together over the outgoing layer, which stays fully opaque underneath. The outgoing layer is removed on the incoming wrapper's `animationend` or at the next change, so there are at most two layers. Under `prefers-reduced-motion: reduce` the wrapper has `animation: none` and a CSS rule hides any outgoing layer (`display: none`), so the swap is instant without JS reading the media query (rule 6 of 7.1 keeps `matchMedia` out of components). To or from Plain there is no outgoing photo: the photo layer fades in, or is removed, as before. Contrast during a fade: both layers are opaque and each passes `e2e/photo-contrast.spec.ts` on its own. Group opacity mixes them per pixel, and in linear light the mix is never brighter than the brighter of the two, so white `--color-text-on-photo` keeps at least the worse of the two ratios. This holds only because photo and scrim share one wrapper (B18b checks the structure; B18d measures contrast mid-fade). The countdown text sits in another layer and its DOM is untouched by a step |
| TopBar | `header`. App name is text, not `h1` (the `h1` is the timer label, visually styled) | StatusChips: **Offline** (`data-testid=status-offline`, informational: "Offline · everything still works"), **Not saving** (`status-storage`, shown when storage is unavailable, with a tooltip and `aria-describedby` text). Settings button opens the dialog, `aria-haspopup="dialog"`. **Focus view button (B9, contract 1.18.0, 3.14)**: an icon `button` before Settings, `id`/`data-testid` `focus-view-enter`, name "Focus view" from visually hidden text, `title="Focus view (Alt+Shift+F)"`, `aria-keyshortcuts="Alt+Shift+F"`; the Settings button's look and `--target-min`. Click calls `useFocusView().enter()` in the handler. TopBar is hidden in focus view |
| FocusViewLeave (B9, contract 1.18.0) | `button type="button"`, `data-testid` `focus-view-leave`, name "Leave focus view" from visually hidden text, `title="Leave focus view (Esc)"`, `aria-keyshortcuts="Escape Alt+Shift+F"`. Rendered by App only while `useFocusView().on`, first in the shell (before `main`), so it is first in reading and tab order | Click calls `useFocusView().leave()`. Fixed at the top inline-end corner, the Settings button's look, 44 × 44 px, tokens only. Full rules in 3.14 |
| CountdownBlock | `section`. Label in `h1#timer-label`. Digits `role="timer"` (`aria-live` off by default) with `data-testid=countdown-digits`. ProgressBar `role="progressbar"`, `aria-valuemin=0`, `aria-valuemax=100`, `aria-valuenow`=elapsed %, `aria-label="Elapsed"` (with "Drain down": remaining % and "Remaining", B20 below). Container `tabIndex=-1` so focus can move here after Start. **Progress bar direction (B20, contract 1.12.0)**: CountdownBlock passes `useSettings().settings.progressDirection` and `view.state.status` with `view.progress` (elapsed fraction f, 0..1: idle 0, ringing 1) to ProgressBar (props private). Let E = `Math.round(clamp(f, 0, 1) * 100)` (non-finite f gives 0, as today). **fill**: percent = E, `aria-label="Elapsed"`. **drain**: percent = `100 - E` (not a second rounding, so fill and drain of the same instant always add up to 100), `aria-label="Remaining"`; **idle is 0 in both directions** (no timer: an empty bar, not a full one; Q22). The one inner `div`'s `width` is `percent%` and `aria-valuenow` is the same number, so the screen reader value is always what is drawn. The bar keeps its inline-start anchor: fill grows to the right, drain shrinks to the left. No `aria-valuetext`; the name says what the number means ("Remaining, 75%"). By state: **running** fill rises 0→100 and drain falls 100→0; **paused** frozen at the same value in both; **ringing** fill 100 (full), drain 0 (empty); **start, Reset and the alert's +1 min** (fresh segment): fill 0, drain 100; **missed note** (idle) 0. **B1 adjustments (ADR 0006)** keep elapsed and change the segment, so f = elapsed / new segment: +1 min moves fill back and drain forward (more remaining), −1 min the opposite. Both stay in 0..100 because f does. Changing the setting while a timer runs flips the bar from E to 100 − E at once (the existing `width` transition animates it). The label changes with no announcement, because the setting was changed in the open Settings dialog. Reduced motion: unchanged (`--duration-base` is 0, so no width transition). Same `.track`/`.fill` tokens in both directions; the dimmed idle and paused styles are unchanged | Digits use `font-variant-numeric: tabular-nums`. Pause and Resume are one toggle button (`aria-pressed` is not used: the label changes "Pause"/"Resume"). Reset returns to full duration, paused (the duration as started, `timer.durationSeconds`: adjustments are dropped, as after the alert's +1 min today). **Adjust (B1, contract 1.10.0)**: while running or paused, a second row under Pause and Reset, `div role="group" aria-label="Adjust time"` with two `button`s in this order: "−1 min" (U+2212 MINUS SIGN, not a hyphen) then "+1 min". The accessible name is the visible text, as for the alert's existing "+1 min" (WCAG 2.5.3 label in name, so voice users can say what they see). Click calls `useTimerActions().adjust(-ADJUST_STEP_MS)` / `adjust(+ADJUST_STEP_MS)`. Enabled state is `canAdjust(view.state, view.remainingMs, delta)`: "−1 min" is off at 60 s or less (digits 1:00 or less), "+1 min" when the segment would pass 24 h. Off is `aria-disabled="true"`, not the `disabled` attribute, so a focused button keeps focus when it turns off at 1:00; a click or Enter/Space on it does nothing and announces nothing. Focus stays on the pressed button. Same `.button` class (`--target-min`, 44 px); the off style uses `--color-text-muted` and drops the hover accent (tokens only). No keyboard shortcut (2.3). Hidden while idle or ringing. **Clear label (B22, contract 1.11.0)**: the `h1` and a "Clear label" `button` sit in one label row (`div`, flex, centred, `--space-2` gap); the button is a sibling after the `h1`, never inside it, so the heading's name stays the label alone. Rendered exactly when `canClearLabel(view.state)` (running or paused with a label), not rendered otherwise: idle holds no timer (it shows "Ready"), ringing sits behind the modal alert, and an unnamed timer has nothing to clear. Icon button like the B21 cog: inline SVG of an "×" (two strokes, `viewBox="0 0 24 24"`, `fill="none"`, `stroke="currentColor"`, `aria-hidden="true"`, `focusable="false"`; no icon library or image file), sized `--space-5`. Accessible name from visually hidden text "Clear label " + the `h1` text (so "Clear label tea"), plus `title="Clear label"` as the hover hint; WCAG 2.5.3 doesn't apply because there is no visible text. Same look as `.button` (border, `--color-surface`, `--color-text`, hover accent, focus ring) with `--target-min` (44 × 44 px) on every layout; tokens only. In tab order it comes before Pause/Resume (reading order). Click calls `useTimerActions().clearLabel()` and then moves focus to the CountdownBlock section (`tabIndex=-1`, the same target as after Start), because the button unmounts on the next render; from there Tab reaches Pause/Resume, Space toggles pause and Esc stops (target `other`, 2.3). If another tab clears the label while this tab's button has focus, the button unmounts and focus falls to `body`; accepted, as when an adopted Stop removes Pause today. After clearing, the `h1` shows the unnamed default, "Timer" (`toDisplayLabel(null) ?? 'Timer'`, the same as a timer started without a name), and the digits, progress bar, Paused badge and buttons are unchanged |
| CountdownBlock and TimerTile with several timers (B16, contract 2.0.0) | Container of up to 4 tile `section`s (`data-timer-id`, `tabIndex=-1`); one timer: `h1#timer-label` as above; several: visually hidden `h1#timers-heading` "N timers" and an `h2` per tile; repeated controls named "Pause tea", "Stop tea" (visible text first). Full rules in 3.17.4 | Every row above applies per tile. New Stop button after Reset (also with one timer, Q63). Grid by count and layout, tokens `--font-size-digits-tile` and `--font-size-digits-focus-tile`. Keys 3.17.5, focus 3.17.6, every other consumer 3.17.7 |
| SoundCheckNotice (B24, contract 1.14.0) | Inside CountdownBlock, after the Adjust group. `div role="group" aria-labelledby="sound-check-title"`, `data-testid=sound-check-notice`: a `p#sound-check-title` "Sound check", a `ul` of the shown items (`li data-check=<id>`), and a "Dismiss" `button` (visually hidden " sound check", so its name is "Dismiss sound check"). Not a live region | Shown only while running or paused, starting `SOUND_CHECK_DELAY_MS` after a timer starts or is restored, when `soundCheck(…)` minus the items dismissed in this page load is not empty. Announced through LiveAnnouncer, never focused. Dismiss hides those items until reload and focuses the CountdownBlock section. Full rules, texts and styling in 3.13 |
| CommandBar | `form` with `aria-label="New timer"`. `input type="text"`, `maxLength=160` (`MAX_INPUT_CODE_UNITS`; a typing aid, the parser enforces the limits, 3.1), `autocomplete="off"`, `spellcheck=false`, `enterkeyhint="go"`, `<label>` "Set a timer" (may be visually hidden; the placeholder is never the only name), `aria-describedby=parse-preview`, `aria-invalid` when Enter was pressed on an invalid entry | Preview recalculates on every input change (pure, synchronous). Enter: if `ok`, start, clear the input and move focus to CountdownBlock. If not ok, keep the text, set `aria-invalid` and the error message. Esc inside the bar clears and blurs it. CommandBar handles Enter and Esc itself; `resolveShortcut` returns null for them in the bar (2.3) |
| ParsePreview | `p#parse-preview`, `data-testid=parse-preview`. Not a live region (the input's description is read on focus). Start also announces through LiveAnnouncer | Shows `tea · 4 min`, `4 min`, or a hint: empty: "Type a name and a time, like tea 4m". no-duration: "Add a time, like 5m, 1:30 or 1h15". zero: "Needs at least 1 second". too-long: "Up to 24 hours". label-too-long: "Name up to 40 characters". input-too-long: "That's too long" |
| RecentsGrid | `section` with `h2#recents-heading` "Recent". `ol` of cards. Each card has a primary `button` ("Restart tea, 4 min", with its keys in `aria-keyshortcuts`: since B8, contract 1.15.0, the value is `restartKeyShortcuts(index, altDigits)`, so `"Alt+Shift+1 Alt+1"`, or `"Alt+Shift+1"` where plain Alt+digit isn't taken (2.3)) and a secondary icon `button` "Delete tea, 4 min". `data-testid=recent-card` | Desktop: 5 columns x 2 rows. Tablet: auto-fill, 180 px minimum. Phone: 2 columns inside RecentsSheet. Deleting moves focus to the next card, or the previous one, or the heading. **Pin (B4, contract 1.13.0, ADR 0009)**: the cards are `useRecents().items` (`visibleCards`, 3.4): pinned first in pin order, then unpinned newest first, at most 10 together, in one `ol`, so Alt+N and `aria-keyshortcuts` follow screen order. Each card gets a third `button` between Restart and Delete. Its accessible name comes from visually hidden text: "Pin " or "Unpin " + the same name as Delete ("Pin tea, 4 min", "Unpin 4 min"; the name includes the duration because two cards can share a label). It has `title="Pin"` / `title="Unpin"` and no `aria-pressed`, because the name changes, as with Pause/Resume. Icon like the B21 cog: an inline SVG pushpin (`viewBox="0 0 24 24"`, `stroke="currentColor"`, `aria-hidden="true"`, `focusable="false"`, no icon library or image file), outlined (`fill="none"`) when unpinned and filled (`fill="currentColor"`) when pinned, so a pinned card is visible without colour alone. It uses the Delete button's look and `--target-min` (44 × 44 px) on every layout, tokens only. On phone the Pin and Delete buttons sit in a row under Restart, so a 2-column card at 360 px has no horizontal scroll. The card `li` has `data-pinned`. Click calls `togglePin(id)`. The card moves (to the end of the pinned group, or to the front of the unpinned ones), and focus then goes to the toggle of the same id, now named the other way. Announced "Pinned tea, 4 min" / "Unpinned tea, 4 min". With all 10 pinned, a `p` under the `ol` reads "All 10 places are pinned, so new timers aren't listed. Unpin one to make room." (static text, not a live region). Restarting a pinned card (click or Alt+N) never moves it. Deleting a pinned card removes it completely (it doesn't go back to the recents) and uses the same focus rule. **Rename (B10, contract 1.16.0, 3.4b)**: every card, pinned or not, gets a fourth `button` (`id="recent-rename-<id>"`) between Restart and Pin, so the DOM order is Restart, Rename, Pin, Delete. Its name comes from visually hidden text "Rename " + the Delete name ("Rename tea, 4 min", "Rename 4 min"), with `title="Rename"`. Icon: an inline SVG pencil (`viewBox="0 0 24 24"`, `fill="none"`, `stroke="currentColor"`, `aria-hidden="true"`, `focusable="false"`), the Pin button's look and `--target-min` (44 × 44 px). Click opens RenameDialog for that card. **Card layout since B10:** the three icon buttons can't sit beside the text in a 5-column desktop card (about 185 px wide at 1024 px, minus 132 px of buttons), so the phone rule becomes the rule on every layout: the card is a column, Restart's text spans the card (`padding-inline-end: var(--space-3)`) and the action row (Rename, Pin, Delete) sits under it, aligned to the inline end. On phone at 360 px a 2-column card is about 147 px inside, so the 132 px row fits (Q40) |
| RenameDialog (B10, contract 1.16.0) | Native `<dialog>` via `showModal()` (focus trap, inert page, Esc cancels), `aria-labelledby="rename-title"`, `h2#rename-title` "Rename timer". A `form` with `label` "Name" for `input#rename-input`, `p#rename-time`, `p#rename-hint`, then "Save" (submit) and "Cancel". Full rules, texts and focus in 3.4b | Opens from a card's Rename button with that card's name selected. Save renames (or merges) and announces; Esc and Cancel close with nothing written; focus returns to a Rename button. Centred panel on desktop and tablet, bottom sheet on phone, tokens only |
| ClearRecents (B12, contract 1.17.0) | A `button type="button"`, visible text "Clear" plus visually hidden " recent timers" (name "Clear recent timers"; WCAG 2.5.3: the name starts with the visible text), `title="Clear recent timers"`, `aria-haspopup="dialog"`. Rendered exactly while `useRecents().canClear` is true. Desktop and tablet: in a heading row (`div`, flex, `justify-content: space-between`, align centre) with `h2#recents-heading`, after the `h2` and before the `ol`, never inside the `h2`. Phone: the first child of the RecentsSheet panel, before the `ol`, aligned to the inline end (so it is hidden and out of the tab order while the sheet is closed). Full rules in 3.4c | Opens ClearRecentsDialog. Card button look (border, `--color-surface`, `--color-text`, hover accent, focus ring), `--target-min` (44 × 44 px) on every layout, tokens only, readable on photos as the cards are |
| ClearRecentsDialog (B12, contract 1.17.0) | Native `<dialog role="alertdialog">` via `showModal()`, `aria-labelledby="clear-recents-title"`, `aria-describedby="clear-recents-text"`. `h2#clear-recents-title` "Clear recent timers?", `p#clear-recents-text` (exact text in 3.4c), then "Clear" and "Cancel" buttons. Rendered by ClearRecents only while confirming | After `showModal()` focus is on Cancel (the safe choice). Clear calls `useRecents().clear()`, closes, focuses `#recents-heading`. Cancel and Esc close with nothing removed and focus the Clear button. RenameDialog's panel and phone bottom sheet, tokens only; Clear uses `--color-danger` / `--color-on-danger` with its visible text, so colour is never the only cue |
| RecentsSheet (phone) | `button aria-expanded aria-controls` "Recent (n)" handle + region | Pull-up sheet over the lower screen. Tap the handle or swipe up/down (swipe is an enhancement; the button always works). Closed by default |
| PresetChips | `ul aria-label="Presets"` of `button`s: 1 min, 3 min, 5 min, 10 min, 25 min (Q6) | Always shown, above the recents (B19). On phone it sits outside and above the RecentsSheet handle. Click starts the preset and moves focus to CountdownBlock; it adds a recent as any start does. No Alt shortcuts. **Editable (B7, contract 1.13.0)**: the chips are `usePresets().items` in stored order (the built-in five until the user edits them, 3.4a) and start `{label, durationSeconds}`. A chip's text, and so its accessible name, is "tea · 4 min" or "4 min" (`formatDuration`), with no hidden prefix, so the name is the visible text (WCAG 2.5.3) and differs from a recent card's "Restart tea 4 min". A long label is cut with an ellipsis by CSS (`max-width` from tokens) and the full text stays in the name and in `title`. `.chip` keeps `--target-min` (44 px). With no presets the `ul` isn't rendered (B19's "always shown" then has nothing to show; the editor in Settings is how to get them back). No edit controls on the chip: one click always starts |
| SettingsDialog | Native `<dialog>` via `showModal()` (focus trap, inert background, Esc closes). `h2` "Settings". Sound: `fieldset`/`legend` + radios, each row with a "Preview <title>" button. Volume: `input type=range` 0-100 step 5, `aria-valuetext="70%"`. Notifications: `button role="switch" aria-checked`. Background: radios rendered as thumbnails with `title` as the accessible name, plus "Plain", plus (B18) "Rotate", a text tile like Plain placed after it, with name "Rotate" from its visible text. **Change every (B18)**: rendered only while `settings.rotation !== null`, directly after the Background fieldset: `fieldset`/`legend` "Change every" with radios "5 min", "15 min", "1 hour" (`ROTATION_INTERVALS_MINUTES` order; `.choice` 44 px rows like Theme). Theme: radios Light/Dark/System. **Sound check (B24, 3.13)**: a block in the Alarm sound fieldset after Volume, `data-testid=settings-sound-check`, listing every current item except `unsupported` and `notifications-blocked` (each already has its own note), with no dismissal; Volume's `aria-valuetext` is "0%, alarm silent" at 0. **Progress bar (B20)**: after Theme, before Credits, `fieldset`/`legend` "Progress bar" with radios "Fill up" (`fill`) and "Drain down" (`drain`), same `.choice` markup as Theme. **Keyboard shortcuts (B8, contract 1.15.0)**: after Presets, before Credits, a `details` like Credits (collapsed by default, `data-testid=keyboard-shortcuts`), listing the keys of 2.3 with the exact text given there. Credits: `details` listing `manifest.credits` | Changes apply and save immediately (no Save button). **B20**: a Progress bar radio calls `update({ progressDirection })`; the bar behind the dialog changes at once. **B18**, with `photoIds = rotationPhotoIds(manifest)`, `now = services.clock.now()` and `shown = shownBackgroundId(settings, photoIds, now)`: the Background radio that is checked is Rotate when `rotation !== null`, otherwise the one equal to `backgroundId`. Picking Rotate calls `update({ rotation: startRotation(shown, photoIds, DEFAULT_ROTATION_INTERVAL_MINUTES, now) })`, so the photo on screen stays and from Plain the first photo appears. Picking a photo or Plain calls `update({ backgroundId: id, rotation: null })` in one call, so rotation stops and that choice shows, also when it is the photo rotation was showing. Picking an interval calls `update({ rotation: startRotation(shown, photoIds, minutes, now) })`: the current photo stays and the new interval counts from now. The Rotate tile is not rendered when the manifest has no photos. Focus: when Change every appears or disappears, focus stays on the radio the user picked. Enabling notifications calls `notifier.request()` inside the click handler. If denied, the switch stays off with the text "Blocked in browser settings". Focus returns to the Settings button on close |
| TimesUpAlert, several ringing (B16, 2.0.0) | Same dialog; one row per ringing timer (`times-up-row`), "Stop all" with two or more; its own polite live region | Exactly as below with one ringing timer. Several: rows in ringing order, joins appended, Esc stops the row with focus only. Full rules in 3.17.8 |
| TimesUpAlert | `<dialog>` modal, `role="alertdialog"`, `aria-labelledby` ("Time's up") + `aria-describedby` (label, then "Ended at 14:05" when the ring is late), `data-testid=times-up` | Stop (primary, autofocus) and "+1 min". Esc (dialog `cancel`) = Stop. If audio is locked: "Click anywhere to turn on sound". Pulsing ring animation, static under reduced motion. **"Ended at HH:MM"** (contract 1.7.0, Q12 answered yes): shown exactly when `useTimer().lateRing !== null`, with `HH:MM` = `formatClockTime(lateRing.endedAtMs)` (local 24-hour, leading zeros, no date). The controller sets `lateRing` when this tab starts a ring more than 60 s after the timer's end (3.3), whether the ring comes from a reload, a wake after sleep, a throttled tab or another tab's state. The component keeps no state of its own for it: the 1.6.0 first-render latch (`useState(ringing)`) is removed. A ring that starts on time (60 s late or less) shows no "Ended at". App still mounts TimesUpAlert for the page's lifetime (F19), now for the dialog's focus and sound handling, no longer for this text |
| Toasts | `role="status"` | Offline ready (once, auto-hide 6 s). Update available: persistent with Reload and Dismiss, **shown only while `useTimer().state.status === 'idle'`** (contract 1.8.0; was "suppressed while ringing"). Held back while running, paused or ringing, because a reload loads a fresh document whose audio is locked again until the next gesture, so the next ring could be silent (T15). `needRefresh` stays true while held back, so the toast appears as soon as the timer is idle again (after Stop or Esc; Reset leaves the timer paused, so the toast stays held back). A missed note is idle, so the toast may show with it. Reload calls `pwa.update()`, which reloads **this tab only** (3.10) |
| LiveAnnouncer | visually hidden `div aria-live="polite"` | Announces: "tea, 4 min, started", "Paused", "Resumed", "Reset", "Stopped", "1 minute left" (only when the timer is longer than 2 min; the 2-min test uses the current `segmentMs`, so it includes adjustments), "Added 1 minute" / "Removed 1 minute" (B1, only when `adjust` returned true), "Label cleared" (B22, only when `clearLabel` returned true), "Pinned tea, 4 min" / "Unpinned tea, 4 min" (B4, only when the store's `pin`/`unpin` returned true), "Renamed to tea, 4 min" / "Merged with tea, 4 min" (B10, only when `useRecents().rename` returned `'renamed'` / `'merged'`), "Recent timers cleared" (B12, only when `useRecents().clear` returned true), "Focus view on" / "Focus view off" (B9, from App on each change of `useFocusView().on`, whatever caused it, 3.14). "1 minute left" re-arms whenever more than a minute remains, so +1 min at 0:50 announces it again at 1:00. A −1 min that lands at 1:00 or less triggers "1 minute left" inside the same action; the following "Removed 1 minute" replaces it in the polite region (accepted: the user just acted and the digits show the time) |
| ErrorBoundary | Fallback `main` with "Something went wrong" (no stack trace), "Reload" and "Reset saved data" (removes `chronograph.settings`, `.display` (1.12.0), `.recents`, `.pins` and `.presets` (1.13.0) and `.active` through `AppStorage.forceRemove`, which ignores the version gate, so newer-version data goes too (3.11), then reloads) | ASVS 7.4.1; recovers from a corrupt state the guards didn't catch |

### 2.2 States

| State | CountdownBlock | CommandBar | Recents area | Other |
|---|---|---|---|---|
| **Empty** (idle, no recents, first visit) | Dimmed `0:00`, label "Ready" | Placeholder "tea 4m", hint preview | PresetChips, then "Your last 10 timers will appear here" | Toast "Ready to work offline" once the SW has precached |
| **Idle with recents** | Dimmed `0:00`, label "Ready" | Same | PresetChips, then a grid of up to 10 cards: pinned first in pin order (B4), then unpinned newest first | |
| **All pinned** (B4: 10 pinned) | As idle or running | Same | PresetChips, the 10 pinned cards, then "All 10 places are pinned, so new timers aren't listed. Unpin one to make room." New timers still start and are still saved in `chronograph.recents`; they show again when a pin is removed | |
| **Running** | Label with a "Clear label" button beside it when the timer has a name (B22; after clearing: "Timer" and no button), live digits, progress filling (with "Drain down", B20: draining from full, labelled "Remaining"), Pause, Reset and Stop (B16); below them −1 min and +1 min (B1; −1 min off at 1:00 or less) | Ready for a new timer (since B16 a new one is added beside it, 3.17) | Card of the running timer moved to first place among the unpinned cards; a pinned card stays where it is (B4) | Title `4:00 · tea · Chronograph`, updated each second while visible |
| **Paused** | Digits at reduced emphasis + "Paused" badge, Resume and Reset; −1 min and +1 min as when running (the timer stays paused); "Clear label" as when running (it stays paused) | Same | Same | Title `Paused · 3:12 · tea` |
| **Ringing** | Shows `0:00`, progress full (empty with "Drain down", B20) (behind the alert) | Inert (modal) | Inert | TimesUpAlert open, with "Ended at HH:MM" under the label only when the ring started more than 60 s after the end (`lateRing`, 3.3: after a reload, a wake from sleep, heavy throttling, or adopted late from another tab). Sound loops. Title flashes `Time's up: tea` (or `Time's up` with no label) / the flasher's base, which stays at its default `Chronograph`. The CountdownBlock title effect (F14) writes `document.title` for idle, running and paused only and leaves it alone while ringing; `alarm.silence()` restores `Chronograph` before that effect sets the next state's title. Notification if the page is hidden and notifications are enabled and granted |
| **Renaming a card** (B10, any timer state except ringing, which makes the page inert) | Unchanged: the running or paused timer keeps its name, even when it was started from this card (Q42); digits keep counting behind the dialog | Inert (modal) | Inert; behind the dialog the card still shows its old name until Save | RenameDialog open, the name selected. Every shortcut is off (`dialog[open]`). If the timer rings meanwhile, the alert opens over the dialog, and after Stop the dialog is still open with the typed text |
| **Confirming a clear** (B12, any timer state except ringing) | Unchanged; a running timer keeps counting and keeps its name | Inert (modal) | Inert; cards unchanged until Clear | ClearRecentsDialog open, focus on Cancel. Every shortcut is off (`dialog[open]`). If the timer rings meanwhile, the alert opens over the dialog, and after Stop the dialog is still open |
| **After a clear** (B12) | Unchanged | Unchanged | With pins: PresetChips, the pinned cards only, no Clear button; without: PresetChips and "Your last 10 timers will appear here" | "Recent timers cleared" announced; focus on the "Recent" heading |
| **Focus view** (B9, any timer state; 3.14) | Label, Paused badge, large digits (`--font-size-digits-focus`), progress bar, Pause/Resume and Reset (Q49), sound check notice when shown; centred in the viewport. No Clear label, no −1/+1 min, no missed note | Hidden (`hidden`; typed text kept) | Hidden, presets included (sheet state kept) | TopBar hidden; "Leave focus view" button at the top inline-end corner. Fullscreen where the browser allows it, otherwise the same view in the window. Toasts, the time's-up alert and the title flash unchanged. Not stored: a reload shows the normal view |
| **Several timers** (B16, 2-4) | Equal grid of tiles (3.17.4), each with its own state from the rows above; visually hidden `h1` "N timers" | Ready; a start adds a timer | Unchanged | Title follows the next timer to ring (`… · +2 more · Chronograph`); icon and badge likewise (3.17.7) |
| **Four timers, fifth start** (B16) | Unchanged | Text kept; preview "4 timers are going. Stop one, then press Enter again." | Unchanged (nothing recorded) | Toast "4 timers are going. Stop one to start another." with Dismiss, until one stops |
| **Several ringing** (B16) | Each ringing tile at `0:00` behind the alert | Inert | Inert | One alert listing each in ringing order with Stop and +1 min, plus Stop all; one continuous sound; title `Time's up: 2 timers` (3.17.8) |
| **Missed** (restored more than 60 min after end) | Idle + MissedNote "‘tea’ finished at 14:05" with Dismiss | Same | Same | No sound |
| **Offline** | No change | No change | No change | Offline chip in TopBar. Every feature works, including background rotation (B18: bundled photos only, served from the SW precache) |
| **Rotating background** (B18, any timer state) | Unchanged; a step changes only the Background layer, so the digits never re-render or flicker | No change | No change | Photo changes every 5, 15 or 60 min with a crossfade (instant under reduced motion). In a hidden tab it changes on return, straight to the right photo |
| **Storage unavailable** | No change (timer works in memory) | No change | Works for this session only | "Not saving" chip with the explanation "Recent timers and settings won't be kept after you close this tab" |
| **Audio unsupported** (no `AudioContext`) | No change | No change | No change | Settings sound section says "Sound isn't available in this browser". Ringing still flashes and notifies |

### 2.3 Keyboard (`resolveShortcut`, pure)

`resolveShortcut` owns only the rows marked **resolveShortcut**; for every other row it returns `null` and the named
component handles the key. It returns `null` for everything while `modalOpen` (the native `<dialog>` owns Esc) and while
`isComposing`.

| Key | Where | Action | Handled by |
|---|---|---|---|
| Any printable character (`key.length === 1`, no Ctrl/Meta/Alt, not Space) | focus outside a text field, no modal | `preventDefault`, focus the bar, append the character | resolveShortcut (`focusBar`) |
| `/` | outside a text field, no modal | focus the bar (character not inserted) | resolveShortcut (`focusBar`, insert null) |
| Enter | in the bar | start if the preview is ok | CommandBar (`resolveShortcut` returns null) |
| Space | focus on body, CountdownBlock or another non-interactive element (target `other`), no modal, running or paused | toggle pause. Ignored on buttons, inputs and radios, and on key repeat | resolveShortcut (`togglePause`) |
| Esc | any target except the bar (`text-input`, `interactive`, `other`), no modal, running or paused, **not in focus view** (B9). Ignored on key repeat (since 1.18.0) | stop (to idle) | resolveShortcut (`stop`) |
| Esc | **in focus view** (B9: `ctx.focusView`, which also covers 1 s after a fullscreen exit ended it), any target and status, no modal. Ignored on key repeat | leave focus view; **never stops** the timer (3.14) | resolveShortcut (`leaveFocusView`) |
| Esc | in the bar | clear the text and blur | CommandBar (`resolveShortcut` returns null) |
| Alt+Shift+F (Option+Shift+F on Mac; matched on `event.code` `KeyF`, never on `key`). **B9** | anywhere including the bar, no modal, no Ctrl or Meta, any status. Ignored on key repeat. Plain Alt+F is not handled | enter focus view, or leave it | resolveShortcut (`toggleFocusView`) |
| Printable characters and `/` | **in focus view** (B9) | nothing, not prevented: the bar is hidden, so typing would go nowhere visible | resolveShortcut (null) |
| Esc | settings open | close settings | native dialog (`resolveShortcut` returns null: modal) |
| Esc | alert open | Stop (B16, several ringing: only the row that has focus, 3.17.8) | TimesUpAlert via dialog `cancel` (`resolveShortcut` returns null: modal) |
| Space, Esc | **several timers** (B16, 2.0.0) | act on the timer whose tile contains the target (`shortcutTimer`); with focus in no tile, nothing and not prevented. One timer: the rows above, unchanged. Esc that would stop is dropped for 1 s after the number of timers drops for any reason, another tab included (`ESC_STOP_GRACE_MS`, `lastDropAtMs`) | useGlobalShortcuts (`ctx.status` of that timer; 3.17.5) |
| Alt+Shift+1 ... Alt+Shift+9, Alt+Shift+0 (Option+Shift on Mac; matched on `event.code` `Digit1`..`Digit0`, never on `key`; numpad digits never match). **B8, every platform** | anywhere including the bar, no modal, no Ctrl or Meta. Ignored on key repeat (holding the keys restarts once) | restart card 1..10 in screen order, pinned first (B4); Alt+Shift+0 = 10th. No-op when there's no such card | resolveShortcut (`restartRecent`) |
| Alt+1 ... Alt+9, Alt+0 (Option on Mac; same matching) | as the row above, **only when `ctx.altDigits`** (B8: false where the browser or desktop uses Alt+1-9, i.e. `DeviceTraits.altDigitsTaken`). When false: `null`, no `preventDefault`, so the browser or desktop keeps the key | as the row above | resolveShortcut (`restartRecent`) |
| IME composing (`isComposing`) | anywhere | ignored | resolveShortcut (null) |

Esc in a non-bar text input (`text-input`) stops a running or paused timer, like any other non-bar target. Today every
other text field sits inside a modal, so this only matters if a non-modal text field is added later; revisit then.

**Second restart binding (B8, contract 1.15.0; resolves Q7).** Before B8, the design said Chrome and Firefox on Linux
reserve Alt+1-9 for tab switching, so the page never receives them (Q7). The sources say otherwise (checked 2026-12-14),
and task B8f confirms the result on real browsers:

- **Who binds Alt+digit.** Chrome binds Alt+1-9 to "select tab" on Linux and Android only, as well as Ctrl+1-9
  (`kAltTabSelectAcceleratorMap`, guarded by `IS_LINUX || IS_ANDROID`, in
  [`chrome/browser/ui/accelerator_table.cc`](https://chromium.googlesource.com/chromium/src/+/main/chrome/browser/ui/accelerator_table.cc)).
  No Chrome accelerator uses Alt+Shift or Ctrl+Alt with a digit. Firefox's GTK builds (Linux and BSD) hardcode Alt+1-9
  for tabs ([bug 1389644](https://bugzilla.mozilla.org/show_bug.cgi?id=1389644), from bug 429219: Ctrl+digit types
  characters on some layouts). ChromeOS uses Alt+1-9 for shelf apps at the OS level
  ([Chromebook shortcuts](https://support.google.com/chromebook/answer/183101)). The i3 window manager defaults to Alt as
  `$mod`, with `$mod+N` and `$mod+Shift+N` for workspaces ([i3 user guide](https://i3wm.org/docs/userguide.html)).
- **Who gets the key first.** Neither browser reserves the tab keys. Chrome's reserved list in
  `IsReservedCommandOrKey` covers close and new tab or window, restore tab, next and previous tab, and exit, but not
  `IDC_SELECT_TAB_*` ([browser_command_controller.cc](https://chromium.googlesource.com/chromium/src/+/d4afc97b7/chrome/browser/ui/browser_command_controller.cc);
  the current file delegates to the same check). Firefox
  [bug 1475551](https://bugzilla.mozilla.org/show_bug.cgi?id=1475551) reports pages taking Alt+1 on Linux, fixed per site
  with the "Override keyboard shortcuts: Block" permission. So by default **the page gets Alt+1-9 first, and today's
  `preventDefault` takes them from Linux users while Chronograph has focus**: Alt+2 pressed to reach tab 2 replaces the
  running timer with card 2. The page never sees them only when the desktop takes them first (ChromeOS, i3 with Alt)
  or when Firefox's per-site permission is set to Block.

| Candidate | Verdict | Evidence |
|---|---|---|
| A bare digit 1-9, 0 with focus outside a text field | Rejected | Digits already "type anywhere" into the bar (`5m` typed anywhere starts with `5`), so a digit would mean two things. In browse mode screen readers move by heading level on digits: NVDA 1-9 ([user guide](https://download.nvaccess.org/documentation/userGuide.html)), JAWS 1-6 ([Surf's Up](https://www.freedomscientific.com/SurfsUp/Navigating.htm)), Orca 1-6 ([GNOME help](https://help.gnome.org/orca/commands_structural_navigation.html)), VoiceOver single-key Quick Nav ([Apple](https://support.apple.com/guide/voiceover/vo27943/mac)), so the page never sees them there. A shortcut made only of character keys falls under WCAG 2.1.4, which needs a way to turn it off or remap it ([Understanding 2.1.4](https://www.w3.org/WAI/WCAG22/Understanding/character-key-shortcuts.html)), and speech input that types digits would restart timers |
| Ctrl+Alt+digit | Rejected | Windows treats Ctrl+Alt as AltGr, so on German, Polish, Czech and many other layouts Ctrl+Alt+digit types a character (German AltGr+7, 8, 9, 0 give `{ [ ] }`), and Microsoft advises apps not to use Ctrl+Alt shortcuts ([Raymond Chen](https://devblogs.microsoft.com/oldnewthing/20040329-00/?p=40003)). The bar would lose those characters. On a Mac, Control+Option is VoiceOver's VO modifier ([Apple](https://support.apple.com/guide/voiceover/vo27943/mac)) |
| `r`, then a digit | Rejected | `r` types into the bar today (`rice 15m`); a sequence would hold back or swallow it. Screen reader browse modes use `r` (NVDA: radio button). Character keys only, so WCAG 2.1.4 applies as for bare digits |
| **Alt+Shift+digit** | **Chosen** | No Chrome binding on any platform (accelerator table above) and no Firefox one (its tab keys are Alt, Ctrl or Cmd with a digit, without Shift). None in GNOME's default shortcuts ([GNOME help](https://help.gnome.org/users/gnome-help/stable/shell-keyboard-shortcuts.html.en)) or ChromeOS's list (above); KDE Plasma moved its window-manager keys to Meta in 6.6 ([KDE bug 508187](https://bugs.kde.org/show_bug.cgi?id=508187)) and no Alt+Shift+digit default was found. NVDA treats any key with a modifier other than Shift as a command, not a character (`isCharacter` in [keyboardHandler.py](https://github.com/nvaccess/nvda/blob/master/source/keyboardHandler.py)), so browse mode passes it to the page. JAWS's heading-level keys with modifiers all include Insert ([JAWS keystrokes](https://support.freedomscientific.com/content/html/jawshq/JAWS-Keystrokes.html)). No Control, so it isn't a VoiceOver chord. It includes a non-character key, so WCAG 2.1.4 doesn't apply. It already reaches `resolveShortcut` today, which ignores `shiftKey` on the Alt row; B8 makes it a documented, tested binding |

Overlaps found and accepted (Q38): **Orca** lists headings at level N on Alt+Shift+1-6 while structural navigation is
active ([GNOME help](https://help.gnome.org/orca/commands_structural_navigation.html)), that is, in browse mode and not in
a text field. There, Alt+Shift+1-6 go to Orca, while Alt+Shift+7-9 and 0, focus mode, the bar and the card buttons still
work. **Windows** switches input language on Left Alt+Shift when two or more are installed. Reports suggest it fires
only when Alt+Shift is pressed and released on its own, but Microsoft doesn't document this, so B8f checks it; Windows
keeps Alt+digit anyway. **i3 with Alt as `$mod`** takes both chords; nothing in a page can help, and the cards stay
clickable. The XKB option `grp:alt_shift_toggle` (not a default) switches layout on Alt+Shift; the restart still works
because `code` doesn't depend on the layout.

**Rules (B8):**
1. **One rule everywhere for the new binding.** Alt+Shift+digit restarts on every platform (Option+Shift on a Mac).
   Plain Alt+digit stays where nothing else uses it (Windows, macOS, iPadOS with a keyboard). It is not handled where
   the browser or desktop uses it (`DeviceTraits.altDigitsTaken`: the user agent has `X11`, `Linux` or `CrOS`, which
   covers Linux and BSD desktops, ChromeOS and Android), so those users keep their tab and shelf keys (Q36).
   `useGlobalShortcuts` and RecentsGrid pass `altDigits = !services.device.altDigitsTaken`. A wrong guess only adds or
   drops the plain-Alt alias, never the Alt+Shift binding (T18).
2. **Physical keys.** Match `event.code` `Digit0`-`Digit9` only. `key` differs by layout and modifier: Option+Shift+1
   on a US Mac gives `⁄`, Shift+1 on US gives `!`, and on French AZERTY Shift and the `1 &` key give `1`. Where digits
   need Shift (AZERTY and others), Alt+Shift with the digit key is simply Alt plus the digit as it is typed. Numpad
   keys (`Numpad1`) never match, so Windows Alt codes (Alt with numpad digits) keep working. A right Alt that works as
   AltGr never matches: Windows reports it as Ctrl+Alt (excluded by "no Ctrl"), and Linux reports AltGraph, not Alt.
3. **Repeat.** `event.repeat` gives `null`: holding the keys restarts once. Two different digits pressed while the
   modifiers are held restart twice; the second replaces the first, as with two clicks.
4. **IME.** `isComposing` gives `null` before anything else (unchanged). IMEs don't compose under Alt.
5. **Command bar.** Active in the bar, as Alt+digit is, with `preventDefault`, so no character is typed. Cost: on a Mac,
   Option+Shift+digit characters (`⁄ € ‹ › ﬁ ﬂ ‡ ° · ‚` on the US layout) can't be typed in the bar, as Option+digit
   characters can't today (Q39). On Windows and Linux, Alt+Shift+digit types nothing in a text field anyway.
6. **Modal, Ctrl, Meta.** `null` while a modal is open (the Presets editor's field is inside Settings) and whenever Ctrl
   or Meta is held, as before.
7. **Pins and presets.** Both bindings use the same numbering: N is the card's place in `useRecents().items`, pinned
   first (B4). Presets have no keys (Q30).
8. **`aria-keyshortcuts`** comes from `restartKeyShortcuts(index, altDigits)`: `"Alt+Shift+1 Alt+1"`, or `"Alt+Shift+1"`
   where Alt+digit is taken. ARIA lists the keys pressed, not the character they make ("Shift+2", not "@";
   [MDN](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-keyshortcuts)), and
   its `Alt` also stands for Option.

**Discoverability (Q37).** `aria-keyshortcuts` on each Restart button, and a **Keyboard shortcuts** list in Settings
(`src/components/SettingsDialog/KeyboardShortcuts.tsx`). It is a `details` after Presets and before Credits, styled
like Credits (`.credits`, `.summary`; summary at least `--target-min` high), collapsed by default, with
`data-testid="keyboard-shortcuts"`. The summary reads "Keyboard shortcuts". Inside is a `dl`: each `dt` holds the keys,
one `kbd` per key (so the `dt`'s text is exactly the left column), and each `dd` the action. Rows in this order, exact
text:

| `dt` text | `dd` text | Shown |
|---|---|---|
| `Alt+Shift+1 to 9, 0` | `Restart card 1 to 10. Pinned cards come first.` | always |
| `Alt+1 to 9, 0` | `The same.` | only when `altDigits` |
| `/ or start typing` | `Go to the new timer box.` | always |
| `Enter` | `Start the timer you typed.` | always |
| `Space` | `Pause or resume. With several timers, the one you're in.` | always (text since B16) |
| `Esc` | `Stop the timer. With several timers, the one you're in. In focus view, leave focus view instead.` | always (text since B16) |
| `Alt+Shift+F` | `Focus view: show only the timer and keep the screen on. The same keys leave it.` | always (B9; text since B26, Q56) |

Then a `p`: "On a Mac, Alt is Option. Use the number keys above the letters, not the number pad. With a screen reader
in browse mode, switch to focus mode if a key does nothing." Static text, no live region; tokens only (`kbd` gets a
border and `--color-surface` from tokens). Cards get no visible key hint: ten "Alt+Shift+N" labels would crowd the 5 × 2
grid, and phones rarely have a keyboard.

**No adjust shortcut (B1, contract 1.10.0).** `resolveShortcut` is unchanged. `+`, `-`, `=` and `_` are printable, so
outside a text field they already focus the bar and insert themselves (the "type anywhere" row); binding them would make
those keys mean two things depending on the timer's status. ArrowUp/ArrowDown on target `other` scroll the page, and
Ctrl/Meta combinations are browser zoom. The −1 min and +1 min buttons are in the tab order after Reset. A shortcut is
open question Q17.

**No clear-label shortcut (B22, contract 1.11.0).** `resolveShortcut` is unchanged: every printable key outside a text
field already types into the bar, and Delete/Backspace on target `other` would be a destructive key with no visible
cue. The button is in the tab order before Pause/Resume.

**No rename shortcut (B10, contract 1.16.0).** `resolveShortcut` is unchanged. F2 or Enter on a card would need a
focused card, and a focused card's Rename button is one Tab after its Restart button. While RenameDialog is open
`modalOpen` is true (`useGlobalShortcuts` checks `dialog[open]`), so no key restarts, stops or pauses; Enter in the
field submits the form and Esc is the dialog's `cancel`. The field is inside a modal, so the "Esc in a non-bar text
field" note above still doesn't apply.

**No clear-recents shortcut (B12, contract 1.17.0).** `resolveShortcut` is unchanged: a destructive action that is
rare and has a visible 44 px button doesn't need a key. While ClearRecentsDialog is open `modalOpen` is true, so no
key restarts, stops or pauses.

**Focus view key (B9, contract 1.18.0; rules in 3.14).** The key had to clash with nothing that B8's evidence above
covers: type-anywhere, screen reader browse mode, WCAG 2.1.4, AltGr layouts and the browsers' own accelerators.

| Candidate | Verdict | Evidence |
|---|---|---|
| `f` (or any bare letter) | Rejected | Types into the bar today (`focus 25`). Browse-mode quick keys: NVDA and JAWS use `f` for the next form field. A character-only shortcut falls under WCAG 2.1.4 (same sources as the bare-digit row above) |
| F11 | Rejected | The browser's own fullscreen (`IDC_FULLSCREEN` is F11 with no modifier in Chrome's [accelerator table](https://chromium.googlesource.com/chromium/src/+/main/chrome/browser/ui/accelerator_table.cc)); it's a different fullscreen that the page can't observe, and Mac keyboards send media keys there by default |
| Esc to enter | Rejected | Esc already stops the timer, and an Esc keydown never grants user activation, so it couldn't request fullscreen |
| Ctrl/Cmd+Shift+F, Ctrl+Alt+F | Rejected | Ctrl/Cmd combinations are browser and OS territory (Cmd+Ctrl+F is macOS full screen); Ctrl+Alt is AltGr on Windows (B8's Ctrl+Alt row) and VoiceOver's VO keys on a Mac |
| Alt+F | Rejected | Chrome's app menu on Windows and Linux (`VKEY_F` with `EF_ALT_DOWN`, `IDC_SHOW_APP_MENU`, accelerator table above); Firefox's File menu on Windows |
| **Alt+Shift+F** | **Chosen** | Chrome's Alt+Shift letters are B, D, T, I, N, A, R, C, P, X, Z and W (accelerator table, checked 2026-12-15); F is free on every platform. Firefox gives Alt+Shift+letter to page `accesskey`s on Windows and Linux, and Chronograph defines none. Same modifier family as the B8 restart keys, so NVDA passes it through in browse mode and it is not a VoiceOver chord; it includes a non-character key, so WCAG 2.1.4 doesn't apply. Matched on `code` `KeyF`, so it works on any layout at the QWERTY F position (on Dvorak that is the U key; accepted, as `code` is what B8 uses) |

Overlaps found and accepted (Q52): **Orca** lists form fields on Alt+Shift+F while structural navigation is active
([GNOME help](https://help.gnome.org/orca/commands_structural_navigation.html)), as it lists headings on Alt+Shift+1-6
(Q38); the button always works. On a Mac, Option+Shift+F types `Ï` on the US layout; in the bar the shortcut wins, as
with Option+Shift+digit (Q39). The real-browser checklist in 3.14 confirms Edge, Firefox and Safari.

#### 2.3.1 Real-browser checklist (task B8f)

Playwright sends keys straight into the page, so it can't show what a browser or desktop does with a key first. The
user runs these on real machines with default settings. Setup: Chronograph in tab 1, a second tab open, and at least 7
recent cards (pin none unless a row says so). K1-K4 and K6 must pass before B8 merges. Run K5 and K7-K10 where the
hardware or software is available and record each result (pass, fail, or not run).

| # | Platform | Steps | Pass when |
|---|---|---|---|
| K1 | Ubuntu (GNOME), Chrome stable, US layout | Click the page background, press Alt+Shift+2 | card 2 restarts; the tab doesn't change |
| K2 | as K1 | Press Alt+2, then come back to tab 1 | tab 2 was selected; the Chronograph timer is unchanged (if Q36 keeps Alt+1-0 everywhere: card 2 restarts and the tab doesn't change) |
| K3 | as K1 | Type `tea` in the bar, press Alt+Shift+3 | card 3 restarts; the bar still reads `tea` |
| K4 | Ubuntu (GNOME), Firefox stable | K1-K3 | as K1-K3 |
| K5 | as K4, with Page Info > Permissions > "Override keyboard shortcuts" set to Block | Alt+Shift+2 | card 2 restarts (if not, record it; the Settings note then needs a line) |
| K6 | Ubuntu, French (AZERTY) layout, Chrome or Firefox | Alt+Shift and the `1 &` key | card 1 restarts |
| K7 | Ubuntu, Orca on, Firefox | Browse mode: Alt+Shift+7; then Alt+Shift+1; then Orca+A (focus mode) and Alt+Shift+1 | card 7 restarts; Orca lists level-1 headings (expected, Q38); card 1 restarts |
| K8 | Windows 11, Chrome, two input languages | Alt+Shift+1, then Alt+1 | card 1 restarts each time; record whether the input language changed |
| K9 | macOS, Safari | Option+Shift+1, then the same with VoiceOver on | card 1 restarts both times |
| K10 | Windows, NVDA, Firefox or Chrome | Browse mode: Alt+Shift+1 | card 1 restarts |

---

## 3. Modules

Signatures are the contract in `contracts/modules.md`. This section covers behaviour.

### 3.1 `parseDuration` grammar (`src/domain/duration.ts`, pure)

Normalisation: first `input.length > 160` (UTF-16 code units, `MAX_INPUT_CODE_UNITS`) gives `input-too-long` in O(1),
before any regex, `trim` or code-point scan. Then count code points (more than 80 gives `input-too-long`). Trim. If
empty, `empty`. Split on runs of whitespace into tokens. Matching is case-insensitive. All regexes are anchored with no
nested quantifiers (linear time).

**Length limits and emoji.** Both input and label limits count **code points**, so an emoji costs what it is made of:
`🍵` 1, `👍🏽` 2, `1️⃣` 3, `👨‍👩‍👧‍👦` 7 (4 people + 3 ZWJ), a subdivision flag `🏴󠁧󠁢󠁳󠁣󠁴󠁿` 7. The command bar's `maxLength=160` is a
typing aid, not a bound the parser relies on: Blink and Gecko count UTF-16 code units, Safari has counted grapheme
clusters. So:
- **80 code points**: never blocked by `maxLength` (at most 160 code units and at most 80 graphemes); the parser accepts
  the length (the result depends on the content).
- **81 code points**: `maxLength` lets it through whenever it is 160 code units or fewer (any mostly-BMP text), and the
  parser returns `input-too-long` ("That's too long"). If it is over 160 code units (80 or more astral emoji), a
  code-unit browser stops typing or truncates a paste at 160 units, which is at most 80 code points, so the 81st code
  point never reaches the parser; a grapheme-counting browser lets it through and the parser's 160-unit pre-check
  rejects it. An 81-code-point input is never accepted.
- **Label**: at most 40 code points after `normaliseLabel`; 41 gives `label-too-long` ("Name up to 40 characters").

**`normaliseLabel`** (signature and exact steps in `contracts/modules.md`): whitespace runs become one space; `\p{Cc}`
and `\p{Cf}` are removed (bidi controls U+202A-202E, U+2066-2069, U+200E/200F, U+061C; zero-width U+200B/200C/2060;
soft hyphen; stray tag characters) except U+200D ZWJ and well-formed emoji tag sequences (U+1F3F4 + 1-7 tag letters or
digits + U+E007F); a ZWJ survives only with a non-space, non-ZWJ character on both sides; then collapse and trim.
Variation selectors, skin-tone modifiers and keycaps are not `\p{Cf}`, so every RGI emoji survives unchanged.
U+200C ZWNJ is dropped (it isn't needed for emoji; Persian/Indic text still reads, with joining that may differ).

**Formatters**: `formatDuration` floors fractions; NaN, ±Infinity and negatives give `0 s`. `formatClock` rounds up;
NaN, ±Infinity and negatives give `0:00`.

```
duration   := clock | units | bare
bare       := number                                   ; minutes
clock      := int ":" d2 | int ":" d2 ":" d2           ; m:ss or h:mm:ss; d2 = two digits 00-59
units      := part (ws? part)* (ws? number)?           ; strictly decreasing units h > m > s, each at most once;
                                                       ; trailing bare number = next smaller unit after the last part
                                                       ; (after h -> minutes, after m -> seconds, not allowed after s)
part       := number ws? unit
number     := digit{1,6} ("." digit{1,3})?
int        := digit{1,6}
unit       := h | hr | hrs | hour | hours
            | m | min | mins | minute | minutes
            | s | sec | secs | second | seconds
```

Splitting label and duration: try **suffixes** of the token list from longest to shortest. The first **acceptable** one
wins, and the tokens before it are the label. If no suffix is acceptable, try **prefixes** the same way (`4m tea`,
`2 eggs`). If neither gives an acceptable split, `no-duration`. A split is acceptable when the duration part parses as a
`duration` **and** the label part (its tokens joined by one space) is empty or does **not** itself parse as a `duration`.
So two durations side by side never split into "label + duration": `5m 1h`, `1h 2h`, `30s 10` and `5 5m` are
`no-duration`. A label that merely contains a number still works (`level 2 boss 5m`, `tea 5 5m` -> label `tea 5`). Seconds = `round(h*3600 + m*60 + s)`. 0 gives `zero`, more than 86 400 gives
`too-long`. Label = `normaliseLabel(rest)` (above), and more than 40 code points gives `label-too-long`.

| Input | Result |
|---|---|
| `5m`, `5 min`, `5` | 300 s, label null |
| `90s`, `90 sec` | 90 |
| `1:30`, `01:30` | 90 |
| `90:00` | 5400 |
| `1:05:00` | 3900 |
| `1h`, `1 hour` | 3600 |
| `1h30`, `1h 30`, `1h30m`, `1.5h` | 5400 |
| `1h15m`, `1h 15m`, `1 hour 15 minutes` | 4500 |
| `4m30s`, `4m30`, `4m 30` | 270 |
| `2.5` | 150 |
| `0.6s` | 1 |
| `24h`, `24:00:00` | 86400 |
| `tea 4m` | 240, `tea` |
| `  Tea   4M ` | 240, `Tea` |
| `focus 25` | 1500, `focus` |
| `4m tea` | 240, `tea` |
| `2 eggs` | 120, `eggs` |
| `level 2 boss 5m` | 300, `level 2 boss` |
| `tea 5 min` | 300, `tea` |
| `` (empty), `   ` | `empty` |
| `tea 5 5m` | 300, `tea 5` |
| `tea`, `1:5`, `1:60`, `5m 1h`, `1h 2h`, `30s 10`, `5 5m`, `-5m`, `5x` | `no-duration` |
| `0`, `0:00`, `0.2s` | `zero` |
| `25h`, `24:00:01`, `1441` | `too-long` |
| 41-character label + ` 5m` | `label-too-long` |
| 81 characters | `input-too-long` |
| `🍵 tea 4m` | 240, `🍵 tea` |
| `👨‍👩‍👧‍👦 5m`, `🏴󠁧󠁢󠁳󠁣󠁴󠁿 5m`, `👍🏽 5m` | 300, label unchanged (ZWJs, tag sequence and modifier kept) |
| `te`U+202E`a 4m`, `te`U+2066`a`U+2069` 4m`, `t`U+200B`ea 4m` | 240, `tea` |
| U+200B ` 5m`, U+200D ` 5m`, U+202E ` 5m` | 300, label null |
| `a`U+200D` 5m`, `a`U+200D U+200D`b 5m`, `a`U+E0041` 5m` | 300, `a` / `ab` / `a` |
| 40-code-point label containing `👨‍👩‍👧‍👦` + ` 5m` | 300, label kept; one more code point gives `label-too-long` |
| 80 code points (e.g. 77-character text + ` 5m`, or 79 spaces + `5`) | not `input-too-long` |
| 81 BMP code points | `input-too-long` (code-point count) |
| 80 astral emoji (160 code units) | not `input-too-long` (then `no-duration`) |
| 81 astral emoji (162 code units), 80 astral emoji + `a` (161 units) | `input-too-long` (pre-check) |

Each row is a test case. ReDoS guard: a 10 000-character input returns `input-too-long` in under 50 ms, and so must
the worst-case inputs that pass the pre-check, each under 50 ms: 80 code points of `5 ` repeated, of `1.` repeated, of
alternating digits and letters (`1a1a…`), and 80 astral emoji. `normaliseLabel` alone gets a 100 000-character mix of
U+200D, spaces and U+E0020 under 50 ms. Property: `normaliseLabel` is idempotent.

### 3.2 Timer state machine (`src/domain/timerMachine.ts`, pure)

States: `idle`, `running{timer, endsAtMs, segmentMs}`, `paused{timer, remainingMs, segmentMs}`, `ringing{timer, endedAtMs}`.
`segmentMs` is the length of the current run: the full duration, 60 000 after the alert's +1 min, and since 1.10.0
changed by every adjustment (below). It keeps progress right across pause, resume, +1 min and adjustments.

| From \ Event | start(timer) | pause | resume | reset | stop | tick | addMinute | adjust(delta) (1.10.0) | clearLabel (1.11.0) |
|---|---|---|---|---|---|---|---|---|---|
| idle | running (endsAt = now + d, segment = d) | - | - | - | - | - | - | - | - |
| running | running (new timer) | paused (remaining = clamp(endsAt - now)) | - | paused (remaining = segment = d) | idle | now >= endsAt: ringing (endedAt = endsAt). endsAt - now > segment + 1 000: **rebase**, running (endsAt = now + segment, same timer and segment). Otherwise `-` | - | r = clamp(endsAt - now, 0, segment); r = 0: `-`. Else running (endsAt = now + r + a, segment + a), a = applied amount below; a = 0: `-` | label null: `-`. Else running, same endsAt and segment, `timer.label` = null |
| paused | running (new timer) | - | running (endsAt = now + remaining) | paused (remaining = segment = d) | idle | - | - | paused (remaining + a, segment + a); a = 0: `-` | label null: `-`. Else paused, same remaining and segment, `timer.label` = null |
| ringing | running (new timer) | - | - | - | idle | - | running (endsAt = now + 60 000, segment = 60 000) | - | - |

**Adjusting a running or paused timer (B1, contract 1.10.0, ADR 0006).** `adjust` carries a signed integer `deltaMs`
(the buttons send ±60 000) and `now`.
- **Applied amount** `a`: for `delta > 0`, `min(delta, 86 400 000 - segment)` (the segment, and so the time left, never
  passes 24 h, the parser's `MAX_SECONDS`); for `delta < 0`, `-min(-delta, max(r - 1 000, 0))` (never below 1 s left;
  with 1 s or less left it does nothing). A non-integer, unsafe or zero `delta` does nothing.
- **Progress: the segment moves with the time left.** `segment' = segment + a` and `r' = r + a`, so elapsed
  (`segment - r`) is unchanged. The bar is `elapsed / segment`: +1 min moves it back a little (3 min into a 4 min
  timer: 75% to 60%), −1 min moves it forward (1 min into a 4 min timer: 25% to 33%), and the bar never reaches 100%
  from an adjustment because of the 1 s floor. It stays in 0..100% because `0 <= r' <= segment'` holds whenever `0 <= r <= segment` did. The bar's existing
  width transition (`--duration-base`, none under reduced motion) makes the move visible rather than a jump. Why not
  the alternatives: ADR 0006.
- **Running timer that has already ended** (`r = 0`, the tick hasn't run yet): `-`. The tick rings it and the alert
  offers +1 min. This keeps "a timer that reached its end always rings" (goal 2) true even when a click lands in the
  same millisecond.
- **Rebase for free**: `r` is clamped to the segment, and the result sets `endsAt = now + r'`, so an adjustment also
  repairs a running state that was beyond the clock-skew tolerance. A fresh adjusted state has `endsAt - now = r' <=
  segment'`, so it is never rebased afterwards.
- **What doesn't change**: the `TimerSpec` (label, `durationSeconds`), so recents, the label and Reset (back to the
  duration as started) are untouched; `ringing`, `idle` and the missed note; `addMinute`, still ringing-only. `adjust`
  and `addMinute` never apply in the same state, so there is no ordering question between them.
- **Enabled state** (pure `canAdjust(state, remainingMs, delta)`): running or paused, not ended, and the whole step
  fits: `segment + delta <= 86 400 000` for +, `remainingMs > -delta` for −. With `remainingMs` from the view, which
  changes once per displayed second, "−1 min" turns off exactly when the digits show 1:00. The reducer clamps on its own,
  so a stale enabled button can't break the bounds.

**Clearing a timer's label (B22, contract 1.11.0).** `clearLabel` carries no data and no `now`.
- **Applies** exactly when `canClearLabel(state)`: running or paused with `timer.label !== null`. The result is a new
  object of the same status with `timer = { label: null, durationSeconds }` (a new `TimerSpec`, the duration as started)
  and every other field copied: `endsAtMs`, `remainingMs`, `segmentMs`. So the digits, progress, any B1 adjustment, the
  deadline and Reset's target (`durationSeconds`) are all unchanged. A running state past its end (the tick hasn't run
  yet) is still cleared: the change can't move or skip the ring, and the next tick rings it with no label.
- **What idle means here.** `idle` is `{ status: 'idle' }` and keeps no timer: Stop drops the label and the duration,
  and the CountdownBlock shows "Ready" and `0:00`. Reset doesn't go to idle; it leaves the timer **paused** at its full
  duration with its label, which is the backlog's "after Reset" case and is covered as paused. So idle has nothing to
  clear and returns the same object, with or without a missed note. The missed note is a record of a timer that already
  ended and has its own Dismiss.
- **Ringing: `-`.** The alert is modal, so the CountdownBlock and its button are inert; the ring has already put the
  label into the flashing title and any system notification, and clearing it underneath would make the alert, the title
  flasher and the notification disagree. After the alert's +1 min the timer is running again, keeps its label and can be
  cleared then.
- **Unlabelled: `-`**, the same object, so a double click, or a click on a stale button after another tab cleared it,
  writes and announces nothing.
- Why a new event rather than `start({ label: null, durationSeconds })`: start would reset the time left to the full
  duration, drop adjustments and add a recent, which is exactly what the story rules out.

`-` returns the same state object. `tick` before the end time returns the same object (the controller derives
`remainingMs` itself), unless it rebases. `restoreTimer` applies the ADR 0002 policy (ring window 60 min, otherwise
`missed`), then the same rebase.

**Clock bound for running timers (contract 1.5.0, T2, ASVS 5.1.4).** A running timer can never legitimately end more
than `segmentMs` from now. `endsAtMs - now > segmentMs + CLOCK_SKEW_TOLERANCE_MS` (1 000 ms) means the wall clock was
set back, or the stored value was edited (devtools, an extension, another tab). Decision: **rebase** to
`endsAtMs = now + segmentMs` (same timer, same `segmentMs`), not reject.
- Why not reject: rejecting buys no security. Anyone who can write `chronograph.active` can already store a valid
  24-hour timer, and the rebase caps the delay at `segmentMs` (at most 24 h), the same bound. Rejecting would also throw
  away the user's real timer after an ordinary clock correction (availability, goal 2).
- Why 1 000 ms: `Date.now()` jitter and small NTP steps are milliseconds; one displayed second hides the tolerance
  completely. `start` sets `endsAt - now = segment` exactly, so a fresh timer never rebases.
- Cost: after a clock change the timer restarts its segment from full (the elapsed part before the change is lost),
  because a wall clock can't tell how much really elapsed. The display already capped at `segmentMs` (ADR 0002), so the
  digits don't jump.
- Where: pure, in `timerMachine.ts`. `restoreTimer` (boot and adoption from another tab) and the reducer's `tick`
  (display, deadline and wake ticks, so a timer in memory recovers within a second when visible, or at the next wake
  or deadline when hidden). Not in `activeKey.decode`: the guard has no `now` and stays a pure function of the stored
  value.
- **Paused**: no clock check needed. The guard already requires `remainingMs <= segmentMs`, and `resume` sets
  `endsAt = now + remaining`. **Ringing**: unchanged; it rings at once, and a strange `endedAtMs` only affects the
  "Ended at HH:MM" text (through `lateRingAt`, 3.3: a past value can make the ring late, a future one never does).
- Order in `restoreTimer`: ended (ring or missed) first, then rebase, then unchanged. A rebased timer is never ended.

### 3.3 Timer controller (`src/timer/timerController.ts`)

Since B16 (contract 2.0.0) the controller holds up to 4 timers; the rules below apply per timer, and 3.17.3 replaces what
they say about one deadline, one display tick, `chronograph.active`, the ring callbacks and adoption.

- Holds `TimerState`, exposes a `TimerView` snapshot. The snapshot object changes only when the state, the displayed second
  or `missed` changes, so `useSyncExternalStore` re-renders at most once a second.
- **Deadline timeout**: one `scheduler.setTimeout(endsAtMs - now)`, re-armed on every state change and cleared when not running.
  The delay is also clamped to the `setTimeout` maximum (2^31 - 1 ms) with a re-arm if it fires early; that clamp only
  stops a busy loop. Since 1.5.0 the real bound is the rebase (3.2): every running state the controller holds came
  through `restoreTimer` or `timerReducer`, so the delay is at most `segmentMs + 1 000` ms. Keep the clamp as defence
  in depth.
- **Rebase persistence** (1.5.0): a rebase at boot (restored state differs from the stored one) or from a tick is
  persisted like any state change, which repairs the stored value. A rebase of a state adopted from another tab is
  **not** written back (unchanged rule, no echo loop). The stored value is rebased again by any tab that reads it, and
  the next state change overwrites it. Two tabs that rebase within the same second can differ by a few milliseconds
  until the next change; that is invisible.
- **Display tick**: chained at `remaining % 1000 || 1000` ms while `visibility.isVisible()`. Stopped while hidden.
- `visibility.onWake`: immediate tick (catches sleep and background).
- On entering `ringing`: `onRingStart(timer, endedAtMs)`. On leaving it: `onRingStop()`.
- **Late ring** (contract 1.7.0, Q12 answered yes by the user on 2026-12-11). The view carries
  `lateRing: { endedAtMs, ringStartedAtMs } | null`; TimesUpAlert shows "Ended at HH:MM" exactly when it is non-null.
  - **Rule** (pure, `lateRingAt(state, now)` in `timerMachine.ts`): late when the state is `ringing` and
    `now - endedAtMs > LATE_RING_THRESHOLD_MS` (60 000 ms, strictly greater), where `now` is this tab's clock when it
    starts the ring.
  - **Why 60 s.** On-time rings must never qualify: the un-chained deadline in a hidden tab fires about 1 s late at most
    (ADR 0002); Chrome's intensive throttling aligns chained timers to 1 minute, and the threshold covers it even if a
    wake or display tick ends up doing the ringing; `CLOCK_SKEW_TOLERANCE_MS` (1 s) can delay a ring by up to 1 s. And
    the text has minute resolution: under a minute late, "Ended at" would show the current or previous minute, which says
    nothing. Exactly 60 000 ms is not late (boundary test).
  - **When it is computed.** In `commit` (and in the boot path), before `refresh()`, whenever the state object changes:

    | prev → next | `lateRing` |
    |---|---|
    | anything not ringing → `ringing` (tick: deadline, display, wake; `start`/`addMinute` never produce ringing) | `lateRingAt(next, clock.now())` |
    | boot: `restoreTimer` result is `ringing` (a stored running state ended 60 min ago or less, or a stored ringing state) | `lateRingAt(state, clock.now())`, the same `now` passed to `restoreTimer` |
    | adoption (`onExternalChange`): not ringing → `ringing` | `lateRingAt(next, clock.now())` |
    | `ringing` → `ringing` with a **different** `endedAtMs` (adoption of another tab's different ring) | `lateRingAt(next, clock.now())` |
    | `ringing` → `ringing` with the **same** `endedAtMs` (another tab wrote the ring this tab already shows) | unchanged (the same object, null or not) |
    | → any non-ringing state (stop, start, addMinute, adoption of running/paused/idle, missed) | `null` |

  - **One rule for boot and live.** A boot restore is no longer always "Ended at": a reload 30 s after the end shows the
    alert without it, a reload 61 s or more after the end (up to the 60-min ring window) shows it, and so does a live
    ring after a sleep or throttling of more than 60 s. A reload while a ring has been going for over a minute also shows
    it (the stored `endedAtMs` is that old), which is true. Missed timers (more than 60 min, boot and adoption only) are
    unchanged: idle + MissedNote.
  - **Adopted rings.** Each tab applies the rule with its own clock at the moment it starts ringing, so tabs can differ:
    tab A rings on time at 14:05 (no "Ended at"); tab B was frozen, wakes at 14:12 and rings late ("Ended at 14:05").
    If B's ringing write reaches A, A keeps its null (same `endedAtMs`, same ring). Each tab tells its own user when it
    rang. Nothing about lateness is written to storage, so there is nothing to echo.
  - **Not persisted.** `chronograph.active` is unchanged (`RingingState` already stores `endedAtMs`); lateness depends
    on when a tab started ringing, which is per tab, and a reload re-derives it from `endedAtMs`. No schema version bump,
    no migration.
  - **Bounds.** `lateRing` never feeds arming, persistence or the ring callbacks, so T2 (rebase, deadline at most
    `segmentMs + 1 000` away) and T14 (audio fallback, flash and notification independent of audio) are untouched. A
    tampered stored `endedAtMs` can only switch the text on (a past value) or off (a future value); `formatClockTime`
    renders any `EpochMs` as React text.
  - **Clock set forward** while running: the ring comes early by the wall clock (ADR 0002, unchanged) and, if the jump
    is more than 60 s past the end, counts as late and shows the end time in the new clock. Accepted: wall-clock semantics.
- Persists through `storage.write(activeKey)` on every running, paused or ringing state change. Idle calls
  `storage.remove(activeKey)` and **never** `write(activeKey, idle)`: `activeKey.encode` throws for idle and the write
  would be dropped, leaving the old timer stored (3.11). Follows
  `storage.onExternalChange(activeKey)`: adopts the other tab's state without writing it back (no echo loop).
- Boot: `restoreTimer(storage.read(activeKey), clock.now())`.
- **Adjust** (1.10.0, B1): `adjust(deltaMs)` is `dispatch({ type: 'adjust', deltaMs, now: clock.now() })` and returns
  `next !== prev`. Nothing else is new: the usual `commit` persists the adjusted running or paused state to
  `chronograph.active` (reload keeps it), re-arms the deadline to the new `endsAtMs`, re-arms the display tick and
  publishes a new snapshot at once (the state object changed). Another tab adopts it through `onExternalChange` and
  `restoreTimer`, which returns it unchanged because `endsAt - now <= segment`. Two tabs adjusting in the same instant:
  last write wins, as for every other action. `lateRing` is unaffected (adjust never produces or leaves `ringing`).
- **Clear label** (1.11.0, B22): `clearLabel()` is `dispatch({ type: 'clearLabel' })` and returns `next !== prev`. The
  usual `commit` writes the running or paused state with `timer.label: null` to `chronograph.active` (so a reload keeps
  it unnamed), re-arms the deadline (same `endsAtMs`, so the ring time doesn't move) and publishes a new snapshot at
  once. Another tab adopts it through `onExternalChange`, and `restoreTimer` returns it unchanged (paused, or running
  within tolerance), so both tabs show "Timer". Clear in one tab and adjust in another in the same instant: last write
  wins, as for every action (the loser's change is lost, never merged). `lateRing` is unaffected. What then uses no
  label, all through existing null-label paths with no new code: the document title (`4:00 · Chronograph`,
  `Paused · 3:12`, F14 `buildTitle`); at the ring, `alarm.ring(timer)` gets `label: null`, so the title flashes
  `Time's up`, a notification's body is `formatDuration(durationSeconds)` (3.7), and TimesUpAlert shows no label line;
  a missed note after a long close reads "Timer finished at 14:05".

### 3.4 Recents (`src/domain/recents.ts` pure, `src/recents/recentsStore.ts`)

- `addRecent`: merge key = lower-cased label (or empty) + duration. A merged entry keeps its `id`, takes the new label casing
  and `lastUsedAtMs`, and moves to the front. The list is capped at 10 (the oldest drops off).
- Added when a timer **starts** from the bar, a preset or a card. The alert's +1 min, the countdown's −1 min and +1 min
  (B1) and resume don't add, and an adjusted timer's card keeps its original duration.
- **Clear label (B22) neither adds nor edits a recent.** The card the timer started from keeps its label ("Restart tea,
  4 min"); recents record what was started, and editing a card would be a second, hidden way to rename history. Adding
  an unlabelled card at clear time would put a card on the list for a timer nobody started. Starting the unlabelled time
  later (typing `4m`, the 4 min preset, or an unlabelled card) adds or merges an unlabelled recent as usual. Clearing is
  not a privacy delete: the name stays in `chronograph.recents` until that card is deleted (T11). Since B10 the card
  itself can be renamed, or its name removed, through its own visible Rename button (3.4b); clearing the running
  timer's label still never edits a card.
- **Rename (B10, contract 1.16.0):** `renameTimer`, `RecentsStore.rename`, `useRecents().rename`; rules in 3.4b.
- `remove(id)`. **Clear (B12, contract 1.17.0):** `clearRecents`, `RecentsStore.clear` and `canClear`,
  `useRecents().clear`; rules in 3.4c. Since 1.17.0 the store also re-reads both keys when the tab wakes (3.4c).
- The store persists on change and follows `onExternalChange`.
- **Pins (B4, contract 1.13.0, ADR 0009).** A pinned timer lives in `chronograph.pins` (`SavedTimer`: id, label,
  duration), never in `chronograph.recents` as this version writes it. The store holds `{ pinned, recents }` and shows
  `visibleCards`: all pinned in pin order, then recents that match no pinned timer by id or merge key, cut to
  `10 - pinned`. **Allowance:** pinned timers count toward the 10 cards (`MAX_PINNED` 10), so the desktop 5 × 2 grid
  and Alt+1-0 cover every card. `chronograph.recents` still keeps up to 10 unpinned timers, so cards hidden by pins
  aren't lost and come back on unpin. The rules are pure functions in `recents.ts` (contract):
  - **Start** (`recordStart`, from the bar, a preset, a card or Alt+N): if it matches a pinned timer by merge key, the
    pin doesn't move and keeps its label casing, and nothing is added to recents (any older-tab duplicate is removed).
    Otherwise `addRecent` as before, on a recents list cleared of entries that match a pin.
  - **Pin:** only a shown, unpinned card, and only while fewer than 10 are pinned (with 10 pinned no unpinned card is
    shown, so the UI never offers it). It is appended to the end of the pinned group, so earlier pins keep their Alt
    numbers, and removed from recents. Writes pins, then recents.
  - **Unpin:** the timer goes to the front of recents with `lastUsedAtMs = now` and its id kept, so it stays on screen
    as the first unpinned card (there is always room: one place was just freed). If recents then holds 11, the oldest
    drops. Writes recents, then pins.
  - **Delete:** a pinned card leaves pins, and recents loses any entry with its merge key, so it doesn't come back as
    a recent. Writes recents (if changed), then pins. An unpinned card is deleted as before.
  - **Order of writes:** the key that gains the timer is written first. Another tab adopts each key's event on its own,
    so between the two events it sees a duplicate, which `visibleCards` hides, and never a missing card.
  - **Cross-tab:** both keys are followed with `onExternalChange`; adopted changes are never written back. Concurrent
    edits in two tabs are last-writer-wins per key, as today.
  - **Older app versions in other tabs** (before 1.13.0) never see `chronograph.pins`: they show the unpinned recents
    only, and nothing they do can drop or unpin a pin. A pinned timer they start appears as a duplicate recent there.
    This version hides it and removes it at its next recents write.
  - **Reset saved data** removes both keys. From an older tab it leaves `chronograph.pins`, which is harmless (ADR 0009).

### 3.4a Presets (B7; `src/domain/presets.ts` pure, `src/presets/presetsStore.ts`; contract 1.13.0, ADR 0009)

- **Storage:** `chronograph.presets` v1, a sibling of `chronograph.pins` with the same `SavedTimerV1` item and guard
  helper, 0 to `MAX_PRESETS` (8) items in display order. Absent or invalid, it reads as `DEFAULT_PRESETS` (1, 3, 5,
  10 and 25 min, unlabelled, with fixed ids), so nothing changes until the user edits. Each change writes the whole
  list; the first edit of the defaults writes all of them, including the fixed ids. Older tabs never read the key, so
  they keep the built-in chips and can't overwrite the user's. A future v2 reads here as the defaults, and the gate
  stops this version writing.
- **Editor (in Settings, not on the chip):** a "Presets" section after Progress bar and before Credits, a `fieldset`
  with `legend` "Presets". The chip stays one click to start, and Settings is where every other preference is
  edited. The editor has one row per preset, in order: its text ("tea · 4 min"), then "Edit" and "Remove" buttons
  named "Edit tea, 4 min" and "Remove tea, 4 min" (as Delete on a card; unlabelled "Edit 4 min"). Each button is
  44 px (`--target-min`), tokens only. Below the rows is an **Add** form: a `<label>` "New preset", a text input
  (`maxLength` 160, `autocomplete="off"`, `spellcheck=false`) with `aria-describedby` on a hint `p`, and an "Add
  preset" button.
- **Validation** reuses the command bar exactly: `parseDuration` (label and time in one entry, so "tea 4m", "25m" and
  "1:30" all work), and its labels are already normalised and at most 40 code points. The hint `p` shows the same
  preview and error texts as ParsePreview (`tea · 4 min`, "Add a time, like 5m, 1:30 or 1h15", ...), plus "Already a
  preset" (same merge key as another preset: no silent merge) and "Up to 8 presets" (full). When full, the input and
  button get `aria-disabled="true"` and the hint says "Up to 8 presets. Remove one to add another." On Enter or Add
  with an error, `aria-invalid` is set and nothing is written. On success the input clears and keeps focus.
- **Edit:** the row becomes an input labelled "Edit tea, 4 min", prefilled with `presetText` and focused, with "Save"
  and "Cancel" buttons. It uses the same validation, and a duplicate excludes the preset itself. Enter saves. Esc in
  that input cancels the edit: its `keydown` handler calls `preventDefault`, so the dialog stays open. Save and Cancel
  both return focus to the row's Edit button. Only one row edits at a time.
- **Remove:** immediate, with no confirmation. Focus goes to the next row's Edit button, or the previous one, or the
  "New preset" input. "Restore default presets" is the way back.
- **Restore default presets:** a button under the Add form, rendered only while `isDefault` is false. It calls
  `storage.remove(presetsKey)` and moves focus to the "New preset" input. It is how to get chips back after removing
  them all.
- **Cross-tab:** the store follows `onExternalChange`. If the preset being edited disappears, the edit closes and focus
  goes to the "New preset" input.
- **With B19 and B4:** chips stay above the recents, with no Alt shortcuts, and starting one still adds a recent. A
  preset and a pinned recent may name the same timer. Both show, because they are different lists (Q30).
- **Reset saved data** removes the key, so the built-in chips return.

### 3.4b Renaming a card (B10; contract 1.16.0; `src/domain/duration.ts`, `src/domain/recents.ts`, `src/components/Recents/RenameDialog.tsx`)

**Problem.** A typo in the command bar (`tae 4m`) becomes a recent card. Today the only fix is to start `tea 4m`,
which adds a second card, and then delete the first. **Goal:** fix a card's name in place, on any card, pinned or not,
without adding a card. **Non-goals:** changing a card's time (that is a different timer: start it); renaming the
running timer (Q42); renaming presets (the B7 editor already does it).

**Where it lives.** A Rename button on each card opens a small modal dialog.

| Option | Verdict | Why |
|---|---|---|
| **Rename button on the card, dialog with one field** | **Chosen** | The fix sits on the card that has the typo. The card stays one click to restart, because Restart is unchanged and Rename is its own 44 px button beside Pin and Delete (the B4 pattern). A native modal `<dialog>` brings focus trap, Esc, the phone bottom sheet and `modalOpen` with no new code paths: no shortcut can restart or stop a timer while the user types (2.3). Cost: the action row moves under the card text on desktop too, so cards are one 44 px row taller (Q40) |
| Inline editing inside the card | Rejected | The card is about 185 px wide on a 1024 px desktop and 147 px inside on a 360 px phone, too narrow for a field, Save and Cancel plus an error line. The field would be the first text field outside a modal: Esc in it would stop the running timer and Alt+Shift+digit would restart a card unless `resolveShortcut` grew a special case (2.3). Swapping the Restart button for a field also moves focus inside a list that other tabs can reorder |
| A "Recent timers" list in Settings (like the B7 Presets editor) | Rejected | No card change at all, but the fix is two dialogs away from the typo, and Settings would list the same 10 cards a second time, kept in step with another tab's changes. Q28 put presets in Settings because chips have no action buttons; cards already have Pin and Delete |
| A "More" menu button per card (Rename, Pin, Delete) | Rejected | One button instead of three, but Pin and Delete would each take two steps, the B4 tests and e2e would change, and an ARIA menu needs arrow keys, typeahead and Esc handling for three items |

**Card.** The Rename button is specified in 2.1 (RecentsGrid row). It opens the dialog for its card; the grid keeps the
id being renamed (`renamingId`) and renders one RenameDialog.

**Dialog.** `src/components/Recents/RenameDialog.tsx`, rendered by RecentsGrid. Native `<dialog>`, opened with
`showModal()` and closed with `close()`, as SettingsDialog does. `aria-labelledby="rename-title"`; `h2#rename-title`
"Rename timer". Inside, a `form` whose submit handler calls `preventDefault` (no `method="dialog"`):
- `label` "Name" for `input#rename-input`: `type="text"`, `maxLength={160}` (`MAX_INPUT_CODE_UNITS`, a typing aid as in
  the bar), `autocomplete="off"`, `spellcheck={false}` (T11: browsers' enhanced spell check can send field text to a
  server), `enterkeyhint="done"`, `aria-describedby="rename-time rename-hint"`, `aria-invalid="true"` after a Save that
  failed, until the text changes.
- `p#rename-time`: "The time stays 4 min." (`formatDuration`). The time isn't editable.
- `p#rename-hint`: not a live region (the field's description is read on focus, as ParsePreview). Text from
  `checkLabel(value)` and the cards in `useRecents().items`, with D = `formatDuration(durationSeconds)`:

  | Field | Hint |
  |---|---|
  | ok, label L, no other card with the new merge key | `L · D` ("tea · 4 min"), the chip format |
  | ok, label null (blank), no other card with the new merge key | `D, no name` ("4 min, no name") |
  | ok, another card (other id) has the new merge key | `Matches another card, N. Saving merges them.` where N is that card's text in the chip format ("tea · 4 min", or "4 min") |
  | `input-too-long` | "That's too long" (`PARSE_MESSAGES`) |
  | `label-too-long` | "Name up to 40 characters" (`PARSE_MESSAGES`) |

- Buttons "Save" (`type="submit"`) and "Cancel" (`type="button"`), the SettingsDialog `.button` look, `--target-min`.

Behaviour:
- **Open:** the field holds the card's label (empty when it has none), is focused, and all its text is selected, so
  typing replaces it and an arrow key starts editing.
- **Save** (button or Enter): `checkLabel(value)`. An error sets `aria-invalid`, shows the error hint, writes nothing
  and keeps focus in the field. Otherwise `useRecents().rename(id, label)`, then `close()`. `'unchanged'` (the same
  name, or a race lost to another tab) closes with nothing announced.
- **Cancel, Esc:** the dialog's `cancel` closes it (no `preventDefault`); nothing is written or announced.
- **Focus after close:** after a rename or merge, the Rename button of the card whose merge key is the new one (the
  renamed card, or the card it merged into); after Cancel or Esc, the same card's Rename button; if that card no
  longer exists, the "Recent" heading (`focusHeading`, as after deleting the last card).
- **Another tab:** if the card's id leaves `items` while the dialog is open (deleted, merged away, or pushed off by
  pins), the dialog closes and focus goes to the heading. If its name changes there, the typed text is kept; Save
  then applies to the stored lists as they are.
- **Ring:** the alert opens over the dialog (both in the top layer, the alert last). After Stop or +1 min the dialog
  is still open with the typed text.
- **Layout:** desktop and tablet, a centred panel up to `--panel-width` wide; phone, a bottom sheet the width of the
  screen, as SettingsDialog. Field and buttons wrap, so 360 px has no horizontal scroll with a 40-character name.
  Tokens only.

**Name rules (`checkLabel`, contract 1.16.0).** The same rules as a name typed in the command bar or the Presets
editor, applied to the name alone: the 160-code-unit pre-check and the 80-code-point limit (`input-too-long`), then
`normaliseLabel` (bidi and other format characters removed, emoji kept), then at most 40 code points
(`label-too-long`). `checkLabel` doesn't read a duration, because the field holds only a name: `5m` or `tea 4m` there
is a name, and the hint shows the card text before Save ("tea 4m · 4 min"; Q43). An ok label always passes the
recents and pins guards, and `renameTimer` refuses any label that wouldn't (T2).

**Clearing the name.** A blank field (or one with only removed characters) saves the card with no name ("Restart 4
min"). This is B22's "keep the time, drop the name" for a card; B22's button still clears only the running timer.

**Collisions.** The merge key is unchanged: the label lower-cased plus the time. When the new name gives the card the
merge key of another card, the two merge, and the survivor is the one the storage guards' dedupe would keep, so
renaming never writes a list the guards would change on the next read:
- two recents: the newer survives (lower index, newest `lastUsedAtMs`), with its own id, place and name;
- a recent and a pin: the pin survives with its own name and place;
- two pins: the earlier one in pin order survives.

The hint says so before Save ("Saving merges them"), and the announcement says "Merged with tea, 4 min". Why merge
rather than refuse (the B7 editor's "Already a preset"): the usual case is a typo card next to the correct one, and
the story is to fix typos without cluttering recents; refusing would leave the typo card to be deleted by hand. Nothing
is lost by a merge: both cards start the same timer. Refusing stays a one-line change in the dialog (Q41).

| Before (newest first; pins in order) | Rename | After |
|---|---|---|
| recents `tae 4m`, `coffee 3m` | `tae` to `tea` | recents `tea 4m` (same id, `lastUsedAtMs` and place), `coffee 3m` |
| recents `tae 4m` (newer), `tea 4m` | `tae` to `Tea` | recents `Tea 4m` (tae's id); `tea` dropped |
| recents `tea 4m` (newer), `tae 4m` | `tae` to `Tea` | recents `tea 4m`; `tae` dropped |
| pins `tea 4m`; recents `tae 4m` | `tae` to `TEA` | pins unchanged (`tea`); recents lose `tae` |
| pins `tae 4m`; recents `tea 4m`, `tae 4m` (an older tab's duplicate of the pin) | pin `tae` to `tea` | pins `tea 4m` (same id); recents lose both |
| pins `tea 4m`, `tae 4m` | `tae` to `tea` | pins `tea 4m` |
| pins `tae 4m`, `tea 4m` | `tae` to `tea` | pins `tea 4m` (tae's id, first place) |
| recents `tea 4m` | `tea` to blank | recents `4 min` (merges with an unnamed 4 min card if there is one, by the rules above) |
| any | the same name, exactly | the same lists object; nothing written or announced |

Renaming a pin also removes recents entries with the pin's **old** merge key: an older tab (before 1.13.0) that
started the pinned timer wrote such a duplicate, hidden today because it matches the pin, and it would appear as a
separate card once the pin's key changed.

**Pinned timers.** Rename works the same on a pinned card: it keeps its place in the pinned group, its Alt+N number and
its id, and stays pinned.

**The running timer keeps its name (Q42).** Renaming a card never changes the running, paused or ringing timer, even
when that timer was started from the card. `TimerSpec` carries no card id, so the only link would be the merge key, and
the same `tea 4m` may have come from the bar, a preset chip or another tab; renaming a card would then rename a timer
the user started from a preset. It also keeps B22's rule in both directions: the timer and its card are separate
records (3.4). `chronograph.active`, the title and the alert are untouched; the next start from the card uses the new
name. The CountdownBlock's own "Clear label" stays the way to drop a running timer's name.

**Storage: no change (5).** `chronograph.recents` and `chronograph.pins` stay v1, and no key is added. The store
writes recents first, then pins, each only if it changed (contract `RecentsStore.rename`): everything recents loses in
a rename is merged into the renamed or surviving card, so another tab between the two `storage` events shows at most
the pin under its old name, never a card that should be hidden. Other tabs adopt both keys through the existing
`onExternalChange` listeners, with nothing written back; two tabs renaming at once is last-writer-wins per key, as for
every recents change. **Older app versions in other tabs:** 1.13.0 to 1.15.0 adopt the events and show the new name.
Before 1.13.0 a tab sees recents only, so it sees a renamed recent and never a pin, as today. No older version reads a
field it doesn't know, so none falls back or overwrites. An older tab that starts the old name again adds it as a new
recent, which is what starting a timer does.

### 3.4c Clearing recent timers (B12; contract 1.17.0; `src/domain/recents.ts`, `src/recents/recentsStore.ts`, `src/components/Recents/ClearRecents.tsx`)

**Problem.** On a shared machine the recent cards show what the last person timed ("therapy 50m", "interview prep").
Today they can only be deleted one card at a time, and the timers hidden while all 10 places are pinned (Q27) can't be
deleted at all: "Reset saved data" appears only on the error screen (ErrorBoundary), not in Settings. **Goal:** one
deliberate action that removes every recent timer from this browser and every open Chronograph tab. **Non-goals:**
wiping settings, presets or the running timer; erasing the browser's own storage files on disk; undo.

**Scope (Q44): unpinned recents only.** Clear removes the whole `chronograph.recents` key: every unpinned card, the
timers hidden while all 10 places are pinned, and any older tab's duplicates of a pin. `chronograph.pins`,
`chronograph.presets`, settings and `chronograph.active` are untouched. A pin is a deliberate "keep this", made one card
at a time, and is removed the same way (Delete). Clearing pins too would make the everyday "tidy up" action destroy the
user's setup; the dialog text says pins stay, so nobody is misled about what remains.

**Where it lives (Q45).**

| Option | Verdict | Why |
|---|---|---|
| **"Clear" beside the "Recent" heading; at the top of the open sheet on phone** | **Chosen** | It sits with the list it empties, so it is found where the names are seen. One button in the heading row, not on every card. On phone the heading `h2` already wraps the sheet's handle button, so the control goes inside the sheet panel, visible once the list is |
| A Settings section ("Saved data") with "Clear recent timers" | Rejected for now | Settings holds preferences, and nothing there names or shows the recents; a user looking at the cards wouldn't look there. "Reset saved data" isn't in Settings today (it is only on the error screen), so there is no existing data section to join. A Settings "Saved data" section with a reachable "Reset saved data" is a separate item if wanted |
| A "Clear" item per card menu | Rejected | Cards have no menu (B10 rejected one) |

**Confirm, not undo (Q46).** A confirmation dialog, with no new storage. An undo would keep the cleared list in memory
for a few seconds and offer it in a toast. That needs a timed toast with its own focus rules (Q20 declined one for the
same reason), and during that window another tab has already adopted the empty list, so an undo would be a second
cross-tab write. The point of the action is that the names are gone at once.

**Button (`ClearRecents`).** Specified in 2.1. It is rendered exactly while `useRecents().canClear` is true, which is
when the store's recents list is not empty, shown or hidden. So it is absent in the empty state and when only pins
remain, and present when all 10 places are pinned but hidden recents exist. In the rare case where recents hold only an
older tab's duplicates of a pin (hidden by `visibleCards`), it shows and clearing changes nothing on screen; accepted.

**Dialog (`ClearRecentsDialog`).** Native `<dialog>`, opened with `showModal()` and closed with `close()`, mounted only
while confirming (as RenameDialog). `role="alertdialog"` (it interrupts to confirm a destructive action),
`aria-labelledby="clear-recents-title"`, `aria-describedby="clear-recents-text"`. Exact text:
- `h2#clear-recents-title`: `Clear recent timers?`
- `p#clear-recents-text` (one line; the source wraps it here only):
  `This removes every recent timer that isn't pinned, in all open Chronograph tabs. Pinned timers, presets and running timers stay. You can't undo this.` (B16 changed "a running timer" to "running timers".)
- Buttons in DOM order: `Clear` (`type="button"`, `--color-danger` background, `--color-on-danger` text) and `Cancel`
  (RenameDialog's `.button` look). Both `--target-min`.

Behaviour:
- **Open:** after `showModal()`, focus moves to Cancel, so Enter or Space on an accidental open does nothing destructive.
- **Clear:** `useRecents().clear()`, then the dialog unmounts. The store removes the key and the cards go in the same
  render. Announced "Recent timers cleared" only when `clear()` returned true.
- **Cancel, Esc:** the dialog's `cancel` or `close()`; nothing removed or announced; focus returns to the Clear button.
- **Focus after Clear:** `#recents-heading` after the render, in every case: the list heading with pins left, the
  empty-state heading without, and also when all 10 pins stay and no card disappears (so focus can't depend on the
  list getting shorter, as `focusHeading` does today). The Clear button has unmounted, so focus must never stay on it.
- **Another tab:** if `canClear` becomes false while the dialog is open (another tab cleared or deleted the last
  recent), the dialog closes and focus goes to `#recents-heading`, with no announcement. If another tab adds a recent
  meanwhile, Clear removes it too: it clears what is stored at the moment of confirming.
- **Ring:** the alert opens over the dialog, as for RenameDialog; after Stop the dialog is still open.
- **Layout:** RenameDialog's styles: centred panel up to `--panel-width` on desktop and tablet, bottom sheet the width of
  the screen on phone; text and buttons wrap, so 360 px has no horizontal scroll. Tokens only.

**Store (contract 1.17.0).** `clearRecents(lists)` (pure) returns the same object when `recents` is empty and otherwise
`{ pinned: lists.pinned, recents: [] }`. `RecentsStore.clear()` applies it and, when it changed, calls
`storage.remove(recentsKey)` (not a write of an empty list: no key is left behind, and an absent key already reads as
`[]` in every version), adopts and notifies, and returns true. `chronograph.pins` is never written. `canClear()`
returns `lists.recents.length > 0`; it is a second `useSyncExternalStore` snapshot (a boolean, so stable by value).
`remove` keeps the lazy version gate: if a newer app version owns `chronograph.recents`, this version reads it as `[]`,
so `canClear` is false and nothing is offered; only "Reset saved data" removes newer data.

**Other tabs.** The removal fires one `storage` event; every app version's recents store follows the key with
`onExternalChange` (3.4, since the first release), so each open tab adopts the fallback `[]` and writes nothing back. Tabs of this version show the pins only; 1.13.0 to 1.16.0 the same; before
1.13.0 a tab sees recents only, so it shows the empty state. No older version reads anything new, so none falls back or
overwrites. Two tabs racing (one clears while the other starts a timer from its old list) is last-writer-wins, as for
every recents change: the cleared names can come back, visibly, on the next start in the other tab.

**Stale tabs (Q47).** A tab can miss the `storage` event, for example a page restored from the back/forward cache or a
discarded and restored background tab, and still hold the old list. Its next start, pin or rename would write the old
names back. So since 1.17.0 `createRecentsStore` takes the existing `VisibilitySource` and, on `onWake` (visible again,
`pageshow`, window focus), reads both keys and adopts any list that differs, compared item by item (`id`, `label`,
`durationSeconds`, and `lastUsedAtMs` for recents). A list that is equal keeps its reference; when both are equal nothing
is notified, so the snapshot stays referentially stable. It never writes. This narrows the stale window to the time
before the tab is used again; it can't close it for a tab that writes without being woken, which no user action does.

**The running timer.** Clearing never stops, renames or clears the running, paused or ringing timer, and
`chronograph.active` keeps its name until Stop or "Clear label" (B22), which the dialog states. The start that created
it was already recorded; it is not recorded again.

**Storage: no change (5).** `chronograph.recents` stays v1. Removing a key is something every version already handles
(absent reads as `[]`). No fixtures.

### 3.5 Settings (`src/settings/settingsStore.ts`)

- Defaults: sound = `manifest.defaults.soundId` (a synth sound), volume 70, background = `manifest.defaults.backgroundId`,
  theme `system`, notifications off.
- `update(patch)`: clamp volume to 0-100 (integer), replace unknown sound or background ids with defaults, persist.
- Read also repairs unknown ids (for example a background removed in a later release).
- **Two keys (contract 1.12.0, ADR 0007).** `Settings` = the five `chronograph.settings` v1 fields (`StoredSettings`)
  + `DisplayPrefs` from `chronograph.display` v1: `progressDirection` (B20, default `'fill'`) and `rotation` (B18,
  default `null`). The store reads both at creation and subscribes to `onExternalChange` on both; an event for one
  key replaces only that key's fields in the snapshot. `update` validates as the contract says, writes
  `chronograph.settings` if the patch names any of its fields and then `chronograph.display` if it names
  `progressDirection` or `rotation`, and notifies once. Repair on every read and update: `rotation.startBackgroundId`
  that is not a manifest photo becomes the first photo, and with no photos at all `rotation` becomes `null`. Never
  write a display field into `chronograph.settings`: older app versions in other tabs would reject the whole object
  and could then overwrite it with defaults.
- **Rotation (B18, ADR 0008).** `src/settings/backgroundRotation.ts` is pure: `rotationPhotoIds` (manifest order, no
  Plain), `shownBackgroundId` (anchor + interval + clock, floored division and non-negative modulo),
  `msUntilNextRotation` (1..interval ms) and `startRotation` (the anchor is now, the start is the photo on screen).
  Background (2.1) schedules, and SettingsDialog (2.1) starts, changes and stops rotation. The order is
  `manifest.backgrounds`, wrapping round. `backgroundId` keeps the last fixed choice while rotating, and older app
  versions show that photo.
- **Cross-tab.** Same device, same clock, same stored anchor: every tab shows the same photo, with each step at most
  one timeout late (a hidden tab catches up on wake). Turning rotation on, changing the interval or picking a photo
  in one tab reaches the others as storage events. Picking a photo writes `backgroundId` first and `rotation: null`
  second, so another tab changes the photo once, not twice. If an older app version in another tab changes the
  background, it writes only `chronograph.settings`, so rotation keeps going here (`backgroundId` is ignored while
  rotating). Accepted: it only lasts until that tab reloads.

### 3.6 Audio service (`src/audio/audioService.ts`, `synth.ts`, `synthRecipes.ts`)

- The `AudioContext` is created lazily inside `unlock()`. Until an unlock succeeds the status is `locked`.
- **Unlock listeners in `App`** (contract 1.8.0; replaces "one-time `pointerdown`/`keydown` listeners", which left phones
  silent: per the HTML spec only some events grant user activation (`keydown` except Esc, `mousedown`, `pointerdown`
  **only for mouse**, `pointerup` for non-mouse pointers, `touchend`), and `click` runs while the activation from its
  `pointerup`/`mousedown` is still live. On touch the old first `pointerdown` removed the listeners before `resume()`
  was allowed, so "Click anywhere to turn on sound" did nothing). The rule:
  1. On mount, if `audio.getStatus() !== 'locked'`, add nothing. Otherwise add listeners on `document`, **capture
     phase**, for exactly `pointerup`, `click` and `keydown` (one shared handler). Not `pointerdown`, not `touchend`:
     `pointerup` covers touch and pen, `click` covers mouse and synthetic activation, `keydown` covers keyboards.
  2. Each event calls `audio.unlock()` and swallows a rejection (`.catch(() => undefined)`). No in-flight guard and no
     debounce: a call made without activation (Esc, or a `keydown` that the browser treats as a reserved shortcut) may
     leave `resume()` pending in Chromium until a later activated call, so the next gesture must always call again.
     The handler never calls `preventDefault` or `stopPropagation`.
  3. Subscribe to `audio.subscribe`. When `getStatus()` becomes `ready` or `unsupported` (both terminal, contract),
     remove the three listeners and unsubscribe. Listeners are **not** removed by the gesture itself.
  4. On unmount, remove the listeners and unsubscribe (whichever are still attached). StrictMode's double effect must
     leave exactly one set attached.
  The TimesUpAlert hint keeps its text; with this rule a tap or click on the alert unlocks audio, and the pending loop
  (`startLoop` while locked) starts from `unlock()`.
- Every sound becomes an `AudioBuffer`:
  - **synth** (every shipped sound since 1.4.0): `recipe.render(offlineCtx)` with oscillators and gain envelopes, then
    `startRendering()`. Cached per id.
  - **file** (dormant: the manifest format still accepts it, the shipped manifest has none): `fetchSound(url)`
    (same-origin, from the SW precache), then `decodeAudioData`. Cached per id. Kept, with its tests, so a later
    decision to add file sounds needs no audio-service change.
- **Loop**: build one buffer of sound + `loopGapMs` of silence, then play it through an `AudioBufferSourceNode` with
  `loop = true` into a `GainNode` (volume/100 on a perceptual curve `v^2`). It needs no JS timers, so it keeps playing in
  background tabs. Stop = `source.stop()` and disconnect.
- `startLoop` while locked remembers the request, and `unlock()` starts it. `preview` while locked unlocks first (preview is
  always a gesture).
- **Audio session (B25, contract 1.14.0, ADR 0010).** PR #36's `prepareSession` (set `playback` before every create
  or resume) is replaced by an `AudioSessionPort` that the service claims only while a sound is wanted, under the
  policy `AUDIO_SESSION_POLICY`. Rules in 3.13.
- **Fallback to the default sound** (contract 1.3.0). The alarm must never be silent because one sound is bad. With a
  synth-only manifest the live trigger is an unknown id or a missing recipe; the file branches guard the dormant file
  path. When
  `startLoop(soundId, volume)` can't get a buffer for `soundId` (the id is unknown, `fetchSound` rejects, or
  `decodeAudioData` rejects), it loops `manifest.defaults.soundId` instead, at the same volume and with that sound's own
  `loopGapMs`. The default is always a synth sound (asset schema, section 9 rule 6), so it needs no fetch or decode. Rules:
  - The fallback starts only if that loop request is still current: if `stop()` or another `startLoop` happened while
    the file was loading, nothing starts. The same applies to a pending loop that `unlock()` starts.
  - A failed load is **not** cached. The next `startLoop` or `preview` of that id tries the file again (for example once
    the SW precache has finished). A successful buffer stays cached per id as before.
  - If the default's synth render also fails, nothing more is tried. The status stays as it was and no error escapes
    (`startLoop` resolves). Title flash and notification still run, because `alarm.ring` starts them on its own.
  - `preview` doesn't fall back. A preview of a failing file plays nothing and resolves, so the user doesn't hear a
    different sound under the chosen sound's name.
  - A load that never settles isn't covered: a same-origin fetch from the precache resolves or rejects. If a hang is
    ever seen, add a timeout then.
- **Sounds** (7, all synth, origin `original`, CC0-1.0; manifest id = recipe key). All recipes use the existing
  `tone()` primitive (one oscillator, 10 ms attack, exponential decay), so they need no new synth code. The first four
  exist (F7); F6b adds the last three:

  | id (title) | Character | Recipe | `durationMs` | `loopGapMs` |
  |---|---|---|---|---|
  | `chime` (Chime), **default** | Two soft sine notes, a rising fifth, overlapping | 880 Hz, 1318.5 Hz at 0.18 s | 1200 | 800 |
  | `soft-bell` (Soft bell) | One bell strike, long decay | 523.25 Hz + inharmonic 1407 Hz partial | 1600 | 900 |
  | `beeper` (Beeper) | Kitchen-timer beeps | 3 square 1000 Hz beeps, 0.15 s, every 0.25 s | 800 | 500 |
  | `pulse` (Pulse) | Two soft round pulses | 2 triangle 660 Hz, 0.25 s, 0.3 s apart | 700 | 600 |
  | `arpeggio` (Rising arpeggio) **new** | Four quick notes climbing a major chord; brighter and more insistent than `chime` | Triangle C5 523.25, E5 659.25, G5 783.99, C6 1046.5 Hz at 0, 0.12, 0.24, 0.36 s, each 0.4 s, peak 0.35 (last note ends 0.76 s) | 900 | 700 |
  | `wood-block` (Wood block) **new** | Dry tick-tock knock, no sustain; the only percussive sound | Tick at 0 s: sine 1250 Hz 0.05 s peak 0.5 + sine 3400 Hz 0.02 s peak 0.12. Tock at 0.45 s: sine 830 Hz 0.06 s peak 0.5 + sine 2250 Hz 0.02 s peak 0.12 (ends 0.51 s) | 600 | 600 |
  | `marimba` (Marimba) **new** | Gentle, warm three-note roll, lower than every other sound | Per note: sine fundamental 0.7 s peak 0.45 + sine at 4x the fundamental 0.15 s peak 0.08 (the marimba bar's first overtone). G4 392, B4 493.88, D5 587.33 Hz at 0, 0.18, 0.36 s (ends 1.06 s) | 1100 | 1000 |

  Frequencies and timings are the starting point; the builder may tune peaks by ear, keeping each note's end inside
  `durationMs` (tested) and the character above.

  **Bounds** (1.5.0, F6b review; F7c tests them in `src/audio/synth.test.ts`): every oscillator frequency is in
  (0, 20 000] Hz (audible, and below Nyquist at 44.1 kHz), every tone's `peak` is in (0, 1], and the **summed** gain
  envelope of all tones (start at 0.0001, linear ramp to `peak` over 10 ms, exponential ramp to 0.0001 at the end,
  evaluated with the Web Audio formulas) is at most 1 at every 1 ms step from 0 to `durationMs`, so the mix can't clip
  before the volume gain. The per-tone sum of peaks is not the bound: `arpeggio`'s four notes overlap with peaks 0.35,
  but each has decayed far below that when the next starts (worst case about 0.4). Today's worst sum is `soft-bell`
  at about 0.7.

### 3.7 Alerts (`notifier.ts`, `titleFlasher.ts`, `alarm.ts`)

- `alarm.ring(timer)`: `audio.startLoop(settings.soundId, settings.volume)`, `titleFlasher.start(label)`, and if
  `!visibility.isVisible() && settings.notificationsEnabled`, `notifier.show("Time's up", label ?? formatDuration(d))`.
- `alarm.silence()`: stop all three.
- Notification: `new Notification(title, { body, tag: 'chronograph', requireInteraction: true })` with `onclick` set to
  `window.focus()` and close. If the constructor throws (Android), fall back to `registration.showNotification` (ADR 0004).
- Ringing has no time limit, as the spec says "loops until Stop" (Q10).
- Labels shown outside React text go through `toDisplayLabel` (contract 1.2.0; bounded, stripped like `normaliseLabel`,
  at most 40 code points with `…` when cut): `notifier.show` applies it to title and body, `titleFlasher.start` to its
  label, and the CountdownBlock title effect (F14) to the label it puts into `setBase`. Labels from the parser and the
  storage guards already satisfy it, so this is defence in depth for any future caller.

### 3.8 Theme (`src/theme/`)

- `resolveTheme(setting, prefersDark)`. `applyTheme` sets `data-theme` and `style.colorScheme` on `<html>`.
- `src/theme/initTheme.ts` exports a function, not a side-effect module: `initTheme({ getItem, prefersDark, root })`
  (F10). It reads only `theme` from `chronograph.settings` (allow-listed; anything missing, longer than 65 536 chars
  (not parsed), unparsable or unknown means `system`, and a throwing `getItem` is caught), resolves it and calls `applyTheme(root, ...)`. `src/main.tsx` calls it
  synchronously **before `createRoot`**, with `localStorage.getItem` (bound), `matchMedia('(prefers-color-scheme: dark)').matches`
  and `document.documentElement`. That wiring is part of **F19** (which owns `main.tsx`). There's no inline script, so the CSP stays strict. The CSS default follows `prefers-color-scheme`, so only
  users who override the system theme can see a one-frame flash.

### 3.9 Asset manifest (`src/assets/`)

- `manifest.json` (validated by `contracts/assets.schema.json`) is the source of truth. `assets.ts` maps its `file` paths to
  hashed URLs with `import.meta.glob('./sounds/*.mp3' | './backgrounds/**/*.webp', { eager: true, query: '?url', import: 'default' })`
  and exposes the `AssetManifest` shape from the contract, including `credits` for the Settings > Credits list. The
  `sounds/*.mp3` glob matches nothing while sounds are synth only (it yields an empty map) and stays for the dormant
  file path.
- `ASSETS.md` at the repo root is for people: one table row per manifest entry with `id`, title, author, source URL,
  licence and modifications. The asset test keeps both in step (section 9).

### 3.10 PWA and connectivity (`src/pwa/`)

- `usePwaStatus` wraps `useRegisterSW` from `virtual:pwa-register/react` (mocked in unit tests).
- **Reload only the calling tab** (contract 1.8.0, F20). vite-plugin-pwa stays in `registerType: 'prompt'` (ADR 0004;
  never `autoUpdate`). In prompt mode the plugin's `registerSW` adds a `controlling` listener in **every** open tab that
  saw the waiting worker, and that listener calls `onNeedReload` if given, else `window.location.reload()`. So by
  default one tab's Reload reloads every tab, including one whose timer is running (a tab in memory mode doesn't share
  the timer, and another tab can start one in between). `usePwaStatus` therefore:
  1. Passes `onNeedReload` to `useRegisterSW`. It reloads (`window.location.reload()`, injected for tests) only if
     this tab's `update()` was called; otherwise it records that the new worker already controls this tab and does
     nothing else. `needRefresh` stays true there, so that tab keeps (or later shows) its own toast.
  2. `update()`: if the new worker already controls this tab, reload directly (there is no waiting worker left to
     message); otherwise mark the request and call `updateServiceWorker()`, whose skip-waiting leads to `controlling`
     and the reload in step 1.
  3. Never reloads from any other path (no `controllerchange` listener of its own, no `onRegisteredSW` polling that
     reloads).
- `App` takes the hook as a prop, `usePwa: () => PwaStatus` (F19), so the PWA registration stays at the composition
  root: `main.tsx` passes an inert hook (`offlineReady` and `needRefresh` false, `update` resolves, `dismiss` no-op)
  until F20 swaps in `usePwaStatus`. The prop must be a stable function (it is called as a hook).
- `useOnlineStatus` uses `navigator.onLine` and the `online`/`offline` events. It only drives the chip.
- Registration path and scope follow the build-time base (6.1): `${base}sw.js`, scope `base`.

### 3.12 Frame guard (`src/app/frameGuard.ts`, `src/components/FramedNotice/`; contract 1.9.0, F20b)

GitHub Pages can't send `frame-ancestors` or `X-Frame-Options`, and a meta element can't carry either (8.1). So the
app refuses to run inside a frame:
- `isFramed(win)` (pure, injected window): `win.top !== win.self`; true when `top` is null or reading it throws.
  Comparing window references is allowed across origins, so this works in cross-origin frames.
- `main.tsx`, after `initTheme` and before `createBrowserServices`: if `isFramed(window)`, render
  `<StrictMode><FramedNotice href={new URL(import.meta.env.BASE_URL, window.location.origin).href} /></StrictMode>`
  into `#root` and nothing else. No services, no SW registration, no storage listeners, no audio: a framed copy has
  nothing to click that changes state.
- The link is the app's own origin plus the build-time base (6.1), a fixed URL (contract 1.9.1). Not
  `window.location.href`: inside a frame that is the URL the framer chose, and its query and fragment would be carried
  into the new tab. Use `location.origin`, never `window.origin` or `self.origin`: in a sandboxed frame without
  `allow-same-origin` the document has an opaque origin and those return `"null"` (`new URL(base, "null")` throws), while
  `location.origin` is derived from the URL and stays `https://<host>`.
- `FramedNotice`: `<main data-testid="framed-notice">` with `<h1>Chronograph</h1>`, the text "Chronograph can't run
  inside another page.", and a link "Open Chronograph" to `href` with `target="_blank"` and `rel="noopener noreferrer"`
  (a new tab, because a sandboxed frame may block top navigation). Theme tokens only; the link is a 44 px target.
- A frame with scripts disabled (`sandbox` without `allow-scripts`) runs nothing and shows an empty page.
- Not frame-busting (`top.location = …`): that needs top-navigation rights, fights `sandbox`, and adds nothing here.

### 3.11 Storage adapter (`src/storage/appStorage.ts`)

The read pipeline is in section 5. These rules settle the edge cases (contract 1.2.0; the "active store" is the backend,
or the in-memory map after a switch):

| Situation | Behaviour |
|---|---|
| `getBackend` throws or returns null, or the boot probe fails | Memory mode from the start (empty map), status `unavailable` |
| `getItem`, `setItem` or `removeItem` throws later | Switch to memory mode for the rest of the session, status `unavailable`, status listeners fire once. The failed operation then completes against the map: a read decodes the last-known value (fallback if none), a write stores the value, a remove deletes it |
| Switch to memory mode | The map starts with the **last-known** raw value of each key: whatever this session last read, wrote or received in a `storage` event (absent if last seen removed or cleared, or never seen). Nothing is re-read from the failing backend. Stores keep their own snapshots, so the user sees no change |
| Read finds `version > currentVersion` | Fallback |
| `write` or `remove` (lazy version gate) | First reads the value in the active store. If it is at most 65 536 chars, parses to an object and has an integer `version > currentVersion`: no-op, so an older app never overwrites or deletes a newer app's data, even for a key it never read. Absent, older, current, oversized, unparsable or version-less values are overwritten or removed. No flag is cached from earlier reads. A throwing `getItem` here switches to memory mode first |
| `forceRemove` | Removes without the gate. Used only by ErrorBoundary "Reset saved data" (for all six keys since 1.13.0: settings, display, recents, pins, presets, active; then reload), so an explicit reset really clears everything, including data a newer version wrote (ADR 0003, amended). No same-tab listener notification; other tabs get a `storage` event |
| `key.encode` or `JSON.stringify` throws in `write` | The write is dropped: nothing stored, stored value and status unchanged, no memory-mode switch (a programming error, not a storage failure). Nothing is logged (ESLint `no-console`, T7); the caller's own tests catch the bug |
| `activeKey.encode` given `{status:'idle'}` (confirmed, 1.3.0) | Throws a `TypeError`. Idle has no v1 payload (`ActiveTimerV1.state` is running, paused or ringing only); it is persisted by **removing** the key. `write` then drops it like any encode error. The timer controller must call `remove(activeKey)` for idle (3.3); F9's tests assert that stop leaves the key absent and that `write` is never called with idle. `activeKey.decode` never returns idle; an absent or invalid key reads as the fallback `{status:'idle'}` |
| Recents guard (`recentsKey.decode`, confirmed and made exact in 1.3.0) | After the schema-level checks (at most 10 items, each item valid, every label equal to `normaliseLabel(label)`), in this order: **1. Order.** `lastUsedAtMs` must be non-increasing from index 0 (equal neighbours are allowed). Any item newer than the one before it rejects the **whole key** (fallback `[]`). The app always writes the list sorted, so an unsorted list means tampering or a bug, and re-sorting would guess. **2. Dedupe.** Walk the list from index 0 and drop any item whose `id` **or** merge key (`recentKey`: `toLocaleLowerCase('und')` label or `''`, plus `durationSeconds`) already appeared in an earlier item. Because the list is newest first, the newest of each duplicate survives; on equal `lastUsedAtMs` the lower index wins. Dedupe rather than reject, because `toLocaleLowerCase` can change between engine versions and turn a valid list into one with merge-key duplicates. The read doesn't write the deduped list back; the next store change persists it |
| Pins guard (`pinsKey.decode`, 1.13.0, ADR 0009) | Schema-level checks as for recents (at most 10 items, each exactly `id`, `label`, `durationSeconds`, labels normalised); one invalid item rejects the whole key (fallback `[]`). No order rule: the stored order is the display order. Then the same dedupe walk on `id` or merge key, keeping the first (lower index). Matching between pins and recents is not a guard rule; `visibleCards` does it (3.4) |
| Running `endsAtMs` far in the future (1.5.0, F9 review) | `activeKey.decode` accepts any schema-valid `endsAtMs` (0 to 8.64e15) and stays clock-free. The now-dependent bound is applied after decoding, by `restoreTimer` at boot and on every adopted state: `endsAtMs - now > segmentMs + 1 000` rebases to `now + segmentMs` (3.2). The boot rebase is persisted; an adopted one is not written back (3.3) |
| A listener (`onExternalChange` or `subscribeStatus`) throws | Caught and ignored; the remaining listeners still run; adapter state and status unchanged |
| `storage` event for the key | Updates the last-known value (and, in memory mode, the map), then is decoded with the read rules and delivered to that key's `onExternalChange` listeners, also in memory mode |
| `storage` event with a null key (another tab called `localStorage.clear()`) | All six keys (three before 1.12.0, four before 1.13.0) become absent in last-known values (and the map in memory mode); every listener of every key receives its fallback |
| `storage` event from `sessionStorage` (`storageArea !== localStorage`) | Dropped by the `StorageEventSource` adapter in `createBrowserServices` (F12) before it reaches `AppStorage`. If `window.localStorage` throws, the adapter delivers nothing |

`PersistedKey<T>` is invariant in `T` (`encode` takes a `T`), so every method that takes a key is generic
(`remove<T>`, `forceRemove<T>`), never `PersistedKey<unknown>`.

### 3.13 Audio session and sound check (B25, B24; contract 1.14.0, ADR 0010)

**Problem.** Since PR #36, every tap, key press and return to the tab sets `navigator.audioSession.type = 'playback'`.
That is an exclusive session type, so on iPhone and iPad Chronograph pauses the user's music or podcast even when it
has nothing to play (B25). Separately, a user can't tell before the end that the alarm may be silent: audio still
locked, volume 0, no Web Audio, an old iOS whose silent switch mutes it, a phone that will be locked, or blocked
notifications (B24).

**Goals.** (1) Hold `playback` only while Chronograph needs it, without bringing back the silent-switch bug the user
confirmed fixed on a real iPhone. (2) Say what can be detected, as plain statements, and offer one honest hint for
what can't (the switch position, system volume, Focus/Do Not Disturb). (3) Do it with no storage change, no network
call and no new permission.

**Non-goals.** Reading the switch, the volume or Focus (no web API exists). Resuming the user's music after the
alarm stops (the page can't). Ringing while the phone is locked or Safari is in the background (section 1 non-goal).
A "Test sound" button (Q32). Keeping a dismissed notice dismissed after a reload (Q31).

#### 3.13.1 Key risk: can the type change, and the alarm sound through the silent switch, with no fresh gesture?

The alarm starts from a timer callback while the page is visible, not from a gesture. The evidence (ADR 0010 has the
sources):

- **No gesture is needed to change the type.** The W3C draft's setter has no user-activation step. WebKit's IDL puts
  no activation attribute on `type`. `DOMAudioSession::setType` checks only the `microphone` permissions policy, then
  sets the category override. `AudioSessionIOS::setCategory` calls `AVAudioSession setCategory:` at once.
- **`playback` ignores the switch.** Apple: with this category "your app audio continues with the Silent switch set to
  silent". With no override, WebKit gives a page that plays only Web Audio `AmbientSound`, which the switch mutes. That
  is the PR #36 bug.
- **No autoplay gate at ring time.** The context was started by an earlier gesture (the Start click, or the tap on the
  alert). `startLoop` already resumes an interrupted context without a gesture, which is today's behaviour, unchanged.
- **Not proven by any source:** that a context already running under `ambient`, and muted by the switch, becomes
  audible when the category changes under it with no new `resume()`. The page can't read the session back either:
  `state` is behind a second WebKit flag, and caniuse lists it as unsupported.

So the change is allowed, but one step is unverified. The design builds both policies, targets `on-sound`, and lets an
iPhone checklist (3.13.4, task B25c) pick the one that ships. The fallback, `while-armed`, claims `playback` inside
the Start gesture and runs PR #36's silent-buffer-and-`resume()` sequence. When the alarm fires, the session and
context are then in exactly today's state, so it can't regress the confirmed fix. It still fixes taps while idle.

#### 3.13.2 Session policy (`src/audio/audioService.ts`, `createBrowserServices.ts`)

```mermaid
flowchart LR
  StartBtn["Start (click, Enter, chip, Alt+N)"] --> Ctl[TimerController]
  Ctl -- "subscribe: status != idle" --> Arm["audio.setArmed()"]
  Ctl -- onRingStart --> Ring["alarm.ring -> audio.startLoop()"]
  Bell["Settings bell (click)"] --> Prev["audio.preview()"]
  StopBtn["Stop, Esc, +1 min, preview ends"] --> Off["audio.stop() / onended"]
  Arm --> Want{"wanted?"}
  Ring --> Want
  Prev --> Want
  Off --> Want
  Want -- "false to true" --> Claim["port.claim(): type = 'playback'"]
  Want -- "true to false" --> Release["port.release(): type = 'auto'"]
```

- **Wanted** (contract `AudioSessionPolicy`): from `startLoop` (also pending while locked) until `stop()`; from
  `preview()` until that preview's sound ends, it plays nothing, a newer preview replaces it, or `stop()`. Under
  `while-armed` also while `setArmed(true)`.
- **Claim before sound.** `claim()` runs before any `createContext`, `resume()` or `start()` that it is for. A preview
  claims synchronously, before `unlock()`, so in the click the order is claim, silent source, `resume()`, as PR #36
  made it. `unlock()` no longer touches the session: on an idle tap there is no claim, so other apps' audio keeps
  playing.
- **Idle type is `auto`**, not `ambient`: WebKit computes `AmbientSound` for both, and an explicit value would only
  diverge from the spec default. Never `transient` (it maps to `AmbientSound`, and WebKit bug 264473 reports no sound).
- **`while-armed`.** On `setArmed(true)`, with an existing context: claim, silent buffer, `resume()`. The root calls
  `setArmed` synchronously from `timer.subscribe`, so for a Start click this runs while the click's activation is
  live. `release()` comes on the change back to idle (Stop, Esc) once no sound is wanted. Paused still counts as armed.
- **Port.** `claim()` sets `'playback'` and `release()` sets `'auto'`, only when `navigator.audioSession` exists and
  holds a different value, inside `try` (WebKit throws `InvalidStateError` for a detached document). It has no other
  side effect.
- **Policy switch.** `AUDIO_SESSION_POLICY` in `createBrowserServices.ts`. The B25 build sets it to the policy that
  passed B25c. If the checklist can't run before merge, it is `'while-armed'`, and a one-line PR flips it after the
  checklist passes on the live site.
- **Other audio while ringing.** Under both policies the alarm pauses other apps' audio, because only `playback`
  beats the switch and the API has no "mix with others" option. It does not resume after Stop (Q34).
- **Not affected:** `useAudioUnlock` and `useAudioRecovery` (they call `unlock()`, which now leaves the session
  alone), the fallback-to-default sound, `TimesUpAlert`'s locked hint, and desktop browsers (no `navigator.audioSession`,
  so the port does nothing).

#### 3.13.3 Sound check (B24; `src/platform/device.ts`, `src/audio/soundCheck.ts`, CountdownBlock, SettingsDialog)

**Detection** (pure, contract 1.14.0). `detectDevice(navigator)` runs once in `createBrowserServices` and becomes
`services.device`. It is the only place that looks at the user agent, and it is used only to choose hint text: never
stored, logged or sent. `soundCheck(input)` returns the items whose condition holds, in this order:

| Id | Kind | Condition | Text (exact; shown and announced) |
|---|---|---|---|
| `unsupported` | problem | audio status `unsupported` | "This browser can't play sound, so the alarm will be silent. The tab title will still flash." |
| `locked` | problem | audio status `locked` | "Sound is off until you tap or press a key on this page." |
| `volume-zero` | problem | volume 0, status not `unsupported` | "The alarm volume is 0%, so the alarm will be silent." |
| `ios-silent-switch` | problem | `appleTouch`, no `audioSession`, status not `unsupported` | "On this version of iOS the Ring/Silent switch can mute the alarm. Keep the ringer on, or update to iOS 16.4 or later." |
| `mobile-background` | caution | `mobile` | "Keep this page open with the screen on. The alarm may not ring while the phone is locked or the browser is in the background." |
| `notifications-blocked` | caution | `notificationsEnabled` and permission `denied` | "Notifications are blocked in your browser settings, so a hidden tab can't show one when time's up." |
| `apple-volume-hint` | hint | `appleTouch`, `audioSession`, status not `unsupported` | "Chronograph can't check your volume or Focus settings. Play a sound preview in Settings to hear how loud the alarm will be." |

With B25, `playback` makes the switch irrelevant while the alarm sounds on iOS 16.4 and later. What is left there
can't be read: media volume and Focus. So the hint asks for a preview rather than "turn your ringer on", which would
be wrong advice. A preview goes through the same claim, sound and volume as the alarm (3.13.2).

**Notice** (SoundCheckNotice, in CountdownBlock after the Adjust group; 2.1):

- **Ready flag.** It goes on `SOUND_CHECK_DELAY_MS` (1000 ms, `services.scheduler`) after the timer status enters
  `running` from `idle` or `ringing`: a start in this tab, a start adopted from another tab, or the alert's +1 min.
  It also goes on 1000 ms after the first render finds `running` or `paused` (a timer restored by a reload: the case
  where audio really is locked). It goes off, and any pending timeout is cleared, whenever the status is `idle` or
  `ringing`. The delay lets the Start gesture's `unlock()` settle, so "Sound is off" doesn't flash on every start, and
  it keeps the announcement after "tea, 4 min, started".
- **Live.** While ready and running or paused, the shown items are `soundCheck(…)` from live inputs (audio status
  through `audio.subscribe`, settings through `useSettings`, `notifier.permission()` read at render, `services.device`)
  minus the ids dismissed in this page load. With none, nothing renders. A line goes when its problem is fixed, for
  example a tap unlocks audio or the volume is raised. Starting another timer while one runs keeps the notice as it is.
- **Announce.** When the notice goes from hidden to shown: `announce("Sound check: " + texts joined by " ")`. When a
  new id appears while it is shown: `announce("Sound check: " + that text)`. Removals are silent. The group is not a
  live region (the app's only `role="status"` is Toasts), and focus never moves to it.
- **Dismiss.** Adds every shown id to the page's dismissed set (component state; CountdownBlock is mounted for the
  page's life), hides the notice, and focuses the CountdownBlock section (`tabIndex=-1`, as Clear label does). An id
  that wasn't shown then can still appear later. A reload shows everything again (Q31).
- **Why not a toast.** Toasts sit away from the timer, and their region is the single `role="status"`. The notice
  belongs next to the timer whose alarm it is about, and Dismiss must not compete with "New version ready".
- **Look.** Opaque `--color-surface` with `--color-text`, `1px solid var(--color-border)`, `--radius-m`, padding
  `--space-3`, gap `--space-2`, `--font-size-sm`, the same max width as the control rows. Problem items have an
  inline-start border `3px solid var(--color-danger)` with `--space-2` padding; caution and hint items use
  `--color-border`. The kind is also in the wording, so colour is never the only cue. "Sound check" uses
  `--font-weight-medium`. Dismiss uses the CountdownBlock `.button` (`--target-min`, 44 px on every layout). Being
  opaque, the notice reads in light, dark and on every photo. On a phone it spans the block width and wraps, with no
  horizontal scroll at 360 px.

**Settings line** (2.1). In the Alarm sound fieldset after Volume: `div data-testid=settings-sound-check` with
`p#settings-sound-check-title` "Sound check", then a `ul aria-labelledby` of the items except `unsupported` and
`notifications-blocked` (`li data-check`). With none it shows "Nothing found that would keep the alarm silent." While
audio is supported, it ends with "The bell next to each sound plays it at this volume, the same way the alarm will."
No dismissal, not a live region. The volume slider's `aria-valuetext` is "0%, alarm silent" at 0, so a screen-reader
user on the slider hears what the sighted user sees appear below it. Tokens as the notice, without the box.

#### 3.13.4 iPhone checklist (task B25c; real device, as for PR #36)

Use iOS or iPadOS 16.4 or later in Safari, with the branch build served on the LAN (`npm run build && npm run preview
-- --host`, then `http://<computer's LAN IP>:4173/chronograph/`; there's no service worker over http, which this
doesn't need). Ring/Silent switch on **silent**, media volume about half, and the Music or Podcasts app playing. Set
the policy under test in `AUDIO_SESSION_POLICY`.

| # | Step | Pass |
|---|---|---|
| S0 | Settings > Alarm sound > Sound check | No "Ring/Silent switch" line. This is the positive control that `navigator.audioSession` exists on this page; if the line shows, this setup can't test B25 (ship `while-armed`, test on the live site) |
| S1 | While idle: tap the command bar, type, open and close Settings | Music keeps playing |
| S2 | Settings: tap a bell | Preview audible with the switch on silent; music pauses |
| S3 | Restart music. Type `10s`, Enter, put the phone down untouched, screen on | At 0:00 the alarm is **audible with the switch on silent**. `on-sound`: music kept playing until the ring. `while-armed`: music paused at Enter |
| S4 | Stop, restart music, tap around Chronograph while idle | Music keeps playing |
| S5 | Start `30s`, reload, don't touch | Notice shows "Sound is off until you tap…". At the ring the alert says "Click anywhere to turn on sound"; tapping the heading makes the alarm audible with the switch on silent |
| S6 | Start `40s`, lock the phone for about 10 s, unlock before the end, don't tap | The alarm is audible at 0:00 |
| S7 | Switch to ring, repeat S3 | Audible |
| S8 | Start any timer | After about 1 s the notice lists "Keep this page open…" then "Chronograph can't check your volume…". VoiceOver reads "Dismiss sound check" on its button |

`on-sound` ships when S0-S8 pass under it. If S3, S5 or S6 fails, set `'while-armed'`, run S0-S8 again and ship that.
Record the device, iOS version, policy and each result in the PR description. The architect then sets ADR 0010's
status.

### 3.14 Focus view (B9; contract 1.18.0; `src/platform/fullscreen.ts`, `src/focus/`, App, TopBar, CountdownBlock)

**Problem.** On a second screen (a monitor across the room, a laptop on a shelf) the user wants only the countdown: no
command bar, no recents, no app chrome. The backlog's risk: Esc is how browsers leave fullscreen, and Esc also stops the
timer (2.3).

**Goals.** One click or one key in, the same out. The time, label, progress and the ringing alert stay. Works where
fullscreen is denied or unsupported (iPhone Safari). Esc that leaves fullscreen never stops the timer. Keyboard and
screen reader users get the same controls and are told what changed.

**Non-goals.** Choosing which screen goes fullscreen (the Window Management API needs a permission prompt; the user
moves the window first, and the browser fullscreens the screen the window is on). Keeping the screen awake (Q51; since
B26, 3.15).
Hiding the pointer or the leave button after a pause (Q53). Remembering focus view across reloads or tabs.

#### 3.14.1 Decisions

| Topic | Decision |
|---|---|
| Entering | The **Focus view** button in TopBar (2.1) or **Alt+Shift+F** (2.3), in any timer state with no dialog open. Focus then moves to the CountdownBlock section (`section[aria-labelledby="timer-label"]`, `tabIndex=-1`, as after Start), so Space pauses at once |
| Leaving | The **Leave focus view** button, **Esc**, **Alt+Shift+F**, or the browser ending fullscreen (its Esc, the macOS green button, Android back; Q50). Focus then moves to `#focus-view-enter`, unless a dialog is open (the time's-up alert keeps focus) |
| Fullscreen | A progressive enhancement, never a requirement (3.14.2). Requested on `document.documentElement` from the same click or keydown; where it is unavailable or refused, the same view runs in the window. No error message: there is nothing the user must do |
| Visible | Label (`h1`), Paused badge, digits, progress bar, Pause/Resume and Reset (Q49), the sound check notice when shown, the Leave button; toasts and the time's-up alert as always. Hidden: TopBar (name, status chips, Focus view and Settings buttons), Clear label, −1/+1 min, missed note, CommandBar, PresetChips and recents |
| Keys | 3.14.3. Esc in focus view only leaves; Esc with key repeat never acts; Space, Alt+Shift+1-0 and Alt+1-0 work as usual; printable keys and `/` do nothing (the bar is hidden) |
| Screen readers | Hidden parts use the `hidden` attribute, so they leave the accessibility tree and tab order. "Focus view on" and "Focus view off" are announced once per change, whatever caused it. Every existing announcement is unchanged |
| Persistence | None. `FocusViewStore` holds it in memory per tab; a reload or a second tab starts in the normal view. No storage key, no schema change |
| CSP | No change (3.14.5) |
| Layout | 3.14.4: centred, digits from a new token, 44 px targets, tokens only, desktop first, no horizontal scroll at 360 px |
| ADR | None: nothing persists and no dependency is added, so dropping the feature later is a code removal |

#### 3.14.2 Fullscreen

1. **Feature-detected.** `FullscreenPort.available()` is `document.fullscreenEnabled === true`. It is false or missing
   on iPhone Safari, which doesn't support element fullscreen (only video; [WebKit bug
   240312](https://bugs.webkit.org/show_bug.cgi?id=240312), and still missing per
   [Apple developer forums](https://developer.apple.com/forums/thread/133248)), and where a frame or policy blocks it.
   The user agent is never read for this. Unprefixed API only: Chrome 71+, Firefox 64+ and Safari 16.4+ on macOS and
   iPadOS have it; anything older gets the CSS-only view.
2. **Same gesture.** `enter()` calls `requestFullscreen` synchronously inside the click or keydown handler, because the
   request needs transient user activation (an Esc keydown never grants it, which is one more reason Esc never enters).
3. **The whole document.** The target is `document.documentElement`, so the Background photo, toasts, the live region
   and the top-layer `<dialog>`s (time's-up alert) all stay inside the fullscreen view. `navigationUI: 'hide'`.
4. **Refused or failed.** A rejected request leaves focus view on in CSS-only mode (`fullscreen: false`). Nothing is
   announced beyond "Focus view on".
5. **Owned only.** The store exits only a fullscreen it requested and got. It doesn't request when the document is
   already fullscreen, and a request that resolves after `leave()` is exited at once.
6. **Browser exit leaves focus view** (Q50): a `fullscreenchange` to no element while the store owns fullscreen turns
   focus view off, so one Esc always returns to the normal page, as it does from a dialog. It also starts the Esc grace
   period (3.14.3).
7. **Phones.** Android Chrome supports element fullscreen. iPhone gets the CSS-only view; installed to the home screen
   (standalone display, 3.10) it already has no browser chrome.
8. **Not used.** Keyboard Lock (it would take Esc from the user, needs a permission in Chrome 130+, and Firefox has none),
   the Window Management API (permission prompt). Screen Wake Lock was left out by Q51 and added by B26 (3.15).

#### 3.14.3 Keys and Esc

Rules (contract `resolveShortcut`, 1.18.0):

1. **Esc in focus view leaves and never stops**, for every target and timer status. The context field
   `ShortcutContext.focusView` is `focusView.keysInFocusView()`, read inside the keydown listener, never a value
   captured at render, so the Esc that turns focus view off can't see it already off.
2. **Order of events.** Browsers differ in whether the page sees the Esc that exits fullscreen. Chrome gives fullscreen
   priority over page handlers ([Chrome blog](https://developer.chrome.com/blog/better-full-screen-mode)); Firefox and
   Safari let page handlers see Esc for their keyboard-lock options ([Mozilla
   intent](https://groups.google.com/a/mozilla.org/g/dev-platform/c/UKCVUBRrWQk)). The design holds in every order:
   - the page never sees the Esc: `fullscreenchange` turns focus view off (rule 6 of 3.14.2); nothing stops;
   - the page sees the Esc before `fullscreenchange` (the Fullscreen spec fires the event in a later rendering step):
     rule 1 gives `leaveFocusView`; the later change finds the store already off and does nothing;
   - the page sees the Esc after `fullscreenchange`: the **grace period** keeps `keysInFocusView()` true for
     `FOCUS_VIEW_ESC_GRACE_MS` (1 s) after a fullscreen exit ended focus view, so that Esc is still `leaveFocusView`,
     a no-op that is prevented. A deliberate Esc to stop within that second needs a second press.
3. **Key repeat.** Esc with `repeat` is always null, so holding Esc can't leave focus view and then stop. Outside focus
   view the first, non-repeat press still stops, as before.
4. **Toggle.** Alt+Shift+F (`code` `KeyF`, 2.3) enters or leaves, anywhere with no dialog open, ignored on repeat.
5. **Unchanged in focus view.** Space toggles pause when no button has focus (after entering, focus is on the section);
   Alt+Shift+1-0 and, where available, Alt+1-0 restart card N in the usual numbering although the cards are hidden; a
   restart shows the new timer and announces it as usual.
6. **Nothing in focus view.** Printable keys and `/` return null and aren't prevented, because the bar is hidden and
   text typed into it would be invisible. Screen reader browse-mode keys therefore keep working.
7. **Dialogs.** With any dialog open every shortcut is null (`modalOpen`), as before. The time's-up alert can open in
   focus view (below); Esc there is the dialog's `cancel` (Stop), except that in fullscreen the browser may take the
   first Esc to exit fullscreen, which also leaves focus view, and the second Esc stops the alarm. Stop has focus, so
   Enter or Space stop it at once. A browser that gives the one Esc to both exits fullscreen and stops the ringing
   alarm, which is what Esc on the alert means (2.3); the timer has already ended, so nothing running is lost.

```mermaid
sequenceDiagram
  participant U as User
  participant B as Browser
  participant K as useGlobalShortcuts
  participant S as FocusViewStore
  participant A as App
  U->>B: Esc (focus view, fullscreen)
  alt browser keeps Esc (Chrome)
    B->>S: fullscreenchange (no element)
    S->>S: on=false, grace starts
  else page sees Esc first
    B->>K: keydown Esc
    K->>S: keysInFocusView() is true
    K->>S: leave() (exitFullscreen if still owned)
    B->>S: fullscreenchange (already off: ignored)
  else page sees Esc after the change
    B->>S: fullscreenchange: on=false, grace starts
    B->>K: keydown Esc
    K->>S: keysInFocusView() true (grace) so leaveFocusView, a no-op
  end
  S-->>A: snapshot changed
  A->>A: show regions, announce "Focus view off", focus #focus-view-enter
  Note over K: the timer's stop() is never called
```

#### 3.14.4 Layout and components

- **Store.** `services.focusView` (`createFocusViewStore`, contract 1.18.0), built in `createBrowserServices` with
  `createFullscreenPort(win.document)` and the app clock; the fake services get a fake port. Components use
  `useFocusView()`.
- **App** (owner of the page effects, contract `App` doc). The shell `div` gets `data-testid="app-shell"` and, in focus
  view, `data-focus-view="on"`. TopBar, CommandBar and RecentsArea are each wrapped in a `div` that is always rendered
  (so React keeps their state: typed text, the sheet's open state) and gets `hidden` in focus view. The wrappers set no
  `display`, so the browser's `[hidden] { display: none }` applies; `main` keeps its grid gap between the wrappers. On
  every change of `on` after mount, App announces "Focus view on" or "Focus view off" and moves focus (3.14.1). It renders
  FocusViewLeave first in the shell while on.
- **Focus view CSS** (App.module.css, tokens only): `.shell[data-focus-view='on']` has `min-height: 100dvh` (the visible
  area on phones); its `.main` has `align-content: center` and `max-width: none`, with the existing padding tokens.
- **CountdownBlock** reads `useFocusView().on`. In focus view it doesn't render Clear label, the Adjust group or
  MissedNote, adds a focus class to the digits (`font-size: var(--font-size-digits-focus)`) and lets the progress track
  use the block's width (`max-width: none`). Pause/Resume, Reset and SoundCheckNotice stay (Q49: the notice warns that
  the alarm may be silent, which matters more than a clean screen).
- **Token** (section 7): `--font-size-digits-focus: clamp(4.5rem, min(18vw, 32vh), 22rem)`. At 360 px it equals the
  normal minimum (4.5rem), which already fits `24:00:00`; `32vh` keeps it inside a short landscape window; 22rem caps it
  on large monitors.
- **TopBar**: the Focus view button (2.1) between StatusChips and Settings, `--space-2` apart, both at the inline end.
  Icon: inline SVG of four outward corners (`viewBox="0 0 24 24"`, `fill="none"`, `stroke="currentColor"`,
  `aria-hidden="true"`, `focusable="false"`), sized `--space-5`, like the cog. At 360 px the bar wraps as it does today.
- **FocusViewLeave** (`src/components/FocusView/FocusViewLeave.tsx`): four inward corners, same SVG rules. `position:
  fixed`, `inset-block-start` and `inset-inline-end` `var(--space-3)`, `z-index: var(--z-content)`, the Settings
  button's border, `--color-surface`, `--color-text` and `--color-focus-direct` ring, so it reads on photos. 44 × 44 px
  (`--target-min`). It sits above `--bar-height`, so toasts (below `--bar-height`) never cover it.
- **Unchanged**: Background and rotation, Toasts, TimesUpAlert, title updates, LiveAnnouncer (rendered by the
  provider, outside the shell, so it is never hidden).
- **Ringing in focus view.** TimesUpAlert is a modal `<dialog>` in the top layer, over the focus view and over the
  fullscreen document. After Stop, focus view stays on with "Ready"; the user leaves or starts another timer (Alt+Shift
  digits).

#### 3.14.5 CSP, permissions and threats

- **CSP unchanged.** No new resource or origin; the icons are JSX `svg` elements, not `data:` URLs; styles are classes
  and the `hidden` attribute, no inline `style` strings. `style-src 'self'` and `img-src 'self'` still hold.
- **Permissions Policy.** Fullscreen is a policy-controlled feature (default allowlist `'self'`), not a CSP directive.
  Pages sends no `Permissions-Policy` (8.1), and the app never runs in a frame (3.12), so the top-level page may use it.
  If a host ever sends a policy that blocks `fullscreen`, `available()` is false and the CSS-only view remains.
- **Threats** (T19 in section 8): a full-screen page can imitate browser or OS UI, but fullscreen is entered only from
  the user's own click or key, shows the browser's exit hint, and shows only Chronograph's own UI. Focus view must not
  hide the alarm (the alert is top layer) or trap the keyboard (WCAG 2.1.2: Esc, Alt+Shift+F and a visible button).

#### 3.14.6 Real-browser checklist (task B9g)

Playwright's keys go straight to the page, so a browser's own Esc handling in fullscreen can't be automated (B9f
simulates the three orders of 3.14.3). Setup: a timer of at least 2 min running, with three recent cards. FV1-FV4 must
pass before B9 merges (the user has a Mac and an iPhone); record FV5-FV8 where the hardware is available (pass, fail or
not run).

| # | Platform | Steps | Pass when |
|---|---|---|---|
| FV1 | macOS, Chrome stable | Click Focus view; press Esc; press Option+Shift+F; press Esc again | Fullscreen with only the timer; one Esc leaves fullscreen **and** focus view while the digits keep counting; Option+Shift+F enters again; the second Esc leaves again (the timer still runs) |
| FV2 | macOS, Safari | FV1 | as FV1 |
| FV3 | macOS, Firefox | FV1; then hold Esc for 2 s in focus view | as FV1; holding Esc leaves and the timer still runs |
| FV4 | iPhone, Safari | Tap Focus view; tap Pause, Resume; tap Leave focus view | No fullscreen; the page shows only the timer and the Leave button, no horizontal scroll; Pause and Resume work; Leave returns the normal page |
| FV5 | macOS, Chrome, `10s` timer | Enter focus view, wait for the ring; press Esc, then Esc | The alert shows over the fullscreen view; first Esc leaves fullscreen (or stops: record which); the alarm stops by the second Esc at most |
| FV6 | Windows 11, Edge and Firefox | Alt+Shift+F, then Esc | Focus view on and off; no browser menu or panel opens |
| FV7 | Android, Chrome | Tap Focus view; then the system back gesture | Fullscreen; back leaves fullscreen and focus view, timer running |
| FV8 | macOS, VoiceOver on, Safari | Option+Shift+F; then Esc | VoiceOver reads "Focus view on", then "Focus view off" |

### 3.15 Keep the screen awake in focus view (B26; contract 1.19.0; `src/platform/wakeLock.ts`, `src/focus/keepAwake.ts`)

**Problem.** Focus view (3.14) is for a screen across the room, and that screen dims and sleeps after the OS idle time,
so the countdown disappears. Q51 kept this out of B9; B26 (accepted 2026-12-15) adds it. It is narrower than B2 (any
running timer, with a Settings switch), which was discarded on 2026-12-13.

**Goals.** The screen stays on while focus view is on and the tab is visible, wherever the Screen Wake Lock API works,
including an installed iPhone app. The lock comes back after the tab was hidden. No setting, no storage, no message, no
permission prompt.

**Non-goals.** Keeping the screen on outside focus view (B2). Keeping the device awake with the screen off (no web API
does this). A notice when the lock is unsupported or refused. Installed iPhone and iPad apps before iOS 18.4.

#### 3.15.1 Decisions

| Topic | Decision |
|---|---|
| When | Held exactly while `focusView.getSnapshot().on` and the tab is visible, in every timer state: idle, running, paused or ringing (Q54) |
| Setting | None (Q55). Entering focus view is the opt-in, leaving it the opt-out. No key, schema or Settings control |
| Disclosure | The Settings shortcut list's Alt+Shift+F text says the screen stays on (2.3, Q56, B26c) |
| Acquire | From the focus view store's change notification, synchronously inside the same click or keydown, **before** `requestFullscreen` (3.15.2) |
| Release | On every way out of focus view (Leave button, Esc, Alt+Shift+F, a browser fullscreen exit), from the same notification. The browser releases it itself when the tab is hidden, minimised or unloaded |
| Re-acquire | On `VisibilitySource.onWake` (visible, `pageshow`, `focus`) while focus view is on, the tab is visible and no lock is held |
| Unsupported or refused | Silent: no message, no log, no retry other than at the next wake. Focus view works the same with or without the lock |
| Where | `WakeLockPort` (`src/platform/wakeLock.ts`) beside `FullscreenPort`, and `startKeepAwake` (`src/focus/keepAwake.ts`), started once in `createBrowserServices`. `FocusViewStore`, `AppServices`, the fake services and every component stay as they are |
| CSP, policy | CSP unchanged; Permissions-Policy `screen-wake-lock` has the default allowlist `'self'` (3.15.3) |
| ADR | None: nothing persists and no dependency is added, so removal is two files and one line |

#### 3.15.2 Behaviour

1. **Feature-detected.** `available()` is `typeof navigator.wakeLock?.request === 'function'`; the user agent is never
   read. Support: Chrome and Edge 84+, Firefox 126+, Safari 16.4+ on macOS, iOS and iPadOS (every iOS browser is
   WebKit). Installed Home Screen apps only from iOS 18.4 ([WebKit bug 254545](https://bugs.webkit.org/show_bug.cgi?id=254545),
   [Safari 18.4 release notes](https://developer.apple.com/documentation/safari-release-notes/safari-18_4-release-notes):
   "Fixed Wake Lock API for Home Screen Web Apps"); earlier, the request has no effect or rejects, silently either
   way. The request also needs a secure context (Pages is HTTPS, tests use localhost), a visible document and the policy.
2. **Same gesture, before fullscreen.** WebKit grants the first lock only with transient user activation
   ([WebKit bug 255363](https://bugs.webkit.org/show_bug.cgi?id=255363)), and `requestFullscreen` consumes that
   activation. `FocusViewStore.enter()` already notifies its listeners synchronously before it calls
   `fullscreen.request()` (contract 1.18.0), so `startKeepAwake`'s listener runs first and `acquire()` calls
   `navigator.wakeLock.request('screen')` synchronously. A test pins this order (B26b item 2).
3. **After hiding.** Browsers release a screen lock when the document is hidden, and the sentinel's `released` turns
   true. On the next wake, if focus view is still on, `acquire()` asks again with no gesture: Chrome and Firefox need
   none, and WebKit allows it once the document has had a lock granted with activation (sticky since the fix for bug
   255363, April 2023). A wake while the lock is held asks nothing.
4. **One request at a time.** While a request is pending, `acquire()` returns the same promise. `release()` during a
   pending request marks it unwanted; when it fulfils, the port releases the sentinel at once. An `acquire()` before
   then wants it again and keeps it. So a quick leave and re-enter never leaves a lock held after leaving, or none
   while on.
5. **Failures.** No API, a rejection (`NotAllowedError`: battery saver, a policy, a hidden tab) or a synchronous throw
   resolves false. `release()` swallows errors. Nothing is announced, logged or stored, and focus view never waits for
   the lock.
6. **Lifetime.** `createBrowserServices` starts it once and discards the stop function; the browser releases any lock
   when the page unloads. The stop function exists for tests.

```mermaid
sequenceDiagram
  participant U as User
  participant S as FocusViewStore
  participant K as startKeepAwake
  participant W as WakeLockPort
  participant F as FullscreenPort
  U->>S: click Focus view / Alt+Shift+F (enter)
  S->>K: notify (on: true)
  K->>W: acquire() calls navigator.wakeLock.request('screen') in the same gesture
  S->>F: request() (consumes the activation)
  Note over W: tab hidden: browser releases, sentinel.released = true
  U->>K: tab visible again (VisibilitySource.onWake)
  K->>W: acquire() when on, visible and not isHeld()
  U->>S: Esc / Leave / fullscreen exit
  S->>K: notify (on: false)
  K->>W: release()
```

Not chosen: holding the lock only while a timer runs or rings (Q54); a Settings switch (Q55, B2's shape); the looping
hidden video trick (a dependency, autoplay rules, battery and a `media-src` CSP change).

#### 3.15.3 CSP, permissions and threats

- **CSP unchanged.** The Wake Lock API loads nothing and has no CSP directive.
- **Permissions Policy.** `screen-wake-lock` is policy-controlled with the default allowlist `'self'`. Pages sends no
  `Permissions-Policy` (8.1) and the app never runs in a frame (3.12), so the top-level page may use it. Chrome, Firefox
  and Safari grant a screen lock without a prompt. If a host ever blocks it, the request rejects and focus view runs
  without the lock.
- **Threats** (T20 in section 8): while focus view is on and visible, the OS doesn't dim, sleep or (on most desktops)
  auto-lock the screen, so an unattended machine stays unlocked showing the timer's name, and a phone uses more battery.
  The user chose the view, the shortcut text says so (Q56), and every way out of focus view, hiding the tab or locking
  the device by hand releases it.

#### 3.15.4 Real-browser checklist (task B26e)

Automated tests use a fake `navigator.wakeLock`, because whether a lock keeps a display on can't be observed from a
page. Setup: a timer of at least 5 min running. WL1-WL3 must pass before B26 merges (the user has a Mac and an iPhone);
record WL4-WL6 where the hardware is available (pass, fail or not run).

| # | Platform | Steps | Pass when |
|---|---|---|---|
| WL1 | macOS, Chrome stable; display sleep at its shortest (System Settings > Lock Screen), screen saver off | Click Focus view; touch nothing for 3 min; then click Leave focus view and touch nothing | The display stays on in focus view; after leaving it sleeps on the OS schedule |
| WL2 | iPhone, installed to the Home Screen, iOS 18.4 or later, Auto-Lock 30 s | Tap Focus view; touch nothing for 2 min; tap Leave focus view; touch nothing | The screen stays on in focus view; after leaving it locks after about 30 s |
| WL3 | WL2's iPhone | In focus view, go to the Home Screen, reopen the app, touch nothing for 2 min | The screen stays on (re-acquired on wake) |
| WL4 | iPhone, Safari tab (not installed) | WL2 | as WL2 |
| WL5 | macOS, Safari and Firefox 126+ | WL1 | as WL1 |
| WL6 | Android, Chrome | WL2 with the shortest screen timeout | as WL2 |

### 3.16 Tab icon and app badge progress (B6; contract 1.20.0; ADR 0011; `src/alerts/tabIndicator.ts`)

**Problem.** In another tab or with the window in the dock, the only sign of a running timer is the title. **Goals.**
The tab icon shows time left as a ring, an alert icon while ringing, and the normal icon when idle; the installed app's
badge shows minutes left where supported. **Non-goals.** A CSP change (user, 2026-12-17, Q62); a canvas or `blob:`
icon; a setting; any stored state; showing the label; animation.

#### 3.16.1 Decisions

| Topic | Decision |
|---|---|
| Icons | Static SVGs in `public/icons/`, served at `<base>icons/…` and precached by the existing Workbox glob (`svg` is in `globPatterns`): `favicon.svg` (idle, unchanged), `favicon-progress-1.svg` … `favicon-progress-8.svg` (N eighths of the segment left), `favicon-alert.svg` |
| Step | `clamp(ceil(8 × remaining / segmentMs), 1, 8)`: a just-started timer is 8 (full), step 1 shows for the last eighth down to 0, then ringing shows the alert. Always time **left**, whatever `progressDirection` says |
| Paused | The same step as running (time left is still true); badge still shows minutes |
| Badge | Running or paused: `setAppBadge(max(1, ceil(remaining / 60 s)))`. Ringing: `setAppBadge()` (a plain flag). Idle: `clearAppBadge()`, also once at boot (clears a badge left by a closed session). Missing API: nothing |
| Cadence | State changes (start, pause, resume, reset, ±1 min, ring, stop, another tab's change) apply at once; progress applies from one 10 s timeout armed only while running; each call only when the icon or badge value differs from the last applied |
| Where | `startTabIndicator` with `TabIndicatorPort`, started once in `createBrowserServices` beside keep-awake. No component, store, `AppServices` or fake-service change |
| Setting, storage | None: the icon follows the timer and costs nothing; a switch would guard a passive display |
| ADR | 0011 (CSP-shaping choice) |

#### 3.16.2 Icon artwork and colours

Each new file is 64 × 64, drawn by hand in the repo (origin `original`, CC0-1.0), at most 1 KB, with an opaque rounded
tile (`rx="14"`, as `favicon.svg`) so it reads on any tab strip:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <title>Chronograph, 5 of 8 left</title>
  <style>
    .tile{fill:#47683a}.ring{stroke:#ffffff}
    @media (prefers-color-scheme: dark){.tile{fill:#9dc183}.ring{stroke:#10200a}}
  </style>
  <rect class="tile" width="64" height="64" rx="14"/>
  <circle class="ring" cx="32" cy="32" r="20" fill="none" stroke-width="8" stroke-opacity="0.3"/>
  <circle class="ring" cx="32" cy="32" r="20" fill="none" stroke-width="8" pathLength="8"
          stroke-dasharray="5 8" transform="rotate(-90 32 32)"/>
</svg>
```

- **Direction (ADR 0011 amendment 2, contract 1.21.0):** the icon follows the progress-bar direction (B20): 'drain'
  draws the eighths left, 'fill' (the default) the eighths elapsed, from `favicon-progress-0.svg` (a start dot). The badge
  is minutes left either way; a direction change in Settings redraws at once.
- **Superseded 2026-12-17 (ADR 0011 amendment):** the icons use only the check-dist SVG allowlist: one stroked arc
  `path` per step and fixed light-theme token colours, with no `<style>` or dark variant. The sketch above and the
  checks below that name `pathLength`, `stroke-dasharray` or dark colours read accordingly.
- Progress N: the second circle's `stroke-dasharray="N 8"` (clockwise from 12 o'clock); tile `--color-accent`, ring
  `--color-on-accent` (light `#47683a` / `#ffffff`, dark `#9dc183` / `#10200a`; the pair already passes 4.5:1).
- Alert: tile `--color-danger`, an exclamation mark (`rect` bar plus `circle` dot) in `--color-on-danger` (light
  `#a3332b` / `#ffffff`, dark `#f2857b` / `#2a0805`).
- The media query follows the browser's scheme, which is what colours the tab strip; the app's theme setting can't reach
  a favicon and doesn't need to. Each file has no `<script>`, event attribute, `href`, `url(`, `@import` or
  `<foreignObject>` (D2's `check-dist.mjs` also scans every `dist/**/*.svg`).
- **Sync test** (`tests/assets/tab-icons.test.ts`): parses `src/theme/tokens.css` (`:root` and `:root[data-theme="dark"]`)
  and each SVG's `<style>`; the base rules' colours equal the light token values and the `@media` rules' the dark ones;
  every colour literal in the file is one of its two pairs; progress N has `pathLength="8"` and `stroke-dasharray="N 8"`.
- `src/assets/manifest.json` gains nine `icons` entries (purpose `favicon`, sha256 and bytes) and `ASSETS.md` nine rows
  ("Drawn by hand as SVG for this repo; colours from theme tokens"); the existing asset test enforces both.
  `assets.schema.json` icons `maxItems` rises from 8 to 16 (1.20.0).

#### 3.16.3 Behaviour

```mermaid
sequenceDiagram
  participant TC as TimerController
  participant TI as startTabIndicator
  participant S as Scheduler
  participant P as TabIndicatorPort
  TI->>P: boot: setBadge(null) (icon already idle)
  TC->>TI: notify (new state: running)
  TI->>P: setIcon(favicon-progress-8.svg), setBadge(minutes)
  TI->>S: setTimeout(10 s)
  S->>TI: fire: apply, re-arm (setIcon only if the step changed)
  TC->>TI: notify (ringing)
  TI->>P: setIcon(favicon-alert.svg), setBadge('flag')
  TC->>TI: notify (idle)
  TI->>P: setIcon(favicon.svg), setBadge(null)
```

- Hidden tabs: browsers throttle timeouts (about 1 s; Chrome's intensive throttling aligns chained timeouts to 1 min
  after 5 min hidden), so a background icon may lag a step by up to a minute. `onWake` re-applies at once. The ring is
  never late because of this (the timer controller arms its own deadline, ADR 0002).
- Several tabs each run their own indicator from the same shared state, so they agree; the installed app's badge is
  per app and gets the same value from each.
- Changing an existing `link` element's `href` is enough for Chrome and Firefox to switch the icon. The icon files
  are same-origin and precached. Chrome's favicon fetch may bypass the service worker; then, offline, the tab keeps the
  last icon it showed (no error, no other origin). Tracked as a risk, checked in B6d item (5).

#### 3.16.4 CSP, permissions and threats

- **CSP unchanged** (`img-src 'self'` covers same-origin SVGs). The Badging API has no CSP directive and no
  permission prompt; Safari applies a badge only when notifications are allowed, otherwise the call does nothing.
- **Threats** (T22, section 8): the icon and badge reveal only eighths and minutes left, never the label (T11); the
  files are static, script-free and token-coloured; the API calls can't throw into the app.

### 3.17 Several timers at once (B16; contract 2.0.0; ADR 0012; `src/domain/timerSet.ts`, `src/timer/`, CountdownBlock, TimesUpAlert)

**Problem.** Cooking several things needs several timers. Today a new start replaces the running timer (section 1
non-goal, now reopened). **Goals.** Up to 4 timers side by side, each ringing on time by ADR 0002's rules, surviving
reload, sleep and another tab; one alert and one continuous sound for everything that has finished; nothing a stray key
or click can stop by mistake. With no timer or one timer, the page looks and behaves as it does today wherever the
decisions allow; 3.17.10 lists every exception. **Non-goals.** More than 4 timers, reordering timers, naming a running
timer (Q42 stands), per-timer sounds, timers that start each other (pomodoro), syncing anything but storage between tabs.

#### 3.17.1 Decisions

The user's decisions of 2026-12-20, settled: (1) a start **adds** a timer beside the others and never replaces one; each
timer ends through its own controls. (2) An **equal grid**: every timer the same size, each with its own digits, progress
bar and buttons. (3) **At most 4**: a fifth start is refused with a message asking to stop one first, and nothing typed
is lost. (4) **One alert** lists every finished timer, each with its own Stop and +1 min, plus "Stop all"; one continuous
sound until the last is stopped; a timer that ends while the alert is open joins it.

| Topic | Decision |
|---|---|
| Storage | New key `chronograph.timers` v1, a list of 1-4 `{ id, timer, state }`; `chronograph.active` is imported once and never written again (ADR 0012, section 5) |
| Two tabs | Every change re-reads the key and applies one action by id; a start guard re-adds a timer lost to a simultaneous write (3.17.3) |
| Identity | `crypto.randomUUID()` per timer, never reused, so an action can only reach its own timer |
| Domain | `timerReducer` unchanged, applied per timer; `timerSet.ts` is the pure collection layer |
| Scheduling | One deadline timeout and one display timeout for the whole set (ADR 0002 amendment) |
| Order | Start order, oldest first; a timer never moves. Reset keeps its place (paused at full time). A finished timer keeps its place, showing 0:00, until Stop or +1 min |
| Stop | Every timer gets a Stop button, also when it is the only one (Q63). A stopped timer leaves the grid and the others close up |
| Esc and Space | Act on the timer whose tile has focus; with one timer, as today. A double Esc stops at most one timer (3.17.5) |
| Repeats | The same timer started again within 1 s of the last attempt is ignored (double click, held Enter); later it adds a second, identical timer, as decision 1 says. A start from a recent card or preset chip within 500 ms of the previous card or chip start is also ignored (`POINTER_START_REPEAT_MS`, `src/recents/pointerStartGuard.ts`): the first click adds a tile and shifts the layout, so a double click's second click lands on a different card or chip. The command bar and keys aren't guarded. The test is `age >= 0 && age < window`, so a clock set back never blocks a start (enforced by `.github/team/semgrep-clock-windows.yml`) |
| Alert | One `<dialog>`, a row per ringing timer in the order they rang; with one ringing it looks exactly as today (3.17.8) |
| Title, icon, badge | Follow the lead timer: any ringing one, else the next to ring, else the paused one with least left (`leadTimer`) |
| Live region | Names the timer only when several are set; "1 minute left" for timers crossing it together is one message |
| CSP, permissions | Unchanged; no new API |
| ADR | 0012 (storage layout and concurrency) |

#### 3.17.2 Pure domain (`src/domain/timerSet.ts`, contract 2.0.0)

- `TimerSet` is `readonly { id, state: ActiveTimerState }[]` in start order. `idle` is never an item: "no timers" is an
  empty set. Every function returns the same set when nothing changes, and unchanged items keep their reference.
- `addTimer` runs `timerReducer(idle, start)` and appends; `updateTimer(set, id, event)` runs the reducer on that item and
  removes it when the result is idle (Stop); `tickTimers` ticks every item, so several can ring in one tick and each keeps
  its own `endedAtMs` (the scheduled end, as today) and its own rebase (3.2).
- `restoreTimers` runs `restoreTimer` on each item: some may come back ringing, some missed (moved to `missed` with their
  id), some running or paused (rebased if beyond the clock bound). The ring window and missed rule are ADR 0002's, per
  timer, and the missed rule skips ids in `heldIds` (3.17.3 item 9).
- `mergeTimers(held, incoming)` keeps the held object for every item equal by value, so re-reading storage on each change
  (3.17.3) doesn't give every tile a new object and re-render.
- `leadTimer`, `ringingTimers`, `nextDeadline`, `legacyTimerId`, `timerNames`: contract.
- `timerNames`: `toDisplayLabel(label) ?? 'Timer'`; a name already used by an earlier timer (case-insensitive) gets
  " (2)", " (3)": "tea", "tea (2)", "Timer", "Timer (2)". Display only. When the first "tea" stops, "tea (2)" becomes
  "tea". It is the visible heading of the tile, the alert row's name and the name in every accessible name and
  announcement, so names on screen are always unique (axe `landmark-unique`) and say what they show (WCAG 2.5.3).

#### 3.17.3 Timer controller (`src/timer/timerController.ts`, contract 2.0.0)

```mermaid
sequenceDiagram
  participant UI as Tile / keys / alert
  participant TC as TimerController
  participant S as AppStorage
  participant T2 as Other tab
  UI->>TC: action(id) or start(spec)
  TC->>S: read chronograph.timers (fresh)
  TC->>TC: mergeTimers(held, stored), then apply one action by id
  TC->>S: write chronograph.timers (or remove when empty)
  TC->>TC: onRingingChange if the ringing list changed, re-arm one deadline and one display tick, publish
  S-->>T2: storage event (a signal only)
  T2->>S: re-read chronograph.timers (the payload is ignored)
  T2->>T2: restore, merge; start guard: any own start under 2 s old missing, so re-add it (current state) and write
```

1. **One read path, one change path.** Every read of the key (a change, a `timersKey` storage event, a wake) runs the same
   steps: if `storage.ownedByNewer(timersKey)` is false, read `timersKey` fresh, `restoreTimers(stored, now, held ids)`
   (missed entries are added to `missed` by id; a timer this tab already holds is never turned into a missed note, item
   9; a rebase isn't counted as a change), `mergeTimers` with the held set, then the start guard (item 7). A **storage
   event is only a signal** to run this read: its delivered value is ignored, so an event that arrives late can't roll
   back a newer write in memory. A change then applies its one action by id and writes the result (remove the key when
   empty) if it differs from what was read; a read from an event or wake writes only when the guard re-added something.
   All synchronous, so a Start click's activation, `setArmed`, focus and the announcement still happen inside the gesture
   (3.13.2). While a newer version owns the key, the held set is used, nothing is read, written or imported, and
   `newerVersionOwnsTimers` is true, so TopBar shows the "Not saving" chip with the text "A newer version of Chronograph
   is open in another tab. Timers here aren't saved." (ADR 0012).
2. **Ticks.** A display or deadline tick first runs `tickTimers` on the held set. Only when that changes something (a ring
   or a rebase) does it go through `sync`, so a tick that only moves digits reads nothing.
3. **One deadline** at `nextDeadline(set)` (clamped to 2^31 - 1 ms, as today), re-armed after every change and after it
   fires. **One display tick** at `min(remaining % 1000 || 1000)` over the running timers while visible, so each tile's
   digit flips on its own second boundary; at most 4 firings a second, each re-rendering only the tile whose second changed.
   `visibility.onWake` runs a tick and a re-read (as recents do since B12), which also adopts what a frozen tab missed.
4. **Snapshots.** One `TimerView` per timer, rebuilt only when that timer's state, `lateRing` or displayed second changes;
   the `timers` array keeps its reference when every view kept its own; `getSnapshot()` is a new object only when something
   in it changed. `lateRing` is per timer, computed in the change that makes it ringing, with 3.3's table applied per id.
5. **Ring callback.** `onRingingChange(ringingTimers(set)` as `{ id, timer }` items`)` runs inside the change, before listeners, whenever the
   ringing list changes, and at boot when something restored rings. The composition root passes `alarm.update`.
6. **Start.** In order: duplicate (same `recentKey` as the previous attempt, under `DUPLICATE_START_MS`, that timer still
   set: nothing changes, the window restarts); full (`MAX_TIMERS` set: `refusedStarts + 1`); otherwise append with
   `newId()`, clear `missed`, set `lastDropAtMs` null, add the id to the guard's recent starts. Ids are compared
   lower-cased (the guard lower-cases stored ids).
7. **Start guard.** The controller keeps **every** id it started in the last `START_GUARD_MS` (2 s), not only the last
   (the "recent starts"). A stop or Stop all in this tab removes that id from the recent
   starts, so a timer the user ended is never brought back. On every read (item 1: a change, an event or a wake), each
   recent start missing from the stored list is checked in this order: if this tab no longer holds it in memory, it is
   dropped from the recent starts and nothing happens; if there is room (fewer than `MAX_TIMERS`), it is added back with
   the state this tab holds for it now (a timer paused since its start comes back paused, never its state at start) and
   the result is written; otherwise `refusedStarts + 1` once and the id is dropped from the recent starts, so the "4
   timers are going" toast is raised once per lost timer, not on every read. So tab A starting Y1 and then Y2
   while an older list from tab B is already in A's storage but its event hasn't fired keeps both: Y2's change re-reads,
   finds Y1 missing and re-adds it in the same write. The 2 s cover a storage event's delay under load; no person stops
   a timer in another tab that fast.
8. **Import** of `chronograph.active` at boot, on its `storage` event and on wake, and only while `ownedByNewer(timersKey)`
   is false: decode; if it holds a timer, `legacyTimerId(state)` isn't held and there is room: restore it as ADR 0002
   says, add it with that id, write `chronograph.timers`, then remove `chronograph.active` (the gaining key first, as ADR
   0009's rule). If the id is already held, remove `chronograph.active` only when the held timer has the same label and
   duration (the same timer imported earlier); otherwise leave it. Full: leave it.
9. **Missed** entries are per id, shown until dismissed or until a start adds a timer (today's rule for one). The
   60-minute missed rule applies only to timers found on reading that this tab doesn't hold: a timer that this tab holds
   keeps ringing however late it is read again (as a live tab does today on wake, Q13). Once a tab has rung a timer it
   is stored as ringing, which `restoreTimer` never turns into a note, so other tabs show it ringing too. Only a stored
   *running* timer more than 60 minutes past its end that no open tab holds becomes a note, as today.
10. **`capacity` (history).** B16d to B16i shipped the controller behind a temporary `capacity` option set to 1, which
    kept 1.21.0's one-timer behaviour while the tiles were built (with two or more timers held, it refused a start rather
    than drop them). B16j deleted it: the controller always uses `MAX_TIMERS`.

#### 3.17.4 Grid, tiles and states (CountdownBlock, new `TimerTile`)

- **CountdownBlock** becomes the container: it renders the idle block (no timers: today's "Ready" and dimmed `0:00`,
  unchanged) or one `TimerTile` per timer, keyed by id and memoised on its `TimerView`, so a tick re-renders one tile. It
  also owns the title effect, the sound check notice and the missed notes (3.17.7), placed after the grid.
- **Tile** = today's block: label row (heading and Clear label), Paused badge, digits (`role="timer"`, `aria-live="off"`,
  labelled by the heading), progress bar, controls row, Adjust row. New in the controls row, after Reset: **Stop**
  (visible text "Stop"). Each tile is a `section` with `data-timer-id`, `tabIndex=-1`, `aria-labelledby` its heading.
- **Headings.** One timer: the heading is `h1#timer-label` as today. Several: a visually hidden
  `h1#timers-heading` ("2 timers", "3 timers", `tabIndex=-1`) before the grid, and each tile's heading is an `h2`. Heading
  ids are by position (`timer-label`, `timer-label-2`, `-3`, `-4`), so they are unique and the first keeps today's id.
- **Accessible names.** One timer: exactly as today ("Pause", "Reset", "−1 min", "+1 min", "Clear label tea"; the bar
  "Elapsed"/"Remaining"; the group "Adjust time") plus "Stop". Several: each repeated control keeps its visible text first
  and adds the timer's name as visually hidden text ("Pause tea", "Stop tea (2)", "+1 min rice"); the bar "Elapsed, tea";
  the group "Adjust time, tea".
- **States per tile.** Running and paused: as today. Ringing: `0:00`, full bar, no controls (behind the modal alert).
  Reset: paused at full time in the same place. Stop and Stop in the alert: the tile goes, the others close up.
- **Layout** (tokens and `MEDIA` strings only). The grid is CSS grid with `data-count` 1-4:

  | Count | Desktop (1024+) | Tablet (640-1023) | Phone (360-639) | Digits |
  |---|---|---|---|---|
  | 1 | one column, as today | as today | as today | `--font-size-digits` |
  | 2 | 2 columns | 2 columns | 1 column | `--font-size-digits-tile` |
  | 3 | 3 columns | 2 columns (third tile alone in row 2, same width, start-aligned) | 1 column | `--font-size-digits-tile` |
  | 4 | 2 × 2 | 2 × 2 | 1 column | `--font-size-digits-tile` |

  New tokens (section 7): `--font-size-digits-tile: clamp(2.5rem, 6vw, 5rem)` and
  `--font-size-digits-focus-tile: clamp(2.5rem, min(6vw, 16vh), 11rem)`. Both keep `24:00:00` inside a third of a 1024 px
  main at weight 300 (checked in B16k at 1024 and 1440). With two or more, tiles get `border: var(--border-thin) solid
  var(--color-track-direct)` and `--radius-m` so they read as separate on plain and photo backgrounds; text stays on the
  page scrim (the `-direct` tokens), so contrast is today's. **Phone, several:** one column; the label and digits share a
  row (digits at the inline end) to keep a tile at most 220 px high with a short label, so two tiles and the command bar
  fit in a 360 × 780 viewport; with 3 or 4 the bar is below the fold and reached by scrolling (Q64).
- **Focus view, several:** the grid as above with `--font-size-digits-focus-tile`, `main` unlimited width as today;
  Clear label, Adjust and missed notes hidden as today; Pause, Reset and Stop shown.
- **Zoom and reduced motion.** 200% zoom of a 1280 px window is the tablet layout, 400% the phone layout; nothing scrolls
  sideways at 360 px. No tile animates in or out; the bar's width transition is unchanged (0 under reduced motion).

#### 3.17.5 Keyboard (2.3 rows updated)

- **Which timer.** `shortcutTimer(timers, focusedId)`: one timer, that timer whatever has focus (today's rule); several,
  the timer whose tile contains `event.target`, else none. `useGlobalShortcuts` passes its status as `ctx.status`
  ('idle' when none), so `resolveShortcut` is unchanged and returns null for Space and Esc when no timer is selected; the
  key keeps its default (Space scrolls). Tab reaches every tile's buttons; focusing any of them, or the tile section,
  selects that timer.
- **Esc** stops the selected timer (targets as today: not the bar, no modal, not in focus view, not on repeat). Then
  focus moves by 3.17.6, so with two or more left it is on `#timers-heading`, inside no tile, and a second Esc does
  nothing. **Grace:** for `ESC_STOP_GRACE_MS` (1 s) after the number of timers drops for any reason (a stop here by tile,
  Esc, alert or Stop all, or a list from another tab or a wake re-read with fewer timers; `lastDropAtMs`), an Esc that
  would stop is dropped. So a double Esc can't stop the one timer that became the only one, and when another tab stops
  the timer whose tile had focus (the tile unmounts, focus falls to `body`, one timer is left) an Esc meant for it doesn't
  reach the other. A start here clears the grace, so stopping, starting and pressing Esc again with one timer behaves as
  today.
- **Space** toggles the selected timer (target `other`, as today).
- **Alt+Shift+1-0, Alt+1-0** restart card N, now beside the running timers (refused at 4 with the toast; a repeat
  within 1 s is ignored). B8 rules unchanged; e2e pins a Windows user agent for plain Alt+digit, as today.
- **Focus view:** Esc only leaves (B9 unchanged); Space acts on the selected timer.
- **Alert open:** every global shortcut is null (`dialog[open]`), as today; Esc is the alert's own (3.17.8).
- Settings > Keyboard shortcuts texts (exact): Space `Pause or resume. With several timers, the one you're in.`; Esc
  `Stop the timer. With several timers, the one you're in. In focus view, leave focus view instead.`

#### 3.17.6 Focus

| Event | Focus goes to |
|---|---|
| Start from the bar or a preset chip | the new timer's section (`flushSync` around start, then `focusTimer(id)`); 'duplicate': the existing timer's section; 'full': stays where it was (in the bar, text kept) |
| Start from a card or Alt+N | unchanged (stays) |
| Stop (button or Esc) | 0 left: the idle section; 1 left: its section; 2 or more: `#timers-heading` |
| Clear label, sound check Dismiss | the tile's section (as today) |
| Alert closes | where focus was before it opened if still on the page, else `focusTimer()` |
| Enter focus view | the selected tile, else the first tile, else the idle section |

#### 3.17.7 Consumers of "one timer"

| Consumer | With several (one timer and none: as today) |
|---|---|
| CommandBar | `start` returns `StartResult`; 'full' keeps the text, focus and value, and the preview shows "4 timers are going. Stop one, then press Enter again." in `--color-danger` until the text changes or a timer stops (not live; the toast speaks) |
| PresetChips, RecentsGrid, `useRecents.restart`, Alt keys | add a timer; refused at 4 (toast); repeats within 1 s ignored; a refused or repeated start isn't recorded in recents |
| Toasts | update toast only with no timers (unchanged meaning); new "4 timers are going. Stop one to start another." toast (`toast-timers-full`) with Dismiss, shown after a refusal until Dismiss or until fewer than 4 are set. It sits in the page flow inside `main`, between the timers and the command bar, not fixed: with four tiles on a 360 × 780 phone, no fixed position avoids every tile control. The `role="status"` region is still one always-mounted element, now `display: contents`; the offline and update toasts keep their fixed placement. Open: whether WebKit with VoiceOver announces a `display: contents` live region is unverified (WebKit bugs 185679 and 243486); checked in MT4 |
| SoundCheckNotice | one notice for the page, shown while any timer runs or is paused, placed after the grid (spacing equal to today's for one timer); Dismiss focuses `focusTimer()` |
| MissedNote | one note per missed timer, after the grid, each with "Dismiss" (several: "Dismiss tea"); hidden in focus view |
| Document title | one timer: as today. Several: lead running `3:12 · rice · +2 more · Chronograph` (no label: `3:12 · +2 more · Chronograph`); all paused `Paused · 3 timers`; any ringing: the flasher owns the title |
| Tab icon, badge (ADR 0011) | `leadTimer`'s step and minutes; alert and flag while any rings. ADR 0011 unchanged |
| LiveAnnouncer | names as `useTimerActions` (contract); "1 minute left" per timer, and timers crossing it in the same tick share one message: "1 minute left: tea, rice" |
| Alarm, audio session, `setArmed` | one loop from the first ring to the last Stop (`Alarm.update`); `setArmed(timers.length > 0)` |
| Notifications | one tag (`chronograph`). Whenever a new id joins the ringing list while hidden, the notification is shown again ("Time's up" / "tea, rice"), replacing the old one. When a timer leaves and others still ring, it is replaced with the remaining names (hidden) or closed (visible), so it never names a stopped timer. Closed with the last one. No `renotify` (not Baseline); the sound already rings |
| TopBar "Not saving" chip | also shown while `newerVersionOwnsTimers` (a newer version owns `chronograph.timers`), with its own text (3.17.3 item 1) |
| ErrorBoundary | "Reset saved data" also force-removes `chronograph.timers` |
| Focus view (B9), keep awake (B26) | 3.17.4; keep-awake unchanged |
| ClearRecents dialog | text: "…Pinned timers, presets and running timers stay. You can't undo this." |

#### 3.17.8 The alert (TimesUpAlert)

- Rows = `ringingTimers(timers)`: the order they rang, so a timer that joins is appended and nothing above it moves.
  Each row (`li`, `data-testid="times-up-row"`, `data-timer-id`) shows the name, "Ended at HH:MM" when that timer's
  `lateRing` is set, then **Stop** (primary) and **+1 min**. With one row the markup reads as today: `h2` "Time's up",
  the label, Stop (autofocused), "+1 min", same classes and sizes, button names "Stop" and "+1 min".
- **Two or more rows:** `p#times-up-details` "2 timers finished" (the description), rows in a `ul`, button names "Stop tea",
  "+1 min rice" (visible text first), and **Stop all** (secondary, name "Stop all") after the list. Stop all calls
  `stopRinging(ids shown)`, so a timer that joins in the same instant is never silenced unseen.
- **Focus.** On open: the first row's Stop. A join never moves focus. After a row's Stop or +1 min: the next row's Stop,
  else the previous one; when the last goes the dialog closes and focus returns (3.17.6).
- **Esc** (`cancel`): one row, Stop (today). Several: stops the row containing focus; with focus on Stop all or nowhere
  in a row it does nothing, so one Esc never silences everything. The `cancel` event may be non-cancelable on a second Esc
  without user activation and then closes the dialog
  ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/HTMLDialogElement/cancel_event)): the existing `onClose`
  reopens it while anything rings, now with focus on the first row's Stop, and the stop from that Esc has applied
  first. `preventDefault` only when `event.cancelable`.
- **Held Esc.** A key held down repeats, and each Stop moves focus to the next row, so repeats could otherwise silence
  every row. The dialog has a capture-phase `keydown` listener: an Esc with `event.repeat` gets `preventDefault()` (the
  browser then makes no close request for it), and the dialog also remembers that the last Esc keydown was a repeat, so a
  `cancel` that follows a repeat stops nothing (it is prevented when cancelable, otherwise `onClose` reopens). Only a
  fresh Esc press stops a row. The same rule holds with one row, where a repeat could only stop the one timer anyway.
- **Speech.** The page's live region is inert behind the modal, so the alert has its own visually hidden `aria-live="polite"`
  `p` (not `role="status"`): "rice: time's up. 2 timers finished." on a join; "tea stopped. rice still ringing." after a
  row's Stop.
- **Layout.** `.body` uses `margin: auto` instead of centring by `align-items`, so 4 rows at 360 px or at 200% zoom
  scroll inside the dialog without cutting off the top. Rows stack on phones and sit name-then-buttons on wider screens.
  44 px targets; tokens only; pulse unchanged (static under reduced motion).
- Sound and title: `Alarm.update` (3.17.7). "Click anywhere to turn on sound" unchanged.

#### 3.17.9 Accessibility summary

`role="timer"` per tile with `aria-live` off; spoken updates only through the live regions above. Headings: one `h1`
always (the label for one timer, "N timers" for several), tiles `h2`. Unique ids and names (3.17.4). Alert: `alertdialog`
labelled by "Time's up", described by the label (one) or "N timers finished" (several); joins are announced by its own
region. 44 px targets everywhere, including Stop, Stop all and the toast's Dismiss. No information by colour alone (the
refusal text says what to do). axe-clean with 1 to 4 timers, light and dark, on photos, and with the alert listing 2.

#### 3.17.10 What changes when one timer (or none) is set

The page is unchanged with no timer. With one timer, everything above holds except:
1. **A Stop button** in the controls row (Q63). Without it, a phone user can't end the only timer: until now starting
   another replaced it.
2. **Starting another adds a second** instead of replacing (decision 1).
3. **Starting the same timer again within 1 s** does nothing (it used to restart it).
4. **An older app version in another tab** shows "Ready" instead of the same timer (ADR 0012).
5. **An Esc within 1 s** of the timer count dropping doesn't stop the remaining timer (only reachable with two timers
   first, here or in another tab). Holding Esc on the alert no longer stops the timer on repeats; the first press still
   does.
6. Stored data moves from `chronograph.active` to `chronograph.timers` (not visible).
Ids, headings, names, title, icon, badge, sounds, notifications, announcements and the alert are as today.

#### 3.17.11 CSP, permissions and threats

CSP unchanged: no new resource, no inline style beyond the CSSOM width already used. No new permission or API. Threat
rows T2, T11, T14, T15, T19, T22 and the new T23 (section 8).

#### 3.17.12 Real-browser checklist (task B16m)

Real timers can't be compressed in a real browser, so use short ones. MT1-MT3 must pass before B16 merges (the user has a
Mac and an iPhone); record MT4-MT6 where available.

| # | Platform | Steps | Pass when |
|---|---|---|---|
| MT1 | macOS, Chrome; tab hidden (another tab in front) | Start `a 20s`, `b 40s`; switch tabs; wait 1 min | Both ring by their end (the sound starts at about 20 s and keeps going); the alert lists `a` then `b` on return |
| MT2 | iPhone, Safari, screen on | Start `a 10s`, `b 15s`; stay on the page | One continuous sound; the alert gains `b`; Stop a, then Stop b ends the sound |
| MT3 | macOS, Safari and Firefox, two windows of the app | Start `tea 5m` in window 1, `rice 3m` in window 2 within a second | Both windows show both timers; reload either: both remain |
| MT4 | macOS, VoiceOver, Safari | Start two timers; Tab to the second tile's Pause; Esc | VoiceOver reads "Pause rice, button"; Esc stops rice only, then reads "rice stopped" |
| MT5 | Windows, NVDA, Chrome | Two timers ring together | NVDA reads the join message inside the alert **Not run** (user, 2026-12-20: no such device), as with B8's Linux checklist. |
| MT6 | Android, Chrome | Four timers, phone layout | No sideways scroll; every button reachable **Not run** (user, 2026-12-20: no such device), as with B8's Linux checklist. |

---

## 4. Data flow

```mermaid
flowchart LR
  subgraph Input
    KB["Keyboard (useGlobalShortcuts)"]
    CB["CommandBar input"]
    RC["Recent card / Alt+N"]
    ST["SettingsDialog"]
  end
  subgraph Domain["Pure domain"]
    PD["parseDuration"]
    TR["timerReducer"]
    AR["addRecent / removeRecent"]
  end
  subgraph Stores["Stores (useSyncExternalStore)"]
    TC["TimerController"]
    RS["RecentsStore"]
    SS["SettingsStore"]
  end
  subgraph Platform["Injected platform"]
    CLK["Clock + Scheduler + Visibility"]
    AS["AppStorage (localStorage)"]
    AU["AudioService (Web Audio)"]
    NT["Notifier + TitleFlasher"]
  end
  CB -->|"text"| PD
  PD -->|"preview / TimerSpec"| CB
  CB -->|"Enter: start(spec)"| TA["useTimerActions"]
  RC -->|"restart(i)"| TA
  RC -->|"Rename dialog: rename(id, label), B10"| RS
  RC -->|"Clear dialog: clear(), B12"| RS
  CLK -->|"wake: re-read recents and pins, B12"| RS
  KB -->|"togglePause / stop / focusBar / restartRecent"| TA
  TA -->|"add(spec)"| RS
  TA -->|"start/pause/stop/adjust/clearLabel"| TC
  UI -->|"−1 min / +1 min: adjust(±60 000), B1"| TA
  UI -->|"Clear label: clearLabel(), B22"| TA
  TC <-->|"events, state"| TR
  RS <--> AR
  TC <-->|"chronograph.active"| AS
  RS <-->|"chronograph.recents"| AS
  RS <-->|"chronograph.pins (B4)"| AS
  ST -->|"update(patch)"| SS
  SS <-->|"chronograph.settings"| AS
  SS <-->|"chronograph.display (B18, B20)"| AS
  CLK -->|"now(), deadline, ticks, wake"| TC
  TC -->|"onRingStart / onRingStop"| AL["Alarm"]
  SS -->|"sound, volume, notifications"| AL
  AL --> AU
  AL --> NT
  AS -.->|"storage event (other tab)"| TC
  AS -.-> RS
  AS -.-> SS
  TC -->|"TimerView"| UI["CountdownBlock / TimesUpAlert / title"]
  RS -->|"items"| UI2["RecentsGrid"]
  SS -->|"theme, background, rotation"| UI3["Theme + Background"]
  SS -->|"progressDirection (B20)"| UI
  CLK -->|"rotation timeout, wake (B18)"| UI3
```

```mermaid
sequenceDiagram
  participant U as User
  participant Bar as CommandBar
  participant TC as TimerController
  participant S as AppStorage
  participant Sch as Scheduler
  participant Al as Alarm
  U->>Bar: types "tea 4m" + Enter
  Bar->>TC: start({label:"tea", durationSeconds:240}) (via useTimerActions, after recents.add)
  TC->>S: write active {running, endsAtMs, segmentMs}
  TC->>Sch: setTimeout(deadline = endsAtMs - now)
  Note over TC,Sch: display ticks only while visible; wake events force a tick
  Sch-->>TC: deadline fires (or a wake tick finds now >= endsAtMs)
  TC->>TC: reducer -> ringing(endedAtMs)
  TC->>S: write active {ringing}
  TC->>Al: onRingStart(timer)
  Al->>Al: audio.startLoop, title flash, notify if hidden
  U->>TC: Stop (button / Esc)
  TC->>S: remove active
  TC->>Al: onRingStop -> silence
```

---

## 5. Storage schema, versioning and migration

Full schema: `contracts/storage.schema.json`. Rationale: ADR 0003.

| Key | v1 shape (summary) | Written when |
|---|---|---|
| `chronograph.settings` | `{version:1, soundId, volume 0-100, backgroundId, theme, notificationsEnabled}` | any change to one of these fields |
| `chronograph.display` (1.12.0) | `{version:1, progressDirection 'fill' or 'drain', rotation: null or {intervalMinutes 5, 15 or 60, anchorAtMs, startBackgroundId}}` | Progress bar or Background rotation changed in Settings (never while rotating) |
| `chronograph.recents` | `{version:1, items: [{id uuid, label or null, durationSeconds 1-86400, lastUsedAtMs}] at most 10}`; unpinned timers only since 1.13.0 | a timer starts; delete; pin; unpin; rename (B10); removed by Clear recent timers (B12) |
| `chronograph.pins` (1.13.0) | `{version:1, items: [{id uuid, label or null, durationSeconds 1-86400}] at most 10}`, in display order | pin; unpin; delete of a pinned card; rename of a pinned card (B10) |
| `chronograph.presets` (1.13.0, B7) | `{version:1, items: [same item as pins] 0 to 8}`, in display order; absent = built-in presets | add, edit or remove a preset; removed by "Restore default presets" |
| `chronograph.timers` (2.0.0, B16) | `{version:1, items: [{id uuid, timer, state}] 1 to 4}`, `timer` and `state` as in `chronograph.active`, start order; removed when no timer is set | every change to any timer, after re-reading it (3.17.3) |
| `chronograph.active` | `{version:1, timer:{label, durationSeconds}, state: running{endsAtMs, segmentMs} or paused{remainingMs, segmentMs} or ringing{endedAtMs}}`; removed when idle | before 2.0.0: every timer state change. Since 2.0.0 never written: imported into `chronograph.timers` and removed (ADR 0012) |
| `chronograph.probe` | `"1"`, written and removed at boot | boot |

**B1 needs no schema change (contract 1.10.0).** An adjustment is stored as the new `endsAtMs` (running) or
`remainingMs` (paused) plus the new `segmentMs`. Every value it can produce already passes the v1 guard: integers,
`segmentMs` 1 000..86 400 000 (the reducer caps at 24 h), `remainingMs <= segmentMs`, and a running `endsAtMs` within
`segmentMs` of now (no rebase). So `chronograph.active` stays version 1, no migration, and an older app version in
another tab reads it correctly (it shows the adjusted time and progress; it just has no buttons). Only the `SegmentMs`
description in the schema changes. `timer.durationSeconds` stays the duration as started (Reset and recents use it).

**B22 needs no schema change (contract 1.11.0).** A cleared label is stored as `timer.label: null`. `TimerSpec.label`
in `ActiveTimerV1` is already `Label | null`, and the guard (`isNullableLabel` in `activeKey.decode`) already accepts
null, as it does for any timer started without a name. So `chronograph.active` stays version 1, no migration, and an
older app version in another tab shows the unnamed timer. Only a description on `TimerSpec.label` changes in the
schema. `chronograph.recents` isn't written (3.4).

**B10 needs no schema change (contract 1.16.0).** A rename rewrites `label` on an item that already exists in
`chronograph.recents` or `chronograph.pins`, with a label `checkLabel` produced (normalised, 1-40 code points) or null,
both of which the v1 guards accept. It keeps every `lastUsedAtMs` and the order, so the recents order rule holds, and
a collision drops exactly the item the guards' dedupe would drop, so a reload decodes the written list unchanged.
Both keys stay version 1, no key is added, no migration, no new fixtures (`renameTimer`'s results are round-tripped
through the existing guards in B10b instead). Older app versions read the result as before (3.4b).

**B12 needs no schema change (contract 1.17.0).** Clear removes `chronograph.recents` through `AppStorage.remove`
(lazy gate kept), and every version reads an absent key as `[]`. `chronograph.pins` and the other keys are untouched.
The wake re-read (3.4c) uses `read` and never writes. No key, no v2, no migration, no fixtures.

**B20 and B18 add a key, not a field (contract 1.12.0, ADR 0007).** The shipped `chronograph.settings` guard is
exact: one unknown property makes the whole object invalid. An optional field there would make an older tab fall back
to default settings and later overwrite the user's sound, theme and background. A `chronograph.settings` v2 would wipe
nothing, but older tabs would show defaults (notifications off) until they reload. So both settings go in a new key,
`chronograph.display` v1, which older versions never read, write or remove; `chronograph.settings` stays v1 with no
migration. Behaviour by reader:
- *This version:* absent or invalid `chronograph.display` reads as `{progressDirection:'fill', rotation:null}`, so
  every existing user starts with today's bar and a fixed background. The guard rejects a non-enum direction or
  interval, a non-integer or out-of-range `anchorAtMs`, a malformed id, and any missing or extra property (also inside
  `rotation`). An unknown but well-formed `startBackgroundId` is not a guard failure: the store repairs it to the
  first photo (3.5).
- *Older versions in other tabs:* unaffected. They show the fill bar and `backgroundId`.
- *A future `chronograph.display` v2:* this version reads it as the fallback and the lazy gate stops it writing, so
  display preferences show as defaults here and nothing else is affected.
- *Dropping one feature:* BDa (section 11) lands only the agreed fields, and the key is still v1. A field added later
  is a v2 with `migrations[1]`.

Fixtures for `tests/contract/fixtures/storage/` (prefix `display.`, `KEYS.display` = `{ key: displayKey, name:
'chronograph.display', def: 'DisplayV1' }` in the conformance test). Valid: `display.default.json` (fill, null),
`display.drain.json`, `display.rotating.json` (15, an anchor, `mavora-lake`), `display.rotating-unknown-id.json`
(well-formed id not in the manifest: schema and guard accept, the store repairs it), `display.anchor-zero.json`.
Invalid (schema and guard both reject): `display.direction-up.json`, `display.interval-10.json`,
`display.interval-string.json` (`"15"`), `display.anchor-negative.json`, `display.anchor-fraction.json`,
`display.start-id-uppercase.json`, `display.missing-rotation.json`, `display.extra-property.json`,
`display.rotation-extra-property.json`, `display.proto-key.json` and `display.constructor-key.json` (as for settings),
`display.version-2.json`. No guard-only fixtures: the key has no rule beyond its schema. The `settings.*` fixtures are
unchanged and still validate against `SettingsV1`.

**B4 adds a key, not a field or a recents v2 (contract 1.13.0, ADR 0009).** The shipped `recentsKey.decode` is exact,
and it also rejects an unsorted list. A `pinned` field (or a pinned-first order) would make an older tab read `[]` and
then overwrite every recent on its next start. A recents v2 would wipe nothing, but older tabs would show an empty
list and record nothing until they reload, and so would every user after a rollback. A key of pinned ids would be
emptied by an older tab's 10-item cap. So pinning **moves** the timer into `chronograph.pins` v1, which older
versions never read, write or remove. `chronograph.recents` stays v1 with no migration, and existing users start with
nothing pinned. Behaviour by reader:
- *This version:* absent or invalid `chronograph.pins` reads as `[]`. The guard rejects a missing or extra property,
  `lastUsedAtMs` on an item, a bad uuid, an unnormalised label, a duration outside 1..86 400 and more than 10 items.
  Duplicates are dropped by id or merge key, keeping the first.
- *Older versions in other tabs:* they see the unpinned recents only and can't touch pins (3.4).
- *A future `chronograph.pins` v2:* this version reads it as `[]`, and the gate stops it writing.
- *B7 later:* its own key built on `SavedTimerV1`, not a field here (ADR 0009).

Fixtures (prefix `pins.`, `KEYS.pins` = `{ key: pinsKey, name: 'chronograph.pins', def: 'PinsV1' }`). Valid:
`pins.empty.json`, `pins.two.json` (labelled and unlabelled), `pins.ten.json`. Invalid (schema and guard both
reject): `pins.eleven.json`, `pins.item-last-used.json` (a recents item with `lastUsedAtMs`), `pins.extra-property.json`,
`pins.item-extra-property.json` (`pinned: true`), `pins.bad-uuid.json`, `pins.duration-zero.json`,
`pins.label-empty.json`, `pins.proto-key.json`, `pins.constructor-key.json`, `pins.version-2.json`. Guard-only
(`invalid-guard-only/`): `pins.label-bidi.json` (rejected), and `pins.duplicate-id.json` and `pins.duplicate-merge-key.json`
(`Tea`/`tea`, same duration) with `expected` siblings that keep the first item. The `recents.*` fixtures are unchanged.

**B7, `chronograph.presets` v1** (same contract version, ADR 0009) uses the pins guard with `maxItems` 8 and the
built-in presets as fallback. Fixtures (prefix `presets.`, `KEYS.presets`, def `PresetsV1`). Valid: `presets.empty.json`
(the user removed all; decodes to `[]`, not the defaults), `presets.defaults.json` (the five fixed ids),
`presets.eight.json`. Invalid: `presets.nine.json`, `presets.item-extra-property.json`, `presets.bad-uuid.json`,
`presets.duration-too-long.json`, `presets.proto-key.json`, `presets.version-2.json`. Guard-only:
`presets.duplicate-merge-key.json` with its `expected` sibling.

**B16 adds a key, not a v2 (contract 2.0.0, ADR 0012).** `chronograph.active` v1 holds one timer with no id, and its
guard is exact. A v2 there would leave an older tab, or a rolled-back site, unable to save while a list is stored, and
a timer started there would vanish at the next storage event. So the list goes in `chronograph.timers` v1, which older
versions never read, write or remove, and `chronograph.active` is imported (moved, gaining key first) and never written.
Behaviour by reader:
- *This version:* absent or invalid reads as `[]`. The guard rejects more than 4 items, an empty list, a bad uuid, an
  item missing a field or with an extra one (also inside `timer` and `state`), an idle state and an unnormalised label;
  one invalid item rejects the whole key. `remainingMs <= segmentMs` and the label rule are guard-only. A repeated id
  keeps the first item; two items with the same label and duration are allowed (two pans of pasta). The clock rules
  (rebase, ring window) are `restoreTimers`', not the guard's.
- *Older versions in other tabs:* show "Ready"; a timer they start is imported by this version at once and rings here.
- *A future `chronograph.timers` v2:* this version keeps the timers it holds in memory, never writes, and ignores the
  stored value (`ownedByNewer`), so it can't drop a newer tab's timers or its own.
- *Rollback:* the old version uses `chronograph.active` normally; `chronograph.timers` stays and returns with the next
  release (ringing, or as missed notes after 60 min).

Fixtures for `tests/contract/fixtures/storage/` (prefix `timers.`, `KEYS.timers` = `{ key: timersKey, name:
'chronograph.timers', def: 'TimersV1' }`; added by B16a, outside the architect's write scope). Valid: `timers.one-running.json`,
`timers.four-mixed.json` (running, paused, ringing, null label), `timers.same-label-twice.json` (two `tea` 4 min with
different ids), `timers.max-values.json` (24 h segment, `endsAtMs` 8.64e15), `timers.legacy-id.json` (an id made by
`legacyTimerId`). Invalid (schema and guard reject): `timers.empty-items.json`, `timers.items-not-array.json`,
`timers.id-number.json`, `timers.five.json`, `timers.bad-uuid.json`, `timers.missing-id.json`,
`timers.item-extra-property.json`, `timers.state-idle.json`, `timers.timer-duration-zero.json`, `timers.proto-key.json`,
`timers.constructor-in-item.json`, `timers.version-2.json`. Guard-only: `timers.paused-remaining-over-segment.json` and
`timers.label-bidi.json` (rejected), `timers.duplicate-id.json` and `timers.duplicate-id-mixed-case.json` (the same id
in upper and lower case; both deduped, `DEDUPED` lists the first id in lower case). The `active.*`
fixtures are unchanged (the import decodes with `activeKey`).

Read pipeline (all in `createAppStorage` and per-key `decode`): length at most 65 536, then `JSON.parse`, then an object with
an integer `version`. If the version is newer: fallback (writes to that key are then refused by the lazy gate, 3.11).
Then migrate `v -> v+1` until current, then the allow-list guard builds a new object. Anything invalid falls back to defaults.

Rules the guards enforce beyond JSON Schema: `remainingMs <= segmentMs`; recents `lastUsedAtMs` non-increasing (an
unsorted list rejects the whole key) and then deduped on `id` and on merge key, keeping the first, newest, occurrence
(exact order in 3.11); every label equals
`normaliseLabel(label)` (so a stored bidi or other `\p{Cf}` character makes the whole key fall back). Conformance
fixtures for these rules sit in `invalid-guard-only/`: schema-valid, and the guards must reject (or, for duplicates,
dedupe) them. One rule needs the clock and so is not a guard rule: a running `endsAtMs` more than `segmentMs + 1 000` ms
ahead of now is rebased by `restoreTimer` after decoding (3.2, contract 1.5.0); such a value decodes unchanged. Each dedupe fixture has an `expected` sibling with the decoded list: a repeated id, a repeated merge key
that differs only in label case, and a duplicate pair with equal `lastUsedAtMs` (lower index kept). One unsorted
fixture expects the fallback `[]`.

Migration procedure for a future v2:
1. Add `SettingsV2` (for example) to the schema, bump the contract minor version and add a CHANGELOG entry.
2. Add `migrations[1] = (v1) => v2` in `keys.ts`, with a unit test from a v1 fixture.
3. Bump `currentVersion`. Old payloads migrate on read and are rewritten on the next write.
4. Never rename keys. Never delete fields without a migration.

Contract conformance test (`tests/contract/storage.contract.test.ts`): fixtures in `tests/contract/fixtures/storage/`
(valid and invalid per key) are validated by Ajv 2020 against the schema **and** by the runtime guards, and both must
agree. The schema examples are also checked to validate.

---

## 6. Offline

See ADR 0004. Summary: `generateSW`, precache everything (HTML, JS, CSS, WebP, woff2, icons, manifest; the ADR's glob
also lists `mp3`, which matches nothing while sounds are synth only, and is harmless), no runtime
caching, `registerType: 'prompt'`, no inline registration, precache budget 5 MB, update toast shown only while the
timer is idle (2.1, contract 1.8.0), and Reload reloads only the tab where it was clicked (3.10).

### 6.1 Base path (GitHub Pages, ADR 0005)

A project site is served from `/<repo>/`. The repo has no remote yet, so the design assumes the project site
`https://<user>.github.io/chronograph/`. The base is **one build-time value**: `config/base.ts` exports
`DEFAULT_BASE = '/chronograph/'` and `resolveBase(env)`, which returns `env.CHRONOGRAPH_BASE` when it is set and not
empty, else the default, and throws unless the value matches `^/(?:[A-Za-z0-9_-][A-Za-z0-9._-]*/)*$` (starts and ends
with `/`; no empty, `.` or `..` segment; no scheme, query or hash). `vite.config.ts` and `playwright.config.ts` both call
it; neither holds a second `/chronograph/` literal. The deploy workflow passes the repository variable
`CHRONOGRAPH_BASE` (empty means the default; D7).

**Base `/` only on a dedicated origin (contract 1.9.1).** `CHRONOGRAPH_BASE=/` is allowed only when nothing else is
served from the app's origin: a custom domain set on Chronograph's own repository (a project site with a custom domain,
served from `/`). It is not allowed for the account's user site (the `<owner>.github.io` repository), with or without a
custom domain: that origin also serves the account's project sites under `/<repo>/` (a custom domain on the user site
carries them along). At base `/` the SW's scope is `/`, so it controls every sibling path without a narrower SW of its
own, and `navigateFallback` answers those navigations with Chronograph's `index.html`, online too (devsecops tested
this). Chronograph would become the T16 neighbour for every other site on the origin.
- Chosen over a `navigateFallbackAllowlist` at base `/`. An allowlist (`^/$`, `^/index\.html$`) stops the fallback, but
  the root-scope SW still controls sibling pages, its registration still sits over theirs, and F20's config gains a
  base-dependent branch and test (P3 has no navigate allow or deny list). Restricting the base needs no app change, and
  the only origin where `/` is safe is a dedicated one, which ADR 0005 already names as the way to remove T16.
- `resolveBase` can't see the host, and neither can D2 (it sees only `dist/`). D7's build job enforces the rule before
  building: it fails when the base is `/` and the repository is the user site (name equal to `<owner>.github.io`,
  case-insensitive; `.github/scripts/check-base.sh`). With base `/` it also fails closed when `tr` is unavailable or
  the runner's `GITHUB_REPOSITORY`/`GITHUB_REPOSITORY_OWNER` values are missing or malformed, since then the repository
  can't be shown not to be the user site. A project repository without a custom domain at base `/` is
  served from `/<repo>/`: its root-absolute asset URLs miss, so nothing runs and no SW registers, and D7b's existing
  check fails (manifest `scope` must equal the path of `page_url`). With a custom domain it passes, as intended.

| Item | At base `/chronograph/` | How it follows the base |
|---|---|---|
| App URL | `https://<user>.github.io/chronograph/` | Pages project site; `/chronograph` (no slash) gets a 301 from Pages |
| SW script and scope | `/chronograph/sw.js`, scope `/chronograph/` | VitePWA `scope: base` (explicit); the script path follows Vite `base`. Scope equals the script's directory, so no `Service-Worker-Allowed` header is needed (Pages can't send one) |
| Web app manifest | `/chronograph/manifest.webmanifest`; `id`, `start_url`, `scope` all `/chronograph/` | Set explicitly from `base` in the VitePWA `manifest` (not left to plugin defaults) |
| Manifest icons | `icons/icon-192.png`, `icons/icon-512.png`, `icons/icon-maskable.png` | **Relative** `src` (no leading `/`), resolved against the manifest URL to `/chronograph/icons/…` |
| `index.html` links (favicon, entry script) | source `/icons/favicon.svg` becomes `/chronograph/icons/favicon.svg` | Vite rewrites root-absolute URLs in `index.html` |
| JS, CSS, font, background photos and thumbnails | `/chronograph/assets/<name>-<hash>.<ext>` | Vite imports only: `import.meta.glob(…, { query: '?url' })` in `assets.ts`, CSS `url()`. `Background` sets `--bg-image` from those URLs, so they carry the base. Code never writes a root-absolute path; a `public/` file used from code would go through `import.meta.env.BASE_URL` |
| Precache list | entries relative to the SW (`index.html`, `assets/…`, `manifest.webmanifest`) | Workbox `generateSW` default. `navigateFallback: 'index.html'` resolves against the SW URL to `/chronograph/index.html`. No `modifyURLPrefix`, no `additionalManifestEntries` |
| E2E server | `http://localhost:4173/chronograph/` | `vite preview` serves under `base`; Playwright `use.baseURL` and `webServer.url` come from `resolveBase`. Specs navigate with `page.goto('./')`: `'/'` resolves to the server root, outside the base |

Changing the base or the host later changes the URL, and a new host also changes the origin. Installed apps, the SW
and saved recents and settings (localStorage is per origin) stay at the old URL; users start fresh at the new one.
So the domain should be settled before the app is shared (Q15).

### 6.2 Service worker on GitHub Pages

- **Cache-Control.** Pages sends `Cache-Control: max-age=600` on every file and it can't be changed. Updates still
  arrive: the browser's update check fetches `sw.js` past the HTTP cache (default `updateViaCache: 'imports'`; the
  imported `workbox-<hash>.js` has a hashed name). Workbox fetches revisioned entries (`index.html`,
  `manifest.webmanifest`) with a `__WB_REVISION__` query, so they miss every cache, and hashed assets have new URLs.
  An install fails as a whole if one precache fetch fails, and the browser retries later, so a CDN edge that still holds
  the old `index.html` can't produce a mixed precache. Residual: a first-time visitor in the 10 minutes after a deploy
  can get an edge-cached old `index.html` whose hashed files are gone, and sees an empty page until a reload after the
  cache expires. Accepted: rare, and it heals itself within 10 minutes.
- **404.** No `404.html`. The app has one route and `start_url` is the base. Once the SW is installed, every navigation
  inside the scope gets the precached `index.html` (`navigateFallback`); before that, an unknown path correctly gets
  GitHub's 404 page. Offline, `/chronograph` without the slash is outside the scope and fails; the installed app and
  copied links use the slash form. Accepted.
- **Jekyll.** The deploy uploads `dist/` as a Pages artifact, which is served as-is (no Jekyll run), so no `.nojekyll`
  is needed and `_`-prefixed chunk names survive.

```mermaid
flowchart LR
  push["push to main"] --> ci["ci.yml ($/ workflow_call, same commit)"]
  push --> gates["team-gates.yml ($/ workflow_call, same commit)"]
  ci --> build["build: check-base.sh, npm run build, D2 dist gate, upload-pages-artifact"]
  gates --> build
  build --> deploy["deploy: main only, deploy-pages, environment github-pages (main only)"]
  deploy --> verify["verify: check-pages.sh on page_url (D7b, not built yet)"]
  deploy --> cdn[("GitHub Pages CDN, max-age 600")]
  cdn --> browser["Browser at /chronograph/"]
  browser --> sw[("SW precache, scope /chronograph/")]
```

---

## 7. Theme tokens

- `src/theme/tokens.css` is the only file allowed to contain colour literals or length literals (px/rem/em). The one
  exception is breakpoints (7.1): `src/theme/breakpoints.ts` holds them, and CSS may repeat its exact `MEDIA` strings in
  `@media` preludes. Components use `var(--token)` only. `tests/theme/tokens-usage.test.ts` fails on `#hex`, `rgb(`,
  `hsl(`, `oklch(` or `\d+(px|rem|em)` outside `tokens.css`; since 1.6.0 (F10c) it also scans `.ts`/`.js`/`.jsx` and
  enforces the breakpoint rules of 7.1.
- Structure:

```css
:root { /* light */ --color-bg: ...; color-scheme: light; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { /* dark values */ color-scheme: dark; } }
:root[data-theme="dark"] { /* dark values */ color-scheme: dark; }
@media (prefers-reduced-motion: reduce) { :root { --duration-fast: 0ms; --duration-base: 0ms; --duration-crossfade: 0ms; } }
```

| Group | Tokens | Proposed light / dark (moss green accent; replace with mockup values, Q8) |
|---|---|---|
| Surfaces | `--color-bg`, `--color-surface`, `--color-surface-glass` | `#F4F5F0` / `#111410`; `#FFFFFF` / `#1A1E18`; `rgb(255 255 255 / 0.72)` / `rgb(22 26 20 / 0.72)` |
| Boundaries | `--color-border` (control boundary: command bar input, recent cards, radios, switch, slider track, outline buttons), `--color-divider` (decorative: separators, panel edges, nothing that identifies a control) | `#7A8270` / `#6E7866` (about 3.65:1 on bg and 4.0:1 on surface light; 4.0:1 on bg and 3.65:1 on surface dark); `#D5D9CF` / `#2E352B` (the 1.0.0 border values, 1.31:1 / 1.47:1 on bg, no requirement) |
| Text | `--color-text`, `--color-text-muted`, `--color-text-on-photo` | `#1B1F17` / `#EEF1EA`; `#545B4E` / `#A9B1A2`; `#FFFFFF` / `#FFFFFF` |
| Accent | `--color-accent`, `--color-accent-hover`, `--color-on-accent`, `--color-focus` | `#47683A` / `#9DC183`; `#3B5830` / `#B2D19B`; `#FFFFFF` / `#10200A`; `#2F5D23` / `#C3E3AA` |
| Status | `--color-danger`, `--color-on-danger` | `#A3332B` / `#F2857B`; `#FFFFFF` / `#2A0805` |
| Photo scrims | `--scrim-on-light-photo`, `--scrim-on-dark-photo` | gradients that keep `--color-text-on-photo` at AA or better |
| Space | `--space-1` ... `--space-8` | 4, 8, 12, 16, 24, 32, 48, 64 px |
| Size | `--target-min` (44 px), `--bar-height`, `--card-min`, `--panel-width` (400 px), `--border-thin` (1 px), `--focus-width` (2 px) | |
| Radius | `--radius-s`, `--radius-m`, `--radius-l`, `--radius-pill` | 8, 12, 20, 999 px |
| Type | `--font-sans` (`"Figtree Variable", system-ui, sans-serif`), `--font-size-xs`...`--font-size-xl`, `--font-size-digits` (`clamp(4.5rem, 16vw, 13rem)`), `--font-size-digits-focus` (B9, 1.18.0: `clamp(4.5rem, min(18vw, 32vh), 22rem)`, focus view only, 3.14.4), `--font-size-digits-tile` (B16, 2.0.0: `clamp(2.5rem, 6vw, 5rem)`, two or more timers) and `--font-size-digits-focus-tile` (B16: `clamp(2.5rem, min(6vw, 16vh), 11rem)`, two or more in focus view; 3.17.4), `--font-weight-regular/medium/digits` | |
| Motion | `--duration-fast` (120 ms), `--duration-base` (200 ms), `--duration-crossfade` (600 ms, 1.12.0: Background photo changes, B18), `--ease-standard` | 0 under reduced motion (Background also sets `animation: none` there, 2.1) |
| Layers | `--z-background`, `--z-content`, `--z-sheet`, `--z-dialog`, `--z-alert`, `--z-toast` | |

Contrast: `tests/theme/contrast.test.ts` parses `tokens.css` and asserts WCAG AA for each pair in both themes: text and
text-muted on bg and surface at least 4.5:1, on-accent on accent at least 4.5:1, and `--color-focus` and `--color-border`
on bg **and** surface at least 3:1 (WCAG 1.4.11: they identify controls and focus). Since 1.2.0 also `--color-danger` on
bg and surface at least 4.5:1 (it colours error text such as an invalid entry's preview) and `--color-on-danger` on
`--color-danger` at least 4.5:1; the section values already pass (about 6.3-7.5:1), so this only guards regressions. `--color-divider` has no contrast
requirement and must never be the only thing that marks a control's boundary. The 1.0.0 border values (1.31:1 light,
1.47:1 dark) failed this rule, so they moved to `--color-divider` and `--color-border` got the darker or lighter values above.
Text over photos is guarded by the scrim and checked visually in review (axe can't measure text over images).

**Gap found 2026-12-11 (wave 5):** main's `tokens.css` still has the 1.0.0 `--color-border` values (`#d5d9cf` /
`#2e352b`), has no `--color-divider`, and `tests/theme/contrast.test.ts` doesn't check border. The F10 follow-up (split
border and divider, check border) never landed. F10c does it with the values in the table above.

### 7.1 Breakpoints (contract 1.6.0)

**Problem.** CSS custom properties can't be used in `@media` conditions (`@media (max-width: var(--x))` is invalid and
never matches), so the "every value from `tokens.css`" rule left no sanctioned way to write a media query. F13 and F14
dropped their phone rules; F16 assembled `` `(max-width: ${639.98}${'px'})` `` to get past the scanner. That is not
acceptable, and the mechanism below replaces it.

**Decision.** One TypeScript module owns the numbers and the exact query strings. CSS copies a query string verbatim,
and the test accepts a length in an `@media` prelude only when the whole prelude equals one of those strings. No new
dependency.

Options considered:
- *CSS custom properties in `tokens.css`*: impossible in `@media` (above). `tokens.css` gets a comment, not a custom
  property, so nobody is tempted to write `var()` in a query.
- *CSS Modules `@value` (`@value phone from '…/breakpoints.module.css'; @media phone {…}`)*: no literal in components,
  but it relies on Vite's postcss-modules plugin substituting into `@media` params, which the unit tests can't observe
  (Vitest doesn't process CSS) and which breaks if the CSS transformer is ever switched to Lightning CSS. Rejected.
- *PostCSS `@custom-media`*: needs a new plugin dependency. Rejected.
- *A `data-layout` attribute set from JS and no `@media` at all*: makes all layout depend on a JS listener and a
  re-render. Rejected; plain media queries are the boring choice.

**Where the values live: `src/theme/breakpoints.ts`** (contract `modules.md`):

| Export | Value |
|---|---|
| `BREAKPOINTS_PX` | `{ tablet: 640, desktop: 1024 }` |
| `MEDIA.phone` | `(max-width: 639.98px)` |
| `MEDIA.tablet` | `(min-width: 640px) and (max-width: 1023.98px)` |
| `MEDIA.desktop` | `(min-width: 1024px)` |
| `MEDIA.tabletUp` | `(min-width: 640px)` |
| `MEDIA.belowDesktop` | `(max-width: 1023.98px)` |
| `useLayout()` | `'phone' \| 'tablet' \| 'desktop'` (contract has the exact rules; `'desktop'` without `matchMedia`) |

The strings are written out literally in the module (not built from `BREAKPOINTS_PX`), so they are greppable and a CSS
author copies exactly what the test compares. `.98` upper bounds: the ranges neither overlap at 640/1024 nor leave a gap
at fractional widths (zoom, fractional device pixel ratios). Classic `min-width`/`max-width`, not range syntax
(`width < 640px`), so it works in every target browser without relying on build-time lowering.

**CSS.** Desktop is the base layout; write overrides downwards. A width query uses a `MEDIA` string character for
character (whitespace may differ):

```css
.grid { grid-template-columns: repeat(5, 1fr); }
@media (max-width: 1023.98px) { .grid { grid-template-columns: repeat(auto-fill, minmax(var(--card-min), 1fr)); } }
@media (max-width: 639.98px) { .grid { grid-template-columns: repeat(2, 1fr); } }
```

Only one `MEDIA` string per prelude: no `screen and …`, no comma lists, no combining with other features. Queries with
no size in them (`prefers-reduced-motion`, `prefers-color-scheme`, `forced-colors`, `hover`, `pointer`, `orientation`,
`print`) are allowed anywhere, as before. `@container` queries with lengths stay forbidden (none are sanctioned).

**TypeScript.** Use the module only when the component **structure** changes by layout (RecentsGrid inline vs
RecentsSheet on phone): `useLayout() === 'phone'`. Styling-only differences go in CSS. Nothing else calls `matchMedia`
with a width query, compares `innerWidth`/`clientWidth` with a number, or puts a breakpoint in code.

**`tokens.css`** gets a comment above the size tokens: "Breakpoints live in src/theme/breakpoints.ts (MEDIA), not
here: custom properties don't work inside @media. CSS copies a MEDIA string verbatim (design 7.1)."

**What `tests/theme/tokens-usage.test.ts` checks (F10c).** It imports `MEDIA` from `src/theme/breakpoints.ts` (the
sanctioned list is never duplicated in the test).

- *Scanned files*: `src/**/*.{css,ts,tsx,js,jsx}`, except `*.test.*`, `*.d.ts` and `src/test/**`. `tokens.css` is
  exempt from every rule. `breakpoints.ts` is exempt from rules 1 (length only), 3, 4, 5 and 6, but not from the colour
  rules.
- *Rules*, each reported with its own label:
  1. **Colour and length literals** (existing): hex, `rgb(`/`rgba(`, `hsl(`/`hsla(`, `oklch(`, `\d*\.?\d+(px|rem|em)`.
     For CSS, sanctioned `@media` preludes (rule 2) are removed from the text before this check runs; nothing else is.
  2. **`unsanctioned media query`** (CSS): take each `@media` prelude (text from `@media` to the next `{`), collapse
     whitespace runs to one space and trim. If it equals a value of `MEDIA`, it is sanctioned. Otherwise it fails if it
     contains a length literal or one of the features `width`, `height`, `min-width`, `max-width`, `min-height`,
     `max-height`, `aspect-ratio`, `min-aspect-ratio`, `max-aspect-ratio`, `device-width`, `device-height`.
  3. **`unit string`** (TS/TSX/JS): a quoted string (single, double or backtick quotes) that is only a unit:
     `` /(['"`])\s*(?:px|rem|em)\s*\1/i ``.
  4. **`unit after interpolation`** (TS/TSX/JS): `/\}\s*(?:px|rem|em)\b/` (a template literal such as `` `${n}px` ``).
  5. **`width media feature`** (TS/TSX/JS): `/\b(?:min|max)-(?:device-)?(?:width|height|aspect-ratio)\b/i`. (React
     style keys are camelCase, so this only matches CSS-in-strings.)
  6. **`matchMedia outside allowed files`** (TS/TSX/JS): the identifier `matchMedia` appears only in
     `src/theme/breakpoints.ts` (layout), `src/theme/useTheme.ts` and `src/main.tsx` (both `prefers-color-scheme`, 3.8).
- *Must flag* (scanner self-test cases, each with the label): `` `(max-width: ${639.98}${'px'})` `` (rules 3 and 5),
  `` `(max-width: ${bp}px)` `` (4 and 5), `'639.98' + 'px'` (3), `window.matchMedia(MEDIA.phone)` in a component file
  (6), `@media (max-width: 640px)`, `@media (max-width: 40em)`, `@media (width < 640px)`,
  `@media screen and (max-width: 639.98px)`, `@media (max-width: 639.98px), print`, `@media (min-width: var(--x))` (all
  rule 2), `@container (min-width: 400px)` (rule 1).
- *Must allow*: each `MEDIA` value as `@media <value> {` (and with extra spaces, e.g. `@media (max-width:   639.98px)`),
  `@media (prefers-reduced-motion: reduce)`, `@media (orientation: portrait)`, `width: 100%;`,
  `style={{ minWidth: 'var(--card-min)' }}`, `import { useLayout } from '../../theme/breakpoints'`,
  `useLayout() === 'phone'`, and the existing allowed cases.
- *File checks*: every scanned file passes; `breakpoints.ts` and `useTheme.ts` are in the scanned list (so the exemptions
  are exercised); `breakpoints.ts` passes the colour rules.

**What the scanner can't see** (`String.fromCharCode`, computed property names, `String.raw`, splitting a feature name
into pieces): building a CSS length, breakpoint or media query outside `tokens.css` and `breakpoints.ts` by any means is
a review **BLOCK** (project rule: all values from theme tokens), fixed by moving to `MEDIA` or `useLayout`, never by a
scanner exception. A builder who needs a query that isn't in `MEDIA` asks the architect; adding one is a contract change.

---

## 8. Threat model (OWASP ASVS 4.0.3 Level 1)

**Assets**: integrity of the shipped code and SW cache; user-typed labels and settings in localStorage (data class
`public`, but user content); alarm reliability (availability); the notification permission; licence compliance of
bundled media and dependencies.

**Trust boundaries**
1. User input (command bar) to parser and render.
2. localStorage to app. The data can be stale, written by another app version, corrupted, or edited by extensions or devtools.
3. npm registry to build (supply chain).
4. Third-party asset sources (Wikimedia Commons and NASA for photos; the font's npm package) to repo. Sounds don't cross
   this boundary: they are synthesised in code.
5. GitHub Pages (its CDN) to browser to SW cache (whatever is served first is cached). Pages sends no response header
   that we control (8.1).
6. Other pages on the same origin. On a project site the origin `https://<user>.github.io` is shared with every other
   Pages site of the same account (T16).

| # | Risk | ASVS | Mitigation | Owner |
|---|---|---|---|---|
| T1 | XSS via a label (stored in recents, rendered in cards, title, notification) | 5.3.3, 5.2.4, 14.4.3 | Render labels only as React text. ESLint errors on `react/no-danger`, `no-eval`, `no-implied-eval`, `no-new-func`, and on `innerHTML`/`outerHTML`/`insertAdjacentHTML`/`setHTMLUnsafe`/`Document.parseHTMLUnsafe`, `setAttribute`/`setAttributeNS` with `'srcdoc'` or an `on*` name (also through bracket or template-literal method names and template-literal attribute names), the JSX `srcDoc` attribute, and `document.write`/`writeln` (also `document['write']` and `window.document.write`), in `.ts`, `.tsx`, `.js` and `.jsx` alike (F0b, F0c). Still not caught after F0c (Low; devsecops decides whether to accept): computed names from variables, `Reflect.set`, `Object.assign(el, {innerHTML})`. React text rendering and the CSP are the backstop. Title and notification text go through `toDisplayLabel`. CSP (below) has no `unsafe-inline` or `unsafe-eval` | frontend (code, lint, CSP injection); devsecops (CI check of built CSP) |
| T2 | Tampered, oversized or old-format localStorage crashes the app, injects unexpected fields, or silences the alarm by pushing a running timer's `endsAtMs` far into the future (devtools, an extension, another tab, or a clock set back; F9 review) | 5.1.3, 5.1.4, 5.5.3, 5.5.4 | 64 KiB cap (also in `initTheme`), `JSON.parse` only, version gate on read plus a lazy gate on every write and remove, allow-list guards that build fresh objects, fallbacks, encode errors and throwing listeners contained, `storage` events from `localStorage` only, contract conformance test, ErrorBoundary with "Reset saved data" (`forceRemove`, the only path that deletes newer-version data). Running timers (1.5.0): `endsAtMs - now > segmentMs + 1 000` is rebased to `now + segmentMs` in `restoreTimer` (boot, adoption) and the reducer's `tick`, so the ring is never more than `segmentMs` (at most 24 h) away; paused is bounded by the guard's `remainingMs <= segmentMs`; the deadline delay stays clamped to 2^31 - 1 ms (no busy loop) (3.2, 3.3; F9b). `TimerView.lateRing` (1.7.0) is derived per tab from `endedAtMs` for the "Ended at" text only, is never persisted and never feeds arming, persistence or the ring callbacks, so an edited `endedAtMs` can only show or hide that text (3.3; F9c). Adjust (1.10.0, B1) adds a new way to move `endsAtMs` and keeps every bound: the reducer ignores non-integer, unsafe or zero deltas, caps `segmentMs` at 24 h (so the ring stays at most 24 h away, the same bound as a typed timer and the rebase), never leaves less than 1 s, never touches an ended or ringing timer (a click can't skip a ring), and writes only values the unchanged v1 guard accepts; repeated clicks or key repeat only reach the cap (3.2; B1a property test). Clear label (1.11.0, B22) carries no input and changes only `timer.label` to null: it can't move `endsAtMs`, `remainingMs` or `segmentMs`, does nothing while ringing (can't silence or alter a ring in progress), and writes only a value the unchanged v1 guard accepts (B22a round-trip test). Display preferences (1.12.0, B20, B18; ADR 0007, 0008) get their own key, `chronograph.display`, with the same 64 KiB cap, version gate and exact allow-list guard (enum direction, enum interval, integer `anchorAtMs` in the epoch range, `AssetId` pattern; fixtures in 5). An edited value can only choose the bar direction or which **bundled** photo shows: `startBackgroundId` is a lookup key into the manifest, never a URL, and the image URL always comes from the manifest, so `img-src 'self'` and the CSP are unchanged. The interval is an enum, so it is never zero, and the rotation delay is always 1..interval ms (at most 60 min), so an edited anchor can't cause a busy loop or a long stall (B18a property test). Keeping the display fields out of `chronograph.settings` means older app versions in other tabs can't be made to fall back and overwrite the user's settings (ADR 0007). Pins (1.13.0, B4, ADR 0009) get their own key, `chronograph.pins`, with the same cap, gate and exact allow-list guard (at most 10 items, the recents item rules without `lastUsedAtMs`, dedupe on id or merge key; fixtures in 5). An edited value can only choose which saved timers show first; labels are rendered as text only, and the card count stays at most 10 because `visibleCards` cuts the recents to `10 - pinned`. Keeping pins out of `chronograph.recents` means an older tab can't be made to wipe the recents or drop a pin. Presets (1.13.0, B7) use the same guard with at most 8 items. New preset text goes through `parseDuration` and `normaliseLabel` exactly as the command bar does (160-character input cap), and chips render labels as text only. Rename (1.16.0, B10) writes only labels from `checkLabel` (normalised, at most 40 code points) or null, and `renameTimer` itself refuses any other label (same lists, nothing written), so a bug in the dialog can't store an unnormalised label that would make the whole recents or pins key fall back to `[]` on the next read. It keeps `lastUsedAtMs` and order, and a collision drops what the guards' dedupe would drop, so every written list decodes unchanged (B10b round-trip test). It can't add cards or exceed 10. Clear (1.17.0, B12) carries no input and only removes `chronograph.recents` through `remove`, which keeps the lazy version gate (newer data stays; only "Reset saved data" deletes it); it never writes pins. The wake re-read (B12) goes through the same `read` pipeline (cap, gate, guards), so a value planted by another tab or an extension is treated exactly as one delivered by a `storage` event, and it never writes. **Several timers (2.0.0, B16, ADR 0012)** get their own key, `chronograph.timers`, with the same cap, gate and exact allow-list guard: 1-4 items (a planted list can't make the app hold more timers, arm more deadlines or render more tiles than 4), UUID ids with duplicates dropped, each item's `timer` and `state` checked by the `activeKey` helpers, any invalid item rejecting the whole key (fixtures in 5). `restoreTimers` applies the clock bound and ring window to each item, so no planted item can push its ring more than `segmentMs` away, and the one deadline is the earliest of at most 4 bounded values. `chronograph.active` is decoded by its unchanged guard before it is imported. A newer-version value is never overwritten and never adopted (`ownedByNewer`), so it can't wipe timers held in memory | frontend |
| T3 | Hostile command bar input: ReDoS, huge strings, control characters, bidi and other invisible format characters (label spoofing, e.g. U+202E) | 5.1.3, 5.2.2 | Parser pre-check `input.length > 160` before any regex, then 80 code points; input `maxLength=160` as a typing aid only; anchored linear regexes; `normaliseLabel` strips `\p{Cc}` and `\p{Cf}` but keeps U+200D inside emoji sequences and well-formed emoji tag sequences; 40-code-point label cap; guards reject stored labels that aren't normalised; timing tests (10k characters and 80-code-point worst cases). The Rename field (B10) is a second entry point with the same rules through `checkLabel`: the 160-code-unit pre-check before any scan, 80 code points, `normaliseLabel`, 40 code points, `maxLength=160` as a typing aid, and its own timing test | frontend |
| T4 | Vulnerable or malicious dependency | 14.2.1, 10.3.2 | Committed lockfile, `npm ci`, `npm audit --audit-level=high` (blocking for prod deps), `npm audit signatures`, Dependabot, no CDN or remote code | devsecops |
| T5 | Unlicensed, misattributed or swapped media | project rule (CLAUDE.md); 10.3.2 | Manifest + `ASSETS.md` + sha256 + byte budget enforced by the asset test; approved source hosts in `assets.schema.json` (no sound host since 1.4.0; since 1.5.0 `SoundOrigin` makes every sound `origin: "original"` with no `sourceUrl`, so a third-party sound fails the schema); shipped sounds synth only (section 9 rule 8); re-encoding strips metadata; devsecops checks each source page at review | frontend (sourcing, test); devsecops (review, CI) |
| T6 | Dependency licence incompatible | project rule | Production licence allowlist check in CI | devsecops |
| T7 | Debug info or source exposure | 14.3.2, 14.3.3 | `build.sourcemap: false`; ESLint `no-console` (except `console.error` in ErrorBoundary); no test-only hooks in prod code (testids are inert attributes) | frontend; devsecops (dist check: no `.map` files) |
| T8 | Clickjacking (another site frames the app) | 14.4.7 | GitHub Pages can't send `frame-ancestors` or `X-Frame-Options`, and a meta element can't carry either (8.1). Compensating control: the **frame guard** (3.12): when `window.top !== window.self` the app isn't mounted and a notice with an "Open Chronograph" link (new tab) renders instead. A frame with scripts disabled shows an empty page. Residual risk accepted (8.1) | frontend (F20b); devsecops (F21 review, D7b record) |
| T9 | Transport and header hardening | 9.1.1, 14.4.1, 14.4.4, 14.4.5, 14.4.6, 14.5.3 | HTTPS from GitHub Pages with "Enforce HTTPS" on (HTTP gets a 301 to HTTPS); CSP `upgrade-insecure-requests`; `<meta name="referrer" content="no-referrer">` (14.4.6); `Content-Type` with charset set by Pages from the file extension, checked for `.html`, `.js`, `.css`, `.webmanifest`, `.webp`, `.woff2`, `.svg`, `.png` (no audio files ship). HSTS, `nosniff` and CORS are whatever Pages sends: not configurable, recorded and accepted in 8.1 | frontend (F20: referrer meta); devsecops (D7, D7b) |
| T10 | Malicious or stale SW update | 10.3.1 | SW and precache served same-origin over HTTPS; SW scope is the base (`/chronograph/`, 6.1); revision hashes; no `importScripts` from other origins; prompt-to-update (`registerType: 'prompt'`, never `autoUpdate`; reload of the calling tab only, 3.10); deploy only after the CI and team gates pass on `main` (D7) | frontend (config); devsecops (review, D7) |
| T11 | Privacy: data leaving the device, excessive permissions | 8.2.2 (also 10.2.1/10.2.2, L2, noted) | No telemetry, `connect-src 'self'`; notification permission requested only from the explicit toggle; nothing sensitive stored. Clear label (B22) removes the name from the running timer only; the recent card keeps it until the user deletes that card (3.4), which the design states rather than implying a privacy delete. Pins (B4): a pinned name stays in `chronograph.pins` until the card is deleted; deleting a pinned card also removes any recents entry with the same name and duration. While all 10 places are pinned, new timers are still saved in `chronograph.recents` without being shown; the "all pinned" hint says they aren't listed, unpinning shows them, and "Reset saved data" removes both keys. Sound check (1.14.0, B24): `detectDevice` reads `userAgent`, `platform`, `maxTouchPoints`, `userAgentData.mobile` and the presence of `navigator.audioSession` once, keeps three booleans in memory, and never stores, logs or sends them; no new permission is requested, and the notification permission is only read. B8 (1.15.0) adds a fourth boolean, `altDigitsTaken`, from the same `userAgent` read, with the same rules. Rename (B10) replaces a card's stored name at the next write; the old name can remain in `chronograph.active` while that timer runs (the timer keeps its name, Q42) and in another tab's memory until it adopts the event. The Rename field sets `spellcheck=false`, as the command bar does, so a browser's enhanced (server-side) spell check is never offered the text. **Clear recent timers (B12, 1.17.0)** is the privacy reset for a shared machine: one confirmed action removes `chronograph.recents`, including timers hidden while all 10 places are pinned, in every open tab. It states what stays (pins, presets, a running timer), so it is never mistaken for a full wipe. Residual, stated in 3.4c: a tab that missed the event could write old names back; the store re-reads both keys on wake (Q47), and a race with another tab's start is last-writer-wins and visible. Removing a key doesn't erase the browser's storage files on disk; that is the browser's "clear site data". **Several timers (B16):** up to 4 running names are stored in `chronograph.timers` (as one was in `chronograph.active`) and shown in the tab title only as the lead timer's name plus a count, in a notification body only while hidden and ringing, never in the icon or badge; "Reset saved data" removes the key | frontend |
| T12 | Unneeded features shipped | 14.2.2 | No dev or test code in the bundle (ESLint bans importing `src/test/**` from production files, `.ts`/`.tsx`/`.js`/`.jsx`); the PWA dev SW is disabled in prod | frontend |
| T13 | Subdomain or domain takeover of the host | 10.3.3 | Project site on `<user>.github.io`: GitHub owns the DNS, so there is nothing of ours to take over (N/A today). If Q15 moves the app to a custom domain: verify the domain in the account's Pages settings before adding it, and remove the DNS record before unpublishing the site | devsecops (D7b; Q15) |
| T14 | Alarm silent because the chosen sound can't be built: unknown id or missing recipe today, or a file that fails to fetch or decode if file sounds return (availability of the core function; devsecops wave-2 note) | - (availability, goal 2; no ASVS L1 requirement) | `startLoop` falls back to `manifest.defaults.soundId`, always a synth sound (3.6); failed loads not cached; title flash and notification run independently of audio. B16: one loop for every ringing timer, started on the first ring and never restarted by a join (`Alarm.update`), so a second ring can't cut the sound or fail to start it; stopping one of two ringing timers leaves the loop playing (B16c tests both) | frontend (F7b, B16c) |
| T15 | Alarm silent because audio stays locked: the unlock listeners go before a gesture that grants activation (touch `pointerdown`, Esc), or an update reload relocks audio while a timer is running or paused, or another tab's Reload reloads this one (F19 review, Medium and Low) | - (availability, goal 2; no ASVS L1 requirement) | Unlock listeners on `pointerup`, `click`, `keydown` (capture, `document`), kept until status is `ready` or `unsupported`, removed on unmount (3.6); update toast only while idle (2.1); `onNeedReload` reloads only the tab whose `update()` was called (3.10); title flash and notification still run while locked. B16: the update toast still waits until **no** timer is set, so a reload can never relock audio under any running timer | frontend (F19, F20, B16d) |
| T16 | Same-origin neighbours (Q2, GitHub Pages): another Pages site of the same account, or the account's user site at `/`, runs script on `https://<user>.github.io`. It can read and write `chronograph.*` in localStorage, edit the Workbox precache in Cache Storage (which this app's SW serves offline), unregister this app's SW, or register a root-scoped SW that answers a first navigation before ours installs | - (no L1 requirement covers origin sharing; integrity of the shipped code, as T10) | Stored data is already untrusted input (T2 guards). Chronograph never builds with base `/` on a shared origin, so its SW never takes over sibling sites (6.1, 1.9.1; D7 `check-base.sh`). The rest relies on every Pages site of the account being the owner's own code. Accepted for the project site (8.1). A custom domain (Q15) gives the app its own origin and removes the risk | devsecops (D7 base guard, D7b record); user (Q15) |
| T17 | Alarm silent on iPhone or iPad again after B25: the session isn't `playback` when the ring starts (a claim after the source starts, a release while the loop plays, a missed claim for a pending loop), or WebKit doesn't apply a category change with no gesture (3.13.1). Also: `playback` claimed while nothing plays, which pauses the user's other audio (the B25 bug) | - (availability, goal 2; no ASVS L1 requirement) | Claim before any create, resume or start it is for; claim and release strictly alternate; a pending loop claims; `unsupported` releases once (contract `AudioSessionPolicy`; B25a order and property tests). Both policies are built, and `while-armed` reproduces PR #36's in-gesture sequence. The shipped policy is chosen by the iPhone checklist (3.13.4, B25c), and the PR records the result. Title flash and notification still run on their own (T14). Never ship a `Permissions-Policy` that disables `microphone`, which turns `setType` into a silent no-op in WebKit (ADR 0010; none can be sent on GitHub Pages, 8.1) | frontend (B25a-B25c); devsecops (review: order tests and B25c evidence on the PR) |
| T18 | Sound check misleads: it claims a fault that isn't there, misses one it says it checks, or its text reaches the DOM unsafely | - (integrity of the UI; 5.3.3 for rendering) | Each detectable item comes from a local signal the app already uses (audio status, volume, permission, `navigator.audioSession`). Undetectable conditions are one hint that says it can't check and points to a preview, never a claim. User-agent sniffing only picks hint text; a wrong guess adds or drops a hint, never blocks a feature. B8's `altDigitsTaken` follows the same rule: a wrong guess adds or drops the plain Alt+digit alias, never the Alt+Shift+digit binding or the card buttons. Texts are fixed strings rendered as React text with no user input (T1). Live re-evaluation removes a line once fixed. No network, no storage (T11) | frontend (B24a-B24c) |
| T19 | Focus view (B9, 1.18.0) misused or misbehaving: Esc meant to leave fullscreen stops a running timer; the view hides the alarm or a warning; the keyboard is trapped in it; fullscreen used to imitate browser or OS UI | - (availability, goal 2; integrity of the UI; WCAG 2.1.2; no ASVS L1 requirement) | Esc in focus view only ever leaves, read at keydown from the store, with a 1 s grace after a fullscreen exit and no action on key repeat (3.14.3; B9a, B9b and B9f tests cover each event order). The time's-up alert is a top-layer modal over the view and the fullscreen document, and the sound check notice stays visible. Three ways out (Esc, Alt+Shift+F, a 44 px button) plus every browser exit. Fullscreen only from the user's own click or keydown (transient activation), only on Chronograph's own document, never Keyboard Lock, so the browser's exit hint and Esc always work. No storage, no new permission prompt, no CSP change. B16: with several timers Esc in focus view still only leaves; outside it Esc stops only the timer with focus (3.17.5) | frontend (B9a-B9g, B16h) |
| T20 | Screen kept awake (B26, 1.19.0): an unattended machine in focus view doesn't dim, sleep or auto-lock, so it stays unlocked showing the timer's name; a phone's battery drains; a lock outlives focus view (a missed release, or a pending request that fulfils after leaving) | - (availability and privacy of the device; no ASVS L1 requirement; 8.2.2 noted for the visible name) | Held only while focus view is on and the tab visible; the browser releases it on hide, minimise and unload; every way out of focus view releases it (B26b items 1 and 4, B26d item 1), and a request that fulfils after leaving is released at once (B26a item 5). Requested only from the user's own entry gesture or a wake while still on, never at boot (focus view never persists). No setting, no storage, no prompt; failures silent. The Alt+Shift+F shortcut text says the screen stays on (Q56, B26c). Manual check that the lock really holds and really ends (B26e) | frontend (B26a-B26e) |
| T21 | CI-only trust anchor (B29, 10.1): the per-run e2e CA, trusted in the runner's system store, could vouch for another host during the job, or its keys could reach an artifact, the log or the repository | - (integrity of the build pipeline; no ASVS L1 requirement) | CA restricted by `nameConstraints` to `DNS:localhost` and `IP:127.0.0.1`, `pathlen:0`, valid 1 day; its private key deleted as soon as the leaf is signed; all key and certificate files under `$RUNNER_TEMP/e2e-tls/` (outside the workspace, never in an upload path, never printed); ephemeral GitHub-hosted runner; job keeps `contents: read`, no secrets, `pull_request` and `workflow_dispatch` only; gitleaks still scans the tree. Only the non-blocking cross-browser job trusts it; ci.yml and pages.yml never do | devsecops (B29a) |
| T22 | Tab icon and badge (B6, 1.20.0): a widened CSP to draw icons; an icon file carrying script or an external reference; the icon or badge leaking the timer's name; a Badging API error breaking the page | 14.4.3, 8.2.2 (noted), 12.5.2 | No CSP change: static same-origin SVGs only (ADR 0011, Q62); B6a's test rejects `<script>`, event attributes, `href`, `url(`, `@import` and `<foreignObject>` in the nine files, and D2 scans `dist/**/*.svg`; icon and badge carry only eighths and minutes left (B6b item 1); the port feature-detects and swallows every throw and rejection (B6b item 4). B16: the icon and badge follow one timer (`leadTimer`) and still carry no label | frontend (B6a-B6d, B16g) |
| T23 | Several timers (B16, 2.0.0) misbehave: a key, click or another tab stops the wrong timer or all of them; a timer started in one tab is lost when another tab writes the list; a second ring is masked or silent; repeated starts flood the page; a planted list holds more timers than allowed | 11.1.3 (limits on business actions), 11.1.4 (no excessive calls), 5.1.3, 5.1.4; availability (goal 2) | Actions carry a never-reused UUID and an unknown id does nothing (B16b, B16d); Esc and Space act only on the focused timer with several, a stop moves focus out of every tile, and a 1 s grace after any drop in the timer count (another tab included) drops the next Esc (B16h, with positive controls); "Stop all" stops only the rows shown, Esc never acts as Stop all, and a held Esc's repeats stop nothing (B16f); a storage event only triggers a re-read, and every read re-adds any timer this tab started in the last 2 s (B16d); every change re-reads the key and applies one action, and the 2 s start guard re-adds a timer lost to a simultaneous write (ADR 0012; B16d two-controller tests); one deadline at the earliest end and one loop for all rings (B16c, B16d); at most 4 timers by `start`, by the guard and by the schema, and a repeat within 1 s is ignored (B16b, B16d, B16a fixtures); a card or preset chip start within 500 ms of the previous card or chip start is ignored, since the added tile shifts the layout under a double click's second click (`POINTER_START_REPEAT_MS`, `src/recents/pointerStartGuard.ts`; the command bar and keys aren't guarded), and its `age >= 0 && age < window` test means a clock set back never blocks a start (enforced by `.github/team/semgrep-clock-windows.yml`); every refusal is visible and spoken (B16i). No new input path: labels still come from `parseDuration`, presets and recents | frontend (B16a-B16k) |
| - | Externally hosted assets without SRI | 14.2.3 | N/A: no external assets (enforced by CSP `'self'`) | - |

**Content-Security-Policy** (production build only, injected by frontend as the first child of `<head>` through a small
`transformIndexHtml` plugin in `vite.config.ts`. Vite dev needs inline styles for HMR):

```
default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; upgrade-insecure-requests
```

Notes: React writes `style` through the CSSOM, which `style-src 'self'` allows. `build.assetsInlineLimit: 0` avoids
`data:` URLs. vite-plugin-pwa uses `injectRegister: false`. Trusted Types (`require-trusted-types-for 'script'`) is an
optional hardening for devsecops to trial (D2). E2E fails on any `securitypolicyviolation` event, in any page, frame
or popup, and on any report that couldn't reach the test (the CSP guard fixture, section 10).

**GitHub Pages (Q2, ADR 0005).** Pages can't send response headers, so this meta element is the only CSP. The string
above is unchanged. A meta CSP ignores `frame-ancestors`, `report-uri`/`report-to` and `sandbox` (Chrome logs an error
for each), so the policy must contain none of them; framing is handled by the frame guard (T8, 3.12). A meta CSP also
doesn't apply to a non-HTML file opened directly, so shipped SVGs must hold no script (D2 checks), and it doesn't cover
the SW script (Workbox-generated, same-origin imports only, T10). `'self'` is the whole origin `https://<user>.github.io`,
not the base path: CSP can't narrow it, which is part of T16.

**Referrer** (14.4.6): `index.html` carries `<meta name="referrer" content="no-referrer" />` directly after
`<meta charset="UTF-8" />`, static in dev and build. External links (Settings > Credits) also keep
`rel="noopener noreferrer"`.

### 8.1 Headers on GitHub Pages (ASVS 4.0.3 L1)

GitHub Pages serves HTTPS and enforces it when "Enforce HTTPS" is on (always available for `*.github.io`). It sends no
custom headers. What it does send is recorded by D7b in `docs/security/hosting.md`; the decisions below hold whatever it
sends.

| Control | ASVS | On GitHub Pages | Chronograph's answer | Status and rationale |
|---|---|---|---|---|
| Content-Security-Policy | 14.4.3 | No custom header | Build-time meta CSP (section 8), checked by F20 and D2 | **Met** by the meta element, within its limits (no `frame-ancestors`, reporting or `sandbox`) |
| Framing: `frame-ancestors`, `X-Frame-Options` | 14.4.7 | Neither can be sent; a meta element can't carry either | Frame guard (3.12, F20b; E2E in F21) | **Compensating control.** Residual: a frame with scripts disabled shows an empty page (nothing to click); a framed copy with scripts shows only the notice. **Accepted** |
| Strict-Transport-Security | 14.4.5 | Not configurable. HTTP gets a 301 to HTTPS with "Enforce HTTPS" on. D7b records whether an HSTS header is sent and whether `github.io` is preloaded | Enforce HTTPS (D7b checks `https_enforced`), CSP `upgrade-insecure-requests`; the installed app starts from the https `start_url` and runs from the SW cache | If no HSTS: **accepted risk**. Only a first visit typed without `https://` on a hostile network can be stripped. There are no credentials or server-side data, and after install the SW serves the app without the network |
| X-Content-Type-Options: nosniff | 14.4.4 | Not configurable; D7b records it | Every file is our own build output, typed by Pages from its extension (D7b checks each type); no user-uploaded content; scripts limited to `'self'` | If absent: **accepted risk**. Sniffing can only reinterpret files we wrote |
| Referrer-Policy | 14.4.6 | No header | `<meta name="referrer" content="no-referrer">`; external links `rel="noopener noreferrer"` | **Met** |
| Content-Type with charset | 14.4.1 | From the extension; HTML is `text/html; charset=utf-8` | `<meta charset="UTF-8">`; D7b checks each shipped type | **Met** (D7b verifies) |
| CORS `Access-Control-Allow-Origin` | 14.5.3 | Pages sends `*` on static files (D7b records it) | Public static files, no credentials, no server-side data | **Accepted**: other origins can read only what anyone can download |
| Permissions-Policy | (not in ASVS 4.0.3) | No header; there is no meta form | The only permission prompt is notifications, requested from an explicit toggle; the frame guard keeps the app out of frames. Since B9 (1.18.0) the app also uses the policy-controlled `fullscreen` feature, whose default allowlist `'self'` covers the top-level page; it prompts nothing, and if a future policy blocks it focus view runs without fullscreen (3.14.5). Since B26 (1.19.0) it also uses `screen-wake-lock` (default allowlist `'self'`, no prompt in Chrome, Firefox or Safari); if a policy blocks it, focus view runs without the lock (3.15.3) | **Accepted**, no requirement |
| TLS | 9.1.1 | GitHub-managed certificate on `*.github.io` | "Enforce HTTPS" on (D7b) | **Met** |
| Origin isolation | - (T16) | `<user>.github.io` is shared by all Pages sites of the account | Storage treated as untrusted (T2) | **Accepted** for the project site; removed by a custom domain (Q15) |

Upgrade path if a header becomes mandatory (for example a later ASVS level): a CDN in front of Pages that adds headers,
or another host. That is a cost and vendor decision for the user, not part of this design.

---

## 9. Asset sourcing

**Approved sources** (encoded in `assets.schema.json` `ThirdPartySourceUrl`):
- **Sounds**: synth recipes written in this repo only (`src/audio/synthRecipes.ts`, origin `original`, CC0-1.0; the 7
  are listed in 3.6). **User decision 2026-12-10**: no third-party sound files. The CC0 pack host that was planned blocks
  automated downloads, and the user chose synth-only over downloading packs by hand. So no sound host is approved and
  `src/assets/sounds/` stays empty. The schema keeps the `kind: "file"` sound type, dormant (contract 1.4.0): adding a
  file sound later needs a new user decision, a processing rule for audio here, and, if third-party, an approved host
  (a contract change). Since 1.5.0 (F6b review) the schema encodes "no sound host" directly: the `SoundOrigin` `$def`,
  in both `FileSound` and `SynthSound`, requires `origin: "original"` and forbids `sourceUrl`. Decision: tighten the
  schema rather than rely on rule 8 alone, so the contract states the user decision and a third-party sound fails at
  rule 1; rule 8 stays (it also bans `kind: "file"` in the shipped manifest, which the schema still allows for an
  original file).
- **Photos**: Wikimedia Commons files whose file page carries `{{cc-zero}}` or a public-domain template, and NASA-produced
  imagery from images.nasa.gov or nasa.gov. NASA: only items credited to NASA (not ESA, JAXA or third parties), no NASA
  insignia, no identifiable people. Unsplash and Pexels licences are **not** CC0 and aren't allowed.
- **Font**: Figtree via `@fontsource-variable/figtree` (OFL-1.1, allowed for fonts only; approved by the user 2026-12-10, Q3).
- **Icons**: original artwork drawn in this repo (SVG source plus PNG exports), CC0-1.0.

**Selection** (moss-green palette): 6-8 calm, low-detail photos with room for large digits. Candidate themes: moss and forest
floor, misty mountains, coastline, alpine lake, desert dunes, autumn leaves, Earth from orbit (NASA), night sky (NASA).
Final picks need the user's approval (Q4).

**Processing**: photos resized to 1920 px long edge, WebP quality about 75, metadata stripped, at most 500 kB, plus a
320 px thumbnail of at most 40 kB. Tool: `cwebp` if installed, otherwise `sharp` as a devDependency in `scripts/` (not
shipped). The exact steps go in each entry's `modifications`. Sounds need no processing: they are rendered at runtime
from code, and their ASSETS.md row says "Synthesised in code (src/audio/synthRecipes.ts)".

**Enforcement** (`tests/assets/assets.test.ts`, part of `npm run test:ci`):
1. `src/assets/manifest.json` validates against `contracts/assets.schema.json`. The test's own minimal 2020-12 checker
   fails closed: a schema keyword it doesn't implement is an error, not a pass. Property checks use `Object.hasOwn`.
   Since 1.3.0 (F6g) a separate test walks the **whole** schema, not just the paths the manifest reaches: every subschema
   under `properties`, `items`, `$defs`, `allOf`, `oneOf`, `anyOf`, `not`, `if`, `then` and `else` uses only
   allow-listed keywords, each with a value of the right type.
2. The files under `src/assets/sounds/`, `src/assets/backgrounds/**` and `public/icons/` are exactly the files the manifest references.
3. sha256 and byte size of each file match the entry.
4. `ASSETS.md` has a row for each entry with the same id, title, author, source URL (or "original") and licence, and no extra rows.
5. Every synth entry's `recipe` exists in `synthRecipes` (checked in the audio test).
6. `defaults.soundId` is a synth sound. `defaults.backgroundId` is `plain` or an existing background.
7. Every id is unique across sounds, backgrounds, fonts and icons (contract 1.2.0; JSON Schema can't express it).
8. The **shipped** manifest's sounds are all `kind: "synth"` with `origin: "original"` (contract 1.4.0, user decision
   2026-12-10). This rule applies to `src/assets/manifest.json` only: the fixtures keep file sounds so rules 2 and 3
   stay tested for the dormant file type. Since 1.5.0 those fixture file sounds are `origin: "original"` with no
   `sourceUrl` (F6h), because the schema (`SoundOrigin`) no longer accepts a third-party sound anywhere.

---

## 10. Testing strategy

| Layer | Tool | Scope |
|---|---|---|
| Unit (pure) | Vitest | parseDuration table, reducer transition table (every cell), recents merge, settings repair, shortcut table, theme resolve, contrast |
| Unit (injected) | Vitest + fakes (`src/test/fakes/`: FakeClock, ManualScheduler, FakeVisibility, MemoryBackend, FakeAudioContext, FakeOfflineContext, FakeNotification) | controller scheduling, wake, restore, cross-tab; storage failures; audio lock, loop and preview; notifier fallback |
| Component | RTL + user-event, jsdom (`<dialog>` shim in `src/test/setup.ts` if jsdom lacks `showModal`) | each component in each state from section 2.2; keyboard paths; focus management |
| Contract | Vitest + Ajv | storage fixtures against schema and guards; manifest against asset schema |
| E2E | Playwright `desktop` and `phone` projects against `vite preview` at the base (`http://localhost:4173/chronograph/`, 6.1; specs use `page.goto('./')`); `page.clock` for time; `@axe-core/playwright` in each state (empty, running, paused, ringing, settings open, recents sheet open, dark theme) | smoke: type `tea 4m`, Enter, fast-forward, alert shows, Stop, card appears first; Alt+1 restarts (desktop); reload mid-run restores; offline: wait for SW, the registration's `scope` equals the base URL, `context.setOffline(true)`, reload, app and background load and a sound preview plays (synth, no fetch); framed (3.12, see "Framed spec" below): a same-origin host page whose only content is an `<iframe>` of the base URL shows `framed-notice` in the frame, no command bar and no service worker, with a secure-context positive control; zero `securitypolicyviolation` events, checked by the CSP guard fixture below |

**E2E fixtures (F21; devsecops F21 review, 2026-12-11).** `e2e/fixtures.ts` exports `test` (Playwright's `test`
extended with an automatic `csp` fixture) and `expect`. Every `e2e/**/*.spec.ts` imports `test` from `./fixtures`,
never from `@playwright/test` (type-only imports from `@playwright/test` are fine). An ESLint `no-restricted-imports`
block for `e2e/**/*.spec.ts` (`paths: [{ name: '@playwright/test', importNames: ['test'], message }]`; `import type { Page }` names no `test`, so
it stays allowed) enforces this; `e2e/fixtures.ts` is outside that glob. `e2e/**` is already excluded from the
two existing `no-restricted-imports` blocks, so the new block overrides neither. `e2e/shell.spec.ts` (from F20) moves
to the fixture.

**CSP guard** (the `csp` auto fixture, section 8): `context.exposeBinding('__reportCsp', …)` and
`context.addInitScript(…)`, both on the **context**, so every page, frame and popup gets them before any page script.
The init script keeps its own reference to `window.__reportCsp` and calls
`window.addEventListener('securitypolicyviolation', handler, true)` on **`window` in the capture phase**: it registers
first, so a page listener that calls `stopImmediatePropagation()` can't hide a later violation. If the binding is
missing when an event arrives, the event is kept as a miss (for example `window.__cspMisses`) and never dropped; at
teardown the fixture collects misses from every frame of every page and fails the test on any violation or miss.

**Framed spec** (`e2e/framed.spec.ts`). The framer is a same-origin page, which is also the realistic GitHub Pages
threat (a sibling project on the same `github.io` origin). Not `page.setContent`: that leaves the top page an opaque
`about:blank`, so the framed app is not a secure context, `navigator.serviceWorker` is undefined, and the no-SW
assertions pass even with the guard removed.
- Host page: `` page.route(`${baseURL}__host.html`, …) `` fulfils `text/html` whose only content is
  `<iframe title="framed" src="${baseURL}">`; the test then calls `` page.goto(`${baseURL}__host.html`) ``. No script
  and no CSP on the host page; it never reaches `vite preview`.
- Positive control, inside the frame before the SW assertions: `isSecureContext === true` and
  `'serviceWorker' in navigator`. Without these the no-SW assertions prove nothing.
- Then: `framed-notice` visible with its heading, text and link (`href` equal to `baseURL`, `target="_blank"`,
  `rel="noopener noreferrer"`); no "New timer" form and no textbox; after the frame reaches network idle, no context
  `request` for `sw.js` or workbox and `context.serviceWorkers()` is empty.
- Sandbox variant, kept: the same host route with `<iframe sandbox="allow-scripts" …>`, plus a route that adds
  `Access-Control-Allow-Origin: *` to the app's responses (what GitHub Pages sends; without it the opaque-origin frame
  can't load its module scripts and stays blank, which fails safe). It proves only that the notice and link render: a
  sandboxed opaque-origin document can never register a service worker, so its SW assertions are not evidence for the
  guard and it carries no secure-context control. Playwright tries the most recently registered route first, so
  register the host route after the ACAO route (or have the ACAO handler `route.fallback()` for `__host.html`);
  otherwise `vite preview` answers `__host.html` with the app's `index.html`.

**Manual, real device (1.14.0, B25).** CI can't exercise `navigator.audioSession` (only Safari on iOS and iPadOS has
an audio session the switch mutes). The iPhone checklist in 3.13.4 is the evidence for T17, and its results go in the
PR description (task B25c).

**Manual, real browser (1.15.0, B8).** Playwright's key presses go straight to the page, so CI can't show whether a
browser or desktop takes a key first. The checklist in 2.3.1 is the evidence for the B8 binding, and its results go in
the PR description (task B8f). E2E pins a desktop user agent for every Alt-key test, because CI runs on Linux and its
headless user agent has `Linux` in it.

**Browsers (2026-12-20).** Since PR #122 the Firefox and WebKit e2e jobs are required checks beside `desktop` and
`phone`. B16's e2e rows must pass in all four projects. The only skips they may add are the existing kind: keyboard-only
tests skip `phone`. A WebKit- or Firefox-only failure in a B16 spec goes back to the architect, never into a new skip.

Coverage: 100% statements, branches, functions and lines over `src/**/*.{ts,tsx}`. Exclusions, each with a reason in the
Vitest config: `src/**/*.d.ts` (type-only), `src/platform/types.ts` (type-only), `src/test/**` (test helpers). Generated
`dev-dist/` and `dist/` sit outside `src` anyway.

### 10.1 WebKit offline over HTTPS (B29; no contract, storage or CSP change)

**Problem.** WebKit skips three offline tests: `e2e/offline.spec.ts`, the "works offline" test in
`e2e/background-rotation.spec.ts`, and all of `e2e/toast-placement.spec.ts`. The shipped CSP has
`upgrade-insecure-requests` (8). Chromium and Firefox treat `http://localhost` as potentially trustworthy and exempt it;
WebKit doesn't, so every subresource of the `vite preview` server is requested as `https://localhost:4173`. The
`localhostUpgrade` fixture answers those from the http server (adding `access-control-allow-origin: *`), but Playwright
can't route service-worker script fetches, so `sw.js` fails its TLS handshake and the worker never installs. Safari's
engine has never been shown to install the SW, precache and reload offline.

**Goals.** WebKit runs the unchanged offline specs against the shipped build with the shipped CSP, in CI only (the
user's rule: Firefox and WebKit are never installed on a developer machine), with no new runtime network call.
**Non-goals.** No CSP change; no change to the required checks (Q58); no live-site browser check (Q59); no phone-sized
WebKit project (Q61); real Safari and iOS stay covered by the manual checklists (3.13.4, 3.14.6, 3.15.4).

**Options.**

| Option | Tests the shipped CSP? | CI cost and flakiness | Who edits what | Network |
|---|---|---|---|---|
| **(a) HTTPS preview on localhost, per-run CA trusted in the runner's system store** (chosen) | **Yes.** The same `npm run build` output with the CSP meta verbatim; over https `upgrade-insecure-requests` is a no-op, as on the live site. It also deletes the `localhostUpgrade` shim, so every WebKit spec, not just these three, sees unmodified responses. Differs from production only in the host (`vite preview`, not Pages headers and CDN, which D7b checks) | About +40 s on the non-blocking job: a second `playwright test` invocation (and build), the CA, a 5 s trust probe, three un-skipped tests. SW timing as on Chromium and Firefox, with the 2 CI retries. **Risk:** whether Playwright's Linux WebKit reads the system trust store is unverified (Playwright issue #28967 covers only Chromium and Firefox, which don't); B29a's probe settles it before any spec relies on it | devsecops: workflow, CA script, probe (B29a). ux-frontend: `config/`, `vite.config.ts` preview options, `playwright.config.ts`, `e2e/` (B29b, B29c) | No app change. CI contacts no new host (openssl and the browsers are already there) |
| (a′) As (a), but `ignoreHTTPSErrors: true` on the WebKit project instead of a trusted CA | Same CSP fidelity; the certificate chain isn't validated, which for a localhost server loses nothing that matters | No sudo or trust step. Unknown whether WebKit registers a SW from an origin with a certificate error (Chromium refuses); only the e2e run would show it | As (a) | As (a) |
| (b) Post-deploy WebKit offline check of the live https site in `pages.yml` | **Yes, and the host too**: live bytes, Pages, CDN | About +2 min per push to main (checkout, `npm ci`, WebKit with system deps). Flaky in the 10 minutes after a deploy (6.2: an edge can serve the old `index.html`). Runs after the deploy, so it reports and never gates a PR. Needs a new job with `contents: read`, since `verify` deliberately has no checkout and `permissions: {}` | devsecops: `pages.yml`. ux-frontend: a live-URL mode in `playwright.config.ts` (no webServer) | No app change; CI requests the live site (CI only) |
| (c) Test-only build without `upgrade-insecure-requests` | **No**: it tests a policy no user gets, so a CSP-related SW failure can't show; it adds a policy switch to the shipping build config (D2's exact-string check would stop it shipping) | Cheapest: one variable | ux-frontend: `vite.config.ts`; devsecops: workflow variable | None |
| Rejected: `127.0.0.1` or another hostname over http | WebKit upgrades any `http:` subresource under this directive, so nothing changes | - | - | - |
| Rejected: a macOS runner | Same upgrade on http localhost; about 10× the runner minutes | - | - | - |

**Decision (Q57): (a).** It is the only option that tests the shipped CSP on every PR before merge, it removes a shim
that rewrote responses, and it can't touch the shipped bytes. (a′) is the fallback if B29a's probe shows WebKit ignores
the system store (Q60). (b) stays a possible later monitor (Q59). No ADR: three CI files and a config branch, reverted
by reverting them.

**Design.**
- **One pair of variables, two readers (ux-frontend, B29b).** `config/e2eTls.ts` exports `resolveE2eTls(env)`, next to
  `resolveBase`: `CHRONOGRAPH_E2E_TLS_CERT` and `CHRONOGRAPH_E2E_TLS_KEY` both unset or empty give `null`; both absolute
  paths give `{ certFile, keyFile }`; anything else throws, naming the variables and not their values (fail closed).
  `vite.config.ts` sets `preview.https` from those files only when it isn't `null`; preview options never reach
  `vite build`, so `dist/` is byte-identical either way (B29b checks). `playwright.config.ts`: with TLS, `baseURL` and
  `webServer.url` are `https://localhost:4173${base}` and `desktop-webkit` is the only project; without TLS, http as
  today and the projects `desktop`, `desktop-firefox` and `phone`. So WebKit can't run over http, and Chromium and
  Firefox never meet the e2e CA: asking for the wrong project fails with "project not found". One server per
  invocation, because Playwright starts an array of webServers in parallel and two builds would race on `dist/`.
  ci.yml sets no TLS variable and doesn't change.
- **CA (devsecops, `.github/scripts/e2e-tls.sh`, B29a; T21).** Per run, in `$RUNNER_TEMP/e2e-tls/`, openssl only: a CA
  with `basicConstraints=critical,CA:TRUE,pathlen:0`, `keyUsage=critical,keyCertSign`,
  `nameConstraints=critical,permitted;DNS:localhost,permitted;IP:127.0.0.1/255.255.255.255`, valid 1 day; a leaf for
  `DNS:localhost` and `IP:127.0.0.1` with `extendedKeyUsage=serverAuth`, valid 1 day, signed by it; key files mode 600;
  the CA key deleted once the leaf is signed; the CA certificate copied to `/usr/local/share/ca-certificates/` and
  `sudo update-ca-certificates` run. Also a self-signed `untrusted` localhost leaf for the probe's negative control.
- **Probe (devsecops, `.github/scripts/webkit-tls-probe.mjs`, B29a).** Two Node `https` servers listening on `localhost`, one with
  the trusted leaf and one with the untrusted leaf; Playwright's `webkit` from `node_modules` opens each by
  `https://localhost:<port>/`. Trusted: the page loads, `isSecureContext` is true and `'serviceWorker' in navigator`
  (the preconditions for the SW). Untrusted: navigation fails (proof the probe can fail). One fixed `ok`/`FAIL` line
  each; exit 1 on any failure. It runs before the WebKit e2e every time, so a Playwright upgrade that changes trust
  fails there by name instead of as a service-worker timeout.
- **Workflow (devsecops, B29a).** `e2e-cross-browser.yml`: the Firefox step as today with `--project=desktop-firefox`;
  then, each with `if: ${{ !cancelled() }}` so a Firefox failure doesn't hide WebKit, "Make the e2e CA", "Probe WebKit
  trust" and "E2E WebKit over https" (`--project=desktop-webkit`, `env` `CHRONOGRAPH_E2E_TLS_CERT`,
  `CHRONOGRAPH_E2E_TLS_KEY` and `NODE_EXTRA_CA_CERTS`, so the webServer readiness check validates the chain too). Each
  invocation writes its own report and results folders, and the upload lists both. The job stays non-blocking,
  `pull_request` and `workflow_dispatch` only, `contents: read`, no new action (Q58). Since 2026-12-20 it is two jobs,
  "E2E Firefox" and "E2E WebKit", and both are required checks.
- **Specs (ux-frontend, B29c).** `localhostUpgrade` is deleted from `e2e/fixtures.ts` and the WebKit skips from the three
  files; no assertion changes. A WebKit-only failure afterwards is either a defect in Safari's engine (reported as a new
  backlog item, the test stays) or a harness limit (for example `response.fromServiceWorker()`, which
  `background-rotation.spec.ts` asserts): back to the architect. Never a new skip or a WebKit-only weaker assertion.

```mermaid
flowchart LR
  ff["Firefox step: http://localhost:4173, no TLS variables"]
  ca["e2e-tls.sh: CA (1 day, localhost only), leaf, system trust store, CA key deleted"]
  probe["webkit-tls-probe.mjs: trusted loads in a secure context; untrusted refused"]
  wk["WebKit step: TLS variables, project desktop-webkit only"]
  prev[("vite preview over TLS: dist/ from npm run build, CSP meta unchanged")]
  ff -.->|"if: !cancelled()"| ca
  ca --> probe --> wk --> prev
```

---

## 11. Plan

Every task leaves `npm run lint && npm run typecheck && npm run test:ci` green (100% coverage). The **Check** column is
the task-specific proof. **Wave** = earliest wave it can start in. Tasks in the same wave with satisfied dependencies can run in parallel (marked ∥).

### Frontend tasks

| ID | Wave | Task: one output | Check | Files | Depends |
|---|---|---|---|---|---|
| F0 | 0 | **Scaffold**: buildable shell with scripts `dev`, `build`, `preview`, `lint`, `typecheck`, `test`, `test:ci`, `e2e`, `format`; strict TS; Vitest jsdom with 100% thresholds and listed exclusions; ESLint flat config incl. the security rules from T1/T7; Prettier; Playwright `desktop` + `phone` projects | `npm ci && npm run lint && npm run typecheck && npm run test:ci && npm run build && npx playwright test --list` | `package.json`, `package-lock.json`, `.nvmrc`, `tsconfig*.json`, `vite.config.ts`, `vitest.config.ts`, `eslint.config.js`, `.prettierrc.json`, `.prettierignore`, `index.html`, `src/main.tsx`, `src/app/App.tsx`, `src/app/App.test.tsx`, `src/test/setup.ts`, `src/vite-env.d.ts`, `playwright.config.ts` | - |
| F1 ∥ | 1 | `parseDuration`, `formatDuration`, `formatClock`, `normaliseLabel` | `npx vitest run src/domain/duration.test.ts` (every row of the 3.1 table + ReDoS timing) | `src/domain/duration.ts`, `src/domain/duration.test.ts` | F0 |
| F2 ∥ | 1 | `timerReducer`, `remainingMs`, `progress`, `restoreTimer` | `npx vitest run src/domain/timerMachine.test.ts` (every cell of the 3.2 table) | `src/domain/timerMachine.ts`, `src/domain/timerMachine.test.ts` | F0 |
| F3 ∥ | 1 | Platform types + test fakes + `createAppStorage` (probe, size cap, parse, version gate, migrations loop, write failure to memory, storage events) | `npx vitest run src/storage/appStorage.test.ts` | `src/platform/types.ts`, `src/test/fakes/*.ts`, `src/storage/appStorage.ts`, `src/storage/appStorage.test.ts` | F0 |
| F6a ∥ | 1 | Asset manifest module + enforcement test (rules 1-4, 6 of section 9) against good and bad fixtures. On the real manifest it validates each entry against its `$defs` schema and checks files, hashes and ASSETS.md rows. The whole-document check including counts comes in F6e | `npx vitest run tests/assets` | `src/assets/assets.ts`, `src/assets/assets.test.ts`, `src/assets/manifest.json` (initially synth entries only), `ASSETS.md`, `tests/assets/assets.test.ts`, `tests/assets/fixtures/**` | F0 |
| F8 ∥ | 1 | `createNotifier` + `createTitleFlasher` | `npx vitest run src/alerts/notifier.test.ts src/alerts/titleFlasher.test.ts` | `src/alerts/notifier.ts`, `src/alerts/titleFlasher.ts`, tests | F0 |
| F10 ∥ | 1 | Theme tokens (light/dark/system/reduced motion), `resolveTheme`, `applyTheme`, `initTheme`, `useTheme`, token-usage and contrast tests | `npx vitest run src/theme tests/theme` | `src/theme/tokens.css`, `src/theme/theme.ts`, `src/theme/initTheme.ts`, `src/theme/useTheme.ts`, tests, `tests/theme/tokens-usage.test.ts`, `tests/theme/contrast.test.ts` | F0 |
| F11 ∥ | 1 | `resolveShortcut` (pure, table 2.3) | `npx vitest run src/input/shortcuts.test.ts` | `src/input/shortcuts.ts`, `src/input/shortcuts.test.ts` | F0 |
| F0b ∥ | 2 | Lint follow-up (1.2.0, T1/T12): ban `setHTMLUnsafe`, `parseHTMLUnsafe`, `setAttribute('srcdoc' \| 'on*')`; security rules and the `src/test/**` import ban apply to `.js`/`.jsx` as well as `.ts`/`.tsx` | `npx vitest run tests/lint` (ESLint Node API `lintText` on inline snippets: each banned sink and a `.js`/`.jsx` test import reports the expected rule; a clean snippet reports nothing) | `eslint.config.js`, `tests/lint/security-rules.test.ts` | F0 |
| F1b ∥ | 2 | Duration follow-up (1.2.0): `MAX_INPUT_CODE_UNITS` pre-check, `normaliseLabel` `\p{Cf}` rule, `toDisplayLabel`, NaN/Infinity/negative clamps in both formatters | `npx vitest run src/domain/duration.test.ts` (new 3.1 rows, boundary rows, ReDoS cases, idempotence) | `src/domain/duration.ts`, `src/domain/duration.test.ts` | F1 |
| F8b | 2 | Alerts follow-up (1.2.0): `notifier.show` and `titleFlasher.start` use `toDisplayLabel` | `npx vitest run src/alerts` (a U+202E label and a 200-character label are stripped and capped in the notification and the title) | `src/alerts/notifier.ts`, `src/alerts/titleFlasher.ts`, tests | F1b |
| F10b ∥ | 2 | Theme follow-up (1.2.0): `initTheme` ignores stored strings over 65 536 chars; contrast test adds the danger pairs (section 7) | `npx vitest run src/theme/initTheme.test.ts tests/theme/contrast.test.ts` | `src/theme/initTheme.ts`, `src/theme/initTheme.test.ts`, `tests/theme/contrast.test.ts` | F10 |
| F6f ∥ | 2 | Asset checker follow-up (1.2.0): fails closed on unknown schema keywords, `Object.hasOwn` instead of `in`, rule 7 (unique ids) | `npx vitest run tests/assets` (bad fixtures: a schema with an unknown keyword, a manifest with a duplicate id, an inherited-property object) | `tests/assets/assets.test.ts`, `tests/assets/fixtures/**` | F6a |
| F3b | 2 | Storage keys: `settingsKey`, `recentsKey`, `activeKey` guards (labels must equal `normaliseLabel(label)`) + storage contract conformance test incl. `invalid-guard-only/` and `__proto__`/`constructor` fixtures; `appStorage` to 1.2.0: generic `remove`, `forceRemove`, lazy version gate, encode errors dropped, listener isolation, last-known values on the switch to memory | `npx vitest run tests/contract/storage.contract.test.ts src/storage/keys.test.ts src/storage/appStorage.test.ts` (every row of the 3.11 table) | `src/storage/keys.ts`, `src/storage/keys.test.ts`, `src/storage/appStorage.ts`, `src/storage/appStorage.test.ts`, `tests/contract/storage.contract.test.ts`, `tests/contract/fixtures/storage/**` | F1b, F2, F3 |
| F4 ∥ | 3 | `addRecent`/`removeRecent`/`recentKey` + `createRecentsStore` | `npx vitest run src/domain/recents.test.ts src/recents` | `src/domain/recents.ts`, `src/recents/recentsStore.ts`, tests | F3b |
| F5 ∥ | 3 | `createSettingsStore` + `DEFAULT_SETTINGS` (repair, clamp) | `npx vitest run src/settings` | `src/settings/settingsStore.ts`, test | F3b, F6a |
| F9 ∥ | 3 | `createTimerController` (deadline, display tick, wake, persist, restore, cross-tab, ring callbacks) | `npx vitest run src/timer/timerController.test.ts` | `src/timer/timerController.ts`, test | F2, F3b |
| F7 ∥ | 2 | `synthRecipes` (4 recipes) + `createAudioService` (unlock, decode, render, loop buffer, preview, volume, pending loop) | `npx vitest run src/audio` (includes "every synth manifest entry has a recipe") | `src/audio/audioService.ts`, `src/audio/synth.ts`, `src/audio/synthRecipes.ts`, tests | F3, F6a |
| F6b | 2 | **Add 3 synth recipes + manifest entries + ASSETS.md rows (origin original)**, contract 1.4.0: recipes `arpeggio`, `wood-block`, `marimba` as specified in 3.6 (existing `tone()` only, no `synth.ts` change); manifest entries `kind: "synth"`, `recipe` = id, `loopGapMs` 700 / 600 / 1000, author "Chronograph contributors", CC0-1.0, giving 7 synth sounds; one ASSETS.md row each (source `original`, modifications "Synthesised in code (src/audio/synthRecipes.ts)"). Also: rule 8 of section 9 (shipped sounds synth only) as a function plus a test on the real manifest; asset fixtures and the inline test manifest move their file sounds' `sourceUrl` off the removed host to `https://commons.wikimedia.org/wiki/File:<id>.ogg` (author "Example Recordist"), so the good fixture still validates and rules 2-3 stay tested for file sounds | `npx vitest run src/audio src/assets tests/assets && ! grep -rqiE 'kenney' src tests ASSETS.md`. The tests prove: `synthRecipes` keys equal exactly the 7 ids of 3.6; each new recipe renders at least one oscillator and every oscillator stops after it starts and within `durationMs`; every synth manifest entry has a recipe; the real manifest has 7 sounds, all synth and original, with the `loopGapMs` above; ASSETS.md matches the manifest (rule 4); the good fixture passes; new bad fixture `manifest-sound-host-removed.json` (a file sound with `sourceUrl` `https://freesound.org/s/1/`) fails on the `sourceUrl` pattern; the rule-8 function given the good fixture (which has file sounds) reports both file ids | `src/audio/synthRecipes.ts`, `src/audio/synth.test.ts` (holds the recipe tests), `src/assets/manifest.json`, `ASSETS.md`, `src/assets/assets.test.ts` (inline manifest URL), `tests/assets/assets.test.ts` (rule 8, updated wrong-source expectation, new bad case), `tests/assets/fixtures/good/manifest.json`, `tests/assets/fixtures/good/ASSETS.md`, `tests/assets/fixtures/bad/*` (host replaced in the copies, new `manifest-sound-host-removed.json`) | F6a, F7 |
| F6c | 2 | Source 6-8 approved photos (after Q4) + thumbnails; manifest + ASSETS.md | `npx vitest run tests/assets` | `src/assets/backgrounds/*.webp`, `src/assets/backgrounds/thumbs/*.webp`, `src/assets/manifest.json`, `ASSETS.md` | F6b, Q4 |
| F6d | 2 | App icons (original SVG + 192/512/maskable PNG + favicon) and font entry | `npx vitest run tests/assets` | `public/icons/*`, `src/assets/manifest.json`, `ASSETS.md` | F6a (run before F6b or after F6c: shares manifest.json and ASSETS.md) |
| F6e | 3 | Asset completeness: full-manifest schema validation incl. counts (7 sounds, all synth, within the schema's 6-8; 6-8 backgrounds; at least 3 icons) and `src/assets/sounds/` absent or empty | `npx vitest run tests/assets/complete.test.ts` | `tests/assets/complete.test.ts` | F6b, F6c, F6d |
| F12 | 4 | `createAlarm` + composition root `createBrowserServices`, `AppServicesProvider`, `useServices`, `useTimer`, `useTimerActions`, `useRecents`, `useSettings`, `usePwaStatus`, `useOnlineStatus`, `useGlobalShortcuts`, LiveAnnouncer | `npx vitest run src/app src/alerts/alarm.test.ts src/pwa src/input` | `src/alerts/alarm.ts`, `src/app/services.tsx`, `src/app/createBrowserServices.ts`, `src/timer/useTimer.ts`, `src/recents/useRecents.ts`, `src/settings/useSettings.ts`, `src/pwa/*.ts`, `src/input/useGlobalShortcuts.ts`, `src/components/LiveAnnouncer/*`, tests | F4, F5, F7, F8, F9, F10, F11 |
| F13 ∥ | 5 | `Background` + `TopBar` + `StatusChips` (offline, not saving) | `npx vitest run src/components/Background src/components/TopBar` | `src/components/Background/*`, `src/components/TopBar/*` | F12 |
| F14 ∥ | 5 | `CountdownBlock` + `ProgressBar` + `MissedNote` (idle, running, paused, missed) + document title while running/paused | `npx vitest run src/components/CountdownBlock` | `src/components/CountdownBlock/*` | F12 |
| F15 ∥ | 5 | `CommandBar` + `ParsePreview` (all preview messages, Enter ok/invalid, Esc clears, focus move) | `npx vitest run src/components/CommandBar` | `src/components/CommandBar/*` | F1, F12 |
| F16 ∥ | 5 | `RecentsArea` + `RecentsGrid` + `RecentsSheet` + `PresetChips` (empty, list, delete focus, phone sheet) | `npx vitest run src/components/Recents` | `src/components/Recents/*` | F12 |
| F17 ∥ | 5 | `SettingsDialog` (sound + preview, volume, notifications switch incl. denied, background picker, theme, credits; responsive panel/sheet) | `npx vitest run src/components/SettingsDialog` | `src/components/SettingsDialog/*` | F12, F6e |
| F18 ∥ | 5 | `TimesUpAlert` (Stop, +1 min, Esc, restored "Ended at" (replaced by `lateRing` in F18b, 1.7.0), audio-locked hint) | `npx vitest run src/components/TimesUpAlert` | `src/components/TimesUpAlert/*` | F12 |
| F19 | 6 | `App` assembly: layout grid for desktop/tablet/phone, `initTheme` called in `main.tsx` before `createRoot`, shortcuts wired, audio unlock listeners **per 3.6 (1.8.0)**, `Toasts` (update toast **only while idle**, 2.1, 1.8.0), `ErrorBoundary` with Reset saved data; `App`, `Toasts`, `ErrorBoundary` props as in `modules.md` 1.8.0 | `npx vitest run src/app src/components/Toasts src/components/ErrorBoundary` (including the 1.8.0 cases listed under "Follow-ups from the F19 review") | `src/app/App.tsx`, `src/app/App.module.css`, `src/components/Toasts/*`, `src/components/ErrorBoundary/*`, `src/main.tsx`, tests | F13-F18, F9c, F18b |
| F20 | 7 | PWA + CSP: vite-plugin-pwa config (ADR 0004: `strategies: 'generateSW'`, **`registerType: 'prompt'`**, `injectRegister: false`), web app manifest, update/offline toasts wired: **`main.tsx` replaces F19's inert `usePwa` with `usePwaStatus`** (App takes `usePwa: () => PwaStatus`, contract 1.8.0), **`usePwaStatus` reloads only the calling tab** (3.10: `onNeedReload` + `update()` rule), build-time CSP meta plugin (section 8), `sourcemap: false`, `assetsInlineLimit: 0`. **GitHub Pages (Q2, ADR 0005): rules P1-P7 under "F20 on GitHub Pages" below** (base from `config/base.ts`, manifest `id`/`start_url`/`scope`, relative icons, SW scope, unchanged CSP, referrer meta, E2E base) | The command block under "F20 on GitHub Pages" below (it contains the original checks). `src/pwa` tests (mocked `useRegisterSW` that records its options): `onNeedReload` before `update()` does not reload; `update()` then `onNeedReload` reloads once; `onNeedReload` first, then `update()` reloads directly without calling `updateServiceWorker`; `update()` alone calls `updateServiceWorker` once and does not reload. `tests/config/base.test.ts` as listed under P1 | `vite.config.ts`, `index.html`, `src/main.tsx`, `src/pwa/usePwaStatus.ts`, `src/pwa/pwa.test.ts`, `config/base.ts`, `tests/config/base.test.ts`, `tsconfig.node.json`, `playwright.config.ts`, `e2e/shell.spec.ts` | F19, F6e |
| F20b | 7 | **Frame guard** (T8, ASVS 14.4.7; design 3.12, 8.1; contract 1.9.0). `isFramed(win)` in `src/app/frameGuard.ts`; `FramedNotice` component; `main.tsx` renders only `FramedNotice` when framed, after `initTheme` and before `createBrowserServices` (`modules.md` composition, 1.9.0) | `npx vitest run src/app/frameGuard.test.ts src/components/FramedNotice tests/theme && grep -q "isFramed(window)" src/main.tsx`. `isFramed`: false when `top === self`; true when `top` is another object; true when `top` is null; true when the `top` getter throws. `FramedNotice`: renders `<main data-testid="framed-notice">`, an `h1` "Chronograph", the text of 3.12, and a link named "Open Chronograph" whose `href` is the prop, with `target="_blank"` and `rel="noopener noreferrer"`; axe finds no violations; the tokens-usage test passes on its CSS. 100% coverage holds | `src/app/frameGuard.ts`, `src/app/frameGuard.test.ts`, `src/components/FramedNotice/FramedNotice.tsx`, `src/components/FramedNotice/FramedNotice.module.css`, `src/components/FramedNotice/FramedNotice.test.tsx`, `src/main.tsx` | F20 |
| F21 | 8 | E2E suite (section 10) on `desktop` and `phone` with axe in each state, at the base URL (6.1): every spec navigates with `page.goto('./')`; the offline spec asserts the SW registration `scope` equals `baseURL`. **Fixtures and CSP guard** (section 10, "E2E fixtures"; devsecops F21 review 2026-12-11): every spec, `shell.spec.ts` included, imports `test` from `e2e/fixtures.ts`, enforced by an ESLint `no-restricted-imports` block on `e2e/**/*.spec.ts`; the auto `csp` fixture uses `context.exposeBinding` + `context.addInitScript` (popups and frames covered), listens on `window` in the capture phase, and fails on any violation or on a report the binding didn't receive. **Framed spec** (section 10, "Framed spec"): the host page is served same-origin with `` page.route(`${baseURL}__host.html`) `` (not `page.setContent`); inside the frame `isSecureContext === true` and `'serviceWorker' in navigator` (positive control), then `framed-notice` and no command bar, no `sw.js`/workbox request and no worker; the `sandbox="allow-scripts"` + ACAO `*` variant stays and proves only that the notice renders | `npm run build && npx playwright test && npx vitest run tests/lint && ! grep -rn "goto('/')" e2e && ! grep -n "setContent" e2e/framed.spec.ts && grep -q "__host.html" e2e/framed.spec.ts && grep -q "isSecureContext" e2e/framed.spec.ts`. The `tests/lint` cases (ESLint `lintText` with `filePath` `e2e/x.spec.ts`): `import { test } from '@playwright/test'` and `import { test as base } from '@playwright/test'` report `no-restricted-imports`; `import { test } from './fixtures'` and `import type { Page } from '@playwright/test'` report nothing; the same `test` import with `filePath` `e2e/fixtures.ts` reports nothing. `npm run lint` covers every spec | `e2e/*.spec.ts` (incl. `e2e/shell.spec.ts`), `e2e/fixtures.ts`, `playwright.config.ts`, `eslint.config.js` (one `e2e/**/*.spec.ts` block), `tests/lint/security-rules.test.ts` | F20, F20b |

Follow-ups from wave 1 (contract 1.1.0), part of the named task's scope and check:
- **F3b** switches `src/storage/appStorage.ts` to the generic `remove<T>(key: PersistedKey<T>)` (the F3 build still has
  `PersistedKey<unknown>`), and its tests cover the 3.11 table. F3b's files gain `src/storage/appStorage.ts` and its test.
- **F12** repoints the local, structurally identical type copies that wave-1 builders declared until the owners merged:
  `ThemeSetting` (owner `src/settings/settingsStore.ts`, F5; copy in `src/theme/theme.ts`) and `Scheduler` (owner
  `src/platform/types.ts`, F3; copy in `src/alerts/titleFlasher.ts`). Check: `grep` finds no other declaration of either
  type, and `npm run typecheck` passes.
- **F19** wires `initTheme` into `src/main.tsx` before `createRoot` (3.8). Check: a test that the root has `data-theme`
  before the first render.
- **F10** splits `--color-border` / `--color-divider` (section 7) and the contrast test checks border and focus on bg and surface.
  (Found not landed on 2026-12-11: focus is checked, border and divider are not. Moved to **F10c**, contract 1.6.0.)
- The `eslint.config.js` `ignores` entry for the lint-canary fixture belongs to **D1** (devsecops), not to a frontend task.

Follow-ups from the wave-1 reviews (contract 1.2.0). Wave 2 gets F0b, F1b, F8b, F10b, F6f and the wider F3b (rows
above). Later tasks carry the rest in their own scope and check:
- **F12**: the `StorageEventSource` adapter in `createBrowserServices` ignores events whose `storageArea` isn't
  `localStorage` and delivers nothing if `window.localStorage` throws. Check: a test with a `sessionStorage` event and a
  throwing `localStorage` getter.
- **F14**: the document-title effect builds its title with `toDisplayLabel(label)`. Check: a long label with U+202E is
  stripped and capped in `document.title`.
- **F15**: `maxLength={MAX_INPUT_CODE_UNITS}` (160) and "That's too long" for `input-too-long`. Check: an 81-character
  paste shows the message.
- **F19**: ErrorBoundary "Reset saved data" calls `storage.forceRemove` for the three keys, then reloads. Check: a
  newer-version settings payload is gone after reset.

Follow-ups from wave 2 (contract 1.3.0). Three small frontend tasks, each with its own check; they touch different
files and can run in parallel with each other and with wave 3:

| ID | Wave | Task: one output | Check | Files | Depends |
|---|---|---|---|---|---|
| F0c ∥ | 3 | Lint gaps W2C (T1). New `no-restricted-syntax` entries in `eslint.config.js`, each with a message: **(a)** JSX `srcDoc` on any element: `JSXAttribute[name.name=/^srcdoc$/i]`. **(b)** `setAttribute` called through a bracket name: `CallExpression[callee.property.value=/^setAttribute$/][arguments.0.value=/^(srcdoc\|on.*)$/i]`, plus a template-literal method name (`` el[`setAttribute`](…) ``). **(c)** A template-literal attribute name: `` CallExpression[callee.property.name="setAttribute"] > TemplateLiteral.arguments:first-child[quasis.0.value.raw=/^(srcdoc\|on)/i] ``. **(d)** `setAttributeNS` (name is argument 1), dot, bracket and template-literal attribute name: `CallExpression[callee.property.name="setAttributeNS"][arguments.1.value=/^(srcdoc\|on.*)$/i]` and its bracket/template variants. **(e)** `document['write']`/`['writeln']` (callee object `document`, computed literal property) and `window.document.write`/`writeln` (callee object is a member expression whose property is `document`, e.g. `window.document`, `globalThis.document`, `self.document`, `window['document']`), dot or bracket. Selectors (a)-(d) are verified by devsecops (`.claude/agent-memory/devsecops/scanner_quirks.md`); (e) and the template-literal method names are new: the test is the proof | `npx vitest run tests/lint` (ESLint `lintText` on `.tsx` and `.js` snippets: `<iframe srcDoc={x} />`, `<iframe srcdoc="…" />`, `el['setAttribute']('onclick', x)`, `` el[`setAttribute`]('srcdoc', x) ``, `` el.setAttribute(`on${e}`, x) ``, `el.setAttributeNS(null, 'onload', x)`, `el['setAttributeNS'](null, 'srcdoc', x)`, `document['write'](x)`, `window.document.write(x)`, `window.document['writeln'](x)`, `globalThis.document.write(x)` each report the expected message. Clean snippets report nothing: `<iframe title="t" src="/a" />`, `el.setAttribute('class', x)`, `el.setAttributeNS(null, 'class', x)`, `stream.write(x)`, `writer['write'](x)`, `res.document.title`) | `eslint.config.js`, `tests/lint/security-rules.test.ts` | F0b |
| F6g ∥ | 3 | Asset checker whole-schema walk (T5, follow-up to F6f). Move the hand-written checker out of `tests/assets/assets.test.ts` into `tests/assets/schemaChecker.ts` (if F6f hasn't already) and export its implemented-keyword allow-list. A new test walks **every** subschema of `contracts/assets.schema.json`, reached or not: root, `properties/*`, `$defs/*`, `items`, `allOf`/`oneOf`/`anyOf` entries, `not`, `if`, `then`, `else`. It fails on any key that is neither an implemented keyword nor an annotation (`$schema`, `$id`, `title`, `description`, `examples`, `x-contract-version`, `x-data-class`), and on a wrong value type: `type` one of the implemented type names or a non-empty array of them; `properties`/`$defs` objects of schemas; `required` an array of unique strings; `enum` a non-empty array; `pattern` a string that compiles with `new RegExp(p, 'u')`; `minLength`/`maxLength`/`minItems`/`maxItems` non-negative integers; `minimum`/`maximum` finite numbers; `additionalProperties`/`unevaluatedProperties` a boolean or a schema; `items`/`not`/`if`/`then`/`else` a schema object; `allOf`/`oneOf`/`anyOf` non-empty arrays of schemas; `$ref` a `#/$defs/<name>` that resolves; `x-data-class` one of `.claude/team.json` `data_classes`; `x-contract-version` a semver string. The walk itself guards against prototype keys (`Object.hasOwn`, `Object.keys`) | `npx vitest run tests/assets` (the real schema passes; bad fixture schemas each fail with the JSON pointer of the offender: an unknown keyword inside a `not`, inside a `oneOf` branch, inside an `if`, and inside a `$defs` entry no manifest path reaches; `minLength: "1"`; `type: "number"` if the checker doesn't implement it; `required: "id"`; a dangling `$ref`; a `__proto__` key) | `tests/assets/schemaChecker.ts`, `tests/assets/assets.test.ts`, `tests/assets/schemaWalk.test.ts`, `tests/assets/fixtures/schemas/**` | F6f |
| F7b ∥ | 3 | Audio fallback (T14, 3.6): `startLoop` loops `manifest.defaults.soundId` when the requested sound is unknown or its file fails to fetch or decode | `npx vitest run src/audio` (fake `fetchSound` rejects: the default synth buffer loops at the same volume with its own `loopGapMs`; `decodeAudioData` rejects: same; unknown id: same; `stop()` before the rejection settles: nothing starts; a second `startLoop` before it settles: only the second plays; locked then `unlock()`: the fallback starts; the next `startLoop` of the failing id fetches again (not cached); default render also fails: `startLoop` resolves, nothing plays, no unhandled rejection; `preview` of a failing file plays nothing and resolves). 100% coverage holds | `src/audio/audioService.ts`, `src/audio/audioService.test.ts` | F7 |

Confirmed from Builder A's F3b choices (no extra task; F3b and F9 carry them in their existing checks):
- **F3b**: an unsorted recents list rejects the whole key; a repeated `id` or merge key is deduped keeping the first
  (newest) occurrence, the lower index on a timestamp tie (3.11). `activeKey.encode(idle)` throws and `write` drops it.
  The conformance fixtures add the `expected` siblings from section 5.
- **F9**: idle uses `storage.remove(activeKey)`. Check adds: after `stop()` the backend has no `chronograph.active`, and
  a spy on `storage.write` never receives an idle state.

Contract 1.4.0 (synth-only sounds, user decision 2026-12-10) is carried by the F6b and F6e rows above. F6b no longer
downloads anything. F7b is unchanged: its file-failure cases use a fake `fetchSound`, which keeps the dormant file path
covered at 100%.

Follow-ups from the F9 and F6b reviews (contract 1.5.0). Three small frontend tasks on disjoint files, all ∥ with each
other. **F6h must land with (or right after) the 1.5.0 contract commit**: until it does, `tests/assets` fails on main,
because the fixtures' third-party file sounds no longer pass `assets.schema.json`.

| ID | Wave | Task: one output | Check | Files | Depends |
|---|---|---|---|---|---|
| F9b ∥ | 4 | **Running-timer clock bound** (T2, ASVS 5.1.4; design 3.2, 3.3). Export `CLOCK_SKEW_TOLERANCE_MS = 1_000` from `timerMachine.ts`. `restoreTimer`: after the ended check, a running state with `endsAtMs - now > segmentMs + 1_000` returns a new running state with `endsAtMs = now + segmentMs` (same `timer`, same `segmentMs`), `missed: null`. `timerReducer` `tick` on running applies the same rebase when not ended. Controller code needs no change (boot already persists a restored state that differs; ticks persist; adoption doesn't write back); keep the `MAX_TIMEOUT_MS` clamp and early-fire re-arm. The rule lives in `timerMachine.ts` (F2's file, taken by the F9 owner for this task) because it is pure and shared by boot, adoption and ticks | `npx vitest run src/domain/timerMachine.test.ts src/timer/timerController.test.ts`. timerMachine: `restoreTimer` with `endsAt = now + seg + 1000` returns the same object (boundary); `+ 1001` and `8.64e15` return `endsAt = now + seg`, same timer and segment, `missed` null; `endsAt <= now` still rings or is missed (rebase never applies); paused with `remaining = seg` and ringing with a future `endedAt` return the same object; reducer `tick` at `endsAt - now = seg` returns the same object, at `seg + 1001` rebases, at `now >= endsAt` rings. Controller (segment 240 000): boot with stored `endsAtMs` 8.64e15: first deadline delay is 240 000, the backend's `chronograph.active` now has `endsAtMs = now + 240000`, and after advancing 240 000 ms `onRingStart` fires once; adoption of the same tampered value via a storage event: deadline delay 240 000 and `storage.write` not called by the adoption; in-memory clock set back 1 h after 60 s, then a wake: `endsAtMs = now + 240000` persisted, rings 240 000 ms later; clock set back 500 ms (inside tolerance) before the deadline fires: no rebase, deadline re-armed for the remainder (keeps the early-fire branch covered). 100% coverage holds | `src/domain/timerMachine.ts`, `src/domain/timerMachine.test.ts`, `src/timer/timerController.test.ts` (`src/timer/timerController.ts` only if a test exposes a gap) | F9 |
| F6h ∥ | 4 | **Asset fixtures for `SoundOrigin`** (T5; section 9). The good fixture's file sounds `glass` and `bong` become `origin: "original"`, author "Chronograph contributors", CC0-1.0, no `sourceUrl`, no `modifications`; their `good/ASSETS.md` rows say source `original`. Every `bad/manifest-*.json` and `bad/ASSETS-*.md` copy gets the same change, so each still fails only for its own reason; `ASSETS-wrong-source.md` moves its wrong URL to a background row. `manifest-sound-host-removed.json` is renamed `manifest-sound-third-party.json` (file sound `origin: "third-party"` with a Commons `sourceUrl`). New `manifest-sound-source-url.json`: an original file sound that carries a Commons `sourceUrl`. The rule-8 test keeps its "must have origin original" cases on an inline manifest (the rule-8 function's input needn't pass the schema), so its origin branch stays covered | `npx vitest run tests/assets src/assets`: the real manifest and the good fixture pass; `manifest-sound-third-party.json` fails on `SoundOrigin` `origin`; `manifest-sound-source-url.json` fails on `SoundOrigin` `not`; `manifest-synth-third-party.json` still fails; every other bad fixture fails with its existing message only; the whole-schema walk (F6g) passes on the 1.5.0 schema; the rule-8 function reports `glass` and `bong` as "must be kind synth" on the good fixture; a test asserts that no sound in `good/manifest.json`, or in any bad fixture other than `manifest-sound-third-party.json` and `manifest-synth-third-party.json`, has `origin` `third-party` or a `sourceUrl` | `tests/assets/fixtures/good/manifest.json`, `tests/assets/fixtures/good/ASSETS.md`, `tests/assets/fixtures/bad/*`, `tests/assets/assets.test.ts`, `src/assets/assets.test.ts` (only if it schema-validates its inline manifest) | F6b, F6g |
| F7c ∥ | 4 | **Synth bounds test** (3.6 Bounds). A recording fake offline context (records each oscillator's `frequency.value`, `start`/`stop` times, and each gain's `setValueAtTime` / `linearRampToValueAtTime` / `exponentialRampToValueAtTime` calls) and a test over **every** key of `synthRecipes`. No recipe change expected; if one fails, retune its peak inside the character in 3.6 | `npx vitest run src/audio/synth.test.ts`: for each recipe, every oscillator frequency is finite and in (0, 20000]; every ramp target (the tone `peak`) is finite and in (0, 1]; the summed envelope, evaluated from the recorded automation with the Web Audio linear and exponential ramp formulas at every 1 ms from 0 to `durationMs`, is at most 1. Negative controls in the same file: a test recipe at 20 001 Hz, one with peak 1.01, and two overlapping tones at peak 0.6 each are each reported. 100% coverage holds | `src/audio/synth.test.ts` (fake kept in the test file, or `src/test/fakes/RecordingOfflineContext.ts`) | F6b |

Follow-ups from the wave-5 UI builders (contract 1.6.0). One new task; owner **ux-frontend**. **F10c merges before
F16's rework** and before any wave-5 branch that adds a width media query; main has no file that F10c's stricter
scanner rejects (checked 2026-12-11), so F10c alone keeps main green.

| ID | Wave | Task: one output | Check | Files | Depends |
|---|---|---|---|---|---|
| F10c ∥ | 5 | **Breakpoint mechanism + scanner rules + border/divider tokens** (design 7, 7.1; contract 1.6.0). **(a)** New `src/theme/breakpoints.ts` exactly as in `modules.md`: `BREAKPOINTS_PX`, `MEDIA` (the five strings of 7.1, written literally), `Layout`, `useLayout()` (`useSyncExternalStore` over `change` on `matchMedia(MEDIA.phone)` and `matchMedia(MEDIA.desktop)`; snapshot is the `Layout` string; `'desktop'` when `window.matchMedia` isn't a function). **(b)** `tests/theme/tokens-usage.test.ts`: the scanned set, exemptions and rules 1-6 of 7.1, the must-flag and must-allow snippets as scanner self-tests, `MEDIA` imported from the module (not copied). **(c)** `src/theme/tokens.css`: add `--color-divider: #d5d9cf` (light) and `#2e352b` (dark, in **both** the `prefers-color-scheme` block and `:root[data-theme='dark']`); `--color-border` becomes `#7a8270` (light) / `#6e7866` (dark, both blocks); the 7.1 breakpoint comment. **(d)** `tests/theme/contrast.test.ts`: pairs `--color-border` on `--color-bg` and on `--color-surface` at 3:1 in both themes; a test that `--color-border` and `--color-divider` have the section 7 values in light and dark (like the brand-accent test). No component changes | `npx vitest run src/theme tests/theme`. Proves: `MEDIA` equals the 7.1 table and each string agrees with `BREAKPOINTS_PX` (e.g. `` MEDIA.desktop === `(min-width: ${BREAKPOINTS_PX.desktop}px)` ``, `` MEDIA.phone === `(max-width: ${(BREAKPOINTS_PX.tablet - 0.02).toFixed(2)}px)` ``, built in the test file only); `useLayout` with a stubbed `matchMedia` returns `phone` / `tablet` / `desktop`, re-renders on a `change` event, removes both listeners on unmount, and returns `desktop` when `matchMedia` is undefined; each must-flag snippet reports its 7.1 label, each must-allow snippet reports nothing; every scanned file under `src` passes and the list includes `theme/breakpoints.ts` and `theme/useTheme.ts`; border is at least 3:1 on bg and surface in both themes (about 3.65 / 4.0 light, 4.0 / 3.65 dark); divider values as section 7; theme parity still passes (divider differs in dark). 100% coverage holds | `src/theme/breakpoints.ts`, `src/theme/breakpoints.test.tsx`, `src/theme/tokens.css`, `tests/theme/tokens-usage.test.ts`, `tests/theme/contrast.test.ts` | F10, F10b |

Carried by existing wave-5/6 tasks (their scope and check grow as stated):
- **F16 (rework after F10c merges)**: delete `usePhoneLayout` and its template-built query. `RecentsArea` chooses
  `RecentsSheet` with `useLayout() === 'phone'`; the grid columns of 2.1 are CSS with the `MEDIA.belowDesktop` and
  `MEDIA.phone` strings copied verbatim. Tests stub `matchMedia` (phone query matches: sheet; otherwise: inline grid).
  Check: `npx vitest run src/components/Recents tests/theme && ! grep -rnE "usePhoneLayout|matchMedia" src/components`.
- **F13, F14**: nothing now. A phone tweak added later goes only through 7.1 (a `MEDIA` string in CSS, or `useLayout`
  if the structure changes); the tokens-usage test is the check.
- **F17** (panel vs bottom sheet) and **F19** (layout grid): responsive rules only through 7.1. If F17 already holds a
  workaround like F16's, it gets the same rework and the same `grep` check on `src/components/SettingsDialog`.
- **F13, F17, F19**: decorative edges (header bottom rule, dialog panel edge, separators) use `--color-divider`;
  control boundaries keep `--color-border`, which F10c makes darker (no code change needed for those).
- **F18**: ~~unchanged; its mount-time inference of "restored" stands~~. Superseded by contract 1.7.0: task **F18b**
  below replaces the inference with `TimerView.lateRing`.
- **F19**: mounts `TimesUpAlert` for the page's lifetime: rendered unconditionally in App's first commit, inside the
  providers, never behind `status === 'ringing'`, `React.lazy`/`Suspense` or a `key` that changes with timer state
  (focus return and sound handling still need it). Check (App tests, **rewritten for 1.7.0**, needs F9c and F18b
  merged): boot with a stored running `chronograph.active` whose `endsAtMs` is 61 s before boot: `times-up` open with
  "Ended at"; the same at 30 s before boot: open **without** "Ended at"; boot idle, start a timer, advance the scheduler
  past its end: open without "Ended at"; Stop, start again, advance only the **clock** 5 min past the end (no timeout
  fires, as in sleep), then fire a wake: open **with** "Ended at". The last case would fail under the 1.6.0 inference,
  so it proves App reads the field.

Late ring after sleep (contract 1.7.0, Q12 answered yes by the user on 2026-12-11). Two tasks, owner **ux-frontend**,
in sequence (F18b needs the field F9c adds). Neither touches a file of the tasks in flight: **F16** (`src/components/Recents/*`),
**F10c** (`src/theme/*`, `tests/theme/*`) and **F6c** (`src/assets/backgrounds/**`, `src/assets/manifest.json`,
`ASSETS.md`), so both can run in parallel with them. F9c makes `lateRing` a required `TimerView` field, so it must
also update every object literal typed as `TimerView` (on main 2026-12-11: only `src/timer/timerController.test.ts`);
`npm run typecheck` on its branch is the proof.

| ID | Wave | Task: one output | Check | Files | Depends |
|---|---|---|---|---|---|
| F9c ∥ | 5 | **Late-ring field** (3.3 Late ring; contract 1.7.0). `timerMachine.ts`: export `LATE_RING_THRESHOLD_MS = 60_000`, `LateRing`, pure `lateRingAt(state, now)` exactly as in `modules.md`. `timerController.ts`: `TimerView.lateRing`, computed per the 3.3 table in `commit` and at boot **before** `refresh()`/the first snapshot; kept for a ringing → ringing change with the same `endedAtMs`; null when not ringing. No change to `restoreTimer`, the reducer, arming, persistence or `onRingStart`/`onRingStop`. `buildView`/`refresh` include it (it changes only together with `state`, so the once-per-second re-render rule holds) | `npx vitest run src/domain/timerMachine.test.ts src/timer/timerController.test.ts && npm run typecheck`. timerMachine: `lateRingAt` returns null for idle, running and paused; for ringing at `now - endedAtMs` = 0, 1 000, 60 000 (boundary) and -5 000 (future end); `{ endedAtMs, ringStartedAtMs: now }` at 60 001 and at 2 h; `LATE_RING_THRESHOLD_MS > CLOCK_SKEW_TOLERANCE_MS`. Controller (fake clock + manual scheduler + fake visibility): boot idle has `lateRing: null`; start 10 s, advance the scheduler 10 s (deadline fires): ringing, `lateRing` null; start 10 s, hide, advance only the clock by 10 s + 60 001 ms, wake: ringing with `lateRing = { endedAtMs: T + 10 000, ringStartedAtMs: now }` in the **first** ringing snapshot a subscriber sees; same at + 60 000: null; boot with stored running `endsAtMs = now - 61 000`: ringing, late; `now - 30 000`: ringing, null; boot with stored ringing `endedAtMs = now - 120 000`: late; with `endedAtMs = now + 5 000`: null; adoption via a storage event of a running state that ended 2 min ago: late, and `storage.write` not called; this tab ringing on time, then a storage event with ringing and the same `endedAtMs`: `lateRing` stays null (same object); a storage event with a ringing state with a different, 2-min-old `endedAtMs`: late; late ring then `stop()`, `addMinute()` (then the +1 min ring on time) and `start()`: `lateRing` null each time; `onRingStart` call count and arguments and the backend's `chronograph.active` identical to the same scenarios on 1.6.0 (no `lateRing` key ever stored). 100% coverage holds | `src/domain/timerMachine.ts`, `src/domain/timerMachine.test.ts`, `src/timer/timerController.ts`, `src/timer/timerController.test.ts` | F9b |
| F18b | 5 | **TimesUpAlert reads `lateRing`** (2.1, 2.2; contract 1.7.0). Remove the `useState(ringing)` latch and its reset; render `Ended at {formatClockTime(view.lateRing.endedAtMs)}` inside `#times-up-details` exactly when `view.lateRing !== null`. Update the component doc comment. No other behaviour changes (Stop, +1 min, Esc, reopen on close, focus return, locked hint) | `npx vitest run src/components/TimesUpAlert`. Tests (real controller through the harness): live ring on time: no "Ended at"; start, advance only the clock 61 s past the end, fire a wake: "Ended at HH:MM" with the end time; same at exactly 60 s: none; harness booted with a stored running state that ended 61 s before boot: shown; 30 s before boot: not shown; while a late alert is open, Stop then an on-time ring: not shown; late ring then +1 min and its on-time ring: not shown; `aria-describedby` target contains the text when shown; the existing axe test runs on a late ring with the locked hint. The old "restored at load" test is replaced, not kept. `! grep -n "useState" src/components/TimesUpAlert/TimesUpAlert.tsx` (the latch is gone). 100% coverage holds | `src/components/TimesUpAlert/TimesUpAlert.tsx`, `src/components/TimesUpAlert/TimesUpAlert.test.tsx`; `src/test/fakes/services.tsx` only if the harness can't yet boot from a stored `chronograph.active` (add an optional `stored` argument; no other change) | F9c |

Follow-ups from the F19 review (contract 1.8.0, devsecops 2026-12-11; T15). Carried by the F19 and F20 rows above, each
with its own test cases below. F19 is reworked on its branch before merge; F20 is unchanged in wave and dependencies.
- **F19, audio unlock (Medium)**: App follows the 3.6 listener rule. Tests (App rendered in the harness with a stub
  `AudioService` whose status the test drives through its `subscribe` listeners): with status `locked`, each of
  `pointerup`, `click` and `keydown` (Shift) on `document.body` calls `unlock` once; a `keydown` Escape calls `unlock`
  too and the listeners stay; three gestures while still `locked` give three calls (no once-only removal); after the
  stub turns `ready`, further `pointerup`/`click`/`keydown` don't call `unlock`; same after `unsupported`; mounting
  with status already `ready` adds no listener (spy on `document.addEventListener` sees none of the three names);
  `pointerdown` alone never calls `unlock`; a rejected `unlock` is swallowed and the next gesture calls again;
  unmount while `locked` removes all three (spy on `removeEventListener` with `capture: true`) and unsubscribes
  (the stub's listener set is empty); an event whose target handler calls `stopPropagation` in bubble phase still
  unlocks (capture). The old "unlocks once on the first pointerdown/keydown" test is replaced, not kept.
  Check also: `! grep -n "'pointerdown'" src/app/App.tsx`.
- **F19, update toast (Low)**: Toasts shows the update toast only while `status === 'idle'`. Tests: `needRefresh` true
  and idle: shown; running: not shown; paused: not shown; ringing: not shown; running, then `stop()`: shown again
  without a new `needRefresh` edge; idle with a missed note: shown. Reload calls `pwa.update` once, Dismiss calls
  `pwa.dismiss` once.
- **F19 interpretation, recorded (no change asked)**: `App` takes `usePwa: () => PwaStatus` and `main.tsx` passes an
  inert hook (`NO_PWA`: `offlineReady` and `needRefresh` false, `update` resolves, `dismiss` no-op) until F20 swaps in
  `usePwaStatus` (F20 row and check). `PwaStatus` is `ReturnType<typeof usePwaStatus>`, exported from
  `src/components/Toasts/Toasts.tsx` on the F19 branch; F20 may move it next to `usePwaStatus` (same type, no contract
  change).
- **F19 props, recorded**: `App`, `Toasts`, `ErrorBoundary` props and `OFFLINE_READY_MS` are now in `modules.md`
  ("Component seams", 1.8.0) exactly as the F19 branch defines them; F19 reported them as a contract gap. No code
  change for this.

#### F20 on GitHub Pages (Q2, user 2026-12-11; ADR 0005; design 6.1, 6.2, 8, 8.1)

F20 is in flight; these rules join its scope. None changes a contract signature, so F20 builds against 1.8.0/1.9.0
alike. The frame guard is a separate task (F20b) so F20 isn't widened further.

- **P1 Base, one value.** New `config/base.ts` (no Node globals, so it type-checks under both tsconfigs) exports
  `DEFAULT_BASE = '/chronograph/'` and `resolveBase(env: Readonly<Record<string, string | undefined>>): string`: it
  returns `env.CHRONOGRAPH_BASE` when that is set and not empty, else `DEFAULT_BASE`, and throws an `Error` naming the
  value unless it matches `^/(?:[A-Za-z0-9_-][A-Za-z0-9._-]*/)*$`. `vite.config.ts`: `const base = resolveBase(process.env)`
  and `defineConfig({ base, … })`; every other use of the base in the config reads that constant (no second
  `/chronograph/` literal). `tsconfig.node.json` `include` adds `"config"`. `tests/config/base.test.ts`: unset and `''`
  give `/chronograph/`; `/`, `/chronograph/`, `/a/b-c_d.e/` pass through; `chronograph`, `/chronograph`, `chronograph/`,
  `//`, `/a//b/`, `/./`, `/../`, `/.hidden/`, `https://x/`, `/a?b/`, `/a#b/`, `/a b/` throw.
- **P2 Web app manifest** (VitePWA `manifest`): `id: base`, `start_url: base`, `scope: base`. Icon `src` values are
  relative, with no leading `/`: `icons/icon-192.png`, `icons/icon-512.png`, `icons/icon-maskable.png` (they resolve
  against `${base}manifest.webmanifest`). Other fields as ADR 0004.
- **P3 Service worker.** VitePWA `scope: base`, set explicitly; the script is `${base}sw.js` (follows Vite `base`).
  `workbox.navigateFallback: 'index.html'` (relative: resolves to `${base}index.html` against the SW URL). No
  `modifyURLPrefix`, no `additionalManifestEntries`, no navigate allow/deny list. Unchanged: `strategies: 'generateSW'`,
  `registerType: 'prompt'`, `injectRegister: false`, `globPatterns`, `cleanupOutdatedCaches`,
  `maximumFileSizeToCacheInBytes`. Add no `public/404.html`, `public/.nojekyll` or `public/CNAME` (6.2).
- **P4 URLs in code.** No root-absolute path in production code under `src/`: bundled files go through Vite imports
  (`?url`, `import.meta.glob`), which add the base; a `public/` file used from code would use
  `` `${import.meta.env.BASE_URL}icons/…` ``. In `index.html`, root-absolute `href`/`src` such as `/icons/favicon.svg`
  are fine (Vite rewrites them).
- **P5 CSP meta, unchanged string**, injected as now (`transformIndexHtml`, `apply: 'build'`, `head-prepend`):
  `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; upgrade-insecure-requests`.
  It must not contain `frame-ancestors`, `report-uri`, `report-to` or `sandbox`. The comment above it in
  `vite.config.ts` says: frame-ancestors can't be set from a meta tag and GitHub Pages can't send headers; the F20b
  frame guard covers framing (design 8.1).
- **P6 Referrer.** `index.html`: `<meta name="referrer" content="no-referrer" />` directly after
  `<meta charset="UTF-8" />` (static, not part of the CSP plugin).
- **P7 E2E base.** `playwright.config.ts`: `const base = resolveBase(process.env)`; `use.baseURL` and `webServer.url`
  are `` `http://localhost:4173${base}` ``. `e2e/shell.spec.ts`: `page.goto('./')` instead of `page.goto('/')`. Without
  this the existing E2E step in CI fails as soon as the base changes (`/` is outside the base on `vite preview`).

**F20 check (replaces the row's old command; the old checks are all still in it).** Run from the repo root as a
non-interactive `bash` script (so `!` inside the `node -e` string isn't history expansion):

```bash
npx vitest run src/pwa tests/config \
&& CHRONOGRAPH_BASE=/ npx vite build && grep -q 'href="/manifest.webmanifest"' dist/index.html \
&& npm run build \
&& grep -q 'http-equiv="Content-Security-Policy"' dist/index.html \
&& ! grep -qE 'frame-ancestors|report-uri|report-to|sandbox' dist/index.html \
&& grep -q 'name="referrer" content="no-referrer"' dist/index.html \
&& grep -q 'href="/chronograph/manifest.webmanifest"' dist/index.html \
&& { grep -Eo '(href|src)="/[^"]*"' dist/index.html | grep -v '="/chronograph/' | (! grep -q .); } \
&& node -e "const m=JSON.parse(require('node:fs').readFileSync('dist/manifest.webmanifest','utf8'));const b='/chronograph/';if(m.id!==b||m.start_url!==b||m.scope!==b||!m.icons.length||m.icons.some(i=>/^\/|:/.test(i.src)))process.exit(1)" \
&& grep -q '/chronograph/sw.js' dist/assets/*.js \
&& test -f dist/sw.js && test ! -e dist/404.html && ! ls dist/assets/*.map \
&& grep -q "registerType: 'prompt'" vite.config.ts && ! grep -q "autoUpdate" vite.config.ts \
&& ! grep -q "NO_PWA" src/main.tsx \
&& ! grep -rnE "[\"'\`]/(assets|icons)/" src --include='*.ts' --include='*.tsx' --exclude='*.test.ts' --exclude='*.test.tsx' \
&& npx playwright test e2e/shell.spec.ts
```

What changes for the row's check: it grows by the base, manifest, referrer, CSP-directive and root-path assertions
above, a second build at base `/`, `tests/config`, and the existing `e2e/shell.spec.ts` run at the new base.

Parallelism summary: wave 1 = F1, F2, F3, F6a, F8, F10, F11 (7 in parallel). Wave 2 = F0b ∥ F1b ∥ F10b ∥ F6f ∥ F7 ∥
(F1b then F8b and F3b) ∥ (F6d, F6b, F6c in sequence, because all three edit `manifest.json` and `ASSETS.md`). Wave 3 = F4, F5, F9, F0c, F6g, F7b in parallel, then F6e when the
assets are in. Wave 4 also takes F9b ∥ F6h ∥ F7c (contract 1.5.0) alongside F12. Wave 5 = F13-F18 (6 in parallel) plus F10c (1.6.0), which merges before F16's rework, plus F9c then F18b (1.7.0), both before F19. The rest is sequential: F19, F20, F20b (shares `src/main.tsx` with
F20), F21. On the devsecops side D7 can be written and linted once F20 and D2 are in; D7b needs Q14. F6c is blocked on
Q4 (photo approval), but nothing before F17 and F20 waits on it.

#### B1: Adjust a running timer (backlog B1; contract 1.10.0; ADR 0006; design 2.1, 2.2, 2.3, 3.2, 3.3, 5, T2)

One frontend builder (domain and UI are both frontend; there is no backend). Each row keeps `npm run lint && npm run
typecheck && npm run test:ci` green at 100% coverage. B1a and the e2e skeleton of B1d can start together (∥); B1b needs
B1a; B1c needs B1b; B1d's assertions need B1c. Negative checks each name their positive control.

| ID | Task: one output | Check | Files | Depends |
|---|---|---|---|---|
| B1a ∥ | **Domain**: `adjust` event, `ADJUST_STEP_MS`, `MAX_SEGMENT_MS`, `MIN_ADJUSTED_REMAINING_MS`, `canAdjust` in `timerMachine.ts` exactly as contract 1.10.0 | `npx vitest run src/domain/timerMachine.test.ts`, with these cases: **(1)** `adjust` on idle and ringing returns the same object (`toBe`), and so does `addMinute` on running and paused (unchanged cells); positive control: the same `adjust` on a running state returns a new object. **(2)** running 4 min, 3 min elapsed, +60 000: `endsAtMs = now + 120 000`, `segmentMs = 300 000`, `progress` 0.75 then 0.6; paused the same with `remainingMs`. **(3)** −60 000 at r = 120 000 gives 60 000; at 61 000 gives 1 000; at 60 500 gives 1 000 (clamped); at 1 000 and at 500 the same object. **(4)** running with `now = endsAtMs` and `now > endsAtMs`: same object, and a following `tick` returns ringing (positive control that the ring still happens); paused with `remainingMs` 0 and +60 000 gives 60 000. **(5)** +60 000 at segment 86 340 000 applies 60 000; at 86 399 000 applies 1 000; at 86 400 000 same object. **(6)** `deltaMs` 0, 1.5, NaN, Infinity, -Infinity and 2^53: same object. **(7)** running with `endsAtMs - now = segment + 5 000` (beyond tolerance), +60 000: `endsAtMs = now + segment + 60 000`, `segmentMs + 60 000`. **(8)** a seeded loop (no new dependency) over 1 000 running and paused states and deltas from {±1 000, ±60 000, ±300 000, ±86 400 000}: elapsed kept, `1 000 <= segmentMs <= MAX_SEGMENT_MS`, `0 <= remaining <= segmentMs`, integers, `progress` in [0, 1], and `activeKey.decode(activeKey.encode(next))` deep-equals `next`. **(9)** `MAX_SEGMENT_MS === MAX_SECONDS * 1000`. **(10)** `canAdjust`: false for idle and ringing; −60 000 false at remaining 60 000 and true at 60 001; +60 000 true at segment 86 340 000 and false at 86 340 001; running remaining 0 false; paused remaining 0 with + true; invalid deltas false | `src/domain/timerMachine.ts`, `src/domain/timerMachine.test.ts` | contract 1.10.0 committed |
| B1b | **Controller and actions**: `TimerController.adjust(deltaMs): boolean`; `useTimerActions().adjust` with the announcement rule; every `TimerActions` stub updated | `npx vitest run src/timer src/app/services.test.tsx src/input/useGlobalShortcuts.test.tsx`, with: running +60 000 returns true, writes `chronograph.active` once (MemoryBackend shows the new `endsAtMs` and `segmentMs`), re-arms the deadline (ManualScheduler: the ring fires 60 s later than before, not at the old time; positive control: without the adjust it fires at the old time); paused −60 000 returns true and stays paused; idle, ringing and an ignored delta return false and write nothing (spy on `storage.write`; positive control: a real adjust in the same harness calls it); a second controller on the same MemoryBackend adopts the adjusted state through a storage event with no rebase (same `endsAtMs`); a boot from that stored value restores it unchanged; `useTimerActions().adjust(60_000)` announces "Added 1 minute", `adjust(-60_000)` "Removed 1 minute", `adjust(120_000)` "Added 2 minutes", `adjust(90_000)` "Added 1 min 30 s"; when the controller returns false nothing is announced (positive control: the same call announces once it returns true); `recents.add` is never called by `adjust` (positive control: `start` in the same harness calls it once); announcer: a 90 s timer at 50 s left, +60 000, then advancing to 60 s left announces "1 minute left" | `src/timer/timerController.ts`, `src/timer/timerController.test.ts`, `src/timer/useTimer.ts`, `src/app/services.test.tsx`, `src/input/useGlobalShortcuts.test.tsx` (stub only; the "1 minute left" case goes in `services.test.tsx`, where the announcer is tested today) | B1a |
| B1c | **CountdownBlock adjust row** (design 2.1): group "Adjust time", "−1 min" then "+1 min", `aria-disabled` from `canAdjust`, tokens-only styles | `npx vitest run src/components/CountdownBlock tests/theme/tokens-usage.test.ts`, with: running and paused render the group with both buttons in that order after Reset (names "−1 min" with U+2212 and "+1 min"); idle, idle with a missed note and ringing render neither; clicking "+1 min" calls `adjust(60_000)` once and the digits go up by 1:00; at 1:00 left "−1 min" has `aria-disabled="true"`, a click calls nothing and announces nothing, and at 1:01 it is enabled (positive control); with focus on "−1 min" at 1:01, advancing the fake clock to 1:00 keeps `document.activeElement` on it; "+1 min" is `aria-disabled` at a 24 h segment; neither button has the `disabled` attribute; the CSS uses only tokens (`tokens-usage` test) | `src/components/CountdownBlock/CountdownBlock.tsx`, `src/components/CountdownBlock/CountdownBlock.module.css`, `src/components/CountdownBlock/CountdownBlock.test.tsx` | B1b |
| B1d | **E2E, desktop and phone**: adjust flow, persistence, cross-tab and accessibility | `npx playwright test e2e/adjust.spec.ts e2e/a11y.spec.ts`, with `page.clock`: start `tea 3m`, "+1 min" shows `4:00` (within a second) and the LiveAnnouncer region's text is "Added 1 minute"; reload: digits still about `4:00` and the progress bar's `aria-valuenow` unchanged (positive control: before the click it differed); a second page in the same context shows the adjusted digits without reload; run down to `1:00`: "−1 min" is `aria-disabled`; at `1:30` "−1 min" gives `0:30`; the recents first card still reads "Restart tea, 3 min" (positive control: starting `tea 4m` changes it); on `phone` both buttons' bounding boxes are at least 44 × 44 px and the page has no horizontal scroll at 360 px; in `a11y.spec.ts` the running and paused tests assert the "Adjust time" group is visible before the axe scan (so axe covers the buttons), and one paused test runs in the dark theme | `e2e/adjust.spec.ts`, `e2e/a11y.spec.ts` (imports `test` from `./fixtures`) | B1c |

No DevSecOps task: no CI, CSP, dependency or storage-shape change. The usual devsecops review gates the merge.

#### B22: Clear a timer's label, keep its time (backlog B22; contract 1.11.0; design 2.1, 2.2, 2.3, 3.2, 3.3, 3.4, 5, T2, T11)

One frontend builder (no backend). Each row keeps `npm run lint && npm run typecheck && npm run test:ci` green at 100%
coverage. B22a and the e2e skeleton of B22d can start together (∥); B22b needs B22a; B22c needs B22b; B22d's
assertions need B22c. Negative checks each name their positive control. No ADR: no schema, dependency or
hard-to-reverse change (the event and button can be removed without a migration).

| ID | Task: one output | Check | Files | Depends |
|---|---|---|---|---|
| B22a ∥ | **Domain**: `clearLabel` event and pure `canClearLabel` in `timerMachine.ts`, exactly as contract 1.11.0 | `npx vitest run src/domain/timerMachine.test.ts`, with these cases: **(1)** running `{label:'tea', 240}`: a new object, status running, `timer` deep-equals `{label:null, durationSeconds:240}`, `endsAtMs` and `segmentMs` equal the input's, and the input state and its `timer` are unchanged (frozen input); paused the same with `remainingMs`. **(2)** a paused state after `adjust(+60 000)` (`segmentMs` 300 000, `durationSeconds` 240): `segmentMs` and `remainingMs` kept; then `reset` gives paused at 240 000 with label null. **(3)** same object (`toBe`) for idle, ringing `{label:'tea'}`, running with label null and paused with label null; positive control: the same event on running `{label:'tea'}` in the same test returns a different object. **(4)** running with `now > endsAtMs`: cleared, and a following `tick(now)` returns ringing with `timer.label` null (positive control that the ring still happens). **(5)** `activeKey.decode(activeKey.encode(next))` deep-equals `next` for the cleared running and paused states. **(6)** `canClearLabel`: true for running and paused with a label; false for idle, ringing with a label, and running and paused with label null; and for every state used in (1)-(4), `canClearLabel(s) === (timerReducer(s, {type:'clearLabel'}) !== s)` | `src/domain/timerMachine.ts`, `src/domain/timerMachine.test.ts` | contract 1.11.0 committed |
| B22b | **Controller and actions**: `TimerController.clearLabel(): boolean`; `useTimerActions().clearLabel` announcing "Label cleared" | `npx vitest run src/timer src/app/services.test.tsx`, with: running `tea 4m` → `clearLabel()` returns true, `getSnapshot()` is a new object whose `state.timer.label` is null, and the MemoryBackend's `chronograph.active` holds `label: null` with the same `endsAtMs` and `segmentMs`; advancing the ManualScheduler to the original end fires `onRingStart` once at the original time with `{label:null, durationSeconds:240}`; paused → true, still paused, same `remainingMs`; idle, ringing and an unlabelled running timer → false, and a `storage.write` spy sees no call (positive control: the labelled clear in the same harness calls it once); a second `clearLabel()` right after the first returns false; a second controller on the same MemoryBackend adopts the cleared state through a storage event (label null, same `endsAtMs`); a boot from that stored value restores label null; the recents MemoryBackend value is byte-identical before and after `clearLabel` (positive control: `start` in the same harness changes it); `useTimerActions().clearLabel()` announces exactly "Label cleared" once when it returns true and nothing when false (positive control: the same harness's announce spy records "Label cleared" for a labelled timer) | `src/timer/timerController.ts`, `src/timer/timerController.test.ts`, `src/timer/useTimer.ts`, `src/app/services.test.tsx` | B22a |
| B22c | **CountdownBlock "Clear label" button** (design 2.1): label row, × inline SVG, hidden name, focus to the section, tokens-only styles | `npx vitest run src/components/CountdownBlock tests/theme/tokens-usage.test.ts`, with: running `tea` renders a button named "Clear label tea" with `title="Clear label"`, after the `h1` and before Pause in document order and not inside the `h1` (the `h1`'s text is exactly "tea"); its `svg` has `aria-hidden="true"` and `focusable="false"` and no `<title>`; clicking it makes the `h1` read "Timer", removes the button, leaves the digits text unchanged, puts `document.activeElement` on the `section[aria-labelledby="timer-label"]`, records "Label cleared" in the announce spy, and changes `document.title` from `4:00 · tea · Chronograph` to `4:00 · Chronograph` (the "before" value is the positive control); paused: the same, and the Paused badge and Resume stay; not rendered for idle, idle with a missed note, ringing, and a timer started with label null (positive control: the same harness with `tea` renders it); a label `<img src=x onerror=alert(1)>` gives the accessible name "Clear label <img src=x onerror=alert(1)>" and no `img` element in the block; the CSS uses only tokens (`tokens-usage` test) | `src/components/CountdownBlock/CountdownBlock.tsx`, `src/components/CountdownBlock/CountdownBlock.module.css`, `src/components/CountdownBlock/CountdownBlock.test.tsx` | B22b |
| B22d | **E2E, desktop and phone**: clear flow, persistence, cross-tab, recents, ring and accessibility | `npx playwright test e2e/clear-label.spec.ts e2e/a11y.spec.ts e2e/photo-contrast.spec.ts`, with `page.clock`: start `tea 3m`, advance 30 s (digits `2:30`; the change from `3:00` is the positive control that time runs), click "Clear label tea": `#timer-label` reads "Timer", digits still `2:30`, the LiveAnnouncer region reads "Label cleared", the countdown section is focused, `document.title` is `2:30 · Chronograph`, and no button named /^Clear label/ remains; reload: "Timer", digits about `2:30`, still no Clear label button; a second page in the same context shows "Timer" without reload; the first recent card still reads "Restart tea, 3 min" (positive control: starting `tea 4m` afterwards changes the first card); pause then clear: Paused badge and Resume remain; run a cleared timer to its end: the alert has no label line and `document.title` reaches `Time's up` (exact, no `: tea`); on `phone` the button's bounding box is at least 44 × 44 px and with a 40-character label the page has no horizontal scroll at 360 px; in `a11y.spec.ts` the running, paused and paused-in-dark tests assert the "Clear label tea" button is visible before the axe scan; in `photo-contrast.spec.ts` a second photo axe test, next to the idle one and set up the same way (`mavora-lake`, light, `color-contrast` disabled as there), starts `tea 4m` and asserts the button is visible before its scan | `e2e/clear-label.spec.ts`, `e2e/a11y.spec.ts`, `e2e/photo-contrast.spec.ts` (both import `test` from `./fixtures`) | B22c |

No DevSecOps task: no CI, CSP, dependency or storage-shape change. The usual devsecops review gates the merge.

#### B20 and B18: Progress bar direction, rotating backgrounds (backlog B20, B18; contract 1.12.0; ADR 0007, 0008; design 2.1, 2.2, 3.5, 3.11, 5, 7, T2)

One frontend builder, or two if both are agreed (no backend). Each row keeps `npm run lint && npm run typecheck &&
npm run test:ci` green at 100% coverage. Negative checks each name their positive control. **Agree or drop each
feature separately** (Q22 for B20; Q23, Q24 for B18). BDa is shared: it lands the `chronograph.display` v1 fields of
every agreed feature at once, because a field added after v1 has shipped needs a v2 (ADR 0007). If B20 is dropped,
BDa leaves out `progressDirection` and B20a-c go. If B18 is dropped, BDa leaves out `rotation` and B18a-d go, and the
contract text for the dropped feature is removed before BDa lands. Order: BDa, then B20a ∥ B20b ∥ B18a. B18b needs
B18a. B18c needs B18a and, if both are agreed, B20b (same SettingsDialog files). The e2e rows come last. B20a edits
`CountdownBlock.tsx`, so it starts after B22c has merged (B22 is being built now).

| ID | Task: one output | Check | Files | Depends |
|---|---|---|---|---|
| BDa | **Storage and store**: `displayKey` (`chronograph.display` v1) in `keys.ts`; `'chronograph.display'` in `PersistedKey['key']` and `KEY_NAMES`; `StoredSettings`, `DisplayPrefs`, `ProgressDirection`, `RotationIntervalMinutes`, `BackgroundRotation` and the widened `Settings`/`DEFAULT_SETTINGS`; `SettingsStore` reading, following and writing both keys; ErrorBoundary reset of four keys, exactly as contract 1.12.0; the `display.*` fixtures of design 5 | `npx vitest run src/storage src/settings tests/contract src/components/ErrorBoundary`, with: **(1)** the conformance test has `KEYS.display` and every `display.*` fixture in section 5 is accepted or rejected by both Ajv (`DisplayV1`) and `displayKey.decode`, which agree; `displayKey.decode(displayKey.encode(x))` deep-equals `x` for each valid fixture; the decoded object and its `rotation` are new objects (`not.toBe` the input's); after the proto and constructor fixtures `Object.prototype` has no new key. **(2)** AppStorage: a `storage` event for `chronograph.display` reaches a `displayKey` listener (positive control for `KEY_NAMES`: before the change the same test fails); a null-key event delivers `{progressDirection:'fill', rotation:null}`; with `{version:2,…}` stored, `write(displayKey, …)` leaves it byte-identical (positive control: with v1 stored the write lands). **(3)** Store, existing user: MemoryBackend with only a `chronograph.settings` v1 value and no display key gives a snapshot with those five values plus `'fill'` and `null`. **(4)** `update({progressDirection:'drain'})` writes `chronograph.display` once and leaves the `chronograph.settings` raw string byte-identical (positive control: `update({volume:50})` in the same harness changes it). **(5)** `update({backgroundId:<photo>, rotation:null})` from a rotating snapshot: a `storage.write` spy sees `settingsKey` and then `displayKey`, in that order, and the subscriber is called exactly once. **(6)** Ignored patches, each with no display write (spy) and an unchanged snapshot (`toBe`): direction `'up'`, interval 10, `anchorAtMs` 1.5, −1 and `2**53`; positive control: a valid rotation in the same harness writes once. **(7)** Repair: rotation with `startBackgroundId` `'gone'` publishes the first manifest photo; with a manifest that has no backgrounds, rotation becomes `null`; the same repair applies to a stored value read at boot and one received by event. **(8)** A display event changes only `progressDirection`/`rotation` and a settings event changes only the five v1 fields (positive control in each case: the other event does change its own fields); an event repeating the current value keeps the snapshot reference. **(9)** After setting drain and a rotation, the stored `chronograph.settings` has exactly the six v1 keys (`Object.keys`) and validates against `SettingsV1`: nothing leaks into the key older versions read. **(10)** ErrorBoundary "Reset saved data" leaves none of the four keys in the MemoryBackend (positive control: all four seeded before) | `src/storage/keys.ts`, `src/storage/keys.test.ts`, `src/storage/appStorage.ts`, `src/storage/appStorage.test.ts`, `src/settings/settingsStore.ts`, `src/settings/settingsStore.test.ts`, `tests/contract/storage.contract.test.ts`, `tests/contract/fixtures/storage/valid/display.*.json`, `tests/contract/fixtures/storage/invalid/display.*.json`, `src/components/ErrorBoundary/ErrorBoundary.tsx`, `src/components/ErrorBoundary/ErrorBoundary.test.tsx`, and every test or fake that builds a `Settings` literal (typecheck lists them) | contract 1.12.0 committed; Q22-Q24 answered or defaults accepted |
| B20a ∥ | **ProgressBar direction** (design 2.1): ProgressBar takes the direction and status; CountdownBlock passes `settings.progressDirection` | `npx vitest run src/components/CountdownBlock tests/theme/tokens-usage.test.ts`, with one helper asserting, for every case, that the inner `div`'s `style.width` equals `${aria-valuenow}%`: **(1)** running and paused with f in {0, 0.125, 0.5, 0.995, 1, −0.2, 1.3, NaN}: fill gives E (0, 13, 50, 100, 100, 0, 100, 0) named "Elapsed"; drain gives 100 − E (100, 87, 50, 0, 0, 100, 0, 100) named "Remaining". **(2)** Idle, and idle with a missed note: 0 in both directions (positive control: running at f 0 with drain gives 100). **(3)** Ringing: fill 100, drain 0. **(4)** Through the real reducer and `progress()`: a paused 4-min timer with 3 min elapsed gives fill 75 / drain 25; after `adjust(+60 000)`, 60 / 40; after −60 000 from there, 75 / 25 again. **(5)** start, `reset` and `addMinute`, each with drain: 100. **(6)** Changing the store from fill to drain while running at 75 re-renders the bar to 25 named "Remaining", with exactly one `progressbar` in the block. CSS unchanged (`tokens-usage`) | `src/components/CountdownBlock/ProgressBar.tsx`, `src/components/CountdownBlock/CountdownBlock.tsx`, `src/components/CountdownBlock/CountdownBlock.test.tsx` | BDa, B22c merged |
| B20b ∥ | **Settings "Progress bar" row** (design 2.1): fieldset after Theme, before Credits; radios "Fill up", "Drain down" | `npx vitest run src/components/SettingsDialog tests/theme/tokens-usage.test.ts`, with: the group named "Progress bar" comes after the "Theme" group and before Credits in DOM order; "Fill up" is checked with default settings; clicking "Drain down" calls `update({progressDirection:'drain'})` once and checks it; the MemoryBackend's `chronograph.display` then says drain and `chronograph.settings` is byte-identical (positive control: clicking "Dark" in Theme changes it); a store seeded with drain opens with "Drain down" checked; a display storage event switches the checked radio while the dialog is open; the rows use the `.choice` class (44 px, tokens only) | `src/components/SettingsDialog/SettingsDialog.tsx`, `src/components/SettingsDialog/SettingsDialog.test.tsx` | BDa |
| B20c | **E2E, desktop and phone, for B20** | `npx playwright test e2e/progress-direction.spec.ts e2e/a11y.spec.ts e2e/photo-contrast.spec.ts`, with `page.clock`: start `tea 4m`, advance 1 min: the progressbar is named "Elapsed" with value 25; in Settings pick "Drain down" and close: it is named "Remaining" with value 75, and the fill's bounding-box width is 75% of the track's (±1 px); pause and advance 30 s: still 75 (positive control: a sibling test that stays running sees 62 after the same 30 s); while paused, "+1 min": "Remaining" 80 (elapsed 60 s of a 300 s segment); reload: still "Remaining" 80; a second page in the same context shows "Remaining" without reload; run to the end: behind the alert, `[role=progressbar]` has `aria-valuenow="0"`; Stop: idle 0. Older-tab safety: seed `chronograph.settings` v1, pick "Drain down", and its stored string is byte-identical afterwards. A seed with no `chronograph.display` gives "Elapsed" (existing users). `a11y.spec.ts`: a running drain test in light and in dark, axe-clean, asserting the "Progress bar" group is visible in an open-Settings scan. `photo-contrast.spec.ts`: the running photo axe test also runs with drain. Phone: the two radios are at least 44 × 44 px and there is no horizontal scroll at 360 px | `e2e/progress-direction.spec.ts`, `e2e/a11y.spec.ts`, `e2e/photo-contrast.spec.ts` (import `test` from `./fixtures`) | B20a, B20b |
| B18a ∥ | **Pure rotation module** `src/settings/backgroundRotation.ts`, exactly as contract 1.12.0 | `npx vitest run src/settings/backgroundRotation.test.ts`, with: **(1)** `rotationPhotoIds(manifest)` equals `manifest.backgrounds.map(b => b.id)` and has no `'plain'`. **(2)** ids [a, b, c], start b, anchor T, 15 min: `now` T → b, T+15 min − 1 → b, T+15 min → c, T+30 min → a (wrap), T+45 min → b, T − 1 → a, T − 15 min − 1 → c. **(3)** rotation null → `backgroundId`; empty ids → `backgroundId`; an unknown start counts from index 0. **(4)** `msUntilNextRotation`: at T → I, T+1 → I − 1, T + I − 1 → 1, T − 1 → 1, anchor 8.64e15 with `now` 0 → an integer in 1..I. **(5)** A seeded loop (no new dependency) of 1 000 (anchor in 0..8.64e15, now, interval) triples, n = 1..8: the delay is an integer in 1..I; the shown id is in ids; with n > 1, the id at `now + delay` differs from the id at `now + delay − 1`, and the id at `now + delay − 1` equals the id at `now` (the change happens exactly at the boundary and nowhere before it). **(6)** `startRotation`: the result's anchor is `now`, and `shownBackgroundId({backgroundId:'x', rotation: result}, ids, now)` equals `shownId`; `'plain'` and an unknown id start at `ids[0]`; empty ids → null. **(7)** `ROTATION_INTERVALS_MINUTES` deep-equals `[5, 15, 60]` and `DEFAULT_ROTATION_INTERVAL_MINUTES` is 15 | `src/settings/backgroundRotation.ts`, `src/settings/backgroundRotation.test.ts` | BDa |
| B18b | **Background rotation and crossfade** (design 2.1): shown id from `shownBackgroundId`; one timeout plus wake; two-layer wrapper crossfade; `--duration-crossfade` token; `data-background-id` on `background-photo` | `npx vitest run src/components/Background tests/theme`, with FakeClock, ManualScheduler and FakeVisibility: **(1)** rotation null: no timeout armed and no wake listener (positive control: with a rotation, exactly one timeout with delay `msUntilNextRotation` and one wake listener). **(2)** 5 min from `mavora-lake`: `background-photo` has `data-background-id="mavora-lake"`; firing at +5 min gives the next manifest photo; after n steps it is back at the start (wrap); each layer's scrim class follows that photo's `tone`; `--bg-image` is always `url(<JSON of the manifest photo's url>)`. **(3)** Hidden: firing the timeout changes nothing (positive control: the same fire while visible changes it); a wake at +12 min jumps straight to the photo two steps on, as one change. **(4)** Layers: after a change there are two layer wrappers, the outgoing one first, and each wraps its own photo **and** scrim (the scrim is the wrapper's child); only the incoming photo carries `data-testid="background-photo"` (exactly one match, so existing e2e locators stay strict); `animationend` on the incoming wrapper removes the outgoing one; three changes with no `animationend` leave at most two wrappers. **(5)** No flicker: with CountdownBlock in the same tree under a React `Profiler`, a rotation step commits nothing for CountdownBlock (positive control: a timer tick in the same harness commits it). **(6)** Unmount and a change to `rotation: null` each leave no pending timeout and no wake listener. **(7)** CSS text: the layer animates `opacity` with `var(--duration-crossfade)`; the `prefers-reduced-motion: reduce` block sets `animation: none` on the layer and `display: none` on the outgoing class; `tokens.css` defines `--duration-crossfade: 600ms` and sets it to `0ms` in its reduced-motion block; `tokens-usage` passes | `src/components/Background/Background.tsx`, `src/components/Background/Background.module.css`, `src/components/Background/Background.test.tsx`, `src/theme/tokens.css` | B18a |
| B18c | **Settings "Rotate" tile and "Change every" group** (design 2.1) | `npx vitest run src/components/SettingsDialog tests/theme/tokens-usage.test.ts`, with FakeClock: **(1)** a radio named "Rotate" comes after "Plain" in the Background group; with a manifest without backgrounds it isn't rendered. **(2)** With `backgroundId` X, picking Rotate calls `update({rotation:{intervalMinutes:15, anchorAtMs: now, startBackgroundId:X}})`; Rotate becomes checked and X unchecked; a group named "Change every" appears after Background with "15 min" checked; focus stays on Rotate. **(3)** From Plain, the start is the first photo. **(4)** With a 15-min rotation from X at T, picking "5 min" at T+20 min gives `{5, T+20 min, <photo after X>}`. **(5)** Picking photo Y while rotating makes one `update({backgroundId:Y, rotation:null})` call; "Change every" disappears; MemoryBackend writes go settings first, then display. **(6)** "Change every" is absent with rotation null (positive control: present with a rotation). **(7)** Interval rows use `.choice` (44 px; tokens only) | `src/components/SettingsDialog/SettingsDialog.tsx`, `src/components/SettingsDialog/SettingsDialog.module.css`, `src/components/SettingsDialog/SettingsDialog.test.tsx` | B18a; B20b if B20 is agreed |
| B18d | **E2E, desktop and phone, for B18** | `npx playwright test e2e/background-rotation.spec.ts e2e/photo-contrast.spec.ts e2e/a11y.spec.ts`, with `page.clock` and expected ids read from `src/assets/manifest.json`, as `photo-contrast.spec.ts` does: choose Rotate (15 min): `data-background-id` is the first photo; advance 15 min at a time through every photo: manifest order, wrapping, never Plain; reload mid-interval: same photo, and the next boundary changes it; a second page in the same context shows the same id before and after a boundary; `fastForward` 2 h: the id equals the formula's. Pick a photo: advancing 60 min doesn't change it (positive control: before picking, 15 min did). **No flicker:** with a paused timer, a `MutationObserver` on `section[aria-labelledby="timer-label"]` records 0 mutations across a step (positive control: `data-background-id` changed in the same window). **Offline:** after the SW is ready, `context.setOffline(true)`, step through every photo: every image response has `fromServiceWorker()` true, no `requestfailed`, and no request to another origin (positive control: the listener saw at least one photo response). **Reduced motion:** right after a step exactly one layer is displayed (positive control: without reduced motion, two layers exist right after a step). `photo-contrast.spec.ts`: for a light-tone to dark-tone step, pause every `document.getAnimations()` at 50% (`currentTime`); the incoming wrapper's computed opacity is between 0.4 and 0.6 (proves mid-fade), then `worstRatio` meets the existing thresholds for label, digits and recent in light and dark. `a11y.spec.ts`: Settings open with Rotate checked and "Change every" visible is axe-clean in light and dark. Phone: the Rotate tile and interval radios are at least 44 × 44 px, and there is no horizontal scroll at 360 px | `e2e/background-rotation.spec.ts`, `e2e/photo-contrast.spec.ts`, `e2e/a11y.spec.ts` (import `test` from `./fixtures`) | B18b, B18c |

No DevSecOps task: no CI, CSP, dependency or asset change, and the new key uses the existing adapter, gate and guard
pattern (T2). The usual devsecops review gates each merge; the reviewer should confirm item (9) of BDa (nothing
display-related in `chronograph.settings`).

#### B4: Pin recent timers (backlog B4; contract 1.13.0; ADR 0009; design 2.1, 2.2, 3.4, 3.11, 5, T2, T11)

One frontend builder (no backend). Each row keeps `npm run lint && npm run typecheck && npm run test:ci` green at 100%
coverage. Negative checks each name their positive control. B4a and B4b can run together (∥). B4b edits `keys.ts`,
`appStorage.ts` and ErrorBoundary like BDa, so it starts after BDa has merged. B4c needs B4a and B4b, B4d needs B4c,
and B4e needs B4d. The ADR is 0009 (the key layout is hard to reverse). PLAN.md is not touched.

| ID | Task: one output | Check | Files | Depends |
|---|---|---|---|---|
| B4a ∥ | **Pure rules** in `src/domain/recents.ts`: `MAX_PINNED`, `SavedTimer`, `RecentCard`, `RecentsLists`, `visibleCards`, `recordStart`, `pinTimer`, `unpinTimer`, `deleteTimer`, exactly as contract 1.13.0 | `npx vitest run src/domain/recents.test.ts`, with frozen inputs throughout: **(1)** `visibleCards`: 3 pinned + 10 recents gives 10 cards, the 3 pinned first in stored order (`pinned: true`), then the 7 newest recents; 10 pinned gives exactly those 10; a recent with a pinned id, or with the merge key of a pinned timer (`Tea`/`tea`, same duration), is hidden (positive control: change its duration and it shows). **(2)** `recordStart` of a pinned timer's spec (also typed `Tea`): returns the same object (`toBe`) when recents has no match, and pinned order and label are unchanged; with an older-tab duplicate in recents it returns new lists whose `pinned` is the same reference and whose recents lack the duplicate; an unpinned spec gives `addRecent` behaviour (positive control: a new spec puts a new first recent). **(3)** `pinTimer`: the card is appended last to pinned with `{id, label, durationSeconds}` only and leaves recents; with 10 pinned, an unknown id, an already pinned id or a recent hidden by a pin: the same object (positive control: a shown recent with 9 pinned changes it). **(4)** `unpinTimer` at `now`: the timer is first in recents with its id and `lastUsedAtMs = now`; with 10 recents stored the oldest drops and the unpinned one stays; an unknown id gives the same object; `visibleCards` after it shows the card as the first unpinned card. **(5)** `deleteTimer`: a pinned id leaves pins, and a recents entry with its merge key goes too; a recent id behaves like `removeRecent`; an unknown id gives the same object. **(6)** In every changed result, the list that didn't change keeps its reference (`toBe`) | `src/domain/recents.ts`, `src/domain/recents.test.ts` | contract 1.13.0 committed |
| B4b ∥ | **Storage**: `pinsKey` (`chronograph.pins` v1) in `keys.ts`; `'chronograph.pins'` in `PersistedKey['key']` and `KEY_NAMES`; ErrorBoundary resets five keys; the `pins.*` fixtures of design 5 | `npx vitest run src/storage tests/contract src/components/ErrorBoundary`, with: **(1)** the conformance test has `KEYS.pins`, and every `pins.*` fixture is accepted or rejected by both Ajv (`PinsV1`) and `pinsKey.decode`, which agree; the guard-only fixtures are rejected or deduped to their `expected` sibling; `decode(encode(x))` deep-equals `x` for each valid fixture, and the decoded items are new objects; after the proto and constructor fixtures `Object.prototype` has no new key. **(2)** AppStorage: a `storage` event for `chronograph.pins` reaches a `pinsKey` listener (positive control: it fails before `KEY_NAMES` changes); a null-key event delivers `[]`; with `{version:2,…}` stored, `write(pinsKey, …)` leaves it byte-identical (positive control: with v1 stored the write lands). **(3)** `recentsKey` is unchanged: every existing `recents.*` fixture gives the same result as before (the test file's existing cases pass unedited). **(4)** "Reset saved data" leaves none of the five keys (positive control: all five seeded before) | `src/storage/keys.ts`, `src/storage/keys.test.ts`, `src/storage/appStorage.ts`, `src/storage/appStorage.test.ts`, `tests/contract/storage.contract.test.ts`, `tests/contract/fixtures/storage/valid/pins.*.json`, `tests/contract/fixtures/storage/invalid/pins.*.json`, `tests/contract/fixtures/storage/invalid-guard-only/pins.*.json`, `src/components/ErrorBoundary/ErrorBoundary.tsx`, `src/components/ErrorBoundary/ErrorBoundary.test.tsx` | contract 1.13.0 committed; BDa merged |
| B4c | **Store and hook**: `RecentsStore` reads and follows both keys, `getSnapshot` returns `visibleCards`, `add`/`remove`/`pin`/`unpin` as contract 1.13.0 with the write order; `useRecents().togglePin` with its announcement | `npx vitest run src/recents src/app/services.test.tsx`, on a MemoryBackend with a `storage.write` spy: **(1)** existing user: only `chronograph.recents` stored gives cards equal to it, all `pinned: false`, and no write at boot. **(2)** `pin(id)` returns true and the spy sees `pinsKey` then `recentsKey`; `unpin` sees `recentsKey` then `pinsKey`; deleting a pinned card sees `recentsKey` then `pinsKey`; `add` of an unpinned spec writes only `recentsKey`; `add` of a pinned spec with no duplicate writes nothing (positive control: the unpinned `add` in the same harness writes). **(3)** Older-tab safety: after every operation in (2) the stored `chronograph.recents` validates against `RecentsV1` and decodes with `recentsKey` to the same items (nothing pinned leaks into the key older versions read). Then simulate a 1.12 tab: apply the unchanged `addRecent` to the stored recents for 11 new specs and write them with `recentsKey`; the `chronograph.pins` raw string is byte-identical and a fresh store still shows every pin first (positive control: the recents string did change). **(4)** Cross-tab: a second store on the same backend adopts each key's event without writing (spy); between the two events of a pin it shows the pinned card once, never zero or two times. **(5)** Snapshot stability: `getSnapshot()` returns the same reference until a list changes. **(6)** `togglePin` announces exactly "Pinned tea, 4 min" / "Unpinned tea, 4 min" once when the store returns true and nothing for an unknown id (positive control: the same harness's spy records the pin announcement) | `src/recents/recentsStore.ts`, `src/recents/recentsStore.test.ts`, `src/recents/useRecents.ts`, `src/app/services.test.tsx`, and every test or fake that builds a `RecentTimer` card list (typecheck lists them) | B4a, B4b |
| B4d | **Pin button and hint** (design 2.1, 2.2): third button per card, pushpin SVG, hidden name, focus follow, `data-pinned`, "All 10 places are pinned" hint, phone icon row; tokens only | `npx vitest run src/components/Recents tests/theme/tokens-usage.test.ts`, with: each card has a button named "Pin tea, 4 min" (unlabelled: "Pin 4 min") between Restart and Delete in DOM order, with `title="Pin"`, no `aria-pressed`, and an `svg` with `aria-hidden="true"`, `focusable="false"`, no `<title>` and `fill="none"`; clicking it moves the card first, renames the button "Unpin tea, 4 min" with a filled icon, focuses that button, sets `data-pinned="true"`, and moves `aria-keyshortcuts="Alt+1"` to its Restart button (positive control: before the click a different card had Alt+1); Alt+N restart of a pinned card leaves the order unchanged; Unpin puts it first among the unpinned cards and focuses "Pin tea, 4 min"; deleting a pinned card moves focus by the existing rule and doesn't bring it back as a recent; with 10 pinned the hint text is present and absent with 9 (positive control); a label `<img src=x onerror=alert(1)>` gives the name "Pin <img src=x onerror=alert(1)>, 4 min" and no `img` element; the CSS uses only tokens and `--target-min` | `src/components/Recents/RecentsGrid.tsx`, `src/components/Recents/Recents.module.css`, `src/components/Recents/RecentsArea.tsx`, `src/components/Recents/Recents.test.tsx` | B4c |
| B4e | **E2E, desktop and phone** | `npx playwright test e2e/pins.spec.ts e2e/recents.spec.ts e2e/a11y.spec.ts e2e/photo-contrast.spec.ts`: start `tea 4m`, then 10 other timers; pin "tea" before it drops (after the 10th start "tea" is still the first card; positive control: the same run without the pin no longer shows "tea"); reload: "tea" is first with "Unpin tea, 4 min"; a second page in the same context shows the pin without reload; Alt+1 restarts tea and the order is unchanged; pin all 10: the hint shows and a new timer starts but no card for it appears; unpin one: that card is first among the unpinned. **Older tab:** seed `chronograph.recents` v1 and `chronograph.pins`, then write a 10-item recents list into storage in the page (what a 1.12 tab does); the pins are still shown first (positive control: the recents cards changed). `a11y.spec.ts`: a grid with pinned and unpinned cards is axe-clean in light and dark, asserting a "Unpin" button is visible. `photo-contrast.spec.ts`: the recent-card check runs with one pinned card. Phone: Pin and Delete are each at least 44 × 44 px, and there is no horizontal scroll at 360 px with a 40-character label | `e2e/pins.spec.ts`, `e2e/recents.spec.ts`, `e2e/a11y.spec.ts`, `e2e/photo-contrast.spec.ts` (import `test` from `./fixtures`) | B4d |

No DevSecOps task: no CI, CSP, dependency or asset change, and the new key uses the existing adapter, gate and guard
pattern (T2). The usual devsecops review gates the merge. The reviewer should confirm B4c item (3): nothing pin-related
is written into `chronograph.recents`.

#### B7: Editable preset chips (backlog B7; contract 1.13.0; ADR 0009; design 2.1, 3.4a, 5, T2)

One frontend builder, the same one as B4 or another (no backend). Each row keeps `npm run lint && npm run typecheck
&& npm run test:ci` green at 100% coverage. Negative checks each name their positive control. **Agree or drop B4 and
B7 separately** (Q25-Q27 for B4, Q28-Q30 for B7). B7a ∥ B4a. B7a's storage part edits the same files as B4b, so it
starts after B4b has merged (or after BDa if B4 is dropped). B7b needs B7a. B7c needs B7a and, if B20 is agreed,
B20b (same SettingsDialog files). B7d needs B7b and B7c.

| ID | Task: one output | Check | Files | Depends |
|---|---|---|---|---|
| B7a ∥ | **Pure rules and storage**: `src/domain/presets.ts` (`MAX_PRESETS`, `DEFAULT_PRESETS`, `addPreset`, `editPreset`, `removePreset`, `presetText`); `presetsKey` in `keys.ts`; `'chronograph.presets'` in `PersistedKey['key']` and `KEY_NAMES`; ErrorBoundary also resets it; the `presets.*` fixtures of design 5 | `npx vitest run src/domain/presets.test.ts src/storage tests/contract src/components/ErrorBoundary`, with: **(1)** `addPreset` appends with `newId()`; returns `'duplicate'` for `Tea 4m` when `tea 4m` exists and `'full'` at 8 (positive control: a new spec at 7 succeeds); `editPreset` keeps id and position, allows re-saving the same spec on itself and returns `'duplicate'` against another preset; `removePreset` with an unknown id returns the same list (`toBe`); inputs frozen. **(2)** `presetText` re-parses with `parseDuration` to the same label and seconds for `tea 4m`, `25m`, `1:30`, `1h15`, `tea 5 5m` and a 40-code-point emoji label. **(3)** `DEFAULT_PRESETS` is 60, 180, 300, 600, 1500 s, label null, and each id passes the UUID guard. **(4)** Conformance: every `presets.*` fixture agrees between Ajv (`PresetsV1`) and `presetsKey.decode`; `presets.empty.json` decodes to `[]` (positive control: an absent key reads `DEFAULT_PRESETS`); a storage event for `chronograph.presets` reaches a listener; with v2 stored a write leaves it byte-identical (positive control: v1 is overwritten). **(5)** "Reset saved data" removes it (positive control: seeded before) | `src/domain/presets.ts`, `src/domain/presets.test.ts`, `src/storage/keys.ts`, `src/storage/keys.test.ts`, `src/storage/appStorage.ts`, `src/storage/appStorage.test.ts`, `tests/contract/storage.contract.test.ts`, `tests/contract/fixtures/storage/*/presets.*.json`, `src/components/ErrorBoundary/ErrorBoundary.tsx`, `src/components/ErrorBoundary/ErrorBoundary.test.tsx` | contract 1.13.0 committed; B4b merged if B4 is agreed |
| B7b | **Store, hook and chips**: `createPresetsStore`, `usePresets`, `AppServices.presets`; PresetChips renders `items` | `npx vitest run src/presets src/components/Recents src/app/services.test.tsx tests/theme/tokens-usage.test.ts`, with a MemoryBackend and a `storage.write` spy: no key stored gives the five built-in chips named "1 min" … "25 min", `isDefault` true and no write at boot (existing users unchanged); `add` writes once and a chip "tea · 4 min" appears last; a `'duplicate'` or `'full'` result writes nothing (positive control: the successful add wrote); `restoreDefaults` removes the key and `isDefault` becomes true; a second store on the same backend adopts an event without writing; clicking "tea · 4 min" calls `start({label:'tea', durationSeconds:240})` and focuses the countdown; with `[]` stored no `ul[aria-label="Presets"]` is rendered (positive control: with one preset it is); a label `<img src=x onerror=alert(1)>` renders as text with no `img` element; the chip has `title` with the full text; CSS tokens only | `src/presets/presetsStore.ts`, `src/presets/presetsStore.test.ts`, `src/presets/usePresets.ts`, `src/app/services.ts` (or where `AppServices` is built), `src/app/createBrowserServices.ts`, `src/test/fakes/services.tsx`, `src/app/services.test.tsx`, `src/components/Recents/PresetChips.tsx`, `src/components/Recents/Recents.module.css`, `src/components/Recents/Recents.test.tsx` | B7a |
| B7c | **Settings "Presets" editor** (design 3.4a) | `npx vitest run src/components/SettingsDialog tests/theme/tokens-usage.test.ts`, with: the group named "Presets" comes after "Progress bar" (or Theme if B20 is dropped) and before Credits; rows in order with "Edit 1 min" and "Remove 1 min"; typing `tea 4m` shows "tea · 4 min" in the hint and Enter adds it, clears the input and keeps focus; `tea` alone shows "Add a time, like 5m, 1:30 or 1h15", sets `aria-invalid` and writes nothing (positive control: the valid add wrote); `Tea 4m` gives "Already a preset"; at 8 the input and button are `aria-disabled` with "Up to 8 presets. Remove one to add another."; Edit opens a focused input labelled "Edit tea, 4 min" with value `presetText`, Enter saves and focus returns to Edit; Esc in it cancels, the dialog is still open (`open` attribute) and focus returns to Edit (positive control: Esc on the dialog's Close button closes it); Remove moves focus by the 3.4a rule; "Restore default presets" exists only when customised and, when clicked, restores the five and focuses "New preset"; every button is at least 44 px (`--target-min` class) | `src/components/SettingsDialog/SettingsDialog.tsx`, `src/components/SettingsDialog/PresetsEditor.tsx`, `src/components/SettingsDialog/SettingsDialog.module.css`, `src/components/SettingsDialog/PresetsEditor.test.tsx`, `src/components/SettingsDialog/SettingsDialog.test.tsx` | B7a; B20b if B20 is agreed |
| B7d | **E2E, desktop and phone** | `npx playwright test e2e/presets.spec.ts e2e/a11y.spec.ts e2e/photo-contrast.spec.ts`: a fresh profile shows the five built-in chips (positive control for the next steps); in Settings add `tea 4m`, remove `1 min`, edit `25 min` to `focus 50m`, then close: the chips read "3 min", "5 min", "10 min", "focus · 50 min", "tea · 4 min"; click "tea · 4 min": the timer runs with label "tea" and a recent card "Restart tea 4 min" appears; reload: same chips; a second page in the same context shows them without reload; remove all: no Presets list on the page; "Restore default presets": the five return. **Older tab:** with `chronograph.presets` stored, writing `chronograph.settings` v1 and `chronograph.recents` v1 from the page (what a 1.12 tab does) leaves the presets string byte-identical. `a11y.spec.ts`: Settings open with the editor in a row-edit state is axe-clean in light and dark. Phone: the chips, Edit, Remove and Add are each at least 44 × 44 px, and there is no horizontal scroll at 360 px with a 40-character label | `e2e/presets.spec.ts`, `e2e/a11y.spec.ts`, `e2e/photo-contrast.spec.ts` (import `test` from `./fixtures`) | B7b, B7c |

No DevSecOps task: no CI, CSP, dependency or asset change. New text input goes through the existing parser and label
normaliser (T2). The usual devsecops review gates the merge.

#### B25 and B24: Audio session only while sounding, sound check (backlog B25, B24; contract 1.14.0; ADR 0010; design 2, 2.1, 3.6, 3.13, T11, T17, T18)

One frontend builder (no backend). Each row keeps `npm run lint && npm run typecheck && npm run test:ci` green at 100%
coverage. Negative checks each name their positive control. **Agree or drop B25 and B24 separately** (Q31, Q32 and
Q35 for B24; Q33 and Q34 for B25). B25a and B24a can run together (∥): they share no file. B25b needs B25a. B24b
needs B24a and B25b, because both edit `createBrowserServices.ts` and the fake services. B24c needs B24b. B24d needs
B24b and B24c. B25c, the iPhone checklist, needs B25b and B24c (S0, S5 and S8 use the B24 UI). If B24 is dropped,
B25c skips S0 and S8, and S5 checks only the alert hint. No storage change, so there are no fixtures. PLAN.md is not
touched.

| ID | Task: one output | Check | Files | Depends |
|---|---|---|---|---|
| B25a ∥ | **Session policy in the audio service** (3.13.2): `session` and `sessionPolicy` deps, `setArmed`, the "wanted" rules; `prepareSession` removed | `npx vitest run src/audio/audioService.test.ts`, with a recording port and the FakeAudioContext writing to one ordered log (`createContext`, `silent source`, `resume`, `loop start`, `preview start`, `claim`, `release`). **(1)** `on-sound`, idle: `unlock()` from locked logs `createContext, silent source, resume` and no `claim` or `release` (positive control: item 2 in the same harness logs `claim`). **(2)** Ring on a running ready context: `claim` before `loop start`; on an `interrupted` context, `claim, resume, loop start` in that order; `stop()` logs `release` once and a second `stop()` logs nothing. **(3)** Ring while locked: `startLoop` logs `claim` with no context; the next `unlock()` then logs `createContext, silent source, resume, loop start` with no second `claim`; `stop()` logs `release`. **(4)** Preview from locked: `claim, createContext, silent source, resume` all before the first await (as the existing order test); the source's `onended` logs `release`; an unknown id logs `claim` then `release` and no `preview start`; preview A then B: A's `onended` logs nothing and B's logs `release` (positive control); a preview while ringing logs no `claim`, its `onended` no `release`, and the later `stop()` exactly one `release`. **(5)** `on-sound` ignores `setArmed(true/false)`: nothing logged (positive control: the same calls under `while-armed` log). **(6)** `while-armed`: `setArmed(true)` with a ready context logs `claim, silent source, resume`, and with no context only `claim`; a repeated `setArmed(true)` logs nothing; a ring then `stop()` while armed logs no `release`; `setArmed(false)` then logs `release`; `setArmed(false)` while the loop plays logs nothing, and the later `stop()` logs `release`. **(7)** A held claim when `createContext` returns null: status `unsupported`, `release` once, then `startLoop`, `preview`, `setArmed` and `unlock` log nothing more. **(8)** Property test, seeded, 200 random calls of `startLoop`, `stop`, `preview`, `onended`, `setArmed`, `unlock` under each policy: the port log alternates `claim`/`release` starting with `claim`, and every `loop start` and `preview start` comes while claimed. **(9)** Without a `session` dep, every other existing test passes unedited | `src/audio/audioService.ts`, `src/audio/audioService.test.ts`, `src/test/fakes/services.tsx` (`setArmed` on the recording fake) | contract 1.14.0 committed |
| B25b | **Browser port and root wiring**: `createAudioPorts(win).session`, `AUDIO_SESSION_POLICY = 'while-armed'` (until B25c), the optional `{ sessionPolicy }` argument, `setArmed` fed from `timer.subscribe` and removed on `dispose` | `npx vitest run src/app/createBrowserServices.test.ts`: **(1)** with a stub `navigator.audioSession` whose `type` is an accessor with a setter spy, starting `'auto'`: `claim()` sets `'playback'`; a second `claim()` makes no set call; `release()` sets `'auto'`. **(2)** With no `audioSession`, neither throws; with a setter that throws, neither throws (positive control: the spy shows the setter was called). **(3)** `AUDIO_SESSION_POLICY` is `'on-sound'` or `'while-armed'`. **(4)** `createBrowserServices(win, { sessionPolicy })` with fake timers and an `AudioContext` stub: under `'while-armed'`, right after `services.timer.start({label:null, durationSeconds:1})` the type is `'playback'`, and after `stop()` it is `'auto'`; under `'on-sound'` it stays `'auto'` after start (positive control: the `'while-armed'` run), becomes `'playback'` when 1 s elapses and the ring starts, and `'auto'` after `stop()`. **(5)** After `services.timer.dispose()`, the stub's set count no longer changes on a later status change (subscription removed). **(6)** The existing `prepareSession` tests are replaced by (1) and (2) | `src/app/createBrowserServices.ts`, `src/app/createBrowserServices.test.ts` | B25a |
| B24a ∥ | **Pure detection**: `src/platform/device.ts` (`DeviceTraits`, `detectDevice`) and `src/audio/soundCheck.ts` (`soundCheck`, `SOUND_CHECK_DELAY_MS`, types), exactly as contract 1.14.0 | `npx vitest run src/platform/device.test.ts src/audio/soundCheck.test.ts`: **(1)** `detectDevice` table: iPhone Safari 17 UA gives `appleTouch` and `mobile`; iPhone Chrome (`CriOS`) the same; iPadOS desktop mode (`Macintosh` UA, platform `MacIntel`, `maxTouchPoints` 5) gives `appleTouch` (positive control: the same with `maxTouchPoints` 0, a Mac, gives false); Android Chrome gives `mobile` but not `appleTouch`; `userAgentData.mobile: true` gives `mobile`; desktop Chrome and Firefox give all false; `audioSession` follows presence of the property. **(2)** `soundCheck`: for each id, one input where only its condition holds returns exactly that item, and the same input with the condition flipped returns `[]` (paired positive and negative cases). `unsupported` suppresses `locked`, `volume-zero`, `ios-silent-switch` and `apple-volume-hint`, but not `mobile-background` or `notifications-blocked`. With every condition true, the ids come in declaration order. Every `text` equals the 3.13.3 table, copied into the test as literals. Inputs are frozen, and the same input gives deep-equal output | `src/platform/device.ts`, `src/platform/device.test.ts`, `src/audio/soundCheck.ts`, `src/audio/soundCheck.test.ts` | contract 1.14.0 committed |
| B24b | **`AppServices.device` and the notice** (2.1, 3.13.3) | `npx vitest run src/components/CountdownBlock src/app tests/theme/tokens-usage.test.ts`, with the harness (fake scheduler, settable audio status, a `device` field, an `announce` spy): **(1)** Volume 0, audio ready, desktop device: start a timer; no `sound-check-notice` at 999 ms; at 1000 ms one `li[data-check="volume-zero"]` with the exact text, and `announce` called once with "Sound check: The alarm volume is 0%, so the alarm will be silent." **(2)** Volume 70, ready, desktop, notifications off: no notice at 1000 ms (positive control: item 1). **(3)** Audio locked at start and ready at 500 ms: no `locked` line at 1000 ms (positive control: still locked at 1000 ms shows it). **(4)** Dismiss: the button's name is "Dismiss sound check" and it has the 44 px `.button` class; clicking it hides the notice and focuses the CountdownBlock section; stop and start again with volume still 0 shows nothing; then `notificationsEnabled` with permission `denied` shows only `notifications-blocked` (positive control that dismissal is per id). **(5)** Live: while shown, raising the volume removes the line and hides the notice without an announcement; setting 0 again shows and announces it. **(6)** Pause and Resume keep it; Stop hides it; ringing hides it; a boot with a restored running timer and locked audio shows `locked` at 1000 ms; an `appleTouch` device with `audioSession` lists `mobile-background` then `apple-volume-hint`. **(7)** `createBrowserServices` sets `device` from `detectDevice(win.navigator)`. **(8)** The CSS uses tokens only | `src/app/services.tsx`, `src/app/createBrowserServices.ts`, `src/app/createBrowserServices.test.ts`, `src/test/fakes/services.tsx`, `src/components/CountdownBlock/SoundCheckNotice.tsx`, `src/components/CountdownBlock/CountdownBlock.tsx`, `src/components/CountdownBlock/CountdownBlock.module.css`, `src/components/CountdownBlock/SoundCheckNotice.test.tsx` | B24a, B25b |
| B24c | **Settings "Sound check" and volume text** (2.1, 3.13.3) | `npx vitest run src/components/SettingsDialog tests/theme/tokens-usage.test.ts`: the block sits in the "Alarm sound" group after Volume; volume 0 lists `volume-zero`; volume 70 on a desktop device shows "Nothing found that would keep the alarm silent." and the bell sentence; `unsupported` audio shows the existing "Sound isn't available in this browser" note, no `unsupported` item and no bell sentence, but still `mobile-background` on a mobile device; enabled notifications with permission `denied` show no `notifications-blocked` item here (positive control: the B24b harness shows it in the notice); the slider's `aria-valuetext` is "0%, alarm silent" at 0 and "70%" at 70; nothing inside the block has `aria-live` or `role="status"`; tokens only | `src/components/SettingsDialog/SettingsDialog.tsx`, `src/components/SettingsDialog/SoundCheck.tsx`, `src/components/SettingsDialog/SettingsDialog.module.css`, `src/components/SettingsDialog/SettingsDialog.test.tsx` | B24b |
| B24d | **E2E, desktop and phone** | `npx playwright test e2e/sound-check.spec.ts e2e/a11y.spec.ts e2e/photo-contrast.spec.ts`: **(1)** Seed a running timer and load with no gesture; after `page.clock.runFor(1000)` the notice has `li[data-check="locked"]`; press Shift; the line and the notice go (the first assertion is the positive control). **(2)** Settings: Volume to 0 with the keyboard (Home), close, start `tea 4m`, run 1000 ms: `volume-zero` shows; Dismiss hides it and focus is on the countdown section. **(3)** iPhone emulation (`test.use` with an iPhone Safari user agent, touch, and `addInitScript` defining `navigator.audioSession = { type: 'auto' }`): the notice lists `mobile-background` then `apple-volume-hint`; without the init script, `ios-silent-switch` comes first (positive control for the detection). **(4)** Settings shows `settings-sound-check` with the same lines minus the excluded two. **(5)** `a11y.spec.ts`: the notice open in light and dark, and on a photo, is axe-clean; `photo-contrast.spec.ts` checks its text. **(6)** Phone: Dismiss is at least 44 × 44 px, and there is no horizontal scroll at 360 px with all three iPhone lines. The CSP guard sees no violation, and no request leaves the origin | `e2e/sound-check.spec.ts`, `e2e/a11y.spec.ts`, `e2e/photo-contrast.spec.ts` (import `test` from `./fixtures`) | B24b, B24c |
| B25c | **iPhone checklist and the shipped policy** (3.13.4): the policy that passed in `AUDIO_SESSION_POLICY`, and the results in the PR description | The user runs S0-S8 on a real iPhone (iPad too if available) for the chosen policy, and every step passes; the PR lists device, iOS version, policy and each result. Without this the PR ships `'while-armed'` (the B25b default until then). The reviewer confirms the constant matches the recorded policy | `src/app/createBrowserServices.ts` (one constant), PR description | B25b, B24c |

No DevSecOps task: no CI, CSP, dependency, asset or storage change. The usual devsecops review gates the merge. The
reviewer should check that the B25a order tests cover T17, and that the B25c evidence on the PR matches
`AUDIO_SESSION_POLICY`. After merge, the architect sets ADR 0010's status from that evidence.

#### B8: Second restart shortcut that works on Linux (backlog B8; contract 1.15.0; design 1, 2.1, 2.3, 2.3.1, 10, T11, T18; resolves Q7)

One frontend builder (no backend). Each row keeps `npm run lint && npm run typecheck && npm run test:ci` green at 100%
coverage. Negative checks each name their positive control. B8a and B8b can run together (∥): they share no file. B8c
needs both. B8d needs B8b and can run alongside B8c (∥), since they share no file. B8e needs B8c and B8d, and B8f needs
B8e. No storage change, so there are no fixtures and no ADR. If the user answers Q36 "keep Alt+1-0 everywhere", drop
`altDigitsTaken` and `ShortcutContext.altDigits` from 1.15.0 before B8a lands: B8b then has nothing to do,
`restartKeyShortcuts` loses its second parameter, and every "taken" case below goes. PLAN.md is not touched.

| ID | Task: one output | Check | Files | Depends |
|---|---|---|---|---|
| B8a ∥ | **Pure rules**: `resolveShortcut` with `ShortcutContext.altDigits` and the B8 rows of 2.3; `restartKeyShortcuts` (contract 1.15.0) | `npx vitest run src/input/shortcuts.test.ts`: **(1)** Alt+Shift with `code` `Digit1`..`Digit9`, `Digit0` gives `restartRecent` 0..8, 9, for each `key` value `!`, `⁄`, `1` and `&` (US, Mac, AZERTY), each target (`other`, `interactive`, `text-input`, `command-bar`) and each status, with `altDigits` both true and false. **(2)** Plain Alt with `Digit1`: `restartRecent` 0 when `altDigits` is true; `null` when false (positive control: the same event with `altDigits` true, and Alt+Shift+`Digit1` with `altDigits` false, both restart). **(3)** `null` for Alt+Shift+`Digit1` with `repeat`, with `isComposing`, with `modalOpen`, with `ctrlKey` (Windows AltGr+Shift), with `metaKey`; for Alt+Shift with `code` `Numpad1` and `key` `1`; and for Alt+Shift+`KeyA` (positive control: item 1). **(4)** Shift+`Digit1` with no Alt, target `other`: `focusBar` with `!` (type anywhere is unchanged). **(5)** `restartKeyShortcuts`: 0 gives `"Alt+Shift+1 Alt+1"` / `"Alt+Shift+1"`; 8 gives `…9`; 9 gives `"Alt+Shift+0 Alt+0"` / `"Alt+Shift+0"`; -1, 10, 1.5 and `NaN` give `null`. **(6)** Every earlier case passes with `altDigits: true` added to its context and no other edit | `src/input/shortcuts.ts`, `src/input/shortcuts.test.ts` | contract 1.15.0 committed |
| B8b ∥ | **Detection**: `DeviceTraits.altDigitsTaken` in `detectDevice` (contract 1.15.0) | `npx vitest run src/platform/device.test.ts src/app`: true for Ubuntu Firefox (`X11; Ubuntu; Linux x86_64`), Linux Chrome (`X11; Linux x86_64`), FreeBSD Firefox (`X11; FreeBSD amd64`), ChromeOS (`X11; CrOS x86_64`) and Android Chrome (`Linux; Android 14`); false for Windows Chrome, Firefox and Edge, macOS Safari, Chrome and Firefox, iPhone Safari and the iPadOS desktop user agent (positive control: the Linux cases), and for jsdom's lower-case `(linux)` (the match is case-sensitive, so tests never depend on jsdom's own user agent). The three existing fields give the same values on the existing table. The fake services default `altDigitsTaken` to false, and `createBrowserServices` still passes `detectDevice(win.navigator)` | `src/platform/device.ts`, `src/platform/device.test.ts`, `src/test/fakes/services.tsx`, `src/app/createBrowserServices.test.ts` (only if it compares the whole `device` object) | contract 1.15.0 committed |
| B8c | **Wiring**: `useGlobalShortcuts` passes `altDigits = !device.altDigitsTaken`; RecentsGrid's Restart buttons use `restartKeyShortcuts` | `npx vitest run src/input src/components/Recents src/app/App.test.tsx`, on the harness with three recents and a listener on `window` (bubble phase, after the app's) recording `defaultPrevented`: **(1)** `altDigitsTaken` false: Alt+`Digit1` and Alt+Shift+`Digit1` on `document.body` each start card 1's timer, and both events are `defaultPrevented`. **(2)** `altDigitsTaken` true: Alt+`Digit1` leaves the timer idle and the event is not `defaultPrevented`; Alt+Shift+`Digit1` in the same harness starts card 1 and is prevented (positive control). **(3)** Alt+Shift+`Digit2` with the bar focused starts card 2 and is prevented. **(4)** With 10 cards, the Restart buttons carry `"Alt+Shift+1 Alt+1"` … `"Alt+Shift+0 Alt+0"` in screen order, and `"Alt+Shift+1"` … when taken; after pinning the third card, its Restart button carries `"Alt+Shift+1 Alt+1"` (positive control: before the pin, another card did). **(5)** Preset chips still have no `aria-keyshortcuts`, and the existing "map to recents only" test passes | `src/input/useGlobalShortcuts.ts`, `src/input/useGlobalShortcuts.test.tsx`, `src/components/Recents/RecentsGrid.tsx`, `src/components/Recents/Recents.test.tsx`, `src/app/App.test.tsx` | B8a, B8b |
| B8d ∥ | **Settings "Keyboard shortcuts"** (2.3 table, exact text) | `npx vitest run src/components/SettingsDialog tests/theme/tokens-usage.test.ts`: the `details` with `data-testid="keyboard-shortcuts"` comes after the Presets group and before Credits, is closed on open, and its summary reads "Keyboard shortcuts"; with `altDigitsTaken` false the `dt`/`dd` pairs are exactly the six rows of 2.3, in order; with true, the `Alt+1 to 9, 0` row is absent and the other five are unchanged (positive control: present with false); every key in a `dt` is its own `kbd`; the note `p` has the exact text; nothing inside has `aria-live` or `role="status"`; the summary has a class that sets `min-block-size: var(--target-min)`; CSS uses tokens only | `src/components/SettingsDialog/KeyboardShortcuts.tsx`, `src/components/SettingsDialog/KeyboardShortcuts.test.tsx`, `src/components/SettingsDialog/SettingsDialog.tsx`, `src/components/SettingsDialog/SettingsDialog.module.css` | B8b |
| B8e | **E2E, desktop and phone** | `npx playwright test e2e/shortcuts.spec.ts e2e/recents.spec.ts e2e/pins.spec.ts e2e/a11y.spec.ts`: **(1)** `recents.spec.ts` and `pins.spec.ts` pin a Windows desktop user agent with `test.use` for their Alt tests (CI's headless user agent has `Linux`), and pass otherwise unedited. **(2)** `shortcuts.spec.ts`, Windows user agent: Alt+Shift+Digit1 on the page restarts card 1; in the bar after typing `tea`, Alt+Shift+Digit2 restarts card 2 and the input still reads `tea` (positive control: Shift+Digit2 in the bar appends `@`); with the third card pinned, Alt+Shift+Digit1 restarts it and the card order is unchanged. **(3)** Linux Firefox user agent (`Mozilla/5.0 (X11; Linux x86_64; rv:…) Gecko/20100101 Firefox/…`): Alt+Digit1 leaves the timer idle, and a `window` bubble listener added by the test records `defaultPrevented === false`; Alt+Shift+Digit1 records `true` and the timer runs (positive control); the first Restart button has `aria-keyshortcuts="Alt+Shift+1"`; the Settings list has no `Alt+1 to 9, 0` row (positive control: it has one under the Windows user agent). **(4)** `a11y.spec.ts`: Settings with Keyboard shortcuts open is axe-clean in light and dark. **(5)** Phone: no key presses; with Keyboard shortcuts open there is no horizontal scroll at 360 px. The CSP guard sees no violation | `e2e/shortcuts.spec.ts`, `e2e/recents.spec.ts`, `e2e/pins.spec.ts`, `e2e/a11y.spec.ts` (import `test` from `./fixtures`) | B8c, B8d |
| B8f | **Real-browser checklist** (2.3.1): results in the PR description | The user runs K1-K10 with default settings; K1-K4 and K6 pass, and the PR lists for each row the OS and version, browser and version, layout, and the result (pass, fail or not run). If K1, K3, K4 or K6 fails, B8 doesn't merge and the binding goes back to the architect. The reviewer confirms the record is on the PR | PR description | B8e **Changed by the user, 2026-12-14: no Linux machine is available, so B8f is not a merge gate. B8 merges on the automated checks and the cited evidence; the PR records K1-K10 as "not run", and any Linux report later goes to the architect.** |

No DevSecOps task: no CI, CSP, dependency, asset or storage change, and no new input reaches the parser. The usual
devsecops review gates the merge; the reviewer should check that B8c item (2) and B8e item (3) assert
`defaultPrevented === false` with their positive controls, and that the B8f record is on the PR.

#### B10: Rename a recent timer (backlog B10; contract 1.16.0; design 2, 2.1, 2.2, 2.3, 3.4, 3.4b, 4, 5, T2, T3, T11; Q40-Q43)

One frontend builder (no backend). Each row keeps `npm run lint && npm run typecheck && npm run test:ci` green at 100%
coverage. Negative checks each name their positive control. B10a and B10b can run together (∥): they share no file.
B10c needs B10b. B10d needs B10a and B10c, and it edits `RecentsGrid.tsx` and `Recents.test.tsx` like B8c, so it
starts after the B8 build (PR #46) has merged. B10e needs B10d. No storage change, so no fixtures, and no ADR (no key,
schema, dependency or hard-to-reverse change). PLAN.md is not touched.

| ID | Task: one output | Check | Files | Depends |
|---|---|---|---|---|
| B10a ∥ | **Name rules**: `LabelError`, `LabelCheck`, `checkLabel` in `duration.ts`, exactly as contract 1.16.0 | `npx vitest run src/domain/duration.test.ts`, with: **(1)** a table: `tea` gives ok `tea`; `  Tea   time ` gives `Tea time`; `''`, `'   '` and U+200B alone give ok null; `te`U+202E`a` gives `tea`; `👨‍👩‍👧‍👦` and `🏴󠁧󠁢󠁳󠁣󠁴󠁿` are kept unchanged; `5m` gives ok `5m` and `tea 4m` gives ok `tea 4m` (no duration is read); a 40-code-point name containing `👨‍👩‍👧‍👦` is ok and one more code point gives `label-too-long`; 81 BMP code points and `'a'.repeat(161)` give `input-too-long`; 80 astral emoji (160 code units) give `label-too-long`, not `input-too-long` (positive control that the pre-check lets 160 units through). **(2)** Same rules as the bar: for each of at least 20 fixed digit-free names of 1 to 77 code points and at most 157 code units, so the appended ` 5m` never trips the bar's input limits (bidi, ZWJ, tag sequences, emoji, runs of spaces, 40 and 41 code points), `parseDuration(name + ' 5m')` is ok with label X exactly when `checkLabel(name)` is ok with X, and gives `label-too-long` exactly when `checkLabel` does; the list holds at least one ok and one `label-too-long` case. **(3)** Every ok non-null label L satisfies `normaliseLabel(L) === L`, is 1..40 code points, and `checkLabel(L)` returns L again. **(4)** A 10 000-character input and 80 code points of mixed U+200D, spaces and U+E0020 each return in under 50 ms | `src/domain/duration.ts`, `src/domain/duration.test.ts` | contract 1.16.0 committed |
| B10b ∥ | **Pure rename**: `renameTimer` in `recents.ts`, exactly as contract 1.16.0 | `npx vitest run src/domain/recents.test.ts`, with frozen inputs: **(1)** every row of the 3.4b table, asserting the ids, labels, `lastUsedAtMs`, order and pin order of both lists. **(2)** The same object (`toBe`) for an unknown id, the exact current label, a recent hidden by a pin (once by id, once by merge key), the label `te`U+202E`a`, a 41-code-point label and `''` (empty string, not null); positive control: `tea` on the same lists returns a new object. **(3)** The list that didn't change keeps its reference: a recent renamed with no pin involved keeps `pinned`; a pin renamed with nothing to remove from recents keeps `recents`. **(4)** A case-only rename (`Tea` to `tea`) changes the label and keeps id, place and every other item. **(5)** For every changed result in (1), `recentsKey.decode(recentsKey.encode(result.recents))` and `pinsKey.decode(pinsKey.encode(result.pinned))` deep-equal the lists (positive control: a hand-built list with a later merge-key duplicate decodes shorter, so this check can fail). **(6)** A seeded loop (no new dependency) of 500 random lists (labels from `tea`, `Tea`, `tae`, null; durations 180 and 240; 0-4 pins, 0-10 recents, valid to start with), a random id from either list, and a random label: the result passes (5), has no more items than the input in total, only ids from the input, and every surviving recent keeps its `lastUsedAtMs` | `src/domain/recents.ts`, `src/domain/recents.test.ts` | contract 1.16.0 committed |
| B10c | **Store and hook**: `RecentsStore.rename`; `useRecents().rename` returning `RenameResult` with its announcements | `npx vitest run src/recents src/app/services.test.tsx`, on a MemoryBackend with a `storage.write` spy: **(1)** renaming a recent returns true, the spy sees only `recentsKey`, and the snapshot is a new array with the new label at the same index. **(2)** Renaming a pin that merges with a recent: the spy sees `recentsKey` then `pinsKey`, in that order; a pin rename with nothing to remove writes only `pinsKey`. **(3)** The same label or an unknown id returns false, writes nothing, and `getSnapshot()` keeps its reference (positive control: item 1). **(4)** A second store on the same backend adopts both events of (2) without writing; after only the first event it still shows the pin (old name) and no two cards with the same merge key. **(5)** After every operation the stored `chronograph.recents` validates against `RecentsV1` (Ajv) and decodes with `recentsKey` to the store's lists. **(6)** The running timer keeps its name: with `tae 4m` started from its card and running, `rename(id, 'tea')` leaves the `chronograph.active` raw string byte-identical and `timer.getSnapshot().state.timer.label` `tae` (positive control: the card now reads `tea`). **(7)** `useRecents().rename` returns `'renamed'` and announces exactly "Renamed to tea, 4 min" once; a blank rename (null) announces "Renamed to 4 min"; a collision returns `'merged'` and announces "Merged with coffee, 4 min" (the other card's name); the same label and an unknown id return `'unchanged'` and announce nothing (positive control: the same harness's spy recorded the rename) | `src/recents/recentsStore.ts`, `src/recents/recentsStore.test.ts`, `src/recents/useRecents.ts`, `src/app/services.test.tsx` | B10b |
| B10d | **Rename button, card layout and RenameDialog** (2.1, 3.4b) | `npx vitest run src/components/Recents tests/theme/tokens-usage.test.ts`, with the `showModal` polyfill the SettingsDialog tests use: **(1)** each card's buttons come in DOM order Restart, Rename, Pin, Delete; Rename is named "Rename tea, 4 min" (unlabelled: "Rename 4 min"), has `title="Rename"` and `id="recent-rename-<id>"`, and its `svg` has `aria-hidden="true"`, `focusable="false"`, `fill="none"` and no `<title>`. **(2)** Clicking it opens a `dialog` named "Rename timer" with the `open` attribute; the textbox named "Name" has value `tea`, has focus, and `selectionStart` 0 and `selectionEnd` 3; its description includes "The time stays 4 min." and "tea · 4 min". **(3)** Hints, exact: `Tea time` gives "Tea time · 4 min"; an empty field gives "4 min, no name"; 41 characters give "Name up to 40 characters"; the name of another 4-min card gives "Matches another card, coffee · 4 min. Saving merges them.". **(4)** Enter with a valid name closes the dialog, the card reads the new name in the same place, focus is on its Rename button, the announce spy has "Renamed to …", and the MemoryBackend holds the new label; in the merge case the card count drops by one and focus is on the surviving card's Rename button. **(5)** Enter with 41 characters sets `aria-invalid="true"`, keeps the dialog open and focus in the field, and the write spy sees nothing (positive control: item 4 wrote). **(6)** Esc (`cancel`) and the Cancel button each close with no write and focus on the same Rename button. **(7)** While open, a second store on the same backend deletes the card: the dialog closes and focus is on the "Recent" heading; when it renames the card instead, the field keeps the typed text. **(8)** A label `<img src=x onerror=alert(1)>` gives the name "Rename <img src=x onerror=alert(1)>, 4 min", the dialog shows it as field text and hint text, and there is no `img` element in the grid or dialog. **(9)** CSS text: outside any media query `.card` has `flex-direction: column` and `.actions` has no `position: absolute`; `.rename` uses `--target-min`; tokens only (`tokens-usage`) | `src/components/Recents/RecentsGrid.tsx`, `src/components/Recents/RenameDialog.tsx`, `src/components/Recents/RenameDialog.test.tsx`, `src/components/Recents/Recents.module.css`, `src/components/Recents/Recents.test.tsx` | B10a, B10c; B8 build merged |
| B10e | **E2E, desktop and phone** | `npx playwright test e2e/rename.spec.ts e2e/recents.spec.ts e2e/pins.spec.ts e2e/shortcuts.spec.ts e2e/a11y.spec.ts e2e/photo-contrast.spec.ts`, with `page.clock`: **(1)** start `tae 4m`, then `coffee 3m`; "Rename tae, 4 min", type `tea`, Enter: the dialog is gone, the second card reads "Restart tea, 4 min", focus is on "Rename tea, 4 min", and the live region reads "Renamed to tea, 4 min". **(2)** Reload: still `tea` in the second place; a second page in the same context shows it without reload. **(3)** With `tae 4m` running, renaming its card leaves `#timer-label` reading `tae` and `document.title` unchanged (positive control: the card changed). **(4)** Merge: with cards `tea 4m` and `tae 4m`, renaming `tae` to `Tea` shows "Matches another card, tea · 4 min. Saving merges them." before Save; after Save there is one 4-min card and the live region reads "Merged with tea, 4 min" (positive control: the card count before). **(5)** Pin `tae`, rename it to `tea`: it is still first, named "Unpin tea, 4 min". **(6)** A blank name saves "Restart 4 min". **(7)** Esc leaves the stored `chronograph.recents` string byte-identical and focus on the Rename button (positive control: Save in item 1 changed it). **(8)** While the dialog is open, Alt+Shift+Digit1 doesn't start a timer (no user-agent pin needed: Alt+Shift works on every platform); after closing, the same key starts card 1 (positive control). **(9)** The stored recents keep every `lastUsedAtMs` and order across a rename (parsed from the page's `localStorage`). **(10)** `recents.spec.ts`, `pins.spec.ts` and `shortcuts.spec.ts` pass unedited with the new card layout. **(11)** `a11y.spec.ts`: the grid with Rename buttons, and the open dialog with an error hint, axe-clean in light and dark; `photo-contrast.spec.ts`: the recent-card check passes with the action row under the text. **(12)** Phone: Rename, Pin, Delete, Save and Cancel are each at least 44 × 44 px, and there is no horizontal scroll at 360 px with a 40-character name on a card and in the open dialog. The CSP guard sees no violation | `e2e/rename.spec.ts`, `e2e/a11y.spec.ts`, `e2e/photo-contrast.spec.ts` (import `test` from `./fixtures`) | B10d |

No DevSecOps task: no CI, CSP, dependency, asset or storage change. The new text input goes through the same label
rules as the command bar (T3). The usual devsecops review gates the merge; the reviewer should check that B10b item
(5) round-trips every changed list through the unchanged guards, and B10a item (2) ties `checkLabel` to the bar's rules.

#### B12: Clear recent timers (backlog B12; contract 1.17.0; design 2, 2.1, 2.2, 2.3, 3.4, 3.4c, 4, 5, T2, T11; Q44-Q48)

One frontend builder (no backend). Each row keeps `npm run lint && npm run typecheck && npm run test:ci` green at 100%
coverage. Negative checks each name their positive control. B12a and B12b can run together (∥): they share no file.
B12c needs both. B12d needs B12c, and B12e needs B12d. No storage change, so no fixtures, and no ADR (nothing hard to
reverse). If Q44 is answered "pins too", only B12a's rule and the dialog text change (pins become `[]` as well, and the
store also removes `chronograph.pins`, recents first). If Q47 is answered no, drop B12b and B12e item (6). PLAN.md is not
touched.

| ID | Task: one output | Check | Files | Depends |
|---|---|---|---|---|
| B12a ∥ | **Pure rule**: `clearRecents` in `recents.ts`, exactly as contract 1.17.0 | `npx vitest run src/domain/recents.test.ts`, with frozen inputs: **(1)** 3 recents and 2 pins give a new object whose `pinned` is the same reference (`toBe`) and whose `recents` is `[]`; `visibleCards` of it is the 2 pins only. **(2)** Empty recents with pins, and both empty, return the same object (`toBe`) (positive control: item 1 returns a new one). **(3)** 10 pins and 4 recents (all hidden by the cut): `recents` becomes `[]` and `visibleCards` is unchanged in content | `src/domain/recents.ts`, `src/domain/recents.test.ts` | contract 1.17.0 committed |
| B12b ∥ | **Wake re-read** (3.4c, Q47): `createRecentsStore` takes `visibility`; `createBrowserServices` and the fake services pass theirs | `npx vitest run src/recents src/app/createBrowserServices.test.ts src/app/services.test.tsx`, with a MemoryBackend, FakeVisibility and a `storage.write` spy: **(1)** set the backend's `chronograph.recents` raw string directly (no `storage` event): the snapshot still shows the old cards (positive control that the store hasn't seen it); fire a wake: the snapshot shows the new list, listeners are notified once, and the spy saw no write. **(2)** The same with `chronograph.pins` only: the new pins show and the recents list keeps its reference. **(3)** A wake with nothing changed keeps `getSnapshot()`'s reference and notifies nobody (positive control: item 1 notified). **(4)** A wake after the backend's recents key was removed shows the pins only. **(5)** A wake with an invalid or `{version:2,…}` recents value stored adopts `[]` and writes nothing (the same read pipeline). **(6)** `createBrowserServices` passes its `visibility` (a wake there re-reads; the existing services test harness covers it) | `src/recents/recentsStore.ts`, `src/recents/recentsStore.test.ts`, `src/app/createBrowserServices.ts`, `src/app/createBrowserServices.test.ts`, `src/test/fakes/services.tsx`, `src/app/services.test.tsx` | contract 1.17.0 committed |
| B12c | **Store and hook**: `RecentsStore.clear` and `canClear`; `useRecents().clear` and `canClear` with the announcement | `npx vitest run src/recents src/app/services.test.tsx`, on a MemoryBackend with `storage.write` and `storage.remove` spies: **(1)** 3 recents and 1 pin: `canClear()` is true; `clear()` returns true, the remove spy saw `recentsKey` once, the write spy saw nothing, the backend has no `chronograph.recents`, the `chronograph.pins` raw string is byte-identical, the snapshot is the pin only and `canClear()` is false. **(2)** A second `clear()` returns false and calls nothing (positive control: item 1 removed). **(3)** 10 pins and 4 hidden recents: `canClear()` is true though every card is pinned; after `clear()` a fresh store on the same backend reads recents `[]`. **(4)** With a running timer started from a card, `clear()` leaves the `chronograph.active` raw string byte-identical. **(5)** A second store on the same backend adopts the removal event (shows the pin only, `canClear()` false) and writes nothing. **(6)** With `{version:2,…}` stored for recents, `canClear()` is false, `clear()` returns false, and the raw string is byte-identical. **(7)** `useRecents().clear()` returns true and announces exactly "Recent timers cleared" once; when there is nothing to clear it returns false and announces nothing (positive control: the same harness's spy recorded the first); `useRecents().canClear` re-renders from true to false after a clear in another store on the same backend | `src/recents/recentsStore.ts`, `src/recents/recentsStore.test.ts`, `src/recents/useRecents.ts`, `src/app/services.test.tsx` | B12a, B12b (or B12a alone if Q47 drops B12b) |
| B12d | **Clear button and ClearRecentsDialog** (2.1, 2.2, 3.4c) | `npx vitest run src/components/Recents tests/theme/tokens-usage.test.ts`, with the `showModal` polyfill and an `announce` spy: **(1)** Desktop: a button named "Clear recent timers" with visible text "Clear", `title="Clear recent timers"` and `aria-haspopup="dialog"` comes after `h2#recents-heading` and before the `ol` in DOM order, outside the `h2`. It is absent in the empty state and with pins only, and present with one unpinned recent (positive control) and with 10 pins and hidden recents. **(2)** Click: a `dialog` with role `alertdialog` and the `open` attribute, named "Clear recent timers?", described by the exact 3.4c text; buttons in DOM order "Clear", "Cancel"; focus on Cancel. **(3)** Cancel, and Esc (`cancel`), each close it with no removal (remove spy), focus on the Clear button and no announcement. **(4)** Clear with one pin: the dialog is gone, only the pinned card remains, the Clear button is gone, focus is on `#recents-heading` and the spy has "Recent timers cleared" once. Without pins: the hint "Your last 10 timers will appear here" shows and focus is on that heading. With 10 pins and hidden recents (the card count doesn't change): focus is still on `#recents-heading` (positive control that focus isn't tied to a shorter list). **(5)** Phone (`useLayout` phone): the button is the first element in the sheet panel, before the `ol`; with the sheet closed it is not in the accessibility tree (`hidden`); after a clear that leaves pins, the sheet stays open and focus is on `#recents-heading`. **(6)** While the dialog is open, a second store on the same backend clears: the dialog closes, focus is on `#recents-heading`, and nothing is announced. **(7)** CSS: the Clear trigger and both dialog buttons use `--target-min`; the dialog's Clear uses `--color-danger` and `--color-on-danger`; tokens only | `src/components/Recents/ClearRecents.tsx`, `src/components/Recents/ClearRecents.test.tsx`, `src/components/Recents/RecentsArea.tsx`, `src/components/Recents/RecentsSheet.tsx`, `src/components/Recents/Recents.module.css`, `src/components/Recents/Recents.test.tsx` | B12c |
| B12e | **E2E, desktop and phone** | `npx playwright test e2e/clear-recents.spec.ts e2e/a11y.spec.ts e2e/photo-contrast.spec.ts`, with `page.clock`: **(1)** start `tea 4m`, `coffee 3m`, `rice 15m`; pin `rice`; "Clear recent timers": the alertdialog shows with focus on Cancel; Esc closes it, three cards remain, and the stored `chronograph.recents` string is byte-identical (positive control: item 2 changes it). **(2)** Clear, then Clear: one card, "Unpin rice, 15 min"; `localStorage.getItem('chronograph.recents')` is null; the `chronograph.pins` string is unchanged; focus is on the "Recent" heading; the live region reads "Recent timers cleared"; no "Clear recent timers" button. **(3)** A second page in the same context, opened before the clear, shows only the pin without reload; after a reload the first page still does. **(4)** With `tea 4m` running before the clear: afterwards `#timer-label` reads `tea`, the digits keep counting and `chronograph.active` still holds `tea`. **(5)** While the dialog is open, Alt+Shift+Digit1 doesn't start a timer (Alt+Shift works on every platform, so no user-agent pin); after Cancel the same key starts card 1 (positive control). **(6)** Stale tab (B12b): set `chronograph.recents` from the page with `localStorage.setItem` (the same document gets no `storage` event); the new card is not shown (positive control); dispatch `focus` on `window`; the card appears. **(7)** `a11y.spec.ts`: the heading row with the Clear button, and the open dialog, axe-clean in light and dark; `photo-contrast.spec.ts`: the Clear button's text on a photo. **(8)** Phone: open the sheet; the Clear button, and the dialog's Clear and Cancel, are each at least 44 × 44 px; the dialog's bottom edge is the viewport's; no horizontal scroll at 360 px with the dialog open. The CSP guard sees no violation. **(9) Screenshots are never taken inside a spec:** `e2e/clear-recents.spec.ts` has no `screenshot` or `toHaveScreenshot` call and the B12 edits to the other specs add none; `grep -n screenshot e2e/*.ts` lists only the two existing `photo-contrast.spec.ts` lines (its in-memory pixel read for contrast, which saves no file), which is the positive control that the grep works. Any screenshots for the PR are taken outside the specs | `e2e/clear-recents.spec.ts`, `e2e/a11y.spec.ts`, `e2e/photo-contrast.spec.ts` (import `test` from `./fixtures`) | B12d |

No DevSecOps task: no CI, CSP, dependency, asset or storage change, and no new input. The usual devsecops review gates
the merge; the reviewer should check that B12c item (1) shows `chronograph.pins` byte-identical and no write, and that
B12b's re-read never writes (T2, T11).

#### B9: Focus view (backlog B9; contract 1.18.0; design 2, 2.1, 2.2, 2.3, 3.14, 7, T19, 8.1; Q49-Q53)

One frontend builder (no backend). Each row keeps `npm run lint && npm run typecheck && npm run test:ci` green at 100%
coverage. Negative checks each name their positive control. B9a and B9b can run together (∥): they share no file. B9c
needs B9a. B9d and B9e both need B9c and can run together (∥): they share no file (B9e also needs B9b). B9f needs B9d
and B9e, and B9g needs B9f. No storage change, so no fixtures; no CSP change; no ADR (nothing persists, no dependency).
If Q49 is answered "hide Pause and Reset too", only B9e item (7) and 3.14.1 change. If Q50 is answered "stay in focus
view", only the store's change handler (B9c item 8) and B9f item (3) change. PLAN.md is not touched.

| ID | Task: one output | Check | Files | Depends |
|---|---|---|---|---|
| B9a ∥ | **Fullscreen port**: `FullscreenPort`, `createFullscreenPort` (contract 1.18.0, 3.14.2) | `npx vitest run src/platform/fullscreen.test.ts`, with a plain fake document object (spies for `requestFullscreen`, `exitFullscreen`, `addEventListener`, `removeEventListener`): **(1)** `available()` is true only for `fullscreenEnabled === true`; false for `false` and for a document without the property (jsdom, iPhone). **(2)** Available: `request()` calls `requestFullscreen` once with `{ navigationUI: 'hide' }`, and the spy has that call **before** the returned promise is awaited (synchronous, so the user activation is used); fulfilment resolves true, rejection resolves false, a synchronous throw resolves false; the promise never rejects. Not available: `requestFullscreen` is never called and it resolves false (positive control: the available case called it). **(3)** `isActive()`: false for `fullscreenElement` null or missing, true for an element. **(4)** `exit()` when active calls `exitFullscreen` once and resolves even when it rejects; when not active it calls nothing (positive control: the active case). **(5)** `onChange` adds a `fullscreenchange` listener, and the function it returns removes that same listener | `src/platform/fullscreen.ts`, `src/platform/fullscreen.test.ts` | contract 1.18.0 committed |
| B9b ∥ | **Token and shortcut list**: `--font-size-digits-focus` in `tokens.css` (section 7); the Settings "Keyboard shortcuts" rows of 2.3 (new Esc text, new Alt+Shift+F row) | `npx vitest run src/components/SettingsDialog tests/theme` and `grep -n "font-size-digits-focus: clamp(4.5rem, min(18vw, 32vh), 22rem)" src/theme/tokens.css` prints one line: with `altDigitsTaken` false the `dt`/`dd` pairs are exactly the seven rows of 2.3 in order, with the Esc `dd` "Stop the timer. In focus view, leave focus view instead." and `Alt+Shift+F` last with "Focus view: show only the timer. The same keys leave it."; with true the `Alt+1 to 9, 0` row is absent and the other six are unchanged (positive control: present with false); each key in the new `dt` is its own `kbd`, as in the other rows; contrast and tokens-usage tests pass | `src/theme/tokens.css`, `src/components/SettingsDialog/KeyboardShortcuts.tsx`, `src/components/SettingsDialog/KeyboardShortcuts.test.tsx` | contract 1.18.0 committed |
| B9c | **Store, hook and services**: `createFocusViewStore`, `FOCUS_VIEW_ESC_GRACE_MS`, `useFocusView`, `AppServices.focusView` (contract 1.18.0, 3.14.2, 3.14.3) | `npx vitest run src/focus src/app/createBrowserServices.test.ts src/app/services.test.tsx`, with a fake `FullscreenPort` (settable `available` and `active`, a deferred `request` promise, an `exit` spy, `emitChange()`) and a fake clock: **(1)** `enter()` returns true; right after it returns, before anything is awaited, the snapshot is `{ on: true, fullscreen: false }`, listeners were notified once and `request` was called once; resolving true gives `{ on: true, fullscreen: true }` and one more notification. **(2)** `available` false: `request` is never called and the view is on with `fullscreen: false` (positive control: item 1). **(3)** `request` resolving false leaves `{ on: true, fullscreen: false }` and never calls `exit`. **(4)** A second `enter()` returns false, makes no request and keeps the snapshot reference. **(5)** `leave()` while owning fullscreen returns true, gives `{ on: false, fullscreen: false }` and calls `exit` once; a second `leave()` returns false and calls nothing. **(6)** `leave()` before the request settles: resolving true then calls `exit` once and the snapshot stays off; resolving false calls nothing. **(7)** Already `active` before `enter()` (not ours): no request, and `leave()` calls no `exit` (positive control: item 5 did). **(8)** While on and owning, `emitChange()` with `active` false turns the view off, notifies once and calls no `exit`; `keysInFocusView()` is true at +0 ms and +999 ms and false at +1000 ms; after a `leave()` (not a fullscreen exit) it is false at once (positive control for the grace). **(9)** `emitChange()` while not owning, or with `active` still true, changes nothing (same snapshot reference). **(10)** `useFocusView()` re-renders with `on` and `fullscreen`; `toggle()` enters then leaves; it announces nothing (announce spy; App announces). **(11)** `createBrowserServices` on a jsdom window (no `fullscreenEnabled`) gives a `focusView` whose `enter()` turns on without fullscreen; the fake services default to an unavailable port and accept one in their options | `src/focus/focusViewStore.ts`, `src/focus/focusViewStore.test.ts`, `src/focus/useFocusView.ts`, `src/focus/useFocusView.test.tsx`, `src/app/services.tsx`, `src/app/createBrowserServices.ts`, `src/app/createBrowserServices.test.ts`, `src/test/fakes/services.tsx`, `src/test/fakes/fullscreen.ts` | B9a |
| B9d ∥ | **Keys**: `resolveShortcut` with `ShortcutContext.focusView`, `toggleFocusView`, `leaveFocusView` and the Esc repeat rule; `useGlobalShortcuts` passes `focusView.keysInFocusView()` at keydown and acts (contract 1.18.0, 2.3, 3.14.3) | `npx vitest run src/input`: **(1)** Alt+Shift with `code` `KeyF` and `key` `F`, `f` or `Ï` gives `toggleFocusView` for each target, each status and `focusView` true and false; `null` with `repeat`, `isComposing`, `modalOpen`, `ctrlKey` or `metaKey`; plain Alt+`KeyF` gives `null`; Shift+`KeyF` with no Alt, target `other`, gives `focusBar` `F` (positive control: type-anywhere unchanged). **(2)** Esc with `focusView` true gives `leaveFocusView` for every target, `command-bar` included, and every status, and never `stop`; the same events with `focusView` false and status running give `stop` for `text-input`, `interactive` and `other` (positive control). **(3)** Esc with `repeat` gives `null` with `focusView` true and false while running (positive control: the non-repeat event stops). **(4)** With `focusView` true, `a`, `5` and `/` on target `other` give `null` (positive control: `focusBar` with false); Space on `other` while running still gives `togglePause`; Alt+Shift+`Digit1` still gives `restartRecent` 0. **(5)** Every earlier case passes with `focusView: false` added and no other edit, except any case that expected Esc with `repeat` to stop, which is changed and named in the PR. **(6)** Hook, on the fake services with an available fake port, a running `tea 4m` and a `window` bubble listener recording `defaultPrevented`: Alt+Shift+F on `document.body` turns focus view on and calls `request`; again turns it off; both prevented. **(7)** In focus view, Esc on `body` turns it off and the timer is still running, prevented; a second Esc stops it (positive control). **(8)** Change first: enter, resolve the request, `emitChange()` with `active` false, advance 500 ms, Esc: the timer still runs and the event is prevented; advance to +1000 ms, Esc: it stops (positive control). **(9)** Keydown first: Esc, then `emitChange()`: the view is off, `exit` was called once, the timer runs. **(10)** Held Esc: one keydown then five with `repeat`: the view is off and the timer runs. **(11)** In focus view, `a` on `body` leaves the bar's value unchanged and is not prevented (positive control: outside focus view it is appended) | `src/input/shortcuts.ts`, `src/input/shortcuts.test.ts`, `src/input/useGlobalShortcuts.ts`, `src/input/useGlobalShortcuts.test.tsx` | B9c |
| B9e ∥ | **Page**: Focus view button in TopBar, FocusViewLeave, App's hidden wrappers, `data-focus-view`, announcements and focus moves, CountdownBlock in focus view (2.1, 2.2, 3.14.4) | `npx vitest run src/app src/components/TopBar src/components/FocusView src/components/CountdownBlock tests/theme/tokens-usage.test.ts`, with an `announce` spy and the fake port: **(1)** TopBar: a button named "Focus view", `id` and `data-testid` `focus-view-enter`, `title="Focus view (Alt+Shift+F)"`, `aria-keyshortcuts="Alt+Shift+F"`, before Settings in DOM order; its `svg` has `aria-hidden="true"`, `focusable="false"` and no `<title>`; a click turns focus view on. **(2)** In focus view the banner, the "New timer" form and the "Recent" region are not in the accessibility tree (`queryByRole` null) and each sits in a wrapper with `hidden`; `data-testid="app-shell"` has `data-focus-view="on"`; after leaving all three are back and the attribute is gone (positive control: present before entering). **(3)** State kept: `tea 4` typed in the bar is still there after entering and leaving; on phone layout an open recents sheet is still open. **(4)** FocusViewLeave exists only in focus view, comes before `main` in DOM order, is named "Leave focus view" with `title="Leave focus view (Esc)"` and `aria-keyshortcuts="Escape Alt+Shift+F"`; a click turns the view off. **(5)** The spy has "Focus view on" once after entering, "Focus view off" once after the Leave button, and "Focus view off" once after a fake `emitChange()` exit (positive control that this path announces too); nothing on mount. **(6)** Focus: after entering, `document.activeElement` is the CountdownBlock section; after leaving, `#focus-view-enter`; when the timer rings in focus view and the fake exit ends it, focus stays on the alert's Stop. **(7)** CountdownBlock in focus view, running with a label: `h1`, digits, progress bar, Pause and Reset present; Clear label, "−1 min" and "+1 min" absent (positive control: present outside focus view); a missed note is absent in focus view and present outside it; the sound check notice still shows when it has an item. **(8)** Ringing in focus view: the time's-up dialog is open and focus view stays on after Stop. **(9)** CSS text: App.module.css has a `[data-focus-view='on']` rule with `align-content: center` and `min-height: 100dvh`; the wrappers' class (if any) sets no `display`; the digits' focus class uses `var(--font-size-digits-focus)`; FocusViewLeave uses `position: fixed` and `--target-min`; tokens only. **(10)** `services.axe.test.tsx`: the app in focus view has no axe violations | `src/app/App.tsx`, `src/app/App.module.css`, `src/app/App.test.tsx`, `src/app/services.axe.test.tsx`, `src/components/TopBar/TopBar.tsx`, `src/components/TopBar/TopBar.module.css`, `src/components/TopBar/TopBar.test.tsx`, `src/components/FocusView/FocusViewLeave.tsx`, `src/components/FocusView/FocusViewLeave.module.css`, `src/components/FocusView/FocusViewLeave.test.tsx`, `src/components/CountdownBlock/CountdownBlock.tsx`, `src/components/CountdownBlock/CountdownBlock.module.css`, `src/components/CountdownBlock/CountdownBlock.test.tsx` | B9b, B9c |
| B9f | **E2E, desktop and phone** | `npx playwright test e2e/focus-view.spec.ts e2e/shortcuts.spec.ts e2e/a11y.spec.ts e2e/photo-contrast.spec.ts`, with `page.clock` (no user-agent pin: nothing in B9 reads it): **(1)** Desktop: start `tea 4m`, click "Focus view": `document.fullscreenElement === document.documentElement` (positive control that headless Chromium grants fullscreen; if it can't, the row goes back to the architect, never a skip); the banner, the "New timer" form and the "Recent" heading are hidden; the `h1` "tea", digits, progress bar, Pause, Reset and "Leave focus view" are visible; the live region reads "Focus view on". **(2)** Esc: focus view is off, `fullscreenElement` is null, the digits keep counting after advancing the clock, focus is on "Focus view", the live region reads "Focus view off"; a second Esc stops the timer (positive control). **(3)** Browser exit: enter, then `page.evaluate(() => document.exitFullscreen())`: the view is off; Esc 500 ms later leaves the timer running; Esc after a further 1 s stops it (positive control). **(4)** Alt+Shift+KeyF on the page enters and again leaves; in the bar after typing `tea` it enters, and after leaving the bar still reads `tea`. **(5)** No fullscreen: an init script makes `Document.prototype.fullscreenEnabled` false; Focus view hides the same regions with `fullscreenElement` null; Esc leaves and the timer runs. **(6)** In focus view `a` changes nothing (the bar is unchanged after leaving); Space pauses (Paused badge) and resumes; Alt+Shift+Digit1 restarts card 1 (no user-agent pin needed: Alt+Shift works everywhere). **(7)** A `5s` timer rings in focus view: the `times-up` alertdialog is visible; after Stop, "Leave focus view" is still visible. **(8)** Reload in focus view shows the normal page, and the set of `chronograph.*` localStorage keys and their values are the same before entering and after leaving (positive control: starting a timer changes them). **(9)** `a11y.spec.ts`: focus view axe-clean in light and dark; `photo-contrast.spec.ts`: the Leave button and the focus digits on a photo. **(10)** Phone, 360 px: with a `24h` timer (`24:00:00`) in focus view there is no horizontal scroll; Leave, Pause and Reset are each at least 44 × 44 px and inside the viewport. The CSP guard sees no violation. **(11) Screenshots are never taken inside a spec:** `e2e/focus-view.spec.ts` has no `screenshot` or `toHaveScreenshot` call and the B9 edits to the other specs add none; `grep -n screenshot e2e/*.ts` lists only the two existing `photo-contrast.spec.ts` lines (its in-memory pixel read for contrast, which saves no file), which is the positive control that the grep works. Any screenshots for the PR are taken outside the specs | `e2e/focus-view.spec.ts`, `e2e/a11y.spec.ts`, `e2e/photo-contrast.spec.ts` (import `test` from `./fixtures`) | B9d, B9e |
| B9g | **Real-browser checklist** (3.14.6): results in the PR description | The user runs FV1-FV8 with default settings; FV1-FV4 pass, and the PR lists for each row the OS and version, browser and version and the result (pass, fail or not run). If FV1-FV4 fail, B9 doesn't merge and the Esc handling goes back to the architect. The reviewer confirms the record is on the PR | PR description | B9f |

No DevSecOps task: no CI, CSP, dependency, asset or storage change, and no new input. The usual devsecops review gates
the merge; the reviewer should check T19: that B9d items (7)-(10) and B9f items (2)-(3) show the timer still running
after each Esc order with their positive controls, and that the B9g record is on the PR.

#### B26: Keep the screen awake in focus view (backlog B26; contract 1.19.0; design 2.3, 3.15, T20, 8.1; Q54-Q56)

One frontend builder (no backend). Each row keeps `npm run lint && npm run typecheck && npm run test:ci` green at 100%
coverage. Negative checks each name their positive control. B26a and B26c can run together (∥): they share no file.
B26b needs B26a; B26d needs B26b and B26c; B26e needs B26d. No storage change, so no fixtures; no CSP change; no ADR.
`FocusViewStore`, `AppServices` and the fake services don't change, so no other caller is edited. If Q54 is answered
"only while a timer runs or rings", only B26b (a `timer` dependency and rule) and B26d items (1) and (3) change. If Q56
is answered no, drop B26c. PLAN.md is not touched.

| ID | Task: one output | Check | Files | Depends |
|---|---|---|---|---|
| B26a ∥ | **Wake lock port**: `WakeLockPort`, `createWakeLockPort` (contract 1.19.0, 3.15.2) | `npx vitest run src/platform/wakeLock.test.ts`, with plain fake navigator objects (a `request` spy returning a deferred promise; sentinels with a settable `released` and a `release` spy) and `console.error`/`console.warn` spies: **(1)** `available()` is true only when `wakeLock.request` is a function; false with no `wakeLock` (jsdom) and with a `wakeLock` that has no `request`. **(2)** Available: `acquire()` calls `request` once with `'screen'`, and the spy has that call **before** the returned promise is awaited (synchronous, so the activation is used); fulfilment resolves true and `isHeld()` is true; rejection and a synchronous throw each resolve false with `isHeld()` false; the promise never rejects. Not available: `request` is never called and it resolves false (positive control: the available case called it). **(3)** Held: a second `acquire()` resolves true and makes no call; after the test sets the sentinel's `released` to true, `isHeld()` is false and `acquire()` calls `request` again (positive control for the no-call). **(4)** Two `acquire()` calls before the request settles make one `request` call and both resolve the same value. **(5)** `release()` before a pending request fulfils: on fulfilment the sentinel's `release` is called once, `acquire()`'s promise resolves false and `isHeld()` is false; `release()` then `acquire()` before it fulfils: the sentinel is kept, `release` is never called and `isHeld()` is true. **(6)** `release()` while held calls the sentinel's `release` once and `isHeld()` is false; a rejecting or throwing `release` still resolves; with nothing held, or a sentinel the browser already released, it calls nothing (positive control: the held case). **(7)** Across every item the console spies saw nothing | `src/platform/wakeLock.ts`, `src/platform/wakeLock.test.ts` | contract 1.19.0 committed |
| B26b | **Keep-awake and wiring**: `startKeepAwake`; `createBrowserServices` starts it (contract 1.19.0, 3.15.1, 3.15.2) | `npx vitest run src/focus/keepAwake.test.ts src/app/createBrowserServices.test.ts`, with the real `createFocusViewStore`, the existing fake `FullscreenPort` (available) and fake visibility, a new fake `WakeLockPort` (settable `held`, `acquire`/`release` spies) and a call log shared by both fake ports: **(1)** `enter()` calls `acquire` once; `leave()` calls `release` once; a second `leave()` calls nothing. **(2)** Order: after `enter()` the shared log reads exactly `wake.acquire`, then `fullscreen.request` (positive control that both were logged). **(3)** Resolving the fullscreen request (a notification with `on` unchanged) calls neither spy again. **(4)** After entering and resolving the fullscreen request, a fake `emitChange()` with `active` false (a browser fullscreen exit) turns focus view off and calls `release` once. **(5)** Wake while on, visible and not held calls `acquire` once; while held, while hidden, or while off, it calls nothing (positive control: the first case). **(6)** `stop()` unsubscribes (a later `enter()` and wake call nothing) and calls `release`. **(7)** Focus view already on at start calls `acquire` at once. **(8)** With an `acquire` that resolves false, focus view is still on and nothing is announced (announce spy) or logged. **(9)** `createBrowserServices` on the jsdom window (no `navigator.wakeLock`): `focusView.enter()` and `leave()` work and nothing throws; with a fake `wakeLock` defined on that window's `navigator`, `enter()` calls its `request` once with `'screen'` and `leave()` calls the sentinel's `release` once after the request fulfils (positive control that the jsdom case had nothing to call) | `src/focus/keepAwake.ts`, `src/focus/keepAwake.test.ts`, `src/test/fakes/wakeLock.ts`, `src/app/createBrowserServices.ts`, `src/app/createBrowserServices.test.ts` | B26a |
| B26c ∥ | **Shortcut text** (2.3, Q56): the Alt+Shift+F `dd` reads exactly "Focus view: show only the timer and keep the screen on. The same keys leave it." | `npx vitest run src/components/SettingsDialog`: the `dt`/`dd` pairs equal the 2.3 table with the new text (with `altDigitsTaken` true and false); `grep -c "keep the screen on" src/components/SettingsDialog/KeyboardShortcuts.tsx` prints 1 and `grep -c "show only the timer. The same keys" src/components/SettingsDialog/KeyboardShortcuts.tsx` prints 0 | `src/components/SettingsDialog/KeyboardShortcuts.tsx`, `src/components/SettingsDialog/KeyboardShortcuts.test.tsx` | design committed |
| B26d | **E2E, desktop and phone** | `npx playwright test e2e/keep-awake.spec.ts e2e/focus-view.spec.ts`, with `page.clock` and a recording fake installed by `addInitScript` (`Object.defineProperty(Navigator.prototype, 'wakeLock', …)`, logging each `request` type and each sentinel `release`, with a test-settable `released`), and the document's `visibilityState` overridable from the test with a dispatched `visibilitychange`: **(1)** Desktop: start `tea 5m`; no `request` before entering (positive control below); click "Focus view": the log has one `request('screen')`; Leave: one `release`. Again with Alt+Shift+F in and Esc out, and with `document.exitFullscreen()` out: one `request` and one `release` each. **(2)** In focus view a `focus` event on `window` makes no new `request` while held; the test marks the sentinel released, sets `hidden`, dispatches, sets `visible`, dispatches: one new `request('screen')` (positive control for the no-request). **(3)** Pause, Stop and a `5s` ring in focus view release nothing; outside focus view, starting and running a timer requests nothing. **(4)** A fake whose `request` rejects with `NotAllowedError`, and one with no `wakeLock` at all (`'wakeLock' in navigator` false, the stub's positive control): focus view enters and leaves as before, the live region reads only "Focus view on" then "Focus view off", no toast or alert appears, and there is no `pageerror`. **(5)** Real API, no fake: `typeof navigator.wakeLock?.request === 'function'` in Chromium (positive control that the browser has it); entering and leaving focus view work whatever the request does, with no `pageerror`. **(6)** Phone project: item (1)'s button path and item (2) pass. **(7)** `focus-view.spec.ts` passes unedited. The CSP guard sees no violation. **(8) Screenshots are never taken inside a spec:** `e2e/keep-awake.spec.ts` has no `screenshot` or `toHaveScreenshot` call; `grep -n screenshot e2e/*.ts` lists only the two existing `photo-contrast.spec.ts` lines (its in-memory pixel read for contrast, which saves no file), which is the positive control that the grep works. Any screenshots for the PR are taken outside the specs | `e2e/keep-awake.spec.ts` (imports `test` from `./fixtures`) | B26b, B26c |
| B26e | **Real-browser checklist** (3.15.4): results in the PR description | The user runs WL1-WL6; WL1-WL3 pass, and the PR lists for each row the OS and version, browser and version and the result (pass, fail or not run). If WL1-WL3 fail, B26 doesn't merge and goes back to the architect. The reviewer confirms the record is on the PR | PR description | B26d |

No DevSecOps task: no CI, CSP, dependency, asset or storage change, and no new input. The usual devsecops review gates
the merge; the reviewer should check T20: that B26a item (5), B26b items (1), (4) and (6) and B26d item (1) release the lock on every
way out with their positive controls, that B26b item (2) pins acquire before the fullscreen request, and that the B26e
record is on the PR.

#### B29: WebKit offline in CI over HTTPS (backlog B29; design 10.1, T21; contract unchanged at 1.19.0; Q57-Q61)

Owners: **B29a is devsecops** (it owns `.github`); **B29b and B29c are ux-frontend** (`config/`, `vite.config.ts`,
`playwright.config.ts`, `e2e/`). B29a and B29b can run together (∥): they share no file. B29c needs B29b, on the same
branch. Merge B29a first: on its own it is harmless (its check (3)), and B29c's CI evidence must come from an
e2e-cross-browser run on a head that already contains B29a (`pull_request` runs the workflow file of the PR's merge
ref). WebKit and Firefox run in CI only, never on a developer machine: no row asks a builder to install or run them
locally (`playwright test --list` launches no browser). Each row keeps `npm run lint && npm run typecheck &&
npm run test:ci` green at 100% coverage; negative checks each name their positive control. If Q60's fallback is taken,
B29a drops the trust-store step and the probe's trusted case uses `ignoreHTTPSErrors`, and B29b adds
`ignoreHTTPSErrors: true` to the WebKit project only. If Q57 is answered (b) or (c), these rows are replaced. PLAN.md
is not touched.

| ID | Task: one output | Check | Files | Depends |
|---|---|---|---|---|
| B29a ∥ | **devsecops. e2e TLS harness in the cross-browser job**: `e2e-tls.sh`, `webkit-tls-probe.mjs`, and the Firefox and WebKit steps split in `e2e-cross-browser.yml` (10.1) | `shellcheck .github/scripts/e2e-tls.sh` clean; `node --check .github/scripts/webkit-tls-probe.mjs`; `zizmor --offline .github/workflows` clean (team-gates.yml). On the PR's e2e-cross-browser run: **(1)** the probe step prints its `ok` line for the trusted server (loaded, `isSecureContext` true, `serviceWorker` in `navigator`) and its `ok` line for the untrusted server refused (the positive control that the probe can fail). **(2)** The CA step's log shows `openssl verify -CAfile` of the leaf as OK, the CA's `nameConstraints` (localhost and 127.0.0.1 only) and `pathlen:0`, a `notAfter` at most 1 day ahead, and that the CA key file no longer exists. **(3)** The WebKit step runs `--project=desktop-webkit` with the two TLS variables and `NODE_EXTRA_CA_CERTS`; before B29b lands the config ignores them, so it runs over http with today's skips and passes (harmless alone). **(4)** mikefarah `yq` on the workflow: the CA, probe and WebKit steps each have `if: ${{ !cancelled() }}`; `permissions` is `contents: read` at workflow and job level; `continue-on-error: true` stays; `on` is exactly `pull_request` and `workflow_dispatch`; the set of `uses:` values is unchanged from main; no `${{ }}` inside any `run:`. **(5)** The upload step's paths name only report and results folders (no `e2e-tls`), both invocations' folders are listed, and `git ls-files \| grep -iE '\.(pem\|key\|crt)$'` prints nothing. **(6)** ci.yml still runs `--project=desktop --project=phone` and no workflow other than e2e-cross-browser.yml mentions `CHRONOGRAPH_E2E_TLS` (`grep -rn CHRONOGRAPH_E2E_TLS .github` lists only that file and the two scripts). If (1)'s trusted line fails, stop: Q60, back to the architect | `.github/workflows/e2e-cross-browser.yml`, `.github/scripts/e2e-tls.sh`, `.github/scripts/webkit-tls-probe.mjs` | design committed |
| B29b ∥ | **ux-frontend. HTTPS preview and a TLS-only WebKit project**: `resolveE2eTls`, `preview.https` in `vite.config.ts`, scheme and projects in `playwright.config.ts` (10.1) | `npx vitest run tests/config`: **(1)** both variables unset gives `null`, both empty gives `null`, both absolute gives `{ certFile, keyFile }`; only one set (each way), and a relative path, each throw with both variable names in the message and neither value. **(2)** Byte-identical build: with a throwaway self-signed localhost certificate and key made by openssl in a temporary folder outside the repository, `npm run build` with and without the two variables gives the same sha256 for every file under `dist/` (sorted `shasum -a 256` lists diff empty); positive control: a build with `CHRONOGRAPH_BASE=/other/` differs. **(3)** With the variables, `npm run preview -- --strictPort` answers `curl --cacert <throwaway cert> https://localhost:4173/chronograph/` with 200 and a CSP meta that still ends in `upgrade-insecure-requests`, and plain `curl http://localhost:4173/chronograph/` fails (positive control that TLS is on); without them http answers 200 as today. **(4)** `npx playwright test --list --project=desktop-webkit` with the variables lists specs under `desktop-webkit` only; without them it exits non-zero with project not found; with them `--project=desktop-firefox` also exits non-zero (`--list` launches no browser). **(5)** Without the variables `npx playwright test --project=desktop --project=phone` passes unchanged. **(6)** `git status` shows no `.pem`, `.key` or `.crt` file | `config/e2eTls.ts`, `tests/config/e2eTls.test.ts`, `vite.config.ts`, `playwright.config.ts` | design committed |
| B29c | **ux-frontend. WebKit runs the offline specs**: `localhostUpgrade` deleted from `e2e/fixtures.ts`; the WebKit skips deleted from `offline.spec.ts`, `background-rotation.spec.ts` ("works offline") and `toast-placement.spec.ts` (10.1) | **(1)** `grep -rnE "localhostUpgrade\|upgrade-insecure-requests to http://localhost\|never installs under WebKit\|browserName === 'webkit'" e2e` prints nothing (positive control: the same grep on main lists the fixture and the three skips). **(2)** Locally, Chromium only and no TLS variables: `npx playwright test --project=desktop --project=phone` passes, the three files included. **(3)** CI, on the PR's e2e-cross-browser run from a head that contains B29a: the probe lines are `ok`; the WebKit step's list output shows `[desktop-webkit]` `offline.spec.ts`, the `background-rotation.spec.ts` "works offline" test and every desktop test of `toast-placement.spec.ts` as passed, not skipped; the CSP guard reporter flags no unguarded test; the job's conclusion is success (`gh run view --json jobs`). **(4)** No assertion changed: `git diff main -- e2e/offline.spec.ts e2e/background-rotation.spec.ts e2e/toast-placement.spec.ts` removes only the skip blocks and any parameter they alone used. **(5) Screenshots are never taken inside a spec:** the B29c edits add no `screenshot` or `toHaveScreenshot` call; `grep -n screenshot e2e/*.ts` lists only the two existing `photo-contrast.spec.ts` lines (its in-memory pixel read for contrast, which saves no file), the positive control that the grep works. Any screenshots for the PR are taken outside the specs. A WebKit-only failure: an app defect is reported as a new backlog item and the test stays; a harness limit goes back to the architect; never a new skip or a weaker WebKit-only assertion | `e2e/fixtures.ts`, `e2e/offline.spec.ts`, `e2e/background-rotation.spec.ts`, `e2e/toast-placement.spec.ts` | B29b; B29a on main for check (3) |

The devsecops review of the ux-frontend branch should confirm T21 on the merged workflow (B29a items 2 and 5) and that
B29c item (3) comes from a run that contains B29a, with the probe's untrusted line present.

#### B6: Favicon and app-badge progress (backlog B6; contract 1.20.0; ADR 0011; design 3.16, T22; Q62)

One frontend builder (ux-frontend). Each row keeps `npm run lint && npm run typecheck && npm run test:ci` green at 100%
coverage; negative checks each name their positive control. B6a and B6b can run together (∥): they share no file. B6c
needs both; B6d needs B6c. No storage change, no CSP change, no setting. PLAN.md is not touched.

| ID | Task: one output | Check | Files | Depends |
|---|---|---|---|---|
| B6a ∥ | **Nine tab icons** with manifest entries and ASSETS.md rows (3.16.2) | `npx vitest run tests/assets`: the existing asset test passes with the nine new entries (schema 1.20.0, sha256, bytes, ASSETS.md rows); new `tests/assets/tab-icons.test.ts`: **(1)** light colours equal `:root` tokens and `@media (prefers-color-scheme: dark)` colours equal `:root[data-theme="dark"]` tokens (progress: accent / on-accent; alert: danger / on-danger), and every colour literal in each file is one of its pair; positive control: a copy of one SVG string with a changed hex fails the same helper. **(2)** progress N has `pathLength="8"` and `stroke-dasharray="N 8"`. **(3)** No file contains `<script`, ` on…=`, `href`, `url(`, `@import` or `<foreignObject`; positive control: the helper rejects a seeded string with each. **(4)** Each file is at most 1024 bytes. Then `npm run build && for n in 1 2 3 4 5 6 7 8; do grep -q "icons/favicon-progress-$n.svg" dist/sw.js \|\| exit 1; done && grep -q icons/favicon-alert.svg dist/sw.js` (precached; positive control: `grep -q icons/favicon.svg dist/sw.js` passes and a missing name fails) | `public/icons/favicon-progress-{1..8}.svg`, `public/icons/favicon-alert.svg`, `src/assets/manifest.json`, `ASSETS.md`, `tests/assets/tab-icons.test.ts` | contract 1.20.0 committed |
| B6b ∥ | **Tab indicator module**: `tabIndicatorFor`, `tabIconFile`, `createTabIndicatorPort`, `startTabIndicator` (contract 1.20.0, 3.16.1, 3.16.3) | `npx vitest run src/alerts/tabIndicator.test.ts`, with a fake clock and scheduler, fake visibility, a fake timer (settable snapshot, subscribe spy) and a port spy: **(1)** `tabIndicatorFor` table: segment 80 s, remaining 80 s -> 8, 70 001 ms -> 8, 70 000 -> 7, 10 001 -> 2, 10 000 -> 1, 1 -> 1, 0 (running, past end) -> 1; paused same; ringing -> alert/flag; idle and idle with missed -> idle/null; badge 60 001 ms -> 2, 60 000 -> 1, 1 -> 1; a labelled and an unlabelled timer give equal results, and so do both `progressDirection` values (the function takes neither). **(2)** `tabIconFile` for all ten icons. **(3)** Driver: start while idle calls `setBadge(null)` once and `setIcon` never; a running state calls `setIcon('favicon-progress-8.svg')` and `setBadge(n)` at once and arms one 10 s timeout; display-tick notifications with the same state object call nothing (positive control: a new state object does); a fire with the same step calls nothing and re-arms, a fire with a new step calls `setIcon` once; ringing -> alert and `'flag'` with no timeout armed; stop -> `favicon.svg` and `null`; wake re-applies; `stop()` clears the timeout, unsubscribes and restores idle. **(4)** Port on a jsdom document with `<link rel="icon" href="/b/icons/favicon.svg">` and base `/b/`: `setIcon` sets `/b/icons/favicon-alert.svg`, a repeat writes nothing (attribute setter spy), no link -> nothing; badge: missing API -> nothing; `setAppBadge(3)`, `setAppBadge()` with no argument for `'flag'`, `clearAppBadge()` for null, each called with `this === nav`; a sync throw and a rejection each swallowed, with `console.error`/`console.warn` spies silent and no unhandled rejection | `src/alerts/tabIndicator.ts`, `src/alerts/tabIndicator.test.ts` | contract 1.20.0 committed |
| B6c | **Wiring**: `createBrowserServices` starts the indicator (contract 1.20.0) | `npx vitest run src/app/createBrowserServices.test.ts tests/assets/tab-icons.test.ts`: on the jsdom window with a `link[rel="icon"]` and a fake `setAppBadge`/`clearAppBadge` on its navigator, creating services calls `clearAppBadge` once; `timer.start(4 min)` sets the link to `<base>icons/favicon-progress-8.svg` and `setAppBadge(4)`; `stop()` restores `favicon.svg`; with no Badging API nothing throws (positive control: the fake case recorded calls). Cross-check added to `tab-icons.test.ts`: every `tabIconFile(icon)` for the ten icons exists in `public/icons/` and has a manifest entry with purpose `favicon` | `src/app/createBrowserServices.ts`, `src/app/createBrowserServices.test.ts`, `tests/assets/tab-icons.test.ts` | B6a, B6b |
| B6d | **E2E, desktop and phone** | `npx playwright test e2e/tab-indicator.spec.ts` with `page.clock` and an `addInitScript` recorder on `Navigator.prototype.setAppBadge`/`clearAppBadge`: **(1)** load: icon href ends `icons/favicon.svg`, log has one clear. **(2)** start `80s`: href ends `favicon-progress-8.svg`, badge 2; run the clock 20 s: `favicon-progress-6.svg`, badge 1; pause: unchanged; resume and run to the end: `favicon-alert.svg`, badge flag; Stop in the alert: `favicon.svg`, clear. **(3)** For each of the ten hrefs, `page.request.get` answers 200 with `image/svg+xml`. **(4)** With no Badging API (`'setAppBadge' in navigator` false, the stub's positive control) the same flow runs with no `pageerror`. **(5)** Offline: after the service worker controls the page, `context.setOffline(true)`, then in-page `fetch` of `favicon-progress-3.svg` and `favicon-alert.svg` answers 200 (served from the precache). **(6)** Phone project: item (2). The CSP guard sees no violation. **(7) Screenshots are never taken inside a spec:** `grep -n screenshot e2e/*.ts` lists only the two existing `photo-contrast.spec.ts` lines (the positive control that the grep works) | `e2e/tab-indicator.spec.ts` (imports `test` from `./fixtures`) | B6c |

No DevSecOps task: no CI, CSP, dependency or storage change. The devsecops review should check T22: B6a item (3)
with its control, B6b items (1) and (4), and that `vite.config.ts` and `docs/security/csp.md` are untouched.

#### B16: Several timers at once (backlog B16; contract 2.0.0; ADR 0012; design 1, 2, 2.1-2.3, 3.17, 5, 7, T2, T11, T14, T15, T19, T22, T23; Q63, Q64)

One frontend builder (ux-frontend); B16l is the architect's. Each row keeps `npm run lint && npm run typecheck &&
npm run test:ci` green at 100% coverage; negative checks name their positive control; every e2e row passes on
`desktop`, `phone`, `desktop-firefox` and `desktop-webkit` (10), takes no screenshots inside a spec (`grep -n screenshot
e2e/*.ts` lists only the two existing `photo-contrast.spec.ts` lines, the positive control that the grep works), and pins
`WINDOWS_UA` wherever plain Alt+digit is pressed. PLAN.md is not touched.

**Build order, main shippable after every merge.** PR 1 (B16b ∥ B16c, then B16a, then B16d): new key, domain and
controller behind `capacity: 1`, so the app behaves exactly as 1.21.0 and every existing e2e spec passes unedited except
B16d item (8). PR 2 (B16e ∥ B16f ∥ B16g ∥ B16h ∥ B16i): everything for several timers, tested in unit tests with a
`capacity: 4` harness, still shipping one timer (plus the Stop button). PR 3 (B16j, B16k, B16m): turn it on. B16l with
any PR. If PR 3 is reverted, PR 2's build refuses rather than drops a second timer (3.17.3 item 10).

**Could be cut** if the user wants it smaller: B16m to MT1-MT3; the title's "+N more" (show the lead timer only); the
phone compact row (plain stacked tiles, taller); the name suffix " (2)" (then duplicate names need another way to stay
unique for axe). The decisions themselves (Stop all, one alert, the cap) are not cuttable.

| ID | Task: one output | Check | Files | Depends |
|---|---|---|---|---|
| B16b ∥ | **Pure collection layer**: `ActiveTimerState`, `timerSet.ts` (contract 2.0.0, 3.17.2) | `npx vitest run src/domain/timerSet.test.ts src/domain/timerMachine.test.ts`: **(1)** `addTimer` appends with `timerReducer(idle, start)` and returns the same set at 4 items and for a present id (positive control: 3 items grow to 4). **(2)** `updateTimer`: stop removes only that item, other items keep their reference (`toBe`); unknown id returns the same set; `pause` on item 2 of 3 changes only item 2. **(3)** `tickTimers` at a time past two ends rings both with their own `endedAtMs`; a tick that changes nothing returns the same set; a far-future item is rebased alone. **(4)** `restoreTimers` with one ringing-window item, one missed and one running gives 2 timers and 1 missed entry with its id; with the missed item's id in `heldIds` it comes back ringing and `missed` is empty (positive control: the same call without `heldIds`). **(5)** `mergeTimers` keeps held references for value-equal items and returns `held` when all are equal (positive control: one changed field gives a new item). **(6)** `legacyTimerId`: equal for a running state and the ringing state it becomes; lower-case UUID-shaped (version 4 nibble, variant 8); differs for different ends; two paused states with the same `remainingMs` and a different duration or label differ, and with the same duration and label are equal. **(7)** `leadTimer`, `ringingTimers`, `nextDeadline` tables with ties. **(8)** `timerNames`: "tea", "Tea (2)", "Timer", "Timer (2)"; stopping the first tea renames the second "tea". **(9)** Property test (200 random action sequences): never more than 4 items, ids unique, every item passes the B16a guard once B16a exists (until then the shape check). `timerReducer`'s existing tests pass unedited | `src/domain/timerSet.ts`, `src/domain/timerSet.test.ts`, `src/domain/timerMachine.ts` (type only) | contract 2.0.0 committed |
| B16c ∥ | **`Alarm.update`** replacing `ring`/`silence`, with its callers adapted (contract 2.0.0, 3.17.7) | `npx vitest run src/alerts/alarm.test.ts src/app/createBrowserServices.test.ts`, with audio, flasher and notifier spies: items are `{ id, timer }`: **(1)** `[]`→`[tea]`: one `startLoop`, flasher "tea", one `show` while hidden and enabled. **(2)** `[tea]`→`[tea, rice]`: no `startLoop` and no `stop` (positive control: item 1 recorded one), flasher label "2 timers", one more `show` with body "tea, rice"; →`[rice]` while hidden: no audio call, one `show` with body "rice" (the stopped tea is no longer named); the same step while visible: one `close` and no `show`. **(3)** `[tea, rice]`→`[rice, egg]` (one left, one joined in the same update) while hidden: one `show` with "rice, egg". **(4)** →`[]`: one `stop`, flasher stopped, `close`; `[]`→`[]` calls nothing. **(5)** Each channel throwing leaves the others working. **(6)** The root adapts the 1.21.0 controller (`onRingStart: t => alarm.update([{ id: 'only', timer: t }])`, `onRingStop: () => alarm.update([])`) until B16d, and the existing root tests pass | `src/alerts/alarm.ts`, `src/alerts/alarm.test.ts`, `src/app/createBrowserServices.ts`, `src/test/fakes/services.tsx` | contract 2.0.0 committed |
| B16a | **Storage**: `timersKey`, `ownedByNewer`, `'chronograph.timers'` in `PersistedKey` and `KEY_NAMES`, Reset saved data, fixtures (contract 2.0.0, section 5, ADR 0012) | `npx vitest run src/storage src/components/ErrorBoundary tests/contract`: **(1)** every `timers.*` fixture of section 5 behaves as listed (valid round-trips through encode; invalid fails schema and guard; guard-only passes the schema, and the guard rejects or dedupes with `DEDUPED['timers.duplicate-id.json']` and `DEDUPED['timers.duplicate-id-mixed-case.json']`, the second giving one lower-case id); decoded ids are always lower case; the fixtures test requires `timers` in all three folders and lists `timers.proto-key.json` and `timers.constructor-in-item.json`; the `TimersV1` example passes. **(2)** `timersKey.encode([])` throws and `write` drops it. **(3)** `ownedByNewer` is true for a stored `{version:2}`, false for absent, v1, oversize and unparsable values (positive control: the v2 case), and `write` is still a no-op there. **(4)** A storage event for `chronograph.timers` reaches its listener; a null-key event delivers `[]`. **(5)** Reset saved data force-removes seven keys including `chronograph.timers` (also when it holds v2). **(6)** Every other object implementing `AppStorage` in the repo gains `ownedByNewer` in this row (`grep -rn "forceRemove" src tests` lists them) | `src/storage/appStorage.ts`, `src/storage/appStorage.test.ts`, `src/storage/keys.ts`, `src/storage/keys.test.ts`, `src/components/ErrorBoundary/ErrorBoundary.tsx`, `src/components/ErrorBoundary/ErrorBoundary.test.tsx`, `tests/contract/storage.contract.test.ts`, `tests/contract/fixtures/storage/{valid,invalid,invalid-guard-only}/timers.*.json` | B16b |
| B16d | **Controller swap at parity**: the 2.0.0 `TimerController`, `TimersSnapshot`, `useTimers`, `useTimerActions`, `focusTimer`, and every caller, with `capacity: 1` in `createBrowserServices` (contract 2.0.0, 3.17.3) | `npx vitest run src`, with two controllers on one MemoryBackend where named: **(1)** one deadline: three running timers arm exactly one deadline timeout at the earliest end, and after it rings the next is armed (scheduler spy). **(2)** one display timeout at the nearest boundary; a tick re-renders only the tile whose second changed (`TimerView` of the others `toBe` the previous). **(3)** every action re-reads: a value written behind the controller's back (backend `setItem`) is kept when another timer is paused. **(4)** import: a stored `chronograph.active` running timer becomes one timer with `legacyTimerId`; the write order is `chronograph.timers` then remove `chronograph.active` (backend call log); two controllers importing the same value end with one timer; with 4 held the key stays; with v2 stored in `chronograph.timers` nothing is imported and `chronograph.active` stays byte-identical (positive control: v1 imports); a `chronograph.active` whose id is held but whose label differs stays, and one equal to the held timer is removed. **(5)** start guard, two starts: a backend holding list L0 (with no event); controller A starts Y1; the test then writes an older list L1 (without Y1) straight to the backend with no event; A starts Y2 within 2 s: the stored list after that write holds Y1 and Y2 (A re-added Y1 in Y2's write); then the event for L1 fires late: A still holds Y1 and Y2 and the stored list is unchanged. Variant: Y1 is paused before L1 is written; the re-added Y1 is paused. After 2 s a missing started id is not re-added (positive control). Two controllers A and B starting in the same tick end with both timers in both and in storage. Guard bookkeeping: **(a)** under `capacity: 1`, a double start (preset X, then preset Y within 2 s, so Y replaces X), then a read: `refusedStarts` stays 0 and X is not re-added; **(b)** start Z, stop Z within 2 s, then a read of a stored list without Z: Z doesn't come back (positive control: the same read without the stop re-adds Z); **(c)** with 4 timers stored by another controller and this tab's recent start W missing, two reads in a row: `refusedStarts` grows by 1 only, and the toast text is mounted once. **(6)** an event delivering an older value than the one stored: the controller shows the stored list (the delivered value is ignored). **(7)** `ownedByNewer`: with v2 stored, actions change the held set, nothing is read or written, events are ignored, `newerVersionOwnsTimers` is true (false once the v2 value is removed). **(8)** missed rule: a held running timer read back more than 60 min past its end rings (no missed entry); the same stored value in a fresh controller that doesn't hold it gives a missed entry (positive control). **(9)** `capacity: 1` keeps 1.21.0 behaviour: start replaces, no 'duplicate', and with two held a start returns 'full'. A `capacity: 1` controller that adopts 3 stored items, 2 of them ringing: all 3 are held, CountdownBlock renders 3 blocks with unique heading ids, the alert lists 2 rows each with its own Stop and +1 min, the alarm gets both, Stop on each row ends the sound after the second; the guard never re-adds a fourth (the start guard's own start beyond capacity gives `refusedStarts + 1`). **(10)** `npx playwright test` on all four projects passes, with the only spec edits in `e2e/clear-recents.spec.ts` (its two `chronograph.active` reads become `chronograph.timers`; positive control: `e2e/timer.spec.ts`'s `activeRunning` seeds still ring and show missed notes, proving the import). **(11)** `focusTimer` finds sections by comparing `dataset.timerId` (a test with an id containing `"]` characters planted in the DOM throws nothing and focuses the fallback). **(12)** each existing test of the old controller is ported (lateRing table, clock bound, adjust, clear label), not deleted: the PR lists any dropped case with its reason | `src/timer/timerController.ts`, `src/timer/timerController.test.ts`, `src/timer/useTimer.ts`, `src/timer/focusTimer.ts`, `src/timer/focusTimer.test.ts`, `src/app/createBrowserServices.ts`, `src/app/createBrowserServices.test.ts`, `src/app/services.tsx`, `src/app/services.test.tsx`, `src/app/App.tsx`, `src/app/App.test.tsx`, `src/test/fakes/services.tsx`, `src/test/fakes/fakeIds.ts`, `src/components/CountdownBlock/*.tsx` and tests, `src/components/TimesUpAlert/TimesUpAlert.tsx` and test, `src/components/Toasts/Toasts.tsx` and test, `src/components/CommandBar/CommandBar.tsx` and test, `src/components/Recents/{PresetChips,RecentsArea}.tsx`, `src/components/Recents/Recents.test.tsx`, `src/components/LiveAnnouncer/announcer.ts`, `src/recents/useRecents.ts`, `src/input/useGlobalShortcuts.ts` and test, `src/alerts/tabIndicator.ts` and test, `e2e/clear-recents.spec.ts` | B16a, B16b, B16c |
| B16e ∥ | **Tiles and grid** (3.17.4, 3.17.6, 3.17.7 title, sound check, missed notes): `TimerTile`, the container, headings, names, Stop, tokens, layout, focus view | `npx vitest run src/components/CountdownBlock src/app tests/theme`, on a `capacity: 4` harness: **(1)** one timer: the DOM has `h1#timer-label`, the names "Pause", "Reset", "Stop", "−1 min", "+1 min", and no `#timers-heading` (parity). **(2)** three timers: `h1#timers-heading` "3 timers", three `h2`, ids `timer-label`, `-2`, `-3`, names "Pause tea", "Stop tea (2)", bars named "Elapsed, tea"; axe clean (`services.axe.test.tsx`), positive control that axe flags two tiles both named "tea" without the suffix. **(3)** Stop removes only its tile; focus goes to the idle section, the one remaining section, or `#timers-heading` for 0, 1, 2+ left. **(4)** Reset keeps the tile's place. **(5)** title: one timer as today; several `3:12 · rice · +2 more · Chronograph`; all paused `Paused · 3 timers`. **(6)** sound check notice: one, after the grid, shown while any runs; Dismiss focuses `focusTimer()`. **(7)** two missed timers give two notes, each "Dismiss tea"/"Dismiss rice". **(8)** CSS text: `data-count` rules with `MEDIA` strings only, `--font-size-digits-tile` and `--font-size-digits-focus-tile` in tokens.css with the 3.17.4 values (`grep -n` prints each once), tokens-usage and contrast tests pass. **(9)** focus view with two: Pause, Reset, Stop present; Clear label and Adjust absent | `src/components/CountdownBlock/CountdownBlock.tsx`, `src/components/CountdownBlock/TimerTile.tsx`, `src/components/CountdownBlock/CountdownBlock.module.css`, `src/components/CountdownBlock/useDocumentTitle.ts`, `src/components/CountdownBlock/SoundCheckNotice.tsx`, `src/components/CountdownBlock/MissedNote.tsx`, their tests, `src/theme/tokens.css`, `src/app/services.axe.test.tsx` | B16d |
| B16f ∥ | **The alert with several** (3.17.8) | `npx vitest run src/components/TimesUpAlert`: **(1)** one ringing: today's tests pass unedited. **(2)** two ringing: two `times-up-row` in ringing order, names "Stop tea", "+1 min rice", "Stop all", description "2 timers finished". **(3)** a join appends a row, doesn't move focus, and its live region reads "rice: time's up. 2 timers finished." **(4)** a row's Stop moves focus to the next row's Stop; the last Stop closes and returns focus. **(5)** Esc with focus in row 2 stops only rice; Esc with focus on Stop all stops nothing (positive control: row 2). **(6)** a non-cancelable `cancel` (dispatched with `cancelable: false`) then `close` while one still rings: the dialog reopens with focus on the first Stop, and the focused row was stopped. **(7)** Stop all calls `stopRinging` with the shown ids only (a timer added to the snapshot after render isn't passed). **(8)** held Esc, three rows, focus on row 1: one Esc keydown then five with `repeat: true`, each followed by a `cancel` event (cancelable and, separately, non-cancelable): exactly one row is stopped, every repeat keydown has `defaultPrevented` true, and two rows still ring (positive control: a second fresh keydown and `cancel` stops one more). **(9)** CSS: `.body` `margin: auto`; 44 px targets | `src/components/TimesUpAlert/TimesUpAlert.tsx`, `src/components/TimesUpAlert/TimesUpAlert.module.css`, `src/components/TimesUpAlert/TimesUpAlert.test.tsx` | B16d |
| B16g ∥ | **Announcements and tab indicator** (3.17.7) | `npx vitest run src/components/LiveAnnouncer src/timer src/alerts/tabIndicator.test.ts src/app/services.test.tsx`: **(1)** with one timer every 1.21.0 announcement text is unchanged (existing tests unedited). **(2)** with two: "tea paused", "tea stopped", "Added 1 minute to tea", "tea: label cleared", "rice, 15 min, started. 2 timers." **(3)** two timers crossing 1:00 in one tick give one message "1 minute left: tea, rice" (announce spy called once). **(4)** tab indicator follows `leadTimer`: alert while either rings; else the next to end; stopping it switches to the other (positive control: a display tick with the same lead calls nothing) | `src/components/LiveAnnouncer/announcer.ts`, `src/timer/useTimer.ts`, `src/alerts/tabIndicator.ts`, `src/alerts/tabIndicator.test.ts`, `src/app/services.test.tsx` | B16d |
| B16h ∥ | **Keys with several** (3.17.5) | `npx vitest run src/input`: **(1)** `shortcutTimer` table (none, one with any focus, several with and without focus in a tile). **(2)** hook, three timers: Space on tile 2's section toggles only tile 2; Esc on tile 2's Pause stops only tile 2 and focus is on `#timers-heading`; a second Esc stops nothing (positive control: Esc on a tile after 1 s stops it). **(3)** Esc on `body` with several does nothing and isn't prevented; with one timer it stops (parity). **(4)** grace: stop tile 1 of 2, focus the remaining tile, Esc at +500 ms does nothing, at +1000 ms stops it; after a start the grace is gone. **(5)** grace after another tab: two timers X and Y, focus on X's Pause; a second controller on the same backend stops X (storage event); X's tile unmounts and focus is on `body`; Esc at +500 ms leaves Y running and isn't prevented; Esc at +1000 ms stops Y (positive control). **(6)** existing `resolveShortcut` cases pass unedited | `src/input/shortcuts.ts`, `src/input/shortcuts.test.ts`, `src/input/useGlobalShortcuts.ts`, `src/input/useGlobalShortcuts.test.tsx` | B16d |
| B16i ∥ | **Refusal at 4** (3.17.7) | `npx vitest run src/components/Toasts src/components/CommandBar`: **(1)** a fifth start from the bar keeps the text and focus, shows the preview text, and the toast `toast-timers-full` appears with Dismiss (44 px). **(2)** a second refusal remounts the toast text (announced again). **(3)** Dismiss hides it; stopping a timer hides it and the preview text (positive control: still shown before the stop). **(4)** a refused start records nothing in recents (write spy). **(5)** "Not saving" chip: with `newerVersionOwnsTimers` true it shows with the text of 3.17.3 item 1; false (and storage available) it is absent (positive control: the existing unavailable-storage chip test passes) | `src/components/Toasts/Toasts.tsx`, `src/components/Toasts/Toasts.module.css`, `src/components/Toasts/Toasts.test.tsx`, `src/components/CommandBar/CommandBar.tsx`, `src/components/CommandBar/ParsePreview.tsx`, `src/components/CommandBar/CommandBar.test.tsx`, `src/components/TopBar/StatusChips.tsx`, `src/components/TopBar/TopBar.test.tsx` | B16d |
| B16j | **Turn it on**: `capacity` deleted (always `MAX_TIMERS`), duplicate rule live, texts (2.3 shortcut list, Clear dialog, README keys), existing e2e specs adapted | `npx vitest run src` and `grep -rn "capacity" src` prints nothing; `npx playwright test` passes on all four projects. Every spec that started a timer over a running one and expected a replacement (at least `recents`, `pins`, `shortcuts`, `clear-recents`, `focus-view`, `presets`; the PR lists all) now stops the earlier timer first or asserts the added tile; no assertion is weakened, and the PR names each changed expectation. `KeyboardShortcuts` and `ClearRecents` texts equal 2.3 and 3.4c (their tests updated) | `src/timer/timerController.ts` and test, `src/app/createBrowserServices.ts`, `src/test/fakes/services.tsx`, `src/components/SettingsDialog/KeyboardShortcuts.tsx` and test, `src/components/Recents/ClearRecents.tsx` and test, `README.md`, `e2e/*.spec.ts` as listed | B16e-B16i |
| B16k | **E2E for several timers**, desktop, phone, Firefox, WebKit | `npx playwright test e2e/several-timers.spec.ts e2e/a11y.spec.ts e2e/photo-contrast.spec.ts e2e/toast-placement.spec.ts`, with `page.clock`: **(1)** start `tea 4m`, `rice 2m`, `egg 6m`: three tiles in start order, `#timers-heading` "3 timers"; stopping rice closes the gap. **(2)** a fifth start keeps `soup 5m` in the bar and shows `toast-timers-full`; the card, chip and Alt+Shift+1 (desktop) are refused too; nothing new in recents. **(3)** rice rings; the alert has one row; advance to tea's end: a second row appears below, the sound flag (audio spy from `audio.spec.ts`) was started once; Stop rice, Stop tea; the alert closes. **(4)** Esc in the alert with focus on row 2 stops only that row; Stop all stops the rest. **(5)** with focus on tile 2, Esc stops tile 2 only; a second Esc stops nothing; Space on `body` with two timers does nothing (positive control: Space in a tile pauses it). **(6)** double click a recent card: one timer added; a click 1.5 s later adds a second. **(7)** two pages: start in each within the same clock tick; both show both timers; reload: both remain. **(8)** seed `chronograph.active` (old version) with `activeRunning`: it becomes a tile; `localStorage` then has `chronograph.timers` and no `chronograph.active`. **(9)** title and tab icon follow the next timer (`tab-indicator` helpers). **(10)** phone 360 × 780: two tiles and the command bar inside the viewport; with four, no horizontal scroll and every button at least 44 × 44 px; desktop 1024 and 1440 with three `24h` timers: no digit overflows its tile. **(11)** `a11y.spec.ts`: 2 and 4 timers, the alert with two rows, light and dark, axe-clean; `photo-contrast.spec.ts`: four tiles' text on photos; `toast-placement.spec.ts`: the timers toast covers no tile control. **(12)** the CSP guard sees no violation; screenshot grep as above | `e2e/several-timers.spec.ts`, `e2e/a11y.spec.ts`, `e2e/photo-contrast.spec.ts`, `e2e/toast-placement.spec.ts`, `e2e/fixtures.ts` (a `stopTimer` helper) | B16j |
| B16l ∥ | **architect, done with this design. Diagrams**: `gen.py` updated (architecture: `timerSet` in the domain group, `TimerController` "set of up to 4", `chronograph.timers`; class diagram: `TimersSnapshot`, `TimerView` with id, `Alarm.update`; start sequence: start adds beside, `onRingingChange`; a new sequence `sequence-several-timers.drawio` for two rings and Stop all) | The coordinator runs `python3 -I docs/architecture/diagrams/gen.py docs/architecture/diagrams` (prints `ok`) and exports the five PNGs; `grep -c "chronograph.timers" docs/architecture/diagrams/architecture.drawio` prints at least 1 | `docs/architecture/diagrams/gen.py`, `docs/architecture/diagrams/*.drawio`, `*.png` | design committed |
| B16m | **Real-browser checklist** (3.17.12): results in the PR description | The user runs MT1-MT6; MT1-MT3 pass, and the PR lists OS, browser, versions and results. A fail sends B16 back to the architect | PR description | B16k |

No DevSecOps task: no CI, CSP, dependency or asset change. The devsecops review should check T23 and T2: B16a items (1),
(3), (5); B16d items (4)-(6) with their controls; B16h items (2)-(4); B16f items (5)-(7); and that `vite.config.ts` and
`docs/security/csp.md` are untouched.

### Backend tasks

None. There's no backend (`.claude/team.json` has `backend: null`).

### DevSecOps tasks

| ID | Task: one output | Check | Files | Depends |
|---|---|---|---|---|
| D1 ∥ | CI workflow: Node from `.nvmrc`, `npm ci`, lint, typecheck, `test:ci` (coverage gate), build, Playwright `desktop` + `phone` (Chromium), upload reports; `permissions: contents: read`; actions pinned by SHA; concurrency cancel. Plus a **lint canary** (ADR 0001): a fixture that violates `react/no-danger`, a `jsx-a11y` rule and a `react-hooks` rule must make ESLint fail with each rule id reported, proving the plugins under npm `overrides` still load and run on ESLint 10. The fixture is listed in `ignores` in `eslint.config.js` (so `npm run lint` stays green) and the canary runs `npx eslint --no-ignore --format json` on it | Workflow green on the PR; `zizmor --offline .github/workflows` clean (team-gates.yml); ci.yml runs, in order: `npm ci --ignore-scripts --no-audit --no-fund`, `npm run lint`, the lint canary (`node .github/scripts/lint-canary.js`, which fails if any expected rule id is missing from the ESLint output), `npm run typecheck`, `npm run test:ci` (100% coverage gate), `npm run build`, `node .github/scripts/check-dist.mjs --self-test` and `node .github/scripts/check-dist.mjs dist` (D2), `shellcheck` plus `bash .github/scripts/check-base.test.sh` and the pages.yml permission-shape step (D7), and Playwright `desktop` + `phone` on Chromium, then uploads the coverage and Playwright reports. No actionlint: 1.7.12 can't parse the `uses: $/` calls in pages.yml (D7) | `.github/workflows/ci.yml`, `.github/scripts/lint-canary.js`, `eslint.config.js` (one `ignores` entry) | F0 |
| D2 | Build-output gate: built `dist/index.html` CSP meta equals the policy in `docs/security/csp.md` and contains no `unsafe-`, `frame-ancestors`, `report-uri`, `report-to` or `sandbox`; the referrer meta is `no-referrer`; the base is read from `dist/manifest.webmanifest` `scope`, `id` and `start_url` equal it, and every root-absolute `href`/`src` in `dist/index.html` starts with it (8.1, 6.1); every `dist/**/*.svg` has no `<script`, no `on…=` attribute, no `javascript:` and no `<foreignObject` (a meta CSP doesn't protect an SVG opened directly); no `*.map` in `dist`; precache total at most 5 MB. Optional: trial Trusted Types. Not here: the base-`/`-on-a-shared-origin rule (6.1, 1.9.1), because `dist` doesn't know its host; D7's `check-base.sh` enforces it | Script exits 0 on a real build and 1 on each seeded bad fixture (one per rule above) | `.github/scripts/check-dist.mjs`, `.github/scripts/fixtures/**`, `docs/security/csp.md`, `.github/workflows/ci.yml` | F20, D1 |
| D3 ∥ | Dependency audit: `npm audit --omit=dev --audit-level=high` (blocking), full `npm audit` (report), `npm audit signatures`; Dependabot for npm + github-actions | CI steps present and green; `.github/dependabot.yml` valid | `.github/workflows/ci.yml`, `.github/dependabot.yml` | D1 |
| D4 ∥ | Licence check: production dependency licences on an allowlist (MIT, ISC, BSD-2-Clause, BSD-3-Clause, Apache-2.0, 0BSD, OFL-1.1 for the font package only); dev licences reported; asset test (`tests/assets`) confirmed as a required step | CI step green; fails when the allowlist is narrowed in a dry run | `.github/workflows/ci.yml`, `docs/security/licences.md` | D1 |
| D5 ∥ | Secret scanning (gitleaks) on pushes and PRs | CI step green | `.github/workflows/ci.yml`, `.gitleaks.toml` | D1 |
| D6 | ASVS 4.0.3 L1 mapping: each requirement met, N/A or open, with evidence links | Review | `docs/security/asvs-l1.md` | D2-D5 |
| D7 | **Done 2026-12-11** (merged to `main` at 60bdeeb after devsecops review; live at `https://dirkharrington.github.io/chronograph/`). **GitHub Pages deploy workflow** (Q2, ADR 0005; T10). `.github/workflows/pages.yml`: `on: push: branches: [main]` and `workflow_dispatch`; workflow-level `permissions: {}`; workflow-level `concurrency: { group: pages-${{ github.ref }}, cancel-in-progress: false }` (one run per ref, never cancelled half way; a manual run on another branch doesn't queue behind `main`). Jobs: **`ci`** `uses: $/.github/workflows/ci.yml` and **`gates`** `uses: $/.github/workflows/team-gates.yml`, each with `permissions: contents: read`: both reusable workflows run through `workflow_call` on the caller's commit. `$/` is the self-repository syntax GitHub documents as the recommended form; zizmor flags `./` as `self-repository`. **`build`** (`needs: [ci, gates]`, `permissions: contents: read`): checkout with `persist-credentials: false`, setup-node from `.nvmrc` without a cache, `npm ci --ignore-scripts --no-audit --no-fund`, `bash .github/scripts/check-base.sh` with `env: CHRONOGRAPH_BASE: ${{ vars.CHRONOGRAPH_BASE }}` (1.9.1, 6.1: exits 1 when `CHRONOGRAPH_BASE` is exactly `/` and the repository name from the runner's `GITHUB_REPOSITORY` equals `${GITHUB_REPOSITORY_OWNER}.github.io`, compared lower-cased, because base `/` on the user site takes over the account's other Pages sites; with base `/` it also fails closed, exit 1, when `tr` is unavailable or fails, or when `GITHUB_REPOSITORY`/`GITHUB_REPOSITORY_OWNER` is missing or malformed; reads only environment variables, no `${{ }}` in `run`, echoes no environment value), `npm run build` with `env: CHRONOGRAPH_BASE: ${{ vars.CHRONOGRAPH_BASE }}` (empty means `/chronograph/`, 6.1), `node .github/scripts/check-dist.mjs dist` (D2), `actions/upload-pages-artifact` with `path: dist`; **`deploy`** (`needs: build`, `if: github.ref == 'refs/heads/main'`, job-level `concurrency: { group: pages-deploy, cancel-in-progress: false }` so one Pages deployment runs at a time across refs, `environment: { name: github-pages, url: ${{ steps.deployment.outputs.page_url }} }` with the environment's deployment branches restricted to `main`, `permissions: { pages: write, id-token: write }` and nothing else, `actions/deploy-pages` with `id: deployment`, `page_url` as a job output). A manual run on another branch builds and checks but never deploys: the job `if` and the environment's branch rule each stop it. Every third-party action pinned by full commit SHA with its tag in a comment. In `ci.yml` and `team-gates.yml`: `workflow_call:` added, `push: branches: [main]` dropped (pages.yml runs them on `main`; `pull_request` stays), and the concurrency group is a literal name (`ci-${{ github.ref }}`, `team-gates-${{ github.ref }}`): in a called workflow `github.workflow` is the caller's name, so both would share one group and cancel each other. **Repository settings, in this order:** set Settings > Pages > Source to "GitHub Actions" *before* the first push of `pages.yml`; otherwise the first run auto-creates the `github-pages` environment with no branch rule. Then confirm Settings > Environments > `github-pages` limits deployment branches to `main`. Not used: `actions/configure-pages` (needs `pages: read` in the build job), `workflow_run` (zizmor `dangerous-triggers`), `.nojekyll`, `404.html`, `CNAME`, actionlint (1.7.12 doesn't parse `$/`: issues #711, #732, #760; it runs nowhere) | `zizmor --offline .github/workflows` clean (team-gates.yml); in ci.yml: `shellcheck .github/scripts/check-base.sh .github/scripts/check-base.test.sh` clean and `bash .github/scripts/check-base.test.sh` passes (exit 1 for base `/` on `Me/me.github.io`, mixed case too; exit 0 for base `/` on `Me/chronograph`, for base unset, empty or `/chronograph/` on the user site; exit 1 with base `/` when `GITHUB_REPOSITORY` or `GITHUB_REPOSITORY_OWNER` is unset or malformed and when `tr` isn't on `PATH`; no injected workflow command in the output); and the ci.yml permission-shape step (mikefarah yq): `.permissions` of pages.yml is `{}`, `[.. \| select(tag == "!!map" and (has("pages") or has("id-token")))] \| length` prints 1, and `.jobs.deploy.permissions` is exactly `{"pages":"write","id-token":"write"}`; `npm run build && node .github/scripts/check-dist.mjs dist` exits 0; the PR run of `ci` and `team-gates` stays green | `.github/workflows/pages.yml`, `.github/workflows/ci.yml`, `.github/workflows/team-gates.yml`, `.github/scripts/check-base.sh`, `.github/scripts/check-base.test.sh` | D1, D2, F20 |
| D7b | **Automated part done 2026-12-11; in-browser offline check with the user.** Done: curl checks against the live site after the first deploy of 60bdeeb: 200s for the shipped files, the CSP meta and the referrer meta in `index.html`, manifest `scope` `/chronograph/`, HTTP 301 to HTTPS, and `gh api` `https_enforced` true. Open: the in-browser offline check, which the user runs. Not on `main` yet, so still to land under this row: the `verify` job, `.github/scripts/check-pages.sh` and `docs/security/hosting.md` described below. **Pages live verification and record** (T8, T9, T13, T16; 8.1). Remaining scope, three outputs. (1) A `verify` job in `pages.yml`: `needs: deploy`, `if: github.ref == 'refs/heads/main'`, `permissions: {}`, no checkout, `env: PAGE_URL: ${{ needs.deploy.outputs.page_url }}`, runs `bash .github/scripts/check-pages.sh "$PAGE_URL"` (no `${{ }}` in `run`). (2) `.github/scripts/check-pages.sh <page_url>`: curl only (`--proto =https,http`, timeouts, no token, no other host than the argument's), one fixed-text `ok`/`FAIL` line per assertion with no fetched content or argument echoed raw, exit 0 only when every assertion passes, else exit 1. Exit 1 at once unless the argument matches `^https://[A-Za-z0-9.-]+/` and ends with `/`; the base is the argument's path (`/chronograph/` today). It asserts: **(a)** `<page_url>` (`index.html`) answers 200 with `content-type: text/html; charset=utf-8`; **(b)** that HTML holds exactly one `<meta http-equiv="Content-Security-Policy">` with non-empty `content` and no `unsafe-` (the exact policy string is D2's job, run on the same bytes before upload); **(c)** it holds `<meta name="referrer" content="no-referrer">`; **(d)** `<page_url>manifest.webmanifest` answers 200 with `content-type` `application/manifest+json`, parses as JSON (`jq`), and its `id`, `start_url` and `scope` each equal the base; **(e)** `<page_url>sw.js` answers 200 with a JavaScript `content-type` (`text/javascript` or `application/javascript`); **(f)** the `http://` form of `<page_url>` answers 301 with `location` equal to `<page_url>`; **(g)** one shipped `.js`, `.css`, `.woff2`, `.webp`, `.svg` and `.png` (paths taken from the fetched `index.html` and manifest, under the base) each answers 200 with its correct type. `https_enforced` is not read by the script (the API needs a token and the job has none); it is checked by the `gh api` command in this row's check and recorded in hosting.md. (3) `docs/security/hosting.md` records, from a deploy on `main`: the observed headers (`strict-transport-security`, `x-content-type-options`, `access-control-allow-origin`, `cache-control`), whether `github.io` is HSTS-preloaded, the Pages settings (`https_enforced` true, source "GitHub Actions", `github-pages` environment limited to `main`), the one-off curl results of 2026-12-11, and each 8.1 row with its status and evidence | `shellcheck .github/scripts/check-pages.sh` clean; `bash .github/scripts/check-pages.sh https://dirkharrington.github.io/chronograph/` exits 0 with an `ok` line for each of (a)-(g); positive controls, each must exit 1 with a `FAIL` line for the named assertion: `https://dirkharrington.github.io/chronograph-missing/` (a), `http://dirkharrington.github.io/chronograph/` (rejected argument), `https://dirkharrington.github.io/chronograph` without the slash (rejected argument); the next `pages.yml` run on `main` is green including `verify`, and the ci.yml permission-shape step still passes (verify adds no `pages`/`id-token`); `gh api repos/dirkharrington/chronograph/pages --jq .https_enforced` prints `true`; `docs/security/hosting.md` has one entry per 8.1 row | `.github/scripts/check-pages.sh`, `.github/workflows/pages.yml`, `docs/security/hosting.md` | D7 (done), Q14 (answered) |

---

## 12. Open questions

**Answered 2026-12-11:** Q2, hosting on GitHub Pages (user, in chat). Consequences: ADR 0005, sections 6.1, 6.2, 8.1,
F20 rules P1-P7, F20b, D7, D7b; follow-up questions Q14 and Q15.

**Answered 2026-12-10:** the user approved every proposed default below. Q2 (hosting) stayed open then; Q4 means the user approves the candidate photos before F6c commits them. Q8: the section 7 tokens stand (Figtree, glass surfaces at 72% opacity with 14px blur, digits clamp to 13rem). The mockup's moss `#3f8a4f` gives about 4.2:1 against white text, below the AA 4.5:1 the contrast test requires, so the accent is section 7's `#47683A` (light) / `#9DC183` (dark).

| # | Question | Proposal (used until answered) |
|---|---|---|
| Q1 | TypeScript 6.0 or 7.x? 7.0 is the latest stable, but typescript-eslint doesn't support it yet | 6.0.x now, upgrade when typescript-eslint supports TS 7 (ADR 0001) |
| Q2 | Where will it be hosted, and at what base path? Needed for HTTP security headers (frame-ancestors, HSTS, nosniff, Referrer-Policy), manifest `scope` and any cost | **Answered: GitHub Pages (user, 2026-12-11).** Project site `https://<user>.github.io/chronograph/`, base `/chronograph/` from one build-time value (`CHRONOGRAPH_BASE`, 6.1). No custom headers: meta CSP and referrer meta, frame guard for framing, HSTS/nosniff/CORS as Pages sends them (8.1). Deploy by GitHub Actions after the gates pass (D7, D7b). Repo and domain details: Q14, Q15 |
| Q3 | Figtree is OFL-1.1, not CC0. Allow OFL for fonts only? | Yes for fonts only, listed in ASSETS.md. Alternative: system font stack |
| Q4 | Who picks and approves the 6-8 background photos? | Frontend proposes candidates (source page + licence) from the themes in section 9; the user approves before F6c commits them |
| Q5 | A timer that ended while the app was closed: ring if it ended up to 60 min ago, otherwise show a "finished at" note? | 60 min |
| Q6 | Preset chips (R1) aren't in Direction C. Show them only in the empty state? Which values? | 1, 3, 5, 10, 25 min. Originally empty state only; since B19 (2026-12-13) always shown, above the recents |
| Q7 | Alt+1-0 is taken by tab switching on Linux browsers. Accept, or add a second binding? | **Resolved by B8 (2026-12-14, contract 1.15.0; agree with Q36-Q39).** The premise was half right: Chrome and Firefox on Linux use Alt+1-9 for tabs but don't reserve them, so the page got them first and took them from the user (2.3). Second binding Alt+Shift+1-0 on every platform; plain Alt+1-0 only where nothing else uses it (Q36); cards stay clickable |
| Q8 | Exact token values (moss green, digit size, glass opacity) are in the mockup artifact, which the builders may not be able to open | Use the proposed values in section 7; the user supplies the mockup values or approves these |
| Q9 | Add desktop Firefox and WebKit to Playwright (Safari is a primary target)? | Chromium `desktop` + `phone` required; WebKit and Firefox as a non-blocking CI job (required since 2026-12-20, Q58) |
| Q10 | Alarm loops until Stop with no limit. Add an auto-silence (for example after 10 min) while keeping the alert open? | No limit, as specified |
| Q11 | Longest timer allowed: 24 h? | 24 h |
| Q12 | (2026-12-11) A timer whose end passes while the device sleeps rings late on wake. Should the alert then also say "Ended at 14:05", as it does after a reload? | **Answered: yes (user, 2026-12-11).** Contract 1.7.0: `TimerView.lateRing`, one rule for live, boot and adopted rings: late when the ring starts more than 60 s after the end (3.3). Tasks F9c, F18b |
| Q13 | **Answered 2026-12-11 by the user: keep as proposed (No).** (2026-12-11) A tab that sleeps for hours still rings on wake (the reducer has no ring window), now with "Ended at", while a reload after more than 60 min shows the missed note instead. Make a live ring more than `RESTORE_RING_WINDOW_MS` late a missed note too? | No: keep ringing on wake (unchanged behaviour; the user is back at the device, and "Ended at" now tells them it is old). Changing it would touch the reducer and T14's "alarm always sounds" assumption |
| Q14 | **Answered 2026-12-11 by the user: a public repo named `chronograph`, Pages source "GitHub Actions" (base `/chronograph/`).** (2026-12-11, from Q2) The repo has no remote yet. Which GitHub account and repo name, and public or private? Pages on a private repo needs a paid plan (Pro, Team or Enterprise); the site itself is public either way. Someone with admin rights must set Settings > Pages > Source to "GitHub Actions" | A **public** repo named `chronograph` under the user's account (no cost; base `/chronograph/` as designed). Another name: set the repository variable `CHRONOGRAPH_BASE=/<name>/`. Blocks D7b only |
| Q15 | **Answered 2026-12-11 by the user: stay on `<user>.github.io` (T16 accepted; every Pages site on the account is the user's own code).** (2026-12-11, from Q2) Stay on `<user>.github.io` or use a custom domain? The github.io origin is shared with every other Pages site of the account (T16), and moving later loses each user's saved recents and settings and the installed app (6.1). A custom domain costs a registration fee and DNS upkeep, needs domain verification (T13), builds with `CHRONOGRAPH_BASE=/`, and its HSTS header isn't configurable either | **Project site on github.io** if every Pages site of the account is the user's own code; decide before the app is shared with anyone, because switching later resets users' data. Choose a custom domain now if one is planned at all |
| Q16 | (2026-12-13, B1) The backlog table lists "+1 min, +5 min, −1 min"; the B1 story lists only +1 and −1. Add a "+5 min" button? | **No, +1 and −1 only** (the story's acceptance criteria). `adjust(deltaMs)` already takes any step, so "+5 min" later is a UI-only change with no contract bump |
| Q17 | (2026-12-13, B1) Keyboard shortcuts for −1 / +1 min? `+` and `-` currently type into the command bar from anywhere (2.3) | **None for now**; the buttons are in the tab order. If wanted: `+`/`=` and `-` while running or paused with focus outside a text field, taking those two keys away from "type anywhere" (a `ShortcutAction` contract change) |
| Q18 | (2026-12-13, B1) After adjusting, should Reset go back to the duration as started (4 min) or to the adjusted total (5 min)? | **As started** (`timer.durationSeconds`), matching what Reset does today after the alert's +1 min. "Adjusted total" is possible without a schema change (Reset to `segmentMs`), but it would also turn Reset after the alert's +1 min into a 1-minute reset |
| Q19 | (2026-12-13, B22, the backlog's open question) Should clearing also be possible from the command bar, for example Enter on an empty bar, or a time with no name, reusing the last duration? | **No command-bar change.** Typing just the time (`4m`) already starts an unnamed timer of that length, and the unlabelled recent card (or Alt+N) restarts it, so "reuse the duration without the name" already works for a new run; the B22 button covers the running one. Enter on an empty bar is invisible, would replace the "Type a name and a time" hint with an action, and needs a rule for which duration is "last" (the running timer's or `recents[0]`'s). Revisit with B10 (rename a recent) if users ask |
| Q20 | (2026-12-13, B22) A mis-click on "Clear label" loses the running timer's name with no way back (there's no rename). Add an Undo, for example in a toast? | **No Undo for now.** The name is still on the recent card, the button is a deliberate 44 px target beside the label, and "Label cleared" is announced. An Undo toast needs its own focus and timing design; a general "rename the running timer" fits better with B10 (2026-12-14: B10 renames cards only and leaves the running timer alone, Q42) |
| Q21 | (2026-12-13, B22) The backlog says a cleared timer shows "the time alone while running". The design shows "Timer" in the heading, as for any timer started without a name. OK? | **"Timer".** The `h1` names the countdown section and the `role="timer"` digits (`aria-labelledby`); an empty heading would leave both without a name and fail axe's `empty-heading` rule and make a cleared timer look different from one started unnamed |
| Q22 | (2026-12-13, B20) With "Drain down", what should the bar show when no timer is set (idle, "Ready")? | **Empty, as with "Fill up"** (value 0). There's no time left to show, and a full bar would look like a timer waiting to run. Consequence: on Start the drain bar goes from empty to full in one short transition (none under reduced motion). Alternative: full when idle, so Start doesn't move it, but the idle bar then claims 100% remaining of nothing **Agreed by the user, 2026-12-13.** |
| Q23 | (2026-12-13, B18) Rotation intervals and default? | **5 min, 15 min and 1 hour; default 15 min.** These are the backlog's examples. An enum keeps the guard simple and the delay bounded (T2). Another value later is a `chronograph.display` v2 (ADR 0007), so settle the list now. A custom interval is not offered **Agreed by the user, 2026-12-13.** |
| Q24 | (2026-12-13, B18) Keep rotating while a timer is running, paused or ringing, or hold the photo until the timer is idle? | **Keep rotating.** A step re-renders only the Background layer (the digits never change), the crossfade keeps text contrast throughout (2.1, checked mid-fade in B18d), and the alert covers the page while ringing. Holding during timers would add a rule linking two stores, and the photo would jump when the timer ends. If wanted later, it is a UI-only change (no schema change) **Agreed by the user, 2026-12-13.** |
| Q25 | (2026-12-13, B4, the backlog's open question 4) Do pinned timers count toward the 10, or have their own allowance? | **They count toward the 10, and up to 10 can be pinned.** The desktop 5 × 2 grid and Alt+1-0 then still cover every card, and pins never push the page longer. Recents hidden by pins stay saved and return on unpin. Alternative: a separate cap of 5 on top of 10 recents, giving 15 cards and 3 rows on desktop, with Alt reaching only the first 10 **Agreed by the user, 2026-12-13.** |
| Q26 | (2026-12-13, B4) The backlog says "recents migrate to v2". The design instead moves pinned timers into a new key, `chronograph.pins`, and leaves recents v1 (ADR 0009). OK? | **Yes, new key.** An older tab open after the update can't drop a pin or wipe the recents, and it keeps a working recents list. With a v2 it would show an empty list until reloaded, and so would every user after a rollback. The cost is two keys written per pin or unpin, which the design orders so another tab never sees a card missing **Agreed by the user, 2026-12-13.** |
| Q27 | (2026-12-13, B4) With all 10 places pinned, the backlog says new timers "aren't recorded". The design still saves them in recents but doesn't show them ("…new timers aren't listed"). OK? | **Save, don't show.** Older tabs record them anyway, and unpinning one then shows the latest recent instead of an empty slot. If the user wants nothing kept, "Reset saved data" clears it (T11) **Agreed by the user, 2026-12-13.** |
| Q28 | (2026-12-13, B7) Where are presets edited? | **In Settings, in a "Presets" section.** The chip stays a one-click start with a 44 px target, and there's no hidden long-press or edit mode on the main screen. Alternative: an edit (pencil) button per chip, which doubles the controls next to every chip and crowds the phone layout **Agreed by the user, 2026-12-13.** |
| Q29 | (2026-12-13, B7) How many presets, and can the user remove them all? | **Up to 8, and yes.** Eight fit on one desktop row and two phone rows. With none, no Presets list shows, and "Restore default presets" in Settings brings the five back. Duplicates (same name and time, any case) are refused with "Already a preset" **Agreed by the user, 2026-12-13.** |
| Q30 | (2026-12-13, B4 and B7) Pins and editable presets both keep "usual" timers one click away. Ship both? If a preset and a pinned recent are the same timer, both show | **Ship both, independently.** Presets can be set up without running a timer first and have no Alt keys; pins come from use and take Alt+1-0. Hiding one when it matches the other would make chips appear and vanish as recents change. Drop B7 if pins alone are enough **Agreed by the user, 2026-12-13.** |
| Q31 | (2026-12-14, B24, the backlog's first open question) Should a dismissed sound check stay dismissed after a reload? That needs a new saved key and a contract change | **No: dismissed until the page reloads.** Most items are fixable states (volume 0, audio locked, notifications blocked), so a saved dismissal could later hide a real problem. Settings always lists everything. No key means no schema, fixtures, guard or "Reset saved data" change, and contract 1.14.0 stays storage-free. Cost: on a phone, the caution and hint come back once per app launch, at the first start, until dismissed. If that annoys, a later `chronograph.hints` v1 (`{ version: 1, dismissed: ['mobile-background', 'apple-volume-hint'] }`, hints and cautions only, never problems) is a new key with no migration (as ADR 0007) **Agreed by the user, 2026-12-14.** |
| Q32 | (2026-12-14, B24, the backlog's second open question) Add a "Test sound" button to Settings, or does the preview bell cover it? | **The bell covers it; no new button.** A preview plays the chosen sound at the current volume, through the same session claim as the alarm (3.13.2), so it tests exactly what can be tested. The Sound check block says so ("The bell next to each sound plays it at this volume, the same way the alarm will"), and the iPhone hint points to it. A second control that does the same thing adds a target and a name to explain. Alternative: a "Test alarm" button that loops the chosen sound for 3 s, which would show the loop gap but nothing more about audibility **Agreed by the user, 2026-12-14.** |
| Q33 | (2026-12-14, B25, ADR 0010) Which session policy ships? Changing the type with no gesture is allowed by the spec and by WebKit's source, but no source confirms that a running context becomes audible through the silent switch when the type changes under it | **Target `on-sound`, gated by the iPhone checklist (3.13.4).** Merge B25 with `while-armed` (PR #36's in-gesture sequence, so it can't regress the confirmed fix, and taps while idle no longer pause music) unless S0-S8 pass under `on-sound` on the branch build first. Then flip the constant in a one-line PR once they pass. Needs you to run the checklist on your iPhone **Agreed by the user, 2026-12-14.** |
| Q34 | (2026-12-14, B25) While the alarm sounds, other apps' audio is paused, and it doesn't resume after Stop. Accept? | **Accept.** Only `playback` plays through the silent switch. The API has no "mix with others" option, and every mixable type is muted by the switch in WebKit, so mixing would bring the silent-alarm bug back. An alarm interrupting music is also the expected behaviour on a phone. The page can't restart another app's audio **Agreed by the user, 2026-12-14.** |
| Q35 | (2026-12-14, B24) Show the "Keep this page open with the screen on" caution on every phone and tablet (iOS, iPadOS and Android), or only on iPhone and iPad? | **Every phone and tablet.** Mobile browsers freeze or throttle background pages, and none can ring a web alarm while the device is locked, so it applies to all of them. It is a caution, says "may not", and is dismissed per page load. Desktop never sees it, since background desktop tabs still ring (ADR 0002) **Agreed by the user, 2026-12-14.** |
| Q36 | (2026-12-14, B8) Stop handling plain Alt+1-0 where the browser or desktop uses it (Linux and BSD: Chrome and Firefox tabs; Android: Chrome tabs; ChromeOS: shelf apps), detected from the user agent? | **Yes.** Today the page takes Linux users' tab keys while it has focus, and Alt+2 pressed to reach tab 2 replaces the running timer with card 2. Alt+Shift+1-0 does the same job on every platform. Windows and Mac keep Alt+1-0 (nothing clashes, and users already know it). A wrong guess only adds or drops the plain-Alt alias (T18). Alternative: keep Alt+1-0 everywhere (one rule, no detection), and Linux users keep losing their tab keys on this page **Agreed by the user, 2026-12-14.** |
| Q37 | (2026-12-14, B8) How should people find the keys? | **A "Keyboard shortcuts" list in Settings, plus `aria-keyshortcuts` on each Restart button; no visible hint on the cards.** Ten "Alt+Shift+N" labels would crowd the 5 × 2 grid, and phones rarely have a keyboard. Alternatives: a `title` tooltip on each Restart button (mouse only, and screen readers may read it twice with `aria-keyshortcuts`), or one muted line under "Recent" on desktop ("Alt+Shift+1 to 0 restarts a card") **Agreed by the user, 2026-12-14.** |
| Q38 | (2026-12-14, B8) Orca uses Alt+Shift+1-6 to list headings while its structural navigation is on (browse mode, outside text fields), so there those six chords go to Orca. Accept? | **Accept.** Every candidate clashes with screen readers somewhere, and this is the smallest overlap: bare digits and `r` clash with NVDA, JAWS, Orca and VoiceOver browse modes, and Ctrl+Alt with Windows AltGr. Alt+Shift+7-9 and 0, focus mode (Orca+A), the bar and the card buttons all still work, and the Settings note says to use focus mode. B8f row K7 checks it **Agreed by the user, 2026-12-14.** |
| Q39 | (2026-12-14, B8) Keep Alt+Shift+digit working inside the command bar? On a Mac that means Option+Shift+digit characters (`⁄ € ‹ › ﬁ ﬂ ‡ ° · ‚` on the US layout) can't be typed there | **Yes, as Alt+digit already works in the bar** (and already takes Option+digit characters, including `€` on the UK Mac layout). Restarting from the bar without leaving it is the point of the key, and these characters are rare in a timer name. Alternative: not in the bar, so Mac users can type them, at the cost of a different rule in one field **Agreed by the user, 2026-12-14.** |
| Q40 | (2026-12-14, B10) Where does renaming live, and is the card layout change acceptable? A third icon button doesn't fit beside the text in a 185 px desktop card, so the Rename, Pin and Delete row moves under the card text on every layout (as on phones today), and desktop cards get one 44 px row taller | **A Rename button on every card, opening a small "Rename timer" dialog; accept the taller cards.** The fix sits on the card with the typo, Restart stays one click, every target is 44 px, and the modal gives Esc, focus trap, the phone sheet and "no shortcuts while typing" for free (3.4b). Alternatives: a "Recent timers" list in Settings (no card change, but far from the typo and a second copy of the list), or inline editing in the card (too narrow, and the first non-modal text field, so Esc would stop the running timer) **Agreed by the user, 2026-12-14.** |
| Q41 | (2026-12-14, B10) When the new name matches another card (same name ignoring case, same time), merge them or refuse? | **Merge, and say so first.** The hint reads "Matches another card, tea · 4 min. Saving merges them." and Save announces "Merged with tea, 4 min". The survivor is what the storage guards' dedupe keeps: the newer recent, the pin over a recent, the earlier pin. The usual case is a typo card next to the correct one, which is the clutter B10 is meant to remove; both cards start the same timer, so nothing is lost. Alternative: refuse with "Already a card" as the Presets editor does ("Already a preset"), and the user deletes the typo card by hand; a one-line change in the dialog, no contract change beyond `renameTimer` returning the same lists **Agreed by the user, 2026-12-14.** |
| Q42 | (2026-12-14, B10) Should renaming a card also rename the running or paused timer started from it (Q20 suggested a rename of the running timer might fit B10)? | **No: the timer keeps its name.** The timer carries no card id, so the link would be a guess by name and time, and the same `tea 4m` may have been started from the bar, a preset chip or another tab. It keeps B22's rule that the timer and its card are separate records, and it needs no timer contract change. The countdown's "Clear label" still drops the running name. If wanted, "Rename" next to "Clear label" on the countdown is its own backlog item (a `setLabel` timer event generalising `clearLabel`, contract change to `TimerEvent` and `TimerActions`) **Agreed by the user, 2026-12-14.** |
| Q43 | (2026-12-14, B10) The Rename field holds a name only, so `tea 4m` typed there becomes the name "tea 4m" on a 4-min card. Accept, or read it like the command bar? | **Accept, and show it.** The hint shows the card text before Save ("tea 4m · 4 min"), and the time line says "The time stays 4 min.". Reading a time in the field would mean deciding what a different time does (refuse? change the card's time, which makes it a different timer?), and names like "level 2 boss" would be split. Alternative: refuse a name that ends in a time with "Type the name only", which adds a rule the bar doesn't have **Agreed by the user, 2026-12-14.** |
| Q44 | (2026-12-15, B12) What does "Clear all recents" clear: only the unpinned recents, or the pinned timers too? | **Unpinned recents only**, including those hidden while all 10 places are pinned; pins, presets and settings stay, and the dialog says so. A pin is a deliberate keep, made and removed one card at a time, and an everyday tidy-up shouldn't destroy it. Alternatives: (a) pins too, a fuller privacy reset in one step, at the cost of the user's setup (a two-line change: B12a's rule and the dialog text); (b) a checkbox in the dialog, "Also remove pinned timers", off by default, which covers both at the cost of one more control and a `clear({ includePinned })` signature **Agreed by the user, 2026-12-15.** |
| Q45 | (2026-12-15, B12) Where does the control live? The brief suggested next to "Reset saved data", but that button is only on the error screen (ErrorBoundary), not in Settings | **A "Clear" button beside the "Recent" heading, and at the top of the open sheet on phone**, where the names are seen. Alternative: a "Saved data" section in Settings with "Clear recent timers", which could later also hold a reachable "Reset saved data"; it is further from the list and nothing in Settings shows the recents **Agreed by the user, 2026-12-15.** |
| Q46 | (2026-12-15, B12) Confirm first, or clear at once with an Undo? | **Confirm**, in a small alertdialog with focus on Cancel. No new storage, no timed toast, and the names are gone in every tab the moment it is confirmed, which is the privacy point. An Undo keeps the list in memory for a few seconds, needs a toast with its own focus and timing rules (Q20 declined one), and undoing would be a second cross-tab write **Agreed by the user, 2026-12-15.** |
| Q47 | (2026-12-15, B12) A tab that missed the `storage` event (restored from the back/forward cache, or a discarded tab brought back) still holds the old list, and its next start would write the cleared names back. Re-read the lists when a tab wakes? | **Yes**: the recents store re-reads `chronograph.recents` and `chronograph.pins` on the existing wake signal (visible, `pageshow`, focus) and adopts what changed, never writing (task B12b). It also fixes the same staleness for pins and renames. Cost: one more optional store dependency. Alternative: accept the risk and say so; drop B12b **Agreed by the user, 2026-12-15.** |
| Q48 | (2026-12-15, B12) Should clearing also remove the running or paused timer's name? | **No.** Clear removes history; the running timer is the present, and it keeps counting with its name, as Rename leaves it (Q42). The dialog says "a running timer stays", and Stop or "Clear label" (B22) removes that name. Alternative: also clear the running timer's label in the same action (a second store and a `TimerActions.clearLabel` call from the dialog) **Agreed by the user, 2026-12-15.** |
| Q49 | (2026-12-15, B9) Keep Pause/Resume and Reset visible in focus view, or show only the time, label and progress? | **Keep them.** On a phone or a touch screen they are the only way to pause without leaving the view, they are two 44 px buttons under the bar, and Space still works from the keyboard. Clear label and −1/+1 min are hidden. Alternative: hide both (cleaner; pausing then needs Space or leaving first); only B9e item (7) changes **Agreed by the user, 2026-12-15.** |
| Q50 | (2026-12-15, B9) When the browser ends fullscreen (its Esc, the macOS green button, Android back), leave focus view too, or stay in focus view in the window? | **Leave too.** One Esc then always returns to the normal page, whichever browser took the key, and the user never has to guess which of two states they're in. Alternative: stay in the CSS-only view (a second Esc leaves); only the store's change handler changes, and the Esc grace stays **Agreed by the user, 2026-12-15.** |
| Q51 | (2026-12-15, B9) Keep the screen awake in focus view (Screen Wake Lock API)? | **Not in B9.** It is a new browser capability with its own failure modes (released whenever the tab is hidden, battery cost, support that arrived late in Firefox and Safari), it needs re-acquiring on wake and a setting to turn it off, and a desktop second screen usually follows the OS sleep setting the user already chose. Propose it as a backlog item of its own if second-screen use shows the display sleeping. Alternative: request it while focus view is on and a timer runs, release on leave, no setting **Agreed by the user, 2026-12-15.** |
| Q52 | (2026-12-15, B9) Accept Alt+Shift+F's overlaps: Orca's browse-mode "list form fields" (Linux), and Option+Shift+F (`Ï`) not typing in the command bar on a Mac? | **Accept**, as Q38 and Q39 did for Alt+Shift+digit. Orca users switch to focus mode or use the button; `Ï` is rare in a timer name and still types in every other field. Alternative: a key with no letter (for example Alt+Shift+Enter), which is harder to remember and isn't free in every browser either **Agreed by the user, 2026-12-15.** |
| Q53 | (2026-12-15, B9) Fade out the Leave button (and hide the pointer) after a few seconds without input, for a cleaner second screen? | **No, not now.** A control that disappears is harder to find for touch, screen magnifier and switch users, and it needs timers and input listeners with their own tests. The button is one small 44 px icon in a corner. Alternative: fade it to a token opacity after 3 s without pointer or key input and back on any input, never under `prefers-reduced-motion` **Agreed by the user, 2026-12-15.** |
| Q54 | (2026-12-15, B26) Hold the wake lock whenever focus view is on, or only while focus view is on **and** a timer runs or rings? | **Whenever focus view is on.** Focus view is the user's explicit "show this on that screen", and a paused or just-finished ("Ready") timer is still something they want to read across the room. It is one rule tied to one store, with no link to the timer (as Q24 kept rotation apart from the timer), and every request comes from the entry gesture or a wake, which WebKit needs (3.15.2); a timer started by another tab or a ring ending has no gesture. Cost: focus view left on while idle keeps the screen on until the user leaves it or hides the tab. Alternative: hold it in focus view only while the timer is running or ringing, releasing it when paused or idle; `startKeepAwake` gains a `timer` dependency, the port is unchanged (B26b, B26d items 1 and 3) **Agreed by the user, 2026-12-15.** |
| Q55 | (2026-12-15, B26) On by default with no switch, or a Settings switch? | **No switch.** Entering focus view is already the opt-in and leaving it the opt-out, so a switch would guard a choice the user just made. No storage key, schema, Settings row or migration (B2 needed a settings v2 for its switch, one reason it was discarded). Alternative: "Keep the screen on in focus view", on by default, in a new display-preferences field; a `chronograph.display` v2 with migration and a contract change **Agreed by the user, 2026-12-15.** |
| Q56 | (2026-12-15, B26) Say anywhere that focus view keeps the screen on? While it holds, most desktops neither sleep the display nor auto-lock, so an unattended machine stays unlocked (T20) | **Yes, in one place**: the Settings shortcut list's Alt+Shift+F text becomes "Focus view: show only the timer and keep the screen on. The same keys leave it." (B26c). No toast, no status chip and no message when it fails, as the brief asks. Alternative: say nothing (drop B26c); or add it to the Focus view button's `title` too, which changes B9's tested title text **Agreed by the user, 2026-12-15.** |
| Q57 | (2026-12-15, B29) How should WebKit's offline tests get past `upgrade-insecure-requests` on `http://localhost`? | **(a) Run the WebKit project over HTTPS on localhost, with a per-run CA trusted only on the CI runner** (10.1). It is the only option that tests the shipped CSP on every PR, it deletes the response-rewriting `localhostUpgrade` shim, it can't change the shipped bytes, and it adds no runtime request. Cost: about 40 s on the non-blocking job and three small CI files. Alternatives: (b) a post-deploy WebKit check of the live site (highest fidelity, but after the deploy and flaky in the 10-minute CDN window, Q59); (c) a test-only build without the directive (cheap, but it tests a CSP no user gets) **Agreed by the user, 2026-12-15.** |
| Q58 | (2026-12-15, B29) Once WebKit passes offline, should its run become a required check? | **Not yet.** Keep e2e-cross-browser non-blocking. After 10 consecutive green WebKit runs on PRs, consider a separate WebKit job as a third required check (a ruleset change only the user can make; separate so Firefox's audio skips and flakes don't block). Alternative: required from the start, which risks blocking merges on an engine-specific flake no one can reproduce locally **Agreed by the user, 2026-12-15.** **Promoted by the user, 2026-12-20:** after 36 green runs in a row on each, Firefox and WebKit run as separate jobs and both are required. |
| Q59 | (2026-12-15, B29) Also add option (b), a WebKit offline check of the live https site after each deploy? | **No, not now.** (a) covers the shipped bytes and CSP before merge; D7b already checks the live host's files, CSP meta and types. (b) runs after the deploy (it can't stop one), is flaky in the 10 minutes after a deploy (6.2), costs about 2 minutes per push to main, and needs a new job with `contents: read` beside the deliberately token-less `verify`. Revisit if a Pages-only SW problem ever appears. Alternative: a `verify-webkit` job in `pages.yml` that runs `offline.spec.ts` against `page_url` **Agreed by the user, 2026-12-15.** |
| Q60 | (2026-12-15, B29) If B29a's probe shows Playwright's Linux WebKit ignores the system trust store, use `ignoreHTTPSErrors: true` on the WebKit project instead? | **Yes, on that project only, and only if the service worker installs under it.** The page, build and CSP under test are the same; only chain validation against a localhost server is skipped. If WebKit won't register a SW on an origin with a certificate error either, B29 comes back to the architect with (b) as the proposal. Alternative: go straight to (b) **Agreed by the user, 2026-12-15.** |
| Q61 | (2026-12-15, B29) Add a phone-sized WebKit project (iPhone viewport and touch) to the cross-browser job while the TLS harness is there? | **Not in B29**; a backlog item of its own if wanted. Phone layout is covered by the Chromium `phone` project, iOS behaviour by the real-device checklists (3.13.4), and a second WebKit project roughly doubles the WebKit minutes. Alternative: add `phone-webkit` (`devices['iPhone 13']`) to the TLS project list now; B29b gains one project and B29c's check one more list **Agreed by the user, 2026-12-15.** |
| Q62 | (2026-12-17, B6, backlog open question 1) Widen the CSP to `img-src 'self' blob:` for a drawn favicon, or use static icons only? | **Answered: static icons, no CSP change (user, 2026-12-17).** Nine bundled SVGs (eight ring steps, one alert) swapped by href; ADR 0011, design 3.16, contract 1.20.0 |
| Q63 | (2026-12-20, B16) Show a Stop button on every timer, including when only one is running? It is the one visible change for a single timer that the decisions force: today the only way to end a timer without a keyboard is to start another, which now adds instead of replacing | **Yes, on every timer, always**, after Reset, 44 px. Decision 1 says each timer ends through its own controls, and without it a phone user couldn't get back to "Ready", so the update toast (idle only) would never show. Alternative: Stop only while two or more are set; a single timer on a phone then can't be ended except by letting it ring **Agreed by the user, 2026-12-20.** |
| Q64 | (2026-12-20, B16) On a phone with 3 or 4 timers the command bar is pushed below the screen and needs a scroll. Accept, or move the bar above the timers on phones while two or more are set? | **Accept.** Tiles are compacted so two timers and the bar still fit at 360 × 780 (3.17.4), and a fifth start is refused anyway at 4. Moving the bar changes the reading and tab order only on phones and only sometimes, which is harder to learn. Alternative: bar first on phones with two or more timers (one CSS `order` rule plus a DOM move, and the e2e and a11y order checks for phones) **Agreed by the user, 2026-12-20.** |
