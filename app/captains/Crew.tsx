import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { resolveProviderInstanceDisplayName } from "@t3tools/client-runtime/state/provider-instance-display";
import { threadFamilyRead } from "@t3tools/client-runtime/state/threads";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import * as Option from "effect/Option";
import { AsyncResult, Atom } from "effect/reactivity";
import { T, useGT, useMessages } from "gt-react";
import { CloudIcon, EyeIcon, GitPullRequestIcon, SquareTerminalIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "~/lib/utils";
import { readLocalApi } from "../../localApi";
import { providersIgnoringCheckedAtAtom, serverEnvironment } from "../../state/server";
import { threadFamilies } from "../../state/threads";
import { formatElapsedDurationLabel } from "../../timestampFormat";
import { ProviderInstanceIcon } from "../chat/ProviderInstanceIcon";
import { threadKeyOf } from "./captains.logic";
import {
  type CrewState,
  type CrewTask,
  familyKeyOf,
  LINE_HEIGHT,
  railOf,
  runKeyOf,
} from "./crew.logic";
import type { Work } from "./WorkPanel";

const MIDDLE = LINE_HEIGHT / 2;

/**
 * Where the first dots stand, how much further in the next level is, from the middle of a dot to
 * its title, and how many dots one line takes. In a list the dots run under the middle of the icon
 * above them, and the titles start where the title above them starts. A card has no room for that.
 */
const IN_LIST = { left: 20.5, step: 20, title: 23.5, dots: 12 };
const IN_CARD = { left: 15.5, step: 14, title: 14, dots: 5 };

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
  readonly at: typeof IN_LIST;
}) {
  const { depths, index, tasks, at } = props;
  const x = at.left + at.step * (depths[index]! - 1);
  const round = tasks.length === 1 && ["goal", "loop"].includes(tasks[0]!.kind);
  return (
    <svg
      aria-hidden
      width={x + 10 * tasks.length}
      height={LINE_HEIGHT}
      className="absolute start-0 top-0 fill-none rtl:-scale-x-100"
    >
      <path
        d={railOf(depths, index, { ...at, gap: round ? 9 : 7 })}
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
  const className = "size-3 shrink-0 opacity-60 @max-[13rem]:hidden";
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

/** Stands where a row says what its agent does. This one stopped without saying anything. */
export function Silent({ since, now }: { readonly since: string; readonly now: number }) {
  const gt = useGT();
  const m = useMessages();
  return (
    <span className="text-warning">
      {gt`Silent for ${{ time: formatElapsedDurationLabel(since, now, m) }}`}
    </span>
  );
}

/** The agents of one row or card, each on a line of its own while there is room. */
export function CrewLines(props: {
  readonly tasks: ReadonlyArray<CrewTask>;
  /** How many of them get a line. The others share one, which opens them all. */
  readonly lines: number;
  readonly opened: boolean;
  readonly onToggle: () => void;
  readonly open: (thread: EnvironmentThreadShell) => void;
  readonly now: number;
  readonly inCard?: boolean;
}) {
  const { tasks, opened, now, inCard } = props;
  const at = inCard ? IN_CARD : IN_LIST;
  const gt = useGT();
  const m = useMessages();
  const shown = opened ? tasks : tasks.slice(0, props.lines);
  const rest = tasks.slice(shown.length);
  const dots = rest.slice(0, at.dots);
  const depths = [...shown.map(({ depth }) => depth), ...(rest.length > 0 ? [1] : [])];
  const row = (tone: string) =>
    cn(
      "relative flex h-7 w-full min-w-0 cursor-pointer items-center gap-2 rounded-md text-start outline-none hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
      inCard ? "pe-3" : "pe-2",
      tone,
    );
  const titleOf = ({ kind, title }: CrewTask) => {
    if (kind === "loop") return gt`Next round of its loop`;
    return kind === "pull-request" ? gt`Watching pull request ${{ number: title }}` : title;
  };
  const time = ({ kind, state, since, silent }: CrewTask): ReactNode => {
    if (kind === "goal") return null;
    if (silent) return <Silent since={silent} now={now} />;
    if (state === "attention") return <T>Your turn</T>;
    if (state === "waiting") return <T>Waiting</T>;
    return since && formatElapsedDurationLabel(since, now, m);
  };
  return (
    <div role="list" className="@container relative pb-1">
      {inCard ? null : (
        <span
          aria-hidden
          className="absolute start-5 -top-[11px] h-[11px] w-px bg-foreground/20"
        />
      )}
      {shown.map((task, index) => (
        <div key={task.key} role="listitem" data-crew-row={task.state}>
          <button
            type="button"
            data-quiet
            title={titleOf(task)}
            onClick={() =>
              task.url
                ? void readLocalApi()?.shell.openExternal(task.url)
                : props.open(task.thread)
            }
            style={{ paddingInlineStart: at.left + at.step * (task.depth - 1) + at.title }}
            className={row("text-[13px]")}
          >
            <Rail depths={depths} index={index} tasks={[task]} at={at} />
            <span
              dir="auto"
              className={cn(
                "min-w-0 flex-1 truncate",
                task.kind === "goal" && "text-muted-foreground",
                task.state === "attention" && "@max-[13rem]:text-warning",
              )}
            >
              {titleOf(task)}
            </span>
            <TaskIcon task={task} />
            <span
              className={cn(
                "shrink-0 text-xs tabular-nums empty:hidden",
                task.state === "attention"
                  ? "text-warning @max-[13rem]:sr-only"
                  : "text-muted-foreground @max-[13rem]:hidden",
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
          data-quiet
          aria-expanded={opened}
          onClick={props.onToggle}
          style={{ paddingInlineStart: at.left + Math.max(at.title, 10 * dots.length + 3.5) }}
          className={row("text-muted-foreground text-xs hover:text-foreground")}
        >
          {opened ? null : (
            <Rail depths={depths} index={shown.length} tasks={dots} at={at} />
          )}
          <span className="truncate">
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

/** The workflow runs that have not ended, as the rows and the cards show them. */
export function useFlows({ threads, crews, now }: Work) {
  const m = useMessages();
  const navigate = useNavigate();
  const machines = [...new Set(threads.map(({ environmentId }) => environmentId))].toSorted();
  return useAtomValue(serverEnvironment.workflowsLiveAcross(JSON.stringify(machines))).flatMap(
    ({ environmentId, result }) => {
      const live = Option.getOrUndefined(AsyncResult.value(result));
      const asked = new Set(live?.questions.map(({ runId }) => runId));
      return (live?.runs ?? [])
        .filter(({ status }) => LIVE.includes(status))
        .map((run) => {
          const key = runKeyOf(environmentId, run.runId);
          return {
            key,
            title: run.title,
            time: formatElapsedDurationLabel(run.startedAt, now, m),
            line: run.progress?.step?.name ?? run.detail,
            tasks: crews.get(key)?.tasks ?? [],
            /** It goes on only once the user does something. */
            urgent: asked.has(run.runId) || (run.status === "paused" && run.resumesAt === null),
            onClick: () =>
              void navigate({ to: "/workflows", search: { env: environmentId, run: run.runId } }),
          };
        });
    },
  );
}

export type Flow = ReturnType<typeof useFlows>[number];
