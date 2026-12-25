import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/models";
import type {
  ContextMenuItem,
  EnvironmentId,
  ScopedProjectRef,
  ScopedThreadRef,
  ThreadGroup,
} from "@t3tools/contracts";
import { useMatches, useNavigate } from "@tanstack/react-router";
import { part, plural, useGT, useMessages } from "gt-react";
import {
  CalendarClockIcon,
  CalendarDaysIcon,
  ChevronDownIcon,
  EllipsisIcon,
  InboxIcon,
  LayoutDashboardIcon,
  ListTodoIcon,
  type LucideIcon,
  MessagesSquareIcon,
  PlusIcon,
} from "lucide-react";
import {
  type ComponentProps,
  type CSSProperties,
  Fragment,
  type MouseEvent,
  type ReactNode,
  useState,
} from "react";
import { create } from "zustand";

import { requestConfirmDialog } from "../../confirmDialog";
import { contextMenuSourceOf } from "../../contextMenuSource";
import { useNowMinute } from "../../hooks/useNowMinute";
import { readLocalApi } from "../../localApi";
import { groupIconColor } from "../../projectIconColors";
import { ProjectFavicon, ThreadGroupIcon } from "../ProjectFavicon";
import { useNavigateToMainApp } from "../sidebar/mainAppLocation";
import { RelativeTimeLabel } from "../sidebar/SidebarThreadRow";
import { ThreadHoverCardTrigger } from "../ThreadHoverCard";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "../ui/menu";
import { useSidebarMobile } from "../ui/sidebar";
import { cn, randomUUID } from "~/lib/utils";
import { useArrived } from "./arrived";
import { CalendarView } from "./CalendarView";
import { CaptainCard, moodOf, nextRunLabel, PresenceBadge } from "./CaptainCard";
import { CaptainDialog, SectionDialog } from "./CaptainDialog";
import {
  activityOf,
  askOf,
  type Captain,
  captainGroup,
  type CaptainLook,
  captainPresenceOf,
  crewReadFor,
  openThreads,
  placeBefore,
  type Section,
  sectionKeyOf,
  sectionNameOf,
  type SectionSort,
  type SidebarPartition,
  threadKeyOf,
  urgentPresence,
  waitingThread,
  WORKING_KEY,
} from "./captains.logic";
import { CustomizePanel, ROW_STYLES, SORTS, VIEWS } from "./CustomizePanel";
import { Silent } from "./Crew";
import { MoonRow } from "./MoonRow";
import { PixelAvatar } from "./PixelAvatar";
import { usePresence, useSilent } from "./presence";
import { nextRun, routinesOf, useRoutines } from "./routines";
import { RoutinesDialog } from "./RoutinesDialog";
import {
  crewZone,
  DROP,
  type Dragged,
  type DropTarget,
  SidebarDragGhost,
  startSidebarDrag,
  useDropHandler,
  useSidebarDrag,
} from "./sidebarDrag";
import { type ArrangedSidebar, type RowStyle, useSidebarOptions } from "./sidebarOptions";
import { LOOK_COLORS } from "./sprites";
import { useCaptainActions } from "./useCaptainActions";

type Thread = EnvironmentThreadShell;

type Request =
  | { readonly kind: "captain"; readonly captain: Captain | null; readonly section: string | null }
  | { readonly kind: "promote"; readonly thread: Thread }
  | { readonly kind: "routines"; readonly captain: Captain }
  | {
      readonly kind: "section";
      readonly edit: Section | null;
      readonly move: ReadonlyArray<Thread>;
      readonly captain: Captain | null;
    };

const useRequest = create<{ request: Request | null }>(() => ({ request: null }));
const open = (request: Request) => useRequest.setState({ request });
const newSection = (move: ReadonlyArray<Thread>, captain: Captain | null = null) =>
  open({ kind: "section", edit: null, move, captain });
export const openNewSection = (move: ReadonlyArray<Thread>) => newSection(move);
export const openMakeCaptain = (thread: Thread) => open({ kind: "promote", thread });

const ROW_CLASS =
  "group/captain-row flex w-full min-w-0 cursor-pointer items-center rounded-lg border border-transparent text-left outline-none hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";
const ICON_BUTTON_CLASS =
  "inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-sidebar-muted-foreground outline-none hover:bg-sidebar-row-hover hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";
const TIME_CLASS = "shrink-0 text-sidebar-muted-foreground text-xs tabular-nums";
/** The captain or section color, set on an element and read by its children. */
const HUE = "--captain-hue";
const hue = (color: string) => ({ [HUE]: color }) as CSSProperties;
const TARGET_CLASS =
  "bg-[color-mix(in_srgb,var(--captain-hue)_14%,transparent)] ring-1 ring-[color-mix(in_srgb,var(--captain-hue)_55%,transparent)] ring-inset";
const OPEN_CLASS =
  "border-[color-mix(in_srgb,var(--captain-hue)_50%,transparent)] bg-[color-mix(in_srgb,var(--captain-hue)_16%,transparent)] hover:bg-[color-mix(in_srgb,var(--captain-hue)_20%,transparent)]";

export type SidebarView = "inbox" | "active" | "calendar" | null;

const VIEW_ICONS: Record<Exclude<SidebarView, null>, LucideIcon> = {
  inbox: InboxIcon,
  active: ListTodoIcon,
  calendar: CalendarDaysIcon,
};

/** One line of the sidebar's top: an icon and what it opens. */
export function NavRow({
  icon: Icon,
  label,
  count = 0,
  isOpen = false,
  ...button
}: Omit<ComponentProps<"button">, "children" | "className" | "type"> & {
  readonly icon: LucideIcon;
  readonly label: string;
  readonly count?: number;
  readonly isOpen?: boolean;
}) {
  return (
    <button
      type="button"
      {...button}
      className={cn(
        ROW_CLASS,
        "h-9 gap-3 px-2 text-sm disabled:pointer-events-none disabled:opacity-50",
        isOpen && "border-foreground/40 bg-foreground/12 hover:bg-foreground/16",
      )}
    >
      <Icon
        className={cn(
          "size-4.5 shrink-0 text-sidebar-muted-foreground",
          isOpen && "text-sidebar-foreground",
        )}
      />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count > 0 ? <span className={TIME_CLASS}>{count}</span> : null}
    </button>
  );
}

export const useOnMap = () =>
  useMatches({ select: (matches) => matches.some(({ routeId }) => routeId === "/_chat/map") });

