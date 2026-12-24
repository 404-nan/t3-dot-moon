// The changes to T3 Code's own files, on top of the Captains patch. build.sh runs this.
//   node app/edits.mjs <checkout>              our changes, and our own name and mark
//   node app/edits.mjs <checkout> ja           then Japanese
//   node app/edits.mjs <checkout> <own.mjs>    then your own changes (see OWN in build.sh)
// Every text must be there exactly once (T3 Code's files) or at least once (ja.json). If a new
// version of T3 Code or Captains changed one, this stops and says which.
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const APP = "apps/web/src/appInit.tsx";
const SIDEBAR = "apps/web/src/components/Sidebar.tsx";
const CHAT = "apps/web/src/components/ChatView.tsx";
const HERO = "apps/web/src/components/chat/DraftHeroHeadline.tsx";
const ROW = "apps/web/src/components/sidebar/SidebarThreadRow.tsx";
const LAYOUT = "apps/web/src/components/AppSidebarLayout.tsx";
const CARD = "apps/web/src/components/ThreadHoverCard.tsx";
const CAPTAINS = "apps/web/src/components/captains";
const CHROME = "apps/web/src/components/sidebar/SidebarChrome.tsx";
const PAGE = "apps/web/src/components/ui/standalone-page.tsx";
const ABOUT = "apps/web/src/components/settings/AboutVersionTitle.tsx";
const HTML = "apps/web/index.html";
const BOOT = "apps/web/src/lib/bootError.ts";
const MARK = "apps/web/src/components/T3Wordmark.tsx";
const SERVER = "apps/web/src/state/server.ts";
const BACKGROUND = "apps/web/src/themeBackground.ts";

const EDITS = [
  // Usage limits, context and free resources show from the start, before the first render.
  [
    APP,
    "import { startSshPasswordPromptQueue }",
    'import { turnOnMeters } from "./components/captains/sidebarOptions";\nimport { startSshPasswordPromptQueue }',
  ],
  [
    APP,
    "  startClientAppearance();\n  startI18n();",
    "  turnOnMeters();\n  startClientAppearance();\n  startI18n();",
  ],
  // The first time, this look comes with its theme. After T3 Code's own default theme is in.
  [
    APP,
    'import { startEnvironmentThemeRepaint }',
    'import { wearDotMoon } from "./components/captains/dotMoon";\nimport { startEnvironmentThemeRepaint }',
  ],
  [APP, "  startDefaultThemeAdoption();", "  startDefaultThemeAdoption();\n  wearDotMoon();"],
  // The theme is part of the front end, so it is there without any file on the server.
  [
    SERVER,
    "export const themeServerEnvironmentThemesAtom = Atom.make(\n  (get)",
    "const publishedThemesAtom = Atom.make(\n  (get)",
  ],
  [
    SERVER,
    ').pipe(Atom.withLabel("web-theme-server-environment-themes"));',
    ').pipe(Atom.withLabel("web-theme-server-environment-themes"));\n\nexport const themeServerEnvironmentThemesAtom = Atom.make((get) =>\n  withDotMoon(get(publishedThemesAtom)),\n).pipe(Atom.withLabel("web-theme-server-and-bundled-themes"));',
  ],
  [
    SERVER,
    'import { primaryEnvironmentIdAtom, localEnvironmentIdAtom } from "./primaryEnvironment";',
    'import { withDotMoon } from "../components/captains/bundledTheme";\nimport { primaryEnvironmentIdAtom, localEnvironmentIdAtom } from "./primaryEnvironment";',
  ],
  [
    BACKGROUND,
    'import { appAtomRegistry, subscribeAtomChanges }',
    'import { bundledBackground } from "./components/captains/bundledTheme";\nimport { appAtomRegistry, subscribeAtomChanges }',
  ],
  [
    BACKGROUND,
    "  if (environmentId === null || themeId === undefined || key === null) return;\n",
    "  if (environmentId === null || themeId === undefined || key === null) return;\n  const bundled = revision === undefined ? null : bundledBackground(revision);\n  if (bundled !== null) return show(bundled);\n",
  ],
  // New chat: current work under the composer. A banner takes its place.
  [
    CHAT,
    'import { DraftHeroHeadline } from "./chat/DraftHeroHeadline";',
    'import { DraftHeroHeadline } from "./chat/DraftHeroHeadline";\nimport { HomeBoard } from "./captains/HomeBoard";',
  ],
  [
    CHAT,
    "{isDraftHeroState && composerBannerItems.length > 0 ? (",
    "{isDraftHeroState && !embedded && composerBannerItems.length === 0 ? <HomeBoard /> : null}\n{isDraftHeroState && composerBannerItems.length > 0 ? (",
  ],
  // Hover card: short facts side by side, and no branch name when it is the usual one.
  [ROW, "{thread.branch ? (", '{thread.branch && !["main", "master"].includes(thread.branch) ? ('],
  [CARD, "grid gap-1.5 pl-0.5", "flex flex-wrap gap-x-3 gap-y-1.5 pl-0.5"],
  // The work list, right of the chat.
  [
    LAYOUT,
    'import ThreadSidebar from "./Sidebar";',
    'import ThreadSidebar from "./Sidebar";\nimport { WorkPanel } from "./captains/WorkPanel";',
  ],
  [
    LAYOUT,
    "        {children}\n        <BackgroundThreadAnnouncer />",
    "        {children}\n        {showSidebar ? <WorkPanel /> : null}\n        <BackgroundThreadAnnouncer />",
  ],
];

