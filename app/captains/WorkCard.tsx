import { useGT } from "gt-react";
import { WorkflowIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

import { cn } from "~/lib/utils";
import { PresenceBadge } from "./CaptainCard";
import { CrewLines, type Flow } from "./Crew";
import { type CrewTask, shareLines } from "./crew.logic";
import type { Work } from "./WorkPanel";

export const CARD = "rounded-xl border bg-card text-card-foreground";
/** The agents a card names. One more than that shows too, as its line would only say "1 more". */
const NAMED = 3;

/** A piece of work on the board or the map, with the agents it runs. */
export function WorkCard(props: {
  readonly work: Work;
  readonly title: string | undefined;
  readonly urgent: boolean;
  readonly tasks: ReadonlyArray<CrewTask>;
  readonly onClick: () => void;
  /** Leaves room for something that sits on the lower edge of the card. */
  readonly footed?: boolean;
  readonly children: ReactNode;
}) {
  const { work, tasks } = props;
  const [opened, setOpened] = useState(false);
  return (
    <div
      className={cn(CARD, "min-w-0", props.urgent ? "border-warning" : "border-sidebar-border")}
    >
      <button
        type="button"
        title={props.title}
        onClick={props.onClick}
        className={cn(
          "block w-full min-w-0 cursor-pointer rounded-[inherit] p-3 text-left outline-none hover:bg-sidebar-row-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
          props.footed && tasks.length === 0 && "pb-4",
        )}
      >
        {props.children}
      </button>
      {tasks.length === 0 ? null : (
        // A press here is for the agent, and does not pick up the card.
        <div
          className={props.footed ? "pb-3" : undefined}
          onPointerDown={(event) => event.stopPropagation()}
        >
          <CrewLines
            inCard
            tasks={tasks}
            lines={shareLines([tasks.length], NAMED)[0]!}
            opened={opened}
            onToggle={() => setOpened(!opened)}
            open={work.open}
            now={work.now}
          />
        </div>
      )}
    </div>
  );
}

/** What a card said last, what it waits for, and since when. */
export function CardEnd(props: {
  /** Null on a card where nothing goes on. */
  readonly words: ReactNode;
  /** Gets a line of its own, and the time with it. */
  readonly note: string | null;
  readonly urgent: boolean;
  readonly time: ReactNode;
}) {
  const { words, note } = props;
  const time = <span className="shrink-0 tabular-nums">{props.time}</span>;
  return (
    <span className="block text-sidebar-muted-foreground text-xs">
      {words === null ? null : (
        <span className="mt-1.5 flex items-end gap-2">
          <span className="line-clamp-2 min-h-4 min-w-0 flex-1" dir="auto">
            {words}
          </span>
          {note ? null : time}
        </span>
      )}
      {note ? (
        <span className="mt-2 flex gap-2">
          <span
            className={cn("min-w-0 flex-1 truncate", props.urgent && "font-medium text-warning")}
          >
            {note}
          </span>
          {time}
        </span>
      ) : null}
    </span>
  );
}

/** A run of a workflow. No thread owns it, so a click opens the run itself. */
export function FlowCard({ work, flow }: { readonly work: Work; readonly flow: Flow }) {
  const gt = useGT();
  return (
    <WorkCard
      work={work}
      title={flow.title}
      urgent={flow.urgent}
      tasks={flow.tasks}
      onClick={flow.onClick}
    >
      <span className="flex items-center gap-2">
        <WorkflowIcon aria-hidden className="size-4 shrink-0 opacity-70" />
        <span className="line-clamp-2 min-w-0 flex-1 font-medium text-sm" dir="auto">
          {flow.title}
        </span>
        <PresenceBadge presence={flow.urgent ? "attention" : "working"} />
      </span>
      <CardEnd
        words={flow.line}
        note={flow.urgent ? gt`Your turn` : null}
        urgent={flow.urgent}
        time={flow.time}
      />
    </WorkCard>
  );
}
