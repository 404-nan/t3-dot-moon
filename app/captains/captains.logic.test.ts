import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { EnvironmentId, type ScheduledTask, ThreadGroup, ThreadId } from "@t3tools/contracts";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "vite-plus/test";

import {
  arrangeSidebar,
  askOf,
  BOARD_COLUMNS,
  boardMove,
  boardPlace,
  canBeUnread,
  captainBrief,
  captainGroup,
  captainPresenceOf,
  crewNote,
  doingNow,
  handoffNote,
  homeRows,
  orderSections,
  parseCaptainGroupName,
  partitionSidebar,
  placeBefore,
  previewText,
  projectNote,
  silentSince,
  sortThreads,
  threadKeyOf,
  threadPresence,
  waitingThread,
  workBoard,
  workTree,
  WORKING_KEY,
} from "./captains.logic";
import skill from "./SKILL.md?raw";
import skillBrief from "./brief.md?raw";
import skillChief from "./chief.md?raw";
import { defaultRoutine, isCard, plannedRuns, routineSchedule } from "./routines";
import { SPRITES } from "./sprites";
import { startersIn } from "./starters";

const NOW = "2026-12-20T12:00:00.000Z";
const LATER = "2026-12-20T13:00:00.000Z";

const thread = (id: string, extra: Record<string, unknown> = {}) =>
  ({
    id,
    environmentId: "mac",
    title: id,
    lineage: { parentThreadId: null, relationshipToParent: null },
    delegatedFrom: null,
    archivedAt: null,
    deletedAt: null,
    settledOverride: null,
    snoozedUntil: null,
    snoozedAt: null,
    pinnedAt: null,
    latestRun: null,
    runtime: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...extra,
  }) as unknown as EnvironmentThreadShell;

const working = { latestRun: { runId: "r", status: "running" }, runtime: { status: "running" } };
const traits = {
  name: "studio",
  role: "Edits and sound",
  look: { name: "clapperboard", color: "purple" as const },
  section: null as string | null,
  direct: false,
};
const captain = (id: string, section: string | null = null, extra = {}) =>
  thread(id, { group: captainGroup(ThreadId.make(id), { ...traits, section }), ...extra });
const crew = { group: captainGroup(ThreadId.make("cap"), traits) };
const growth = { group: { id: "g1", name: "Growth" } };
const ids = (threads: ReadonlyArray<EnvironmentThreadShell>) => threads.map((t) => t.id);
const partition = (
  threads: EnvironmentThreadShell[],
  options: Partial<Parameters<typeof partitionSidebar>[1]> = {},
) => partitionSidebar(threads, { now: NOW, showsInWorking: () => false, ...options });

