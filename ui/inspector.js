import {
  toggleId,
  holdMs,
  toggleRow,
  toggleLook,
  presets,
  presetColors,
  customizePreset,
  artwork,
  offlineColors,
  toggleTarget,
  associatedMic,
  disabledSlash,
  enabledRim,
  glyph,
  paths,
  colors,
  svg,
  state,
  palette,
  imagePalette,
  toggleColors,
  uploadColors,
} from "./model.js";
const main = document.querySelector("main"),
  statusLine = document.querySelector("#status"),
  add = document.querySelector("#add");
let editing = "on";
let toggle = false,
  rows = [],
  devices = [],
  expanded,
  error = "",
  pendingPicker,
  chooseIcon,
  save;
window.connectElgatoStreamDeckSocket = (
  port,
  context,
  event,
  info,
  encoded,
) => {
  const action = JSON.parse(encoded);
  editing = "on";
  toggle = action.action === toggleId;
  rows = action.payload.settings.rows || [];
  if (toggle) {
    rows = [toggleRow(rows[0])];
    add.hidden = true;
    document.querySelector("header strong").textContent = "Toggle Audio Device";
  }
  expanded = rows[0]?.uid;
  const socket = new WebSocket("ws://127.0.0.1:" + port);
  const send = (data) => socket.send(JSON.stringify({ context, ...data }));
  chooseIcon = (row) => {
    if (pendingPicker) return;
    const id = crypto.randomUUID();
    pendingPicker = { row, id };
    send({
      event: "sendToPlugin",
      action: action.action,
      payload: { request: "pickIcon", id },
    });
    draw();
  };
  save = () => {
    if (
      socket.readyState !== undefined &&
      socket.readyState !== WebSocket.OPEN
    ) {
      statusLine.textContent =
        "Settings disconnected. Reselect the key and retry.";
      return;
    }
    send({
      event: "setSettings",
      payload: { ...action.payload.settings, rows },
    });
  };
  socket.onopen = () => {
    socket.send(JSON.stringify({ event, uuid: context }));
    send({
      event: "sendToPlugin",
      action: action.action,
      payload: { request: "devices" },
    });
    add.disabled = false;
    draw();
  };
  socket.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.event !== "sendToPropertyInspector") return;
    if (msg.payload.picker) {
      if (pendingPicker?.id !== msg.payload.picker) return;
      const { row } = pendingPicker;
      pendingPicker = null;
      draw();
      if (msg.payload.error) statusLine.textContent = msg.payload.error;
      else if (msg.payload.image && ownsArtwork(row))
        decodeIcon(msg.payload.image, row);
      return;
    }
    devices = msg.payload.devices;
    if (toggle && !rows[0].id) rows[0].restoreId = msg.payload.restoreId || "";
    error = msg.payload.error;
    draw();
  };
  socket.onclose = () => {
    statusLine.textContent = "Disconnected. Reselect this key in Stream Deck.";
    main.inert = true;
    add.disabled = true;
  };
};
function ownsArtwork(target) {
  return rows.some(
    (r) =>
      r === target ||
      (toggle && (r.disabled === target || r.offline === target)),
  );
}
function change() {
  save();
  draw();
}
add.onclick = () => {
  expanded = crypto.randomUUID();
  rows.push({ uid: expanded, flow: "output", icon: "speaker", ...colors });
  change();
  main.lastElementChild.scrollIntoView({ block: "nearest" });
};
function options(select, flow, value, name, empty, choose) {
  select.add(new Option(empty, ""));
  const matches = devices.filter((d) => d.flow === flow);
  if (value && !matches.some((d) => d.id === value))
    select.add(new Option((name || "Device") + " (offline)", value));
  for (const d of matches) {
    const duplicate = matches.filter((x) => x.name === d.name).length > 1;
    const option = new Option(
      d.name +
        (duplicate ? " · " + d.id.slice(-7, -1) : "") +
        (d.active ? " ✓" : "") +
        (d.status && d.status !== "Enabled" ? " · " + d.status : ""),
      d.id,
    );
    option.title = d.id;
    select.add(option);
  }
  select.value = value || "";
  select.onchange = () => {
    choose(select.value, matches.find((d) => d.id === select.value)?.name);
    change();
  };
}
function canvas() {
  const c = document.createElement("canvas");
  c.width = c.height = 144;
  return c.getContext("2d");
}
async function preview(row, on, img) {
  if (row.icon !== "custom" || !row.custom) {
    img.src = "data:image/svg+xml," + encodeURIComponent(svg(row, on));
    return;
  }
  const source = new Image();
  source.src = row.custom;
  await source.decode();
  const ctx = canvas();
  ctx.drawImage(source, 0, row.centered ? 0 : 12);
  const pixels = ctx.getImageData(0, 0, 144, 144);
  const [ink, bg] = imagePalette(row, on);
  const tint = ink
    .slice(1)
    .match(/../g)
    .map((x) => parseInt(x, 16) / 255);
  for (let i = 0; i < pixels.data.length; i += 4)
    for (let j = 0; j < 3; j++) pixels.data[i + j] *= tint[j];
  ctx.putImageData(pixels, 0, 0);
  ctx.globalCompositeOperation = "destination-over";
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 144, 144);
  if (row.enabledRim || (!on && row.slash)) {
    const composite = ctx.getImageData(0, 0, 144, 144);
    if (row.enabledRim) enabledRim(composite.data);
    else disabledSlash(composite.data, ...palette(row, on));
    ctx.putImageData(composite, 0, 0);
  }
  img.src = ctx.canvas.toDataURL();
}
// Read bytes before decoding so embedded browsers need no file URL access.
async function importIcon(file, row) {
  let data;
  try {
    data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reader.onabort = reject;
      reader.readAsDataURL(file);
    });
    if (!file.size) throw Error("Empty file");
  } catch {
    statusLine.textContent =
      "File unavailable. Copy the image from an image viewer and paste it here.";
    return;
  }
  return decodeIcon(data, row);
}
async function decodeIcon(data, row) {
  let custom;
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = data;
    });
    const ctx = canvas();
    const scale = 144 / Math.max(image.naturalWidth, image.naturalHeight);
    const w = image.naturalWidth * scale,
      h = image.naturalHeight * scale;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, (144 - w) / 2, (144 - h) / 2, w, h);
    custom = ctx.canvas.toDataURL("image/png");
    if (!custom.startsWith("data:image/png;base64,"))
      throw Error("Encoding failed");
  } catch {
    statusLine.textContent =
      "Image could not be decoded. Export as PNG, JPEG or WebP and retry.";
    return;
  }
  if (!ownsArtwork(row)) return;
  selectUpload(row);
  Object.assign(row, { centered: true, custom, preserveColors: !toggle });
  try {
    change();
  } catch {
    statusLine.textContent =
      "Image loaded but settings could not be saved. Reselect the key and retry.";
  }
}
document.addEventListener("paste", (event) => {
  const row = rows.find((r) => r.uid === expanded);
  const image = Array.from(event.clipboardData.files).find((file) =>
    file.type.startsWith("image/"),
  );
  if (row && image) {
    event.preventDefault();
    importIcon(image, artwork(row, editing));
  }
});
function selectUpload(row) {
  if (row.icon !== "custom") row.previousIcon = row.icon;
  row.icon = "custom";
}

