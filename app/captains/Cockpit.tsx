import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  MouseSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { arrayMove, rectSortingStrategy, SortableContext, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentConnectionPhase } from "@t3tools/client-runtime/connection";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import {
  AuthPreviewOperateScope,
  type EnvironmentId,
  type HostPressureLevel,
  type ScopedThreadRef,
} from "@t3tools/contracts";
import {
  collectLimitAccounts,
  collectLimitPools,
  displayLimitWindows,
} from "@t3tools/shared/usageLimits";
import { formatResetsIn } from "@t3tools/shared/usageLimitsCopy";
import * as Effect from "effect/Effect";
import { AtomRegistry } from "effect/reactivity";
import * as Schema from "effect/Schema";
import { type Msg, msg, T, useGT, useMessages } from "gt-react";
import { EllipsisIcon, SlidersHorizontalIcon, WorkflowIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { usePreviewAvailable } from "../../browser/previewRuntime";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { formatBytes } from "../../lib/formatBytes";
import { cn } from "~/lib/utils";
import { useDiscoveredPortsState } from "../../portDiscoveryState";
import { applyPreviewServerSnapshot } from "../../previewStateStore";
import { useRightPanelStore } from "../../rightPanelStore";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { useEnvironments } from "../../state/environments";
import { environmentHostPressureAtom, environmentPresentations } from "../../state/presentation";
import { previewEnvironment } from "../../state/preview";
import { serverEnvironment } from "../../state/server";
import { useEnvironmentScope } from "../../state/session";
import { useAtomCommand } from "../../state/use-atom-command";
import { percentOf, summarizeHostStorage } from "../chat/ThreadDetailsMachineLoad.logic";
import { nextPoolReset } from "../chat/ThreadDetailsUsage.logic";
import { openDiscoveredPort } from "../preview/openDiscoveredPort";
import { providerClients } from "../settings/providerDriverMeta";
import { Button } from "../ui/button";
import { Menu, MenuCheckboxItem, MenuItem, MenuPopup, MenuTrigger } from "../ui/menu";
import { stackedThreadToast, toastManager } from "../ui/toast";
import { useArrived } from "./arrived";
import { useLatest } from "./CaptainCard";
import { threadKeyOf, type WorkItem } from "./captains.logic";
import { CardEditor } from "./CardEditor";
import { CrewLines, type Flow, Silent, useFamilies, useFlows } from "./Crew";
import { type CrewTask, familyKeyOf, fitCrews, pagesOf, tabOn, tasksOf } from "./crew.logic";
import { HorizonStage, TEAM_HEIGHT } from "./HorizonTeam";
import {
  projectName,
  RowIcon,
  showView,
  useWorkRows,
  type Work,
  type WorkRow,
} from "./WorkPanel";

type Tone = "error" | "warning" | null;

/** What the page can show, in the order it starts with. */
const PARTS = {
  limits: msg("Limits left"),
  waiting: msg("Waiting for you"),
  working: msg("Working now"),
  moons: msg("Moons"),
  coming: msg("Coming up"),
  machine: msg("Room on your machine"),
} as const;
type PartKey = keyof typeof PARTS;
const PART_KEYS = Object.keys(PARTS) as PartKey[];
const isPart = (key: string): key is PartKey => key in PARTS;

/** The parts that list work, and what each says while it has none. */
const LISTS = {
  waiting: msg("Nothing needs you. Take a break."),
  working: msg("Nothing is running. Ask for something below."),
  coming: msg("Cards you add and work that runs on a schedule show up here."),
} as const;
type ListKey = keyof typeof LISTS;
const isList = (key: PartKey): key is ListKey => key in LISTS;

const Shown = Schema.Array(Schema.String);

/** Three lists fit side by side from here. */
const WIDE = 720;
const TITLE_HEIGHT = 28;
/** Each row loads its thread to show the last words. */
const MOST_ROWS = 6;
const MOST_ROWS_STACKED = 4;
const SPACE_STACKED = 432;

/** What is left, what waits, what runs and what comes next, above the team. The user picks. */
export function Cockpit({ work }: { readonly work: Work }) {
  const gt = useGT();
  const [saved, setSaved] = useLocalStorage<ReadonlyArray<string>, ReadonlyArray<string>>(
    "t3code:captains:cockpit:v1",
    PART_KEYS,
    Shown,
  );
  const [suggestion, setSuggestion] = useState({ text: "", number: 0 });
  const arrived = useArrived();
  const shown = saved.filter(isPart);
  const team = shown.includes("moons");
  const show = (key: PartKey, on: boolean) =>
    setSaved(on ? [...shown, key] : shown.filter((one) => one !== key));

  return (
    <HorizonStage work={work} team={team}>
      {(shape) => {
        const wide = shape.width >= WIDE;
        return (
          <>
            <div
              data-quiet-list
              className={cn(
                "absolute inset-x-0 top-0 flex flex-col px-4 md:px-6",
                !wide &&
                  "overflow-y-auto overscroll-contain pb-6 [mask-image:linear-gradient(to_bottom,black_calc(100%-1.5rem),transparent)]",
              )}
              style={{ height: shape.top - (team ? TEAM_HEIGHT : 16) }}
            >
              <Status work={work} wide={wide} shown={shown} show={show} />
              <Lists
                work={work}
                wide={wide}
                keys={shown.filter(isList)}
                move={(from, to) =>
                  setSaved(arrayMove(shown, shown.indexOf(from), shown.indexOf(to)))
                }
                hide={(key) => show(key, false)}
              />
            </div>
            {team && arrived && work.board.captains.length === 0 ? (
              <div
                className="absolute inset-x-4 flex flex-col items-center gap-3 text-center text-sm"
                style={{ bottom: shape.height - shape.top + 20 }}
              >
                <p data-quiet className="text-balance text-muted-foreground">
                  <T>A moon is an agent you keep. Make one with the + in the sidebar.</T>
                </p>
                {work.projects.length === 0 ? null : (
                  <Button
                    size="compact"
                    onClick={() =>
                      setSuggestion(({ number }) => ({
                        text: gt`Set up Dot Moon for me. Read ${{ url: SKILL }} and do “Set it all up”.`,
                        number: number + 1,
                      }))
                    }
                  >
                    <T>Set it all up for me</T>
                  </Button>
                )}
              </div>
            ) : null}
            <div className="absolute bottom-4 left-1/2 w-[min(40rem,100%-2rem)] -translate-x-1/2 md:bottom-6">
              <CardEditor key={suggestion.number} work={work} text={suggestion.text} />
            </div>
          </>
        );
      }}
    </HorizonStage>
  );
}

const SKILL = "https://raw.githubusercontent.com/404-nan/t3-dot-moon/main/skills/dot-moon/SKILL.md";

/** One line of numbers on top, and the menu that picks what the page shows. */
function Status(props: {
  readonly work: Work;
  readonly wide: boolean;
  readonly shown: ReadonlyArray<PartKey>;
  readonly show: (key: PartKey, on: boolean) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  return (
    <div
      className={cn(
        "relative grid min-h-14 shrink-0 gap-x-8 py-2",
        // Whoever stands beside the menu keeps away from it. More rows stand closer together.
        props.wide
          ? "grid-cols-3 [&>section:nth-child(3)]:pe-10 [&>section:nth-child(n+4)]:min-h-8 [&>section:nth-child(n+4)]:pt-1.5"
          : "[&>section:first-child]:pe-10 [&>section]:min-h-0 [&>section]:py-1.5",
      )}
    >
      {props.shown.map((key) =>
        key === "limits" ? (
          <Limits key={key} now={props.work.now} />
        ) : key === "machine" ? (
          <Machines key={key} />
        ) : null,
      )}
      <Pages work={props.work} />
      <Menu>
        <MenuTrigger
          aria-label={gt`Choose what shows up here`}
          title={gt`Choose what shows up here`}
          render={
            <Button size="icon-sm" variant="ghost-muted" className="absolute -end-1.5 top-3" />
          }
        >
          <SlidersHorizontalIcon />
        </MenuTrigger>
        <MenuPopup align="end">
          {PART_KEYS.map((key) => (
            <MenuCheckboxItem
              key={key}
              variant="switch"
              checked={props.shown.includes(key)}
              onCheckedChange={(on) => props.show(key, on)}
            >
              {m(PARTS[key])}
            </MenuCheckboxItem>
          ))}
        </MenuPopup>
      </Menu>
    </div>
  );
}

/** What the agents have running, like a site they build. It is gone while nothing runs. */
function Pages({ work }: { readonly work: Work }) {
  const gt = useGT();
  const { environments } = useEnvironments();
  const name = gt`Pages you can open`;
  return (
    <section
      aria-label={name}
      className="col-span-full hidden min-w-0 flex-wrap items-center gap-x-1 pe-10 has-[button]:flex"
    >
      <h2 data-quiet className="me-3 text-muted-foreground text-xs">
        {name}
      </h2>
      {/* On a line of their own, the icons line up with the words above them. */}
      <div className="-ms-2 flex min-w-0 flex-wrap gap-x-1">
        {environments.map(({ environmentId }) => (
          <PagesOn key={environmentId} work={work} environmentId={environmentId} />
        ))}
      </div>
    </section>
  );
}

const readTabs = ({ environmentId, threadId }: ScopedThreadRef) => {
  const tabs = previewEnvironment.list({ environmentId, input: { threadId } });
  appAtomRegistry.refresh(tabs);
  return Effect.runPromise(
    AtomRegistry.getResult(appAtomRegistry, tabs, { suspendOnWaiting: true }).pipe(
      Effect.map(({ sessions }) => sessions),
      Effect.timeout("5 seconds"),
      Effect.orElseSucceed(() => []),
    ),
  );
};

function PagesOn(props: { readonly work: Work; readonly environmentId: EnvironmentId }) {
  const { work, environmentId } = props;
  const gt = useGT();
  const m = useMessages();
  const rows = useWorkRows(work);
  const { servers } = useDiscoveredPortsState(environmentId);
  const openPreview = useAtomCommand(previewEnvironment.open, { reportFailure: false });
  const allowed = useEnvironmentScope(environmentId, AuthPreviewOperateScope);
  const available = usePreviewAvailable(environmentId);
  if (!allowed || !available) return null;
  return pagesOf(work.threads, environmentId, servers).map(({ thread, server }) => {
    const { group } = thread;
    const captain = work.board.captains.find((one) => group && one.thread.group?.id === group.id);
    const row = rows.ofThread({ thread, captain: captain ?? null });
    const open = async () => {
      row.onClick();
      const threadRef = scopeThreadRef(environmentId, thread.id);
      const tab = tabOn(await readTabs(threadRef), server.port);
      if (tab) {
        applyPreviewServerSnapshot(threadRef, tab);
        useRightPanelStore.getState().openBrowser(threadRef, tab.tabId);
        return;
      }
      const result = await openDiscoveredPort({ threadRef, port: server, openPreview });
      if (result._tag !== "Failure" || isAtomCommandInterrupted(result)) return;
      const error = squashAtomCommandFailure(result);
      toastManager.add(
        stackedThreadToast({
          type: "error",
          title: gt`Unable to open preview`,
          description: thrownErrorMessage(error, m) ?? String(error),
        }),
      );
    };
    return (
      <Button
        key={`${server.pid}:${server.port}`}
        data-quiet
        size="xs"
        variant="ghost"
        className="min-w-0 max-w-64"
        onClick={() => void open()}
      >
        <RowIcon row={row} className="size-4" />
        <span className="truncate">{row.title}</span>
        <span className="shrink-0 text-muted-foreground tabular-nums">:{server.port}</span>
      </Button>
    );
  });
}

/** Somebody's numbers: a provider's limits, or the room on a machine. */
function Group(props: {
  readonly name: string;
  /** Says that the numbers are what is left, where the name does not. */
  readonly word?: string | false;
  /** Takes the room of two, so whoever comes next does not wait below its last line. */
  readonly tall?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <section
      aria-label={props.name}
      className={cn(
        "flex min-h-10 min-w-0 flex-wrap content-start items-baseline gap-x-4 gap-y-0.5 pt-2.5",
        props.tall && "row-span-2",
      )}
    >
      <h2 data-quiet className="flex min-w-0 items-baseline gap-1.5">
        <span className="truncate font-medium text-sm">{props.name}</span>
        {props.word ? (
          <span className="shrink-0 text-muted-foreground text-xs">{props.word}</span>
        ) : null}
      </h2>
      {props.children}
    </section>
  );
}

/** One number. It takes on color, and says when it gets better, only when it runs low. */
function Share(props: {
  readonly left: number;
  readonly tone: Tone;
  readonly label: string;
  readonly note: string | null;
  /** The note in full, when `note` is a short form of it. */
  readonly full?: string | null;
}) {
  return (
    <p
      data-quiet
      title={props.full ?? props.note ?? undefined}
      className="flex items-baseline gap-1.5 whitespace-nowrap"
    >
      <span
        className={cn(
          "font-medium text-sm tabular-nums",
          props.tone === "error" && "text-destructive",
          props.tone === "warning" && "text-warning",
        )}
      >
        {Math.round(props.left)}%
      </span>
      <span className="text-muted-foreground text-xs">
        {props.label}
        {props.tone && props.note ? ` · ${props.note}` : null}
      </span>
    </p>
  );
}

/** Servers send these names in English, some of them behind the name of a group of models. */
const WINDOWS: Readonly<Record<string, string | Msg>> = {
  session: msg({ context: "usage limit window" })`Session`,
  weekly: msg({ context: "usage limit window" })`Weekly`,
  monthly: msg({ context: "usage limit window" })`Monthly`,
};

function Limits({ now }: { readonly now: number }) {
  const gt = useGT();
  const m = useMessages();
  const presentations = useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
  return collectLimitPools(collectLimitAccounts(presentations), now).map((pool) => {
    const windows = displayLimitWindows(pool);
    return (
      <Group
        key={pool.driver}
        name={providerClients.get(pool.driver)?.label ?? String(pool.driver)}
        word={gt({ context: "after the name of an AI provider, before what is left" })`limits left`}
        tall={windows.length > 3}
      >
        {windows.map((window) => {
          const left = window.remainingPercent;
          const next = nextPoolReset(window, now);
          return (
            <Share
              key={window.id}
              left={left}
              tone={left <= 10 ? "error" : left <= 20 ? "warning" : null}
              label={window.label.replace(/\w+$/u, (word) => m(WINDOWS[word.toLowerCase()] ?? word))}
              note={next && formatResetsIn(next.member.window, now, m, "refill")}
              full={next && formatResetsIn(next.member.window, now, m)}
            />
          );
        })}
      </Group>
    );
  });
}

function Machines() {
  const { environments } = useEnvironments();
  // A machine that is turned off in the settings stays "available".
  const wanted = environments.filter(({ connection }) => connection.phase !== "available");
  return wanted.map(({ environmentId, label, connection }) => (
    <Machine
      key={environmentId}
      environmentId={environmentId}
      name={label}
      phase={connection.phase}
      alone={wanted.length === 1}
    />
  ));
}

const toneOf = (level: HostPressureLevel | undefined): Tone =>
  level === "severe" ? "error" : level === "elevated" ? "warning" : null;

function Machine(props: {
  readonly environmentId: EnvironmentId;
  readonly name: string;
  readonly phase: EnvironmentConnectionPhase;
  /** Nobody has to tell a machine from itself, so its name stays away. */
  readonly alone: boolean;
}) {
  const { environmentId, name, phase, alone } = props;
  const gt = useGT();
  const result = useAtomValue(serverEnvironment.liveHostResources({ environmentId, input: {} }));
  const pressure = useAtomValue(environmentHostPressureAtom, (all) => all.get(environmentId));
  const connected = phase === "connected";
  // The query keeps its last answer while the machine is away, and briefly after it is back.
  const sample = result._tag === "Success" ? result.value : null;
  const [stale, setStale] = useState<typeof sample>(null);
  if (!connected && sample !== null && sample !== stale) setStale(sample);
  const load = connected && sample !== stale ? sample : null;
  const storage = load && summarizeHostStorage(load);
  if (connected ? result._tag === "Failure" : phase !== "connecting")
    return (
      <Group name={name}>
        <p data-quiet className="text-muted-foreground text-xs">
          <T>Not connected right now.</T>
        </p>
      </Group>
    );
  return (
    <Group
      name={alone ? gt({ context: "title, before the free CPU, memory and disk" })`Free` : name}
      word={
        !alone && gt({ context: "after the name of a computer, about its CPU and memory" })`free`
      }
    >
      {load === null ? null : (
        <>
          {load.cpuUtilization === null ? null : (
            <Share
              left={100 - percentOf(load.cpuUtilization)}
              tone={toneOf(pressure?.cpu)}
              label={gt({ context: "machine load row label" })`CPU`}
              note={gt`${{ count: load.cpuCount }} cores`}
            />
          )}
          <Share
            left={percentOf(load.availableMemoryBytes / load.totalMemoryBytes)}
            tone={toneOf(pressure?.memory)}
            label={gt({ context: "machine load row label" })`Memory`}
            note={gt`${{ size: formatBytes(load.availableMemoryBytes) }} free`}
          />
          {storage === null ? null : (
            <Share
              left={100 - storage.primary.usedPercent}
              tone={toneOf(pressure?.disk)}
              label={gt({ context: "machine load row label" })`Disk`}
              note={gt`${{ size: formatBytes(storage.primary.freeBytes) }} free`}
            />
          )}
        </>
      )}
    </Group>
  );
}

type Row = WorkRow & {
  readonly line: ReactNode;
  readonly icon?: ReactNode;
  /** Its goal, and the agents that work under it. */
  readonly tasks?: ReadonlyArray<CrewTask>;
  /** How many of them are done. Left out until all of those are known. */
  readonly done?: number | undefined;
};

/** What waits, what runs and what comes next. They show as many rows as there is room for. */
function Lists(props: {
  readonly work: Work;
  readonly wide: boolean;
  readonly keys: ReadonlyArray<ListKey>;
  readonly move: (from: ListKey, to: ListKey) => void;
  readonly hide: (key: ListKey) => void;
}) {
  const { work, wide, keys, move } = props;
  const { board, crews } = work;
  const { ofThread, ofRun, ofCard } = useWorkRows(work);
  const flows = useFlows(work);
  const box = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setHeight(entry!.contentRect.height));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);
  // A finger scrolls the page instead. The menu on each list moves it as well.
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 4 } }));

  const families = useFamilies(
    [...crews.values()].flatMap(({ tasks }) => tasks.map(({ thread }) => thread)),
  );
  const row = (item: WorkItem, working = false): Row => {
    const own = ofThread(item);
    const silent = work.silent.get(own.key);
    return {
      ...own,
      line: silent ? (
        <Silent since={silent} now={work.now} />
      ) : (
        <LastLine thread={item.thread} row={own} working={working} />
      ),
      tasks: tasksOf(item.thread, crews),
      done: families.has(familyKeyOf(item.thread))
        ? crews.get(threadKeyOf(item.thread))?.done
        : undefined,
    };
  };
  const flow = (run: Flow): Row => ({
    ...run,
    captain: null,
    project: undefined,
    icon: <WorkflowIcon aria-hidden className="size-4 opacity-70" />,
  });

  const rows: Readonly<Record<ListKey, ReadonlyArray<Row>>> = {
    waiting: [
      ...board.attention.map((item) => row(item)),
      ...flows.filter(({ urgent }) => urgent).map(flow),
      ...board.unread.map((item) => row(item)),
    ],
    working: [
      ...board.working.map((item) => row(item, true)),
      ...flows.filter(({ urgent }) => !urgent).map(flow),
    ],
    coming: [...work.cards.map(ofCard), ...work.planned.map(ofRun)].map((one) => ({
      ...one,
      line: whoseOf(one),
    })),
  };

  return (
    <div
      ref={box}
      className={cn("pt-4", wide ? "grid min-h-0 flex-1 grid-cols-3 gap-x-8" : "space-y-5")}
    >
      {height === null ? null : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={({ active, over }: DragEndEvent) => {
            if (over && over.id !== active.id) move(active.id as ListKey, over.id as ListKey);
          }}
        >
          <SortableContext items={[...keys]} strategy={rectSortingStrategy}>
            {keys.map((key, index) => (
              <List
                key={key}
                id={key}
                rows={rows[key]}
                // Without the title, and the line for the button that shows the rest.
                space={wide ? height - 2 * TITLE_HEIGHT : SPACE_STACKED}
                most={wide ? MOST_ROWS : MOST_ROWS_STACKED}
                scrolls={wide}
                work={work}
                menu={
                  <>
                    <MenuItem disabled={index === 0} onClick={() => move(key, keys[index - 1]!)}>
                      <T>Move earlier</T>
                    </MenuItem>
                    <MenuItem
                      disabled={index === keys.length - 1}
                      onClick={() => move(key, keys[index + 1]!)}
                    >
                      <T>Move later</T>
                    </MenuItem>
                    <MenuItem onClick={() => props.hide(key)}>
                      <T>Hide</T>
                    </MenuItem>
                  </>
                }
              />
            ))}
          </SortableContext>
        </DndContext>
      )}
    </div>
  );
}

