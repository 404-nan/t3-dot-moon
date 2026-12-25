import { useAtomValue } from "@effect/atom-react";
import { scheduledTaskWorktreeBaseRef } from "@t3tools/client-runtime/scheduled-task-worktree";
import { clampManagedRuntimeMode } from "@t3tools/contracts";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { T, useGT } from "gt-react";
import { type KeyboardEvent, useState } from "react";

import { useEnvironmentSettings } from "../../hooks/useSettings";
import { cn } from "~/lib/utils";
import { providerInstanceEntriesFor } from "../../providerInstances";
import { useManagedPolicy } from "../../state/managedPolicy";
import { usePaginatedBranches } from "../../state/queries";
import { providersIgnoringCheckedAtAtom } from "../../state/server";
import { ProjectFavicon } from "../ProjectFavicon";
import { Button } from "../ui/button";
import {
  Select,
  SelectGroup,
  SelectGroupLabel,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import { Textarea } from "../ui/textarea";
import type { Captain } from "./captains.logic";
import { captainDefaultModel } from "./defaultModel";
import { PixelAvatar } from "./PixelAvatar";
import type { CardDraft, Routine } from "./routines";
import { useCaptainActions } from "./useCaptainActions";
import { CARD } from "./WorkCard";
import { captainOf, type Work } from "./WorkPanel";

type Project = Work["projects"][number];
/** Who gets a card: a captain in its own thread, or a new thread in a project. */
type Destination = { readonly id: string; readonly name: string } & (
  | { readonly captain: Captain; readonly project: null }
  | { readonly captain: null; readonly project: Project }
);

const toCaptain = (captain: Captain): Destination => ({
  id: captain.key,
  name: captain.thread.title,
  captain,
  project: null,
});
const toProject = (project: Project): Destination => ({
  id: `project:${project.environmentId}:${project.id}`,
  name: project.title,
  captain: null,
  project,
});

/** Where a card goes, or null when this editor can't show it. */
export function destinationOf(work: Work, routine: Routine): Destination | null {
  const captain = captainOf(work.board.captains, routine);
  if (captain) return toCaptain(captain);
  if (routine.task.threadId != null) return null;
  const project = work.projects.find(
    ({ environmentId, id }) =>
      environmentId === routine.environmentId && id === routine.task.projectId,
  );
  return project ? toProject(project) : null;
}

/** Writes a card, or rewrites `card`. */
export function CardEditor(props: {
  readonly work: Work;
  readonly card?: Routine;
  /** What a new card starts with. */
  readonly text?: string;
  /** Without it, the editor is a bar that stays. */
  readonly onClose?: () => void;
}) {
  const { work, card } = props;
  const at = card ? destinationOf(work, card) : null;
  const captains = work.board.captains.map(toCaptain);
  // A card keeps its project after that project is archived.
  const projects = work.projects
    .filter((project) => project.archivedAt == null || project === at?.project)
    .map(toProject);
  const [picked, setPicked] = useState(at?.id);
  const options = [...captains, ...projects];
  const to = options.find(({ id }) => id === picked) ?? options[0];
  if (to === undefined)
    return (
      <p className="px-1 text-sidebar-muted-foreground text-xs">
        <T>Add a project first. Then you can write down work for it.</T>
      </p>
    );
  return (
    <Editor {...props} to={to} captains={captains} projects={projects} onPick={setPicked} />
  );
}

function Editor(props: {
  readonly card?: Routine;
  readonly text?: string;
  readonly to: Destination;
  readonly captains: ReadonlyArray<Destination>;
  readonly projects: ReadonlyArray<Destination>;
  readonly onPick: (id: string) => void;
  readonly onClose?: () => void;
}) {
  const { card, to, onClose } = props;
  const gt = useGT();
  const { saveCard, startCard } = useCaptainActions();
  const [text, setText] = useState(card?.task.prompt ?? props.text ?? "");
  const [busy, setBusy] = useState(false);
  const target = useTarget(to);
  const ready = text.trim() !== "" && target !== null && !busy;

  const save = async (start: boolean) => {
    if (!ready) return;
    setBusy(true);
    const task = await saveCard({ ...target, prompt: text.trim() }, card?.task.id);
    setBusy(false);
    if (task === null) return;
    if (onClose && (card || start)) onClose();
    else setText("");
    if (start)
      await startCard({ environmentId: target.environmentId, task, timeZone: undefined });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") return onClose?.();
    // Enter breaks the line where there is no Shift to hold.
    if (event.key !== "Enter" || event.shiftKey || matchMedia("(pointer: coarse)").matches) return;
    event.preventDefault();
    void save(event.metaKey || event.ctrlKey);
  };

  const bar = onClose === undefined;
  const field = (
    <Textarea
      unstyled={bar}
      autoFocus={!bar || !!props.text}
      aria-label={gt`What to do`}
      placeholder={gt`What should get done?`}
      value={text}
      onChange={(event) => setText(event.target.value)}
      onKeyDown={onKeyDown}
      rows={bar ? 1 : 3}
      className={cn(
        "flex [&_textarea]:resize-none",
        bar ? "max-h-32 text-base sm:text-sm" : "max-h-60",
      )}
    />
  );
  const who = (
    <Select value={to.id} onValueChange={(next) => next && props.onPick(next)}>
      <SelectTrigger
        variant={bar ? "ghost" : "default"}
        aria-label={gt`Who does it`}
        className={cn("min-w-0", bar ? "max-w-60 rounded-full" : "w-full")}
      >
        <SelectValue>
          <Name of={to} />
        </SelectValue>
      </SelectTrigger>
      <SelectPopup>
        {[
          { label: gt`Moons`, all: props.captains },
          { label: gt`New thread in`, all: props.projects },
        ].map(({ label, all }) =>
          all.length === 0 ? null : (
            <SelectGroup key={label}>
              <SelectGroupLabel>{label}</SelectGroupLabel>
              {all.map((one) => (
                <SelectItem key={one.id} value={one.id}>
                  <Name of={one} />
                </SelectItem>
              ))}
            </SelectGroup>
          ),
        )}
      </SelectPopup>
    </Select>
  );

  if (bar)
    return (
      <div className="flex flex-col gap-2 rounded-[1.25rem] border border-foreground/10 bg-card p-2 pt-2.5 text-card-foreground has-[textarea:focus-visible]:border-foreground/30">
        {field}
        <div className="flex items-center gap-1.5">
          {who}
          <Button
            variant="ghost-muted"
            className="ms-auto rounded-full"
            disabled={!ready}
            onClick={() => void save(false)}
          >
            <T>Add</T>
          </Button>
          <Button
            className="rounded-full before:rounded-full"
            disabled={!ready}
            onClick={() => void save(true)}
          >
            <T>Start now</T>
          </Button>
        </div>
      </div>
    );
  return (
    <div className={cn(CARD, "flex flex-col gap-2 border-foreground/30 p-2")}>
      {field}
      {who}
      <div className="flex items-center gap-1.5">
        <Button size="compact" disabled={!ready} onClick={() => void save(false)}>
          {card ? gt`Save` : gt`Add`}
        </Button>
        <Button
          size="compact"
          variant="outline"
          disabled={!ready}
          onClick={() => void save(true)}
        >
          <T>Start now</T>
        </Button>
        <Button size="compact" variant="ghost" className="ms-auto" onClick={onClose}>
          <T>Close</T>
        </Button>
      </div>
    </div>
  );
}

function Name({ of }: { readonly of: Destination }) {
  const gt = useGT();
  return (
    <span className="flex min-w-0 items-center gap-2">
      {of.captain ? (
        <PixelAvatar look={of.captain.look} className="size-5 shrink-0" />
      ) : (
        <ProjectFavicon project={of.project} className="size-4" />
      )}
      <span className="min-w-0 truncate" dir="auto">
        {of.project?.isScratch ? gt`No project` : of.name}
      </span>
    </span>
  );
}

/** How a card runs there: a captain's own setup, or the project's defaults. Null while they load. */
function useTarget({ captain, project }: Destination): Omit<CardDraft, "prompt"> | null {
  const { environmentId } = captain ? captain.thread : project;
  const settings = useEnvironmentSettings(environmentId);
  const providers = useAtomValue(providersIgnoringCheckedAtAtom(environmentId));
  const policy = useManagedPolicy(environmentId);
  const worktree =
    project !== null &&
    resolveProjectSettings(settings, project.id, project).settings.defaultThreadEnvMode ===
      "worktree";
  const branches = usePaginatedBranches({
    environmentId,
    cwd: worktree ? project.workspaceRoot : null,
    query: "",
  });
  if (captain) {
    const { id: threadId, projectId, modelSelection, runtimeMode } = captain.thread;
    return {
      environmentId,
      threadId,
      projectId,
      modelSelection,
      runtimeMode,
      workspaceStrategy: { type: "root" },
    };
  }
  const modelSelection = captainDefaultModel(
    settings,
    project,
    providerInstanceEntriesFor(providers, settings, project.id),
  );
  if (modelSelection === null) return null;
  if (worktree && branches.data === null && branches.error === null) return null;
  return {
    environmentId,
    threadId: null,
    projectId: project.id,
    modelSelection,
    runtimeMode:
      clampManagedRuntimeMode(policy, settings.defaultRuntimeMode) ?? settings.defaultRuntimeMode,
    workspaceStrategy: worktree
      ? { type: "worktree", baseRef: scheduledTaskWorktreeBaseRef("", branches.refs) }
      : { type: "root" },
  };
}
