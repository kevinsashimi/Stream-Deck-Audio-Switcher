![Audio Device Switcher for Windows and Stream Deck. A device switcher, lavender Sound Settings sliders and a sky-blue Sound Control Panel key.](docs/keys.svg)

# Audio Device Switcher

Move a game from your speakers to your headphones, bring the headset mic along for a call, or switch back to your desk with one Stream Deck key. The key follows the Windows default even when you change it outside Stream Deck.

> **New in v1.10.0.0** — Choose from four color presets on Toggle Audio Device. New keys start with status text off. Toggle Audio Device includes the matching Bluetooth microphone by default on new and existing output keys. Check the mic name before pressing the key.

**[Download the v1.10.0.0 Windows installer](https://github.com/kevinsashimi/Stream-Deck-Audio-Switcher/blob/v1.10.0.0/dist/com.kevinsashimi.audio.streamDeckPlugin?raw=true)** · [All releases](https://github.com/kevinsashimi/Stream-Deck-Audio-Switcher/releases) · [Troubleshooting](#troubleshooting) · [Build from source](#rebuild-and-test)

## Install on Windows

You need **Windows 10 or 11 x64** and **Elgato Stream Deck 7.1 or later**. The app provides Node.js and the plugin bundles both Windows helpers. No separate audio utility is required.

1. Use the download link above or open the [v1.10.0.0 release](https://github.com/kevinsashimi/Stream-Deck-Audio-Switcher/releases/tag/v1.10.0.0) and follow the installer link. If GitHub displays a file page, choose **Download raw file**.
2. Open Stream Deck, double-click **com.kevinsashimi.audio.streamDeckPlugin** and confirm installation. This build is unsigned. Follow your organization's software policy.
3. Find **Audio Device Switcher** in the actions sidebar. Drag an action onto an empty keypad key.

| Action | What happens when you press it |
| --- | --- |
| **Switch Audio Device** | Selects one device or cycles through your list. Set up the rows below. |
| **Toggle Audio Device** | Tap to disable or enable. Hold to disconnect Bluetooth audio. Tap again to reconnect. |
| **Sound Settings** | Press the **lavender sliders** to open **Settings → System → Sound** and adjust volume, input or output. |
| **Sound Control Panel** | Press the **sky-blue speaker window** to open the classic **Sound → Playback** tab. Right-click the device list and select **Show Disabled Devices** to check a disabled output. |

The two shortcuts work immediately and leave your defaults alone.

## Disconnect or disable an audio device

Drag **Toggle Audio Device** onto a key. Choose **Output** or **Input** and select the device. For wireless headphones, choose their specific output so the key can find them even when they are offline.

- **Tap** to disable or enable the selected Windows endpoint. Bluetooth can stay connected.
- **Hold for 750 ms** to [disconnect Bluetooth audio](https://learn.microsoft.com/en-us/windows-hardware/drivers/audio/ksproperty-oneshot-disconnect). Release the key once the disconnect starts. If the driver refuses or Windows cannot confirm the disconnect, the key alerts you without disabling the endpoint. Other Bluetooth profiles may stay connected.
- **Tap again** while disconnected to try reconnecting the same device. Watch for the rotating ring.

### Bluetooth headsets

Choose the headset’s **Output** and check the mic name under **Include associated microphone**. This option starts checked, including on existing keys. A tap disables or enables both endpoints. **Enabling can turn on a previously disabled microphone.** Uncheck this option for playback-only control. Input keys still control only the selected input.

If Windows shows **Connected mic**, hold the key for 750 ms. The plugin requests a disconnect for each connected audio endpoint, including a mic still connected after playback went offline. Tap again to reconnect. The key artwork follows playback. The inspector shows the mic’s own status. If only one request succeeds, check both endpoints in Windows Sound.

The plugin matches one recording endpoint in the same Windows Bluetooth device container as the output. If Windows exposes no unique match, the key controls playback alone. Device names are never used to guess. Disabling audio can leave Bluetooth connected, and other Bluetooth services can remain connected after both audio profiles disconnect.

**Monitor audio** — Choose the monitor’s HDMI or DisplayPort output directly. Keep the display awake and tap the key. To verify, open Sound Control Panel → Playback and turn on **Show Disabled Devices**. The screen stays on.

| Key state | What a tap does |
| --- | --- |
| Enabled | Disables the endpoint. Windows may route sound or recording to another device. |
| Disabled | Enables the same endpoint. If it stays disconnected, the plugin asks the audio driver to reconnect. |
| Offline | Requests a reconnect if Windows can still find the endpoint. Wired devices need to be plugged back in. |
| Reconnecting | A rotating ring shows that the plugin is waiting for Windows. Additional presses are ignored. |

**Upgrading from 1.2** — Existing keys keep their device and artwork. Tapping disables or enables the endpoint. Disabling a microphone may switch recording to another microphone. Do not use this as a privacy mute. The Bluetooth radio, pairing and Device Manager hardware are left alone.

**Follow Windows default** remembers which endpoint it disconnected or disabled, including across key reloads. Once that endpoint is active again the key resumes following Windows. Re-enabling a device does not force Windows to make it the default. Use **Switch Audio Device** for that. The two keys can sit side by side.

### Color presets

Select a **Toggle Audio Device** key and open **Color preset** above the three previews. Choose **Ice Blue** (the default for new keys), **Soft Mint**, **Lavender** or **Warm Gold**. Each uses a muted shade for Disabled and amber for Offline.

![Four Toggle palettes with Enabled, Disabled and Offline previews](docs/presets.svg)

Existing keys keep their saved colors and label choices. Try a preset and select **Custom** to return to your colors. Editing a preset color copies the palette to Custom and replaces your previous custom colors. For uploaded artwork, uncheck **Preserve original image colors** to see the tint.

**Show Enabled text**, **Show Disabled text** and **Show Offline text** are all unchecked on new keys. Select a state to turn its label on independently.

### Change the Offline icon

1. Select your **Toggle Audio Device** key and click the **Offline** preview.
2. Pick a built-in icon or click **＋** to upload an image. You can also drop or paste an image while Offline is selected.
3. Adjust **Icon** and **BG** for this state. Check **Preserve original image colors** to bypass the tint. The reset arrow restores the state’s default colors.
4. Check **Show Offline text** if you want a caption.

**Disabled** and **Offline** follow the **Enabled** icon until you choose separate artwork. Select **Use Enabled icon** to link them again. Each state keeps its own colors and optional status text. Status text takes priority over the device name. The optional slash applies only to Disabled.

Offline appears when the endpoint is disconnected or missing. The rotating ring takes over during reconnection. If Windows returns an unknown state or an audio error, the key shows that warning.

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

![Twelve audio icons. The seven new choices are soundbar, stereo speakers, headset, television, Bluetooth speaker, laptop and audio interface.](docs/icons.svg)

The seven icons shown in mint were added in v1.7.0.0. On **Switch Audio Device**, expand a device row to choose its icon. On **Toggle Audio Device**, select **Enabled**, **Disabled** or **Offline** first. The picker wraps to fit the inspector. Hover over a tile to see its name.

- **Show name** controls the label for each row. Type a short alias like *Desk* or *Calls*, or clear it to use the Windows name. A single row hides its name by default. Multiple rows show it. Aliases only affect Stream Deck.
- **Artwork** — Select any of the 12 tiles to preview it. The **＋** beside the icons opens a Windows file picker for PNG, JPEG or WebP. You can also drop a file onto the expanded row or paste an image with **Ctrl+V**. Turn off **Show name** if the artwork already contains text.
- **Preserve original image colors** starts unchecked for new uploads. It disables tint without erasing your saved color. BG remains available and shows through transparent areas. A solid image fills the key. Uncheck it to use your saved tint. Switch uses one checkbox per row, and Toggle lets you choose separately for Enabled, Disabled and Offline, even when they share an image.
- **Custom colors** can be reset with **↺** in Custom mode. This restores the legacy colors, including green for Enabled uploads. Choose Ice Blue to match a new Toggle key. Switch keeps its mint background.
- **Remove uploaded icon** appears below the tiles when a row or state has its own upload. This clears the saved copy and leaves the original file on disk. A selected upload reverts to the previous built-in icon when available. Older uploads fall back to the speaker or microphone. Disabled and Offline follow Enabled when they have no previous icon. To remove an inherited upload, select Enabled first.
- **On / Off** — Set the icon tint and background (**BG**) separately for each state. Watch the two previews as you edit. Use **↺** to reset a state.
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

- With a Bluetooth headset, verify the displayed mic, both Playback and Recording tabs after each tap, a mic-only connection after playback disconnects, and reconnect. Repeat with the option unchecked and confirm unrelated mics stay unchanged.
- Check fixed and follow-default disable/enable on both directions. Verify fallback routing, key reload, external state changes, a 750 ms Bluetooth hold, release without reconnecting, then a tap to reconnect and a timeout with the device powered off. Restore enabled states and defaults.
- Press each shortcut and verify the destination, Playback tab and unchanged defaults.
- Install the package and check an actual keypad, inspector layout, endpoint names, title, color contrast, custom image and persistence across profile switches and app restart.
- Verify single output, single input, mixed lists, wrapping and paired operation in Windows Sound. Check the untouched direction and the communications role separately.
- Change defaults outside Stream Deck. Check all visible keys after a refresh. Mute should leave selection unchanged.
- Disconnect and reconnect an endpoint, then a paired microphone. Verify skip, all-offline behavior, recovery and visible failures. Check two keys with different settings and quick consecutive presses.
