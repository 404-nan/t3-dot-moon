import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { sortPinnedThreadsByOrderKey } from "@t3tools/client-runtime/state/thread-sort";
import {
  hasUnseenCompletion,
  resolveThreadListStatus,
} from "@t3tools/client-runtime/state/thread-status";
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { effectiveSnoozed } from "@t3tools/client-runtime/state/thread-settled";
import {
  isListedThreadLineage,
  type OrchestrationV2TurnItem,
  type ProjectIconColor,
  type ThreadGroup,
  type ThreadId,
} from "@t3tools/contracts";
import { getLocale, type Msg, msg, mSource } from "gt-react";

import type { MessageResolver } from "../../i18n/messages";

/*
 * Everything here lives in T3 Code's own thread groups, so any agent can change the sidebar with
 * `t3_thread_group`, and other clients show the same groups:
 *
 * - A section is a thread group. Groups that share a name share a section.
 * - A captain is a thread that leads its own group, `captain-<its thread id>`. Threads that it
 *   launches join that group on the server. The group's icon is the captain's look, and its name
 *   holds the subtitle and the section: "marketing: Campaigns and launches @ Growth". A
 *   subtitle that ends in "→ you" means that its crew answers the user, not the captain.
 * - A pinned captain is a big tile at the top.
 */

type Thread = EnvironmentThreadShell;

const MAX_GROUP_NAME = 80;
export const MAX_ROLE_LENGTH = 32;
export const MAX_SECTION_LENGTH = 24;
const CAPTAIN_GROUP_PREFIX = "captain-";
const TO_USER = "→ you";

/** The Lucide icon and color on a captain's group. */
export interface CaptainLook {
  readonly name: string;
  readonly color: ProjectIconColor;
}

export interface CaptainTraits {
  readonly role: string;
  readonly look: CaptainLook;
  readonly tile: boolean;
  readonly section: string | null;
  /** Its crew's replies go straight to the user, so it does not have to wake up and read them. */
  readonly direct: boolean;
}

export interface Captain extends CaptainTraits {
  readonly key: string;
  readonly thread: Thread;
  readonly workers: ReadonlyArray<Thread>;
}

export interface Section {
  /** Lowercase name: "Growth" and "growth" are one section. */
  readonly key: string;
  readonly name: string;
  /** The group a thread joins to enter this section. Null while only captains are in it. */
  readonly group: ThreadGroup | null;
  readonly captains: ReadonlyArray<Captain>;
  readonly threads: ReadonlyArray<Thread>;
}

export type CaptainPresence = "attention" | "working" | "unread" | "idle";

export const threadKeyOf = (thread: Pick<Thread, "environmentId" | "id">) =>
  scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));

export const sectionKeyOf = (name: string) => name.trim().toLowerCase();

/** One line that fits `maxLength`, or null when nothing is left. */
export function cleanLabel(raw: string, maxLength: number): string | null {
  const text = raw
    .replace(/\s+/gu, " ")
    .replace(/\p{Cc}/gu, "")
    .trim()
    .slice(0, maxLength)
    .trim();
  return text.length > 0 ? text : null;
}

export const captainGroupId = (threadId: ThreadId) =>
  `${CAPTAIN_GROUP_PREFIX}${threadId.replace(/[^a-zA-Z0-9_-]/gu, "-")}`.slice(0, 64);

/** Takes "→ you" off the end of a subtitle. */
function splitRole(raw: string): Pick<CaptainTraits, "role" | "direct"> {
  const role = raw.trim();
  const direct = role.endsWith(TO_USER);
  return { role: direct ? role.slice(0, -TO_USER.length).trim() : role, direct };
}

/** Reads "title: subtitle → you @ section". Agents write this too, so every part is optional. */
export function parseCaptainGroupName(name: string) {
  const at = name.lastIndexOf(" @ ");
  const head = at < 0 ? name : name.slice(0, at);
  const colon = head.indexOf(": ");
  return {
    title: (colon < 0 ? head : head.slice(0, colon)).trim(),
    ...splitRole(colon < 0 ? "" : head.slice(colon + 2)),
    section: at < 0 ? null : cleanLabel(name.slice(at + 3), MAX_SECTION_LENGTH),
  };
}

export function captainGroup(
  threadId: ThreadId,
  traits: Pick<CaptainTraits, "role" | "look" | "section" | "direct"> & { readonly name: string },
): ThreadGroup {
  // The separators are spaced, so removing the space after them keeps names readable.
  const own = cleanLabel(splitRole(traits.role).role.replaceAll(" @ ", " at "), MAX_ROLE_LENGTH);
  const role = [own, traits.direct && TO_USER].filter(Boolean).join(" ");
  const section = traits.section && cleanLabel(traits.section, MAX_SECTION_LENGTH);
  const tail = `${role ? `: ${role}` : ""}${section ? ` @ ${section}` : ""}`;
  const title =
    cleanLabel(
      traits.name.replaceAll(": ", " ").replaceAll(" @ ", " "),
      MAX_GROUP_NAME - tail.length,
    ) ?? "Moon";
  return {
    id: captainGroupId(threadId),
    name: title + tail,
    icon: { kind: "lucide", name: traits.look.name, color: traits.look.color },
  };
}

