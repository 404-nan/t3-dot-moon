import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { useNavigate } from "@tanstack/react-router";
import { getLocale } from "gt-react";
import { Maximize2Icon, Minimize2Icon, NetworkIcon, XIcon } from "lucide-react";
import { type PointerEvent, type ReactNode, useEffect, useState } from "react";
import { create } from "zustand";

import { useNowMinute } from "../../hooks/useNowMinute";
import { cn } from "~/lib/utils";
import { registerCommands } from "../../shortcuts/dispatcher";
import { useQuietThreadShells } from "../../state/entities";
import { buildThreadRouteParams } from "../../threadRoutes";
import { RelativeTimeLabel } from "../sidebar/SidebarThreadRow";
import { useLastVisited } from "./CaptainSidebar";
import {
  activityOf,
  type Captain,
  threadKeyOf,
  threadPresence,
  workBoard,
  type WorkColumn,
  type WorkItem,
} from "./captains.logic";
import { PixelAvatar } from "./PixelAvatar";
import { startSidebarDrag } from "./sidebarDrag";
import { WorkTree } from "./WorkTree";
import { dayStart, plannedRuns, postsToThread, routinesOf, useRoutines } from "./routines";

/** `side` sits beside the chat, `wide` covers the window with the tree. */
type Mode = "closed" | "side" | "wide";
const STORAGE_KEY = "t3code:captains:work-panel:v1";
/** Narrower than this, the panel would squeeze the chat, so it opens over it instead. */
const ROOM = "(min-width: 1360px)";
const hasRoom = () => window.matchMedia(ROOM).matches;

const useWorkPanel = create<{ mode: Mode }>(() => ({
  mode: hasRoom() && localStorage.getItem(STORAGE_KEY) !== "closed" ? "side" : "closed",
}));
function setMode(mode: Mode) {
  if (hasRoom()) localStorage.setItem(STORAGE_KEY, mode === "closed" ? "closed" : "side");
  useWorkPanel.setState({ mode });
}

const ICON_BUTTON =
  "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-sidebar-muted-foreground outline-none hover:bg-sidebar-row-hover hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";
const TIME = "shrink-0 text-sidebar-muted-foreground text-xs tabular-nums";
const DAYS = 7;

const COLUMNS: ReadonlyArray<{ key: WorkColumn | "planned"; label: string; max: number }> = [
  { key: "attention", label: "Your turn", max: 8 },
  { key: "working", label: "Working", max: 8 },
  { key: "unread", label: "New reply", max: 5 },
  { key: "planned", label: "Up next", max: 5 },
  { key: "stopped", label: "Paused", max: 4 },
  { key: "done", label: "Done", max: 0 },
];

export function WorkPanelToggle(props: { readonly className: string }) {
  const mode = useWorkPanel((state) => state.mode);
  return (
    <button
      type="button"
      aria-label="Work"
      title="Work"
      aria-pressed={mode !== "closed"}
      onClick={() => setMode(mode === "closed" ? "side" : "closed")}
      className={props.className}
    >
      <NetworkIcon className="size-4" />
    </button>
  );
}

export function WorkPanel() {
  const mode = useWorkPanel((state) => state.mode);
  return mode === "closed" ? null : <OpenPanel wide={mode === "wide"} />;
}

