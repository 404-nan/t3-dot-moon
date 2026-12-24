import type { CSSProperties } from "react";

import { cn } from "~/lib/utils";
import "./captains.css";
import { LOOK_COLORS, SPRITES } from "./sprites";
import type { CaptainLook } from "./captains.logic";

const SPRITE_BY_ICON = new Map(SPRITES.map((sprite) => [sprite.icon, sprite]));

/** The creature for an icon name. Agents may store any Lucide name, so unknown ones hash to one. */
export function spriteFor(icon: string): string {
  if (SPRITE_BY_ICON.has(icon)) return icon;
  let hash = 0;
  for (const char of icon) hash = (Math.imul(hash, 31) + char.codePointAt(0)!) >>> 0;
  return SPRITES[hash % SPRITES.length]!.icon;
}

export type Mood = "awake" | "working" | "attention" | "asleep";

export function PixelAvatar(props: {
  look: CaptainLook;
  className?: string;
  /** What the creature acts out. Without one it stands still. */
  mood?: Mood | undefined;
}) {
  const sprite = SPRITE_BY_ICON.get(spriteFor(props.look.name))!;
  const color = LOOK_COLORS[props.look.color];
  const tint = `color-mix(in oklab, ${color}, white 45%)`;
  const [left, eyeY, right] = sprite.eyes;
  // Different creatures blink at different times.
  const delay = -((props.look.name.length * 7 + props.look.color.length * 11) % 60) / 10;
  return (
    <svg
      aria-hidden
      viewBox="0 0 28 28"
      data-mood={props.mood}
      className={cn("size-8 shrink-0", props.className)}
      style={{ "--captain-delay": `${delay}s` } as CSSProperties}
    >
      <path d={sprite.body} fill={color} stroke={color} strokeWidth={1.6} strokeLinejoin="round" />
      {sprite.shade ? (
        <path d={sprite.shade} fill="#0b0b10" fillOpacity={sprite.glow ? 0.8 : 0.2} />
      ) : null}
      {sprite.line ? (
        <path
          d={sprite.line}
          fill="none"
          stroke={tint}
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
      <g className="captain-eyes" fill={sprite.glow ? tint : "#0b0b10"}>
        {[left, right].map((x) => (
          <rect key={x} x={x - 1.4} y={eyeY - 2.3} width={2.8} height={4.6} rx={1.4} />
        ))}
      </g>
    </svg>
  );
}
