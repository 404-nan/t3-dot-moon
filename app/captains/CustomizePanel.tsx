import type { EnvironmentId } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { type Msg, msg, useGT, useMessages } from "gt-react";
import { ChevronRightIcon, SlidersHorizontalIcon } from "lucide-react";
import { useId, useState } from "react";

import { useClientSettings, useUpdatePrimarySettings } from "../../hooks/useSettings";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { Switch } from "../ui/switch";
import { ToggleGroup, ToggleGroupItem } from "../ui/toggle-group";
import type { SectionSort } from "./captains.logic";
import { toggled, useSidebarOptions } from "./sidebarOptions";

export const ROW_STYLES = [
  { value: "full", label: msg("Full") },
  { value: "compact", label: msg("Compact") },
  { value: "line", label: msg("One line") },
] as const;

export const SORTS: ReadonlyArray<{ readonly value: SectionSort; readonly label: string | Msg }> = [
  { value: "recent", label: msg({ context: "sort order, last activity first" })`Recent` },
  { value: "created", label: msg("Newest") },
  { value: "name", label: msg("Name") },
];

const CAPTAIN_SIZES = [
  { value: "large", label: msg("Large") },
  { value: "small", label: msg("Small") },
  { value: "tiny", label: msg({ context: "size, one step below Small" })`Tiny` },
  { value: "list", label: msg("List") },
] as const;

export const VIEWS = [
  { value: "inbox", label: msg({ context: "threads waiting for you" })`Inbox` },
  { value: "active", label: msg({ context: "threads working now" })`Active work` },
  { value: "calendar", label: msg("Calendar") },
] as const;

function Choice<T extends string>(props: {
  label: string;
  value: T;
  options: ReadonlyArray<{ readonly value: T; readonly label: string | Msg }>;
  onChange: (value: T) => void;
}) {
  const m = useMessages();
  return (
    <div className="grid gap-1.5">
      <span className="text-muted-foreground text-xs">{props.label}</span>
      <ToggleGroup
        aria-label={props.label}
        className="w-full"
        value={[props.value]}
        onValueChange={([next]) => next && props.onChange(next as T)}
      >
        {props.options.map(({ value, label }) => (
          <ToggleGroupItem key={value} value={value} className="flex-1">
            {m(label)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

function Toggle(props: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex items-center gap-3">
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer text-sm">
        {props.label}
      </label>
      <Switch id={id} size="sm" checked={props.checked} onCheckedChange={props.onChange} />
    </div>
  );
}

/** Every choice about how the sidebar looks, applied as you make it. */
export function CustomizePanel(props: {
  readonly triggerClassName: string;
  readonly environments: ReadonlyArray<{
    readonly environmentId: EnvironmentId;
    readonly label: string;
  }>;
  readonly excludedEnvironmentIds: ReadonlySet<EnvironmentId>;
  readonly onChangeEnvironmentFilter: (next: ReadonlySet<EnvironmentId>) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const { options, changeOptions } = useSidebarOptions();
  const workingSection = useClientSettings((settings) => settings.sidebarWorkingShelfEnabled);
  const updateSettings = useUpdatePrimarySettings();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const divider = <div className="h-px bg-border" />;
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger aria-label={gt`Customize sidebar`} className={props.triggerClassName}>
        <SlidersHorizontalIcon className="size-4" />
      </PopoverTrigger>
      <PopoverPopup align="start" side="bottom" width="sm" aria-label={gt`Customize sidebar`}>
        <div className="grid gap-3.5">
          <div className="grid gap-1.5">
            <Choice
              label={gt`Threads in sections`}
              value={options.rows}
              options={ROW_STYLES}
              onChange={(rows) => changeOptions({ rows })}
            />
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                void navigate({ to: "/settings/appearance", hash: "sidebar-row-layout" });
              }}
              className="flex cursor-pointer items-center gap-1 rounded-sm text-left text-muted-foreground text-xs outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            >
              {gt`Choose what each row shows`}
              <ChevronRightIcon className="size-3" />
            </button>
          </div>
          <Choice
            label={gt`Moons`}
            value={options.captains}
            options={CAPTAIN_SIZES}
            onChange={(captains) => changeOptions({ captains })}
          />
          <Choice
            label={gt`Sort sections by`}
            value={options.sort}
            options={SORTS}
            onChange={(sort) => changeOptions({ sort })}
          />
          {divider}
          <div className="grid gap-2.5">
            <Toggle
              label={gt`Move working threads to Working`}
              checked={workingSection}
              onChange={(checked) => updateSettings({ sidebarWorkingShelfEnabled: checked })}
            />
            <Toggle
              label={gt`Keep moons' threads open`}
              checked={options.openCrews}
              onChange={(openCrews) => changeOptions({ openCrews })}
            />
            <Toggle
              label={gt`Animate moons`}
              checked={options.motion}
              onChange={(motion) => changeOptions({ motion })}
            />
            <Toggle
              label={gt`Section icons and colors`}
              checked={options.icons}
              onChange={(icons) => changeOptions({ icons })}
            />
          </div>
          {divider}
          <div className="grid gap-2.5">
            {VIEWS.map(({ value, label }) => (
              <Toggle
                key={value}
                label={gt({ context: "switch, view in the sidebar" })`Show ${{ view: m(label) }}`}
                checked={!options.hiddenViews.includes(value)}
                onChange={() => changeOptions({ hiddenViews: toggled(options.hiddenViews, value) })}
              />
            ))}
          </div>
          {props.environments.length > 1 ? (
            <>
              {divider}
              <div className="grid gap-2.5">
                {props.environments.map(({ environmentId, label }) => (
                  <Toggle
                    key={environmentId}
                    label={label}
                    checked={!props.excludedEnvironmentIds.has(environmentId)}
                    onChange={(checked) => {
                      const next = new Set(props.excludedEnvironmentIds);
                      if (checked) next.delete(environmentId);
                      else next.add(environmentId);
                      props.onChangeEnvironmentFilter(next);
                    }}
                  />
                ))}
              </div>
            </>
          ) : null}
        </div>
      </PopoverPopup>
    </Popover>
  );
}
