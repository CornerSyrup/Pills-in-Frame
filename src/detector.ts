export const frame = { width: 384, height: 288 };
export const region = { x: 48, y: 42, width: 288, height: 204 };

type Detection = { x: number; y: number; width: number; height: number };
type Settings = { sensitivity: number; minimum: number; maximum: number; colourOnly: boolean };

function median(values: number[]): number {
  values.sort((a, b) => a - b);
  return values[Math.floor(values.length / 2)];
}

export function createDetector(width: number, height: number) {
  const foreground = new Uint8Array(width * height);
  const mask = new Uint8Array(foreground.length);
  const stack = new Int32Array(mask.length);

  return function detect(data: Uint8ClampedArray, settings: Settings) {
    const reds: number[] = [];
    const greens: number[] = [];
    const blues: number[] = [];
    function sample(x: number, y: number) {
      const i = (y * width + x) * 4;
      reds.push(data[i]);
      greens.push(data[i + 1]);
      blues.push(data[i + 2]);
    }

    for (let x = 2; x < width - 2; x += 4) {
      sample(x, 2);
      sample(x, height - 3);
    }
    for (let y = 4; y < height - 4; y += 4) {
      sample(2, y);
      sample(width - 3, y);
    }

    const red = median([...reds]);
    const green = median([...greens]);
    const blue = median([...blues]);
    const backgroundLightness = .30 * red + .59 * green + .11 * blue;
    function lightnessDifference(r: number, g: number, b: number) {
      return Math.abs(.30 * r + .59 * g + .11 * b - backgroundLightness);
    }

    function colourDifference(r: number, g: number, b: number) {
      const dr = r - red;
      const dg = g - green;
      const db = b - blue;
      return Math.max(dr, dg, db) - Math.min(dr, dg, db);
    }

    const lightnessNoise = median(reds.map((r, i) => lightnessDifference(r, greens[i], blues[i])));
    const colourNoise = median(reds.map((r, i) => colourDifference(r, greens[i], blues[i])));
    const lightnessThreshold = Math.max(9, 57 - settings.sensitivity * .46, lightnessNoise * 3 + 7);
    const colourThreshold = Math.max(5, 21 - settings.sensitivity * .22, colourNoise * 2.5 + 3);

    for (let i = 0; i < foreground.length; i++) {
      const p = i * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      foreground[i] = Number(colourDifference(r, g, b) >= colourThreshold ||
        (!settings.colourOnly && lightnessDifference(r, g, b) >= lightnessThreshold));
    }

    // A local majority removes isolated pixels and fills small gaps in solid silhouettes.
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
          mask[i] = foreground[i];
          continue;
        }
        let neighbours = 0;
        for (let offset = -width; offset <= width; offset += width) {
          neighbours += foreground[i + offset - 1] + foreground[i + offset] + foreground[i + offset + 1];
        }
        mask[i] = Number(neighbours >= 5);
      }
    }

    const detections: Detection[] = [];
    const minimumArea = Math.PI * (settings.minimum / 2) ** 2;
    const maximumArea = Math.PI * (settings.maximum / 2) ** 2;
    let blocked = colourNoise > 13 || (!settings.colourOnly && lightnessNoise > 16);
    for (let i = 0; i < mask.length; i++) {
      if (!mask[i]) continue;
      mask[i] = 0;
      stack[0] = i;
      let size = 1;
      let area = 0;
      let left = width;
      let right = 0;
      let top = height;
      let bottom = 0;

      function enqueue(next: number) {
        if (!mask[next]) return;
        mask[next] = 0;
        stack[size++] = next;
      }

      while (size) {
        const p = stack[--size];
        const x = p % width;
        const y = Math.floor(p / width);
        area++;
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
        if (x > 0) enqueue(p - 1);
        if (x < width - 1) enqueue(p + 1);
        if (y > 0) enqueue(p - width);
        if (y < height - 1) enqueue(p + width);
      }

      if (area < minimumArea) continue;
      const boxWidth = right - left + 1;
      const boxHeight = bottom - top + 1;
      const aspect = Math.max(boxWidth / boxHeight, boxHeight / boxWidth);
      if (area > mask.length * .17) {
        blocked = true;
        continue;
      }
      if (area > maximumArea || aspect > 5 || area < boxWidth * boxHeight * .29) continue;
      if (left === 0 || top === 0 || right === width - 1 || bottom === height - 1) {
        blocked = true;
        continue;
      }
      detections.push({ x: left, y: top, width: boxWidth, height: boxHeight });
    }

    detections.sort((a, b) => a.y - b.y || a.x - b.x);
    return { detections, blocked };
  };
}
