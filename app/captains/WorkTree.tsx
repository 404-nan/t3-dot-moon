import { formatModelSlugName } from "@t3tools/shared/model";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { useGT } from "gt-react";
import { ChevronDownIcon } from "lucide-react";
import { type CSSProperties, type ReactNode, useState } from "react";

import { cn } from "~/lib/utils";
import { RelativeTimeLabel } from "../sidebar/SidebarThreadRow";
import { moodOf, PresenceBadge, useLatest } from "./CaptainCard";
import {
  activityOf,
  type Captain,
  type CaptainPresence,
  threadKeyOf,
  type WorkBranch,
  workTree,
} from "./captains.logic";
import { Silent, useFlows } from "./Crew";
import { tasksOf } from "./crew.logic";
import { PixelAvatar } from "./PixelAvatar";
import { CARD, CardEnd, FlowCard, WorkCard } from "./WorkCard";
import type { Work } from "./WorkPanel";

const line = (lit: boolean) => (lit ? "z-1 border-warning" : "border-sidebar-muted-foreground/35");

/** Who works for whom. Only the way to what waits for the user is colored. */
export function WorkTree(props: {
  readonly work: Work;
  /** Lists that start where the first column starts. */
  readonly children?: ReactNode;
}) {
  const gt = useGT();
  const [closed, setClosed] = useState<ReadonlyArray<string>>([]);
  const [all, setAll] = useState(false);
  const { work } = props;
  const flows = useFlows(work);
  const { root, branches, other, presence } = workTree(work.board);
  const count = branches.length;
  const waits = branches.some((branch) => branch.waits);
  const presenceOf = (thread: EnvironmentThreadShell) =>
    presence.get(threadKeyOf(thread)) ?? "idle";
  const card = (thread: EnvironmentThreadShell, captain?: Captain) => (
    <ThreadCard work={work} thread={thread} captain={captain} presence={presenceOf(thread)} />
  );
  const column = ({ captain, crew }: WorkBranch) => {
    const { key, thread, look } = captain;
    const own = captain === root;
    const shut = closed.includes(key);
    const name = thread.title;
    return (
      <li key={key} className={cn("min-w-0 md:px-2", own && "max-md:order-first")}>
        <div className="relative">
          {own ? (
            <p
              className={cn(
                CARD,
                "flex items-center gap-2 border-sidebar-border p-3 pb-4 font-medium text-sm",
              )}
            >
              <PixelAvatar look={look} className="size-5" />
              <span className="truncate">{gt`${{ name }}'s work`}</span>
            </p>
          ) : (
            card(thread, captain)
          )}
          {crew.length > 0 ? (
            <button
              type="button"
              aria-expanded={!shut}
              aria-label={gt`Threads under ${{ name }}: ${{ count: crew.length }}`}
              onClick={() =>
                setClosed(shut ? closed.filter((name) => name !== key) : [...closed, key])
              }
              className="-translate-x-1/2 absolute top-full left-1/2 z-2 -mt-3 flex h-6 cursor-pointer items-center gap-1 rounded-full border border-sidebar-border bg-card px-2 text-sidebar-muted-foreground text-xs tabular-nums outline-none hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              {crew.length}
              <ChevronDownIcon className={cn("size-3", shut && "-rotate-90")} />
            </button>
          ) : null}
        </div>
        {shut ? null : (
          <ul className="ps-6">
            {crew.map((thread, index) => (
              <li key={threadKeyOf(thread)} className="relative pt-4">
                <span
                  aria-hidden
                  className={cn(
                    "-start-3 absolute top-0 h-9 w-3 rounded-es-lg border-s border-b",
                    line(presenceOf(thread) === "attention"),
                  )}
                />
                {index < crew.length - 1 ? (
                  <span
                    aria-hidden
                    className={cn(
                      "-start-3 absolute inset-y-0 border-s",
                      line(crew.slice(index + 1).some((next) => presenceOf(next) === "attention")),
                    )}
                  />
                ) : null}
                {card(thread)}
              </li>
            ))}
          </ul>
        )}
      </li>
    );
  };

  // Nobody leads a workflow run either.
  const loose = [
    ...flows.map((flow) => ({
      key: flow.key,
      waits: flow.urgent,
      card: <FlowCard work={work} flow={flow} />,
    })),
    ...other.map((thread) => ({
      key: threadKeyOf(thread),
      waits: presenceOf(thread) === "attention",
      card: card(thread),
    })),
  ].sort((a, b) => Number(b.waits) - Number(a.waits));
  const columns = Math.max(count, 3);
  const few = columns * 2;
  const label = gt({ context: "threads that no agent leads" })`Other`;

  return (
    <div
      data-work-tree
      className="mx-auto pt-4 md:max-w-[calc(var(--columns)*21rem)]"
      style={{ "--branches": Math.max(count, 1), "--columns": columns } as CSSProperties}
    >
      {/* Side by side where a column has room for its cards, one below the other on a phone. */}
      <div className="mx-auto md:min-w-[calc(var(--branches)*12rem)] md:max-w-[calc(var(--branches)*21rem)]">
        {root ? <div className="mx-auto md:w-76">{card(root.thread, root)}</div> : null}
        {root && count > 0 ? (
          <div aria-hidden className="relative h-12 max-md:h-6">
            <span
              className={cn("absolute top-0 left-1/2 h-6 border-s max-md:hidden", line(waits))}
            />
            {branches.map((branch, index) => {
              // Each branch draws its own way from the middle to its column.
              const at = index + 0.5;
              const middle = count / 2;
              return (
                <span
                  key={branch.captain.key}
                  className={cn(
                    "absolute top-6 bottom-0 max-md:hidden",
                    at === middle ? "border-s" : "border-t",
                    at < middle && "rounded-ss-xl border-s",
                    at > middle && "rounded-se-xl border-e",
                    line(branch.waits),
                  )}
                  style={{
                    left: `${(Math.min(at, middle) / count) * 100}%`,
                    width: `${(Math.abs(at - middle) / count) * 100}%`,
                  }}
                />
              );
            })}
          </div>
        ) : null}
        <ul className="grid gap-y-6 md:grid-cols-[repeat(var(--branches),minmax(0,1fr))]">
          {branches.map(column)}
        </ul>
      </div>
      {loose.length > 0 ? (
        <section aria-label={label} className={cn("md:px-2", root && "pt-6")}>
          {root ? (
            <h3 className="flex h-8 items-center gap-2 font-medium text-sidebar-muted-foreground text-xs">
              {label}
              <span className="tabular-nums">{loose.length}</span>
            </h3>
          ) : null}
          {/* As wide as the columns above, which leave the same room between their cards. */}
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(max(12rem,100%/var(--columns)_-_1rem),1fr))] items-start gap-4">
            {(all ? loose : loose.slice(0, few)).map(({ key, card }) => (
              <li key={key}>{card}</li>
            ))}
          </ul>
          {loose.length > few ? (
            <button
              type="button"
              aria-expanded={all}
              onClick={() => setAll(!all)}
              className="mt-2 h-8 cursor-pointer rounded-md text-sidebar-muted-foreground text-xs outline-none hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              {all ? gt`Show less` : gt`${{ count: loose.length - few }} more`}
            </button>
          ) : null}
        </section>
      ) : null}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),24rem))] gap-x-4 pt-6 empty:hidden">
        {props.children}
      </div>
    </div>
  );
}