describe("captains", () => {
  it("reads a captain back from its group", () => {
    expect(partition([captain("cap", "Growth")]).captains[0]).toMatchObject({
      role: "Edits and sound",
      look: traits.look,
      section: "Growth",
      tile: false,
    });
  });

  it("shows a pinned captain as a tile, out of its section", () => {
    const [cap] = partition([captain("cap", "Growth", { pinnedAt: NOW })]).captains;
    expect(cap).toMatchObject({ tile: true, section: null });
  });

  it("lists pinned captains in pin order, then the others by age", () => {
    const { captains } = partition([
      captain("young", null, { createdAt: LATER }),
      captain("old"),
      captain("second", null, { pinnedAt: NOW, pinOrderKey: "b" }),
      captain("first", null, { pinnedAt: LATER, pinOrderKey: "a", createdAt: LATER }),
    ]);
    expect(ids(captains.map((cap) => cap.thread))).toEqual(["first", "second", "old", "young"]);
  });

  it("accepts group names that agents write by hand", () => {
    expect(parseCaptainGroupName("marketing")).toEqual({
      title: "marketing",
      role: "",
      section: null,
      direct: false,
    });
    expect(parseCaptainGroupName("marketing @ Growth")).toMatchObject({ section: "Growth" });
  });

  it("always writes a group the server accepts", () => {
    const long = "x: y @ z ".repeat(30);
    const group = captainGroup(ThreadId.make("mcp:1"), {
      ...traits,
      name: long,
      role: long,
      section: long,
    });
    expect(() => Schema.decodeUnknownSync(ThreadGroup)(group)).not.toThrow();
    expect(group.id).toBe("captain-mcp-1");
    expect(parseCaptainGroupName(group.name).role).not.toBe("");
  });

  it.each([
    { role: "Passes work on", section: "Growth", name: "chief: Passes work on → you @ Growth" },
    { role: "", section: null, name: "chief: → you" },
  ])("writes in $name that its crew answers the user", ({ role, section, name }) => {
    const group = captainGroup(ThreadId.make("chief"), {
      ...{ ...traits, name: "chief", role, section, direct: true },
    });
    expect(group.name).toBe(name);
    expect(parseCaptainGroupName(name)).toEqual({ title: "chief", role, section, direct: true });
  });

  it("keeps the mark out of a subtitle, and only takes it at the end of one", () => {
    const named = (role: string, direct: boolean) =>
      captainGroup(ThreadId.make("chief"), { ...traits, name: "chief", role, direct }).name;
    expect(named("Passes work on → you", true)).toBe("chief: Passes work on → you");
    expect(named("Passes work on → you", false)).toBe("chief: Passes work on");
    expect(named("x".repeat(60), true)).toBe(`chief: ${"x".repeat(32)} → you`);
    expect(parseCaptainGroupName("chief: → you first").direct).toBe(false);
  });

  it("nests its crew from any machine, and leaves finished ones in Settled", () => {
    const { captains, heldKeys } = partition([
      captain("cap"),
      thread("here", crew),
      thread("there", { ...crew, environmentId: "server" }),
      thread("done", { ...crew, settledOverride: "settled" }),
    ]);
    expect(ids(captains[0]!.workers)).toEqual(["here", "there"]);
    expect(heldKeys.size).toBe(3);
  });

  it("keeps an archived captain's crew together under its name", () => {
    const { sections } = partition([captain("cap", null, { archivedAt: NOW }), thread("a", crew)]);
    expect(sections).toMatchObject([{ name: "studio", threads: [{ id: "a" }] }]);
  });

  it("tells the captain its own group and every look", () => {
    const threadId = ThreadId.make("cap");
    const brief = captainBrief({
      threadId,
      traits,
      job: "Edit videos",
      machine: "Mac",
      project: null,
      routine: null,
    });
    expect(brief).toContain(JSON.stringify(captainGroup(threadId, traits)));
    expect(brief).toContain(SPRITES.map(({ icon }) => icon).join(", "));
  });

  it("tells the captain where others send results", () => {
    const brief = captainBrief({
      threadId: ThreadId.make("cap-7"),
      traits,
      job: "Edit videos",
      machine: "Mac",
      project: null,
      routine: null,
    });
    expect(brief).toContain("send the result to thread cap-7 ");
  });

  it("asks the captain to write in the user's language", () => {
    const input = {
      threadId: ThreadId.make("cap"),
      traits,
      job: "Edit videos",
      machine: "Mac",
      project: null,
      routine: null,
    };
    expect(captainBrief(input, "ja")).toContain("sections and cards, in Japanese.");
    expect(captainBrief(input, "en")).not.toContain("Write to them, and name");
  });

  it("asks a captain to take over threads, and names the machine only when it is another", () => {
    const mac = EnvironmentId.make("mac");
    const note = handoffNote({ environmentId: mac }, [
      { environmentId: mac, id: ThreadId.make("t-1"), title: 'Fix "login"' },
      { environmentId: EnvironmentId.make("vps"), id: ThreadId.make("t-2"), title: "Ship" },
    ]);
    expect(note).toContain('- "Fix \\"login\\"" (thread t-1)\n');
    expect(note).toContain('- "Ship" (thread t-2, environmentId vps)\n');
  });

  it.each([
    {
      project: null,
      place: "with no project. The current folder is yours; keep your files here.",
      notes: "CAPTAIN.md in this folder",
    },
    {
      project: "Web shop",
      place: "in the project Web shop.",
      notes: "~/.t3-captains/<its group id>/CAPTAIN.md, outside the repository",
    },
  ])("gives agents the app's own brief in the skill, for project $project", (home) => {
    const threadId = ThreadId.make("THREAD_ID");
    const blank = { ...traits, name: "NAME", role: "ROLE" };
    const input = { threadId, traits: blank, job: "JOB", machine: "MACHINE", routine: null };
    const group = captainGroup(threadId, blank);
    const brief = captainBrief({ ...input, project: home.project }, "ja")
      .replace(JSON.stringify(group), "GROUP")
      .replace("Japanese", "LANGUAGE")
      .replace(group.id, "<its group id>");
    expect(skillBrief.replace("PLACE", home.place).replace("NOTES", home.notes)).toBe(`${brief}\n`);
    expect(skill).toContain(home.place);
    expect(skill).toContain(home.notes);
  });

  it("tells a captain that only passes work on so, in the skill too", () => {
    const input = {
      threadId: ThreadId.make("cap"),
      traits: { ...traits, direct: true },
      job: "Pass it on",
      machine: "Mac",
      project: null,
      routine: null,
    };
    expect(captainBrief(input)).toContain(`\n\n${skillChief}\n## Work with the other moons`);
    expect(captainBrief(input)).not.toContain("## Run a crew");
    expect(crewNote(true)).toContain(skillChief);
    expect(crewNote(false)).toContain("## Run a crew");
  });

  it("gives agents the same handoff and faces in the skill", () => {
    const mac = EnvironmentId.make("mac");
    expect(skill).toContain(
      handoffNote({ environmentId: mac }, [
        { environmentId: mac, id: ThreadId.make("<id>"), title: "Fix the login" },
      ]),
    );
    expect(skill).toContain(SPRITES.map(({ icon }) => `\`${icon}\``).join(", "));
  });

  it("tells a captain it moved, and where its notes go", () => {
    const threadId = ThreadId.make("cap-7");
    const own = { project: null, folder: "/scratch/cap/" };
    const intoProject = projectNote({ threadId, from: own, to: "web" });
    expect(intoProject).toContain("I moved you to the project web. Its folder is");
    expect(intoProject).toContain("notes in ~/.t3-captains/captain-cap-7/CAPTAIN.md from now on");
    expect(intoProject).toContain("what you have in /scratch/cap/CAPTAIN.md,");

    const between = projectNote({ threadId, from: { project: "web", folder: null }, to: "api" });
    expect(between).toContain("I moved you from the project web to the project api.");
    expect(between).not.toContain("Copy over");

    const out = projectNote({ threadId, from: { project: "web", folder: null }, to: null });
    expect(out).toContain(
      "I took you out of the project web. You have a folder of your own now, and it is your",
    );
    expect(out).toContain("what you have in ~/.t3-captains/captain-cap-7/CAPTAIN.md,");
  });

  it("says what an agent is doing", () => {
    const doing = (item: object) => doingNow(item as Parameters<typeof doingNow>[0]);
    expect(doing({ type: "command_execution", input: "vp test\n  run" })).toBe(
      "Running vp test run",
    );
    expect(
      doing({ type: "command_execution", input: "vp test", description: "Run the tests" }),
    ).toBe("Run the tests");
    expect(doing({ type: "file_change", fileName: "/repo/src/math.ts" })).toBe("Editing math.ts");
    expect(doing({ type: "dynamic_tool", toolName: "mcp__t3-code__t3_thread_send" })).toBe(
      "Messaging a thread",
    );
    expect(doing({ type: "dynamic_tool", toolName: "mcp__linear__list_issues" })).toBe(
      "Using list issues",
    );
    expect(doing({ type: "assistant_message", text: "Done" })).toBeNull();
  });

  it("starts captains with a face that exists and a name and subtitle that fit", () => {
    for (const starter of startersIn()) {
      expect(SPRITES.map(({ icon }) => icon)).toContain(starter.look.name);
      const group = captainGroup(ThreadId.make("cap"), { direct: false, ...starter, section: null });
      expect(parseCaptainGroupName(group.name)).toMatchObject({
        title: starter.name,
        role: starter.role,
      });
    }
  });
});

