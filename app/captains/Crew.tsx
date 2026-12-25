import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { resolveProviderInstanceDisplayName } from "@t3tools/client-runtime/state/provider-instance-display";
import { threadFamilyRead } from "@t3tools/client-runtime/state/threads";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import * as Option from "effect/Option";
import { AsyncResult, Atom } from "effect/reactivity";
import { T, useGT, useMessages } from "gt-react";
import { CloudIcon, EyeIcon, GitPullRequestIcon, SquareTerminalIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "~/lib/utils";
import { providersIgnoringCheckedAtAtom, serverEnvironment } from "../../state/server";
import { threadFamilies } from "../../state/threads";
import { formatElapsedDurationLabel } from "../../timestampFormat";
import { ProviderInstanceIcon } from "../chat/ProviderInstanceIcon";
import { threadKeyOf } from "./captains.logic";
import { type CrewState, type CrewTask, familyKeyOf, LINE_HEIGHT, railOf } from "./crew.logic";

const MIDDLE = LINE_HEIGHT / 2;
/** The first line of dots runs under the middle of the icon above it. */
const LEFT = 20.5;
const STEP = 20;
/** From the middle of a dot to its title, which starts where the title above it starts. */
const TITLE = 23.5;
const MOST_DOTS = 12;

const DOTS: Readonly<Record<CrewState, string>> = {
  attention: "fill-warning stroke-warning",
  working: "fill-foreground/70 stroke-foreground/70",
  waiting: "fill-none stroke-foreground/50",
};

/** The dots of one line, and the lines that join them to the ones around it. */
function Rail(props: {
  readonly depths: ReadonlyArray<number>;
  readonly index: number;
  readonly tasks: ReadonlyArray<CrewTask>;
}) {
  const { depths, index, tasks } = props;
  const x = LEFT + STEP * (depths[index]! - 1);
  const round = tasks.length === 1 && ["goal", "loop"].includes(tasks[0]!.kind);
  return (
    <svg
      aria-hidden
      width={x + 10 * tasks.length}
      height={LINE_HEIGHT}
      className="absolute start-0 top-0 fill-none rtl:-scale-x-100"
    >
      <path
        d={railOf(depths, index, { left: LEFT, step: STEP, gap: round ? 9 : 7 })}
        className="stroke-foreground/20"
      />
      {round ? (
        // An arrow that goes round.
        <path
          d={`M${x + 4.5} ${MIDDLE}a4.5 4.5 0 1 1-1.3-3.2m1.3-2.3v2.6h-2.6`}
          className="stroke-foreground/70"
          strokeWidth={1.25}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        tasks.map(({ key, state }, i) => (
          <circle key={key} cx={x + 10 * i} cy={MIDDLE} r={2.75} className={DOTS[state]} />
        ))
      )}
    </svg>
  );
}

function TaskIcon({ task: { kind, thread } }: { readonly task: CrewTask }) {
  const providers = useAtomValue(providersIgnoringCheckedAtAtom(thread.environmentId));
  const own = thread.runtime?.providerInstanceId ?? thread.modelSelection.instanceId;
  const provider = providers.find(({ instanceId }) => instanceId === own);
  const className = "size-3 shrink-0 opacity-60";
  if (kind === "cloud") return <CloudIcon aria-hidden className={className} />;
  if (kind === "command") return <SquareTerminalIcon aria-hidden className={className} />;
  if (kind === "monitor") return <EyeIcon aria-hidden className={className} />;
  if (kind === "pull-request") return <GitPullRequestIcon aria-hidden className={className} />;
  if (kind === "goal" || kind === "loop" || !provider) return null;
  return (
    <ProviderInstanceIcon
      driverKind={provider.driver}
      displayName={resolveProviderInstanceDisplayName(provider)}
      acpRegistryIconUrl={provider.iconUrl}
      iconClassName={className}
    />
  );
}

/** The agents of one row, each on a line of its own while there is room. */
export function CrewLines(props: {
  readonly tasks: ReadonlyArray<CrewTask>;
  /** How many of them get a line. The others share one, which opens them all. */
  readonly lines: number;
  readonly opened: boolean;
  readonly onToggle: () => void;
  readonly onOpen: (task: CrewTask) => void;
  readonly now: number;
}) {
  const { tasks, opened, now } = props;
  const gt = useGT();
  const m = useMessages();
  const shown = opened ? tasks : tasks.slice(0, props.lines);
  const rest = tasks.slice(shown.length);
  const depths = [...shown.map(({ depth }) => depth), ...(rest.length > 0 ? [1] : [])];
  const row = (tone: string) =>
    cn(
      "relative flex h-7 w-full min-w-0 cursor-pointer items-center gap-2 rounded-md pe-2 text-start outline-none hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
      tone,
    );
  const titleOf = ({ kind, title }: CrewTask) => {
    if (kind === "loop") return gt`Next round of its loop`;
    return kind === "pull-request" ? gt`Watching pull request ${{ number: title }}` : title;
  };
  const time = ({ kind, state, since }: CrewTask): ReactNode => {
    if (kind === "goal") return null;
    if (state === "attention") return <T>Your turn</T>;
    if (state === "waiting") return <T>Waiting</T>;
    return since && formatElapsedDurationLabel(since, now, m);
  };
  return (
    <div role="list" className="relative pb-1">
      <span
        aria-hidden
        className="absolute start-5 -top-[11px] h-[11px] w-px bg-foreground/20"
      />
      {shown.map((task, index) => (
        <div key={task.key} role="listitem" data-crew-row={task.state}>
          <button
            type="button"
            title={titleOf(task)}
            onClick={() => props.onOpen(task)}
            style={{ paddingInlineStart: LEFT + STEP * (task.depth - 1) + TITLE }}
            className={row("text-[13px]")}
          >
            <Rail depths={depths} index={index} tasks={[task]} />
            <span
              data-quiet
              dir="auto"
              className={cn(
                "min-w-0 flex-1 truncate",
                task.kind === "goal" && "text-muted-foreground",
              )}
            >
              {titleOf(task)}
            </span>
            <TaskIcon task={task} />
            <span
              data-quiet
              className={cn(
                "shrink-0 text-xs tabular-nums empty:hidden",
                task.state === "attention" ? "text-warning" : "text-muted-foreground",
              )}
            >
              {time(task)}
            </span>
          </button>
        </div>
      ))}
      {props.lines >= tasks.length ? null : (
        <button
          type="button"
          aria-expanded={opened}
          onClick={props.onToggle}
          style={{
            paddingInlineStart:
              LEFT + TITLE + 10 * Math.max(0, Math.min(MOST_DOTS, rest.length) - 2),
          }}
          className={row("text-muted-foreground text-xs hover:text-foreground")}
        >
          {opened ? null : (
            <Rail depths={depths} index={shown.length} tasks={rest.slice(0, MOST_DOTS)} />
          )}
          <span data-quiet>
            {opened ? gt`Show less` : gt`${{ count: rest.length }} more`}
          </span>
        </button>
      )}
    </div>
  );
}

const familiesAtom = Atom.family((key: string) =>
  Atom.make((get) => {
    const loaded = new Set<string>();
    for (const [environmentId, id] of JSON.parse(key) as ReadonlyArray<[EnvironmentId, ThreadId]>) {
      get(threadFamilies.mountAtom(environmentId, id, "cockpit"));
      if (threadFamilyRead(get(threadFamilies.familyAtom(environmentId, id))) === "settled") {
        loaded.add(threadKeyOf({ environmentId, id }));
      }
    }
    return loaded;
  }),
);

/**
 * Brings in the agents that are done, which the server keeps back until someone asks for the
 * family. Answers with the families that are complete.
 */
export function useFamilies(agents: ReadonlyArray<EnvironmentThreadShell>): ReadonlySet<string> {
  const families = new Map(
    agents.map((agent) => [familyKeyOf(agent), [agent.environmentId, agent.lineage.rootThreadId]]),
  );
  return useAtomValue(familiesAtom(JSON.stringify([...families.values()].toSorted())));
}

const LIVE = ["running", "waiting", "paused"];

/** The workflow runs that have not ended, and whether one needs the user to go on. */
export function useRuns(environmentIds: Iterable<EnvironmentId>) {
  const key = JSON.stringify([...new Set(environmentIds)].toSorted());
  return useAtomValue(serverEnvironment.workflowsLiveAcross(key)).flatMap(
    ({ environmentId, result }) => {
      const live = Option.getOrUndefined(AsyncResult.value(result));
      const asked = new Set(live?.questions.map(({ runId }) => runId));
      return (live?.runs ?? [])
        .filter(({ status }) => LIVE.includes(status))
        .map((run) => ({
          environmentId,
          run,
          urgent: asked.has(run.runId) || (run.status === "paused" && run.resumesAt === null),
        }));
    },
  );
}