function ThreadCard(props: {
  readonly work: Work;
  readonly thread: EnvironmentThreadShell;
  readonly captain: Captain | undefined;
  readonly presence: CaptainPresence;
}) {
  const { work, thread, captain, presence } = props;
  const gt = useGT();
  const attention = presence === "attention";
  const silent = work.silent.get(threadKeyOf(thread));
  // Work that stands still is one line.
  const full = captain !== undefined || presence !== "idle";
  const time = <RelativeTimeLabel timestamp={activityOf(thread)} />;
  return (
    <WorkCard
      work={work}
      title={thread.title}
      urgent={attention}
      tasks={tasksOf(thread, work.crews)}
      onClick={() => work.open(thread)}
      // The number of threads under it goes there.
      footed={captain !== undefined}
    >
      <span className="flex items-center gap-2">
        {captain ? (
          <PixelAvatar
            look={captain.look}
            mood={moodOf(presence, activityOf(thread), Date.now())}
            className="size-8"
          />
        ) : null}
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              "text-sm",
              captain ? "block truncate" : "line-clamp-2",
              captain || presence !== "idle" ? "font-medium" : "text-sidebar-muted-foreground",
            )}
            dir="auto"
          >
            {thread.title}
          </span>
          {captain?.role ? (
            <span className="block truncate text-sidebar-muted-foreground text-xs">
              {captain.role}
            </span>
          ) : null}
        </span>
        {full ? (
          <PresenceBadge presence={presence} />
        ) : (
          <span className="shrink-0 text-sidebar-muted-foreground text-xs tabular-nums">
            {time}
          </span>
        )}
      </span>
      {full ? (
        <CardEnd
          words={presence === "idle" ? null : <LastWords thread={thread} />}
          note={
            silent ? (
              <Silent since={silent} now={work.now} />
            ) : attention
              ? gt`Your turn`
              : captain
                ? formatModelSlugName(thread.modelSelection.model)
                : null
          }
          urgent={attention}
          time={time}
        />
      ) : null}
    </WorkCard>
  );
}

/** Loads the thread, so only the cards where something happens use it. */
function LastWords({ thread }: { readonly thread: EnvironmentThreadShell }) {
  return useLatest(thread).words;
}