describe("sections", () => {
  it("leaves ungrouped threads in Chats", () => {
    expect(partition([thread("a")]).held).toEqual([]);
  });

  it("joins groups and captains that name one section", () => {
    const { sections } = partition([
      thread("a", growth),
      thread("b", { group: { id: "g2", name: "growth" } }),
      captain("cap", "Growth"),
    ]);
    expect(sections).toHaveLength(1);
    expect(ids(sections[0]!.threads)).toEqual(["a", "b"]);
    expect(sections[0]!.captains.map(({ key }) => key)).toEqual(["mac:cap"]);
  });

  it("moves working threads out, but not captains, crews or threads told to stay", () => {
    const result = partition(
      [
        thread("chat", working),
        thread("sectioned", { ...growth, ...working }),
        thread("stays", { ...growth, ...working }),
        captain("cap", null, working),
        thread("crew", { ...crew, ...working }),
      ],
      { showsInWorking: (entry) => entry.id !== "stays" },
    );
    expect(ids(result.working)).toEqual(["chat", "sectioned"]);
    expect(ids(result.sections[0]!.threads)).toEqual(["stays"]);
    expect(ids(result.captains[0]!.workers)).toEqual(["crew"]);
  });

  it("follows the project filter", () => {
    const { held } = partition([thread("a", growth), thread("b", growth)], {
      inScope: (entry) => entry.id === "b",
    });
    expect(ids(held)).toEqual(["b"]);
  });

  it("keeps the user's order and empty sections, then adds new ones", () => {
    const { sections } = partition([
      thread("a", growth),
      thread("b", { group: { id: "g3", name: "Bugs" } }),
    ]);
    const names = orderSections(sections, ["ideas", "growth"], ["Ideas"]).map(({ name }) => name);
    expect(names).toEqual(["Ideas", "Growth", "Bugs"]);
  });

  it("sorts pinned threads first", () => {
    const list = [
      thread("old"),
      thread("new", { createdAt: LATER }),
      thread("pinned", { pinnedAt: NOW }),
    ];
    expect(ids(sortThreads(list, "recent"))).toEqual(["pinned", "new", "old"]);
  });
});

