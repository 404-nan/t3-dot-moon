import { useAtomValue } from "@effect/atom-react";
import * as Option from "effect/Option";
import { AsyncResult, Atom } from "effect/reactivity";

import { environmentPresentations, environmentSummaries } from "../../state/presentation";
import { serverEnvironment } from "../../state/server";
import { allReachableShellsLiveAtom } from "../../state/shell";

/** Stays true through a reconnect: the lists keep showing then, so their words must not blink. */
const threadsArrivedAtom = Atom.make(
  (get): boolean =>
    Option.getOrElse(get.self<boolean>(), () => false) || get(allReachableShellsLiveAtom),
);

/** Whether every machine in reach has sent its threads, its providers and its schedules. */
export const arrivedAtom = Atom.make(
  (get) =>
    get(threadsArrivedAtom) &&
    get(environmentSummaries.connectedEnvironmentIdsAtom).every(
      (environmentId) =>
        get(environmentPresentations.presentationAtom(environmentId))?.serverConfig != null &&
        AsyncResult.isNotInitial(
          get(serverEnvironment.scheduledTasksLive({ environmentId, input: {} })),
        ),
    ),
);

/** Words that call a list empty stay `invisible` until this is true, or they lie while it loads. */
export const useArrived = () => useAtomValue(arrivedAtom);
