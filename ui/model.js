export const colors = {
  on: "#102622",
  onBg: "#6ee7c2",
  off: "#939ea9",
  offBg: "#1b222c",
};
export const paths = {
  speaker:
    "M18 7H46Q51 7 51 12V52Q51 57 46 57H18Q13 57 13 52V12Q13 7 18 7Z M32 15a5 5 0 1 0 0 10a5 5 0 1 0 0-10Z M32 30a11 11 0 1 0 0 22a11 11 0 1 0 0-22Z M32 36a5 5 0 1 0 0 10a5 5 0 1 0 0-10Z",
  earbuds:
    "M22 24H16A9 9 0 1 1 25 15V45Q25 52 18 49V30 M42 24H48A9 9 0 1 0 39 15V45Q39 52 46 49V30 M12 13V17 M52 13V17",
  headphones:
    "M9 38V30A23 23 0 0 1 55 30V38 M9 34Q9 31 20 31V52Q9 52 9 46Z M55 34Q55 31 44 31V52Q55 52 55 46Z",
  monitor:
    "M10 10H54Q59 10 59 15V40Q59 45 54 45H10Q5 45 5 40V15Q5 10 10 10Z M5 37H59 M32 45V54 M21 54H43",
  microphone:
    "M22 17A10 10 0 0 1 42 17V30A10 10 0 0 1 22 30Z M13 29A19 19 0 0 0 51 29 M32 48V57 M23 57H41 M23 21H29 M23 28H29",
  soundbar:
    "M18 40V10Q18 7 21 7H43Q46 7 46 10V40 M24 24a8 8 0 1 0 16 0a8 8 0 1 0-16 0 M8 41H56Q60 41 60 45V53Q60 57 56 57H8Q4 57 4 53V45Q4 41 8 41Z M12 49H32 M44 49h.2 M52 49h.2",
  "stereo speakers":
    "M8 10H23Q27 10 27 14V50Q27 54 23 54H8Q4 54 4 50V14Q4 10 8 10Z M15.5 21h.1 M9.5 38a6 6 0 1 0 12 0a6 6 0 1 0-12 0 M41 10H56Q60 10 60 14V50Q60 54 56 54H41Q37 54 37 50V14Q37 10 41 10Z M48.5 21h.1 M42.5 38a6 6 0 1 0 12 0a6 6 0 1 0-12 0",
  headset:
    "M8 31V28A24 24 0 0 1 56 28V31 M16 26Q5 26 5 36Q5 46 16 46Z M48 26Q59 26 59 36Q59 46 48 46Z M54 45Q53 56 38 56 M38 56a4 4 0 0 1-4 4H30a4 4 0 0 1 0-8H34a4 4 0 0 1 4 4Z",
  television:
    "M7 10H57Q60 10 60 13V44Q60 47 57 47H7Q4 47 4 44V13Q4 10 7 10Z M17 47L11 54 M47 47L53 54",
  "Bluetooth speaker":
    "M20 21a12 12 0 0 1 24 0 M14 21H50Q60 21 60 31V45Q60 55 50 55H14Q4 55 4 45V31Q4 21 14 21Z M24 31L40 45L31 50V26L40 31L24 45 M13 35v6 M51 35v6",
  laptop:
    "M11 43V13Q11 10 14 10H50Q53 10 53 13V43Z M11 43L4 51Q4 54 8 54H56Q60 54 60 51L53 43 M29 48H35",
  "audio interface":
    "M11 16H53Q60 16 60 23V41Q60 48 53 48H11Q4 48 4 41V23Q4 16 11 16Z M11 35a3 3 0 1 0 6 0a3 3 0 1 0-6 0 M23 35a3 3 0 1 0 6 0a3 3 0 1 0-6 0 M37 32a8 8 0 1 0 16 0a8 8 0 1 0-16 0 M45 32l5-5",
};
export function palette(row, active) {
  const c = { ...colors, ...row };
  return [active ? c.on : c.off, active ? c.onBg : c.offBg].map((x) =>
    /^#[a-f0-9]{6}$/i.test(x) ? x : "#222222",
  );
}
export function imagePalette(row, active) {
  const [ink, bg] = palette(row, active);
  return [row.preserveColors === true ? "#ffffff" : ink, bg];
}
export function glyph(icon, ink) {
  if (!Object.hasOwn(paths, icon)) icon = "speaker";
  if (icon === "speaker")
    return `<path d="${paths.speaker}" fill="${ink}" fill-rule="evenodd"/>`;
  // Align the visible bounds of each drawing with the 64-unit tile center.
  const offset = icon === "headphones" ? 2.5 : icon === "earbuds" ? 4 : 0;
  return `<path transform="translate(0 ${offset})" d="${paths[icon]}" fill="none" stroke="${ink}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
}
export function svg(row, active, label = "") {
  const [ink, bg] = palette(row, active);
  const transform = label
    ? "translate(72 55) scale(1.32)"
    : "translate(72 72) scale(1.5)";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144"><rect width="144" height="144" fill="${bg}"/><g transform="${transform} translate(-32 -32)">${glyph(row.icon, ink)}</g>${!active && !label && row.slash ? `<g stroke-linecap="round"><path stroke="${bg}" stroke-width="18" d="M26 118L118 26"/><path stroke="${ink}" stroke-width="10" d="M26 118L118 26"/></g>` : ""}${label ? `<text x="72" y="124" text-anchor="middle" font-family="Arial" font-size="21" fill="${ink}">${label}</text>` : ""}</svg>`;
}
export function state(row, devices) {
  const main = devices.find((d) => d.id === row.id && d.flow === row.flow);
  const mic = row.flow === "output" && row.mic;
  const pair = mic && devices.find((d) => d.id === mic && d.flow === "input");
  if (!main || (mic && !pair)) return "missing";
  return main.active && (!mic || pair.active) ? "on" : "off";
}
export function plan(rows, devices, last) {
  const states = rows.map((row) => state(row, devices));
  const cursor = rows.findIndex(
    (row, i) => row.uid === last && states[i] === "on",
  );
  const active = cursor < 0 ? states.indexOf("on") : cursor;
  let next;
  for (let i = 1; i <= rows.length; i++) {
    const index = (active + i) % rows.length;
    if (states[index] !== "missing") {
      next = rows[index];
      break;
    }
  }
  return { current: rows[active], next };
}

