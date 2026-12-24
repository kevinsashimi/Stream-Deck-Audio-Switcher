# Audio Device Switcher

## Objective
Switch Windows audio endpoints with one Stream Deck key and show the real default device.

## Requirements
- Per key, add, remove and reorder any number of input or output entries. One entry selects directly. Multiple entries cycle and wrap on press. Skip disconnected devices. Optionally pair an output with a microphone. Preserve the unrelated default when unpaired.
- Compact dark property inspector with numbered rows, direction and device pickers, original speaker, earbuds, headphones and microphone glyphs, selection highlight, custom image upload and preview. Independent active and inactive foreground and background colors with reset for each device. Persist per key.
- Track external changes, including reconnects. Dim inactive keys. Handle missing endpoints and failures visibly. No quotas or badges.

## Architecture
Use stable endpoint IDs, a Windows audio adapter, testable cycling logic, and an Elgato Stream Deck plugin with a property inspector.

## Progress
Private repository https://github.com/kevinsashimi/Stream-Deck-Audio-Switcher
Initial brief on main. Target branch feature/audio-switcher. Cloud launch pending. Local mirror is Audio Device Switcher under ChatGPT Workspace.

## Decisions
Windows first. On means selected Windows default, independent of mute. Mixed lists advance from last selected entry when both directions are active.

## Outstanding tasks
Implement, test, package and document installation. Provide repeatable build and test commands. Verify wraparound, missing devices, external changes, mixed lists, persistence and icon rendering. Validate manifest and package. Report hardware tests separately. Return branch or PR and validation summary.