function OpenPanel({ wide }: { readonly wide: boolean }) {
  const navigate = useNavigate();
  const lastVisited = useLastVisited();
  const minute = `${useNowMinute()}:00.000Z`;
  const now = Date.parse(minute);
  const threads = useQuietThreadShells();
  const [more, setMore] = useState<ReadonlyArray<string>>([]);
  const board = workBoard(threads, minute, (thread) => threadPresence(thread, lastVisited(thread)));
  const routines = useRoutines([...new Set(threads.map((thread) => thread.environmentId))]);
  // Each task once, at its next run. The calendar shows every run.
  const planned = plannedRuns(routines, dayStart(now, DAYS)).filter(
    (run, index, runs) => runs.findIndex(({ task }) => task.id === run.task.id) === index,
  );

  // Heard first: Escape would otherwise reach the chat behind the panel and stop its running turn.
  useEffect(
    () =>
      registerCommands(
        {},
        {
          capture: true,
          when: () => wide || !hasRoom(),
          onKeyDown: (event) => {
            if (event.key !== "Escape" || event.isComposing) return false;
            event.preventDefault();
            setMode(hasRoom() ? "side" : "closed");
          },
        },
      ),
    [wide],
  );

  const open = (thread: EnvironmentThreadShell) => {
    if (wide || !hasRoom()) setMode(hasRoom() ? "side" : "closed");
    void navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams(scopeThreadRef(thread.environmentId, thread.id)),
    });
  };
  const row = (input: {
    key: string;
    captain: Captain | null;
    title: string;
    time: ReactNode;
    urgent?: boolean;
    onClick: () => void;
    onPointerDown?: ((event: PointerEvent) => void) | undefined;
  }) => (
    <li key={input.key}>
      <button
        type="button"
        onClick={input.onClick}
        onPointerDown={input.onPointerDown}
        title={input.title}
        className={cn(
          "flex h-9 w-full min-w-0 cursor-pointer items-center gap-2 rounded-lg px-2 text-left text-sm outline-none hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset pointer-coarse:h-11",
          input.urgent && "bg-warning/10",
        )}
      >
        {input.captain ? (
          <PixelAvatar look={input.captain.look} className="size-5 shrink-0" />
        ) : (
          <span aria-hidden className="flex size-5 shrink-0 items-center justify-center">
            <span
              className={cn(
                "size-1.5 rounded-full",
                input.urgent ? "bg-warning" : "bg-sidebar-muted-foreground",
              )}
            />
          </span>
        )}
        <span className="min-w-0 flex-1 truncate" dir="auto">
          {input.title}
        </span>
        <span className={TIME}>{input.time}</span>
      </button>
    </li>
  );
  const work = (key: WorkColumn) => ({ thread, captain }: WorkItem) =>
    row({
      key: threadKeyOf(thread),
      captain,
      title: thread.title,
      urgent: key === "attention",
      time: <RelativeTimeLabel timestamp={activityOf(thread)} />,
      onClick: () => open(thread),
      // Only beside the sidebar, where a captain can take it. A captain can't join a crew.
      onPointerDown:
        wide || !hasRoom() || board.captains.some(({ key }) => key === threadKeyOf(thread))
          ? undefined
          : (event) =>
              startSidebarDrag(event.nativeEvent, {
                item: () => ({ kind: "threads", threads: [thread] }),
                keys: () => [threadKeyOf(thread)],
              }),
    });
  const run = (entry: (typeof planned)[number]) => {
    const thread = postsToThread(entry.task)
      ? threads.find(
          (t) => t.environmentId === entry.environmentId && t.id === entry.task.threadId,
        )
      : undefined;
    return row({
      key: entry.task.id,
      captain: board.captains.find((captain) => routinesOf([entry], captain.thread).length > 0) ?? null,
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
    });
  };

  return (
    <aside
      data-work-panel={wide ? "wide" : "side"}
      aria-label="Work"
      className={cn(
        "flex flex-col bg-sidebar text-sidebar-foreground",
        // Above the window's own buttons, which sit at z-50.
        "fixed inset-0 z-[60]",
        !wide &&
          "min-[1360px]:static min-[1360px]:z-auto min-[1360px]:h-full min-[1360px]:w-76 min-[1360px]:shrink-0 min-[1360px]:border-sidebar-border min-[1360px]:border-l",
      )}
    >
      <header className="mt-[var(--workspace-controls-top)] flex h-[var(--workspace-topbar-height)] shrink-0 items-center gap-1 ps-4 pe-[calc(var(--workspace-controls-right)-0.25rem)] [-webkit-app-region:no-drag]">
        <h2 className="flex-1 font-medium text-sm">Work</h2>
        <button
          type="button"
          aria-label={wide ? "Back to the list" : "See the whole team"}
          title={wide ? "Back to the list" : "See the whole team"}
          onClick={() => setMode(wide ? "side" : "wide")}
          className={cn(ICON_BUTTON, "max-md:hidden")}
        >
          {wide ? <Minimize2Icon className="size-4" /> : <Maximize2Icon className="size-4" />}
        </button>
        <button
          type="button"
          aria-label="Close"
          title="Close"
          onClick={() => setMode("closed")}
          className={ICON_BUTTON}
        >
          <XIcon className="size-4" />
        </button>
      </header>
      <div className={cn("min-h-0 flex-1 overflow-auto pb-4", wide ? "px-4" : "px-2")}>
        {wide ? <WorkTree board={board} open={open} /> : null}
        <div className={wide ? "mx-auto grid max-w-3xl grid-cols-2 gap-4 pt-8" : ""}>
          {COLUMNS.filter(({ key }) => !wide || key === "planned" || key === "done").map(
            ({ key, label, max }) => {
              const rows = key === "planned" ? planned.map(run) : board[key].map(work(key));
              if (rows.length === 0) return null;
              const all = more.includes(key);
              return (
                <section key={key} data-work-column={key} aria-label={label} className="pb-4">
                  <h3
                    className={cn(
                      "flex h-8 items-center gap-2 px-2 font-medium",
                      key === "attention"
                        ? "text-sm text-warning"
                        : "text-sidebar-muted-foreground text-xs",
                    )}
                  >
                    {label}
                    <span className="tabular-nums">{rows.length}</span>
                  </h3>
                  <ul>
                    {all ? rows : rows.slice(0, max)}
                    {rows.length > max ? (
                      <li>
                        <button
                          type="button"
                          aria-expanded={all}
                          onClick={() =>
                            setMore(all ? more.filter((name) => name !== key) : [...more, key])
                          }
                          className="h-8 cursor-pointer rounded-md px-2 text-sidebar-muted-foreground text-xs outline-none hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {all ? "Show less" : max === 0 ? "Show" : `${rows.length - max} more`}
                        </button>
                      </li>
                    ) : null}
                  </ul>
                </section>
              );
            },
          )}
        </div>
      </div>
    </aside>
  );
}