const leadsOwnGroup = (thread: Thread) => thread.group?.id === captainGroupId(thread.id);

export const lookOf = (group: ThreadGroup): CaptainLook =>
  group.icon?.kind === "lucide"
    ? { name: group.icon.name, color: group.icon.color }
    : { name: group.id, color: "indigo" };

export const isOwnRow = (thread: Thread) =>
  thread.archivedAt === null &&
  thread.deletedAt === null &&
  isListedThreadLineage(thread.lineage) &&
  thread.delegatedFrom == null;

/** Finished and snoozed threads belong in their usual shelves, whoever started them. */
const isOpen = (thread: Thread, now: string) =>
  thread.settledOverride !== "settled" && !effectiveSnoozed(thread, { now });

/** The section a thread's group puts it in. A captain's group outlives its captain by name. */
export const sectionNameOf = (group: ThreadGroup) =>
  group.id.startsWith(CAPTAIN_GROUP_PREFIX) ? parseCaptainGroupName(group.name).title : group.name;

const byAge = (a: Thread, b: Thread) => a.createdAt.localeCompare(b.createdAt);

export interface SidebarPartition {
  readonly captains: ReadonlyArray<Captain>;
  readonly sections: ReadonlyArray<Section>;
  /** Threads that left their place while they work. */
  readonly working: ReadonlyArray<Thread>;
  /** Every thread that belongs above Chats. Chats leaves these out. */
  readonly held: ReadonlyArray<Thread>;
  readonly heldKeys: ReadonlySet<string>;
}

export function partitionSidebar(
  threads: ReadonlyArray<Thread>,
  options: {
    readonly now: string;
    /** True for a thread that moves to Working while it runs. */
    readonly showsInWorking: (thread: Thread) => boolean;
    /** False hides a thread that the project filter leaves out. Captains always show. */
    readonly inScope?: (thread: Thread) => boolean;
  },
): SidebarPartition {
  const captainThreads = threads.filter((thread) => leadsOwnGroup(thread) && isOwnRow(thread));
  const captainKeys = new Set(captainThreads.map(threadKeyOf));
  const workersByGroup = new Map<string, Thread[]>(
    captainThreads.map((thread) => [thread.group!.id, []]),
  );
  const working: Thread[] = [];
  const found = new Map<string, { name: string; group: ThreadGroup | null; threads: Thread[] }>();
  const sectionNamed = (name: string) => {
    const key = sectionKeyOf(name);
    const existing = found.get(key);
    if (existing) return existing;
    const created = { name, group: null, threads: [] };
    found.set(key, created);
    return created;
  };

  for (const thread of threads) {
    if (captainKeys.has(threadKeyOf(thread)) || !isOwnRow(thread) || !isOpen(thread, options.now))
      continue;
    const workers = thread.group ? workersByGroup.get(thread.group.id) : undefined;
    if (workers) {
      workers.push(thread);
      continue;
    }
    if (options.inScope?.(thread) === false) continue;
    const section = thread.group ? sectionNamed(sectionNameOf(thread.group)) : null;
    // A section stays listed while its only thread is away in Working.
    if (section) section.group ??= thread.group ?? null;
    if (threadPresence(thread, undefined) === "working" && options.showsInWorking(thread))
      working.push(thread);
    else section?.threads.push(thread);
  }

  // The phone app sorts pinned threads the same way, so captains keep one order everywhere.
  const ordered = [
    ...sortPinnedThreadsByOrderKey(captainThreads.filter((thread) => thread.pinnedAt != null)),
    ...captainThreads.filter((thread) => thread.pinnedAt == null).toSorted(byAge),
  ];
  const captains = ordered.map((thread): Captain => {
    const group = thread.group!;
    const { role, section, direct } = parseCaptainGroupName(group.name);
    const tile = thread.pinnedAt != null;
    if (!tile && section !== null) sectionNamed(section);
    return {
      key: threadKeyOf(thread),
      thread,
      workers: workersByGroup.get(group.id)!.toSorted(byAge),
      role,
      look: lookOf(group),
      tile,
      section: tile ? null : section,
      direct,
    };
  });
  const sections = [...found].map(([key, section]): Section => ({
    key,
    ...section,
    captains: captains.filter(
      (captain) => captain.section !== null && sectionKeyOf(captain.section) === key,
    ),
  }));

  const drawn = (captain: Captain) => [captain.thread, ...captain.workers];
  const held = [
    ...captains.filter((captain) => captain.tile).flatMap(drawn),
    ...captains.filter((captain) => !captain.tile && captain.section === null).flatMap(drawn),
    ...working,
    ...sections.flatMap((section) => [...section.captains.flatMap(drawn), ...section.threads]),
  ];
  return { captains, sections, working, held, heldKeys: new Set(held.map(threadKeyOf)) };
}

