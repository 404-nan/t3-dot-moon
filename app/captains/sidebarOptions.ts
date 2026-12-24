import { ProjectIconColor } from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import {
  getLocalStorageItem,
  setLocalStorageItem,
  useLocalStorage,
} from "../../hooks/useLocalStorage";
import { persistClientSettingsPatch } from "../../hooks/useSettings";
import { arrangeSidebar, type Captain, type SidebarPartition, threadKeyOf } from "./captains.logic";

const Names = Schema.Array(Schema.String);
const NO_NAMES: ReadonlyArray<string> = [];

const Sort = Schema.Literals(["recent", "name", "created", "manual"]);
const RowStyle = Schema.Literals(["full", "compact", "line"]);
export type RowStyle = typeof RowStyle.Type;
const CaptainSize = Schema.Literals(["large", "small", "tiny", "list"]);
export type CaptainSize = typeof CaptainSize.Type;

// The later fields have defaults, so options saved by an earlier version still load.
const Options = Schema.Struct({
  sort: Sort,
  crews: Schema.Boolean,
  icons: Schema.Boolean,
  rows: RowStyle.pipe(Schema.withDecodingDefault(Effect.succeed("full" as const))),
  captains: CaptainSize.pipe(Schema.withDecodingDefault(Effect.succeed("large" as const))),
  motion: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(true))),
  hiddenViews: Names.pipe(Schema.withDecodingDefault(Effect.succeed(NO_NAMES))),
});
export type SidebarOptions = typeof Options.Type;
export const DEFAULT_OPTIONS: SidebarOptions = {
  sort: "recent",
  crews: true,
  icons: true,
  rows: "line",
  captains: "list",
  motion: true,
  hiddenViews: ["active", "calendar"],
};

const OPTIONS_KEY = "t3code:captains:options:v1";
const CAPTAIN_ORDER_KEY = "t3code:captains:captain-order:v1";
const METERS_KEY = "t3code:captains:meters:v1";

/** Shows usage limits, context and machine load in the thread details, once per device. */
export function turnOnMeters(): void {
  try {
    if (getLocalStorageItem(METERS_KEY, Schema.Boolean)) return;
    setLocalStorageItem(METERS_KEY, true, Schema.Boolean);
  } catch (error) {
    console.error("[CAPTAINS] Could not turn on the meters on this device.", error);
    return;
  }
  void persistClientSettingsPatch({
    threadDetailsUsageEnabled: true,
    threadDetailsItems: { usage: true, context: true, machineLoad: true },
  });
}

const SectionPrefs = Schema.Struct({
  /** Unset fields follow the sidebar's own setting. */
  rows: Schema.optional(RowStyle),
  sort: Schema.optional(Sort),
  /** Thread keys, top first, while `sort` is "manual". */
  order: Schema.optional(Names),
  /** The look for a section that has no thread yet, and so no group to keep it on. */
  icon: Schema.optional(Schema.Struct({ name: Schema.String, color: ProjectIconColor })),
});
export type SectionPrefs = typeof SectionPrefs.Type;
const AllSectionPrefs = Schema.Record(Schema.String, SectionPrefs);
const NO_PREFS: Readonly<Record<string, SectionPrefs>> = {};
const NO_SECTION_PREFS: SectionPrefs = {};

export const toggled = (names: ReadonlyArray<string>, name: string) =>
  names.includes(name) ? names.filter((entry) => entry !== name) : [...names, name];

/** Looks and order are this device's own; what is in a section syncs with its threads. */
export function useSidebarOptions() {
  const [options, setOptions] = useLocalStorage(OPTIONS_KEY, DEFAULT_OPTIONS, Options);
  return {
    options,
    changeOptions: (change: Partial<SidebarOptions>) =>
      setOptions((current) => ({ ...current, ...change })),
  };
}

/** Threads the user keeps in place while they work, although Working has its own section. */
export function useStayPut() {
  return useLocalStorage("t3code:captains:stay-put:v1", NO_NAMES, Names);
}

/** Everything that decides which rows show and in what order, and the ways to change it. */
export function useSidebarArrangement(partition: SidebarPartition, routeThreadKey: string | null) {
  const { options } = useSidebarOptions();
  const [order, setOrder] = useLocalStorage("t3code:captains:order:v1", NO_NAMES, Names);
  // Sections made here stay when they are empty. T3 Code itself drops a group with no threads.
  const [made, setMade] = useLocalStorage("t3code:captains:made:v1", NO_NAMES, Names);
  const [captainOrder, setCaptainOrder] = useLocalStorage(CAPTAIN_ORDER_KEY, NO_NAMES, Names);
  const [prefs, setPrefs] = useLocalStorage(
    "t3code:captains:sections:v1",
    NO_PREFS,
    AllSectionPrefs,
  );
  const [collapsed, setCollapsed] = useLocalStorage(
    "t3code:captains:collapsed:v2",
    NO_NAMES,
    Names,
  );
  const [expanded, setExpanded] = useLocalStorage("t3code:captains:expanded:v1", NO_NAMES, Names);
  // Crews the user closed while `options.crews` keeps the rest open.
  const [folded, setFolded] = useLocalStorage("t3code:captains:folded:v1", NO_NAMES, Names);
  const showsCrew = (captain: Captain) =>
    captain.workers.length > 0 &&
    (options.crews
      ? !folded.includes(captain.key)
      : expanded.includes(captain.key) ||
        captain.key === routeThreadKey ||
        captain.workers.some((worker) => threadKeyOf(worker) === routeThreadKey));
  const arrangement = arrangeSidebar(partition, {
    sort: options.sort,
    sectionOrder: order,
    emptySections: made,
    captainOrder,
    sectionSort: (key) => prefs[key] ?? NO_SECTION_PREFS,
    isCollapsed: (key) => collapsed.includes(key),
    showsCrew,
  });
  return {
    ...arrangement,
    showsCrew,
    collapsed,
    prefsOf: (key: string) => prefs[key] ?? NO_SECTION_PREFS,
    changePrefs: (key: string, change: Partial<SectionPrefs>) =>
      setPrefs((current) => ({ ...current, [key]: { ...current[key], ...change } })),
    /** Carries a section's place and settings to its new name. */
    renamePrefs: (from: string, to: string) => {
      if (from === to) return;
      const swap = (keys: ReadonlyArray<string>) => keys.map((key) => (key === from ? to : key));
      setOrder(swap);
      setCollapsed(swap);
      setPrefs(({ [from]: moved, ...rest }) => (moved ? { ...rest, [to]: moved } : rest));
    },
    toggleCollapsed: (key: string) => setCollapsed((keys) => toggled(keys, key)),
    toggleCrew: (key: string) =>
      (options.crews ? setFolded : setExpanded)((keys) => toggled(keys, key)),
    setOrder,
    setMade,
    setCaptainOrder,
  };
}

export type ArrangedSidebar = ReturnType<typeof useSidebarArrangement>;
