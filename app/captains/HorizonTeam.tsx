import { part, plural, useGT } from "gt-react";
import { type ReactNode, type RefObject, useEffect, useRef, useState } from "react";

import { useMediaQuery } from "../../hooks/useMediaQuery";
import { useRenderedAppearance } from "../../hooks/useTheme";
import { cn } from "~/lib/utils";
import { moodOf } from "./CaptainCard";
import { activityOf, type Captain } from "./captains.logic";
import ground from "./ground.png";
import {
  dotSize,
  Horizon,
  type HorizonColors,
  type HorizonLight,
  type HorizonShape,
  placesOn,
  type Quiet,
  standAt,
  type Terrain,
} from "./horizon";
import { PixelAvatar } from "./PixelAvatar";
import { crewZone, DROP, useSidebarDrag } from "./sidebarDrag";
import { useSidebarOptions } from "./sidebarOptions";
import { showView, type useWork } from "./WorkPanel";

type Work = ReturnType<typeof useWork>;

/** From the ground up to the top of a name. */
export const TEAM_HEIGHT = 96;
const STEPS_PER_SECOND = 12;
/** With less room than this, what somebody is for would be cut off after a word or two. */
const WORDY = 128;

const COLORS: Readonly<Record<"light" | "dark", HorizonColors>> = {
  dark: { ink: [238, 236, 229], amber: [255, 176, 66], paper: false },
  light: { ink: [25, 25, 23], amber: [240, 164, 41], paper: true },
};

/**
 * A page above the edge of a moon. The moons of the team stand there, lit when they work, and take
 * the threads that are dropped on them.
 */
export function HorizonStage(props: {
  readonly work: Work;
  readonly team: boolean;
  readonly children: (shape: HorizonShape) => ReactNode;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [shape, setShape] = useState<HorizonShape | null>(null);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.round(entry!.contentRect.width);
      const height = Math.round(entry!.contentRect.height);
      if (width > 0 && height > 0)
        setShape({ width, height, top: Math.round(height * 0.66), radius: width * 0.76 });
    });
    observer.observe(stage.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div
        ref={stage}
        {...{ [DROP.crewArea]: "" }}
        className="relative isolate h-full min-h-136 overflow-hidden"
      >
        {shape ? (
          <>
            <Scene {...props} stage={stage} shape={shape} />
            {props.children(shape)}
          </>
        ) : null}
      </div>
    </div>
  );
}

type Standing = ReturnType<typeof standingOf>;

const BUSY = ["attention", "unread", "working"] as const;

/** What a captain and its threads are up to, and the thread that says so. */
function standingOf({ board }: Work, captain: Captain) {
  for (const state of BUSY) {
    const found = board[state].filter((one) => one.captain?.key === captain.key);
    if (found.length > 0) return { state, captain, threads: found.map(({ thread }) => thread) };
  }
  return { state: "idle" as const, captain, threads: [] };
}

