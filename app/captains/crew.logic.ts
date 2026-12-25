import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import {
  resolveThreadListStatus,
  type ThreadListStatus,
} from "@t3tools/client-runtime/state/thread-status";
import type {
  DiscoveredLocalServer,
  EnvironmentId,
  PreviewSessionSnapshot,
} from "@t3tools/contracts";
import {
  backgroundWorkHoldsCompletion,
  isPullRequestWatchTask,
} from "@t3tools/shared/orchestrationV2PendingBackgroundWork";

import { isOwnRow, threadKeyOf, type workBoard, type WorkItem } from "./captains.logic";

type Thread = EnvironmentThreadShell;
type BackgroundTask = Thread["pendingBackgroundTasks"][number];

export type CrewState = "attention" | "working" | "waiting";

/** An agent, or something an agent runs in the background. */
export interface CrewTask {
  readonly key: string;
  /** Its number for a pull request, and nothing for a loop. Those two have a name of ours. */
  readonly title: string;
  readonly kind:
    | "agent"
    | "cloud"
    | "goal"
    | "loop"
    | "pull-request"
    | Exclude<BackgroundTask["kind"], "subagent">;
  readonly state: CrewState;
  /** The agent's own thread. For a background task, the thread that started it. */
  readonly thread: Thread;
  /** Where an agent in the cloud shows its work. */
  readonly url?: string | undefined;
  readonly since: string | null;
  /** Since when it has shown no sign of life, though it should be working. */
  readonly silent?: string | undefined;
  readonly depth: number;
}

export interface Crew {
  /** The row it hangs under. Null for a workflow run, which is not a thread. */
  readonly lead: Thread | null;
  readonly tasks: ReadonlyArray<CrewTask>;
  /** How many of the same batch have finished. */
  readonly done: number;
  /** One of them can't go on without the user. */
  readonly asks: boolean;
}

const STATES: Partial<Record<ThreadListStatus, CrewState>> = {
  approval: "attention",
  input: "attention",
  action: "attention",
  request: "attention",
  limited: "attention",
  working: "working",
  preparing: "waiting",
  waiting: "waiting",
};
const ORDER: ReadonlyArray<CrewState | null> = ["attention", "working", "waiting", null];

// T3 gives an agent no run and no runtime until it starts. Only the row it came from says it waits.
const stateOf = (thread: Thread): CrewState | null =>
  (thread.source.activityRunStatus ?? thread.source.status) === "queued"
    ? "waiting"
    : (STATES[resolveThreadListStatus(thread)] ?? null);

/** An agent and everything around it, down from the thread that started it all. */
export const familyKeyOf = ({ environmentId, lineage }: Thread) =>
  threadKeyOf({ environmentId, id: lineage.rootThreadId });

// T3 has no thread for an agent in the cloud. It only knows the command that waits for one.
const CLOUD =
  /https:\/\/(?:claude\.ai\/code|chatgpt\.com\/codex(?:\/cloud)?\/tasks|app\.devin\.ai\/sessions|cursor\.com\/agents|jules\.google\.com\/(?:session|task))[/?][\w=-]+/;

/** The next round of a loop that paces itself. Claude names it the same in every thread. */
const LOOP = "claude-scheduled-wakeup";

/** Commands and monitors are often a dev server, which would keep a thread that is done here. */
const isListed = (task: BackgroundTask) =>
  CLOUD.test(task.command ?? "") ||
  task.needsUserAction === true ||
  backgroundWorkHoldsCompletion([task]);

/**
 * An agent on another machine is a thread there and a task here, and T3 does not tie the two. As
 * many tasks as there are such agents stand for one, the ones that share its title first.
 */
function standIns(tasks: ReadonlyArray<BackgroundTask>, away: ReadonlyArray<string>) {
  const isNamed = ({ description }: BackgroundTask) => away.includes(description ?? "");
  return new Set(
    tasks
      .filter((task) => task.kind === "subagent" && !("childThreadId" in task && task.childThreadId))
      .toSorted((a, b) => Number(isNamed(b)) - Number(isNamed(a)))
      .slice(0, away.length),
  );
}

function describe(task: BackgroundTask): Pick<CrewTask, "kind" | "title" | "state" | "url"> {
  const { taskId, kind, command } = task;
  const state = task.needsUserAction ? "attention" : "working";
  if (taskId === LOOP) return { kind: "loop", title: "", state: "waiting" };
  if (isPullRequestWatchTask(task)) {
    return { kind: "pull-request", title: taskId.slice(taskId.lastIndexOf("#")), state };
  }
  const title = task.description ?? command ?? "";
  const url = command?.match(CLOUD)?.[0];
  return { kind: kind === "subagent" ? "agent" : url ? "cloud" : kind, title, state, url };
}

const RUN = "run:";
export const runKeyOf = (environmentId: string, runId: string) => `${RUN}${environmentId}:${runId}`;

