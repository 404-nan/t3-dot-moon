import type { ProjectIconColor } from "@t3tools/contracts";
import { type Msg, msg } from "gt-react";

interface Sprite {
  /** The Lucide icon stored on the captain's group: other clients draw that icon. */
  readonly icon: string;
  readonly label: string | Msg;
  /** SVG path data on a 28 by 28 grid. The body is filled with the captain's color. */
  readonly body: string;
  /** Rings, tails and rays, drawn as strokes in a lighter tint. */
  readonly line?: string;
  /** Craters and stripes, a darker tint. */
  readonly shade?: string;
  /** Left eye x, y of both eyes, right eye x. */
  readonly eyes: readonly [number, number, number];
  /** The shade is a dark face, so the eyes shine instead. */
  readonly glow?: true;
}

const disc = (x: number, y: number, r: number) =>
  `M${x-r} ${y}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0z`;

export const SPRITES: ReadonlyArray<Sprite> = [
  {
    icon: "hard-hat",
    label: msg("Saturn"),
    body: disc(14,14,8.8),
    line: "M6.6 16.2C2.6 18.6 .9 20.6 1.6 21.8c1.2 2 8-.2 14.2-3.9S27.6 9 26.4 7c-.7-1.2-3.3-.9-6.7 .3",
    eyes: [10.9,11.3,16.7],
  },
  {
    icon: "video",
    label: msg({ context: "a character in the sky" })`Star`,
    body: "M14 3L17.9 9.7L25.4 11.3L20.3 17L21.1 24.7L14 21.6L6.9 24.7L7.7 17L2.6 11.3L10.1 9.7z",
    eyes: [11.2,15,16.8],
  },
  {
    icon: "package",
    label: msg("Asteroid"),
    body: "M9 4L18 3L24.5 9L25 17L19 24.5L10 24L3.5 18L4 9z",
    shade: disc(20,8.5,2.2)+disc(8.5,20,1.8)+disc(19,20.5,1.3),
    eyes: [10.4,13.5,16.4],
  },
  {
    icon: "clapperboard",
    label: msg("Eclipse"),
    body: disc(14,14,8.6),
    line: disc(14,14,12.2),
    shade: disc(14,14,9.6),
    eyes: [11.2,14,16.8],
    glow: true,
  },
  {
    icon: "megaphone",
    label: msg("Comet"),
    body: disc(10.5,17.5,8.6),
    line: "M17 7L21 3M20.5 11.5L26.5 5.5M22.5 17.5L26 14",
    eyes: [7.5,17.5,13.3],
  },
  {
    icon: "graduation-cap",
    label: msg("Half moon"),
    body: "M2.5 19a11.5 11.5 0 0 1 23 0z",
    shade: disc(20,13.5,1.9)+disc(8.2,12,1.3),
    eyes: [11.2,15.4,16.8],
  },
  {
    icon: "handshake",
    label: msg("Full moon"),
    body: disc(14,14,12),
    shade: disc(20.2,7.8,2.3)+disc(7,20,1.9)+disc(20.5,20.5,1.4)+disc(9.5,6.3,1.2),
    eyes: [10.6,13.8,17.4],
  },
  {
    icon: "compass",
    label: msg("Evening star"),
    body: "M14 1.5Q17.6 10.4 26.5 14Q17.6 17.6 14 26.5Q10.4 17.6 1.5 14Q10.4 10.4 14 1.5z",
    eyes: [11.4,14,16.6],
  },
  {
    icon: "bot",
    label: msg("Satellite"),
    body: "M9 8.5h10v11h-10z",
    line: "M2 9.5v9M5 9.5v9M26 9.5v9M23 9.5v9M14 7V3",
    eyes: [11.6,13.8,16.4],
  },
  {
    icon: "ghost",
    label: msg({ context: "a character in the sky" })`Cloud`,
    body: disc(8,17,5.5)+disc(14,12,7)+disc(20.5,17,5.5)+"M8 15v7.5h12.5v-7.5z",
    eyes: [11.2,14.5,16.8],
  },
  {
    icon: "cat",
    label: msg("Cat moon"),
    body: disc(14,16,10)+"M12 8L5 3.5V13zM23 13V3.5L16 8z",
    shade: disc(20,21,1.7)+disc(8,21,1.2),
    eyes: [10.6,15,17.4],
  },
  {
    icon: "rocket",
    label: msg("Rocket"),
    body: "M14 2C20 6 20.5 13 19 20H9C7.5 13 8 6 14 2zM8 14L4 20.5L8.5 19zM20 14L24 20.5L19.5 19z",
    line: "M11.5 24v1M14 24v2.5M16.5 24v1",
    eyes: [11.6,12.5,16.4],
  },
  {
    icon: "flask-conical",
    label: msg("Crescent"),
    body: "M17.5 2.5A12 12 0 1 0 25.5 18A9.2 9.2 0 0 1 17.5 2.5z",
    line: "M22.5 6v4M20.5 8h4",
    shade: disc(9,21,1.6),
    eyes: [7.2,13.5,12.4],
  },
  {
    icon: "mail",
    label: msg("Companion moon"),
    body: disc(10.5,16.5,8.5),
    line: disc(22, 7, 1),
    eyes: [8,16,13],
  },
  {
    icon: "shield",
    label: msg("Spacesuit"),
    body: "M8 3.5h12a5 5 0 0 1 5 5v9a5 5 0 0 1-5 5h-12a5 5 0 0 1-5-5v-9a5 5 0 0 1 5-5z",
    line: "M9 26h10",
    shade: "M9.5 7h9a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-9a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3z",
    eyes: [11,13,17],
    glow: true,
  },
  {
    icon: "bug",
    label: msg("UFO"),
    body: "M7 14a7 8.5 0 0 1 14 0zM2.5 16.5C4 13 24 13 25.5 16.5C24 21 4 21 2.5 16.5z",
    line: "M8 22.5l-1.5 3M14 23v3M20 22.5l1.5 3",
    eyes: [11.6,10.8,16.4],
  },
  {
    icon: "coffee",
    label: msg("Sun"),
    body: disc(14,14,7.6),
    line: "M14 1.7v1.6M14 24.7v1.6M1.7 14h1.6M24.7 14h1.6M5.3 5.3l1.1 1.1M21.6 21.6l1.1 1.1M5.3 22.7l1.1-1.1M21.6 6.4l1.1-1.1",
    eyes: [11.3,14,16.7],
  },
  {
    icon: "chart-column",
    label: msg("Jupiter"),
    body: disc(14,14,12),
    shade: "M4.2 7h19.6a12 12 0 0 1 1.3 2.6h-22.2a12 12 0 0 1 1.3-2.6zM2.9 18.4h22.2a12 12 0 0 1-1.3 2.6h-19.6a12 12 0 0 1-1.3-2.6z",
    eyes: [10.6,14,17.4],
  },
];

/** T3 Code's icon colors, tuned to sit on a dark sidebar. Order is the picker's order. */
export const LOOK_COLORS: Readonly<Record<ProjectIconColor, string>> = {
  violet: "#7a5ce0",
  indigo: "#5b67e8",
  blue: "#4a78dc",
  sky: "#3f9fdc",
  cyan: "#35adbd",
  teal: "#3f9e96",
  emerald: "#35a878",
  green: "#4fae5a",
  lime: "#8db33f",
  yellow: "#d3b03a",
  amber: "#d99a35",
  orange: "#dd8135",
  red: "#db5a52",
  rose: "#de5878",
  pink: "#d6518f",
  fuchsia: "#c052cf",
  purple: "#9a5ad8",
  gray: "#8a8f98",
};
