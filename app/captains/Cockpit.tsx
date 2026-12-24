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
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { EnvironmentId, HostPressureLevel } from "@t3tools/contracts";
import {
  collectLimitAccounts,
  collectLimitPools,
  displayLimitWindows,
} from "@t3tools/shared/usageLimits";
import { formatResetsIn } from "@t3tools/shared/usageLimitsCopy";
import * as Schema from "effect/Schema";
import { type Msg, msg, T, useGT, useMessages } from "gt-react";
import { EllipsisIcon, PlusIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

import { useLocalStorage } from "../../hooks/useLocalStorage";
import { formatBytes } from "../../lib/formatBytes";
import { cn } from "~/lib/utils";
import { useEnvironments } from "../../state/environments";
import { environmentHostPressureAtom, environmentPresentations } from "../../state/presentation";
import { serverEnvironment } from "../../state/server";
import { ProviderInstanceIcon } from "../chat/ProviderInstanceIcon";
import { percentOf, summarizeHostStorage } from "../chat/ThreadDetailsMachineLoad.logic";
import { nextPoolReset } from "../chat/ThreadDetailsUsage.logic";
import { providerClients } from "../settings/providerDriverMeta";
import { RelativeTimeLabel } from "../sidebar/SidebarThreadRow";
import { Button } from "../ui/button";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "../ui/menu";
import { useArrived } from "./arrived";
import { moodOf, nextRunLabel, PresenceBadge, useLatest } from "./CaptainCard";
import { useLastVisited } from "./CaptainSidebar";
import {
  activityOf,
  type Captain,
  type CaptainLook,
  threadKeyOf,
  threadPresence,
} from "./captains.logic";
import { CardEditor } from "./CardEditor";
import { MoonPhase } from "./MoonPhase";
import { type Mood, PixelAvatar } from "./PixelAvatar";
import { type useWork, WorkLists } from "./WorkPanel";
import { CARD } from "./WorkTree";

type Work = ReturnType<typeof useWork>;
type Tone = "error" | "warning" | null;

type TileProps = {
  readonly work: Work;
  /** Puts words in the field on top, for the user to send. */
  readonly suggest: (text: string) => void;
};
type TileContent = {
  readonly title: string;
  readonly Body: (props: TileProps) => ReactNode;
  readonly count?: (work: Work) => number;
};

const waitingCount = ({ board }: Work) => board.attention.length + board.unread.length;
const workingCount = ({ board }: Work) => board.working.length;

const TILES = {
  limits: { title: msg("Limits left"), Body: Limits },
  waiting: { title: msg("Waiting for you"), Body: Waiting, count: waitingCount },
  working: { title: msg("Working now"), Body: Working, count: workingCount },
  moons: { title: msg("Moons"), Body: Moons },
  coming: { title: msg("Coming up"), Body: Coming },
  machine: { title: msg("Room on your machine"), Body: Machines },
} as const;
type TileKey = keyof typeof TILES;
const TILE_KEYS = Object.keys(TILES) as TileKey[];
const isTile = (key: string): key is TileKey => key in TILES;

/** The tiles on show, in order. The rest wait below the grid. */
const Shown = Schema.Array(Schema.String);

/** Each of these loads its thread to show the last words. */
const MAX_WITH_WORDS = 8;

/** What is left, what waits, what runs and what comes next. The user picks the tiles. */
export function Cockpit({ work }: { readonly work: Work }) {
  const gt = useGT();
  const m = useMessages();
  const [saved, setSaved] = useLocalStorage<ReadonlyArray<string>, ReadonlyArray<string>>(
    "t3code:captains:cockpit:v1",
    TILE_KEYS,
    Shown,
  );
  const [suggestion, setSuggestion] = useState({ text: "", number: 0 });
  const suggest = (text: string) => setSuggestion(({ number }) => ({ text, number: number + 1 }));
  // A finger scrolls the page instead. The menu on each tile moves it as well.
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 4 } }));
  const shown = saved.filter(isTile);
  const rest = TILE_KEYS.filter((key) => !shown.includes(key));
  const move = (from: number, to: number) => setSaved(arrayMove(shown, from, to));
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (over && over.id !== active.id)
      move(shown.indexOf(active.id as TileKey), shown.indexOf(over.id as TileKey));
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-3 md:p-4">
      <div className="mx-auto flex max-w-[96rem] flex-col gap-3">
        <CardEditor key={suggestion.number} work={work} text={suggestion.text} />
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={shown} strategy={rectSortingStrategy}>
            {/* The top row grows to show all of its tiles. The one below takes the rest of the window. */}
            <div
              className={cn(
                "grid gap-3 [--row:minmax(clamp(21.5rem,calc((100dvh-10.25rem)/2),28.5rem),min-content)] md:auto-rows-(--row) md:grid-cols-2 md:*:max-h-120 xl:grid-cols-3",
                shown.length > 3 &&
                  "xl:min-h-[min(100dvh-9.5rem,58rem)] xl:grid-rows-[var(--row)_minmax(20rem,1fr)] xl:[&>:nth-child(n+4)]:contain-size",
              )}
            >
              {shown.map((key, index) => {
                const { title, Body, count }: TileContent = TILES[key];
                return (
                  <Tile
                    key={key}
                    id={key}
                    title={m(title)}
                    count={count?.(work) ?? 0}
                    menu={
                      <>
                        <MenuItem disabled={index === 0} onClick={() => move(index, index - 1)}>
                          <T>Move earlier</T>
                        </MenuItem>
                        <MenuItem
                          disabled={index === shown.length - 1}
                          onClick={() => move(index, index + 1)}
                        >
                          <T>Move later</T>
                        </MenuItem>
                        <MenuItem onClick={() => setSaved(shown.filter((one) => one !== key))}>
                          <T>Hide</T>
                        </MenuItem>
                      </>
                    }
                  >
                    <Body work={work} suggest={suggest} />
                  </Tile>
                );
              })}
            </div>
          </SortableContext>
        </DndContext>
        {rest.length === 0 ? null : (
          <ul aria-label={gt`Hidden tiles`} className="flex flex-wrap gap-2 pb-4">
            {rest.map((key) => (
              <li key={key}>
                <button
                  type="button"
                  onClick={() => setSaved([...shown, key])}
                  className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-border border-dashed px-3 text-muted-foreground text-sm outline-none hover:border-foreground/40 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <PlusIcon className="size-4" />
                  {m(TILES[key].title)}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Tile(props: {
  readonly id: TileKey;
  readonly title: string;
  readonly count: number;
  readonly menu: ReactNode;
  readonly children: ReactNode;
}) {
  const gt = useGT();
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: props.id,
  });
  return (
    <section
      ref={setNodeRef}
      aria-label={props.title}
      data-cockpit-tile={props.id}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        CARD,
        "relative flex min-h-0 min-w-0 flex-col border-sidebar-border",
        isDragging && "z-10 border-foreground/30 shadow-2xl",
      )}
    >
      <header className="flex h-10 shrink-0 items-center gap-1 ps-4 pe-2">
        <h2
          {...listeners}
          className="flex h-full min-w-0 flex-1 cursor-grab select-none items-center gap-2 font-medium text-sm active:cursor-grabbing"
        >
          <span className="truncate">{props.title}</span>
          {props.count === 0 ? null : (
            <span className="text-muted-foreground tabular-nums">{props.count}</span>
          )}
        </h2>
        <Menu>
          <MenuTrigger
            aria-label={gt`Move or hide ${{ tile: props.title }}`}
            render={<Button size="icon-xs" variant="ghost-muted" />}
          >
            <EllipsisIcon />
          </MenuTrigger>
          <MenuPopup align="end">{props.menu}</MenuPopup>
        </Menu>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2">
        {props.children}
      </div>
    </section>
  );
}

const RESTING: CaptainLook = { name: "coffee", color: "gray" };

/** What a tile says while it has nothing to show. */
function Quiet(props: { readonly children: ReactNode; readonly action?: ReactNode }) {
  const arrived = useArrived();
  return (
    <div
      className={cn(
        "flex h-full min-h-32 flex-col items-center justify-center gap-3 px-6 pb-6 text-center text-muted-foreground text-sm",
        !arrived && "invisible",
      )}
    >
      <PixelAvatar look={RESTING} className="size-9 opacity-70" />
      <p className="text-pretty">{props.children}</p>
      {props.action}
    </div>
  );
}

/** A moon that shows how much is left: full means untouched. */
function Gauge(props: {
  readonly left: number;
  readonly tone: Tone;
  readonly label: string;
  readonly note: string | null;
  /** The note in full, when `note` is a short form of it. */
  readonly full?: string | null;
}) {
  return (
    <li className="flex min-w-0 items-center gap-3 py-2">
      <MoonPhase
        lit={props.left / 100}
        dots={13}
        spaced
        className={cn(
          "size-13",
          props.tone === "error" && "text-destructive",
          props.tone === "warning" && "text-warning",
        )}
      />
      <div className="min-w-0">
        <p className="font-medium text-xl tabular-nums leading-6">
          {Math.round(props.left)}
          <span className="text-muted-foreground text-sm">%</span>
        </p>
        <p className="line-clamp-3 wrap-anywhere break-keep text-sm leading-tight">{props.label}</p>
        <p className="text-balance text-muted-foreground text-xs" title={props.full ?? undefined}>
          <span aria-hidden={props.full ? true : undefined}>{props.note}</span>
          {props.full ? <span className="sr-only">{props.full}</span> : null}
        </p>
      </div>
    </li>
  );
}

const GAUGES = "grid grid-cols-2 gap-x-2 px-2";
const GROUP = "flex h-7 items-center gap-2 px-2 text-muted-foreground text-xs";

/** Servers send these names in English. Any other name shows as it comes. */
const WINDOWS: Readonly<Record<string, string | Msg>> = {
  Session: msg({ context: "usage limit window" })`Session`,
  Weekly: msg({ context: "usage limit window" })`Weekly`,
  Monthly: msg({ context: "usage limit window" })`Monthly`,
};

function Limits({ work: { now } }: TileProps) {
  const m = useMessages();
  const presentations = useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
  const pools = collectLimitPools(collectLimitAccounts(presentations), now);
  if (pools.length === 0)
    return (
      <Quiet>
        <T>Sign in to a provider, and what is left of its limits shows up here.</T>
      </Quiet>
    );
  return pools.map((pool) => {
    const name = providerClients.get(pool.driver)?.label ?? String(pool.driver);
    return (
      <section key={pool.driver} aria-label={name}>
        <h3 className={GROUP}>
          <ProviderInstanceIcon
            driverKind={pool.driver}
            displayName={name}
            className="size-4"
            iconClassName="size-4"
          />
          {name}
        </h3>
        <ul className={GAUGES}>
          {displayLimitWindows(pool).map((window) => {
            const left = window.remainingPercent;
            const next = nextPoolReset(window, now);
            return (
              <Gauge
                key={window.id}
                left={left}
                tone={left <= 10 ? "error" : left <= 20 ? "warning" : null}
                label={m(WINDOWS[window.label] ?? window.label)}
                note={next && formatResetsIn(next.member.window, now, m, "refill")}
                full={next && formatResetsIn(next.member.window, now, m)}
              />
            );
          })}
        </ul>
      </section>
    );
  });
}

function Machines() {
  return useEnvironments().environments.map(({ environmentId, label }) => (
    <Machine key={environmentId} environmentId={environmentId} name={label} />
  ));
}

const toneOf = (level: HostPressureLevel | undefined): Tone =>
  level === "severe" ? "error" : level === "elevated" ? "warning" : null;

function Machine(props: { readonly environmentId: EnvironmentId; readonly name: string }) {
  const { environmentId, name } = props;
  const gt = useGT();
  const result = useAtomValue(serverEnvironment.liveHostResources({ environmentId, input: {} }));
  const pressure = useAtomValue(environmentHostPressureAtom, (all) => all.get(environmentId));
  const load = result._tag === "Success" ? result.value : null;
  const storage = load && summarizeHostStorage(load);
  return (
    <section aria-label={name}>
      <h3 className={GROUP}>{name}</h3>
      {load === null ? (
        <p
          className={cn(
            "px-2 text-muted-foreground text-sm",
            // As tall as the gauges that are on their way.
            result._tag === "Initial" && "invisible min-h-37",
          )}
        >
          <T>Not connected right now.</T>
        </p>
      ) : (
        <ul className={GAUGES}>
          {load.cpuUtilization === null ? null : (
            <Gauge
              left={100 - percentOf(load.cpuUtilization)}
              tone={toneOf(pressure?.cpu)}
              label={gt({ context: "machine load row label" })`CPU`}
              note={gt`${{ count: load.cpuCount }} cores`}
            />
          )}
          <Gauge
            left={percentOf(load.availableMemoryBytes / load.totalMemoryBytes)}
            tone={toneOf(pressure?.memory)}
            label={gt({ context: "machine load row label" })`Memory`}
            note={gt`${{ size: formatBytes(load.availableMemoryBytes) }} free`}
          />
          {storage === null ? null : (
            <Gauge
              left={100 - storage.primary.usedPercent}
              tone={toneOf(pressure?.disk)}
              label={gt({ context: "machine load row label" })`Disk`}
              note={gt`${{ size: formatBytes(storage.primary.freeBytes) }} free`}
            />
          )}
        </ul>
      )}
    </section>
  );
}

function Waiting({ work }: TileProps) {
  return waitingCount(work) === 0 ? (
    <Quiet>
      <T>Nothing needs you. Take a break.</T>
    </Quiet>
  ) : (
    // The tile's own title says it already.
    <div className="[&_[data-work-column=attention]>h3]:sr-only">
      <WorkLists work={work} lists={["attention", "unread"]} />
    </div>
  );
}

function Coming({ work }: TileProps) {
  return work.cards.length + work.planned.length === 0 ? (
    <Quiet>
      <T>Cards you add and work that runs on a schedule show up here.</T>
    </Quiet>
  ) : (
    <WorkLists work={work} lists={["cards", "planned"]} />
  );
}

function Working({ work }: TileProps) {
  const { working } = work.board;
  if (workingCount(work) === 0)
    return (
      <Quiet>
        <T>Nothing is running. Ask for something above.</T>
      </Quiet>
    );
  return (
    <ul>
      {working.map(({ thread, captain }, index) => (
        <Row
          key={threadKeyOf(thread)}
          captain={captain}
          mood="working"
          title={thread.title}
          line={index < MAX_WITH_WORDS ? <LastLine thread={thread} working /> : null}
          time={<RelativeTimeLabel timestamp={activityOf(thread)} />}
          onClick={() => work.open(thread)}
        />
      ))}
    </ul>
  );
}

const SKILL = "https://raw.githubusercontent.com/404-nan/t3-dot-moon/main/skills/dot-moon/SKILL.md";

function Moons({ work, suggest }: TileProps) {
  const gt = useGT();
  const lastVisited = useLastVisited();
  const { captains } = work.board;
  if (captains.length === 0) {
    const setUp = () =>
      suggest(gt`Set up Dot Moon for me. Read ${{ url: SKILL }} and do “Set it all up”.`);
    return (
      <Quiet
        action={
          work.projects.length === 0 ? null : (
            <Button size="compact" onClick={setUp}>
              <T>Set it all up for me</T>
            </Button>
          )
        }
      >
        <T>A moon is an agent you keep. Make one with the + in the sidebar.</T>
      </Quiet>
    );
  }
  return (
    <ul>
      {captains.map((captain, index) => {
        const { thread } = captain;
        const presence = threadPresence(thread, lastVisited(thread));
        const next = work.planned.find(({ task }) => task.threadId === thread.id);
        return (
          <Row
            key={captain.key}
            captain={captain}
            mood={moodOf(presence, activityOf(thread), work.now)}
            badge={<PresenceBadge presence={presence} />}
            title={thread.title}
            line={
              index < MAX_WITH_WORDS ? (
                <LastLine thread={thread} working={presence === "working"} />
              ) : (
                captain.role
              )
            }
            time={
              next ? (
                nextRunLabel(new Date(next.at).toISOString(), work.now)
              ) : (
                <RelativeTimeLabel timestamp={activityOf(thread)} />
              )
            }
            onClick={() => work.open(thread)}
          />
        );
      })}
    </ul>
  );
}

function LastLine(props: { readonly thread: EnvironmentThreadShell; readonly working: boolean }) {
  const { words, doing } = useLatest(props.thread);
  return (props.working ? doing : null) ?? words;
}

function Row(props: {
  readonly captain: Captain | null;
  readonly mood: Mood;
  readonly badge?: ReactNode;
  readonly title: string;
  readonly line: ReactNode;
  readonly time: ReactNode;
  readonly onClick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={props.onClick}
        className="flex min-h-12 w-full min-w-0 cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-start outline-none hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <span className="relative flex size-8 shrink-0 items-center justify-center">
          {props.captain ? (
            <PixelAvatar look={props.captain.look} mood={props.mood} className="size-8" />
          ) : (
            <PresenceBadge presence="working" />
          )}
          {props.badge ? <span className="absolute -end-1 -bottom-0.5">{props.badge}</span> : null}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate text-sm" dir="auto">
              {props.title}
            </span>
            <span className="shrink-0 text-muted-foreground text-xs tabular-nums">
              {props.time}
            </span>
          </span>
          <span className="block truncate text-muted-foreground text-xs" dir="auto">
            {props.line}
          </span>
        </span>
      </button>
    </li>
  );
}