export const toggleId = "com.kevinsashimi.audio.toggle";
export const holdMs = 750;
export const toggleColors = { ...colors, on: "#392a09", onBg: "#ffe073" };
export const uploadColors = { on: "#56ff78", onBg: "#07391e" };
export const offlineColors = { off: "#ffba65", offBg: "#241e19" };
export const presets = {
  "Ice Blue": { on: "#93c5fd", off: "#64748b" },
  "Soft Mint": { on: "#83e3bd", off: "#60736d" },
  Lavender: { on: "#c4b5fd", off: "#716c85" },
  "Warm Gold": { on: "#fcd782", off: "#827568" },
};
export const defaultPreset = "Ice Blue";

// Keep the previous manual palette intact while browsing presets.
export function presetColors(row, mode) {
  if (!Object.hasOwn(presets, row.preset)) return;
  if (mode === "offline") return offlineColors;
  return { ...presets[row.preset], onBg: "#10151c", offBg: "#10151c" };
}
export function customizePreset(row) {
  const values = presetColors(row, "on");
  if (!values) return;
  Object.assign(row, values);
  row.uploadColors = { on: values.on, onBg: values.onBg };
  Object.assign(row.offline, offlineColors);
  row.preset = "";
}
export function artwork(row, mode) {
  return mode === "offline" ? row.offline : mode === "off" ? row.disabled : row;
}
export function toggleRow(saved) {
  const { behavior, ...row } = saved ?? {};
  // Old builds shared the Enabled palette between glyphs and photos.
  const legacyUpload = row.custom && !row.uploadColors;
  const mint = row.onBg?.toLowerCase() === colors.onBg;
  const whiteMint = legacyUpload && mint && row.on?.toLowerCase() === "#ffffff";
  if (whiteMint || (!row.paletteVersion && mint && row.on === colors.on)) {
    delete row.on;
    delete row.onBg;
  }
  const previous =
    legacyUpload &&
    row.icon === "custom" &&
    row.on &&
    row.onBg &&
    !(row.on === toggleColors.on && row.onBg === toggleColors.onBg)
      ? { on: row.on, onBg: row.onBg }
      : {};
  if (legacyUpload && !previous.on) row.preserveColors = false;
  const upload = { ...uploadColors, ...previous, ...row.uploadColors };
  if (
    row.paletteVersion !== 3 &&
    upload.on === "#ffe073" &&
    upload.onBg === "#392a09"
  )
    Object.assign(upload, uploadColors);
  return {
    uid: "toggle",
    flow: "output",
    icon: "speaker",
    id: "",
    slash: true,
    includeMic: true,
    ...toggleColors,
    showStatus: false,
    ...row,
    paletteVersion: 3,
    uploadColors: upload,
    preset:
      !saved || !Object.keys(saved).length
        ? defaultPreset
        : Object.hasOwn(presets, row.preset)
          ? row.preset
          : "",
    disabled: { showStatus: false, ...row.disabled },
    offline: {
      ...offlineColors,
      showStatus: false,
      ...row.offline,
    },
  };
}

