import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import {
  type DiscoveredLocalServer,
  EnvironmentId,
  type PreviewSessionSnapshot,
  ThreadId,
} from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { captainGroup, type CaptainPresence, workBoard } from "./captains.logic";
import {
  crewsOf,
  fitCrews,
  goalOf,
  pagesOf,
  railOf,
  runKeyOf,
  shareLines,
  tabOn,
  withCrews,
} from "./crew.logic";

const at = (minute: number) => `2026-12-20T12:${String(minute).padStart(2, "0")}:00.000Z`;

const thread = (id: string, extra: Record<string, unknown> = {}) =>
  ({
    id,
    environmentId: "mac",
    title: id,
    lineage: { parentThreadId: null, relationshipToParent: null },
    delegatedFrom: null,
    workflowRun: null,
    archivedAt: null,
    deletedAt: null,
    settledOverride: null,
    snoozedUntil: null,
    latestRun: null,
    runtime: null,
    source: {},
    pendingBackgroundTasks: [],
    createdAt: at(0),
    updatedAt: at(0),
    ...extra,
  }) as unknown as EnvironmentThreadShell;

const under = (parentThreadId: string) => ({
  lineage: { parentThreadId, relationshipToParent: "subagent" },
});
const going = (minute: number) => ({
  runtime: { status: "running" },
  latestRun: { runId: "r", status: "running", startedAt: at(minute), completedAt: null },
});
const over = (minute: number) => ({
  latestRun: { runId: "r", status: "completed", startedAt: at(0), completedAt: at(minute) },
});
const shape = (threads: ReadonlyArray<EnvironmentThreadShell>) =>
  Object.fromEntries(
    [...crewsOf(threads)].map(([key, { tasks, done }]) => [
      key,
      { done, tasks: tasks.map((task) => `${"  ".repeat(task.depth - 1)}${task.title} ${task.state}`) },
    ]),
  );

