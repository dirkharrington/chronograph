---
name: ci-linux-user-agent
description: CI runs Playwright on Linux, so headless navigator.userAgent contains "Linux"; any UA-dependent behaviour needs a pinned UA in e2e
metadata:
  type: project
---

Since B8 (contract 1.15.0, 2026-12-14) `DeviceTraits.altDigitsTaken` turns off plain Alt+digit when the user agent has
X11/Linux/CrOS. CI's headless Chromium UA has "Linux", and the phone project's Android UA too, so e2e that presses
Alt+DigitN must `test.use({ userAgent: <Windows UA> })`, or it fails on CI while passing on a Mac.

**Why:** local runs on macOS and CI on ubuntu diverge silently for anything derived from `detectDevice`.
**How to apply:** when a design reads the user agent, say in the e2e task row which UA each spec pins. jsdom's UA is
"(linux)" lower case, so unit tests pass explicit navigator stubs. Related: [[negative-checks-positive-control]].
