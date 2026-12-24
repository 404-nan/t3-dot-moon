import { DEFAULT_SERVER_SETTINGS, type ServerSettings } from "@t3tools/contracts";
import { afterEach, expect, it, vi } from "vite-plus/test";

const server = vi.hoisted(() => ({
  settings: null as unknown as import("effect/reactivity").Atom.Writable<ServerSettings>,
  themes: null as unknown as import("effect/reactivity").Atom.Writable<
    ReadonlyArray<object> | null
  >,
}));
vi.mock(import("../../state/server"), async () => {
  const { Atom } = await import("effect/reactivity");
  const { DEFAULT_SERVER_SETTINGS } = await import("@t3tools/contracts");
  server.settings = Atom.make<ServerSettings>(DEFAULT_SERVER_SETTINGS);
  server.themes = Atom.make<ReadonlyArray<object> | null>(null);
  return {
    themeServerSettingsAtom: server.settings,
    themeServerEnvironmentThemesAtom: server.themes,
  } as never;
});

import { getThemeSnapshot, refreshTheme, setTheme } from "../../hooks/useTheme";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { wearDotMoon } from "./dotMoon";

const theme = (id: string) => ({ id, name: id, appearance: "dark", canvas: "#000", accent: "#fff" });
const INSTALLED = [theme("ocean-floor"), theme("dot-moon")];

/** Opens T3 Code on a device: what it has stored, then what its server publishes. */
function open(
  stored: Record<string, string>,
  settings: Partial<ServerSettings> = {},
  themes: ReadonlyArray<object> = INSTALLED,
) {
  const store = new Map(Object.entries(stored));
  const localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  };
  vi.stubGlobal("localStorage", localStorage);
  vi.stubGlobal("window", {
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true,
    localStorage,
  });
  appAtomRegistry.set(server.themes, null);
  appAtomRegistry.set(server.settings, { ...DEFAULT_SERVER_SETTINGS, ...settings });
  refreshTheme();
  const stop = wearDotMoon();
  appAtomRegistry.set(server.themes, themes);
  stop();
  return { theme: getThemeSnapshot().theme, picked: store.get("t3code:theme"), store };
}

afterEach(() => vi.unstubAllGlobals());

it.each([
  { name: "nothing picked", stored: {} },
  { name: "the stock theme in dark", stored: { "t3code:theme": "dark" } },
])("puts Dot Moon on with $name", ({ stored }) => {
  expect(open(stored).theme).toBe("dot-moon");
});

it("leaves a theme picked on the device", () => {
  expect(open({ "t3code:theme": "ocean-floor" }).picked).toBe("ocean-floor");
  expect(open({ "t3code:theme-halves:v1": '{"dark":"ocean-floor"}' }).picked).toBe(undefined);
});

it("leaves a theme the server chose, and waits while Dot Moon is not installed", () => {
  expect(open({}, { defaultTheme: "ocean-floor" }).picked).toBe(undefined);
  expect(open({}, {}, [theme("ocean-floor")]).picked).toBe(undefined);
});

it("does not come back after the user picks the stock theme again", () => {
  const { store } = open({});
  setTheme("system");
  expect(open(Object.fromEntries(store)).theme).toBe("system");
});