describe("crews", () => {
  it("lists each agent under the row that started it, the ones that wait for the user first", () => {
    expect(
      shape([
        thread("plan"),
        thread("queued", { ...under("plan"), source: { status: "queued" } }),
        thread("build", { ...under("plan"), ...going(3) }),
        thread("ask", { ...under("plan"), ...going(4), hasPendingApprovals: true }),
        thread("lint", { ...under("build"), ...going(6) }),
        thread("alone"),
      ]),
    ).toEqual({
      "mac:plan": {
        done: 0,
        tasks: ["ask attention", "build working", "  lint working", "queued waiting"],
      },
    });
  });

  it("counts what finished in this batch, not in the ones before it", () => {
    expect(
      shape([
        thread("plan"),
        thread("yesterday", { ...under("plan"), ...over(1) }),
        thread("first", { ...under("plan"), ...over(9) }),
        thread("build", { ...under("plan"), ...going(3) }),
        thread("idle"),
        thread("past", { ...under("idle"), ...over(9) }),
      ]),
    ).toEqual({ "mac:plan": { done: 1, tasks: ["build working"] } });
  });

  it("counts what finished while the rest still waits to start", () => {
    expect(
      shape([
        thread("plan"),
        thread("yesterday", { ...under("plan"), ...over(1) }),
        thread("first", { ...under("plan"), ...over(9) }),
        thread("queued", { ...under("plan"), source: { status: "queued" }, createdAt: at(3) }),
      ]),
    ).toEqual({ "mac:plan": { done: 1, tasks: ["queued waiting"] } });
  });

  it("follows a finished agent down to the agents it left running", () => {
    expect(
      shape([
        thread("plan"),
        thread("scout", { ...under("plan"), ...over(9) }),
        thread("search", { ...under("scout"), ...going(3) }),
      ]),
    ).toEqual({ "mac:plan": { done: 1, tasks: ["search working"] } });
  });

  it("lists background tasks once, and not again when they have a thread", () => {
    const tasks = [
      { taskId: "a", kind: "subagent", childThreadId: "build" },
      { taskId: "b", kind: "command", command: "npm test", awaited: true },
      { taskId: "c", kind: "monitor", description: "Watch the deploy", needsUserAction: true },
    ];
    expect(
      shape([
        thread("plan", { pendingBackgroundTasks: tasks }),
        thread("build", {
          ...under("plan"),
          ...going(3),
          pendingBackgroundTasks: tasks.slice(1, 2),
        }),
      ]),
    ).toEqual({
      "mac:plan": {
        done: 0,
        tasks: ["build working", "  npm test working", "Watch the deploy attention"],
      },
    });
  });

  it("keeps the background tasks of two rows apart, though they share an id", () => {
    const test = { taskId: "1", kind: "command", command: "npm test", awaited: true };
    const crew = { done: 0, tasks: ["npm test working"] };
    expect(
      shape(["plan", "review"].map((id) => thread(id, { pendingBackgroundTasks: [test] }))),
    ).toEqual({ "mac:plan": crew, "mac:review": crew });
  });

  it("tells an agent in the cloud by the address in its command, and lists it before the others", () => {
    const watch = (taskId: string, command: string, awaited?: boolean) => ({
      taskId,
      kind: "command",
      command,
      awaited,
    });
    const [crew] = crewsOf([
      thread("plan", {
        pendingBackgroundTasks: [
          watch("a", "curl https://claude.ai/code", true),
          watch("b", "until git fetch origin fix; do sleep 60; done # https://claude.ai/code/session_01Ab"),
          watch("c", "cursor-wait 'https://cursor.com/agents?id=bc-12ab-34'"),
          watch("d", "sleep 60 # https://chatgpt.com/codex/cloud/tasks/task_e_6ac1"),
        ],
      }),
    ]).values();
    expect(crew!.tasks.map(({ kind, url }) => [kind, url])).toEqual([
      ["cloud", "https://claude.ai/code/session_01Ab"],
      ["cloud", "https://cursor.com/agents?id=bc-12ab-34"],
      ["cloud", "https://chatgpt.com/codex/cloud/tasks/task_e_6ac1"],
      ["command", undefined],
    ]);
  });

  it("lists the loop of every thread, though all of them share one id", () => {
    const loop = { pendingBackgroundTasks: [{ taskId: "claude-scheduled-wakeup", kind: "background_task" }] };
    const crews = crewsOf([
      thread("watch", loop),
      thread("plan", loop),
      thread("build", { ...under("plan"), ...going(3), ...loop }),
    ]);
    expect(
      [...crews].map(([key, { tasks }]) => [key, tasks.map((task) => [task.kind, task.state, task.depth])]),
    ).toEqual([
      ["mac:watch", [["loop", "waiting", 1]]],
      [
        "mac:plan",
        [
          ["agent", "working", 1],
          ["loop", "waiting", 2],
          ["loop", "waiting", 1],
        ],
      ],
    ]);
  });

  it("lists a pull request under each thread that watches it, by its number", () => {
    const watch = {
      taskId: "pull-request-watch:github.com/acme/tide#7",
      kind: "monitor",
      description: "Watching pull request #7",
    };
    const crews = crewsOf([
      thread("fix", { pendingBackgroundTasks: [{ ...watch, awaited: true }] }),
      thread("review", { pendingBackgroundTasks: [{ ...watch, awaited: true }] }),
      // Its checks are done, so a person moves it next.
      thread("ready", { pendingBackgroundTasks: [watch] }),
    ]);
    expect(
      [...crews].map(([key, { tasks }]) => [key, tasks.map(({ kind, title }) => [kind, title])]),
    ).toEqual([
      ["mac:fix", [["pull-request", "#7"]]],
      ["mac:review", [["pull-request", "#7"]]],
    ]);
  });

  it("leaves out a command nobody waits for, such as a dev server", () => {
    expect(
      shape([
        thread("done", {
          pendingBackgroundTasks: [
            { taskId: "a", kind: "command", command: "npm run dev" },
            { taskId: "b", kind: "monitor", description: "Watch the server log" },
          ],
        }),
      ]),
    ).toEqual({});
  });

  it("reaches across machines, and keeps an agent whose row is out of reach", () => {
    const from = (threadId: string) => ({
      delegatedFrom: { environmentId: "server", threadId },
      ...going(3),
    });
    expect(
      shape([
        thread("plan", { environmentId: "server" }),
        thread("render", from("plan")),
        thread("lost", from("gone")),
        thread("lost and over", { delegatedFrom: { environmentId: "server", threadId: "gone" } }),
      ]),
    ).toEqual({
      "server:plan": { done: 0, tasks: ["render working"] },
      "mac:lost": { done: 0, tasks: [] },
    });
  });

  it("lists an agent on another machine once, though its row has it as a task too", () => {
    const crew = (title: string, descriptions: ReadonlyArray<string>) =>
      shape([
        thread("plan", {
          environmentId: "server",
          pendingBackgroundTasks: descriptions.map((description) => ({
            taskId: description,
            kind: "subagent",
            description,
          })),
        }),
        thread(title, {
          delegatedFrom: { environmentId: "server", threadId: "plan" },
          ...going(3),
        }),
      ])["server:plan"]!.tasks;
    expect(crew("render", ["look it up", "render"])).toEqual([
      "render working",
      "look it up working",
    ]);
    // It took a name of its own since.
    expect(crew("Hero image", ["render"])).toEqual(["Hero image working"]);
  });

  it("gathers the steps of a workflow under its run", () => {
    const step = {
      lineage: { parentThreadId: null, relationshipToParent: null, workflowStep: true },
      workflowRun: { environmentId: "mac", runId: "7", workflow: "ship", step: "s" },
    };
    expect(
      shape([
        thread("review", { ...step, ...going(3) }),
        thread("write", { ...step, ...over(4) }),
        thread("check", { ...under("review"), ...going(5) }),
      ]),
    ).toEqual({
      [runKeyOf("mac", "7")]: { done: 1, tasks: ["review working", "  check working"] },
    });
  });
});