function List(props: {
  readonly id: ListKey;
  readonly rows: ReadonlyArray<Row>;
  readonly space: number;
  readonly most: number;
  /** Its rows scroll once a crew is open. When stacked, the page scrolls instead. */
  readonly scrolls: boolean;
  readonly work: Work;
  readonly menu: ReactNode;
}) {
  const { id, rows, space } = props;
  const [opened, setOpened] = useState<string | null>(null);
  const fit = fitCrews(
    rows.map(({ tasks }) => tasks?.length ?? 0),
    space,
    props.most,
  );
  const max = fit.length;
  const gt = useGT();
  const m = useMessages();
  const arrived = useArrived();
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const title = m(PARTS[id]);
  return (
    <section
      ref={setNodeRef}
      aria-label={title}
      data-cockpit-tile={id}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("group/list min-w-0", isDragging && "z-10 opacity-70")}
    >
      <header className="flex h-7 items-center gap-1 pb-1">
        <h2
          {...listeners}
          data-quiet
          className={cn(
            "min-w-0 flex-1 cursor-grab select-none truncate font-medium text-sm active:cursor-grabbing",
            id === "waiting" && rows.length > 0 && "text-warning",
          )}
        >
          {title}
          {rows.length === 0 ? null : (
            <span className="ms-2 tabular-nums opacity-60">{rows.length}</span>
          )}
        </h2>
        <Menu>
          <MenuTrigger
            aria-label={gt`Move or hide ${{ tile: title }}`}
            render={
              <Button
                data-quiet
                size="icon-xs"
                variant="ghost-muted"
                className="opacity-0 focus-visible:opacity-100 group-hover/list:opacity-100 aria-expanded:opacity-100 pointer-coarse:opacity-100"
              />
            }
          >
            <EllipsisIcon />
          </MenuTrigger>
          <MenuPopup align="end">{props.menu}</MenuPopup>
        </Menu>
      </header>
      {rows.length === 0 ? (
        <p
          data-quiet
          className={cn("text-pretty pt-1 text-muted-foreground text-sm", !arrived && "invisible")}
        >
          {m(LISTS[id])}
        </p>
      ) : (
        <ul
          className="-mx-2 overflow-y-auto overscroll-contain"
          style={{ maxHeight: props.scrolls && opened ? space + TITLE_HEIGHT : undefined }}
        >
          {rows.slice(0, max).map((row, index) => (
            <WorkLine key={row.key} row={row}>
              {row.tasks?.length ? (
                <CrewLines
                  tasks={row.tasks}
                  lines={fit[index]!}
                  opened={opened === row.key}
                  onToggle={() => setOpened(opened === row.key ? null : row.key)}
                  open={props.work.open}
                  now={props.work.now}
                />
              ) : null}
            </WorkLine>
          ))}
          {rows.length <= max ? null : (
            <li>
              <button
                type="button"
                data-quiet
                onClick={() => showView("board")}
                className="ms-9 h-7 cursor-pointer rounded-md px-2 text-muted-foreground text-xs outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                {gt`${{ count: rows.length - max }} more`}
              </button>
            </li>
          )}
        </ul>
      )}
    </section>
  );
}