// What we hand out carries our own name, mark and icons, and says it is unofficial:
// https://github.com/pingdotgg/t3code/blob/main/TRADEMARK.md
const REPO = "https://github.com/404-nan/t3-dot-moon";
const BRAND = [
  [CHROME, '<T3Wordmark aria-label="T3" className', "<T3Wordmark aria-hidden className"],
  [CHROME, '{"Code"}', '{"Dot Moon"}'],
  [PAGE, 'role="img" aria-label="T3 Code"', 'role="img" aria-label="Dot Moon"'],
  [PAGE, ">Code</span>", ">Dot Moon</span>"],
  ["apps/web/src/branding.ts", '?? "T3 Code"', '?? "Dot Moon"'],
  ["apps/web/vite.config.ts", 'baseName: "T3 Code"', 'baseName: "Dot Moon"'],
  [
    "apps/web/public/manifest.webmanifest",
    '"name": "T3 Code",\n  "short_name": "T3 Code"',
    '"name": "Dot Moon",\n  "short_name": "Dot Moon"',
  ],
  [HTML, "<title>T3 Code</title>", "<title>Dot Moon</title>"],
  [HTML, 'aria-label="T3 Code splash screen"', 'aria-label="Dot Moon splash screen"'],
  [HTML, 'src="/apple-touch-icon.png" alt="T3 Code"', 'src="/apple-touch-icon.png" alt="Dot Moon"'],
  ["apps/web/src/components/onboarding/DesktopSignInStep.tsx", "<T>Welcome to T3 Code</T>", "Dot Moon"],
  // Reports about this build come to us, not to T3 Code.
  [BOOT, '"https://github.com/pingdotgg/t3code/issues/new"', `"${REPO}/issues/new"`],
  [BOOT, 'textContent: "T3 Code failed to start"', 'textContent: "Dot Moon failed to start"'],
  [BOOT, '"title", "T3 Code failed to start"', '"title", "Dot Moon failed to start"'],
  [ABOUT, 'className="inline-flex items-baseline gap-2"', 'className="inline-flex flex-wrap items-baseline gap-x-2"'],
  [
    ABOUT,
    "      </code>\n",
    `      </code>
      <a
        className="text-2xs font-normal text-muted-foreground underline underline-offset-2"
        href="${REPO}"
        rel="noreferrer"
        target="_blank"
      >
        Dot Moon, unofficial. Not affiliated with T3 Tools, Inc.
      </a>
`,
  ],
];
const BRAND_JA = [
  [
    ABOUT,
    "Dot Moon, unofficial. Not affiliated with T3 Tools, Inc.",
    "Dot Moon（非公式。T3 Tools, Inc. とは関係ありません）",
  ],
];

// T3 Code is translated already. These are the texts the Captains patch adds, and one it lacks.
const JA = [
  [HERO, "? gt`No project`", '? "プロジェクトを選ぶ"'],
  [SIDEBAR, 'label: "Move to section"', 'label: "セクションに移動"'],
  [SIDEBAR, 'label: "New section…"', 'label: "新しいセクション…"'],
  [SIDEBAR, 'label: "Back to Chats"', 'label: "チャットに戻す"'],
  [SIDEBAR, 'label: "Give to captain"', 'label: "担当に渡す"'],
  [SIDEBAR, 'label: "Make this a captain…"', 'label: "担当にする…"'],
  [SIDEBAR, 'label: "Stay here while working"', 'label: "作業中もここに残す"'],
];

const [checkout, step] = process.argv.slice(2);
const branded = !process.env.OWN;
const stop = (message) => {
  console.error(message);
  process.exit(1);
};

function replaceOnce([file, from, to]) {
  const path = join(checkout, file);
  const parts = readFileSync(path, "utf8").split(from);
  if (parts.length !== 2) stop(`${file} has this text ${parts.length - 1} times, not once:\n${from}`);
  writeFileSync(path, parts.join(to));
}

/** ja.json: file → English line → Japanese line, both without their indentation. */
function translate(table) {
  for (const [file, lines] of Object.entries(table)) {
    const path = join(checkout, CAPTAINS, file);
    const unused = new Set(Object.keys(lines));
    const text = readFileSync(path, "utf8").split("\n").map((line) => {
      const english = line.trim();
      if (!Object.hasOwn(lines, english)) return line;
      unused.delete(english);
      return line.slice(0, line.length - line.trimStart().length) + lines[english];
    });
    if (unused.size > 0) stop(`${file} no longer has these lines of ja.json:\n${[...unused].join("\n")}`);
    writeFileSync(path, text.join("\n"));
  }
}

if (step === undefined) {
  EDITS.forEach(replaceOnce);
  if (branded) {
    BRAND.forEach(replaceOnce);
    copyFileSync(new URL("brand/T3Wordmark.tsx", import.meta.url), join(checkout, MARK));
  }
} else if (step === "ja") {
  JA.forEach(replaceOnce);
  if (branded) BRAND_JA.forEach(replaceOnce);
  translate(JSON.parse(readFileSync(new URL("ja.json", import.meta.url), "utf8")));
} else {
  (await import(pathToFileURL(resolve(step)))).default.forEach(replaceOnce);
}
