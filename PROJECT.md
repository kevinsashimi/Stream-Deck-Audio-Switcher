# Audio Device Switcher

## Objective
Switch Windows audio endpoints with one Stream Deck key and show the real default device.

## Requirements
- Per key, add, remove and reorder any number of input or output entries. One entry selects directly. Multiple entries cycle and wrap on press. Skip disconnected devices. Optionally pair an output with a microphone. Preserve the unrelated default when unpaired.
- Compact dark property inspector with numbered rows, direction and device pickers, 12 original audio and device glyphs, selection highlight, custom image upload and preview. Independent active and inactive foreground and background colors with reset for each device. Persist per key.
- Track external changes, including reconnects. Dim inactive keys. Handle missing endpoints and failures visibly. No quotas or badges.

## Architecture
Use stable endpoint IDs, a Windows audio adapter, testable cycling logic, and an Elgato Stream Deck plugin with a property inspector.

## Progress

Cloud reference `6b2d7607-5014-83ee-803e-286a21fde0b1`

Public repository https://github.com/kevinsashimi/Stream-Deck-Audio-Switcher

Branch `feature/audio-switcher` started at `main` commit `0bb48bc`. The owner authorized merging completed plugin releases into main, updating the README and releasing installers on GitHub from v1.6.1.0 onward. See GitHub Releases for published installers. No deployment.

Version 1.10.1.0 includes four keypad actions, per-key inspector, original artwork, custom PNG rendering and a bundled x64 Windows Core Audio helper. The Windows target is 10/11 x64 with Stream Deck 7.1+. The installer is excluded from main. GitHub blocked direct release asset uploads, so the release tag includes the verified installer under dist/.

## Decisions

For Switch Audio Device, On means the Windows multimedia default, independent of mute. Paired rows require both defaults. Mixed lists advance from the last selected row while it remains active, falling back to the first active row on appearance or deselection. The plugin polls visible keys every 1.5 seconds and serializes presses across keys. Explicitly selected flows set all three Windows roles. Default writes use undocumented IPolicyConfig and paired writes are sequential.

## Cloud validation

- Version 1.10.1.0 on feature/audio-switcher preserves colors by default for new Switch uploads. Off remains useful when no row matches. Verified picker, paste, drop and saved opt-out in the inspector. Build, 31 simulated tests, validation, pack and archive checks passed. Local sync and Windows hardware checks pending.

- Version 1.10.0.0 on feature/audio-switcher adds four Toggle presets. New keys use Ice Blue with all status labels off. Saved choices persist. Verified all palettes at 260 px, custom edits, uploads and settings round trips with simulated devices. Local sync pending. Verify upgrades and real key appearance on Windows hardware after installation.

- Version 1.9.2.0 on feature/audio-switcher defaults Enabled uploads to green with a visible border and enables the status label by default. Verified opaque artwork, palette migration, label delivery and saved opt-outs. Windows hardware and local sync remain pending.

- Version 1.9.1.0 on feature/audio-switcher separates Enabled upload and built-in palettes. Preservation is opt-in on new uploads. Chromium checked white-on-mint migration, reset, opt-in persistence and replacement uploads. Windows hardware checks and local sync pending.

- Version 1.9.0.0 on feature/audio-switcher preserves uploaded colors by default and gives Toggle a yellow Enabled palette. Tested transparency, independent inherited state tints, inspector persistence and migration from mint. Physical hardware and local sync pending.

- Version 1.8.0.0 on feature/audio-switcher adds per-row and per-state upload removal. All 27 tests passed, including Chromium checks for persistence, older settings and independent selections. Validation, packaging and installer integrity passed. Windows hardware checks and local sync pending.

- Version 1.7.0.0 adds seven icons and a responsive picker. All 27 tests passed, including centering all 12 glyphs, selecting each new icon at 260 px and restoring selections. Stream Deck validation, packaging and installer integrity checks passed. Windows hardware checks and local sync remain pending.