function Scene(props: {
  readonly work: Work;
  readonly team: boolean;
  readonly stage: RefObject<HTMLDivElement | null>;
  readonly shape: HorizonShape;
}) {
  const { work, shape } = props;
  const gt = useGT();
  const motion = useSidebarOptions().options.motion;
  const calm = useMediaQuery("(prefers-reduced-motion: reduce)");
  const aimed = useSidebarDrag(({ target }) => (target?.kind === "crew" ? target.key : null));
  const everyone = props.team ? work.board.captains : [];
  const { gap, angles } = placesOn(shape, everyone.length);
  const hidden = everyone.length > angles.length ? everyone.length - angles.length + 1 : 0;
  // When there is no room for all, whoever waits for you keeps a place.
  const team = everyone.map((captain) => standingOf(work, captain));
  const kept = [...BUSY, "idle"]
    .flatMap((state) => team.filter((standing) => standing.state === state))
    .slice(0, team.length - hidden);
  const shown = team
    .filter((standing) => kept.includes(standing))
    .map((standing, index) => ({ ...standing, angle: angles[index]! }));
  const lights = shown.flatMap(({ state, captain, angle }): HorizonLight[] =>
    state === "idle" && captain.key !== aimed
      ? []
      : [
          {
            key: captain.key,
            angle,
            amber: state === "attention" || state === "unread",
            gap,
            aimed: captain.key === aimed,
          },
        ],
  );
  const spot = (angle: number) => {
    const { x, y } = standAt(shape, angle);
    return { left: x, top: y + 3, width: gap - 8 };
  };

  return (
    <>
      <Ground
        stage={props.stage}
        shape={shape}
        lights={JSON.stringify(lights)}
        moving={motion && !calm}
      />
      <ul aria-label={gt`Moons`}>
        {shown.map((standing) => (
          <li
            key={standing.captain.key}
            className="absolute -translate-x-1/2 -translate-y-full"
            style={spot(standing.angle)}
          >
            <Moon
              work={work}
              standing={standing}
              motion={motion}
              crowded={gap < WORDY}
              aimed={standing.captain.key === aimed}
            />
          </li>
        ))}
        {hidden === 0 ? null : (
          <li
            className="absolute flex -translate-x-1/2 -translate-y-full justify-center"
            style={spot(angles.at(-1)!)}
          >
            <button
              type="button"
              aria-label={gt`Show all moons`}
              onClick={() => showView("map")}
              className="mb-2 h-8 cursor-pointer rounded-full border border-foreground/15 bg-background px-3 text-sm tabular-nums outline-none hover:border-foreground/40 focus-visible:ring-2 focus-visible:ring-ring"
            >
              +{hidden}
            </button>
          </li>
        )}
      </ul>
    </>
  );
}

function Moon(props: {
  readonly work: Work;
  readonly standing: Standing;
  readonly motion: boolean;
  readonly crowded: boolean;
  readonly aimed: boolean;
}) {
  const { work, standing, motion, crowded, aimed } = props;
  const { state, captain, threads } = standing;
  const waits = state === "attention" || state === "unread";
  const mood = moodOf(state, activityOf(captain.thread), work.now);
  return (
    <button
      type="button"
      {...crewZone(captain)}
      onClick={() => work.open((waits && threads[0]) || captain.thread)}
      className="group flex w-full cursor-pointer flex-col items-center rounded-2xl text-center outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span data-quiet className="max-w-full truncate font-medium text-sm leading-4.5" dir="auto">
        {captain.thread.title}
      </span>
      {crowded && state === "idle" ? null : (
        <span
          data-quiet
          className={cn(
            "truncate text-xs leading-4.5 max-sm:sr-only",
            crowded ? "max-w-[calc(100%+1.5rem)]" : "max-w-full",
            waits ? "text-warning" : "text-muted-foreground",
          )}
        >
          <Words standing={standing} />
        </span>
      )}
      <span
        className={cn(
          "mt-[7px] transition-transform duration-200 group-hover:-translate-y-1 motion-reduce:transition-none",
          aimed && "-translate-y-1",
        )}
      >
        <PixelAvatar look={captain.look} mood={motion ? mood : undefined} className="size-14" />
      </span>
    </button>
  );
}

function Words({ standing }: { readonly standing: Standing }) {
  const gt = useGT();
  const { state, captain, threads } = standing;
  if (state === "attention") return gt`Needs your answer`;
  if (state === "unread") return gt`New reply`;
  if (state === "working") {
    const count = threads.filter(({ id }) => id !== captain.thread.id).length;
    return count > 0
      ? gt`${plural(
          { count },
          {
            one: part`${{ count }} thread running`,
            other: part`${{ count }} threads running`,
          },
        )}`
      : gt`Working`;
  }
  return captain.role || gt`Moon`;
}