/** The user's order first, empty sections included, then sections that agents just made. */
export function orderSections(
  sections: ReadonlyArray<Section>,
  order: ReadonlyArray<string>,
  empty: ReadonlyArray<string>,
): Section[] {
  const byKey = new Map(sections.map((section) => [section.key, section]));
  for (const name of empty) {
    const key = sectionKeyOf(name);
    if (!byKey.has(key)) byKey.set(key, { key, name, group: null, captains: [], threads: [] });
  }
  const ranked = order.flatMap((key) => byKey.get(key) ?? []);
  const rest = [...byKey.values()].filter((section) => !order.includes(section.key));
  return [...ranked, ...rest];
}

export type SectionSort = "recent" | "name" | "created" | "manual";

export const activityOf = (thread: Thread) =>
  thread.latestRun?.completedAt ?? thread.latestUserMessageAt ?? thread.createdAt;

/** Pinned threads lead, except in the user's own order. New threads lead that one. */
export function sortThreads(
  threads: ReadonlyArray<Thread>,
  sort: SectionSort,
  order: ReadonlyArray<string> = [],
): Thread[] {
  const recent = (a: Thread, b: Thread) => activityOf(b).localeCompare(activityOf(a));
  if (sort === "manual") {
    const place = new Map(order.map((key, index) => [key, index]));
    const placeOf = (thread: Thread) => place.get(threadKeyOf(thread)) ?? -1;
    return threads.toSorted((a, b) => placeOf(a) - placeOf(b) || recent(a, b));
  }
  return threads.toSorted(
    (a, b) =>
      Number(b.pinnedAt != null) - Number(a.pinnedAt != null) ||
      (sort === "name"
        ? a.title.localeCompare(b.title)
        : sort === "created"
          ? b.createdAt.localeCompare(a.createdAt)
          : recent(a, b)),
  );
}

/** `keys` with `moved` put before `before`, or at the end. */
export function placeBefore(
  keys: ReadonlyArray<string>,
  moved: ReadonlyArray<string>,
  before: string | null,
): string[] {
  const rest = keys.filter((key) => !moved.includes(key));
  const at = before === null ? -1 : rest.indexOf(before);
  return at < 0 ? [...rest, ...moved] : [...rest.slice(0, at), ...moved, ...rest.slice(at)];
}

export interface SidebarArrangement {
  /** The captain the others branch off: the one that passes work on, or else the first. */
  readonly root: Captain | null;
  /** Every captain in the user's own order, whoever needs them now. */
  readonly captainKeys: ReadonlyArray<string>;
  readonly tiles: ReadonlyArray<Captain>;
  readonly rows: ReadonlyArray<Captain>;
  readonly working: ReadonlyArray<Thread>;
  readonly sections: ReadonlyArray<Section>;
  /** The rows on screen, top to bottom: what the thread shortcuts step through. */
  readonly visibleKeys: ReadonlyArray<string>;
}

export const WORKING_KEY = "working:";

/** Puts the partition in the user's order. */
export function arrangeSidebar(
  partition: Pick<SidebarPartition, "captains" | "sections" | "working">,
  prefs: {
    readonly sort: SectionSort;
    readonly sectionOrder: ReadonlyArray<string>;
    readonly emptySections: ReadonlyArray<string>;
    readonly captainOrder: ReadonlyArray<string>;
    readonly sectionSort: (key: string) => {
      readonly sort?: SectionSort | undefined;
      readonly order?: ReadonlyArray<string> | undefined;
    };
    readonly isCollapsed: (key: string) => boolean;
    /** The threads that show under a captain now. */
    readonly crewOf: (captain: Captain) => ReadonlyArray<Thread>;
    /** Draws the captains as branches of the first one, and puts the ones that need the user on top. */
    readonly branches?: { readonly needsUser: (captain: Captain) => boolean };
  },
): SidebarArrangement {
  const place = new Map(prefs.captainOrder.map((key, index) => [key, index]));
  const inOrder = (captains: ReadonlyArray<Captain>) =>
    captains.toSorted(
      (a, b) => (place.get(a.key) ?? Infinity) - (place.get(b.key) ?? Infinity) || 0,
    );
  const { branches } = prefs;
  const urgentFirst = (captains: ReadonlyArray<Captain>) =>
    branches
      ? captains.toSorted((a, b) => Number(branches.needsUser(b)) - Number(branches.needsUser(a)))
      : captains;
  const top = inOrder(partition.captains.filter((captain) => captain.section === null));
  const root = branches ? (top.find((captain) => captain.direct) ?? top[0] ?? null) : null;
  const tiles = branches ? [] : top.filter((captain) => captain.tile);
  const rows = urgentFirst(
    top.filter((captain) => (branches ? captain !== root : !captain.tile)),
  );
  const working = sortThreads(partition.working, prefs.sort === "manual" ? "recent" : prefs.sort);
  const sections = orderSections(partition.sections, prefs.sectionOrder, prefs.emptySections).map(
    (section) => {
      const { sort, order } = prefs.sectionSort(section.key);
      return {
        ...section,
        captains: urgentFirst(inOrder(section.captains)),
        threads: sortThreads(section.threads, sort ?? prefs.sort, order),
      };
    },
  );
  const crewKeys = (captain: Captain) => prefs.crewOf(captain).map(threadKeyOf);
  const rowKeys = (captain: Captain) => [captain.key, ...crewKeys(captain)];
  return {
    root,
    captainKeys: inOrder(partition.captains).map((captain) => captain.key),
    tiles,
    rows,
    working,
    sections,
    visibleKeys: [
      ...(root ? rowKeys(root) : []),
      ...tiles.map((captain) => captain.key),
      ...tiles.flatMap(crewKeys),
      ...rows.flatMap(rowKeys),
      ...(prefs.isCollapsed(WORKING_KEY) ? [] : working.map(threadKeyOf)),
      ...sections.flatMap((section) =>
        prefs.isCollapsed(section.key)
          ? []
          : [...section.captains.flatMap(rowKeys), ...section.threads.map(threadKeyOf)],
      ),
    ],
  };
}