function WorkLine({ row, children }: { readonly row: Row; readonly children: ReactNode }) {
  const gt = useGT();
  const { done } = row;
  const all = (done ?? 0) + (row.tasks ?? []).filter(({ kind }) => kind === "agent").length;
  return (
    <li data-work-row={row.key}>
      <button
        type="button"
        onClick={row.onClick}
        onPointerDown={row.onPointerDown}
        title={row.title}
        className="flex h-13 w-full min-w-0 cursor-pointer items-center gap-3 rounded-lg px-2 text-start outline-none hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        {row.icon ? (
          <span className="flex size-6 shrink-0 items-center justify-center">{row.icon}</span>
        ) : (
          <RowIcon row={row} className="size-6" />
        )}
        <span data-quiet className="min-w-0 flex-1">
          <span className="flex items-baseline gap-3">
            <span className="min-w-0 flex-1 truncate text-sm" dir="auto">
              {row.title}
            </span>
            {done === undefined || all < 2 ? null : (
              <span
                title={gt`${{ done }} of ${{ all }} agents are done`}
                className="shrink-0 text-muted-foreground text-xs tabular-nums"
              >
                {done}/{all}
              </span>
            )}
            <span className="shrink-0 text-muted-foreground text-xs tabular-nums">
              {row.time}
            </span>
          </span>
          <span
            className="block min-h-4 truncate text-muted-foreground text-xs leading-4"
            dir="auto"
          >
            {row.line}
          </span>
        </span>
      </button>
      {children}
    </li>
  );
}

const whoseOf = ({ captain, project }: WorkRow) => captain?.thread.title ?? projectName(project);

/** What a thread does now, or what it said last. When it said nothing yet: whose it is. */
function LastLine(props: {
  readonly thread: WorkItem["thread"];
  readonly row: WorkRow;
  readonly working?: boolean;
}) {
  const { captain, key } = props.row;
  const { loaded, words, doing } = useLatest(props.thread);
  const whose = captain?.key === key ? captain.role : whoseOf(props.row);
  return (props.working ? doing : null) ?? words ?? (loaded ? whose : null);
}
