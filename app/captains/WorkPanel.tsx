import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/models";
import type { EnvironmentId, ProjectId } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { getLocale, msg, T, useGT, useMessages } from "gt-react";
import { ChevronDownIcon, Maximize2Icon, XIcon } from "lucide-react";
import { type PointerEvent, type ReactNode, useState } from "react";
import { create } from "zustand";

import { useMediaQuery } from "../../hooks/useMediaQuery";
import { useNowMinute } from "../../hooks/useNowMinute";
import { cn } from "~/lib/utils";
import { useProjects, useQuietThreadShells } from "../../state/entities";
import { buildThreadRouteParams } from "../../threadRoutes";
import { RelativeTimeLabel } from "../sidebar/SidebarThreadRow";
import { ProjectFavicon } from "../ProjectFavicon";
import { useOnMap } from "./CaptainSidebar";
import {
  activityOf,
  type Captain,
  threadKeyOf,
  workBoard,
  type WorkColumn,
  type WorkItem,
} from "./captains.logic";
import { crewsOf, withCrews } from "./crew.logic";
import { PixelAvatar } from "./PixelAvatar";
import { usePresence, useSilent } from "./presence";
import { startSidebarDrag } from "./sidebarDrag";
import {
  dayStart,
  isCard,
  plannedRuns,
  postsToThread,
  type Routine,
  routinesOf,
  useRoutines,
} from "./routines";

const STORAGE_KEY = "t3code:captains:work-panel:v1";
/** Narrower than this, the list would squeeze the chat. The map page shows the same work. */
const ROOM = "(min-width: 1360px)";

const usePanel = create<{ wanted: boolean }>(() => ({
  wanted: localStorage.getItem(STORAGE_KEY) !== "closed",
}));

const VIEW_KEY = "t3code:captains:overview:v1";
const MAP_VIEWS = ["glance", "board", "map"] as const;
export type MapView = (typeof MAP_VIEWS)[number];

/** Which of its views the cockpit page shows. */
export const useMapView = create<{ view: MapView }>(() => ({
  view: MAP_VIEWS.find((view) => view === localStorage.getItem(VIEW_KEY)) ?? "glance",
}));
export function showView(view: MapView) {
  localStorage.setItem(VIEW_KEY, view);
  useMapView.setState({ view });
}

/** The work list beside the chat. `open` is null while the window has no room for it. */
export function useWorkPanel() {
  const wanted = usePanel((state) => state.wanted);
  return {
    open: useMediaQuery(ROOM) ? wanted : null,
    setOpen: (open: boolean) => {
      localStorage.setItem(STORAGE_KEY, open ? "side" : "closed");
      usePanel.setState({ wanted: open });
    },
  };
}

const ICON_BUTTON =
  "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-sidebar-muted-foreground outline-none hover:bg-sidebar-row-hover hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";
const TIME = "shrink-0 text-sidebar-muted-foreground text-xs tabular-nums";
const DAYS = 7;

type ListKey = WorkColumn | "cards" | "planned";
const LISTS: Record<ListKey, { readonly label: string; readonly max: number }> = {
  attention: { label: msg("Your turn"), max: 8 },
  working: { label: msg("Working"), max: 8 },
  unread: { label: msg("New reply"), max: 5 },
  cards: { label: msg("Up next"), max: 5 },
  planned: { label: msg("Planned"), max: 5 },
  stopped: { label: msg("Paused"), max: 4 },
  done: { label: msg("Done"), max: 0 },
};
const ALL_LISTS = Object.keys(LISTS) as ListKey[];

export function WorkPanel() {
  const { open } = useWorkPanel();
  return useOnMap() || !open ? null : <OpenPanel />;
}

function OpenPanel() {
  const gt = useGT();
  const navigate = useNavigate();
  const { setOpen } = useWorkPanel();
  return (
    <aside
      data-work-panel
      aria-label={gt`Work`}
      className="flex h-full w-76 shrink-0 flex-col border-sidebar-border border-l bg-sidebar text-sidebar-foreground"
    >
      <header className="mt-[var(--workspace-controls-top)] flex h-[var(--workspace-topbar-height)] shrink-0 items-center gap-1 ps-4 pe-[calc(var(--workspace-controls-right)-0.25rem)] [-webkit-app-region:no-drag]">
        <h2 className="flex-1 font-medium text-sm">
          <T>Work</T>
        </h2>
        <button
          type="button"
          aria-label={gt`Open the cockpit`}
          title={gt`Open the cockpit`}
          onClick={() => void navigate({ to: "/map" })}
          className={ICON_BUTTON}
        >
          <Maximize2Icon className="size-4" />
        </button>
        <button
          type="button"
          aria-label={gt`Close`}
          title={gt`Close`}
          onClick={() => setOpen(false)}
          className={ICON_BUTTON}
        >
          <XIcon className="size-4" />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-auto px-2 pb-4">
        <WorkLists work={useWork()} draggable />
      </div>
    </aside>
  );
}