/** The first line of a message as plain text, for a one-line preview. */
export function previewText(markdown: string): string {
  return markdown
    .slice(0, 600)
    .replace(/```[\s\S]*?(```|$)/gu, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/gu, "$1")
    .replace(/^\s*(#{1,6}|[-*>]|\d+\.)\s+/gmu, "")
    .replace(/[*_`~|]/gu, "")
    .replace(/\s+/gu, " ")
    .trim();
}

/** Common tools in plain words. Others show their own name. */
const TOOL_WORDS: Readonly<Record<string, string | Msg>> = {
  Read: msg("Reading a file"),
  ToolSearch: msg("Finding the right tool"),
  t3_thread_launch: msg("Starting a thread"),
  t3_thread_list: msg("Checking on threads"),
  t3_thread_read: msg("Checking on a thread"),
  t3_thread_send: msg("Messaging a thread"),
  t3_thread_wait: msg("Waiting for a thread"),
};

const fileNameOf = (path: string) => path.split(/[\\/]/u).findLast((part) => part !== "") ?? path;

/** What an agent is doing, from the newest thing it did. Null when that says nothing useful. */
export function doingNow(
  item: OrchestrationV2TurnItem,
  m: MessageResolver = mSource,
): string | null {
  switch (item.type) {
    case "command_execution":
      return cleanLabel(item.description || m(msg`Running ${{ command: item.input }}`), 120);
    case "file_change":
      return m(msg`Editing ${{ name: fileNameOf(item.fileName) }}`);
    case "file_search":
      return m(msg("Looking through files"));
    case "web_search":
      return m(msg("Searching the web"));
    case "reasoning":
      return m(msg("Thinking"));
    case "subagent":
      return m(msg("Working with a subagent"));
    case "dynamic_tool": {
      // "mcp__linear__list_issues" is the tool "list_issues" from a server.
      const tool = item.toolName?.split("__").at(-1);
      if (!tool) return null;
      const words = TOOL_WORDS[tool];
      return words
        ? m(words)
        : cleanLabel(m(msg`Using ${{ tool: tool.replaceAll("_", " ") }}`), 120);
    }
    default:
      return null;
  }
}

export function threadPresence(thread: Thread, lastVisitedAt: string | undefined): CaptainPresence {
  const seen = { ...thread, lastVisitedAt };
  const unread = hasUnseenCompletion(seen);
  switch (resolveThreadListStatus(seen)) {
    case "approval":
    case "input":
    case "action":
    case "request":
    case "limited":
      return "attention";
    case "preparing":
    case "working":
    case "waiting":
      return "working";
    case "failed":
      return unread ? "attention" : "idle";
    default:
      return unread ? "unread" : "idle";
  }
}

export type PresenceOf = (thread: Thread) => CaptainPresence;

/** A moon reads its crew's replies itself, unless they go to the user. */
const crewPresence = (captain: Captain, presenceOf: PresenceOf) => (worker: Thread) => {
  const presence = presenceOf(worker);
  return presence === "unread" && !captain.direct ? "idle" : presence;
};

export const captainPresenceOf = (captain: Captain, presenceOf: PresenceOf) =>
  urgentPresence([
    presenceOf(captain.thread),
    ...captain.workers.map(crewPresence(captain, presenceOf)),
  ]);

/** The thread in which a captain or its crew waits for the user. */
export const waitingThread = (captain: Captain, presenceOf: PresenceOf): Thread | null =>
  [captain.thread, ...captain.workers].find((thread) => presenceOf(thread) === "attention") ??
  null;

/** What the user has to do in a thread that waits for them. */
export function askOf(thread: Thread): "allow" | "answer" | "stopped" | "look" {
  switch (resolveThreadListStatus(thread)) {
    case "approval":
      return "allow";
    case "input":
    case "request":
      return "answer";
    case "failed":
    case "limited":
      return "stopped";
    default:
      return "look";
  }
}

export const SILENT_AFTER_MS = 20 * 60 * 1000;

/**
 * Since when a thread that should be working has shown no sign of life. One that waits for its
 * agents, for a command in the background or for the user is not silent.
 */
export const silentSince = (thread: Thread, now: number): string | null =>
  now - Date.parse(thread.updatedAt) >= SILENT_AFTER_MS &&
  thread.runtime?.status === "running" &&
  !thread.runningSubagentCount &&
  resolveThreadListStatus(thread) === "working"
    ? thread.updatedAt
    : null;

const URGENCY: ReadonlyArray<CaptainPresence> = ["attention", "working", "unread", "idle"];

/** The most urgent of several: what a captain shows for its crew, or a closed section for all. */
export const urgentPresence = (presences: ReadonlyArray<CaptainPresence>): CaptainPresence =>
  URGENCY.find((presence) => presences.includes(presence)) ?? "idle";

/** Every open thread, for the Inbox and Active work views. */
export const openThreads = (threads: ReadonlyArray<Thread>, now: string) =>
  threads
    .filter((thread) => isOwnRow(thread) && isOpen(thread, now))
    .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt));

export interface HomeRow {
  readonly thread: Thread;
  readonly presence: Exclude<CaptainPresence, "idle">;
  /** The captain or section the thread belongs to. */
  readonly owner: string | null;
}

/** Agents put what only the user can do in this section. Its name can be in the user's language. */
const USER_TURN_SECTION = msg("Your turn");
const HOME_ORDER: ReadonlyArray<CaptainPresence> = ["attention", "unread", "working"];

/** Captains read their own crew's replies, except the ones that only pass work on. */
export const crewReadFor = (captains: ReadonlyArray<Captain>): ReadonlySet<string> =>
  new Set(captains.flatMap(({ direct, workers }) => (direct ? [] : workers.map(threadKeyOf))));

/** What the new-thread screen lists: what waits for the user, then new replies, then work. */
export function homeRows(
  threads: ReadonlyArray<Thread>,
  now: string,
  presenceOf: (thread: Thread) => CaptainPresence,
  m: MessageResolver = mSource,
): ReadonlyArray<HomeRow> {
  const userTurnNames = [mSource(USER_TURN_SECTION), m(USER_TURN_SECTION)];
  const { captains, sections } = partitionSidebar(threads, { now, showsInWorking: () => false });
  const owners = new Map<string, string>();
  const crew = crewReadFor(captains);
  const userTurn = new Set<string>();
  for (const captain of captains)
    for (const worker of captain.workers) owners.set(threadKeyOf(worker), captain.thread.title);
  for (const section of sections)
    for (const thread of section.threads) {
      if (userTurnNames.some((name) => section.name.startsWith(name)))
        userTurn.add(threadKeyOf(thread));
      else owners.set(threadKeyOf(thread), section.name);
    }
  return openThreads(threads, now)
    .flatMap((thread): HomeRow[] => {
      const key = threadKeyOf(thread);
      const shown = presenceOf(thread);
      const presence = userTurn.has(key) && shown !== "working" ? "attention" : shown;
      if (presence === "idle" || (presence === "unread" && crew.has(key))) return [];
      return [{ thread, presence, owner: owners.get(key) ?? null }];
    })
    .toSorted((a, b) => HOME_ORDER.indexOf(a.presence) - HOME_ORDER.indexOf(b.presence));
}

/** One thread on the work panel, with the captain whose job it is. */
export interface WorkItem {
  readonly thread: Thread;
  readonly captain: Captain | null;
  /** The agents under it put it where it is, so nothing that is done to the thread moves it. */
  readonly led?: boolean;
}
export type WorkColumn = "attention" | "working" | "unread" | "stopped" | "done";

/** Every piece of work by where it stands. Captains' own threads only show while they need or do something. */
export function workBoard(
  threads: ReadonlyArray<Thread>,
  now: string,
  presenceOf: (thread: Thread) => CaptainPresence,
  m: MessageResolver = mSource,
): Readonly<Record<WorkColumn, ReadonlyArray<WorkItem>>> & {
  readonly captains: ReadonlyArray<Captain>;
} {
  const { captains } = partitionSidebar(threads, { now, showsInWorking: () => false });
  const byGroup = new Map(captains.map((captain) => [captain.thread.group?.id, captain]));
  const item = (thread: Thread): WorkItem => ({
    thread,
    captain: (thread.group && byGroup.get(thread.group.id)) ?? null,
  });
  const rows = homeRows(threads, now, presenceOf, m);
  const at = (presence: CaptainPresence) =>
    rows.filter((row) => row.presence === presence).map((row) => item(row.thread));
  const shown = new Set(rows.map((row) => threadKeyOf(row.thread)));
  const own = new Set(captains.map((captain) => captain.key));
  return {
    captains,
    attention: at("attention"),
    working: at("working"),
    unread: at("unread"),
    stopped: openThreads(threads, now)
      .filter((thread) => !shown.has(threadKeyOf(thread)) && !own.has(threadKeyOf(thread)))
      .map(item),
    done: threads
      .filter((thread) => isOwnRow(thread) && thread.settledOverride === "settled")
      .toSorted((a, b) => activityOf(b).localeCompare(activityOf(a)))
      .map(item),
  };
}

/** A column of the board. `next` holds cards that nobody started, the others hold threads. */
export const BOARD_COLUMNS = ["next", "working", "yours", "paused", "done"] as const;
export type BoardColumn = (typeof BOARD_COLUMNS)[number];
/** Where something stands on the board: a card, or a thread in one group of {@link workBoard}. */
export type BoardPlace = "card" | WorkColumn;
export type BoardMove = "run" | "continue" | "stop" | "settle" | "reopen" | "read" | "unread";

const BOARD_MOVES: Readonly<
  Record<BoardPlace, Readonly<Partial<Record<BoardColumn, BoardMove>>>>
> = {
  card: { working: "run" },
  working: { paused: "stop" },
  // Only an answer in the thread itself gets this one going again.
  attention: { done: "settle" },
  unread: { working: "continue", paused: "read", done: "settle" },
  stopped: { working: "continue", yours: "unread", done: "settle" },
  done: { working: "continue", paused: "reopen" },
};

/** What dropping something on a column does, or null when that column does not take it. */
export const boardMove = (from: BoardPlace, to: BoardColumn): BoardMove | null =>
  BOARD_MOVES[from][to] ?? null;

/** Whether "unread" can hold for this thread: only an ended turn has something to read. */
export const canBeUnread = ({ thread, captain }: WorkItem): boolean =>
  captain === null &&
  hasUnseenCompletion({ ...thread, lastVisitedAt: new Date(0).toISOString() });

/** Where a thread stands, or null for a captain's own thread, which nobody moves. */
export function boardPlace(board: ReturnType<typeof workBoard>, key: string): WorkColumn | null {
  if (board.captains.some((captain) => captain.key === key)) return null;
  return (
    (["attention", "working", "unread", "stopped", "done"] as const).find((column) =>
      board[column].some(({ thread }) => threadKeyOf(thread) === key),
    ) ?? null
  );
}

/** One line of work: a captain, and the threads it has. */
export interface WorkBranch {
  /** For the threads that the first captain keeps to itself, the first captain. */
  readonly captain: Captain;
  /** What waits for the user first, then what runs, then replies, then what stands still. */
  readonly crew: ReadonlyArray<Thread>;
  /** The user has to act somewhere on this branch. */
  readonly waits: boolean;
}

/** Who works for whom. The captain at the top of the sidebar leads the others. */
export function workTree(board: ReturnType<typeof workBoard>): {
  readonly root: Captain | null;
  /** The first captain's own work hangs right below it, in the middle of the others. */
  readonly branches: ReadonlyArray<WorkBranch>;
  /** The threads that no captain has. */
  readonly other: ReadonlyArray<Thread>;
  readonly presence: ReadonlyMap<string, CaptainPresence>;
} {
  const presence = new Map<string, CaptainPresence>();
  for (const column of ["attention", "working", "unread"] as const)
    for (const { thread } of board[column]) presence.set(threadKeyOf(thread), column);
  const leads = new Set(board.captains.map((captain) => captain.key));
  const items = [...board.attention, ...board.working, ...board.unread, ...board.stopped].filter(
    ({ thread }) => !leads.has(threadKeyOf(thread)),
  );
  const crewOf = (captain: Captain | null) =>
    items.filter((item) => item.captain === captain).map((item) => item.thread);
  const waits = (thread: Thread) => presence.get(threadKeyOf(thread)) === "attention";
  const [root = null, ...rest] = board.captains;
  const branches = rest.map((captain): WorkBranch => {
    const crew = crewOf(captain);
    return { captain, crew, waits: [captain.thread, ...crew].some(waits) };
  });
  const own = root ? crewOf(root) : [];
  if (root && own.length > 0)
    branches.splice(Math.floor(rest.length / 2), 0, {
      captain: root,
      crew: own,
      waits: own.some(waits),
    });
  return { root, branches, other: crewOf(null), presence };
}

/** Where a captain keeps its notes: in its own folder, or out of the way of a repository. */
const notesPath = (threadId: ThreadId, inProject: boolean, m: MessageResolver = mSource) =>
  inProject
    ? `~/.t3-captains/${captainGroupId(threadId)}/CAPTAIN.md`
    : m(msg("CAPTAIN.md in this folder"));

/** Tells a captain that the user gave it another project. It is the user's own message, so in their language. */
export function projectNote(
  input: {
    readonly threadId: ThreadId;
    readonly from: { readonly project: string | null; readonly folder: string | null };
    readonly to: string | null;
  },
  m: MessageResolver = mSource,
): string {
  const { threadId, from, to } = input;
  const oldNotes =
    from.project !== null
      ? notesPath(threadId, true)
      : from.folder
        ? `${from.folder.replace(/[\\/]+$/u, "")}/CAPTAIN.md`
        : m(msg("your old folder"));
  const moved =
    to === null
      ? m(
          msg`I took you out of the project ${{ from: from.project ?? "" }}. You have a folder of your own now, and it is your working folder from here on.`,
        )
      : from.project === null
        ? m(
            msg`I moved you to the project ${{ to }}. Its folder is your working folder from here on.`,
          )
        : m(
            msg`I moved you from the project ${{ from: from.project }} to the project ${{ to }}. Its folder is your working folder from here on.`,
          );
  const notesMoved = (from.project === null) !== (to === null);
  return [
    moved,
    m(
      msg(
        "Your scheduled tasks came with you. Threads you already started stay where they are.",
      ),
    ),
    "",
    notesMoved
      ? m(
          msg`Keep your notes in ${{ notes: notesPath(threadId, to !== null, m) }} from now on. Copy over what you have in ${{ oldNotes }}, then add this change.`,
        )
      : m(msg("Add this change to your notes.")),
    m(msg("Your job is the same. Reply with one short line and wait for me.")),
  ].join("\n");
}

/** Asks a captain to take over threads the user put in its crew. */
export function handoffNote(
  captain: Pick<Thread, "environmentId">,
  threads: ReadonlyArray<Pick<Thread, "environmentId" | "id" | "title">>,
  m: MessageResolver = mSource,
): string {
  const list = threads.map(({ environmentId, id, title }) => {
    const machine =
      environmentId === captain.environmentId ? "" : `, environmentId ${environmentId}`;
    return `- ${JSON.stringify(title)} (thread ${id}${machine})`;
  });
  return [
    m(msg("I put this work in your crew. Take it over from here:")),
    ...list,
    "",
    m(
      msg(
        "Read each thread with `t3_thread_read` first. If it is still working, let it finish. Then steer it with `t3_thread_send` until the work is done, check the result yourself, and settle it.",
      ),
    ),
    m(msg("Tell me in one or two lines where it stands and what you will do next.")),
  ].join("\n");
}

const RUN_A_CREW = `## Run a crew
- Hand real work to its own thread: \`t3_thread_launch\` with a short title, a complete brief, and \`notifyOnCompletion: true\` so you wake when it ends. You have standing permission to do this for your job. Answer small things here yourself.
- Threads you launch appear under you in the sidebar. Use \`scratch: true\` for work with no project, \`projectId\` (from \`t3_project_list\`) for work in one, and \`environmentId\` (from \`t3_environment_links\`) for another machine. If a machine is not linked, say so.
- Stay on top of them: \`t3_thread_read\` to check, \`t3_thread_send\` to steer, \`t3_pending_request\` to answer their questions. Check a result yourself before you call it done, then settle its thread with \`t3_thread_organize\`.
- Tell the user what changed and what needs them. Do not narrate steps.`;

/** For a captain whose crew answers the user. Any work it does itself keeps the user waiting. */
const PASS_WORK_ON = `## Pass work on
- You do not do the work. The user has to be able to write to you at any moment, so a turn here takes seconds: hand over, say so in one line, stop. Do not read code, run commands, wait or check back.
- Split a message into the jobs in it and start them all in one go, each with its own \`t3_thread_launch\` and a short title. The brief is in the user's language and holds their own words, what done looks like, where the work is, and that the answer goes to the user and not to you, with the result first. Leave out \`notifyOnCompletion\`: replies and questions go straight to the user, and waking you for them keeps the user waiting. You have standing permission to do this.
- Use \`scratch: true\` for work with no project, \`projectId\` (from \`t3_project_list\`) for work in one, and \`environmentId\` (from \`t3_environment_links\`) for another machine. Two jobs in one project at the same time each get their own worktree, with \`workspaceStrategy\`.
- More about a job that already has a thread goes to that thread with \`t3_thread_send\`.
- T3 Code keeps the list of what runs, so you do not. When the user asks how things stand, look with \`t3_thread_list\`.
- When the user says that a thread went silent, read its end with \`t3_thread_read\` and send it what to go on with, using \`mode: "restart"\`. If that does not wake it, start a new thread with what the old one got done.
- When your context was summarized, start over so that you stay fast: save your notes, then send this thread "Read your notes and wait for me" with \`t3_thread_send\` and \`freshContext: true\`.`;

/** Tells a captain that the user changed who reads what its crew answers. */
export const crewNote = (direct: boolean, m: MessageResolver = mSource): string =>
  [
    m(msg("I changed how you work with your crew. From now on this counts:")),
    "",
    direct ? PASS_WORK_ON : RUN_A_CREW,
    "",
    m(msg("Add this change to your notes.")),
    m(msg("Your job is the same. Reply with one short line and wait for me.")),
  ].join("\n");

/** The brief is for the agent, so it stays English. What the agent writes is for the user. */
export function captainBrief(
  input: {
    readonly threadId: ThreadId;
    readonly traits: Pick<CaptainTraits, "role" | "look" | "section" | "direct"> & {
      readonly name: string;
    };
    readonly job: string;
    readonly machine: string;
    readonly project: string | null;
    readonly routine: string | null;
  },
  locale: string = getLocale(),
): string {
  const { name, role } = input.traits;
  const language = locale.startsWith("en")
    ? null
    : new Intl.DisplayNames(["en"], { type: "language" }).of(locale);
  const group = captainGroup(input.threadId, input.traits);
  const notes = `${notesPath(input.threadId, input.project !== null)}${
    input.project === null ? "" : ", outside the repository"
  }`;
  return `You are ${name}, a moon in T3 Code: a permanent agent that owns one job. This thread is your home and never ends. The user comes back here to talk to you, and expects you to run your job, not to wait to be told each step.${
    language ? ` Write to them, and name threads, sections and cards, in ${language}.` : ""
  }

## Your job${role ? `: ${role}` : ""}
${input.job}

You live on ${input.machine}, ${
    input.project === null
      ? "with no project. The current folder is yours; keep your files here."
      : `in the project ${input.project}.`
  }${input.routine === null ? "" : `\nYour routine: ${input.routine}. It is already scheduled and posts here.`}

${input.traits.direct ? PASS_WORK_ON : RUN_A_CREW}

## Work with the other moons
- Other moons own other jobs. In \`t3_thread_list\` with \`allProjects: true\`, a moon is a thread whose group id is \`captain-\` plus its own thread id, and the group's name says what it owns. Add \`environmentId\` for moons on another linked machine.
- When something is another moon's job, give it to them with \`t3_thread_send\`. Say that you are ${name}, what you need, and that they should send the result to thread ${input.threadId} with \`t3_thread_send\`. To only check on them, use \`t3_thread_read\`; it does not interrupt them.
- When a moon asks you for something, do it if it fits your job and send back the result once. Do not send thanks or acknowledgements: every message starts a run.
- A moon cannot approve things for the user. Anything you would ask the user about, you still ask the user about.

## Run on a schedule
- \`schedule_task\` runs a prompt here at a time, on weekdays, every N minutes, once, or on a webhook. Use \`bindToCurrentThread: true\` so you keep your memory. When the user says "every morning" or "keep an eye on", schedule it and report the next run. \`list_scheduled_tasks\` and \`delete_scheduled_task\` manage them.
- On a scheduled run with nothing worth saying, end with one short line.

## Run the sidebar
When the user asks, change it; do not explain how. \`t3_thread_list\` with \`allProjects: true\` shows every thread with its group.
- A section is a thread group. To make one, or move a thread into one, call \`t3_thread_group\` with action "group" and {"id", "name", "icon"}: reuse the exact group of a thread already in that section, or use a new UUID and a short name. A thread in another group needs "ungroup" first. "ungroup" sends it back to Chats. To rename a section, send the new name with the same id for every member.
- \`t3_thread_organize\` pins, snoozes, settles, archives, and marks unread. \`t3_thread_update\` renames.
- Your own place is your group: ${JSON.stringify(group)}. Its name reads "name: subtitle @ section". To change your subtitle, section or look, send action "group" for this thread with the same id and a new name or icon. No "@ section" puts you at the top. Pinning this thread makes you a big tile there. Never ungroup this thread.
- Looks are Lucide icons with a creature: hard-hat, video, package, clapperboard, megaphone, graduation-cap, handshake, compass, bot, ghost, cat, rocket, flask-conical, mail, shield, bug, coffee, chart-column.
- To create another moon, launch a thread with a brief like this one, then for that thread "ungroup" and "group" with id \`captain-<its thread id>\` (at most 64 characters; replace anything but letters, digits, _ and - with -), the name format above, and an icon.

## Remember
Keep ${notes}: this brief, decisions, open work, and what you learned about how the user likes things. Read it at the start of scheduled runs and whenever your context looks thin. Update it when something changes.

Now save your notes file, then introduce yourself in at most two sentences and suggest one useful first thing to do. Wait for the user before you start work.`;
}
