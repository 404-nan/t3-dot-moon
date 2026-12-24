import type { EnvironmentTheme } from "@t3tools/contracts";
import { expect, it } from "vite-plus/test";

import { bundledBackground, withDotMoon } from "./bundledTheme";

const theme = (id: string) => ({ id, name: id, background: "r1" }) as EnvironmentTheme;

it("adds the theme and its picture when the server has none", () => {
  const themes = withDotMoon([theme("ocean-floor")]);
  expect(themes?.map(({ id }) => id)).toEqual(["ocean-floor", "dot-moon"]);
  expect(bundledBackground(themes![1]!.background!)).toContain("dot-moon");
});

it("leaves the copy the server publishes, and its picture", () => {
  const published = [theme("dot-moon")];
  expect(withDotMoon(published)).toBe(published);
  expect(bundledBackground("r1")).toBe(null);
});

it("waits until the server has said what it publishes", () => {
  expect(withDotMoon(null)).toBe(null);
});
