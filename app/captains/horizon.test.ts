import { afterEach, expect, it, vi } from "vite-plus/test";

import { Horizon, placesOn, standAt } from "./horizon";

afterEach(() => vi.unstubAllGlobals());

it.each([
  ["a wide window", 1664, 1000],
  ["a wide and low window", 1664, 544],
  ["a phone", 390, 700],
  ["hardly any window", 320, 120],
])("lets nobody stand outside of %s", (_, width, height) => {
  const shape = { width, height, top: Math.round(height * 0.66), radius: width * 0.76 };
  for (const count of [1, 6, 9, 40]) {
    const { angles, gap } = placesOn(shape, count);
    expect(angles.length).toBeGreaterThan(0);
    expect(angles.length).toBeLessThanOrEqual(count);
    if (angles.length > 1) expect(gap).toBeGreaterThanOrEqual(96);
    for (const { x, y } of angles.map((angle) => standAt(shape, angle))) {
      expect(x).toBeGreaterThanOrEqual(55);
      expect(x).toBeLessThanOrEqual(width - 55);
      expect(y).toBeLessThanOrEqual(height);
    }
  }
});

it.each([
  ["a dark page", false],
  ["paper", true],
])("shows after every step what a whole painting shows, on %s", (_, paper) => {
  vi.stubGlobal(
    "ImageData",
    class {
      readonly data: Uint8ClampedArray;
      constructor(width: number, height: number) {
        this.data = new Uint8ClampedArray(width * height * 4);
      }
    },
  );
  const shape = { width: 240, height: 320, top: 211, radius: 182 };
  const data = Uint8ClampedArray.from({ length: 64 * 64 * 4 }, (_dot, n) => 128 + 99 * Math.sin(n));
  const terrain = { data, width: 64, height: 64 };
  const horizon = new Horizon(shape, 2, terrain, {
    ink: paper ? [25, 25, 23] : [238, 236, 229],
    amber: paper ? [240, 164, 41] : [255, 176, 66],
    paper,
  });
  const { columns, rows } = horizon;
  const screen = new Uint32Array(columns * rows);
  const putImageData = (
    image: ImageData,
    _x: number,
    _y: number,
    left = 0,
    top = 0,
    width = columns,
    height = rows,
  ) => {
    const dots = new Uint32Array(image.data.buffer);
    for (let row = top; row < top + height; row++) {
      for (let index = row * columns + left; index < row * columns + left + width; index++) {
        // A canvas forgets the color of a dot that is clear.
        screen[index] = image.data[index * 4 + 3] === 0 ? 0 : dots[index]!;
      }
    }
  };
  const context = { putImageData } as unknown as CanvasRenderingContext2D;
  const { gap, angles } = placesOn(shape, 3);
  const lights = angles.map((angle, n) => ({
    key: `${n}`,
    angle,
    amber: n === 0,
    gap,
    aimed: false,
  }));
  horizon.setLights(lights);
  horizon.paint(context);
  for (let round = 1; round <= 80; round++) {
    if (round === 30) horizon.setLights(lights.slice(1));
    if (round === 55) horizon.setLights([]);
    horizon.step(context, round / 12);
    const stepped = screen.slice();
    horizon.paint(context, round / 12);
    expect(screen.some((dot, index) => dot !== stepped[index])).toBe(false);
  }
});
