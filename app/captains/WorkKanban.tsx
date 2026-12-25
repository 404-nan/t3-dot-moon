import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { useNavigate } from "@tanstack/react-router";
import { type Msg, msg, T, useGT, useMessages } from "gt-react";
import { EllipsisIcon, PlusIcon } from "lucide-react";
import { type MouseEvent, type ReactNode, useLayoutEffect, useRef, useState } from "react";

import { contextMenuSourceOf } from "../../contextMenuSource";
import { useMarkThreadVisited, useThreadActions } from "../../hooks/useThreadActions";
import { cn } from "~/lib/utils";
import { readLocalApi } from "../../localApi";
import { RelativeTimeLabel } from "../sidebar/SidebarThreadRow";
import { Button } from "../ui/button";
import { PresenceBadge, useLatest } from "./CaptainCard";
import {
  activityOf,
  BOARD_COLUMNS,
  type BoardColumn,
  type BoardMove,
  boardMove,
  boardPlace,
  canBeUnread,
  threadKeyOf,
  type WorkColumn,
  type WorkItem,
} from "./captains.logic";
import { CardEditor, destinationOf } from "./CardEditor";
import { type Flow, Silent, useFlows } from "./Crew";
import { tasksOf } from "./crew.logic";
import { MoonPhase } from "./MoonPhase";
import { PixelAvatar } from "./PixelAvatar";
import type { Routine } from "./routines";
import { type Held, startSidebarDrag, useBoardHandler, useSidebarDrag } from "./sidebarDrag";
import { useCaptainActions } from "./useCaptainActions";
import { FlowCard, WorkCard } from "./WorkCard";
import { captainOf, projectName, type Work, WorkLists } from "./WorkPanel";

/**
 * One thing on the board. A place of null is what nobody moves: a captain's own thread, a thread
 * that stands where its agents put it, and a workflow run.
 */
type Entry =
  | { readonly key: string; readonly place: "card"; readonly routine: Routine }
  | { readonly key: string; readonly place: WorkColumn | null; readonly item: WorkItem }
  | { readonly key: string; readonly place: null; readonly flow: Flow };

const COLUMNS: Record<BoardColumn, { readonly label: string; readonly empty: string }> = {
  next: { label: msg("Up next"), empty: "" },
  working: { label: msg("Working"), empty: msg("Drop a card here to start it.") },
  yours: { label: msg("Your turn"), empty: msg("Questions and new replies show up here.") },
  paused: { label: msg("Paused"), empty: msg("Drop running work here to stop it.") },
  done: { label: msg("Done"), empty: msg("Drop work here once you are happy with it.") },
};

const DOES: Record<BoardMove, string | Msg> = {
  run: msg("Start"),
  continue: msg("Continue"),
  stop: msg("Stop"),
  settle: msg("Mark as done"),
  reopen: msg({ context: "action, a finished thread is open work again" })`Reopen`,
  read: msg("Mark as read"),
  unread: msg("Mark as unread"),
};

const DONE_AT_ONCE = 30;
/** Each of these loads its thread to show the last words. */
const MAX_WITH_WORDS = 8;
/** Until the machine's own word on a move arrives, the board shows where the user put it. */
const HOLD_MS = 1500;

