import { type ClientSettings, DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import { expect, it, vi } from "vite-plus/test";

import {
  __resetClientSettingsPersistenceForTests,
  persistClientSettingsPatch,
} from "../../hooks/useSettings";
import { turnOnMeters } from "./sidebarOptions";

const disk = vi.hoisted(() => ({ settings: null as ClientSettings | null }));
vi.mock("~/localApi", () => ({
  ensureLocalApi: () => ({
    persistence: {
      getClientSettings: async () => disk.settings,
      setClientSettings: async (settings: ClientSettings) => {
        disk.settings = settings;
      },
    },
  }),
}));

it("turns the meters on once, and leaves them off after the user turns them off", async () => {
  disk.settings = { ...DEFAULT_CLIENT_SETTINGS };
  __resetClientSettingsPersistenceForTests();
  turnOnMeters();
  await vi.waitFor(() => expect(disk.settings?.threadDetailsUsageEnabled).toBe(true));
  expect(disk.settings?.threadDetailsItems).toMatchObject({ context: true, machineLoad: true });

  await persistClientSettingsPatch({ threadDetailsItems: { machineLoad: false } });
  turnOnMeters();
  await persistClientSettingsPatch({});
  expect(disk.settings?.threadDetailsItems).toEqual({ machineLoad: false });
});