it("tells which rows need the user, also when nobody but the agent itself is left", () => {
  const ask = { hasPendingApprovals: true, ...going(3) };
  const crews = crewsOf([
    thread("plan"),
    thread("build", { ...under("plan"), ...going(3) }),
    thread("ship"),
    thread("deploy", { ...under("ship"), ...ask }),
    thread("lost", { delegatedFrom: { environmentId: "server", threadId: "gone" }, ...ask }),
  ]);
  expect([...crews].map(([key, { asks }]) => [key, asks])).toEqual([
    ["mac:plan", false],
    ["mac:ship", true],
    ["mac:lost", true],
  ]);
});

it("shows a goal only while the agent works toward it", () => {
  const goal = (status: string) =>
    goalOf(thread("plan", { goal: { objective: "Make it fast", status } }));
  expect(goal("active")).toMatchObject({ title: "Make it fast", kind: "goal", depth: 1 });
  expect(goal("complete")).toBeNull();
  expect(goalOf(thread("plan"))).toBeNull();
});

it("fits rows first, and gives what is left to their lines", () => {
  expect(fitCrews([0, 0, 0], 110, 6)).toEqual([0, 0]);
  expect(fitCrews([0, 0, 0], 999, 2)).toEqual([0, 0]);
  expect(fitCrews([3, 0], 136, 6)).toEqual([0, 0]);
  expect(fitCrews([3, 0], 136 + 28, 6)).toEqual([1, 0]);
  expect(fitCrews([3, 0], 136 + 56, 6)).toEqual([3, 0]);
  expect(fitCrews([4], 0, 6)).toEqual([0]);
});

it("draws the way down to the last agent and no further", () => {
  const rail = (depths: ReadonlyArray<number>) =>
    depths.map((_, index) => railOf(depths, index, { left: 0, step: 20, gap: 4 }));
  expect(rail([1, 1])).toEqual(["M0 0V10M0 18V28", "M0 0V10"]);
  // Two levels, with a sibling of the first after them, and then without.
  expect(rail([1, 2, 1])).toEqual(["M0 0V10M0 18V28", "M0 0V8q0 6 6 6H16M0 0V28", "M0 0V10"]);
  expect(rail([1, 2, 2])).toEqual([
    "M0 0V10M0 18V28",
    "M0 0V8q0 6 6 6H16M20 18V28",
    "M20 0V10",
  ]);
});

it("shares the free lines out and never spends one on a rest of one", () => {
  expect(shareLines([1, 2, 5], 0)).toEqual([1, 0, 0]);
  expect(shareLines([1, 2, 5], 1)).toEqual([1, 2, 0]);
  expect(shareLines([1, 2, 5], 3)).toEqual([1, 2, 2]);
  expect(shareLines([1, 2, 5], 99)).toEqual([1, 2, 5]);
  expect(shareLines([], 4)).toEqual([]);
});

