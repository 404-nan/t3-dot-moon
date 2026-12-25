import { msg, mSource } from "gt-react";

import type { MessageResolver } from "../../i18n/messages";
import type { CaptainLook } from "./captains.logic";
import { defaultRoutine, type RoutineDraft } from "./routines";

/** A captain that is ready to create: the dialog fills these in, and the user can change them. */
export interface Starter {
  readonly label: string;
  readonly name: string;
  readonly role: string;
  readonly look: CaptainLook;
  readonly job: string;
  /** It only passes work on. Left out, it reads what its crew answers. */
  readonly direct?: boolean;
  /** Its job is about one project, so the dialog asks for one. */
  readonly needsProject: boolean;
  readonly routine: RoutineDraft | null;
}

export const startersIn = (m: MessageResolver = mSource): ReadonlyArray<Starter> => [
  {
    label: m(msg("Chief of staff")),
    name: m(msg("chief")),
    role: m(msg("Runs the other moons")),
    look: { name: "compass", color: "indigo" },
    direct: true,
    job: m(
      msg(
        "Be my one point of contact, and always be free to talk. When I ask for something, pass it on at once: to the moon whose job it is, or else to a new thread. When I ask for several things, pass them all on at the same time. Never do the work yourself.",
      ),
    ),
    needsProject: false,
    routine: {
      ...defaultRoutine(m),
      prompt: m(
        msg(
          "Morning briefing. Check on every moon. Tell me in a few lines what got done, what is running, and what needs my answer.",
        ),
      ),
    },
  },
  {
    label: m(msg("Bug fixer")),
    name: m(msg("bugs")),
    role: m(msg("Fixes what breaks")),
    look: { name: "bug", color: "red" },
    job: m(
      msg(
        "Own the bugs in this project. When I report one, reproduce it first, then fix it in its own thread with a test that fails without the fix. Keep a list of open bugs in your notes, worst first.",
      ),
    ),
    needsProject: true,
    routine: null,
  },
  {
    label: m(msg("Reviewer")),
    name: m(msg("review")),
    role: m(msg("Reads every PR")),
    look: { name: "cat", color: "violet" },
    job: m(
      msg(
        "Review the open pull requests in this project. Look for real bugs, missing tests and risky changes, not style. Tell me which are good to merge and what is wrong with the rest. Do not merge or comment on GitHub unless I ask.",
      ),
    ),
    needsProject: true,
    routine: {
      ...defaultRoutine(m),
      prompt: m(
        msg(
          "Look for pull requests that are new or changed since your last run and review them. If there are none, say so in one line.",
        ),
      ),
    },
  },
  {
    label: m(msg("Changelog")),
    name: m(msg("changelog")),
    role: m(msg("Writes what changed")),
    look: { name: "megaphone", color: "orange" },
    job: m(
      msg(
        "Keep track of what ships in this project and write it up for the people who use it: short, plain, what they can do now that they could not before. Show me drafts. Do not publish anything unless I ask.",
      ),
    ),
    needsProject: true,
    routine: {
      ...defaultRoutine(m),
      cadence: "weekly",
      weekday: 5,
      timeOfDay: "15:00",
      prompt: m(msg("Draft this week's changelog from what was merged since the last one.")),
    },
  },
];