describe("arrangement", () => {
  const prefs: Parameters<typeof arrangeSidebar>[1] = {
    sort: "recent",
    sectionOrder: [],
    emptySections: [],
    captainOrder: [],
    sectionSort: () => ({}),
    isCollapsed: () => false,
    crewOf: ({ workers }) => workers,
  };
  const everything = () =>
    partition(
      [
        captain("cap", null, { pinnedAt: NOW }),
        thread("crew", crew),
        captain("row"),
        thread("busy", working),
        thread("a", growth),
        captain("lead", "Growth"),
      ],
      { showsInWorking: () => true },
    );

  it("lists the visible rows top to bottom", () => {
    const { tiles, rows, visibleKeys } = arrangeSidebar(everything(), prefs);
    expect([tiles.length, rows.length]).toEqual([1, 1]);
    expect(visibleKeys).toEqual(
      ["cap", "crew", "row", "busy", "lead", "a"].map((id) => `mac:${id}`),
    );
  });

  it("leaves out what is collapsed", () => {
    const { visibleKeys } = arrangeSidebar(everything(), {
      ...prefs,
      isCollapsed: (key) => key === WORKING_KEY || key === "growth",
      crewOf: () => [],
    });
    expect(visibleKeys).toEqual(["mac:cap", "mac:row"]);
  });

  it("branches off the captain that passes work on, and puts who needs the user on top", () => {
    const chief = { group: captainGroup(ThreadId.make("chief"), { ...traits, direct: true }) };
    const all = partition([captain("a"), captain("b", null, { pinnedAt: NOW }), captain("c"), thread("chief", chief)]);
    const drawn = (needs: string) => {
      const { root, tiles, rows, captainKeys } = arrangeSidebar(all, {
        ...prefs,
        branches: { needsUser: ({ key }) => key === needs },
      });
      return { root: root?.key, rows: rows.map(({ key }) => key), tiles, captainKeys };
    };
    const own = ["mac:b", "mac:a", "mac:c", "mac:chief"];
    expect(drawn("mac:c")).toEqual({
      root: "mac:chief",
      rows: ["mac:c", "mac:b", "mac:a"],
      tiles: [],
      captainKeys: own,
    });
    const alone = arrangeSidebar(partition([captain("only")]), {
      ...prefs,
      branches: { needsUser: () => false },
    });
    expect([alone.root?.key, alone.rows]).toEqual(["mac:only", []]);
  });

  it("points at the thread that waits for the user, and says what for", () => {
    const [cap] = partition([
      captain("cap"),
      thread("quiet", crew),
      thread("asks", { ...crew, hasPendingApprovals: true }),
    ]).captains;
    const presenceOf = (each: EnvironmentThreadShell) => threadPresence(each, undefined);
    expect(captainPresenceOf(cap!, presenceOf)).toBe("attention");
    const waiting = waitingThread(cap!, presenceOf)!;
    expect([waiting.id, askOf(waiting)]).toEqual(["asks", "allow"]);
    expect(askOf(thread("q", { hasPendingUserInput: true }))).toBe("answer");
  });

  it("shows a crew's new replies on its captain only when they go to the user", () => {
    const direct = { group: captainGroup(ThreadId.make("cap"), { ...traits, direct: true }) };
    const presence = (group: Record<string, unknown>) =>
      captainPresenceOf(
        partition([thread("cap", group), thread("done", group)]).captains[0]!,
        ({ id }) => (id === "done" ? "unread" : "idle"),
      );
    expect([presence(crew), presence(direct)]).toEqual(["idle", "unread"]);
  });

  it("puts captains in the user's order, new ones last", () => {
    const { rows } = arrangeSidebar(partition([captain("new"), captain("a"), captain("b")]), {
      ...prefs,
      captainOrder: ["mac:b", "mac:a"],
    });
    expect(rows.map(({ key }) => key)).toEqual(["mac:b", "mac:a", "mac:new"]);
  });

  it("keeps a section's own order, with new threads on top", () => {
    const list = [thread("a"), thread("b", { pinnedAt: NOW }), thread("fresh")];
    const order = placeBefore(list.slice(0, 2).map(threadKeyOf), ["mac:b"], "mac:a");
    expect(ids(sortThreads(list, "manual", order))).toEqual(["fresh", "b", "a"]);
  });

  it("places several rows together, and at the end when nothing follows", () => {
    expect(placeBefore(["a", "b", "c", "d"], ["d", "a"], "c")).toEqual(["b", "d", "a", "c"]);
    expect(placeBefore(["a", "b"], ["a"], null)).toEqual(["b", "a"]);
  });

  it("previews a message as plain text", () => {
    expect(previewText("## Done\n\n- **Cut** the [intro](x.mp4)\n```sh\nls\n```")).toBe(
      "Done Cut the intro",
    );
  });
});

