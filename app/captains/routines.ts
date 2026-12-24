import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import {
  type EnvironmentId,
  type ScheduledTask,
  type ScheduledTaskUpsertInput,
  type ScheduledTaskUpsertSchedule,
  scheduledTaskThreadMode,
  type ThreadId,
} from "@t3tools/contracts";
import { AsyncResult } from "effect/reactivity";
import { msg, mSource } from "gt-react";

import type { MessageResolver } from "../../i18n/messages";
import { environmentAtomList, environmentIdsKey } from "../../state/environmentAtomList";
import { serverEnvironment } from "../../state/server";

export type Cadence = "hourly" | "daily" | "weekdays" | "weekly";

export interface RoutineDraft {
  readonly cadence: Cadence;
  readonly everyHours: number;
  /** HH:MM on the machine's own clock. */
  readonly timeOfDay: string;
  /** 0 is Sunday. */
  readonly weekday: number;
  readonly prompt: string;
}

export const defaultRoutine = (m: MessageResolver = mSource): RoutineDraft => ({
  cadence: "weekdays",
  everyHours: 4,
  timeOfDay: "09:00",
  weekday: 1,
  prompt: m(
    msg(
      "Regular check-in. Read your notes, check on your threads and your job, move things forward, and tell me only what changed or needs me.",
    ),
  ),
});

export function routineSchedule(
  draft: RoutineDraft,
): Extract<ScheduledTaskUpsertSchedule, { type: "interval" | "fixed_time" }> {
  if (draft.cadence === "hourly")
    return { type: "interval", everyMs: Math.max(1, Math.round(draft.everyHours)) * 3_600_000 };
  const weekdays =
    draft.cadence === "weekdays"
      ? [1, 2, 3, 4, 5]
      : draft.cadence === "weekly"
        ? [draft.weekday]
        : undefined;
  return {
    type: "fixed_time",
    timeOfDay: draft.timeOfDay,
    ...(weekdays === undefined ? {} : { weekdays }),
  };
}

export interface Routine {
  readonly environmentId: EnvironmentId;
  readonly task: ScheduledTask;
  /** The machine's zone, which fixed times are written in. */
  readonly timeZone: string | undefined;
}

const routinesAtom = environmentAtomList("captains-routines", (environmentId) =>
  serverEnvironment.scheduledTasksLive({ environmentId, input: {} }),
);

/** Live scheduled tasks on every given machine, whoever made them. */
export function useRoutines(environmentIds: ReadonlyArray<EnvironmentId>): ReadonlyArray<Routine> {
  const results = useAtomValue(routinesAtom(environmentIdsKey(environmentIds)));
  return environmentIds.flatMap((environmentId, index) => {
    const result = results[index];
    const data = result === undefined ? null : AsyncResult.getOrElse(result, () => null);
    return (data?.tasks ?? []).map((task) => ({ environmentId, task, timeZone: data?.timeZone }));
  });
}

export const routinesOf = (routines: ReadonlyArray<Routine>, thread: EnvironmentThreadShell) =>
  routines.filter(
    ({ environmentId, task }) =>
      environmentId === thread.environmentId && task.threadId === thread.id,
  );

export const isLive = (task: ScheduledTask) => task.enabled && task.blockedByPolicy === undefined;

/** A card on the board: a one-time task that waits for someone to start it, not for a time. */
export const isCard = (task: ScheduledTask) =>
  !task.enabled &&
  task.schedule.type === "once" &&
  // A start that failed still counts as a run, and its card has to stay.
  (task.lastRunAt === null || task.lastRunStatus === "failed");

export interface CardDraft extends Pick<
  ScheduledTaskUpsertInput,
  "prompt" | "projectId" | "modelSelection" | "runtimeMode" | "workspaceStrategy"
> {
  readonly environmentId: EnvironmentId;
  /** The thread the work goes to. Null starts a new one. */
  readonly threadId: ThreadId | null;
}

const MAX_CARD_TITLE = 120;

/** The task that holds a card. It stays off, so its time passes without a run. */
export function cardTask({ environmentId: _, ...draft }: CardDraft): ScheduledTaskUpsertInput {
  const [title = ""] = draft.prompt.trim().split("\n", 1);
  return {
    ...draft,
    title: title.slice(0, MAX_CARD_TITLE).trim(),
    enabled: false,
    schedule: { type: "once", runAt: new Date().toISOString() },
    threadMode: draft.threadId === null ? "new_thread" : "continue",
    ...(draft.threadId === null ? { unbindThread: true } : {}),
    sendMode: "queue",
    interactionMode: "default",
  };
}

export function nextRun(routines: ReadonlyArray<Routine>): string | null {
  return (
    routines
      .flatMap(({ task }) => (isLive(task) && task.nextRunAt !== null ? [task.nextRunAt] : []))
      .toSorted()[0] ?? null
  );
}

const DAY_MS = 86_400_000;

function weekdayIn(at: number, timeZone: string | undefined): number {
  const name = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone }).format(at);
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(name);
}

export interface PlannedRun extends Routine {
  readonly at: number;
}

/**
 * Runs that start before `until`, soonest first. The server only says when the next one is, so
 * the later ones follow from the schedule. A task that repeats within a day counts once a day.
 */
export function plannedRuns(routines: ReadonlyArray<Routine>, until: number): PlannedRun[] {
  return routines
    .flatMap((routine) => {
      const { task, timeZone } = routine;
      if (!isLive(task) || task.nextRunAt === null) return [];
      const first = Date.parse(task.nextRunAt);
      const { schedule } = task;
      const step =
        schedule.type === "fixed_time"
          ? DAY_MS
          : schedule.type === "interval"
            ? Math.ceil(DAY_MS / schedule.everyMs) * schedule.everyMs
            : Number.POSITIVE_INFINITY;
      const weekdays =
        schedule.type === "fixed_time" && schedule.weekdays?.length ? schedule.weekdays : null;
      const runs: PlannedRun[] = [];
      for (let at = first; at < until; at += step) {
        if (at === first || weekdays === null || weekdays.includes(weekdayIn(at, timeZone)))
          runs.push({ ...routine, at });
      }
      return runs;
    })
    .toSorted((a, b) => a.at - b.at);
}

/** Midnight, on this device, `days` after the day that holds `at`. */
export function dayStart(at: number, days = 0): number {
  const date = new Date(at);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days).getTime();
}

export const postsToThread = (task: ScheduledTask) =>
  scheduledTaskThreadMode(task) !== "new_thread" && task.threadId !== null;
