import { useId } from "react";

import { cn } from "~/lib/utils";

/**
 * A moon drawn in dots. `lit` runs from 0, a new moon, to 1, a full one. The dots are square and
 * touch, so give it a size that is a multiple of `dots` to keep every edge sharp. Large moons read
 * better with `spaced`, which draws round dots with room between them.
 */
export function MoonPhase(props: {
  readonly lit: number;
  readonly dots?: number;
  readonly spaced?: boolean;
  readonly className?: string;
}) {
  const id = useId();
  const dots = props.dots ?? 8;
  const radius = dots / 2;
  const rows = Array.from({ length: dots }, (_, y) => {
    const half = Math.sqrt(radius ** 2 - (y + 0.5 - radius) ** 2);
    const start = Math.round(radius - half);
    const width = dots - 2 * start;
    // The light comes in from the right, and its edge follows the curve of the moon.
    const light = Math.round(width * Math.min(Math.max(props.lit, 0), 1));
    return { y, start, dark: width - light, light };
  });
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${dots} ${dots}`}
      shapeRendering={props.spaced ? "auto" : "crispEdges"}
      fill={props.spaced ? `url(#${id})` : "currentColor"}
      className={cn("size-4 shrink-0", props.className)}
    >
      {props.spaced ? (
        <pattern id={id} width={1} height={1} patternUnits="userSpaceOnUse">
          <circle cx={0.5} cy={0.5} r={0.4} fill="currentColor" />
        </pattern>
      ) : null}
      {rows.map(({ y, start, dark, light }) => (
        <g key={y}>
          <rect x={start} y={y} width={dark} height={1} opacity={0.25} />
          <rect x={start + dark} y={y} width={light} height={1} />
        </g>
      ))}
    </svg>
  );
}
