![Audio Device Switcher for Windows and Stream Deck. Three keys for switching devices, Sound Settings and the Sound Control Panel.](docs/keys.svg)

# Audio Device Switcher

Move a game from your speakers to your headphones, bring the headset mic along for a call, or switch back to your desk with one Stream Deck key. The key follows the Windows default even when you change it outside Stream Deck.

> **Feature build 1.3.2.0** changes existing Toggle Audio Device keys from mute to disable/enable. Review their targets before pressing them. Use the supplied feature installer or [build from source](#rebuild-and-test). The published 1.1.0.0 installer below predates this action.

**[Download the Windows installer](https://github.com/kevinsashimi/Stream-Deck-Audio-Switcher/blob/v1.1.0.0/dist/com.kevinsashimi.audio.streamDeckPlugin?raw=true)** · [All releases](https://github.com/kevinsashimi/Stream-Deck-Audio-Switcher/releases) · [Troubleshooting](#troubleshooting) · [Build from source](#rebuild-and-test)

## Install on Windows

You need **Windows 10 or 11 x64** and **Elgato Stream Deck 7.1 or later**. The app provides Node.js and the plugin bundles both Windows helpers. No separate audio utility is required.

1. Sign in to GitHub with access to this private repository. Use the installer link above. If GitHub shows a file page, click **Download raw file**. You can also extract **com.kevinsashimi.audio.streamDeckPlugin** from the **dist** folder in the v1.1.0.0 release ZIP.
2. Open Stream Deck, double-click the downloaded installer and confirm installation. This build is unsigned. Follow your organization's software policy.
3. Find **Audio Device Switcher** in the actions sidebar. Drag an action onto an empty keypad key.

| Action | What happens when you press it |
| --- | --- |
| **Switch Audio Device** | Selects one device or cycles through your list. Set up the rows below. |
| **Toggle Audio Device** | Disconnects Bluetooth audio or disables an endpoint. Press again to reconnect or enable it. |
| **Sound Settings** | Opens **Settings → System → Sound** for volume, input and output. |
| **Sound Control Panel** | Opens the classic **Sound** dialog on the **Playback** tab. |

The two shortcuts work immediately and leave your defaults alone.

## Disconnect or disable an audio device

Drag **Toggle Audio Device** onto a key. Choose **Output** or **Input** and select the device. For wireless headphones, choose their specific output so the key can find them even when they are offline.

Choose **On press** in the key inspector.

- **Disconnect Bluetooth audio** sends a [driver disconnect request](https://learn.microsoft.com/en-us/windows-hardware/drivers/audio/ksproperty-oneshot-disconnect) for the selected audio profile. It waits for Windows to report the endpoint disconnected. If the driver refuses or the endpoint stays active, the key alerts you. Other profiles can keep the Bluetooth device connected.
- **Disable endpoint** (default for new keys) disables the selected Windows playback or recording endpoint. Verify in Sound Control Panel with **Show Disabled Devices** turned on. Bluetooth can remain connected.
- **Auto** uses endpoint disable directly for outputs Windows identifies as displays. For other devices it tries Bluetooth audio disconnect first. If the request is unsupported, it falls back to disabling the endpoint.

**Monitor audio** — Select Output, choose the monitor’s HDMI or DisplayPort audio device directly and set On press to Disable endpoint. Keep the monitor awake. Check the Playback tab in Sound Control Panel with Show Disabled Devices enabled. This only changes audio. The screen stays on. Existing keys retain explicitly saved modes.

| Key state | What a press does |
| --- | --- |
| Enabled | Runs the selected disconnect or disable operation. Windows may route sound or recording to another device. |
| Disabled | Enables the same endpoint. If it stays disconnected, the plugin asks the audio driver to reconnect. |
| Offline | Requests a reconnect if Windows can still find the endpoint. Wired devices need to be plugged back in. |
| Reconnecting | A rotating ring shows that the plugin is waiting for Windows. Additional presses are ignored. |

**Upgrading from 1.2** — Existing toggle keys keep their settings, but the button now disconnects audio or disables the endpoint instead of muting it. Disabling a microphone may switch recording to another microphone. Do not use this as a privacy mute. The other direction, Bluetooth radio, pairing and Device Manager hardware are left alone.

**Follow Windows default** remembers which endpoint it disconnected or disabled, including across key reloads. Once that endpoint is active again the key resumes following Windows. Re-enabling a device does not force Windows to make it the default. Use **Switch Audio Device** for that. The two keys can sit side by side.

Customize the **Enabled** and **Disabled** previews independently. The diagonal slash is optional. If Windows cannot report a usable state, the key shows **Unknown** or **Offline**.

### Bluetooth recovery

The device must already be paired. The plugin uses the [Windows Bluetooth audio reconnect request](https://learn.microsoft.com/en-us/windows-hardware/drivers/audio/ksproperty-oneshot-reconnect) on the selected endpoint’s audio filter. It checks for an active endpoint for about 12 seconds after the request. Some drivers do not support this operation or remove the endpoint entirely when disconnected. Power on the device, check Bluetooth in Windows, then retry. If necessary connect manually in Windows Bluetooth settings.

To recover a disabled device manually, open **Sound Control Panel**, choose **Playback** or **Recording**, right-click the list, enable **Show Disabled Devices**, then right-click the device and choose **Enable**. The plugin uses the undocumented Windows IPolicyConfig SetEndpointVisibility method for this operation.

## Make your first switch

Select your **Switch Audio Device** key in the Stream Deck app. Its settings appear below the key grid.

1. Click **＋ Add device**. Choose **Output**, select your speakers and click the speaker icon.
2. Add a second **Output** row for your headphones. Choose the headphones icon. Leave **Pair mic** on **Keep current** for both rows.
3. Press the key. If your speakers were active, your headphones take over. Press again to return to speakers. If neither was active, the first press selects speakers.

Add a monitor as the third row for this cycle. Each arrow represents one press.

![Speakers to headphones to monitor and back to speakers](docs/cycle.svg)

Click a row name to expand it. Use **↑** and **↓** to change the order or **×** to remove a row. Disconnected rows are skipped. For example, unplugging the monitor turns this into a two-way switch until the monitor returns.

## Three setups to try

| Goal | How to configure it |
| --- | --- |
| Always go straight to headphones | Put one **Output** row on a dedicated key. A second press keeps that device selected. |
| Switch between desk and calls | Pair speakers with your desk mic in row one. Pair headphones with the headset mic in row two. If either half of a pair is missing, the whole row is skipped. |
| Change microphones without interrupting playback | Create a key with two **Input** rows. Your output stays where it is. |

**Tip for paired devices** — Choosing **Keep current** on the speakers row leaves the headset mic selected when you switch back. Pair a desk mic explicitly if you want it restored.

## Make the key yours

- **Show name** controls the label for each row. Type a short alias like *Desk* or *Calls*, or clear it to use the Windows name. A single row hides its name by default. Multiple rows show it. Aliases only affect Stream Deck.
- **Artwork** — Choose a speaker, earbuds, headphones, monitor or microphone. The **＋** beside the icons opens a Windows file picker for PNG, JPEG or WebP. You can also drop a file onto the expanded row or paste an image with **Ctrl+V**. Turn off **Show name** if the artwork already contains text.
- **On / Off** — Set the icon tint and background (**BG**) separately for each state. Watch the two previews as you edit. Use **↺** to reset a state. White tint preserves an uploaded image’s colors.
- **Saving** — Changes save per key in your Stream Deck profile. Leave the app’s own key image and title at their defaults so the plugin can update them. Profiles contain selected device IDs, labels and resized 144 × 144 artwork. Keep profile exports private.

## What the Switch Audio Device key is showing

A **✓** in the device list marks a Windows multimedia default. **On** means the row matches that default, even when muted. A paired row needs both defaults to match. When no row matches, the key shows the next available row in its Off colors.

Visible keys refresh every 1.5 seconds. The plugin also checks immediately before and after each switch. In a mixed input/output list, two rows can be active at once. The key advances from the last row it selected while that row remains active. When the key first appears or the previous selection stops matching, it uses the first active row.

## Troubleshooting

| What you see | What to try |
| --- | --- |
| **Set up** | Select the key and add a device row. |
| **Offline** | Reconnect or enable the device in Windows Sound. Check the paired mic too. If a driver change assigned a new device ID, select it again in the row. |
| **Audio error** or a failed switch | Check the Windows Audio service and verify both defaults in Sound Settings. If the helper is blocked, contact your administrator. |
| One app still plays through the old device | Choose **Default** in that app’s audio settings or Windows Volume Mixer. Some apps need a restart. |
| Custom image won’t load | Try a local PNG or copy the image from an image viewer and paste it into the expanded row. |
| A shortcut shows an alert | Press **Win+R** and test `ms-settings:sound` or `control.exe mmsys.cpl,,0` directly. |

<details>
<summary>Windows compatibility and switching behavior</summary>

The helper uses Core Audio MMDevice enumeration and the **undocumented** Windows IPolicyConfig interface for default changes. Windows updates can affect compatibility. Each explicitly selected direction sets console, multimedia and communications roles. Paired changes are sequential and can partially succeed. The plugin preflights both endpoints and reads the multimedia defaults back. Apps pinned to a specific device may ignore system changes.

</details>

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

- Check fixed and follow-default disable/enable on both directions. Verify fallback routing, key reload, external state changes, paired Bluetooth reconnection and timeout. Restore enabled states and defaults.
- Press each shortcut and verify the destination, Playback tab and unchanged defaults.
- Install the package and check an actual keypad, inspector layout, endpoint names, title, color contrast, custom image and persistence across profile switches and app restart.
- Verify single output, single input, mixed lists, wrapping and paired operation in Windows Sound. Check the untouched direction and the communications role separately.
- Change defaults outside Stream Deck. Check all visible keys after a refresh. Mute should leave selection unchanged.
- Disconnect and reconnect an endpoint, then a paired microphone. Verify skip, all-offline behavior, recovery and visible failures. Check two keys with different settings and quick consecutive presses.
