// The changes to T3 Code's own files, on top of the Captains patch. build.sh runs this.
//   node app/edits.mjs <checkout>              our changes, and our own name and mark
//   node app/edits.mjs <checkout> <own.mjs>    then your own changes (see OWN in build.sh)
// Every text must be there exactly once. If a new version of T3 Code or Captains changed one, this
// stops and says which.
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const APP = "apps/web/src/appInit.tsx";
const SIDEBAR = "apps/web/src/components/Sidebar.tsx";
const CHAT = "apps/web/src/components/ChatView.tsx";
const HERO = "apps/web/src/components/chat/DraftHeroHeadline.tsx";
const ROW = "apps/web/src/components/sidebar/SidebarThreadRow.tsx";
const LAYOUT = "apps/web/src/components/AppSidebarLayout.tsx";
const HEADER = "apps/web/src/components/sidebar/SidebarThreadHeader.tsx";
const CARD = "apps/web/src/components/ThreadHoverCard.tsx";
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
  // The light behind a chat is amber while T3 Code waits for your approval, also when the question
  // is scrolled out of the page.
  [
    CHAT,
    '              data-chat-composer-overlay="true"\n',
    '              data-chat-composer-overlay="true"\n              data-your-turn={pendingApprovals.length > 0 || undefined}\n',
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
  // The top of the sidebar is one row each: new thread, search, map, inbox. The map is a page.
  ["apps/web/src/components/sidebar/mainAppLocation.ts", "|issues|workflows)", "|issues|workflows|map)"],
  [HEADER, "import { SearchIcon, SquarePenIcon, XIcon }", "import { PlusIcon, SearchIcon, XIcon }"],
  [
    HEADER,
    'import { Button } from "../ui/button";',
    'import { NavRow } from "../captains/CaptainSidebar";\nimport { Button } from "../ui/button";',
  ],
  [
    HEADER,
    `    <div className="isolate flex items-center gap-1">
      <div className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium`,
    `    <div className="isolate flex flex-col gap-px">
      <SharedTooltipTrigger
        render={
          <NavRow
            icon={PlusIcon}
            label={gt\`New thread\`}
            disabled={newThreadDisabled}
            onClick={onNewThread}
          />
        }
        label={
          showNewThreadInProjectHint ? (
            <span className="flex flex-col gap-0.5">
              <span>{newThreadLabel}</span>
              <span className="text-muted-foreground">
                {newThreadInProjectShortcutLabel
                  ? gt\`New thread in current project: Shift+click (\${{ shortcut: newThreadInProjectShortcutLabel }})\`
                  : gt\`New thread in current project: Shift+click\`}
              </span>
            </span>
          ) : (
            newThreadLabel
          )
        }
      />
      <div className="flex items-center gap-1">
      <div className="flex h-9 min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-1.5 text-sm`,
  ],
  [
    HEADER,
    '<SearchIcon className="size-4 shrink-0 text-(--sidebar-icon-color)" />',
    '<SearchIcon className="size-4.5 shrink-0 text-sidebar-muted-foreground" />',
  ],
  [
    HEADER,
    '          className="min-w-0 flex-1"\n        />',
    '          className="min-w-0 flex-1 [&_[data-slot=input]]:font-normal [&_[data-slot=input]]:placeholder:text-sidebar-foreground"\n        />',
  ],
  [
    HEADER,
    `      <div className="flex shrink-0 items-center">
        {hasProjects ? projectScope : null}
        <SidebarHeaderIconButton
          label={gt\`New thread\`}
          tooltip={
            showNewThreadInProjectHint ? (
              <span className="flex flex-col gap-0.5">
                <span>{newThreadLabel}</span>
                <span className="text-muted-foreground">
                  {newThreadInProjectShortcutLabel
                    ? gt\`New thread in current project: Shift+click (\${{ shortcut: newThreadInProjectShortcutLabel }})\`
                    : gt\`New thread in current project: Shift+click\`}
                </span>
              </span>
            ) : (
              newThreadLabel
            )
          }
          disabled={newThreadDisabled}
          onClick={onNewThread}
        >
          <SquarePenIcon />
        </SidebarHeaderIconButton>
      </div>
`,
    `      {hasProjects ? projectScope : null}
      </div>
`,
  ],
  [
    SIDEBAR,
    `            <SidebarNav
              threads={threads}
              partition={sidebarPartition}
              view={sidebarView}
              onViewChange={(view) => {
                if (isSearchingThreads) clearThreadSearch();
                setSidebarView(view);
              }}
            />
            <SidebarThreadHeader
`,
    "            <SidebarThreadHeader\n",
  ],
  [SIDEBAR, "  type SidebarView,\n} from", "  type SidebarView,\n  useOnMap,\n} from"],
  [
    SIDEBAR,
    "  const [sidebarView, setSidebarView] = useState<SidebarView>(null);\n",
    `  const [openView, setSidebarView] = useState<SidebarView>(null);
  // One place at a time: the map takes the page, and the captains stay beside it.
  const sidebarView = useOnMap() ? null : openView;
`,
  ],
  [
    SIDEBAR,
    "              onClearSearch={clearThreadSearch}\n            />\n",
    `              onClearSearch={clearThreadSearch}
            />
            {showThreadList ? (
              <SidebarNav
                threads={threads}
                partition={sidebarPartition}
                view={sidebarView}
                onViewChange={setSidebarView}
              />
            ) : null}
`,
  ],
  // The texts of the Captains patch, in the language of the app like all others.
  ...[
    "Move to section",
    "New section…",
    "Back to Chats",
    "Give to moon",
    "Make this a moon…",
    "Stay here while working",
  ].map((text) => [SIDEBAR, `label: "${text}"`, `label: gt\`${text}\``]),
  [HERO, "? gt`No project`", "? gt`Choose a project`"],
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
        <T>Dot Moon, unofficial. Not affiliated with T3 Tools, Inc.</T>
      </a>
`,
  ],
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

if (step === undefined) {
  EDITS.forEach(replaceOnce);
  if (branded) {
    BRAND.forEach(replaceOnce);
    copyFileSync(new URL("brand/T3Wordmark.tsx", import.meta.url), join(checkout, MARK));
  }
} else {
  (await import(pathToFileURL(resolve(step)))).default.forEach(replaceOnce);
}
