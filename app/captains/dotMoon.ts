import { setTheme } from "../../hooks/useTheme";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { themeServerEnvironmentThemesAtom, themeServerSettingsAtom } from "../../state/server";
import { THEME_HALVES_STORAGE_KEY } from "../../themePalette";

const THEME_ID = "dot-moon";
const WORN_KEY = "t3code:captains:dot-moon:v1";
const STOCK_THEMES: ReadonlyArray<string | null> = [null, "system", "light", "dark"];

/** Reads storage, because useTheme reports a picked theme as "system" until it has loaded. */
function hasPickedTheme(): boolean {
  const { defaultTheme, defaultThemeSetAt } = appAtomRegistry.get(themeServerSettingsAtom);
  return (
    !STOCK_THEMES.includes(localStorage.getItem("t3code:theme")) ||
    localStorage.getItem(THEME_HALVES_STORAGE_KEY) !== null ||
    defaultTheme !== "" ||
    defaultThemeSetAt !== ""
  );
}

/** Picks the Dot Moon theme once per device, if it is installed and no other theme was picked. */
export function wearDotMoon(): () => void {
  const wear = () => {
    const published = appAtomRegistry.get(themeServerEnvironmentThemesAtom);
    if (!published?.some((theme) => theme.id === THEME_ID)) return;
    try {
      if (localStorage.getItem(WORN_KEY) !== null) return;
      if (!hasPickedTheme() && !setTheme(THEME_ID)) return;
      localStorage.setItem(WORN_KEY, "true");
    } catch (error) {
      console.error("[CAPTAINS] Could not pick Dot Moon on this device.", error);
    }
  };
  return appAtomRegistry.subscribe(themeServerEnvironmentThemesAtom, wear, { immediate: true });
}
