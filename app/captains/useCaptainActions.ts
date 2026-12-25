import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import {
  type AtomCommandResult,
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type {
  EnvironmentId,
  ModelSelection,
  ProjectId,
  RuntimeMode,
  ScheduledTask,
  ThreadGroup,
  ThreadId,
} from "@t3tools/contracts";
import { msg, useMessages } from "gt-react";

import { newMessageId, newThreadId, randomUUID } from "../../lib/utils";
import { readEnvironmentThreadGroupsEnabled, readThreadShells } from "../../state/entities";
import { projectEnvironment } from "../../state/projects";
import { serverEnvironment } from "../../state/server";
import { threadEnvironment } from "../../state/threads";
import { useAtomCommand } from "../../state/use-atom-command";
import { useOrchestrationCommand } from "../../state/use-orchestration-command";
import { stackedThreadToast, toastManager } from "../ui/toast";
import {
  type Captain,
  captainBrief,
  captainGroup,
  type CaptainLook,
  type CaptainTraits,
  crewNote,
  handoffNote,
  projectNote,
  type Section,
  sectionKeyOf,
} from "./captains.logic";
import { showMove } from "./pendingMoves";
import { type CardDraft, cardTask, type Routine, type RoutineDraft, routineSchedule } from "./routines";

type Thread = EnvironmentThreadShell;
type NamedTraits = CaptainTraits & { readonly name: string };

export interface NewCaptain extends NamedTraits {
  readonly job: string;
  readonly environmentId: EnvironmentId;
  readonly machine: string;
  /** Null gives the captain a folder of its own. */
  readonly project: { readonly id: ProjectId; readonly title: string } | null;
  readonly modelSelection: ModelSelection;
  readonly runtimeMode: RuntimeMode;
  readonly routine: { readonly draft: RoutineDraft; readonly label: string } | null;
}

const QUIET = { reportFailure: false } as const;

const membersOf = (groupId: string) =>
  readThreadShells().filter((thread) => thread.group?.id === groupId);

export function useCaptainActions() {
  const m = useMessages();
  const setGroup = useOrchestrationCommand(threadEnvironment.setGroup, QUIET);
  const setAutoSettle = useOrchestrationCommand(threadEnvironment.setAutoSettle, QUIET);
  const updateMetadata = useOrchestrationCommand(threadEnvironment.updateMetadata, QUIET);
  const startTurn = useOrchestrationCommand(threadEnvironment.startTurn, QUIET);
  const interruptTurn = useOrchestrationCommand(threadEnvironment.interruptTurn, QUIET);
  const pin = useOrchestrationCommand(threadEnvironment.pin, QUIET);
  const unpin = useOrchestrationCommand(threadEnvironment.unpin, QUIET);
  const openScratch = useAtomCommand(projectEnvironment.openScratch, QUIET);
  const moveWorkspace = useAtomCommand(projectEnvironment.moveThreadWorkspace, QUIET);
  const updateSettings = useAtomCommand(serverEnvironment.updateSettings, QUIET);
  const upsertTask = useAtomCommand(serverEnvironment.upsertScheduledTask, QUIET);
  const setTaskEnabled = useAtomCommand(serverEnvironment.setScheduledTaskEnabled, QUIET);
  const runTask = useAtomCommand(serverEnvironment.runScheduledTaskNow, QUIET);
  const deleteTask = useAtomCommand(serverEnvironment.deleteScheduledTask, QUIET);

  /** True when the command landed; a failure shows a toast. */
  const sayFailed = (title: string, reason: string | null | undefined) =>
    toastManager.add(
      stackedThreadToast({
        type: "error",
        title: m(title),
        description: reason?.startsWith("Runtime request")
          ? m(msg("The question is already closed. Write to the thread instead."))
          : (reason ?? m(msg("Check the connection to that machine and try again."))),
      }),
    );

  const landed = (title: string, result: AtomCommandResult<unknown, unknown>): boolean => {
    if (result._tag === "Success") return true;
    if (!isAtomCommandInterrupted(result))
      sayFailed(title, thrownErrorMessage(squashAtomCommandFailure(result), m));
    return false;
  };

  /** Sends a message into a thread, which starts a run. */
  const say = async (thread: Thread, text: string, failed: string) =>
    landed(
      failed,
      await startTurn({
        environmentId: thread.environmentId,
        input: {
          threadId: thread.id,
          message: { messageId: newMessageId(), role: "user", text, attachments: [] },
          modelSelection: thread.modelSelection,
          runtimeMode: thread.runtimeMode,
          interactionMode: thread.interactionMode,
        },
      }),
    );

  const enableGroups = async (environmentId: EnvironmentId, failed: string) =>
    readEnvironmentThreadGroupsEnabled(environmentId) ||
    landed(
      failed,
      await updateSettings({ environmentId, input: { patch: { threadGroupsEnabled: true } } }),
    );

  const regroup = async (
    changes: ReadonlyArray<{ readonly thread: Thread; readonly group: ThreadGroup | null }>,
  ): Promise<boolean> => {
    const failed = msg("Could not update the sidebar");
    const settle = changes.map(({ thread, group }) => showMove(thread, { group }));
    for (const environmentId of new Set(changes.map(({ thread }) => thread.environmentId)))
      if (!(await enableGroups(environmentId, failed))) {
        for (const done of settle) done(false);
        return false;
      }
    const results = await Promise.all(
      changes.map(async ({ thread, group }, index) => {
        const result = await setGroup({
          environmentId: thread.environmentId,
          input: { threadId: thread.id, group, expectedGroup: thread.group ?? null },
        });
        settle[index]!(result._tag === "Success");
        return result;
      }),
    );
    const failure = results.find((result) => result._tag === "Failure");
    return failure === undefined || landed(failed, failure);
  };

  /** Writes a captain's group to it and its crew, so every client names the group alike. */
  const writeCaptain = (thread: Thread, traits: NamedTraits) => {
    const group = captainGroup(thread.id, traits);
    const crew = membersOf(group.id).filter((member) => member.id !== thread.id);
    return regroup([thread, ...crew].map((member) => ({ thread: member, group })));
  };

  const setPinned = async (thread: Thread, pinned: boolean) => {
    if ((thread.pinnedAt != null) === pinned) return true;
    const settle = showMove(thread, { pinnedAt: pinned ? new Date().toISOString() : null });
    const result = await (pinned ? pin : unpin)({
      environmentId: thread.environmentId,
      input: { threadId: thread.id },
    });
    settle(result._tag === "Success");
    return landed(msg("Could not move the moon"), result);
  };

  const addRoutine = async (
    thread: Pick<
      Thread,
      "environmentId" | "id" | "projectId" | "title" | "modelSelection" | "runtimeMode"
    >,
    draft: RoutineDraft,
  ) =>
    landed(
      msg("Could not save the routine"),
      await upsertTask({
        environmentId: thread.environmentId,
        input: {
          title: `${thread.title}: ${draft.prompt.split(/[.\n]/u)[0]!.slice(0, 60)}`,
          prompt: draft.prompt,
          enabled: true,
          schedule: routineSchedule(draft),
          projectId: thread.projectId,
          threadId: thread.id,
          threadMode: "continue",
          sendMode: "queue",
          workspaceStrategy: { type: "root" },
          modelSelection: thread.modelSelection,
          runtimeMode: thread.runtimeMode,
          interactionMode: "default",
        },
      }),
    );

  const onTask =
    (
      command: (value: {
        environmentId: EnvironmentId;
        input: { id: ScheduledTask["id"] };
      }) => Promise<AtomCommandResult<unknown, unknown>>,
      failed: string = msg("Could not update the routine"),
    ) =>
    async ({ environmentId, task }: Routine) =>
      landed(failed, await command({ environmentId, input: { id: task.id } }));

  /** Puts a card on the board, or changes the one with this id. Null when that failed. */
  const saveCard = async (
    draft: CardDraft,
    id?: ScheduledTask["id"],
  ): Promise<ScheduledTask | null> => {
    const result = await upsertTask({
      environmentId: draft.environmentId,
      input: { ...cardTask(draft), ...(id === undefined ? {} : { id }) },
    });
    landed(msg("Could not save the card"), result);
    return result._tag === "Success" ? result.value.task : null;
  };

  /** Runs it once, now. The server also answers for a run that failed, with the reason on the task. */
  const runNow =
    (failed: string) =>
    async ({ environmentId, task }: Routine): Promise<boolean> => {
      const result = await runTask({ environmentId, input: { id: task.id } });
      if (!landed(failed, result) || result._tag === "Failure") return false;
      const { lastRunStatus, lastRunError } = result.value.task;
      if (lastRunStatus !== "failed") return true;
      sayFailed(failed, lastRunError);
      return false;
    };

  /** Starts a card. The thread it starts takes its place on the board, so the card goes. */
  const startCard = async (card: Routine) => {
    if (!(await runNow(msg("Could not start the card"))(card))) return false;
    return onTask(deleteTask, msg("The work started, but the card is still there"))(card);
  };

  const create = async (input: NewCaptain): Promise<ThreadId | null> => {
    const { environmentId, modelSelection, runtimeMode } = input;
    const failed = msg("Could not create the moon");
    // The server puts each thread an agent launches in the agent's own group, while groups are on.
    if (!(await enableGroups(environmentId, failed))) return null;
    let projectId = input.project?.id;
    if (projectId === undefined) {
      const scratch = await openScratch({ environmentId, input: {} });
      if (scratch._tag === "Failure") {
        landed(failed, scratch);
        return null;
      }
      projectId = scratch.value.id;
    }
    const threadId = newThreadId();
    const started = await startTurn({
      environmentId,
      input: {
        threadId,
        message: {
          messageId: newMessageId(),
          role: "user",
          text: captainBrief({
            threadId,
            traits: input,
            job: input.job,
            machine: input.machine,
            project: input.project?.title ?? null,
            routine: input.routine?.label ?? null,
          }),
          attachments: [],
        },
        modelSelection,
        runtimeMode,
        interactionMode: "default",
        bootstrap: {
          createThread: {
            projectId,
            title: input.name,
            modelSelection,
            runtimeMode,
            interactionMode: "default",
            branch: null,
            worktreePath: null,
            createdAt: new Date().toISOString(),
            group: captainGroup(threadId, input),
          },
        },
      },
    });
    if (!landed(failed, started)) return null;
    // The thread exists from here on, so open it even when a later step fails and says so.
    if (input.tile)
      landed(msg("Could not make a big tile"), await pin({ environmentId, input: { threadId } }));
    landed(
      msg("The moon may settle when idle"),
      await setAutoSettle({ environmentId, input: { threadId, enabled: false } }),
    );
    if (input.routine)
      await addRoutine(
        {
          environmentId,
          id: threadId,
          projectId,
          title: input.name,
          modelSelection,
          runtimeMode,
        },
        input.routine.draft,
      );
    return threadId;
  };

  const edit = async (captain: Captain, next: NamedTraits): Promise<boolean> => {
    const { thread } = captain;
    if (next.name !== thread.title) {
      const renamed = await updateMetadata({
        environmentId: thread.environmentId,
        input: { threadId: thread.id, title: next.name },
      });
      if (!landed(msg("Could not rename the moon"), renamed)) return false;
    }
    // Together, so a captain that moves between the top and a section does not stop halfway.
    const [grouped, pinned] = await Promise.all([
      writeCaptain(thread, next),
      setPinned(thread, next.tile),
    ]);
    if (!grouped || !pinned) return false;
    if (next.direct !== captain.direct)
      await say(thread, crewNote(next.direct, m), msg("The moon changed, but could not be told"));
    return true;
  };

  /** Moves a captain and its routines to another project, or to a folder of its own. */
  const changeProject = async (
    { thread }: Captain,
    from: string | null,
    to: NewCaptain["project"],
  ): Promise<boolean> => {
    const { environmentId } = thread;
    const moved = await moveWorkspace({
      environmentId,
      input: {
        threadId: thread.id,
        target: to === null ? { type: "scratch" } : { type: "project", projectId: to.id },
      },
    });
    if (!landed(msg("Could not change the project"), moved)) return false;
    await say(
      thread,
      projectNote(
        {
          threadId: thread.id,
          from: { project: from, folder: thread.worktreePath },
          to: to?.title ?? null,
        },
        m,
      ),
      msg("The moon moved, but could not be told"),
    );
    return true;
  };

  /** Makes an existing thread a captain. With a job, it gets the same brief as a new one. */
  const promote = async (
    thread: Thread,
    traits: NamedTraits,
    brief: { readonly job: string; readonly machine: string; readonly project: string | null },
  ): Promise<boolean> => {
    if (!(await edit({ ...traits, key: "", thread, workers: [] }, traits))) return false;
    landed(
      msg("The moon may settle when idle"),
      await setAutoSettle({
        environmentId: thread.environmentId,
        input: { threadId: thread.id, enabled: false },
      }),
    );
    if (brief.job.length === 0) return true;
    return say(
      thread,
      captainBrief({ threadId: thread.id, traits, ...brief, routine: null }),
      msg("Could not send the job"),
    );
  };

  const placeCaptain = (captain: Captain, place: Pick<CaptainTraits, "tile" | "section">) =>
    edit(captain, { ...captain, ...place, name: captain.thread.title });

  /** Puts threads in a section, new or not, or back in Chats. */
  const moveThreads = (
    threads: ReadonlyArray<Thread>,
    section: (Pick<Section, "name" | "group"> & { readonly icon?: CaptainLook | undefined }) | null,
  ) => {
    const group =
      section === null
        ? null
        : (section.group ?? {
            id: randomUUID(),
            name: section.name,
            ...(section.icon ? { icon: { kind: "lucide" as const, ...section.icon } } : {}),
          });
    return regroup(threads.map((thread) => ({ thread, group })));
  };

  const handOver = (threads: ReadonlyArray<Thread>, { thread }: Captain) =>
    say(thread, handoffNote(thread, threads, m), msg("Could not hand the work over"));

  /** Gets a thread that stopped or finished going again. */
  const resume = (thread: Thread) =>
    say(thread, m(msg("Continue.")), msg("Could not get the thread going again"));

  const stop = async (thread: Thread) =>
    landed(
      msg("Could not stop the thread"),
      await interruptTurn({
        environmentId: thread.environmentId,
        input: { threadId: thread.id },
      }),
    );

  /**
   * Gives threads to a captain, as if it had launched them. The captain only hears of it when the
   * user says so: a message starts a run, and a slip of the mouse should not.
   */
  const joinCrew = async (threads: ReadonlyArray<Thread>, captain: Captain) => {
    if (!(await regroup(threads.map((thread) => ({ thread, group: captain.thread.group! })))))
      return;
    const name = captain.thread.title;
    const id = toastManager.add({
      type: "success",
      title: m(msg`Moved under ${{ name }}`),
      description: m(msg("Should it take over the work too?")),
      timeout: 10_000,
      actionProps: {
        children: m(msg("Hand over")),
        onClick: () => {
          toastManager.close(id);
          void handOver(threads, captain);
        },
      },
    });
  };

  /** Renames or recolors a section for every member, also those a filter or the archive hides. */
  const editSection = async (section: Section, name: string, icon: ThreadGroup["icon"]) => {
    const ids = new Set(
      section.threads.flatMap((thread) => thread.group?.id ?? []).concat(section.group?.id ?? []),
    );
    const members = readThreadShells().filter((thread) => ids.has(thread.group?.id ?? ""));
    const moved = await regroup(
      members.map((thread) => ({
        thread,
        group: { id: thread.group!.id, name, ...(icon ? { icon } : {}) },
      })),
    );
    if (sectionKeyOf(name) !== section.key || name !== section.name)
      for (const captain of section.captains)
        await placeCaptain(captain, { tile: false, section: name });
    return moved;
  };

  const dissolveSection = async (section: Section) => {
    const ids = new Set(
      section.threads.flatMap((thread) => thread.group?.id ?? []).concat(section.group?.id ?? []),
    );
    const members = readThreadShells().filter((thread) => ids.has(thread.group?.id ?? ""));
    const moved = await moveThreads(members, null);
    for (const captain of section.captains)
      await placeCaptain(captain, { tile: false, section: null });
    return moved;
  };

  /** Turns a captain into an ordinary thread, in a plain group with its crew if it has one. */
  const retire = async (captain: Captain) => {
    const { thread } = captain;
    const members = membersOf(thread.group!.id);
    const group =
      members.length > 1 ? { ...thread.group!, id: randomUUID(), name: thread.title } : null;
    if (!(await regroup(members.map((member) => ({ thread: member, group }))))) return;
    await setPinned(thread, false);
    await setAutoSettle({
      environmentId: thread.environmentId,
      input: { threadId: thread.id, enabled: true },
    });
  };

  return {
    landed,
    create,
    edit,
    changeProject,
    placeCaptain,
    promote,
    joinCrew,
    moveThreads,
    editSection,
    dissolveSection,
    retire,
    resume,
    stop,
    saveCard,
    startCard,
    deleteCard: onTask(deleteTask, msg("Could not delete the card")),
    addRoutine,
    runRoutine: runNow(msg("Could not run the routine")),
    deleteRoutine: onTask(deleteTask),
    toggleRoutine: async ({ environmentId, task }: Routine) =>
      landed(
        msg("Could not update the routine"),
        await setTaskEnabled({ environmentId, input: { id: task.id, enabled: !task.enabled } }),
      ),
  };
}
