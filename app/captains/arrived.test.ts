import { AsyncResult, AtomRegistry } from "effect/reactivity";
import { expect, it, vi } from "vite-plus/test";

import { arrivedAtom } from "./arrived";

const machine = await vi.hoisted(async () => {
  const { AsyncResult, Atom } = await import("effect/reactivity");
  return {
    threads: Atom.make(false),
    connected: Atom.make(["here"]),
    presentation: Atom.make<{ serverConfig: object | null } | null>(null),
    schedules: Atom.make<AsyncResult.AsyncResult<[], string>>(AsyncResult.initial(true)),
  };
});
vi.mock("../../state/shell", () => ({ allReachableShellsLiveAtom: machine.threads }));
vi.mock("../../state/presentation", () => ({
  environmentPresentations: { presentationAtom: () => machine.presentation },
  environmentSummaries: { connectedEnvironmentIdsAtom: machine.connected },
}));
vi.mock("../../state/server", () => ({
  serverEnvironment: { scheduledTasksLive: () => machine.schedules },
}));

it("waits for the threads, the providers and the schedules, and holds through a reconnect", () => {
  const registry = AtomRegistry.make();
  registry.mount(arrivedAtom);

  expect(registry.get(arrivedAtom)).toBe(false);
  registry.set(machine.threads, true);
  expect(registry.get(arrivedAtom)).toBe(false);
  registry.set(machine.presentation, { serverConfig: {} });
  expect(registry.get(arrivedAtom)).toBe(false);
  registry.set(machine.schedules, AsyncResult.success([]));
  expect(registry.get(arrivedAtom)).toBe(true);

  registry.set(machine.threads, false);
  expect(registry.get(arrivedAtom)).toBe(true);
});

it("does not wait for schedules a machine cannot list, or for a machine out of reach", () => {
  const registry = AtomRegistry.make();
  registry.mount(arrivedAtom);
  registry.set(machine.threads, true);
  registry.set(machine.presentation, { serverConfig: {} });
  registry.set(machine.schedules, AsyncResult.fail("older than schedules"));
  expect(registry.get(arrivedAtom)).toBe(true);

  registry.set(machine.presentation, null);
  expect(registry.get(arrivedAtom)).toBe(false);
  registry.set(machine.connected, []);
  expect(registry.get(arrivedAtom)).toBe(true);
});