- Version 1.6.1.0 on feature/audio-switcher changes Sound Settings to lavender (#BBA5FF). Verified the installer contains dark sliders on a lavender background, a mint toggle and a sky-blue panel. All 27 tests, validation and packaging passed. Verified the README illustrations and shortcut colors against the build. The install guide now links to v1.6.1.0. Hardware and local sync pending.

- Version 1.6.0.0 on feature/audio-switcher pairs a Bluetooth output with a unique same-container input by default. Checked the opt-out and mic status in Chromium and tested simulated disable, enable, disconnect, mic-only recovery, reconnect, ambiguous matches and partial failures. Confirm real Windows container reporting and both profile states on hardware. Local synchronization pending.

- Version 1.5.0.0 on feature/audio-switcher adds independent toggle artwork, colors and captions. Chromium at 260 px verified Offline upload, color reset and persistence. The mock host verified the offline image, title and reconnect animation. Windows hardware verification and local sync remain pending.

- Version 1.4.0.0 replaces all toggle modes with tap to disable or enable and a 750 ms hold to disconnect Bluetooth audio. The simulated host confirmed release does nothing and the next tap reconnects with animation. Verify gestures, driver support and display audio on Windows. Local sync pending.

- Version 1.3.2.0 defaults new toggle keys to Disable endpoint. Explicit Bluetooth and Auto preferences persist. Auto bypasses Bluetooth for Windows display audio. Simulated tests covered delayed HDMI/DisplayPort changes and disconnected monitors. Actual monitor driver verification and local sync remain pending on feature/audio-switcher.

- Version 1.3.1.0 on feature/audio-switcher distinguishes Bluetooth audio disconnect from endpoint disable. The user observed rerouting with the Bluetooth connection retained in 1.3.0.0. Added driver disconnect, mode selection and tests for unconfirmed state and fallback. Actual driver behavior and other Bluetooth profiles need Windows testing. Local synchronization pending.

- Version 1.3.0.0 replaces the 1.2 mute behavior with endpoint disable/enable on feature/audio-switcher. Windows may change the default. The toggle remembers the disabled default and checks actual device state after a Bluetooth driver reconnect request. Mock checks covered restart, animation, repeated presses, timeout, retry and inactive device filtering. Windows driver support, endpoint visibility and physical hardware remain unverified. No new merge or release.

- Version 1.1.0.0 adds Sound Settings and Sound Control Panel. Mock host tests verified both shortcut commands, unchanged simulated defaults and launch failure feedback. Actual Windows window activation and Playback tab selection remain unverified.

- Version 1.0.4.0 adds a monitor icon. Selection, saved settings, narrow layouts and centering of all five icons passed in cloud tests. Physical key verification remains pending.

- Version 1.0.3.0 replaces the inspector file input with a bundled native Windows picker. Chromium exercised +, cancellation, invalid data, successful retry, paste and drop. The mock SDK host simulated a selected Unicode path and verified image delivery. Windows dialog operation in Stream Deck still needs manual testing.

- Version 1.0.2.0 renames the action to Switch Audio Device and adds per-row label visibility and aliases. The mock host verified title updates. Chromium verified PNG upload with createImageBitmap unavailable, invalid-file recovery, paste, drag and drop, and persistence. The original user image was visible only in chat. Verify that exact file in the Windows Stream Deck inspector.

- Version 1.0.1.0 centers built-in and uploaded artwork and replaces the volume glyph with a speaker cabinet. Raster checks confirmed all four built-in icons center within one pixel in both states.

- Passed npm ci, npm run build, npm test (31 passed, none skipped), npm run validate and npm run pack. Both CLI commands used --no-update-check. All seventeen installer files passed ZIP integrity checks.
- Synthetic tests cover direct selection, order, wrapping, unavailable devices, reconnects, mixed defaults, mic pairing, Unicode labels, isolated directions, glyphs and custom PNG tinting. A mock Stream Deck host exercised the bundled SDK, two keys, settings events, rapid presses, external changes and failure alerts.
- Chromium checked inspector layout at 260, 280, 320 and 360 px with long names, plus settings round trips, upload, color reset, reordering and removal. No real audio defaults changed.

## Handoff

See [README.md](README.md) for installation, repeatable builds, troubleshooting and the Windows checklist. Real Windows endpoint enumeration, default switching, unplug/reconnect, role behavior, actual Stream Deck installation, profile persistence and hardware display remain unverified on Linux.

Local synchronization pending. The Audio Device Switcher mirror under ChatGPT Workspace is separate. Preserve any local edits, fetch origin and sync feature/audio-switcher for Windows acceptance. Keep local device names, IDs, screenshots and settings out of Git.