/** All work by where it stands. A move carries out what the column means. */
export function WorkKanban({ work }: { readonly work: Work }) {
  const { board, cards, projects, crews } = work;
  const flows = useFlows(work);
  const gt = useGT();
  const m = useMessages();
  const navigate = useNavigate();
  const actions = useCaptainActions();
  const { settleThread, unsettleThread, markThreadUnread } = useThreadActions();
  const markVisited = useMarkThreadVisited();
  const [moved, setMoved] = useState<Readonly<Record<string, BoardColumn>>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [doneShown, setDoneShown] = useState(DONE_AT_ONCE);
  const [inView, setInView] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  // A phone shows one column at a time, so it opens on the one that needs the user.
  useLayoutEffect(() => {
    if (!window.matchMedia("(max-width: 767px)").matches) return;
    scroller.current?.children[BOARD_COLUMNS.indexOf("yours")]?.scrollIntoView({
      block: "nearest",
      inline: "center",
    });
  }, []);
  const held = useSidebarDrag((state) => state.item);
  const over = useSidebarDrag((state) =>
    state.target?.kind === "column" ? state.target.key : null,
  );

  const entry = (item: WorkItem): Entry => {
    const key = threadKeyOf(item.thread);
    return { key, place: item.led ? null : boardPlace(board, key), item };
  };
  const runs = (urgent: boolean) =>
    flows
      .filter((flow) => flow.urgent === urgent)
      .map((flow): Entry => ({ key: flow.key, place: null, flow }));
  const urgentRuns = runs(true);
  const warn = board.attention.length + urgentRuns.length > 0;
  const home: Record<BoardColumn, ReadonlyArray<Entry>> = {
    next: cards.map((routine) => ({ key: routine.task.id, place: "card", routine })),
    working: [...board.working.map(entry), ...runs(false)],
    yours: [...board.attention.map(entry), ...urgentRuns, ...board.unread.map(entry)],
    paused: board.stopped.map(entry),
    done: board.done.map(entry),
  };
  const all = BOARD_COLUMNS.flatMap((column) => home[column]);
  const inColumn = (column: BoardColumn) => [
    ...all.filter((one) => moved[one.key] === column && !home[column].includes(one)),
    ...home[column].filter((one) => (moved[one.key] ?? column) === column),
  ];

  const moveOf = (one: Entry, column: BoardColumn) => {
    const move = one.place === null ? null : boardMove(one.place, column);
    return move === "unread" && "item" in one && !canBeUnread(one.item) ? null : move;
  };

  const carryOut = async (one: Entry, move: BoardMove): Promise<boolean> => {
    if ("routine" in one) return actions.startCard(one.routine);
    if ("flow" in one) return false;
    const { thread } = one.item;
    const ref = scopeThreadRef(thread.environmentId, thread.id);
    if (move === "continue") return actions.resume(thread);
    if (move === "stop") return actions.stop(thread);
    if (move === "settle")
      return actions.landed(msg("Could not mark it as done"), await settleThread(ref));
    if (move === "reopen")
      return actions.landed(msg("Could not reopen it"), await unsettleThread(ref));
    if (move === "read") markVisited(ref, new Date().toISOString());
    else markThreadUnread(ref);
    return true;
  };

  const move = async (one: Entry, column: BoardColumn) => {
    const what = moveOf(one, column);
    if (what === null) return;
    setMoved((now) => ({ ...now, [one.key]: column }));
    const release = () => setMoved(({ [one.key]: _, ...rest }) => rest);
    if (await carryOut(one, what)) setTimeout(release, HOLD_MS);
    else release();
  };

  const heldEntries = (item: Held): ReadonlyArray<Entry> => {
    const keys =
      item.kind === "card"
        ? [item.routine.task.id as string]
        : item.kind === "threads"
          ? item.threads.map(threadKeyOf)
          : [];
    return all.filter((one) => keys.includes(one.key));
  };
  const describe = (item: Held, column: BoardColumn): string | null => {
    const what = heldEntries(item).map((one) => moveOf(one, column));
    return what[0] && what.every((one) => one === what[0]) ? m(DOES[what[0]]) : null;
  };
  useBoardHandler({
    describe,
    drop: (item, column) => {
      for (const one of heldEntries(item)) void move(one, column);
    },
  });

  const edit = (routine: Routine) => {
    if (destinationOf(work, routine) !== null) return setEditing(routine.task.id);
    // It posts to a thread that is no captain's, which only the settings can show.
    void navigate({
      to: "/settings/scheduled-tasks",
      search: { environmentId: routine.environmentId, taskId: routine.task.id },
    });
  };

  const openMenu = async (event: MouseEvent, one: Exclude<Entry, { readonly flow: Flow }>) => {
    event.preventDefault();
    const box = event.currentTarget.getBoundingClientRect();
    const at =
      event.type === "contextmenu"
        ? { x: event.clientX, y: event.clientY }
        : { x: box.left, y: box.bottom + 4 };
    const moves = BOARD_COLUMNS.flatMap((column) => {
      const what = moveOf(one, column);
      return what === null ? [] : [{ id: column as string, label: m(DOES[what]) }];
    });
    const busyCaptain =
      "item" in one && one.place === null && !one.item.led && home.working.includes(one)
        ? [{ id: "stop", label: gt`Stop` }]
        : [];
    const picked = await readLocalApi()?.contextMenu.show<string>(
      "routine" in one
        ? [
            ...moves,
            { id: "edit", label: gt`Edit` },
            { id: "delete", label: gt`Delete`, separatorBefore: true },
          ]
        : [{ id: "open", label: gt`Open` }, ...moves, ...busyCaptain],
      at,
      contextMenuSourceOf(event),
    );
    if ("routine" in one) {
      if (picked === "edit") return edit(one.routine);
      if (picked === "delete") return void actions.deleteCard(one.routine);
    } else {
      if (picked === "open") return work.open(one.item.thread);
      if (picked === "stop") return void actions.stop(one.item.thread);
    }
    if (picked) void move(one, picked as BoardColumn);
  };

  const card = (column: BoardColumn) => (one: Entry, index: number) => {
    if ("flow" in one)
      return (
        <li key={one.key}>
          <FlowCard work={work} flow={one.flow} />
        </li>
      );
    if ("routine" in one && editing === one.key)
      return (
        <li key={one.key}>
          <CardEditor work={work} card={one.routine} onClose={() => setEditing(null)} />
        </li>
      );
    const routine = "routine" in one ? one.routine : null;
    const item = "item" in one ? one.item : null;
    const captain = routine ? captainOf(board.captains, routine) : (item?.captain ?? null);
    const asks = item !== null && board.attention.includes(item);
    const silent = item && work.silent.get(threadKeyOf(item.thread));
    const live = column === "working" || column === "yours";
    const where = routine
      ? { environmentId: routine.environmentId, projectId: routine.task.projectId }
      : item?.thread;
    const project = projects.find(
      ({ environmentId, id }) => environmentId === where?.environmentId && id === where.projectId,
    );
    return (
      <li
        key={one.key}
        data-thread-item={one.key}
        className="group/card relative"
        onContextMenu={(event) => void openMenu(event, one)}
        onPointerDown={(event) => {
          // A finger scrolls. The menu moves cards there.
          if (one.place === null || event.pointerType === "touch") return;
          startSidebarDrag(event.nativeEvent, {
            item: () =>
              routine
                ? { kind: "card", routine }
                : { kind: "threads", threads: item ? [item.thread] : [] },
            keys: () => [one.key],
          });
        }}
      >
        <WorkCard
          work={work}
          title={routine?.task.prompt ?? item?.thread.title}
          urgent={asks}
          tasks={item && live ? tasksOf(item.thread, crews) : []}
          onClick={() => (routine ? edit(routine) : item && work.open(item.thread))}
        >
          <span
            className={cn(
              "line-clamp-2 pe-6 text-sm",
              column === "done" || column === "paused"
                ? "text-sidebar-muted-foreground"
                : "font-medium",
            )}
            dir="auto"
          >
            {routine?.task.title ?? item?.thread.title}
          </span>
          {item && live && index < MAX_WITH_WORDS ? (
            <Words item={item} working={column === "working"} />
          ) : null}
          <span
            className={cn(
              "mt-2.5 flex h-6 items-center gap-2 text-sidebar-muted-foreground text-xs",
              routine && column === "next" && "pe-16",
            )}
          >
            {captain ? <PixelAvatar look={captain.look} className="size-5 shrink-0" /> : null}
            <span className={cn("min-w-0 flex-1 truncate", asks && "font-medium text-warning")}>
              {silent ? (
                <Silent since={silent} now={work.now} />
              ) : asks ? (
                gt`Needs your answer`
              ) : (
                ((captain?.key === one.key ? null : captain?.thread.title) ?? projectName(project))
              )}
            </span>
            {column === "working" ? <PresenceBadge presence="working" /> : null}
            {item ? (
              <span className="shrink-0 tabular-nums">
                <RelativeTimeLabel timestamp={activityOf(item.thread)} />
              </span>
            ) : null}
          </span>
        </WorkCard>
        <button
          type="button"
          aria-label={gt`Actions`}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => void openMenu(event, one)}
          className="absolute end-1.5 top-1.5 inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-sidebar-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:size-9"
        >
          <EllipsisIcon className="size-4" />
        </button>
        {routine && column === "next" ? (
          <Button
            size="compact"
            variant="outline"
            className="absolute end-3 bottom-3 h-6"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => void move(one, "working")}
          >
            <T>Start</T>
          </Button>
        ) : null}
      </li>
    );
  };

  const next = (
    <>
      {editing === "new" ? (
        <CardEditor work={work} onClose={() => setEditing(null)} />
      ) : (
        <button
          type="button"
          onClick={() => setEditing("new")}
          className="flex h-10 w-full shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-sidebar-border border-dashed px-3 text-sidebar-muted-foreground text-sm outline-none hover:border-foreground/40 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <PlusIcon className="size-4" />
          <T>Write down work</T>
        </button>
      )}
    </>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <nav
        aria-label={gt`Columns`}
        className="grid shrink-0 grid-cols-5 border-b px-2 py-1.5 md:hidden"
      >
        {BOARD_COLUMNS.map((column, index) => (
          <button
            key={column}
            type="button"
            aria-current={inView === index}
            onClick={() =>
              scroller.current?.children[index]?.scrollIntoView({
                behavior: "smooth",
                block: "nearest",
                inline: "center",
              })
            }
            className={cn(
              "flex h-11 min-w-0 flex-col items-center justify-center gap-1 rounded-lg text-sidebar-muted-foreground text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring",
              inView === index && "bg-accent text-foreground",
              column === "yours" && warn && "text-warning",
            )}
          >
            <span className="flex items-center gap-1.5 tabular-nums">
              <MoonPhase lit={index / 4} className="size-3" dots={6} />
              {inColumn(column).length}
            </span>
            <span className="max-w-full truncate leading-none">{m(COLUMNS[column].label)}</span>
          </button>
        ))}
      </nav>
      <div
        ref={scroller}
        data-captain-board
        onScroll={({ currentTarget: { scrollLeft, scrollWidth } }) =>
          setInView(Math.round((scrollLeft / scrollWidth) * BOARD_COLUMNS.length))
        }
        className="flex min-h-0 flex-1 snap-x snap-mandatory gap-3 overflow-x-auto px-4 pt-3 md:snap-none"
      >
        {BOARD_COLUMNS.map((column, index) => {
          const entries = inColumn(column);
          const shown = column === "done" ? entries.slice(0, doneShown) : entries;
          const does = held === null ? null : describe(held, column);
          const from = held !== null && heldEntries(held).some((one) => entries.includes(one));
          return (
            <Column
              key={column}
              column={column}
              lit={index / 4}
              label={m(COLUMNS[column].label)}
              count={entries.length}
              does={does}
              dim={held !== null && does === null && !from}
              over={over === column}
              warn={column === "yours" && warn}
            >
              {column === "next" ? next : null}
              {shown.length > 0 ? (
                <ul className="flex flex-col gap-2">{shown.map(card(column))}</ul>
              ) : COLUMNS[column].empty ? (
                <p className="px-1 text-sidebar-muted-foreground text-xs">
                  {m(COLUMNS[column].empty)}
                </p>
              ) : null}
              {entries.length > shown.length ? (
                <Button
                  size="compact"
                  variant="ghost"
                  className="self-start"
                  onClick={() => setDoneShown(doneShown + DONE_AT_ONCE)}
                >
                  <T>Show more</T>
                </Button>
              ) : null}
              {column === "next" ? (
                <div className="pt-2">
                  <WorkLists work={work} lists={["planned"]} />
                </div>
              ) : null}
            </Column>
          );
        })}
      </div>
    </div>
  );
}

