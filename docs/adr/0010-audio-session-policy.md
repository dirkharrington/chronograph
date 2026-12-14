# ADR 0010: Claim the iOS playback audio session only while Chronograph needs it

- Status: Proposed (backlog B25, with B24; contract 1.14.0). The shipped policy is decided by the iPhone checklist in
  design 3.13 (task B25c, Q33).
- Date: 2026-12-14

## Context

PR #36 fixed a silent alarm on iPhone. WebKit gives Web Audio the `ambient` category by default, and the Ring/Silent
switch mutes that category. The fix sets `navigator.audioSession.type = 'playback'` before every `AudioContext` create
or resume, and so on every tap, key press and return to the tab (`prepareSession` in `createAudioPorts`). The user
confirmed on a real iPhone that the alarm now sounds with the switch on silent. That behaviour must not regress.

`playback` is an exclusive session type. Each time Chronograph activates it, other apps' audio stops. A user listening
to music or a podcast has it paused by a tap in Chronograph, even when no sound is about to play (backlog B25).

What the sources say (checked 2026-12-14):

- **Spec.** The W3C Audio Session draft (13 Nov 2024) defines `playback`, `play-and-record` and `transient-solo` as
  exclusive, and `ambient` and `transient` as mixable. `auto` is the default: the user agent picks the type from what
  the page plays, and with only Web Audio it computes `ambient`. Setting `type` has no user-activation step. It stores
  the value and applies it in a queued task.
- **WebKit source.** `DOMAudioSession.idl` puts no user-activation attribute on `type`.
  `DOMAudioSession::setType` checks only the `microphone` permissions policy, then calls
  `AudioSession::setCategoryOverride`. `playback` maps to `MediaPlayback` and `auto` to `None`, which clears the
  override and lets the media session manager choose. `transient` and `ambient` both map to `AmbientSound`.
  `AudioSessionIOS::setCategory` calls `AVAudioSession setCategory:…` straight away when the category differs, with no
  `MixWithOthers` option. With no override, `MediaSessionManagerCocoa::updateSessionState` gives a page that has only
  Web Audio `AmbientSound`. The `state` attribute and `statechange` sit behind a second flag
  (`DOMAudioSessionFullEnabled`), and caniuse lists `state` as unsupported, so the page can't read the session back.
- **Apple.** For `AVAudioSession.Category.playback`: "your app audio continues with the Silent switch set to silent",
  and "activating your session will interrupt any other audio sessions which are also nonmixable". For `ambient`:
  "audio from other apps mixes with your audio … the Silent switch … silence[s] your audio".
- **Support.** `navigator.audioSession` shipped in Safari 16.4 (iOS and iPadOS 16.4). WebKit bug 264473 reports no
  sound with `transient`/`transient-solo` on iOS 17. WebKit bug 237322 is the silent-switch bug, closed by this API.

So nothing in the spec or in WebKit asks for a gesture to change the type, and a category change reaches
`AVAudioSession` at once. No source says whether an `AudioContext` that is already running under `ambient`, and muted
by the switch, becomes audible when the category changes to `playback` with no fresh `resume()`. That needs a real
iPhone.

Only `playback` beats the silent switch. Every mixable type maps to `AmbientSound`, which the switch mutes, and the API
has no "playback but mix with others" option. So while the alarm sounds, other audio will be paused whatever we choose.

## Options

1. **Keep PR #36: always `playback`.** Proven, but every tap pauses the user's music. Rejected; it is the B25 bug.
2. **`on-sound`: `auto` while silent, `playback` only while a sound plays.** Claim `playback` when a preview starts
   (inside the click) or when the alarm loop is requested (no gesture: a timer fired). Release to `auto` when the sound
   stops. This gives the most B25 value: music is paused only while Chronograph is actually sounding. Risk: the ring
   path changes the category of a running context with no gesture, which no source confirms.
3. **`while-armed`: `auto` while idle, `playback` from the moment a timer starts until it is idle again.** The claim
   happens in the Start gesture, followed by the same silent-buffer-and-`resume()` sequence PR #36 runs. So when the
   alarm fires, the session and context are in exactly the state they are in today. Music keeps playing while
   Chronograph is idle, but starting a timer pauses it for the timer's whole run.
4. **`ambient` or `transient` while idle instead of `auto`.** In WebKit these give the same category as `auto` for a
   Web Audio-only page (`AmbientSound`). An explicit value adds nothing, and `transient` has a known no-sound bug
   (264473). Rejected.

## Decision

- **Build both policies behind one switch.** The audio service takes an `AudioSessionPort` (`claim()` sets
  `playback`, `release()` sets `auto`) and an `AudioSessionPolicy` (`'on-sound' | 'while-armed'`). The composition root
  feeds it the timer's armed state (`setArmed`). Both policies are unit-tested to 100%. `AUDIO_SESSION_POLICY` in
  `createBrowserServices.ts` chooses one.
- **Target `on-sound`.** It ships only if the iPhone checklist in design 3.13.4 (S0-S8) passes on a build of the branch.
  If a ring check fails (S3, S5 or S6), or the checklist can't be run before merge, ship `while-armed`. It keeps the
  idle-tap fix and the PR #36 behaviour while a timer runs. Switching to `on-sound` later is then a one-line change,
  made after the checklist passes on the live site.
- **Idle type is `auto`**, never an explicit `ambient` (option 4).
- **Order is part of the contract.** A claim always happens before any create, resume or `start()` of an audible
  source that it is for. A preview claims synchronously, before its `unlock()`. A pending loop claims when it is
  requested, before the gesture that creates the context. This keeps PR #36's "session first, then context" order
  wherever a sound is wanted. `unlock()` itself no longer touches the session, so an idle tap claims nothing. Claim
  and release strictly alternate.

## Consequences

- Idle taps, key presses and tab returns no longer pause other apps' audio under either policy. The alarm still pauses
  them while it sounds, and they don't resume on their own after Stop (Q34).
- The page can't read the session state. Whether the ring path works on a device is proven only by the manual
  checklist, not by CI. The unit tests prove the order of calls, and the e2e tests can't (no `audioSession` outside
  WebKit on iOS).
- `prepareSession` (PR #36, never in the contract) is replaced by `session` and `sessionPolicy` in
  `createAudioService`'s deps. Contract 1.14.0 lists them.
- A `Permissions-Policy` that disables `microphone` would make `setType` a silent no-op in WebKit, and the alarm would
  be muted by the switch again. GitHub Pages sends no such header and the frame guard keeps the app out of frames
  (design 8.1). If headers ever become configurable (Q15), `microphone` must not be disabled for the app's own origin.
- If WebKit ever adds a gesture requirement to `type`, `on-sound`'s ring path breaks and `while-armed` doesn't. That
  is the reason both policies are kept in the code.
- This is hard to reverse only in the sense that the user notices it: their music behaviour changes. Hence this ADR.