export function SidebarNav(props: {
  readonly threads: ReadonlyArray<Thread>;
  readonly partition: SidebarPartition;
  readonly view: SidebarView;
  readonly onViewChange: (view: SidebarView) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const navigate = useNavigate();
  const navigateToMainApp = useNavigateToMainApp();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const onMap = useOnMap();
  const { inbox, active } = useThreadViews(props.threads, props.partition);
  const { options } = useSidebarOptions();
  const counts = { inbox: inbox.length, active: active.length, calendar: 0 };
  // A hidden view that is open stays listed, so there is a way back out of it.
  const shown = VIEWS.filter(
    ({ value }) => !options.hiddenViews.includes(value) || props.view === value,
  );
  return (
    <nav aria-label={gt`Views`} className="flex flex-col gap-px pt-px pb-1">
      <NavRow
        icon={LayoutDashboardIcon}
        label={gt({ context: "page with every agent and thread" })`Cockpit`}
        isOpen={onMap}
        aria-current={onMap ? "page" : undefined}
        onClick={() => {
          if (isMobile) setOpenMobile(false);
          void (onMap ? navigateToMainApp() : navigate({ to: "/map" }));
        }}
      />
      {shown.map(({ value, label }) => (
        <NavRow
          key={value}
          icon={VIEW_ICONS[value]}
          label={m(label)}
          count={counts[value]}
          isOpen={props.view === value}
          aria-pressed={props.view === value}
          onClick={() => {
            if (onMap) navigateToMainApp();
            props.onViewChange(props.view === value ? null : value);
          }}
        />
      ))}
    </nav>
  );
}

function useThreadViews(threads: ReadonlyArray<Thread>, partition: SidebarPartition) {
  const presenceOf = usePresence();
  const now = `${useNowMinute()}:00.000Z`;
  const crew = crewReadFor(partition.captains);
  const inbox: Thread[] = [];
  const active: Thread[] = [];
  for (const thread of openThreads(threads, now)) {
    const presence = presenceOf(thread);
    if (presence === "working") active.push(thread);
    else if (presence === "attention" || (presence === "unread" && !crew.has(threadKeyOf(thread))))
      inbox.push(thread);
  }
  return { inbox, active };
}

export interface CaptainSidebarProps {
  readonly partition: SidebarPartition;
  readonly arranged: ArrangedSidebar;
  readonly threads: ReadonlyArray<Thread>;
  readonly view: SidebarView;
  /** False while search results take the sidebar. */
  readonly showLists: boolean;
  readonly routeThreadKey: string | null;
  readonly environments: ReadonlyArray<{
    readonly environmentId: EnvironmentId;
    readonly label: string;
  }>;
  readonly connectedEnvironmentIds: ReadonlyArray<EnvironmentId>;
  readonly excludedEnvironmentIds: ReadonlySet<EnvironmentId>;
  readonly primaryEnvironmentId: EnvironmentId | null;
  readonly onChangeEnvironmentFilter: (next: ReadonlySet<EnvironmentId>) => void;
  /** Labels such as ⌘3, shown while the user holds the modifier. */
  readonly jumpLabels: ReadonlyMap<string, string> | null;
  readonly projectOf: (thread: Thread) => EnvironmentProject | null;
  /** Draws T3 Code's own row for a thread. */
  readonly renderThread: (thread: Thread, style: RowStyle) => ReactNode;
  readonly onOpen: (ref: ScopedThreadRef) => void;
  /** Without a project, the new thread goes where the current one is. */
  readonly onNewThread: (project: ScopedProjectRef | null, group?: ThreadGroup) => void;
  readonly onNewChat: () => void;
  readonly onSettle: (ref: ScopedThreadRef) => void;
  readonly onArchive: (ref: ScopedThreadRef) => void;
  readonly onMoved: () => void;
  /** A drag that began in the chat list. */
  readonly chatDragging: boolean;
  readonly chatsOpen: boolean;
  readonly onToggleChats: () => void;
}

const DropLine = () => (
  <li aria-hidden className="relative z-10 h-0 list-none">
    <span className="absolute inset-x-1.5 -top-px h-0.5 rounded-full bg-foreground" />
  </li>
);

/** A drop place that takes over a header's buttons during a drag, so nothing below it moves. */
const dropPill = (isTarget: boolean) =>
  cn(
    "flex h-7 items-center gap-1 rounded-md border border-dashed px-2 text-xs",
    isTarget
      ? "border-foreground/60 bg-foreground/10 text-sidebar-foreground"
      : "border-sidebar-border text-sidebar-muted-foreground",
  );

/** Scales a badge to the smallest faces. */
const TINY_BADGE_CLASS = "origin-bottom-right scale-75 rtl:origin-bottom-left";

const refOf = (thread: Thread) => scopeThreadRef(thread.environmentId, thread.id);
const lucideOf = (icon: ThreadGroup["icon"]): CaptainLook | undefined =>
  icon?.kind === "lucide" ? { name: icon.name, color: icon.color } : undefined;

/** A view (Inbox, Active work, Calendar), or the captains and sections that sit above Chats. */
export function CaptainSidebar(props: CaptainSidebarProps) {
  const gt = useGT();
  const m = useMessages();
  const { partition, arranged, routeThreadKey } = props;
  const { captains } = partition;
  const { branches, root, tiles, rows, sections, collapsed, prefsOf } = arranged;
  const { options } = useSidebarOptions();
  const views = useThreadViews(props.threads, partition);
  const routines = useRoutines(props.connectedEnvironmentIds);
  const arrived = useArrived();
  const now = Date.parse(`${useNowMinute()}:00.000Z`);
  const actions = useCaptainActions();
  const navigate = useNavigate();
  const request = useRequest((state) => state.request);
  const dragItem = useSidebarDrag((state) => state.item);
  const target = useSidebarDrag((state) => state.target);
  const close = () => useRequest.setState({ request: null });
  // A tile's card opens beside the sidebar. Beside the tile, it would cover the next one.
  const [cardOffset, setCardOffset] = useState(4);

  const machineOf = (id: EnvironmentId) =>
    props.environments.length > 1
      ? props.environments.find((entry) => entry.environmentId === id)?.label
      : undefined;
  // Under every name, the same machine says nothing.
  const onOneMachine = new Set(captains.map(({ thread }) => thread.environmentId)).size < 2;
  const presenceOf = usePresence();
  const silent = useSilent();
  const captainPresence = (captain: Captain) => captainPresenceOf(captain, presenceOf);
  const sectionNames = sections.map((section) => section.name);
  const sectionNamed = (key: string) => sections.find((section) => section.key === key) ?? null;
  const captainWith = (key: string) => captains.find((captain) => captain.key === key) ?? null;
  const iconOf = (section: Section): ThreadGroup["icon"] => {
    const chosen = prefsOf(section.key).icon;
    return section.group?.icon ?? (chosen ? { kind: "lucide", ...chosen } : undefined);
  };
  const colorOf = (section: Section) => {
    const color = options.icons ? groupIconColor(iconOf(section)) : undefined;
    return color ? LOOK_COLORS[color] : null;
  };
  const styleOf = (key: string): RowStyle => prefsOf(key).rows ?? options.rows;

  const showMenu = async <T extends string>(
    event: MouseEvent,
    items: ReadonlyArray<ContextMenuItem<T>>,
  ): Promise<T | null> => {
    event.preventDefault();
    const position = { x: event.clientX, y: event.clientY };
    const source = contextMenuSourceOf(event);
    return (await readLocalApi()?.contextMenu.show(items, position, source)) ?? null;
  };

  const captainMenu = async (event: MouseEvent, captain: Captain) => {
    const { thread } = captain;
    const picked = await showMenu<string>(event, [
      { id: "edit", label: gt`Edit moon…` },
      { id: "routines", label: gt`Routines…` },
      { id: "new-thread", label: gt`New thread under this moon` },
      {
        id: "move",
        label: gt({ context: "menu, place in the sidebar" })`Show in`,
        separatorBefore: true,
        children: [
          // In the list, a tile is a row like the others.
          ...(branches
            ? []
            : [{ id: "tile", label: gt`Top, as a big tile`, checked: captain.tile }]),
          {
            id: "row",
            label: gt`Top, as a row`,
            checked: (branches || !captain.tile) && captain.section === null,
          },
          ...sections.map((section, index) => ({
            id: `section:${section.key}`,
            label: section.name,
            checked: captain.section !== null && sectionKeyOf(captain.section) === section.key,
            separatorBefore: index === 0,
          })),
          { id: "new-section", label: gt`New section…`, separatorBefore: true },
        ],
      },
      { id: "retire", label: gt`Turn into a normal thread`, separatorBefore: true },
      { id: "archive", label: gt`Archive moon`, destructive: true },
    ]);
    if (picked === null) return;
    if (picked === "edit") open({ kind: "captain", captain, section: null });
    else if (picked === "routines") open({ kind: "routines", captain });
    else if (picked === "new-thread")
      props.onNewThread(
        scopeProjectRef(thread.environmentId, thread.projectId),
        captainGroup(thread.id, { ...captain, name: thread.title }),
      );
    else if (picked === "new-section") newSection([], captain);
    else if (picked === "retire") void actions.retire(captain);
    else if (picked === "archive") {
      const confirmed = await requestConfirmDialog(
        captain.workers.length > 0
          ? gt`Archive ${{ name: thread.title }}? Its open threads stay in a section named ${{ name: thread.title }}.`
          : gt`Archive ${{ name: thread.title }}?`,
      );
      if (confirmed) props.onArchive(refOf(thread));
    } else
      void actions.placeCaptain(captain, {
        tile: picked === "tile" || (picked === "row" && branches && captain.tile),
        section: picked.startsWith("section:")
          ? (sectionNamed(picked.slice("section:".length))?.name ?? null)
          : null,
      });
  };

  const sectionKeys = sections.map((section) => section.key);
  const newThreadIn = (section: Section) => {
    const recent = section.threads[0];
    const icon = iconOf(section);
    props.onNewThread(
      recent ? scopeProjectRef(recent.environmentId, recent.projectId) : null,
      section.group ?? {
        id: randomUUID(),
        name: section.name,
        ...(icon ? { icon } : {}),
      },
    );
  };

  const sectionMenu = async (event: MouseEvent, section: Section, index: number) => {
    const { key, threads } = section;
    const prefs = prefsOf(key);
    const done = threads.filter((thread) => presenceOf(thread) === "idle");
    const picked = await showMenu<string>(event, [
      { id: "thread", label: gt`New thread here` },
      { id: "captain", label: gt`New moon here…` },
      { id: "edit", label: gt`Edit name, icon and color…`, separatorBefore: true },
      {
        id: "rows",
        label: gt({ context: "menu, followed by a row size" })`Show threads as`,
        children: [
          { id: "rows:", label: gt`Same as sidebar`, checked: prefs.rows === undefined },
          ...ROW_STYLES.map(({ value, label }, position) => ({
            id: `rows:${value}`,
            label: m(label),
            checked: prefs.rows === value,
            separatorBefore: position === 0,
          })),
        ],
      },
      {
        id: "sort",
        label: gt`Sort by`,
        children: [
          { id: "sort:", label: gt`Same as sidebar`, checked: prefs.sort === undefined },
          ...SORTS.map(({ value, label }, position) => ({
            id: `sort:${value}`,
            label: m(label),
            checked: prefs.sort === value,
            separatorBefore: position === 0,
          })),
          { id: "sort:manual", label: gt`My order`, checked: prefs.sort === "manual" },
        ],
      },
      ...(index > 0 ? [{ id: "up", label: gt`Move up`, separatorBefore: true }] : []),
      ...(index < sections.length - 1
        ? [{ id: "down", label: gt`Move down`, separatorBefore: index === 0 }]
        : []),
      ...(done.length > 0
        ? [
            {
              id: "settle",
              label: gt`${plural(
                { count: done.length },
                {
                  one: part`Settle ${{ count: done.length }} quiet thread`,
                  other: part`Settle ${{ count: done.length }} quiet threads`,
                },
              )}`,
              separatorBefore: true,
            },
          ]
        : []),
      { id: "remove", label: gt`Remove section`, destructive: true, separatorBefore: true },
    ]);
    if (picked === null) return;
    if (picked === "captain") open({ kind: "captain", captain: null, section: section.name });
    else if (picked === "thread") newThreadIn(section);
    else if (picked === "edit") open({ kind: "section", edit: section, move: [], captain: null });
    else if (picked.startsWith("rows:"))
      arranged.changePrefs(key, {
        rows: (picked.slice("rows:".length) || undefined) as RowStyle | undefined,
      });
    else if (picked.startsWith("sort:")) {
      const sort = (picked.slice("sort:".length) || undefined) as SectionSort | undefined;
      arranged.changePrefs(key, {
        sort,
        ...(sort === "manual" ? { order: threads.map(threadKeyOf) } : {}),
      });
    } else if (picked === "up")
      arranged.setOrder(placeBefore(sectionKeys, [key], sectionKeys[index - 1]!));
    else if (picked === "down")
      arranged.setOrder(placeBefore(sectionKeys, [key], sectionKeys[index + 2] ?? null));
    else if (picked === "settle") for (const thread of done) props.onSettle(refOf(thread));
    else if (picked === "remove" && (await actions.dissolveSection(section)))
      arranged.setMade((names) => names.filter((name) => sectionKeyOf(name) !== key));
  };

  const submitSection = async (
    name: string,
    icon: CaptainLook | undefined,
    from: Extract<Request, { kind: "section" }>,
  ) => {
    const key = sectionKeyOf(name);
    const old = from.edit?.key;
    arranged.setMade((names) => [...names.filter((entry) => sectionKeyOf(entry) !== old), name]);
    if (old !== undefined) arranged.renamePrefs(old, key);
    arranged.changePrefs(key, { icon });
    if (from.edit)
      await actions.editSection(from.edit, name, icon ? { kind: "lucide", ...icon } : undefined);
    if (from.move.length > 0) {
      await actions.moveThreads(from.move, { name, group: null, icon });
      props.onMoved();
    }
    if (from.captain) await actions.placeCaptain(from.captain, { tile: false, section: name });
  };

  const orderCaptain = (key: string, before: string | null) =>
    arranged.setCaptainOrder(placeBefore(arranged.captainKeys, [key], before));

  const holds = (section: Section, threads: ReadonlyArray<Thread>) => {
    const keys = section.threads.map(threadKeyOf);
    return threads.every((thread) => keys.includes(threadKeyOf(thread)));
  };
  /** The drop line shows only where the place in the list is kept. */
  const keepsPlace = (section: Section, threads: ReadonlyArray<Thread>) =>
    (prefsOf(section.key).sort ?? options.sort) === "manual" || holds(section, threads);

  const drop = (item: Dragged, to: DropTarget) => {
    if (item.kind === "section") {
      if (to.kind === "section-place")
        arranged.setOrder(placeBefore(sectionKeys, [item.key], to.before));
      return;
    }
    if (item.kind === "captain") {
      const { captain } = item;
      if (to.kind === "tiles" || to.kind === "top" || to.kind === "section")
        orderCaptain(captain.key, to.before);
      if (to.kind === "tiles") void actions.placeCaptain(captain, { tile: true, section: null });
      else if (to.kind === "top")
        // Tiles and rows are both branches, so a move between them changes nothing.
        void actions.placeCaptain(captain, { tile: branches && captain.tile, section: null });
      else if (to.kind === "section") {
        const section = sectionNamed(to.key);
        if (section) void actions.placeCaptain(captain, { tile: false, section: section.name });
      }
      return;
    }
    const { threads } = item;
    if (to.kind === "new-section") return newSection(threads);
    if (to.kind === "chats") void actions.moveThreads(threads, null);
    else if (to.kind === "crew") {
      const captain = captainWith(to.key);
      if (captain) void actions.joinCrew(threads, captain);
    } else if (to.kind === "section") {
      const section = sectionNamed(to.key);
      if (!section) return;
      if (keepsPlace(section, threads))
        arranged.changePrefs(section.key, {
          sort: "manual",
          order: placeBefore(section.threads.map(threadKeyOf), threads.map(threadKeyOf), to.before),
        });
      if (!holds(section, threads))
        void actions.moveThreads(threads, { ...section, icon: lucideOf(iconOf(section)) });
    }
    props.onMoved();
  };
  useDropHandler(drop);

  const describe = (item: Dragged, to: DropTarget): string => {
    switch (to.kind) {
      case "section": {
        const section = sectionNamed(to.key);
        return item.kind === "threads" && section && holds(section, item.threads)
          ? gt`Move here`
          : gt`Move to ${{ name: section?.name ?? "" }}`;
      }
      case "crew":
        return gt`Give to ${{ name: captainWith(to.key)?.thread.title ?? "" }}`;
      case "chats":
        return gt`Back to Chats`;
      case "new-section":
        return gt`Start a new section`;
      case "tiles":
        return gt`Pin at the top`;
      case "top":
        return gt`Show as a row`;
      case "section-place":
        return gt`Move here`;
    }
  };
  const drawDragged = (item: Dragged) => {
    if (item.kind === "captain")
      return {
        icon: <PixelAvatar look={item.captain.look} className="size-7" />,
        title: item.captain.thread.title,
      };
    if (item.kind === "section") {
      const section = sectionNamed(item.key);
      const icon = section && options.icons ? iconOf(section) : undefined;
      return {
        icon: icon ? <ThreadGroupIcon icon={icon} className="size-4 shrink-0" /> : null,
        title: item.name,
      };
    }
    const thread = item.threads[0]!;
    const project = props.projectOf(thread);
    return {
      icon: project ? <ProjectFavicon project={project} className="size-5 shrink-0" /> : null,
      title: thread.title,
    };
  };

  const captainDragProps = (captain: Captain) => ({
    [DROP.captain]: captain.key,
    onPointerDown: (event: { readonly nativeEvent: PointerEvent }) =>
      startSidebarDrag(event.nativeEvent, {
        item: () => ({ kind: "captain", captain }),
        keys: () => [captain.key],
        context: () => ({ refs: [refOf(captain.thread)], title: captain.thread.title }),
      }),
  });
  const takesCrew = (captain: Captain) => target?.kind === "crew" && target.key === captain.key;
  const lineBefore = (kind: "tiles" | "top", key: string | null) =>
    target?.kind === kind && target.before === key;

  const crewRows = (captain: Captain) => (
    <ul
      data-captain-crew=""
      className="my-0.5 ms-3.5 flex flex-col gap-px border-s-2 border-[color-mix(in_srgb,var(--captain-hue)_45%,transparent)] ps-1.5"
      style={hue(LOOK_COLORS[captain.look.color])}
    >
      {captain.workers.map((worker) => props.renderThread(worker, options.rows))}
    </ul>
  );

  const card = (captain: Captain) => (
    <CaptainCard
      captain={captain}
      presence={captainPresence(captain)}
      presenceOf={presenceOf}
      machine={machineOf(captain.thread.environmentId)}
      nextRun={nextRun(routinesOf(routines, captain.thread))}
      now={now}
    />
  );
  const mood = (captain: Captain) =>
    options.motion ? moodOf(captainPresence(captain), activityOf(captain.thread), now) : undefined;

  /** One line under the name: what the user most needs to know about this captain now. */
  const statusLine = (captain: Captain): ReactNode => {
    const own = presenceOf(captain.thread);
    const busy = captain.workers.filter((worker) => presenceOf(worker) === "working").length;
    if (captainPresence(captain) === "attention")
      return <span className="text-warning">{gt`Needs your answer`}</span>;
    if (own === "working" || busy > 0)
      return (
        <span className="text-foreground/70">
          {busy > 0
            ? gt`${plural(
                { count: busy },
                {
                  one: part`${{ count: busy }} thread running`,
                  other: part`${{ count: busy }} threads running`,
                },
              )}`
            : gt`Working`}
        </span>
      );
    return (
      [captain.role, onOneMachine ? null : machineOf(captain.thread.environmentId)]
        .filter(Boolean)
        .join(" · ") || gt`Moon`
    );
  };

  const crewToggle = (captain: Captain) => {
    const isExpanded = arranged.showsCrew(captain);
    return (
      <button
        type="button"
        aria-expanded={isExpanded}
        aria-label={gt`Threads under ${{ name: captain.thread.title }}: ${{ count: captain.workers.length }}`}
        onClick={() => arranged.toggleCrew(captain)}
        className="flex h-4 cursor-pointer items-center gap-0.5 rounded-full bg-sidebar-control-surface px-1.5 text-2xs text-sidebar-muted-foreground tabular-nums outline-none hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        {captain.workers.length}
        <ChevronDownIcon
          className={cn("size-2.5 transition-transform", !isExpanded && "-rotate-90")}
        />
      </button>
    );
  };

  const askLabel = (thread: Thread): ReactNode => {
    const since = silent.get(threadKeyOf(thread));
    if (since) return <Silent since={since} now={now} />;
    const ask = askOf(thread);
    if (ask === "allow") return gt({ context: "button, opens a permission request" })`Allow`;
    if (ask === "answer") return gt({ context: "button, opens a question" })`Answer`;
    if (ask === "stopped") return gt({ context: "button, opens a thread with an error" })`Stopped`;
    return gt({ context: "button, opens a thread that needs the user" })`Look`;
  };

  /** The moon in the list view: a branch of the first one. */
  const moonRow = (captain: Captain) => {
    const { key, thread } = captain;
    const isActive = key === routeThreadKey;
    const isExpanded = arranged.showsCrew(captain);
    const waiting = waitingThread(captain, presenceOf);
    const presence = captainPresence(captain);
    return (
      <MoonRow
        key={key}
        look={captain.look}
        name={thread.title}
        isRoot={captain === root}
        isWorking={
          presence === "working" ||
          [thread, ...captain.workers].some((each) => presenceOf(each) === "working")
        }
        isAsleep={moodOf(presence, activityOf(thread), now) === "asleep"}
        isActive={isActive}
        motion={options.motion}
        ask={
          waiting && {
            label: askLabel(waiting),
            onOpen: () => props.onOpen(refOf(waiting)),
          }
        }
        jump={props.jumpLabels?.get(key)}
        card={card(captain)}
        cardDisabled={dragItem !== null}
        isExpanded={captain.workers.length > 0 ? isExpanded : undefined}
        onPress={() => {
          if (isActive) return arranged.toggleCrew(captain);
          arranged.unfoldCrew(key);
          props.onOpen(refOf(thread));
        }}
        controls={captain === root ? controls : undefined}
        crew={
          isExpanded ? (
            <div data-moon-crew="">
              {arranged.crewOf(captain).map((worker) => (
                <ul
                  key={threadKeyOf(worker)}
                  data-asks={presenceOf(worker) === "attention" ? "" : undefined}
                >
                  {props.renderThread(worker, "line")}
                </ul>
              ))}
            </div>
          ) : null
        }
        zone={{
          ...crewZone(captain),
          style: hue(LOOK_COLORS[captain.look.color]),
          className: cn("rounded-[10px]", takesCrew(captain) && TARGET_CLASS),
        }}
        row={{
          ...captainDragProps(captain),
          onContextMenu: (event) => void captainMenu(event, captain),
        }}
      />
    );
  };

  const isSmall = options.captains === "small";
  /** Faces only at the top, and one line for each captain below. The card has the rest. */
  const isTiny = options.captains === "tiny";
  const captainRow = (captain: Captain) => {
    const { thread } = captain;
    const isActive = captain.key === routeThreadKey;
    const isExpanded = arranged.showsCrew(captain);
    const next = nextRun(routinesOf(routines, thread));
    const jump = props.jumpLabels?.get(captain.key);
    return (
      <div
        key={captain.key}
        {...crewZone(captain)}
        style={hue(LOOK_COLORS[captain.look.color])}
        className={cn("rounded-lg", takesCrew(captain) && TARGET_CLASS)}
      >
        <div
          {...captainDragProps(captain)}
          onContextMenu={(event) => void captainMenu(event, captain)}
          className={cn(ROW_CLASS, isActive && OPEN_CLASS)}
        >
          <ThreadHoverCardTrigger
            card={card(captain)}
            disabled={dragItem !== null}
            render={
              <button
                type="button"
                aria-current={isActive ? "page" : undefined}
                onClick={() => props.onOpen(refOf(thread))}
                className={cn(
                  "flex min-w-0 flex-1 cursor-pointer items-center rounded-lg ps-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                  isTiny ? "gap-2 py-1" : "gap-3 py-2",
                )}
              />
            }
          >
            <span className="relative shrink-0">
              <PixelAvatar
                look={captain.look}
                mood={mood(captain)}
                className={isTiny ? "size-5" : "size-9"}
              />
              <span
                className={cn("absolute -end-1.5 -bottom-0.5 flex", isTiny && TINY_BADGE_CLASS)}
              >
                <PresenceBadge presence={captainPresence(captain)} />
              </span>
            </span>
            <span className={cn("min-w-0 flex-1", isTiny && "flex items-baseline gap-2")}>
              <span className="block truncate font-medium text-sm" dir="auto">
                {thread.title}
              </span>
              <span
                className={cn(
                  "block truncate text-sidebar-muted-foreground text-xs",
                  isTiny && "min-w-0 flex-1",
                )}
                dir="auto"
              >
                {statusLine(captain)}
              </span>
            </span>
          </ThreadHoverCardTrigger>
          <span
            className={cn(
              "flex shrink-0 ps-1.5 pe-2",
              isTiny ? "flex-row-reverse items-center gap-1.5" : "flex-col items-end gap-0.5",
            )}
          >
            <span className={TIME_CLASS}>
              {jump ?? <RelativeTimeLabel timestamp={activityOf(thread)} />}
            </span>
            <span className="flex h-4 items-center gap-1.5">
              {next && !isTiny ? (
                <span
                  className={cn(TIME_CLASS, "flex items-center gap-1 text-2xs")}
                  aria-label={gt`Next run ${{ time: nextRunLabel(next, now) }}`}
                >
                  <CalendarClockIcon className="size-3" />
                  {nextRunLabel(next, now)}
                </span>
              ) : null}
              {captain.workers.length > 0 ? crewToggle(captain) : null}
            </span>
          </span>
        </div>
        {isExpanded ? crewRows(captain) : null}
      </div>
    );
  };

  const captainTile = (captain: Captain) => {
    const { thread } = captain;
    const isActive = captain.key === routeThreadKey;
    const presence = captainPresence(captain);
    const jump = props.jumpLabels?.get(captain.key);
    return (
      <div
        key={captain.key}
        {...crewZone(captain)}
        {...captainDragProps(captain)}
        onPointerEnter={(event) => {
          const tile = event.currentTarget;
          const grid = tile.closest(`[${DROP.tiles}]`) ?? tile;
          setCardOffset(
            grid.getBoundingClientRect().right - tile.getBoundingClientRect().right + 12,
          );
        }}
        style={hue(LOOK_COLORS[captain.look.color])}
        className={cn(
          "relative rounded-xl",
          takesCrew(captain) && TARGET_CLASS,
          dragItem?.kind === "captain" && dragItem.captain.key === captain.key && "opacity-40",
        )}
      >
        {lineBefore("tiles", captain.key) ? (
          <span className="absolute inset-y-2 -start-1 w-0.5 rounded-full bg-foreground" />
        ) : null}
        <ThreadHoverCardTrigger
          card={card(captain)}
          side="right"
          sideOffset={cardOffset}
          disabled={dragItem !== null}
          render={
            <button
              type="button"
              aria-current={isActive ? "page" : undefined}
              {...(isTiny ? { "aria-label": thread.title } : {})}
              onClick={() => props.onOpen(refOf(thread))}
              onContextMenu={(event) => void captainMenu(event, captain)}
              className={cn(
                ROW_CLASS,
                "relative flex-col overflow-hidden rounded-xl",
                isTiny
                  ? "px-0.5 py-1.5"
                  : isSmall
                    ? "gap-1 px-0.5 pt-2 pb-1.5"
                    : "gap-1.5 px-1 pt-3 pb-2",
                isActive && OPEN_CLASS,
              )}
            />
          }
        >
          {isActive || presence === "working" ? (
            <span
              aria-hidden
              className={cn(
                "pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_38%,color-mix(in_srgb,var(--captain-hue)_30%,transparent),transparent_68%)]",
                presence === "working" && options.motion && "captain-glow",
              )}
            />
          ) : null}
          <span className="relative transition-transform duration-150 group-hover/captain-row:-translate-y-0.5 motion-reduce:transition-none">
            <PixelAvatar
              look={captain.look}
              mood={mood(captain)}
              className={isTiny ? "size-7" : isSmall ? "size-8" : "size-12"}
            />
            <span className={cn("absolute -end-1.5 bottom-0 flex", isTiny && TINY_BADGE_CLASS)}>
              <PresenceBadge presence={presence} />
            </span>
          </span>
          {isTiny && !jump ? null : (
            <span
              className={cn(
                "relative w-full truncate text-center font-medium",
                isTiny
                  ? "absolute inset-x-0 bottom-0 bg-sidebar/80 text-2xs"
                  : isSmall
                    ? "text-xs"
                    : "text-sm",
              )}
              dir="auto"
            >
              {jump ?? thread.title}
            </span>
          )}
        </ThreadHoverCardTrigger>
        {captain.workers.length > 0 && !isTiny ? (
          <span className="absolute end-1 top-1">{crewToggle(captain)}</span>
        ) : null}
      </div>
    );
  };

  const heading = (heading: {
    readonly key: string;
    readonly name: string;
    readonly closed: ReactNode;
    readonly color: string | null;
    readonly icon?: ReactNode;
    readonly onAdd?: () => void;
    readonly onMenu?: (event: MouseEvent) => void;
  }) => {
    const isCollapsed = collapsed.includes(heading.key);
    return (
      <div
        className="group/section flex items-center gap-0.5 pe-0.5"
        style={heading.color ? hue(heading.color) : undefined}
        onContextMenu={(event) => heading.onMenu?.(event)}
      >
        <button
          type="button"
          aria-expanded={!isCollapsed}
          onClick={() => arranged.toggleCollapsed(heading.key)}
          className={cn(
            ROW_CLASS,
            "h-8 flex-1 gap-2 px-2 hover:bg-transparent",
            heading.color
              ? "text-[color-mix(in_oklab,var(--captain-hue)_72%,var(--sidebar-foreground))]"
              : "text-sidebar-muted-foreground hover:text-sidebar-foreground",
          )}
        >
          {heading.icon}
          <span
            className="min-w-0 truncate font-semibold text-xs uppercase tracking-widest"
            dir="auto"
          >
            {heading.name}
          </span>
          <span
            aria-hidden
            className={cn(
              "h-px min-w-2 flex-1",
              heading.color
                ? "bg-linear-to-r from-[color-mix(in_srgb,var(--captain-hue)_60%,transparent)] to-sidebar-border"
                : "bg-sidebar-border",
            )}
          />
          {isCollapsed ? (
            <>
              {heading.closed}
              <ChevronDownIcon className="size-3.5 shrink-0 -rotate-90" />
            </>
          ) : null}
        </button>
        <span className="hidden shrink-0 items-center group-focus-within/section:flex group-hover/section:flex pointer-coarse:flex">
          {heading.onAdd ? (
            <button
              type="button"
              aria-label={gt`New thread in ${{ name: heading.name }}`}
              onClick={heading.onAdd}
              className={cn(ICON_BUTTON_CLASS, "size-6")}
            >
              <PlusIcon className="size-3.5" />
            </button>
          ) : null}
          {heading.onMenu ? (
            <button
              type="button"
              aria-label={gt`Options for ${{ name: heading.name }}`}
              onClick={heading.onMenu}
              className={cn(ICON_BUTTON_CLASS, "size-6")}
            >
              <EllipsisIcon className="size-4" />
            </button>
          ) : null}
        </span>
      </div>
    );
  };

  /** What a closed section still shows: its captains, then the projects its threads are in. */
  const closedSummary = (section: Section) => {
    const projects = new Map(
      section.threads.flatMap((thread) => {
        const project = props.projectOf(thread);
        return project ? [[`${project.environmentId}:${project.id}`, project] as const] : [];
      }),
    );
    const count = section.captains.length + section.threads.length;
    return (
      <span className="flex shrink-0 items-center gap-1.5">
        <PresenceBadge
          presence={urgentPresence([
            ...section.captains.map(captainPresence),
            ...section.threads.map(presenceOf),
          ])}
        />
        <span className="flex items-center gap-0.5">
          {section.captains.slice(0, 3).map((captain) => (
            <PixelAvatar key={captain.key} look={captain.look} className="size-4.5" />
          ))}
          {[...projects]
            .slice(0, Math.max(0, 3 - section.captains.length))
            .map(([key, project]) => (
              <span key={key} className="rounded-sm">
                <ProjectFavicon project={project} className="size-4 shrink-0" />
              </span>
            ))}
        </span>
        {count > 0 ? <span className="text-xs tabular-nums">{count}</span> : null}
      </span>
    );
  };

  // Outside the lists: a thread's menu can open these from search or a view too.
  const captainDialogProps = {
    sections: sectionNames,
    tileCount: tiles.length,
    initialEnvironmentId: props.primaryEnvironmentId,
    onClose: close,
    onCreated: (environmentId: EnvironmentId, threadId: Thread["id"]) =>
      props.onOpen(scopeThreadRef(environmentId, threadId)),
  };
  const dialogs = (
    <>
      {request?.kind === "captain" ? (
        <CaptainDialog
          key={request.captain?.key ?? "new"}
          captain={request.captain}
          promote={null}
          section={request.section}
          {...captainDialogProps}
        />
      ) : null}
      {request?.kind === "promote" ? (
        <CaptainDialog
          key={threadKeyOf(request.thread)}
          captain={null}
          promote={request.thread}
          section={request.thread.group ? sectionNameOf(request.thread.group) : null}
          {...captainDialogProps}
        />
      ) : null}
      {request?.kind === "routines" ? (
        <RoutinesDialog captain={request.captain} onClose={close} />
      ) : null}
      {request?.kind === "section" ? (
        <SectionDialog
          current={
            request.edit && { name: request.edit.name, icon: lucideOf(iconOf(request.edit)) }
          }
          taken={sectionNames}
          onSubmit={(name, icon) => void submitSection(name, icon, request)}
          onClose={close}
        />
      ) : null}
      <SidebarDragGhost draw={drawDragged} describe={describe} />
    </>
  );

  if (!props.showLists) return dialogs;
  if (props.view === "calendar")
    return (
      <>
        <CalendarView
          routines={routines}
          captains={captains}
          threads={props.threads}
          rowClassName={ROW_CLASS}
          showMenu={showMenu}
          onOpen={(thread) => props.onOpen(refOf(thread))}
          onManage={(routine) =>
            void navigate({
              to: "/settings/scheduled-tasks",
              search: routine
                ? { environmentId: routine.environmentId, taskId: routine.task.id }
                : {},
            })
          }
        />
        {dialogs}
      </>
    );
  if (props.view !== null) {
    const shown = props.view === "inbox" ? views.inbox : views.active;
    return (
      <>
        <ul className="flex flex-col gap-px pt-2">
          {shown.map((thread) => {
            const captain = captainWith(threadKeyOf(thread));
            return captain ? (
              <li key={captain.key} className="list-none">
                {captainRow({ ...captain, workers: [] })}
              </li>
            ) : (
              props.renderThread(thread, options.rows)
            );
          })}
        </ul>
        {shown.length === 0 ? (
          <div
            className={cn(
              "flex flex-col items-center gap-2 px-2 py-10 text-center text-sidebar-muted-foreground text-xs",
              !arrived && "invisible",
            )}
          >
            <PixelAvatar
              look={{ name: "coffee", color: "gray" }}
              mood={options.motion ? "awake" : undefined}
              className="size-9 opacity-70"
            />
            {props.view === "inbox" ? gt`Nothing needs you right now.` : gt`No threads are working.`}
          </div>
        ) : null}
        {dialogs}
      </>
    );
  }

  const draggingThreads = dragItem?.kind === "threads" ? dragItem.threads : null;
  const isDraggingCaptain = dragItem?.kind === "captain";
  const openCrews = tiles.filter(arranged.showsCrew);
  const controls = (
    <>
      <Menu>
        <MenuTrigger aria-label={gt`New moon or section`} className={ICON_BUTTON_CLASS}>
          <PlusIcon className="size-4.5" />
        </MenuTrigger>
        <MenuPopup align="end">
          <MenuItem onClick={() => open({ kind: "captain", captain: null, section: null })}>
            {gt`New moon…`}
          </MenuItem>
          <MenuItem onClick={() => newSection([])}>{gt`New section…`}</MenuItem>
        </MenuPopup>
      </Menu>
      <CustomizePanel
        triggerClassName={ICON_BUTTON_CLASS}
        environments={props.environments}
        excludedEnvironmentIds={props.excludedEnvironmentIds}
        onChangeEnvironmentFilter={props.onChangeEnvironmentFilter}
      />
    </>
  );

  return (
    <div className="flex flex-col pb-1">
      <div {...{ [DROP.tiles]: "grid" }}>
        {root ? null : (
          <div className="flex h-10 items-center gap-0.5 ps-2 pe-0.5">
            <span className="flex-1 font-medium text-sidebar-muted-foreground text-sm">
              {gt`Moons`}
            </span>
            {isDraggingCaptain ? (
              <span
                {...{ [DROP.top]: "" }}
                className={dropPill(target?.kind === "top" && target.before === null)}
              >
                {gt`Show as a row`}
              </span>
            ) : (
              controls
            )}
          </div>
        )}
        {captains.length === 0 ? (
          <button
            type="button"
            onClick={() => open({ kind: "captain", captain: null, section: null })}
            className={cn(
              ROW_CLASS,
              "gap-3 border-sidebar-border border-dashed px-3 py-3 text-sidebar-muted-foreground text-xs",
              !arrived && "invisible",
            )}
          >
            <PixelAvatar
              look={{ name: "hard-hat", color: "violet" }}
              mood={options.motion ? "awake" : undefined}
              className="size-9"
            />
            <span>
              <span className="block font-medium text-sidebar-foreground text-sm">
                {gt`Create your first moon`}
              </span>
              {gt`An agent that owns one job and runs its own threads`}
            </span>
          </button>
        ) : null}
        {tiles.length === 0 ? null : (
          <div
            className={cn(
              "grid gap-1.5 pb-1",
              isTiny
                ? "grid-cols-[repeat(auto-fill,minmax(2.25rem,1fr))]"
                : isSmall
                  ? "grid-cols-[repeat(auto-fill,minmax(3.25rem,1fr))]"
                  : "grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))]",
            )}
          >
            {tiles.map(captainTile)}
          </div>
        )}
      </div>
      {openCrews.map((captain) => (
        <div
          key={captain.key}
          {...crewZone(captain)}
          style={hue(LOOK_COLORS[captain.look.color])}
          className={cn("rounded-lg", takesCrew(captain) && TARGET_CLASS)}
        >
          {crewRows(captain)}
        </div>
      ))}
      <div {...{ [DROP.top]: "" }} className={cn("flex flex-col", !branches && "gap-px")}>
        {(root ? [root, ...rows] : rows).map((captain) => (
          <Fragment key={captain.key}>
            {lineBefore("top", captain.key) ? <DropLine /> : null}
            {branches ? moonRow(captain) : captainRow(captain)}
          </Fragment>
        ))}
        {lineBefore("top", null) && rows.length > 0 ? <DropLine /> : null}
      </div>

      {arranged.working.length > 0 ? (
        <div className="pt-2">
          {heading({
            key: WORKING_KEY,
            name: gt({ context: "sidebar section" })`Working`,
            color: options.icons ? LOOK_COLORS.emerald : null,
            closed: <span className="text-xs tabular-nums">{arranged.working.length}</span>,
          })}
          {collapsed.includes(WORKING_KEY) ? null : (
            <ul className="flex flex-col gap-px">
              {arranged.working.map((thread) => props.renderThread(thread, options.rows))}
            </ul>
          )}
        </div>
      ) : null}

      {sections.map((section, index) => {
        const { key, threads } = section;
        const color = colorOf(section);
        const icon = iconOf(section);
        const into = target?.kind === "section" && target.key === key ? target : null;
        const line = into && draggingThreads && keepsPlace(section, draggingThreads) ? into : null;
        const isAway = partition.working.some(
          (thread) => thread.group && sectionKeyOf(sectionNameOf(thread.group)) === key,
        );
        return (
          <section
            key={key}
            aria-label={section.name}
            {...{ [DROP.section]: key }}
            style={hue(color ?? "var(--primary)")}
            className={cn(
              "relative rounded-lg pt-2 transition-colors",
              into && (line ? "bg-sidebar-row-hover/40" : TARGET_CLASS),
              dragItem?.kind === "section" && dragItem.key === key && "opacity-40",
            )}
          >
            {target?.kind === "section-place" && target.before === key ? (
              <span className="absolute inset-x-1.5 top-0.5 h-0.5 rounded-full bg-foreground" />
            ) : null}
            <div
              {...{ [DROP.sectionHeading]: key }}
              onPointerDown={(event) =>
                startSidebarDrag(event.nativeEvent, {
                  item: () => ({ kind: "section", key, name: section.name }),
                  keys: () => [key],
                })
              }
            >
              {heading({
                key,
                name: section.name,
                color,
                icon:
                  options.icons && icon ? (
                    <ThreadGroupIcon icon={icon} className="size-3.5 shrink-0" />
                  ) : null,
                onAdd: () => newThreadIn(section),
                onMenu: (event) => void sectionMenu(event, section, index),
                closed: closedSummary(section),
              })}
            </div>
            {collapsed.includes(key) ? null : (
              <>
                <div>
                  {section.captains.map((captain) => (
                    <Fragment key={captain.key}>
                      {isDraggingCaptain && into?.before === captain.key ? <DropLine /> : null}
                      {branches ? moonRow(captain) : captainRow(captain)}
                    </Fragment>
                  ))}
                </div>
                <ul {...{ [DROP.threadRows]: "" }} className="flex flex-col gap-px">
                  {threads.map((thread) => (
                    <Fragment key={threadKeyOf(thread)}>
                      {line?.before === threadKeyOf(thread) ? <DropLine /> : null}
                      {props.renderThread(thread, styleOf(key))}
                    </Fragment>
                  ))}
                  {line?.before === null ? <DropLine /> : null}
                </ul>
                {section.captains.length + threads.length === 0 && !isAway ? (
                  <button
                    type="button"
                    onClick={() => newThreadIn(section)}
                    className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-sidebar-border border-dashed py-2.5 text-sidebar-muted-foreground text-xs outline-none hover:bg-sidebar-row-hover hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                  >
                    <PlusIcon className="size-3.5" />
                    {gt`Start a thread, or drag one here`}
                  </button>
                ) : null}
              </>
            )}
          </section>
        );
      })}
      {target?.kind === "section-place" && target.before === null ? (
        <span className="mx-1.5 mt-1 h-0.5 rounded-full bg-foreground" />
      ) : null}

      <div
        {...{ [DROP.chats]: "" }}
        style={hue("var(--primary)")}
        className={cn("mt-2 rounded-lg", target?.kind === "chats" && TARGET_CLASS)}
      >
        <div className="flex h-10 items-center ps-2 pe-0.5">
          <button
            type="button"
            aria-expanded={props.chatsOpen}
            onClick={props.onToggleChats}
            className="flex flex-1 cursor-pointer items-center gap-1.5 rounded-md font-medium text-sidebar-muted-foreground text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            {gt({ context: "sidebar list of threads without a section" })`Chats`}
            <ChevronDownIcon
              className={cn("size-3 transition-transform", !props.chatsOpen && "-rotate-90")}
            />
          </button>
          {draggingThreads || props.chatDragging ? (
            <span
              {...{ [DROP.newSection]: "" }}
              className={dropPill(target?.kind === "new-section")}
            >
              <PlusIcon className="size-3.5" />
              {gt`New section`}
            </span>
          ) : (
            <Menu>
              <MenuTrigger aria-label={gt`Chat options`} className={ICON_BUTTON_CLASS}>
                <EllipsisIcon className="size-4" />
              </MenuTrigger>
              <MenuPopup align="end">
                <MenuItem onClick={props.onNewChat}>{gt`New thread`}</MenuItem>
                <MenuItem onClick={() => newSection([])}>{gt`New section…`}</MenuItem>
              </MenuPopup>
            </Menu>
          )}
        </div>
      </div>
      {dialogs}
    </div>
  );
}

/** Stands in for the chat list when every thread has a place above it. */
export function NoLooseChats() {
  const gt = useGT();
  return (
    <p className="flex items-center justify-center gap-2 py-3 text-sidebar-muted-foreground text-xs">
      <MessagesSquareIcon className="size-3.5" />
      {gt`Every thread is in a section`}
    </p>
  );
}
