import { PNG } from "pngjs";
import {
  svg,
  palette,
  imagePalette,
  enabledRim,
  disabledSlash,
} from "../ui/model.js";
export function render(row, on, label) {
  if (row.icon === "custom" && row.custom && !label) {
    try {
      const bytes = Buffer.from(row.custom.split(",")[1], "base64");
      if (bytes.readUInt32BE(16) !== 144 || bytes.readUInt32BE(20) !== 144)
        throw Error("Unexpected image size");
      const png = PNG.sync.read(bytes);
      const [ink, bg] = imagePalette(row, on).map((x) =>
        Buffer.from(x.slice(1), "hex"),
      );
      const data = png.data;
      // Version 1.0 baked 12 pixels of upward offset into uploaded artwork.
      if (!row.centered) {
        const shift = 12 * png.width * 4;
        data.copyWithin(shift, 0);
        data.fill(0, 0, shift);
      }
      for (let i = 0; i < data.length; i += 4) {
        const alpha = data[i + 3] / 255;
        for (let j = 0; j < 3; j++)
          data[i + j] = Math.round(
            (alpha * data[i + j] * ink[j]) / 255 + (1 - alpha) * bg[j],
          );
        data[i + 3] = 255;
      }
      if (on && row.enabledRim) enabledRim(data);
      if (!on && row.slash) disabledSlash(data, ...palette(row, on));
      return "data:image/png;base64," + PNG.sync.write(png).toString("base64");
    } catch {
      label = "Re-upload";
    }
  }
  return (
    "data:image/svg+xml;base64," +
    Buffer.from(svg(row, on, label)).toString("base64")
  );
}