/** The picture behind the page. The dots keep away from everything marked `data-quiet`. */
function Ground(props: {
  readonly stage: RefObject<HTMLDivElement | null>;
  readonly shape: HorizonShape;
  /** As JSON, so that the same lights are the same value. */
  readonly lights: string;
  readonly moving: boolean;
}) {
  const { stage, shape, lights, moving } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const [horizon, setHorizon] = useState<Horizon | null>(null);
  const appearance = useRenderedAppearance();
  const pixelRatio = window.devicePixelRatio;
  // Renders again when the window moves to a screen with other pixels.
  useMediaQuery(`(resolution: ${pixelRatio}dppx)`);
  const dot = dotSize(pixelRatio);

  useEffect(() => {
    let stale = false;
    // While somebody drags the edge of the window, the picture waits for the last size.
    const timer = setTimeout(() => {
      loadTerrain().then(
        (terrain) => stale || setHorizon(new Horizon(shape, dot, terrain, COLORS[appearance])),
        (error) => console.error("[CAPTAINS] Could not load the ground of the moon.", error),
      );
    }, 60);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [shape, dot, appearance]);

  useEffect(() => {
    const page = stage.current;
    const context = canvas.current?.getContext("2d");
    // The ground of another size takes long to light, and it is gone in a moment.
    if (horizon?.shape !== shape || !page || !context) return;
    const seconds = () => (moving ? performance.now() / 1000 : 0);
    const paint = () => {
      horizon.setQuiet(wordsOn(page));
      horizon.paint(context, seconds());
    };
    horizon.setLights(JSON.parse(lights) as HorizonLight[], !moving);
    paint();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const paintSoon = () => {
      clearTimeout(timer);
      timer = setTimeout(paint, 120);
    };
    const watcher = new MutationObserver(paintSoon);
    watcher.observe(page, { subtree: true, childList: true, characterData: true });
    page.addEventListener("scroll", paintSoon, { capture: true, passive: true });
    const beat = moving
      ? setInterval(() => {
          if (!document.hidden) horizon.step(context, seconds());
        }, 1000 / STEPS_PER_SECOND)
      : undefined;
    return () => {
      clearInterval(beat);
      clearTimeout(timer);
      watcher.disconnect();
      page.removeEventListener("scroll", paintSoon, { capture: true });
    };
  }, [horizon, shape, lights, moving, stage]);

  return horizon ? (
    <canvas
      ref={canvas}
      aria-hidden
      width={horizon.columns}
      height={horizon.rows}
      className="pointer-events-none absolute top-0 left-0 -z-10 max-w-none [image-rendering:pixelated]"
      style={{ width: horizon.columns * horizon.dot, height: horizon.rows * horizon.dot }}
    />
  ) : null;
}

/** Where the words are. A line that is cut off ends where its box or its list ends. */
function wordsOn(page: HTMLElement): Quiet[] {
  const origin = page.getBoundingClientRect();
  const range = document.createRange();
  return Array.from(page.querySelectorAll("[data-quiet]"), (element) => {
    range.selectNodeContents(element);
    const words = range.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    const list = element.closest("[data-quiet-list]")?.getBoundingClientRect() ?? origin;
    const left = Math.max(words.left, box.left, list.left);
    const top = Math.max(words.top, list.top);
    return {
      x: left - origin.left,
      y: top - origin.top,
      width: Math.min(words.right, box.right, list.right) - left,
      height: Math.min(words.bottom, list.bottom) - top,
    };
    // Words for a screen reader only are in a box of one pixel.
  }).filter(({ width, height }) => width > 1 && height > 1);
}

let terrain: Promise<Terrain> | undefined;

/** The shape of the ground, read once from its picture. */
function loadTerrain(): Promise<Terrain> {
  terrain ??= (async () => {
    const image = new Image();
    image.src = ground;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    return context.getImageData(0, 0, image.width, image.height);
  })();
  return terrain;
}
