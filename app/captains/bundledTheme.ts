import type { EnvironmentTheme } from "@t3tools/contracts";

// build.sh copies both files here from dist/.
import theme from "./dot-moon.json";
import moon from "./dot-moon.webp";

export const THEME_ID = "dot-moon";
const BUNDLED = "bundled";
const DOT_MOON = { id: THEME_ID, ...theme, background: BUNDLED } as EnvironmentTheme;

/** Adds the theme this front end ships with, unless the server publishes its own copy. */
export function withDotMoon(
  published: ReadonlyArray<EnvironmentTheme> | null,
): ReadonlyArray<EnvironmentTheme> | null {
  if (published === null || published.some(({ id }) => id === THEME_ID)) return published;
  return [...published, DOT_MOON];
}

/** The picture of the theme above. A theme from the server has its picture on the server. */
export function bundledBackground(revision: string): string | null {
  return revision === BUNDLED ? moon : null;
}
