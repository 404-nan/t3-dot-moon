import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { useNavigate } from "@tanstack/react-router";
import { type Msg, msg, useGT, useMessages } from "gt-react";
import { CircleDashedIcon } from "lucide-react";

import { useNowMinute } from "../../hooks/useNowMinute";
import { useQuietThreadShells } from "../../state/entities";
import { buildThreadRouteParams } from "../../threadRoutes";
import { RelativeTimeLabel } from "../sidebar/SidebarThreadRow";
import { useLastVisited } from "./CaptainSidebar";
import { activityOf, type HomeRow, homeRows, threadKeyOf, threadPresence } from "./captains.logic";

const MAX_ROWS = 4;

const STATUS: Record<HomeRow["presence"], string | Msg> = {
  attention: msg("Your turn"),
  unread: msg("New reply"),
  working: msg("Working"),
};

/** Under the composer of a new thread: what waits for the user, and what is running. */
export function HomeBoard() {
  const gt = useGT();
  const m = useMessages();
  const navigate = useNavigate();
  const lastVisited = useLastVisited();
  const now = `${useNowMinute()}:00.000Z`;
  const rows = homeRows(
    useQuietThreadShells(),
    now,
    (thread) => threadPresence(thread, lastVisited(thread)),
    m,
  );
  if (rows.length === 0) return null;
  return (
    <ul
      data-home-board=""
      aria-label={gt`Current work`}
      className="absolute inset-x-0 top-full flex flex-col pt-3 [@media(max-height:46rem)]:hidden"
    >
      {rows.slice(0, MAX_ROWS).map(({ thread, presence, owner }) => (
        <li key={threadKeyOf(thread)}>
          <button
            type="button"
            data-home-row={presence}
            onClick={() =>
              void navigate({
                to: "/$environmentId/$threadId",
                params: buildThreadRouteParams(scopeThreadRef(thread.environmentId, thread.id)),
              })
            }
            className="flex h-9 w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-lg px-4 text-left text-sm outline-none hover:bg-foreground/6 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          >
            <span aria-hidden className="flex size-3.5 shrink-0 items-center justify-center">
              {presence === "working" ? (
                <CircleDashedIcon className="size-3.5 text-foreground/80" />
              ) : (
                <span
                  className={
                    presence === "attention"
                      ? "size-2 rounded-full bg-warning"
                      : "size-1.5 rounded-full bg-foreground"
                  }
                />
              )}
            </span>
            <span className="min-w-0 truncate text-foreground" dir="auto">
              {thread.title}
            </span>
            {owner ? (
              <span className="shrink-0 text-muted-foreground text-xs max-sm:hidden" dir="auto">
                {owner}
              </span>
            ) : null}
            <span
              className={
                presence === "attention"
                  ? "ms-auto shrink-0 text-warning text-xs"
                  : "ms-auto shrink-0 text-muted-foreground text-xs"
              }
            >
              {m(STATUS[presence])}
            </span>
            <span className="w-12 shrink-0 text-right text-muted-foreground text-xs tabular-nums">
              <RelativeTimeLabel timestamp={activityOf(thread)} />
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