describe("routines", () => {
  const routine = (task: Partial<ScheduledTask>) => ({
    environmentId: EnvironmentId.make("mac"),
    task: { id: "t", enabled: true, nextRunAt: NOW, ...task } as ScheduledTask,
    timeZone: "UTC",
  });
  const week = Date.parse(NOW) + 7 * 86_400_000;

  it("plans weekday runs and skips the weekend", () => {
    // 2026-12-21 is a Monday.
    const runs = plannedRuns(
      [
        routine({
          schedule: routineSchedule(defaultRoutine()),
          nextRunAt: "2026-12-21T09:00:00.000Z",
        }),
      ],
      week,
    );
    expect(runs.map(({ at }) => new Date(at).getUTCDay())).toEqual([1, 2, 3, 4, 5]);
  });

  it("counts a task that repeats within a day once a day", () => {
    const schedule = routineSchedule({ ...defaultRoutine(), cadence: "hourly", everyHours: 4 });
    expect(plannedRuns([routine({ schedule })], week)).toHaveLength(7);
  });

  it("leaves out paused tasks", () => {
    const schedule = routineSchedule(defaultRoutine());
    expect(plannedRuns([routine({ schedule, enabled: false })], week)).toEqual([]);
  });

  it("tells a card on the board from a task that has a time", () => {
    const card = { enabled: false, schedule: { type: "once", runAt: NOW }, lastRunAt: null };
    const looks = (extra = {}) => isCard(routine({ ...card, ...extra } as never).task);
    expect(looks()).toBe(true);
    expect(looks({ enabled: true })).toBe(false);
    expect(looks({ lastRunAt: NOW, lastRunStatus: "succeeded" })).toBe(false);
    expect(looks({ lastRunAt: NOW, lastRunStatus: "failed" })).toBe(true);
    expect(looks({ schedule: routineSchedule(defaultRoutine()) })).toBe(false);
  });
});