function removeUpload(row, deviceRow) {
  if (row.icon === "custom") {
    if (Object.hasOwn(paths, row.previousIcon)) row.icon = row.previousIcon;
    else if (row === deviceRow)
      row.icon = deviceRow.flow === "input" ? "microphone" : "speaker";
    else delete row.icon; // Resume following Enabled.
  }
  delete row.preserveColors;
  delete row.previousIcon;
  delete row.custom;
  delete row.centered;
  change();
}

function appearance(article, deviceRow) {
  const row = artwork(deviceRow, editing);
  const selectedIcon = row.icon || deviceRow.icon;
  const looks = article.querySelector(".looks");
  const previews = new Map();
  const presetSelect = document.createElement("select");
  const preserve = selectedIcon === "custom" && row.preserveColors === true;
  if (selectedIcon === "custom") {
    const label = document.createElement("label");
    label.className = "caption preserve";
    label.innerHTML = '<input type="checkbox">Preserve original image colors';
    label.firstChild.checked = preserve;
    label.firstChild.onchange = () => {
      row.preserveColors = label.firstChild.checked;
      change();
    };
    looks.before(label);
  }
  if (toggle) {
    const picker = document.createElement("label");
    picker.className = "caption";
    picker.textContent = "Color preset";
    presetSelect.add(new Option("Custom", ""));
    for (const name of Object.keys(presets))
      presetSelect.add(new Option(name, name));
    presetSelect.value = deviceRow.preset;
    presetSelect.onchange = () => {
      deviceRow.preset = presetSelect.value;
      change();
    };
    picker.append(presetSelect);
    const tabs = document.createElement("div");
    tabs.className = "states";
    const names = { on: "Enabled", off: "Disabled", offline: "Offline" };
    for (const [mode, name] of Object.entries(names)) {
      const button = document.createElement("button");
      button.setAttribute("aria-pressed", editing === mode);
      button.setAttribute("aria-label", name);
      button.innerHTML = `<img alt="${mode} preview"><span>${name}</span>`;
      const img = button.querySelector("img");
      previews.set(mode, img);
      button.onclick = () => {
        editing = mode;
        draw();
      };
      tabs.append(button);
      preview(toggleLook(deviceRow, mode), mode === "on", img);
      if (artwork(deviceRow, mode).showStatus) {
        const caption = document.createElement("small");
        caption.textContent = name;
        button.append(caption);
      }
    }
    article.querySelector(".tiles").before(picker, tabs);
    const status = document.createElement("label");
    status.innerHTML =
      '<input type="checkbox">Show ' + names[editing] + " text";
    status.firstChild.checked = !!row.showStatus;
    status.firstChild.onchange = () => {
      row.showStatus = status.firstChild.checked;
      change();
    };
    looks.after(status);
    if (editing !== "on") {
      const inherit = document.createElement("button");
      inherit.className = "inherit";
      inherit.textContent = row.icon
        ? "Use Enabled icon"
        : "Following Enabled icon";
      inherit.disabled = !row.icon;
      inherit.onclick = () => {
        delete row.icon;
        change();
      };
      tabs.after(inherit);
    }
  }

  const tiles = article.querySelector(".tiles");
  for (const name of Object.keys(paths)) {
    const btn = document.createElement("button");
    btn.title = name;
    btn.setAttribute("aria-pressed", selectedIcon === name);
    btn.innerHTML = `<svg viewBox="0 0 64 64">${glyph(name, "currentColor")}</svg>`;
    btn.onclick = () => {
      row.icon = name;
      change();
    };
    tiles.append(btn);
  }
  if (row.custom) {
    const custom = document.createElement("button");
    custom.title = "Custom image";
    custom.setAttribute("aria-pressed", row.icon === "custom");
    const image = new Image();
    image.src = row.custom;
    custom.append(image);
    custom.onclick = () => {
      selectUpload(row);
      change();
    };
    tiles.append(custom);
    const remove = document.createElement("button");
    remove.className = "remove-upload";
    remove.textContent = "Remove uploaded icon";
    remove.disabled = pendingPicker?.row === row;
    remove.onclick = () => removeUpload(row, deviceRow);
    tiles.after(remove);
  }

  const upload = document.createElement("button");
  upload.title = "Upload PNG, JPEG or WebP";
  upload.className = "upload";
  upload.textContent = "＋";
  upload.disabled = !!pendingPicker;
  if (pendingPicker?.row === row) upload.textContent = "…";
  upload.onclick = () => chooseIcon(row);
  tiles.append(upload);
  article.ondragover = (event) => event.preventDefault();
  article.ondrop = (event) => {
    event.preventDefault();
    const selected = event.dataTransfer.files[0];
    if (selected) importIcon(selected, row);
  };
  for (const mode of toggle ? [editing] : ["on", "off"]) {
    const photo = toggle && mode === "on" && selectedIcon === "custom";
    const values = () =>
      photo ? deviceRow.uploadColors : mode === "offline" ? row : deviceRow;
    const defaults = photo
      ? uploadColors
      : mode === "offline"
        ? offlineColors
        : toggle
          ? toggleColors
          : colors;
    const prefix = mode === "offline" ? "off" : mode;
    const box = document.createElement("div");
    box.className = "look";
    box.innerHTML = toggle
      ? `<button title="Reset ${mode} colors">↺</button>`
      : `<strong>${mode === "on" ? "On" : "Off"}</strong><button title="Reset ${mode} colors">↺</button><img alt="${mode} preview">`;
    const img = previews.get(mode) || box.querySelector("img");
    const refresh = () =>
      preview(toggle ? toggleLook(deviceRow, mode) : row, mode === "on", img);
    const fields = [prefix, prefix + "Bg"];
    if (toggle) box.classList.add("compact");
    const reset = box.querySelector("button");
    reset.disabled = !!(toggle && deviceRow.preset);
    reset.onclick = () => {
      if (toggle && deviceRow.preset) return;
      for (const field of fields) values()[field] = defaults[field];
      change();
    };
    for (const field of fields) {
      const label = document.createElement("label");
      label.textContent = field === prefix ? "Icon" : "BG";
      const input = document.createElement("input");
      input.type = "color";
      input.title =
        mode + " " + (field === prefix ? "icon tint" : "background");
      input.disabled = preserve && field === prefix;
      input.value = input.disabled
        ? "#ffffff"
        : (toggle && presetColors(deviceRow, mode)?.[field]) ||
          values()[field] ||
          defaults[field];
      input.oninput = () => {
        if (toggle && deviceRow.preset) {
          customizePreset(deviceRow);
          presetSelect.value = "";
          reset.disabled = false;
        }
        values()[field] = input.value;
        refresh();
      };
      input.onchange = save;
      label.append(input);
      box.append(label);
    }
    if (!toggle) refresh();
    article.querySelector(".looks").append(box);
  }
}
function draw() {
  main.replaceChildren();
  statusLine.classList.toggle("warn", !!error);
  statusLine.textContent =
    error ||
    (!rows.length
      ? "Add an output or input to start."
      : !devices.length
        ? "No active devices. Check Windows Sound."
        : rows.some((r) => r.id && state(r, devices) === "missing")
          ? "Reconnect offline devices or choose replacements."
          : "✓ Windows default · Offline rows are skipped");
  rows.forEach((row, i) => {
    const article = document
      .querySelector("template")
      .content.firstElementChild.cloneNode(true);
    main.append(article);
    const get = (s) => article.querySelector(s);
    get("b").textContent = i + 1;
    const device = devices.find((d) => d.id === row.id);
    get("span").textContent = device?.name || row.name || "Choose device";
    const current = state(row, devices);
    get("small").dataset.state = current;
    get("small").textContent = !row.id
      ? ""
      : current === "missing"
        ? "Offline"
        : current === "on"
          ? "Default"
          : "";
    get(".summary").onclick = () => {
      expanded = expanded === row.uid ? null : row.uid;
      draw();
    };
    for (const [selector, delta] of [
      [".up", -1],
      [".down", 1],
    ]) {
      const button = get(selector);
      button.disabled = !rows[i + delta];
      button.onclick = () => {
        rows.splice(i, 1);
        rows.splice(i + delta, 0, row);
        change();
      };
    }
    get(".remove").onclick = () => {
      rows.splice(i, 1);
      if (expanded === row.uid)
        expanded = rows[Math.min(i, rows.length - 1)]?.uid;
      change();
    };
    if (expanded !== row.uid) {
      get("section").hidden = true;
      get(".summary").setAttribute("aria-expanded", "false");
      return;
    }
    if (toggle) {
      get(".bar").hidden = true;
      const target = toggleTarget(row, devices);
      statusLine.textContent =
        error ||
        (!target
          ? "Offline · Reconnect or choose another device."
          : target.status + " · " + target.name);
      const hint = document.createElement("p");
      hint.textContent = target?.display
        ? "Tap to disable or enable monitor audio. Keep the display awake."
        : `Tap to disable or enable. Hold ${holdMs} ms to disconnect Bluetooth audio. Tap again to reconnect.`;
      get(".pick").after(hint);
      if (row.flow === "output" && !target?.display) {
        const mic = associatedMic(target, devices);
        const include = document.createElement("label");
        include.className = "caption";
        include.innerHTML =
          '<input type="checkbox">Include associated microphone';
        include.firstChild.checked = row.includeMic;
        include.firstChild.onchange = () => {
          row.includeMic = include.firstChild.checked;
          change();
        };
        const details = document.createElement("p");
        details.textContent = !row.includeMic
          ? "Playback only."
          : mic
            ? "Mic: " + mic.name + " · " + mic.status
            : "No unique Bluetooth mic found. Playback only.";
        hint.after(include, details);
      }
      const slash = document.createElement("label");
      slash.className = "caption";
      slash.innerHTML = '<input type="checkbox">Show slash when disabled';
      slash.firstChild.checked = row.slash;
      slash.firstChild.onchange = () => {
        row.slash = slash.firstChild.checked;
        change();
      };
      get("section").append(slash);
    }
    const [flow, endpoint, mic] = article.querySelectorAll(
      ".pick select, .pair select",
    );
    flow.value = row.flow;
    flow.onchange = () => {
      Object.assign(row, {
        flow: flow.value,
        restoreId: "",
        id: "",
        name: "",
        mic: "",
        micName: "",
      });
      if (["microphone", "speaker"].includes(row.icon))
        row.icon = row.flow === "input" ? "microphone" : "speaker";
      change();
    };
    options(
      endpoint,
      row.flow,
      row.id,
      row.name,
      toggle ? "Follow Windows default" : "Choose device",
      (id, name) => Object.assign(row, { id, name, restoreId: "" }),
    );
    get(".pair").hidden = toggle || row.flow !== "output";
    options(
      mic,
      "input",
      row.mic,
      row.micName,
      "Keep current",
      (mic, micName) => Object.assign(row, { mic, micName }),
    );
    const show = get('div.caption [type="checkbox"]'),
      alias = get('[type="text"]');
    show.checked = row.showName ?? rows.length > 1;
    alias.value = row.alias || "";
    alias.disabled = !show.checked;
    show.onchange = () => {
      row.showName = show.checked;
      alias.disabled = !show.checked;
      save();
    };
    alias.oninput = () => {
      row.alias = alias.value;
      save();
    };
    appearance(article, row);
  });
}