const leadKeyOf = ({ environmentId, lineage, delegatedFrom, workflowRun }: Thread) => {
  if (workflowRun) return runKeyOf(workflowRun.environmentId, workflowRun.runId);
  if (lineage.parentThreadId) return threadKeyOf({ environmentId, id: lineage.parentThreadId });
  return delegatedFrom
    ? threadKeyOf({ environmentId: delegatedFrom.environmentId, id: delegatedFrom.threadId })
    : null;
};

/**
 * Everything that runs under each row of the user's own: its agents, their agents, and what they
 * left running in the background. An agent whose row is out of reach leads a crew itself. `silent`
 * says since when a thread shows no sign of life, and the user has to look at those.
 */
export function crewsOf(
  threads: ReadonlyArray<Thread>,
  silent: ReadonlyMap<string, string> = new Map(),
): ReadonlyMap<string, Crew> {
  const stateNow = (thread: Thread) =>
    silent.has(threadKeyOf(thread)) ? "attention" : stateOf(thread);
  const known = new Set(threads.map(threadKeyOf));
  const under = new Map<string, Thread[]>();
  const leads = new Map<string, Thread | null>();
  for (const thread of threads) {
    const lead = isOwnRow(thread) ? null : leadKeyOf(thread);
    if (lead === null || !(known.has(lead) || lead.startsWith(RUN))) {
      leads.set(threadKeyOf(thread), thread);
      continue;
    }
    if (lead.startsWith(RUN)) leads.set(lead, null);
    const agents = under.get(lead);
    if (agents) agents.push(thread);
    else under.set(lead, [thread]);
  }

  const crews = new Map<string, Crew>();
  for (const [key, lead] of leads) {
    const tasks: CrewTask[] = [];
    const listed = new Set<string>();
    const began: number[] = [];
    const ended: number[] = [];
    const add = (parentKey: string, parent: Thread | null, depth: number) => {
      const agents = (under.get(parentKey) ?? [])
        .map((thread) => ({ thread, state: stateNow(thread) }))
        .toSorted(
          (a, b) =>
            ORDER.indexOf(a.state) - ORDER.indexOf(b.state) ||
            a.thread.createdAt.localeCompare(b.thread.createdAt),
        );
      for (const { thread, state } of agents) {
        const { title, latestRun } = thread;
        const own = threadKeyOf(thread);
        if (state) {
          const since = latestRun?.startedAt ?? null;
          began.push(Date.parse(since ?? thread.createdAt));
          const quiet = silent.get(own);
          tasks.push({
            ...{ key: own, title, kind: "agent", state, thread, since, depth },
            ...(quiet && { silent: quiet }),
          });
        } else if (latestRun?.completedAt) {
          ended.push(Date.parse(latestRun.completedAt));
        }
        add(own, thread, state ? depth + 1 : depth);
      }
      const pending = parent?.pendingBackgroundTasks ?? [];
      const skipped = standIns(
        pending,
        agents
          .filter(({ thread, state }) => state && thread.environmentId !== parent?.environmentId)
          .map(({ thread }) => thread.title),
      );
      const background = pending
        .filter((task) => isListed(task) && !skipped.has(task))
        .map((task) => ({ task, about: describe(task) }))
        .toSorted((a, b) => Number(!a.about.url) - Number(!b.about.url));
      for (const { task, about } of background) {
        const { taskId } = task;
        const childThreadId = "childThreadId" in task ? task.childThreadId : undefined;
        const own = `${parentKey}:${taskId}`;
        // Threads share the ids of these two, and each has its own.
        const id = about.kind === "loop" || about.kind === "pull-request" ? own : taskId;
        if (listed.has(id)) continue;
        listed.add(id);
        if (
          childThreadId &&
          known.has(threadKeyOf({ environmentId: parent!.environmentId, id: childThreadId }))
        )
          continue;
        tasks.push({ ...about, key: own, thread: parent!, since: null, depth });
      }
    };
    add(key, lead, 1);
    const orphan = lead === null || isOwnRow(lead) ? null : stateNow(lead);
    if (tasks.length === 0 && orphan === null) continue;
    crews.set(key, {
      lead,
      tasks,
      done: ended.filter((at) => at > Math.min(...began)).length,
      asks: [orphan, ...tasks.map(({ state }) => state)].includes("attention"),
    });
  }
  return crews;
}

/**
 * The board, with each thread where its agents put it. They can work on, or ask for the user, under
 * a thread that is done itself or that is out of reach.
 */