describe("the board with its agents", () => {
  const places = (
    threads: ReadonlyArray<EnvironmentThreadShell>,
    shown: Record<string, CaptainPresence> = {},
  ) => {
    const { captains: _, ...board } = withCrews(
      workBoard(threads, at(20), ({ id }) => shown[id] ?? "idle"),
      crewsOf(threads),
    );
    return Object.fromEntries(
      Object.entries(board).flatMap(([column, items]) =>
        items.map((item) => [
          item.thread.id,
          [column, ...(item.captain ? [item.captain.thread.id] : []), ...(item.led ? ["led"] : [])],
        ]),
      ),
    );
  };
  const settled = { settledOverride: "settled" };
  const asking = { hasPendingUserInput: true };

  it("shows work as going on while its agents do, also when its own turn is over", () => {
    expect(
      places([
        thread("quiet"),
        thread("one", { ...under("quiet"), ...going(3) }),
        thread("over", settled),
        thread("two", { ...under("over"), ...going(3) }),
        thread("still"),
        thread("past", { ...under("still"), ...over(3) }),
        thread("done", settled),
      ]),
    ).toEqual({
      quiet: ["working", "led"],
      over: ["working", "led"],
      still: ["stopped"],
      done: ["done"],
    });
  });

  it("asks the user when an agent does, whatever the thread above it does", () => {
    expect(
      places(
        [
          thread("quiet"),
          thread("one", { ...under("quiet"), ...going(3), ...asking }),
          thread("busy"),
          thread("two", { ...under("busy"), ...going(3), ...asking }),
          thread("own", going(3)),
        ],
        { busy: "working", own: "working" },
      ),
    ).toEqual({
      quiet: ["attention", "led"],
      busy: ["attention", "led"],
      own: ["working"],
    });
  });

  it("leaves a reply where it waits to be read, and knows whose job each thread is", () => {
    const group = captainGroup(ThreadId.make("cap"), {
      name: "studio",
      role: "Edits and sound",
      look: { name: "clapperboard", color: "purple" },
      section: null,
      direct: false,
    });
    expect(
      places(
        [
          thread("cap", { group }),
          thread("reply"),
          thread("one", { ...under("reply"), ...going(3) }),
          thread("job", { group }),
          thread("two", { ...under("job"), ...going(3) }),
        ],
        { reply: "unread" },
      ),
    ).toEqual({ reply: ["unread"], job: ["working", "cap", "led"] });
  });
});

it("puts an agent that went silent before the user, though it says that it works", () => {
  const threads = [
    thread("plan"),
    thread("fine", { ...under("plan"), ...going(1) }),
    thread("stuck", { ...under("plan"), ...going(3) }),
  ];
  const crews = crewsOf(threads, new Map([["mac:stuck", at(3)]]));
  expect(crews.get("mac:plan")).toMatchObject({
    asks: true,
    tasks: [
      { title: "stuck", state: "attention", silent: at(3) },
      { title: "fine", state: "working" },
    ],
  });
  const board = withCrews(workBoard(threads, at(30), () => "idle"), crews);
  expect(board.attention.map((item) => item.thread.id)).toEqual(["plan"]);
});

describe("the pages that run", () => {
  const server = (port: number, starter: Record<string, unknown>) =>
    ({ port, terminal: null, ...starter }) as unknown as DiscoveredLocalServer;

  it("goes to the thread whose agent or terminal started it, and leaves out the rest", () => {
    const threads = [thread("site"), thread("docs"), thread("site", { environmentId: "pc" })];
    const pages = pagesOf(threads, EnvironmentId.make("mac"), [
      server(5173, { agent: { threadId: "site" } }),
      server(4321, { terminal: { threadId: "docs", terminalId: "t" } }),
      server(8080, { agent: { threadId: "gone" } }),
      server(5432, {}),
    ]);
    expect(pages.map((page) => [page.server.port, page.thread])).toEqual([
      [5173, threads[0]],
      [4321, threads[1]],
    ]);
  });

  it("finds the tab that shows a page already", () => {
    const tab = (tabId: string, navStatus: Record<string, unknown>) =>
      ({ tabId, navStatus }) as unknown as PreviewSessionSnapshot;
    const tabs = [
      tab("empty", { _tag: "Idle" }),
      tab("failed", { _tag: "LoadFailed", url: "http://localhost:5173/" }),
      tab("else", { _tag: "Success", url: "https://example.com/" }),
      tab("site", { _tag: "Success", url: "http://localhost:5173/about" }),
      tab("again", { _tag: "Loading", url: "http://localhost:5173/" }),
    ];
    expect(tabOn(tabs, 5173)?.tabId).toBe("site");
    expect(tabOn(tabs, 4321)).toBeUndefined();
  });
});
