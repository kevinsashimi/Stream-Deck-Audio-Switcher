export const colors = {
  on: "#102622",
  onBg: "#6ee7c2",
  off: "#939ea9",
  offBg: "#1b222c",
};
export const paths = {
  speaker: "M8 25H19L33 13V51L19 39H8Z M42 23Q50 32 42 41 M49 16Q63 32 49 48",
  earbuds:
    "M22 24H16A9 9 0 1 1 25 15V45Q25 52 18 49V30 M42 24H48A9 9 0 1 0 39 15V45Q39 52 46 49V30 M12 13V17 M52 13V17",
  headphones:
    "M9 38V30A23 23 0 0 1 55 30V38 M9 34Q9 31 20 31V52Q9 52 9 46Z M55 34Q55 31 44 31V52Q55 52 55 46Z",
  microphone:
    "M22 17A10 10 0 0 1 42 17V30A10 10 0 0 1 22 30Z M13 29A19 19 0 0 0 51 29 M32 48V57 M23 57H41 M23 21H29 M23 28H29",
};
export function palette(row, active) {
  const c = { ...colors, ...row };
  return [active ? c.on : c.off, active ? c.onBg : c.offBg].map((x) =>
    /^#[a-f0-9]{6}$/i.test(x) ? x : "#222222",
  );
}
export function svg(row, active, label = "") {
  const [ink, bg] = palette(row, active);
  const path = Object.hasOwn(paths, row.icon) ? paths[row.icon] : paths.speaker;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144"><rect width="144" height="144" fill="${bg}"/><path transform="${label ? "translate(26 10) scale(1.44)" : "translate(20 8) scale(1.625)"}" d="${path}" fill="none" stroke="${ink}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>${label ? `<text x="72" y="124" text-anchor="middle" font-family="Arial" font-size="21" fill="${ink}">${label}</text>` : ""}</svg>`;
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