it("lists the user's turn first on the home screen, and leaves crew replies to the captain", () => {
  const turn = { group: { id: "t", name: "Your turn (one tap)" } };
  const shown: Record<string, "attention" | "working" | "unread" | "idle"> = {
    busy: "working",
    crewReply: "unread",
    crewAsks: "attention",
    reply: "unread",
    press: "idle",
    quiet: "idle",
  };
  const rows = homeRows(
    [
      captain("cap"),
      thread("busy", growth),
      thread("crewReply", crew),
      thread("crewAsks", crew),
      thread("reply"),
      thread("press", turn),
      thread("quiet"),
    ],
    NOW,
    (entry) => shown[entry.id] ?? "idle",
  );
  expect(rows.map(({ thread: { id }, presence, owner }) => [id, presence, owner])).toEqual([
    ["crewAsks", "attention", "cap"],
    ["press", "attention", null],
    ["reply", "unread", null],
    ["busy", "working", "Growth"],
  ]);
});

it("shows the user what a crew answers when its captain only passes work on", () => {
  const chief = { ...traits, direct: true };
  const group = captainGroup(ThreadId.make("chief"), chief);
  const rows = homeRows(
    [captain("cap"), thread("read", crew), thread("chief", { group }), thread("reply", { group })],
    NOW,
    ({ id }) => (id === "read" || id === "reply" ? "unread" : "idle"),
  );
  expect(rows.map(({ thread: { id }, owner }) => [id, owner])).toEqual([["reply", "chief"]]);
});

it("notices work that went silent, and not work that waits for something", () => {
  const after = (minutes: number, extra = {}) =>
    silentSince(thread("a", { ...working, ...extra }), Date.parse(NOW) + minutes * 60_000);
  expect(after(19)).toBeNull();
  expect(after(20)).toBe(NOW);
  expect(after(60, { hasPendingApprovals: true })).toBeNull();
  expect(after(60, { hasPendingUserInput: true })).toBeNull();
  expect(after(60, { runningSubagentCount: 1 })).toBeNull();
  expect(after(60, { runtime: null, latestRun: null })).toBeNull();
});

