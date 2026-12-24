import { msg, T, useGT, useMessages } from "gt-react";
import { PanelRightIcon } from "lucide-react";

import { isElectron } from "~/env";
import { cn } from "~/lib/utils";
import { workspaceAreaProps } from "../../lib/workspaceFocus";
import { SidebarInset } from "../ui/sidebar";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { WorkspaceBreadcrumb, WorkspaceBreadcrumbItem } from "../WorkspaceBreadcrumb";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import { useArrived } from "./arrived";
import { PixelAvatar } from "./PixelAvatar";
import { Cockpit } from "./Cockpit";
import { WorkKanban } from "./WorkKanban";
import { type MapView, showView, useMapView, useWork, useWorkPanel, WorkLists } from "./WorkPanel";
import { WorkTree } from "./WorkTree";

const VIEWS: Record<MapView, string> = {
  glance: msg("At a glance"),
  board: msg("Board"),
  map: msg("Map"),
};

/** Everything that runs, waits and is planned: at a glance, as a board, or as a map of who works for whom. */
export function MapPage() {
  const gt = useGT();
  const m = useMessages();
  const work = useWork();
  const arrived = useArrived();
  const panel = useWorkPanel();
  const view = useMapView(({ view }) => view);
  return (
    <SidebarInset
      {...workspaceAreaProps("map", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <WorkspacePageHeader electron={isElectron} className="border-b">
        <WorkspaceBreadcrumb ariaLabel={gt`Cockpit breadcrumb`} className="flex-1">
          <WorkspaceBreadcrumbItem current>
            <h1 className="truncate">
              <T context="page with every agent and thread">Cockpit</T>
            </h1>
          </WorkspaceBreadcrumbItem>
        </WorkspaceBreadcrumb>
        <ToggleGroup
          aria-label={gt`View`}
          variant="segmented"
          value={[view]}
          onValueChange={([next]) => next && showView(next as MapView)}
          className="shrink-0 [-webkit-app-region:no-drag]"
        >
          {Object.entries(VIEWS).map(([key, label]) => (
            <Toggle key={key} value={key}>
              {m(label)}
            </Toggle>
          ))}
        </ToggleGroup>
        {panel.open === null ? null : (
          <button
            type="button"
            aria-pressed={panel.open}
            onClick={() => panel.setOpen(!panel.open)}
            className={cn(
              "inline-flex h-7 shrink-0 cursor-pointer items-center gap-2 rounded-md border border-transparent px-2 text-muted-foreground text-sm outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring [-webkit-app-region:no-drag]",
              panel.open && "border-border bg-accent text-foreground",
            )}
          >
            <PanelRightIcon className="size-4" />
            <T>List beside chats</T>
          </button>
        )}
      </WorkspacePageHeader>
      {view === "glance" ? (
        <Cockpit work={work} />
      ) : view === "board" ? (
        <WorkKanban work={work} />
      ) : (
        <div className="min-h-0 flex-1 overflow-auto px-4 pb-8">
          {work.threads.length === 0 ? (
            <div
              className={cn(
                "flex h-full flex-col items-center justify-center gap-3 text-center text-muted-foreground text-sm",
                !arrived && "invisible",
              )}
            >
              <PixelAvatar look={{ name: "coffee", color: "gray" }} className="size-9 opacity-70" />
              <T>Start a thread, and it shows up here.</T>
            </div>
          ) : (
            <WorkTree board={work.board} open={work.open}>
              <WorkLists work={work} lists={["planned", "done"]} />
            </WorkTree>
          )}
        </div>
      )}
    </SidebarInset>
  );
}
