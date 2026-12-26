import type { ComponentProps, ReactElement, ReactNode } from "react";

import { cn } from "~/lib/utils";
import type { CaptainLook } from "./captains.logic";
import { PixelAvatar } from "./PixelAvatar";
import { ThreadHoverCardTrigger } from "../ThreadHoverCard";

export interface MoonRowProps {
  readonly look: CaptainLook;
  readonly name: string;
  /** The moon that the others branch off. */
  readonly isRoot: boolean;
  readonly isWorking: boolean;
  readonly isAsleep: boolean;
  readonly isActive: boolean;
  /** False while the user has animations off. */
  readonly motion: boolean;
  /** What the user has to do for it, and what opens the place to do that. */
  readonly ask: { readonly label: ReactNode; readonly onOpen: () => void } | null;
  /** Stands in for the name's end while the user holds the shortcut key. */
  readonly jump: string | undefined;
  readonly card: ReactElement;
  readonly cardDisabled: boolean;
  /** Undefined without a crew. */
  readonly isExpanded: boolean | undefined;
  readonly onPress: () => void;
  /** The buttons beside the first moon. */
  readonly controls?: ReactNode;
  readonly crew: ReactNode;
  /** Takes threads that are dropped anywhere on the moon or its crew. */
  readonly zone: ComponentProps<"div">;
  readonly row: ComponentProps<"div">;
}

/** One moon: its branch off the line, its face and its name, then what it needs from the user. */
export function MoonRow(props: MoonRowProps) {
  const { ask, isRoot, motion } = props;
  return (
    <div
      {...props.zone}
      data-moon-row={isRoot ? "root" : "branch"}
      data-asks={ask ? "" : undefined}
      data-asleep={props.isAsleep ? "" : undefined}
    >
      <div {...props.row} className={cn("moon-line", props.isActive && "moon-line-open")}>
        {isRoot ? null : (
          <svg aria-hidden className="moon-branch" width="56" height="52">
            <path d="M22 2C22 20 30 26 50 26" />
            {(props.isWorking || ask) && motion ? <circle r="2.4" /> : null}
          </svg>
        )}
        <ThreadHoverCardTrigger
          card={props.card}
          disabled={props.cardDisabled}
          render={
            <button
              type="button"
              aria-current={props.isActive ? "page" : undefined}
              aria-expanded={props.isExpanded}
              onClick={props.onPress}
              className="moon-name"
            />
          }
        >
          <PixelAvatar
            look={props.look}
            mood={props.isAsleep ? "asleep" : motion ? "awake" : undefined}
            className={isRoot ? "size-11" : "size-7.5"}
          />
          <span className="min-w-0 truncate" dir="auto">
            {props.name}
          </span>
        </ThreadHoverCardTrigger>
        {props.jump ? (
          <span className="moon-ask text-sidebar-muted-foreground">{props.jump}</span>
        ) : ask ? (
          <button type="button" onClick={ask.onOpen} className="moon-ask cursor-pointer">
            {ask.label}
          </button>
        ) : null}
        {props.controls}
      </div>
      {props.crew}
    </div>
  );
}