it("sorts work by where it stands, with the captain whose job it is", () => {
  const shown: Record<string, "attention" | "working" | "unread" | "idle"> = {
    ask: "attention",
    busy: "working",
    reply: "unread",
  };
  const board = workBoard(
    [
      captain("cap"),
      thread("ask", crew),
      thread("busy"),
      thread("reply"),
      thread("quiet", crew),
      thread("done", { ...crew, settledOverride: "settled" }),
      thread("gone", { settledOverride: "settled", archivedAt: NOW }),
    ],
    NOW,
    (entry) => shown[entry.id] ?? "idle",
  );
  const names = (items: typeof board.done) => items.map((i) => [i.thread.id, i.captain?.thread.id]);
  expect(names(board.attention)).toEqual([["ask", "cap"]]);
  expect(names(board.working)).toEqual([["busy", undefined]]);
  expect(names(board.unread)).toEqual([["reply", undefined]]);
  expect(names(board.stopped)).toEqual([["quiet", "cap"]]);
  expect(names(board.done)).toEqual([["done", "cap"]]);
});

it("knows what a drop on the board does, and what no column takes", () => {
  const shown: Record<string, "attention" | "working" | "unread"> = {
    cap: "working",
    ask: "attention",
    busy: "working",
    reply: "unread",
  };
  const board = workBoard(
    [
      captain("cap"),
      thread("ask", crew),
      thread("busy"),
      thread("reply"),
      thread("quiet", crew),
      thread("over", { settledOverride: "settled" }),
    ],
    NOW,
    (entry) => shown[entry.id] ?? "idle",
  );
  const takes = (id: string) => {
    const place = boardPlace(board, threadKeyOf(thread(id)));
    return place && BOARD_COLUMNS.map((column) => boardMove(place, column));
  };
  expect(BOARD_COLUMNS).toEqual(["next", "working", "yours", "paused", "done"]);
  expect(BOARD_COLUMNS.map((column) => boardMove("card", column))).toEqual([
    null,
    "run",
    null,
    null,
    null,
  ]);
  expect(takes("busy")).toEqual([null, null, null, "stop", null]);
  expect(takes("ask")).toEqual([null, null, null, null, "settle"]);
  expect(takes("reply")).toEqual([null, "continue", null, "read", "settle"]);
  expect(takes("quiet")).toEqual([null, "continue", "unread", null, "settle"]);
  expect(takes("over")).toEqual([null, "continue", null, "reopen", null]);
  expect(takes("cap")).toBeNull();
  expect(takes("nobody")).toBeNull();
});

it("lets only an ended turn go back to unread", () => {
  const item = (extra: Record<string, unknown>) => ({ thread: thread("t", extra), captain: null });
  const ended = { latestRun: { runId: "r", status: "completed", completedAt: NOW } };
  expect(canBeUnread(item(ended))).toBe(true);
  expect(canBeUnread(item({}))).toBe(false);
  expect(canBeUnread({ thread: thread("t", ended), captain: {} as never })).toBe(false);
});

it("hangs work under its captain and marks the branches that wait for the user", () => {
  const shown: Record<string, "attention" | "working"> = { ask: "attention", busy: "working" };
  const draw = (...threads: ReadonlyArray<ReturnType<typeof thread>>) => {
    const tree = workTree(workBoard(threads, NOW, (entry) => shown[entry.id] ?? "idle"));
    return {
      root: tree.root?.thread.id,
      branches: tree.branches.map((b) => [b.captain.thread.id, b.crew.map((t) => t.id), b.waits]),
      other: tree.other.map((t) => t.id),
    };
  };
  const lead = captain("lead");
  const work = [thread("quiet", crew), thread("ask", crew), thread("busy")];
  expect(draw(lead, captain("cap"), ...work)).toEqual({
    root: "lead",
    branches: [["cap", ["ask", "quiet"], true]],
    other: ["busy"],
  });
  // What the lead keeps to itself hangs between the others.
  const errand = thread("errand", { group: lead.group });
  expect(draw(lead, captain("cap"), captain("mate"), errand, ...work).branches).toEqual([
    ["cap", ["ask", "quiet"], true],
    ["lead", ["errand"], false],
    ["mate", [], false],
  ]);
  expect(draw(thread("busy"))).toEqual({ root: undefined, branches: [], other: ["busy"] });
});
