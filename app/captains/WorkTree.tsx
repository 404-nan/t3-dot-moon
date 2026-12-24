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
  type workBoard,
  type WorkBranch,
  workTree,
} from "./captains.logic";
import { PixelAvatar } from "./PixelAvatar";

export const CARD = "rounded-xl border bg-card text-card-foreground";
const line = (lit: boolean) => (lit ? "z-1 border-warning" : "border-sidebar-muted-foreground/35");

/** Who works for whom. Only the way to what waits for the user is colored. */
export function WorkTree(props: {
  readonly board: ReturnType<typeof workBoard>;
  readonly open: (thread: EnvironmentThreadShell) => void;
  /** Lists that start where the first column starts. */
  readonly children?: ReactNode;
}) {
  const gt = useGT();
  const [closed, setClosed] = useState<ReadonlyArray<string>>([]);
  const { root, branches, presence } = workTree(props.board);
  const count = branches.length;
  const waits = branches.some((branch) => branch.waits);
  const presenceOf = (thread: EnvironmentThreadShell) =>
    presence.get(threadKeyOf(thread)) ?? "idle";
  const card = (thread: EnvironmentThreadShell, captain?: Captain) => (
    <WorkCard
      thread={thread}
      captain={captain}
      presence={presenceOf(thread)}
      onClick={() => props.open(thread)}
    />
  );
  const column = ({ captain, crew }: WorkBranch) => {
    const key = captain?.key ?? "other";
    const shut = closed.includes(key);
    const name = captain?.thread.title ?? gt({ context: "threads that no agent leads" })`Other`;
    const lit = crew.map((thread) => presenceOf(thread) === "attention");
    return (
      <li key={key} className="min-w-0 md:px-2">
        <div className="relative">
          {captain ? (
            card(captain.thread, captain)
          ) : (
            <p className={cn(CARD, "border-sidebar-border p-3 pb-4 font-medium text-sm")}>{name}</p>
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
                    line(lit[index]!),
                  )}
                />
                {index < crew.length - 1 ? (
                  <span
                    aria-hidden
                    className={cn(
                      "-start-3 absolute inset-y-0 border-s",
                      line(lit.includes(true, index + 1)),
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

  return (
    <div
      data-work-tree
      // Side by side where a column has room for its cards, one below the other on a phone.
      className="mx-auto pt-4 md:min-w-[calc(var(--branches)*12rem)] md:max-w-[calc(var(--branches)*21rem)]"
      style={{ "--branches": Math.max(count, 1) } as CSSProperties}
    >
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
                key={branch.captain?.key ?? "other"}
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
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,17rem),24rem))] gap-x-4 pt-6 empty:hidden">
        {props.children}
      </div>
    </div>
  );
}

function WorkCard(props: {
  readonly thread: EnvironmentThreadShell;
  readonly captain: Captain | undefined;
  readonly presence: CaptainPresence;
  readonly onClick: () => void;
}) {
  const { thread, captain, presence } = props;
  const gt = useGT();
  const attention = presence === "attention";
  // Work that stands still is one line.
  const full = captain !== undefined || presence !== "idle";
  const time = (
    <span className="shrink-0 text-sidebar-muted-foreground text-xs tabular-nums">
      <RelativeTimeLabel timestamp={activityOf(thread)} />
    </span>
  );
  return (
    <button
      type="button"
      data-presence={presence}
      title={thread.title}
      onClick={props.onClick}
      className={cn(
        CARD,
        "block w-full min-w-0 cursor-pointer p-3 text-left outline-none hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-ring",
        attention ? "border-warning" : "border-sidebar-border",
        captain && "pb-4",
      )}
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
        {full ? <PresenceBadge presence={presence} /> : time}
      </span>
      {presence === "idle" ? null : <LastWords thread={thread} />}
      {full ? (
        <span className="flex items-center gap-2 pt-2 text-sidebar-muted-foreground text-xs">
          <span className={cn("min-w-0 flex-1 truncate", attention && "font-medium text-warning")}>
            {attention
              ? gt`Your turn`
              : captain
                ? formatModelSlugName(thread.modelSelection.model)
                : null}
          </span>
          {time}
        </span>
      ) : null}
    </button>
  );
}

/** Loads the thread, so only the cards where something happens use it. Its line is held while it loads. */
function LastWords({ thread }: { readonly thread: EnvironmentThreadShell }) {
  return (
    <span className="mt-2 block h-4 truncate text-xs" dir="auto">
      {useLatest(thread).words}
    </span>
  );
}
