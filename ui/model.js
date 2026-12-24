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
};
export function palette(row, active) {
  const c = { ...colors, ...row };
  return [active ? c.on : c.off, active ? c.onBg : c.offBg].map((x) =>
    /^#[a-f0-9]{6}$/i.test(x) ? x : "#222222",
  );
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
export const offlineColors = { off: "#ffba65", offBg: "#241e19" };
export function artwork(row, mode) {
  return mode === "offline" ? row.offline : mode === "off" ? row.disabled : row;
}
export function toggleRow(saved) {
  const { behavior, ...row } = saved ?? {};
  return {
    uid: "toggle",
    flow: "output",
    icon: "speaker",
    id: "",
    slash: true,
    includeMic: true,
    ...colors,
    ...row,
    disabled: { ...row.disabled },
    offline: {
      ...offlineColors,
      showStatus: true,
      ...row.offline,
    },
  };
}

// A missing override follows the enabled artwork, including future uploads.
export function toggleLook(row, mode) {
  const override = artwork(row, mode);
  const art = override?.icon ? override : row;
  return {
    icon: art.icon,
    custom: art.custom,
    centered: art.centered,
    on: row.on,
    onBg: row.onBg,
    off: mode === "offline" ? row.offline.off : row.off,
    offBg: mode === "offline" ? row.offline.offBg : row.offBg,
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