export function useWork() {
  const m = useMessages();
  const navigate = useNavigate();
  const minute = `${useNowMinute()}:00.000Z`;
  const now = Date.parse(minute);
  const threads = useQuietThreadShells();
  const projects = useProjects();
  const routines = useRoutines([
    ...new Set([...threads, ...projects].map(({ environmentId }) => environmentId)),
  ]);
  const silent = useSilent();
  const crews = crewsOf(threads, silent);
  return {
    now,
    threads,
    projects,
    /** What should be working and shows no sign of life, and since when. */
    silent,
    /** Work that waits for someone to start it, newest first. */
    cards: routines
      .filter(({ task }) => isCard(task))
      .toSorted((a, b) => Date.parse(b.task.createdAt) - Date.parse(a.task.createdAt)),
    crews,
    board: withCrews(workBoard(threads, minute, usePresence(), m), crews),
    // Each task once, at its next run. The calendar shows every run.
    planned: plannedRuns(routines, dayStart(now, DAYS)).filter(
      (run, index, runs) => runs.findIndex(({ task }) => task.id === run.task.id) === index,
    ),
    open: (thread: EnvironmentThreadShell) =>
      void navigate({
        to: "/$environmentId/$threadId",
        params: buildThreadRouteParams(scopeThreadRef(thread.environmentId, thread.id)),
      }),
  };
}

export type Work = ReturnType<typeof useWork>;

/** The captain that a task posts to. */
export const captainOf = (captains: ReadonlyArray<Captain>, routine: Routine): Captain | null =>
  captains.find(({ thread }) => routinesOf([routine], thread).length > 0) ?? null;

/** One line about a piece of work, what a click on it opens and what a drag of it holds. */
export interface WorkRow {
  readonly key: string;
  readonly captain: Captain | null;
  readonly project: EnvironmentProject | undefined;
  readonly title: string;
  readonly time: ReactNode;
  readonly onClick: () => void;
  readonly onPointerDown?: ((event: PointerEvent) => void) | undefined;
}

export function useWorkRows({ now, threads, projects, board, open }: Work) {
  const navigate = useNavigate();
  const projectOf = (environmentId: EnvironmentId, projectId: ProjectId) =>
    projects.find((one) => one.environmentId === environmentId && one.id === projectId);
  return {
    ofThread: ({ thread, captain }: WorkItem): WorkRow => {
      const key = threadKeyOf(thread);
      return {
        key,
        captain,
        project: projectOf(thread.environmentId, thread.projectId),
        title: thread.title,
        time: <RelativeTimeLabel timestamp={activityOf(thread)} />,
        onClick: () => open(thread),
        onPointerDown: (event) => {
          // A captain can't join a crew, and a finger scrolls.
          if (captain?.key === key || event.pointerType === "touch") return;
          startSidebarDrag(event.nativeEvent, {
            item: () => ({ kind: "threads", threads: [thread] }),
            keys: () => [key],
          });
        },
      };
    },
    ofRun: (entry: Work["planned"][number]): WorkRow => {
      const thread = postsToThread(entry.task)
        ? threads.find(
            (t) => t.environmentId === entry.environmentId && t.id === entry.task.threadId,
          )
        : undefined;
      return {
        key: entry.task.id,
        captain: captainOf(board.captains, entry),
        project: projectOf(entry.environmentId, entry.task.projectId),
        title: entry.task.title,
        time: new Intl.DateTimeFormat(getLocale(), {
          ...(dayStart(entry.at) === dayStart(now) ? {} : { weekday: "short" }),
          hour: "numeric",
          minute: "2-digit",
        }).format(entry.at),
        onClick: () =>
          thread
            ? open(thread)
            : void navigate({
                to: "/settings/scheduled-tasks",
                search: { environmentId: entry.environmentId, taskId: entry.task.id },
              }),
      };
    },
    ofCard: (entry: Routine): WorkRow => ({
      key: entry.task.id,
      captain: captainOf(board.captains, entry),
      project: projectOf(entry.environmentId, entry.task.projectId),
      title: entry.task.title,
      time: null,
      onClick: () => {
        showView("board");
        void navigate({ to: "/map" });
      },
    }),
  };
}

