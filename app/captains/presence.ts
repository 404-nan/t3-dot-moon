import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { Atom } from "effect/reactivity";

import { useNowMinute } from "../../hooks/useNowMinute";
import { environmentThreadShells } from "../../state/threads";
import { useUiStateStore } from "../../uiStateStore";
import { resolveThreadLastVisitedAt } from "../Sidebar.logic";
import { type CaptainPresence, silentSince, threadKeyOf, threadPresence } from "./captains.logic";

function useLastVisited() {
  const local = useUiStateStore((state) => state.threadLastVisitedAtById);
  return (thread: EnvironmentThreadShell) =>
    resolveThreadLastVisitedAt(thread.lastVisitedAt, local[threadKeyOf(thread)]);
}

/**
 * The rows the page draws keep still while an agent works, their time included, so this looks at the
 * live ones. As text, it is the same until something goes silent or comes back.
 */
const silentAtom = Atom.family((now: number) =>
  Atom.make((get) =>
    JSON.stringify(
      get(environmentThreadShells.visibleThreadShellsAtom).flatMap((thread) => {
        const since = silentSince(thread, now);
        return since ? [[threadKeyOf(thread), since]] : [];
      }),
    ),
  ),
);

/** What should be working and shows no sign of life, by its thread key, and since when. */
export function useSilent(): ReadonlyMap<string, string> {
  const now = Date.parse(`${useNowMinute()}:00.000Z`);
  return new Map(
    JSON.parse(useAtomValue(silentAtom(now))) as ReadonlyArray<readonly [string, string]>,
  );
}

/** Where a thread stands for the user. Nobody else would tell them about one that went silent. */
export function usePresence() {
  const lastVisited = useLastVisited();
  const silent = useSilent();
  return (thread: EnvironmentThreadShell): CaptainPresence =>
    silent.has(threadKeyOf(thread)) ? "attention" : threadPresence(thread, lastVisited(thread));
}