export function withCrews(
  board: ReturnType<typeof workBoard>,
  crews: ReadonlyMap<string, Crew>,
): ReturnType<typeof workBoard> {
  const crewOf = ({ thread }: WorkItem) => crews.get(threadKeyOf(thread));
  const listed = new Set(
    [...board.attention, ...board.working, ...board.unread].map(({ thread }) =>
      threadKeyOf(thread),
    ),
  );
  const led = [...crews].flatMap(([key, { lead }]): WorkItem[] => {
    if (!lead || listed.has(key)) return [];
    const { group } = lead;
    const captain = board.captains.find(({ thread }) => group && thread.group?.id === group.id);
    return [{ thread: lead, captain: captain ?? null, led: true }];
  });
  const busy = [...board.working, ...led];
  return {
    ...board,
    attention: [
      ...board.attention,
      ...busy.filter((item) => crewOf(item)?.asks).map((item) => ({ ...item, led: true })),
    ],
    working: busy.filter((item) => !crewOf(item)?.asks),
    stopped: board.stopped.filter((item) => !crewOf(item)),
    done: board.done.filter((item) => !crewOf(item)),
  };
}

/** What a thread keeps working toward by itself, as the first line under its row. */
export const goalOf = (thread: Thread): CrewTask | null =>
  thread.goal?.status === "active"
    ? {
        key: `${threadKeyOf(thread)}:goal`,
        title: thread.goal.objective,
        kind: "goal",
        state: "working",
        thread,
        since: null,
        depth: 1,
      }
    : null;

/** What hangs under the row or the card of a thread. */
export const tasksOf = (
  thread: Thread,
  crews: ReadonlyMap<string, Crew>,
): ReadonlyArray<CrewTask> => {
  const goal = goalOf(thread);
  return [...(goal ? [goal] : []), ...(crews.get(threadKeyOf(thread))?.tasks ?? [])];
};

/** What agents and terminals have running on a port, each with the thread that started it. */
export const pagesOf = (
  threads: ReadonlyArray<Thread>,
  environmentId: EnvironmentId,
  servers: ReadonlyArray<DiscoveredLocalServer>,
) =>
  servers.flatMap((server) => {
    const starter = server.agent?.threadId ?? server.terminal?.threadId;
    const thread = threads.find((one) => one.environmentId === environmentId && one.id === starter);
    return thread ? [{ thread, server }] : [];
  });

/** The tab that shows a page already. One that could not load it does not count. */
export const tabOn = (tabs: ReadonlyArray<PreviewSessionSnapshot>, port: number) =>
  tabs.find(
    ({ navStatus }) =>
      (navStatus._tag === "Loading" || navStatus._tag === "Success") &&
      URL.canParse(navStatus.url) &&
      new URL(navStatus.url).port === String(port),
  );

export const ROW_HEIGHT = 52;
export const LINE_HEIGHT = 28;
/** The space between the last line of a crew and the next row. */
export const CREW_END = 4;

/**
 * How many rows fit, and how many of its own lines each of them shows. `sizes` holds how many
 * agents each row has. The first row always shows.
 */
export function fitCrews(sizes: ReadonlyArray<number>, space: number, most: number) {
  let left = space;
  const shown = [];
  for (const size of sizes.slice(0, most)) {
    const needs = ROW_HEIGHT + (size > 0 ? LINE_HEIGHT + CREW_END : 0);
    if (shown.length > 0 && needs > left) break;
    left -= needs;
    shown.push(size);
  }
  return shareLines(shown, Math.floor(left / LINE_HEIGHT));
}

/**
 * How many lines each crew gets when every crew has one and `spare` more are free. A crew that is
 * not shown whole ends in a line for the rest, so its last two lines come together.
 */
export function shareLines(sizes: ReadonlyArray<number>, spare: number): ReadonlyArray<number> {
  const lines: number[] = sizes.map((size) => (size === 1 ? 1 : 0));
  for (let left = spare; left > 0; ) {
    const before = left;
    sizes.forEach((size, i) => {
      if (left === 0 || lines[i]! >= size) return;
      lines[i] = lines[i] === size - 2 ? size : lines[i]! + 1;
      left -= 1;
    });
    if (left === before) break;
  }
  return lines;
}

/** The lines that join one line of a crew to the ones around it, as an SVG path. */
export function railOf(
  depths: ReadonlyArray<number>,
  index: number,
  size: { readonly left: number; readonly step: number; readonly gap: number },
): string {
  const depth = depths[index]!;
  const middle = LINE_HEIGHT / 2;
  const x = (level: number) => size.left + size.step * (level - 1);
  const goesOn = (level: number) =>
    depths.slice(index + 1).find((other) => other <= level) === level;
  const nested = index > 0 && depths[index - 1]! < depth;
  const path = [
    nested
      ? `M${x(depth - 1)} 0V${middle - 6}q0 6 6 6H${x(depth) - size.gap}`
      : `M${x(depth)} 0V${middle - size.gap}`,
  ];
  for (let level = 1; level < depth; level += 1) {
    if (goesOn(level)) path.push(`M${x(level)} 0V${LINE_HEIGHT}`);
  }
  if (goesOn(depth) || depths[index + 1]! > depth) {
    path.push(`M${x(depth)} ${middle + size.gap}V${LINE_HEIGHT}`);
  }
  return path.join("");
}
