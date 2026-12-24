# Audio Device Switcher

The Switch Audio Device action selects a Windows playback or recording device. Add more rows to cycle through them in order.

## Install on Windows

1. Use **Windows 10 or 11 x64** with **Elgato Stream Deck 7.1 or later**. Open the Stream Deck app.
2. Double-click `com.kevinsashimi.audio.streamDeckPlugin` and confirm installation. The package includes the Windows audio and file picker helpers. Stream Deck supplies Node.js 24. No separate runtime, audio utility or administrator setup is required. This is an unsigned development build. Use only a trusted copy and respect organizational software policies.
3. Drag **Audio Device Switcher → Switch Audio Device** onto a keypad key. Choose **Add device**, select Output or Input, then pick an endpoint. A check mark shows the current Windows multimedia default.
4. For an output, leave **Pair mic** at **Keep current** to preserve input, or select a recording endpoint. Input-only rows leave output alone. Use the arrows to move a row, × to remove it, and the row name to expand it.
5. Toggle **Show name** in each row to show or hide the active key label. Enter a short custom label or clear it to use the Windows name. This does not rename the Windows endpoint. Until you choose a setting, one row hides the label and multiple rows show it.
6. Choose a glyph or press **＋** beside the glyphs to open the native Windows file dialog for PNG, JPEG or WebP. Cancelling keeps your current icon. The plugin stores the resized image without its file path. You can also drop an image on an expanded row or paste copied image pixels with Ctrl+V. If Windows cannot supply the file, open it in an image viewer and copy the image there. For artwork with text, turn off **Show name** to avoid overlapping labels. Uploaded images are resized into a transparent 144 px square. White tint preserves original colors. On and Off each have an icon tint, background (BG), reset and live preview. Leave the Stream Deck key image and title at their defaults for dynamic updates. Settings, including selected IDs, labels and resized artwork, are saved per key in the Stream Deck profile. Treat profile exports as private.

## Windows sound shortcuts

Drag either action from **Audio Device Switcher** onto a separate key. No device list is required and neither shortcut changes your audio defaults.

- **Sound Settings** (mint sliders) opens Settings → System → Sound.
- **Sound Control Panel** (blue speaker window) opens the classic Sound dialog on Playback.

If the key shows an alert, check that Windows can open the destination with Win+R using `ms-settings:sound` or `control.exe mmsys.cpl,,0` respectively.

## Switching and status

- One available row selects directly. With several, the next eligible row follows the active one and wraps. If none match, the first available row wins. An incomplete or disconnected pair is skipped as a unit.
- On means the real Windows multimedia default, regardless of mute. A pair needs both defaults. By default, keys with multiple rows show a shortened active endpoint name. When input and output are both active the last successfully selected row wins while it remains active. On appearance or if that row stops matching, the first matching row wins. The cursor is in memory for the visible key. The inspector shows all matches.
- The plugin refreshes visible keys every 1.5 seconds and reads again before and after switching. Reconnection restores eligibility when the same endpoint ID returns. A driver reinstall or a different port may assign a new ID. In that case select the device again.
- **Set up** means add a row. **Offline** means check connections, enable the endpoint in Windows Sound or replace the selection, including any paired mic. For **Audio error**, check the Windows Audio service and whether the bundled helper is allowed to run. If blocked, contact your administrator. On a failed press, inspect the key in Stream Deck and verify both defaults in Windows Sound before retrying.

The helper uses Core Audio MMDevice enumeration and the **undocumented** Windows IPolicyConfig interface for default changes. Windows updates can affect compatibility. Each explicitly selected direction sets console, multimedia and communications roles. Paired changes are sequential and can partially succeed. The plugin preflights both endpoints and reads the multimedia defaults back. Apps pinned to a specific device may ignore system changes.

## Rebuild and test

Use Node.js 24, npm, Zig 0.13.0 and Chromium. Install Zig on PATH or run `python -m pip install --target .tools ziglang==0.13.0` in this directory. The first build compiles the Windows runtime support files and can take a few minutes. The build cross-compiles on Linux.

```sh
npm ci
npm run build
npm test
npm run validate
npm run pack
```

The inspector test uses /usr/bin/chromium when present. Else set CHROMIUM_PATH to a Chromium executable or run `npx playwright-core install chromium` after npm ci. Tests use synthetic devices and a temporary mock host without the Windows executable. No test sets system defaults.

The lockfile pins the official @elgato/streamdeck SDK 2.1.2 (manifest SDKVersion 2) and @elgato/cli 1.10.8. The last two scripts run `streamdeck validate --no-update-check` and `streamdeck pack --no-update-check` on `dist/com.kevinsashimi.audio.sdPlugin` with bundled schemas. Find the installer under dist. Only the generated plugin directory and installer are replaced on rebuild.

## Manual acceptance on Windows

Use a test profile and note the original defaults for each role privately. Restore them after testing.

- Press each shortcut and verify the destination, Playback tab and unchanged defaults.
- Install the package and check an actual keypad, inspector layout, endpoint names, title, color contrast, custom image and persistence across profile switches and app restart.
- Verify single output, single input, mixed lists, wrapping and paired operation in Windows Sound. Check the untouched direction and the communications role separately.
- Change defaults outside Stream Deck. Check all visible keys after a refresh. Mute should leave selection unchanged.
- Disconnect and reconnect an endpoint, then a paired microphone. Verify skip, all-offline behavior, recovery and visible failures. Check two keys with different settings and quick consecutive presses.