// A missing override follows the enabled artwork, including future uploads.
export function toggleLook(row, mode) {
  const override = artwork(row, mode);
  const art = override?.icon ? override : row;
  const preset = presetColors(row, mode);
  const enabled = preset || (row.icon === "custom" ? row.uploadColors : row);
  const inactive = preset || (mode === "offline" ? row.offline : row);
  return {
    icon: art.icon,
    custom: art.custom,
    centered: art.centered,
    preserveColors: override.preserveColors,
    enabledRim:
      mode === "on" &&
      !row.preserveColors &&
      enabled.on === uploadColors.on &&
      enabled.onBg === uploadColors.onBg,
    on: enabled.on,
    onBg: enabled.onBg,
    off: inactive.off,
    offBg: inactive.offBg,
    slash: mode === "off" && row.slash,
  };
}
export function toggleTarget(row, devices) {
  const id = row.id || row.restoreId;
  return devices.find(
    (d) => d.flow === row.flow && (id ? d.id === id : d.active),
  );
}

// Same diagonal and contrasting outline for custom PNGs and their live previews.
export function disabledSlash(data, ink, bg) {
  const rgb = (color) =>
    color
      .slice(1)
      .match(/../g)
      .map((v) => parseInt(v, 16));
  const line = rgb(ink),
    edge = rgb(bg);
  for (let y = 0; y < 144; y++)
    for (let x = 0; x < 144; x++) {
      const t = Math.min(118, Math.max(26, (x - y + 144) / 2));
      const distance = Math.hypot(x - t, y - (144 - t));
      if (distance <= 9)
        data.set(distance <= 5 ? line : edge, 4 * (y * 144 + x));
    }
}

// Group numbers are valid only within the same Windows enumeration.
export function associatedMic(output, devices) {
  if (output?.flow !== "output" || output.display || !output.bluetoothGroup)
    return;
  const matches = devices.filter(
    (d) => d.flow === "input" && d.bluetoothGroup === output.bluetoothGroup,
  );
  if (matches.length === 1) return matches[0];
}

// A thin status rim stays visible even when a photo covers the background.
export function enabledRim(data) {
  const green = uploadColors.on
    .slice(1)
    .match(/../g)
    .map((x) => parseInt(x, 16));
  for (let y = 0; y < 144; y++)
    for (let x = 0; x < 144; x++) {
      if (x >= 4 && x < 140 && y >= 4 && y < 140) continue;
      const i = (144 * y + x) * 4;
      data.set(green, i);
      data[i + 3] = 255;
    }
}
