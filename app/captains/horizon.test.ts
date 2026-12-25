import { expect, it } from "vite-plus/test";

import { placesOn, standAt } from "./horizon";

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