function Column(props: {
  readonly column: BoardColumn;
  readonly lit: number;
  readonly label: string;
  readonly count: number;
  /** What a release here would do, while something is held that this column takes. */
  readonly does: string | null;
  readonly dim: boolean;
  readonly over: boolean;
  readonly warn: boolean;
  readonly children: ReactNode;
}) {
  return (
    <section
      data-drop-column={props.column}
      data-work-column={props.column}
      aria-label={props.label}
      className={cn(
        "flex min-h-0 w-[calc(100vw-2.5rem)] shrink-0 snap-center flex-col rounded-2xl border border-transparent transition-opacity md:w-auto md:min-w-52 md:max-w-96 md:flex-1 md:shrink",
        props.does !== null && "border-muted-foreground/50 border-dashed",
        props.over && props.does !== null && "border-foreground border-solid bg-accent",
        props.dim && "opacity-40",
      )}
    >
      <h2
        className={cn(
          "flex h-9 shrink-0 items-center gap-2 px-2 font-medium text-sm",
          props.warn && "text-warning",
        )}
      >
        <MoonPhase lit={props.lit} />
        <span className="min-w-0 truncate">{props.label}</span>
        <span
          className={cn(
            "truncate font-normal text-sidebar-muted-foreground tabular-nums",
            props.over && "text-foreground",
          )}
        >
          {props.does ?? props.count}
        </span>
      </h2>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-1 pt-1 pb-8">
        {props.children}
      </div>
    </section>
  );
}

/** What a thread does now, or said last. It loads the thread, and holds its line while it does. */
function Words({ item, working }: { readonly item: WorkItem; readonly working: boolean }) {
  const { words, doing } = useLatest(item.thread);
  return (
    <span
      className={cn(
        "mt-1.5 min-h-4 text-sidebar-muted-foreground text-xs",
        working ? "block truncate" : "line-clamp-3",
      )}
      dir="auto"
    >
      {(working && doing) || words}
    </span>
  );
}
