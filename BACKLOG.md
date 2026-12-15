# Chronograph feature backlog

Draft of 2026-12-13, written against main `1b1da61`. Every item has to respect the project rules:

- frontend only, with no backend, accounts or runtime network calls;
- CC0 or public-domain assets, each listed in `ASSETS.md`;
- theme tokens only;
- desktop first, with phones down to 360 px and 44 px targets;
- axe-clean;
- 100% coverage;
- OWASP ASVS 4.0.3 L1.

## Status

| ID                         | Status                                                                                      |
| -------------------------- | ------------------------------------------------------------------------------------------- |
| B19                        | Done (PR #15)                                                                               |
| B1                         | Done (design PR #16, build PR #20)                                                          |
| B21                        | Done (PR #21)                                                                               |
| B23                        | Done (PR #22)                                                                               |
| B22                        | Done (design PR #23, build PR #24)                                                          |
| B18, B20                   | Done (design PR #25, build PR #30)                                                          |
| B5                         | Done (PR #27; fixes #29, #31, #33)                                                          |
| B4, B7                     | Done (design PR #28; builds PR #32, #34)                                                    |
| B8                         | Done (design PR #45, build PR #46); Linux checklist K1-K10 not run (no Linux machine)       |
| B10                        | Done (design PR #49, build PR #50)                                                          |
| B12                        | Done (design PR #52, build PR #53)                                                          |
| B6                         | Accepted, not started                                                                       |
| B9                         | Done (design PR #55, build PR #57; real-browser checks FV1-FV4 passed 2026-12-15)           |
| B24                        | Done (design PR #40, build PR #41)                                                          |
| B25                        | Done (PR #40, #41; on-sound shipped in PR #43 after the iPhone checklist passed 2026-12-14) |
| B13                        | Accepted, not started; reopens the "alarm at a clock time" non-goal                         |
| B16                        | Accepted, not started; reopens the "several timers at once" non-goal                        |
| B26                        | Done (design PR #61, build PR #65; real-device checks WL1-WL5 passed 2026-12-15)            |
| B27                        | Done (PR #67)                                                                               |
| B28                        | Done (PR #68)                                                                               |
| B29                        | Done (design PR #69; build PRs #73, #71, #75; WebKit offline e2e passing in CI)             |
| B30                        | Done (PR #74)                                                                               |
| B2, B3, B11, B14, B15, B17 | Discarded (2026-12-13)                                                                      |

## Baseline

Chronograph does one job well: you type a name and a time into one bar, and a single timer rings reliably.

- **Strict parser:** see `src/domain/duration.ts`.
- **Accurate timing:** the timer is stored as an end timestamp, so it survives throttling, sleep and reloads (ADR 0002).
- **Alarm:** loops until stopped, with a title flash and an optional notification.
- **Choices:** 7 synthesised sounds, the last 10 timers with Alt+1–0, and 7 backgrounds plus Plain.
- **Themes:** Light, Dark and System.
- **Offline:** works offline as a PWA under a strict CSP.

The gaps are in the product, not the plumbing:

- **No time adjustment while running.** Time can only be added while the alarm rings.
- **Favourites drop off.** Once 10 newer timers are used, a favourite timer disappears.
- **Presets are hardcoded** and are hidden once you have recents.
- **The screen can sleep** during a timer.
- **The alarm never stops on its own.**
- **No progress outside the tab title.**
- **Only Chromium is tested end to end.**
- **No working recents shortcut on Linux.** Alt+1–9 is taken by the browser there.

## Ranked features

Key:

- **NG** reverses a non-goal in design section 1, so it needs your decision.
- **C** changes the contract (`contracts/modules.md`).
- **S** changes the storage schema, which needs a v2 migration (design section 5).

| ID  | Feature                                                                                | User value                                               | Effort | Risk                                                                                                  | NG / C / S     |
| --- | -------------------------------------------------------------------------------------- | -------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------- | -------------- |
| B1  | Adjust a running or paused timer (+1 min, +5 min, −1 min)                              | Fix a guess without restarting                           | M      | Low                                                                                                   | C              |
| B2  | Keep the screen awake while a timer runs (opt-in)                                      | Countdown stays visible across the room                  | S      | Low; feature-detect the Wake Lock API                                                                 | C, S           |
| B3  | Auto-silence the alarm after N minutes; the alert stays open                           | A forgotten alarm doesn't ring for hours                 | S      | Low                                                                                                   | C, S           |
| B4  | Pin recent timers so they never drop off                                               | Daily timers stay one keystroke away                     | M      | Medium; harder ordering and dedupe rules                                                              | C, S           |
| B5  | Firefox and WebKit end-to-end tests in CI                                              | Safari and Firefox users get the same tested experience  | M      | Medium; WebKit audio and service worker can be flaky                                                  | none           |
| B6  | Countdown progress in the favicon and app badge                                        | See time left from another tab or the dock               | M      | Medium; a canvas favicon needs `img-src blob:` in the CSP                                             | C (CSP)        |
| B7  | Editable preset chips, shown next to recents                                           | Start your usual durations without typing                | M      | Low                                                                                                   | C, S           |
| B8  | Second shortcut for recents on Linux                                                   | One-key restart on Linux                                 | S      | Low                                                                                                   | C              |
| B9  | Focus view (hide the bar and recents, fullscreen)                                      | Clean countdown on a second screen                       | S      | Low; Esc conflicts with leaving fullscreen                                                            | C              |
| B10 | Rename a recent timer                                                                  | Fix typos without cluttering recents                     | S      | Low                                                                                                   | C              |
| B11 | Start from a URL or app shortcut (`?t=tea+4m`)                                         | Bookmark a timer                                         | M      | Medium; new untrusted input path, and no auto-start without a click                                   | C              |
| B12 | "Clear all recents"                                                                    | Privacy reset on a shared machine                        | S      | Low                                                                                                   | C              |
| B13 | Alarm at a clock time ("at 14:30")                                                     | Meetings and departures                                  | M      | Medium; daylight saving and clock changes                                                             | NG, C, S       |
| B14 | Pomodoro focus and break cycles                                                        | Structured focus sessions                                | L      | High; new state machine                                                                               | NG, C, S       |
| B15 | Stopwatch or count-up with laps                                                        | Time open-ended tasks                                    | L      | Medium                                                                                                | NG, C, S       |
| B16 | Several timers at once                                                                 | Cooking several things                                   | L      | High; storage and UI redesign                                                                         | NG, C, S       |
| B17 | Localisation                                                                           | Non-English users                                        | L      | Medium; the parser grammar is English                                                                 | NG, C          |
| B18 | Rotate backgrounds automatically                                                       | A fresh backdrop without visiting Settings               | S      | Low; motion, photo contrast                                                                           | C, S           |
| B19 | Always show presets, with recent timers below                                          | One-click common durations even once you have recents    | S      | Low; layout on 360 px phones, Alt+N still maps to recents                                             | C (design 2.2) |
| B20 | Progress bar direction: count up (fill) or count down (drain)                          | Pick the bar that reads naturally to you                 | S      | Low; keep the progressbar semantics right                                                             | C, S           |
| B21 | Settings button as a cog icon instead of text                                          | A cleaner top bar, matching the bell icons               | S      | Low; keep the accessible name "Settings"                                                              | none           |
| B22 | Clear a timer's label but keep its time                                                | Reuse the same duration without the old name             | S      | Low; label stored in the active timer and recents                                                     | C              |
| B23 | Keep the Settings close button visible while scrolling                                 | Close Settings from anywhere in the dialog               | S      | Low; sticky header must not cover focused controls                                                    | none           |
| B24 | Warn when something could stop the alarm sound                                         | Know before the timer ends that it may be silent         | S      | Medium; the iOS silent switch and system volume cannot be read, so warnings must be hints, not claims | C              |
| B25 | Claim iOS media playback only while a sound plays                                      | Chronograph stops pausing your music or podcast on a tap | S      | Medium; the session must switch before the alarm starts, which may need a gesture iOS has not given   | none           |
| B26 | Keep the screen awake while focus view is on                                           | The countdown on a second screen doesn't sleep           | S      | Low; Wake Lock is missing in some browsers. Narrower than B2, which was discarded on 2026-12-13       |                |
| B27 | Stop the "Ready to work offline" notice covering the timer on phones and in focus view | The countdown is never hidden                            | S      | Low                                                                                                   |                |
| B28 | Keep a preset's Edit and Remove buttons on one line on phones                          | Tidy, predictable preset rows at 360 px                  | S      | Low                                                                                                   |                |
| B29 | Test offline mode in Safari's engine (WebKit e2e)                                      | Confidence that offline works on iPhone and Mac Safari   | S      | Medium; the WebKit service worker in CI may be flaky                                                  |                |
| B30 | Put each sound's preview bell on the left of its name                                  | Bells line up in one column, easy to scan and tap        | S      | Low; layout only, keeps 44 px targets and the "Preview <sound>" name                                  |                |

## Top six stories

### B1: Adjust a running timer (designed, build not started)

As a desktop user timing tea or a meeting, I want to add or remove a minute while the timer runs, so that I can correct my estimate without restarting.

- **Buttons:** while running or paused, "+1 min" and "−1 min" buttons appear under the countdown. Each is at least 44 px on phones and has an accessible name.
- **+1 min:** adds 60 s. The progress bar recalculates from the new total and stays between 0 and 100%. The change survives a reload.
- **−1 min:** disabled when 60 s or less remain. Remaining time never drops below 1 s.
- **Announcements:** screen readers hear "Added 1 minute" or "Removed 1 minute". Recents are unchanged.
- **Tests:** unit tests for every timer state. axe-clean in light and dark.
- **Before building:** the architect defines the new timer events and how the progress bar treats the extra time.

### B2: Keep the screen awake

As someone timing from across the room, I want the screen to stay on while a timer runs.

- **Setting:** Settings has "Keep screen awake while a timer runs". It's off by default and saved.
- **Behaviour:** while a timer runs and the tab is visible, the app holds a screen wake lock. It releases the lock on pause, stop and idle, and takes it again when you return to the tab.
- **Unsupported browsers:** where the Wake Lock API is missing, the switch is disabled with "Not available in this browser".
- **Errors:** failures are silent, and tests use a fake.
- **Shared migration:** this needs the settings v2 migration, shared with B3 and B7.

### B3: Auto-silence a forgotten alarm

As a user who walked away, I want the sound to stop after a while, with the alert still showing.

- **Setting:** Settings has "Stop sound after": Never (the default, today's behaviour), 1, 5 or 10 minutes.
- **When the limit passes:** the sound and title flash stop, and the alert stays open with "Silenced after N min".
- **Buttons still work:** Stop and +1 min still work, and +1 min re-arms the full alarm.
- **Tests:** a fake-clock test proves the sound stops at exactly N minutes. Another proves Never keeps ringing.

### B4: Pin recent timers (accepted, not started)

As a daily user, I want to pin my regular timers so they never fall off the list.

- **Toggle:** each card has a "Pin <label>" / "Unpin <label>" toggle that works from the keyboard.
- **Ordering:** pinned cards come first. The list stays at 10, and only unpinned cards are dropped.
- **Stability:** starting a pinned timer doesn't reorder the pinned cards. Alt+N follows the order on screen.
- **Migration:** existing recents migrate to v2 with nothing pinned, and the storage fixtures cover valid and invalid shapes.
- **Edge case:** with all 10 pinned, new timers still start but aren't recorded, and a hint says so.

### B5: Firefox and WebKit end-to-end tests (accepted, not started)

As a Safari or Firefox user, I want the app tested in my browser.

- **Coverage:** Playwright gains desktop Firefox and WebKit projects that run the timer, keyboard, recents, offline and accessibility tests.
- **CI job:** a separate CI job runs them. It's non-blocking at first.
- **Skips:** anything a browser doesn't support is skipped with a reason, not deleted.
- **Guard:** the CSP-guard reporter stays on for every browser.

### B6: Favicon and app-badge progress (accepted, not started)

As a user working in other tabs, I want the tab icon to show time left.

- **Running:** the favicon shows a progress ring, updated at most every 10 s. It returns to the normal icon when idle.
- **Ringing:** the icon shows an alert state. The installed app's badge shows minutes left where supported.
- **CSP:** any CSP change is limited to `img-src 'self' blob:` and is recorded in `docs/security/`. The alternative is a few static icons, with no CSP change.
- **Colours:** they come from theme tokens, and the icon is legible on light and dark browser chrome.

### B18: Rotate backgrounds automatically (accepted, not started)

As someone who leaves Chronograph open all day, I want the background to change on its own, so the screen stays fresh without my picking one.

- **Setting:** in Settings, Background gains a "Rotate" choice alongside the 7 photos and Plain, with an interval (for example every 5, 15 or 60 minutes). It's saved.
- **Rotation:** the app moves through the bundled photos in order, wrapping round. It skips Plain. It keeps time while the tab is hidden and picks up the right photo on return.
- **Transition:** a short crossfade. With reduced motion on, the photo swaps instantly.
- **Readability:** every photo keeps today's text contrast in light and dark (`e2e/photo-contrast.spec.ts`), and the countdown never flickers during a change.
- **Offline:** uses only the bundled, already-cached photos, with no new assets and no network calls.
- **Tests:** a fake-clock test proves the order and interval, and choosing a single photo stops rotation.

### B19: Always show presets above recent timers (done, PR #15)

As a regular user, I want the preset durations visible all the time, with my recent timers listed below them, so that I can start a common time in one click whatever my history.

- **Layout:** the preset chips always show, above the recents list. Today they show only when there are no recents (`src/components/Recents/PresetChips.tsx`, design 2.2 "Empty").
- **Recents unchanged:** recents keep their order, their limit of 10 and their Alt+1–0 shortcuts. Presets get no Alt shortcuts.
- **Empty state:** with no recents, the presets show with no empty recents section beneath them.
- **Phones:** at 360 px both sections fit without horizontal scrolling, with 44 px targets.
- **Tests:** unit tests for both states (no recents, some recents); axe-clean in light and dark, and on photo backgrounds.
- **Relation to B7:** B19 makes the fixed presets always visible; B7 later makes them editable. Do B19 first.

### B20: Progress bar counts up or down (accepted, not started)

As a user, I want to choose whether the progress bar fills up as time passes or drains down as time runs out, so that it matches how I think about the timer.

- **Setting:** Settings gains "Progress bar": **Fill up** (today's behaviour, the default) or **Drain down**. It's saved.
- **Fill up:** the bar grows from empty to full as time elapses, as now.
- **Drain down:** the bar starts full and shrinks to empty as time runs out.
- **Screen readers:** the progressbar's value and label match what's shown: "Elapsed" with the elapsed % when filling, "Remaining" with the remaining % when draining.
- **Other states:** paused, ringing (full or empty to match the direction) and B1's time adjustments read correctly in both directions.
- **Tests:** unit tests for both directions across running, paused, ringing and after an adjustment; axe-clean in light, dark and on photos.

### B21: Settings button as a cog icon (accepted, not started)

As a user, I want the Settings button in the top bar to be a cog icon rather than the word "Settings", so that the top bar is cleaner and matches the bell icons in Settings.

- **Icon:** a simple cog drawn as inline SVG in the component, coloured with `currentColor` from theme tokens, like the sound-preview bell (PR #13). No icon library or image file.
- **Accessible name:** stays "Settings" (visually hidden text, plus a `title` hover hint), so screen readers and existing tests keep working. `aria-haspopup="dialog"` and focus return on close are unchanged.
- **Size and states:** at least 44×44 px on phones, with hover and focus states like the other buttons. Readable in light, dark and on photo backgrounds.
- **Tests:** unit test for the accessible name and that it opens the dialog; axe-clean in light, dark and on a photo.

### B22: Clear a timer's label, keep its time (accepted, not started)

As a user, I want to clear the name from a timer while keeping its time, so that I can reuse the same duration without the old label.

- **Control:** while a timer is idle (after Stop or Reset), running or paused and has a label, a "Clear label" button appears next to the label in the countdown. It is at least 44 px on phones, with the accessible name "Clear label tea".
- **Effect:** the label is removed and the countdown shows the unnamed default ("Ready", or the time alone while running). The time, the remaining time and the running or paused state are unchanged.
- **Persistence:** the cleared label survives a reload and syncs across tabs. The tab title and the time's-up alert use no label afterwards.
- **Recents:** the recent card the timer started from keeps its label. Starting the unlabelled time again adds an unlabelled recent as usual.
- **Announcements:** screen readers hear "Label cleared".
- **Tests:** unit tests for each state, plus no-op when there is no label; axe-clean in light, dark and on photos.
- **Open question:** should clearing also be possible from the command bar, for example by starting a time with no name to reuse the last duration?

### B23: Settings close button always visible (accepted, not started)

As a user, I want the Settings dialog's Close button to stay on screen when I scroll down, so that I can close Settings without scrolling back to the top.

- **Today:** the "Settings" heading and Close button sit at the top of the dialog body (`src/components/SettingsDialog/SettingsDialog.tsx`) and scroll out of view.
- **Change:** the heading and Close button stay pinned at the top of the dialog while its contents scroll, on desktop and on the phone bottom sheet. The pinned header has the dialog's own background from theme tokens, so content doesn't show through.
- **Focus:** tabbing to a control below the header scrolls it fully into view, never hidden under the pinned header. Esc still closes, and focus still returns to the Settings button.
- **Size:** Close stays at least 44 px on phones; no horizontal scroll at 360 px.
- **Tests:** a unit test that Close is still present and works; an e2e test that scrolls to Credits and checks Close is visible and clickable on desktop and phone; axe-clean in light and dark.

### B24: Warn when something could stop the alarm sound

As someone relying on the alarm, I want to be told when a setting could keep it silent, so I can fix it before the timer ends.

- **What the app can detect and say:**
  - sound is still locked because there has been no tap or key press yet;
  - the in-app volume is at 0;
  - the browser can't play web audio at all;
  - on iOS before Safari 16.4, the Ring/Silent switch will mute the alarm (no `navigator.audioSession`);
  - the timer may not ring while the phone is locked or Safari is in the background;
  - notifications are blocked, so a background alarm can't be shown.
- **What it can't detect:** the iOS silent switch position, the system volume or Do Not Disturb. For these it shows a one-time hint on iPhone and iPad ("Check that your ringer is on and the volume is up"), never a claim.
- **Where:** a dismissible notice near the timer bar when a timer starts with a known problem, and a "Sound check" line in Settings beside the sound choice. No new network calls; theme tokens only; 44 px targets; screen-reader text says the same as the notice.
- **Open questions:**
  - Should a dismissed hint stay dismissed (a new saved setting, so a contract change), or come back each visit?
  - Should Settings offer a "Test sound" that plays the chosen alarm at the current volume? The bell already previews it.

### B25: Claim iOS media playback only while a sound plays

As someone listening to music or a podcast, I want Chronograph to leave my audio alone until it has a sound to play.

- **Background:** the iOS silent-switch fix (PR #36) sets `navigator.audioSession.type = 'playback'` on every tap and on return to the tab. That session is exclusive, so tapping in Chronograph can pause audio in other apps.
- **Idea:** keep the session `'auto'` (or `'ambient'`) while idle. Switch to `'playback'` only to play a preview or a ringing alarm, then switch back when the sound stops.
- **Risk:**
  - The alarm starts without a fresh gesture, so check that iOS lets the session change then and still plays through the silent switch.
  - Testing needs a real iPhone, as with PR #36.
- **Accepted** by the user, 2026-12-14.

## Release groupings

- **Done:** B1, B19, B21, B22, B23.
- **Done since:** B18, B20, B5, B4, B7, B24, B25 (on-sound), B8, B10, B12, B9, B26, B27, B28, B29, B30. Test fixes: Firefox Clear dialog (PR #56), focus view (PR #58) and the a11y focus view settle (PR #78). CI: WebKit trust probe output made command-safe (PR #77). Speed: faster test:ci and 4 e2e workers on CI (PR #80), then parallel verify and e2e jobs (PR #81); CI run 272 s to 135 s and local test:ci 19.3 s to 9.6 s, both about 50% faster. Round 2: CI split into static, unit and 9 e2e shards (PR #84; CI run 140 s to 94 s). Photo-contrast e2e computed in the page (PR #85); test:ci split and parallel halves locally (PR #87; 9.6 s to 7.6 s). Docs: draw.io diagrams (PR #64). Bug fixes: iOS sound (PR #36), desktop update check (PR #37).
- **In progress:** speed round 2: balanced e2e shards and sequential test:ci halves on CI (PR #88).
- **Next:** accepted and not started: B6, B13, B16.
- **Later:** B6 (needs a CSP decision), B13 and B16 (each reopens a non-goal and needs its own design).
- **Discarded:** B2, B3, B11, B14, B15, B17.

## Open questions

1. For favicon progress (B6), is widening the CSP to `img-src blob:` acceptable, or should it use static icons only?
2. Should pinned timers (B4) count toward the 10, or have their own allowance?
3. Should the Firefox and WebKit tests (B5) become blocking once they're stable?