/** The name of a project. The one T3 Code keeps for work without a project has an English name, so
 * it gets none, as in T3 Code's own list. */
export const projectName = (project: EnvironmentProject | undefined) =>
  project?.isScratch ? undefined : project?.title;

/** Whose work a row is: a captain's face, or the icon of the project. */
export function RowIcon(props: { readonly row: WorkRow; readonly className: string }) {
  const { captain, project } = props.row;
  return (
    <span
      aria-hidden
      className={cn("flex shrink-0 items-center justify-center", props.className)}
    >
      {captain ? (
        <PixelAvatar look={captain.look} className="size-full" />
      ) : project ? (
        <ProjectFavicon project={project} className="size-3/4" />
      ) : null}
    </span>
  );
}

export function WorkLists(props: {
  readonly work: Work;
  readonly lists?: ReadonlyArray<ListKey>;
  /** Only beside the sidebar's captains, where one can take a thread. */
  readonly draggable?: boolean;
}) {
  const { board, cards, planned } = props.work;
  const gt = useGT();
  const m = useMessages();
  const { ofThread, ofRun, ofCard } = useWorkRows(props.work);
  const [more, setMore] = useState<ReadonlyArray<ListKey>>([]);

  const row = (input: WorkRow & { readonly urgent?: boolean }) => (
    <li key={input.key} data-work-row={input.key}>
      <button
        type="button"
        onClick={input.onClick}
        onPointerDown={props.draggable ? input.onPointerDown : undefined}
        title={input.title}
        className={cn(
          "flex h-9 w-full min-w-0 cursor-pointer items-center gap-2 rounded-lg px-2 text-left text-sm outline-none hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset pointer-coarse:h-11",
          input.urgent && "bg-warning/10",
        )}
      >
        <RowIcon row={input} className="size-5" />
        <span className="min-w-0 flex-1 truncate" dir="auto">
          {input.title}
        </span>
        <span className={TIME}>{input.time}</span>
      </button>
    </li>
  );

  return (props.lists ?? ALL_LISTS).map((key) => {
    const { label, max } = LISTS[key];
    const rows =
      key === "planned"
        ? planned.map((entry) => row(ofRun(entry)))
        : key === "cards"
          ? cards.map((entry) => row(ofCard(entry)))
          : board[key].map((item) => row({ ...ofThread(item), urgent: key === "attention" }));
    if (rows.length === 0) return null;
    const all = more.includes(key);
    const toggle = {
      type: "button" as const,
      "aria-expanded": all,
      onClick: () => setMore(all ? more.filter((name) => name !== key) : [...more, key]),
    };
    const heading = (
      <>
        {m(label)}
        <span className="tabular-nums">{rows.length}</span>
      </>
    );
    return (
      <section key={key} data-work-column={key} aria-label={m(label)} className="pb-4">
        <h3
          className={cn(
            "flex h-8 items-center gap-2 px-2 font-medium",
            key === "attention" ? "text-sm text-warning" : "text-sidebar-muted-foreground text-xs",
          )}
        >
          {max === 0 ? (
            <button
              {...toggle}
              className="-mx-2 flex h-8 cursor-pointer items-center gap-2 rounded-md px-2 outline-none hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              {heading}
              <ChevronDownIcon className={cn("size-3 transition-transform", !all && "-rotate-90")} />
            </button>
          ) : (
            heading
          )}
        </h3>
        {/* These rows have a color of their own, so they need some room between them. */}
        <ul className={key === "attention" ? "space-y-1" : undefined}>
          {all ? rows : rows.slice(0, max)}
          {max > 0 && rows.length > max ? (
            <li>
              <button
                {...toggle}
                className="h-8 cursor-pointer rounded-md px-2 text-sidebar-muted-foreground text-xs outline-none hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                {all ? gt`Show less` : gt`${{ count: rows.length - max }} more`}
              </button>
            </li>
          ) : null}
        </ul>
      </section>
    );
  });
}
