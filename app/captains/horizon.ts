/**
 * The edge of a moon, painted in dots, with a light on the ground wherever somebody works. Dim
 * parts are dots and bright parts melt into a glow. The ground, the rim and the stars are worked
 * out once for a size. After that, only the dots that a light reaches are painted again.
 */

/** All lengths are CSS pixels. */
export interface HorizonShape {
  readonly width: number;
  readonly height: number;
  /** How far down the highest point of the moon is. */
  readonly top: number;
  readonly radius: number;
}

export interface HorizonLight {
  readonly key: string;
  /** How far around the moon it stands, in radians. The highest point is 0. */
  readonly angle: number;
  readonly amber: boolean;
  /** How far away the next one stands. Lights that stand close together are smaller. */
  readonly gap: number;
  /** Somebody holds a chat over it, and its light is turned up. */
  readonly aimed: boolean;
}

export interface HorizonColors {
  readonly ink: Rgb;
  readonly amber: Rgb;
  /** On paper the shadows are printed in ink, and so is the light of somebody who works. */
  readonly paper: boolean;
}

/** Height in red, and the slope along and across the edge in green and blue. */
export type Terrain = Pick<ImageData, "data" | "width" | "height">;
/** Text that the dots stay away from. */
export type Quiet = Pick<DOMRectReadOnly, "x" | "y" | "width" | "height">;
type Rgb = readonly [number, number, number];

export const standAt = ({ width, top, radius }: HorizonShape, angle: number) => ({
  x: width / 2 + Math.sin(angle) * radius,
  y: top + (1 - Math.cos(angle)) * radius,
});

/** From the edge of the window to the middle of somebody, and from its bottom to their feet. */
const EDGE = 56;
const FLOOR = 8;
const CLOSE = 96;

/**
 * Where `count` stand: evenly around the highest point, and close enough that all of them fit. A
 * narrow or a low window has fewer places than `count`.
 */
export function placesOn({ width, height, top, radius }: HorizonShape, count: number) {
  const toSide = Math.asin(Math.min(1, Math.max(0, width / 2 - EDGE) / radius));
  const toFloor = Math.acos(Math.max(0, 1 - Math.max(0, height - top - FLOOR) / radius));
  const reach = 2 * radius * Math.min(toSide, toFloor);
  const places = Math.min(count, Math.floor(reach / CLOSE) + 1);
  const gap = Math.min(Math.max(144, width * 0.12), reach / Math.max(1, places - 1));
  return {
    gap,
    angles: Array.from({ length: places }, (_, n) => ((n - (places - 1) / 2) * gap) / radius),
  };
}

/** The size of one dot. It covers whole pixels of the screen, or the dots would show stripes. */
export const dotSize = (pixelRatio: number) =>
  Math.max(1, Math.round(2 * pixelRatio)) / pixelRatio;

const DITHER = Float32Array.from(
  [
    0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60,
    28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47,
    7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21,
  ],
  (rank) => (rank + 0.5) / 64,
);

const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(Math.max((value - from) / (to - from), 0), 1);
  return t * t * (3 - 2 * t);
};

const noise = (column: number, row: number) => {
  let hash = (Math.imul(column, 374761393) + Math.imul(row, 668265263)) | 0;
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
};

/** The terrain covers this much of the edge, and reaches this far toward the middle. */
const TERRAIN_ANGLE = (100 * Math.PI) / 180;
const TERRAIN_DEPTH = 0.36;
const RELIEF = 2.2;
/** The sun is low and on the right, so every crater throws a shadow. */
const SUN: Rgb = [0.86, 0.5, -0.1];
/** The lamp hangs this far above the ground. */
const LAMP = 5;
/** A light has its full size when the next one stands this far away. */
const ROOMY = 140;
/** How much wider and stronger the light gets under a chat that somebody holds. */
const AIMED = 1.45;
/** Below this, a light adds nothing anyone can see. */
const FAINT = 0.012;

interface Glow {
  readonly light: HorizonLight;
  /** The dots that the light reaches, and how much of it arrives there. */
  readonly dots: Uint32Array;
  readonly reach: Float32Array;
  power: number;
  target: number;
}

export class Horizon {
  readonly columns: number;
  readonly rows: number;
  readonly shape: HorizonShape;
  readonly dot: number;
  private readonly colors: HorizonColors;
  private readonly image: ImageData;
  /** The ground without any light, a normal for every dot of it, and how bright the ground is. */
  private readonly base: Float32Array;
  private readonly normals: Float32Array;
  private readonly height: Float32Array;
  /** How much ink the shadows take on paper. */
  private readonly shade: Float32Array;
  private readonly hush: Float32Array;
  private readonly sum: Float32Array;
  private readonly amberSum: Float32Array;
  private glows: Glow[] = [];
  /** The dots that the lights change. The others in their reach never show, however bright. */
  private litDots: number[] = [];

  constructor(shape: HorizonShape, dot: number, terrain: Terrain, colors: HorizonColors) {
    this.shape = shape;
    this.dot = dot;
    this.colors = colors;
    this.columns = Math.ceil(shape.width / dot);
    this.rows = Math.ceil(shape.height / dot);
    const count = this.columns * this.rows;
    this.image = new ImageData(this.columns, this.rows);
    this.base = new Float32Array(count);
    this.normals = new Float32Array(count * 3);
    this.height = new Float32Array(count).fill(-1);
    this.shade = new Float32Array(count);
    this.hush = new Float32Array(count).fill(1);
    this.sum = new Float32Array(count);
    this.amberSum = new Float32Array(count);
    this.layGround(terrain);
  }

  private layGround({ data, width, height }: Terrain) {
    const { base, normals, dot, columns } = this;
    const { radius } = this.shape;
    const centerX = this.shape.width / 2;
    const centerY = this.shape.top + radius;
    const sample = (at: number, channel: number, fx: number, fy: number) => {
      const from = at + channel;
      const below = from + width * 4;
      return (
        ((data[from]! * (1 - fx) + data[from + 4]! * fx) * (1 - fy) +
          (data[below]! * (1 - fx) + data[below + 4]! * fx) * fy) /
        255
      );
    };
    for (let row = 0; row < this.rows; row++) {
      const dy = centerY - (row + 0.5) * dot;
      for (let column = 0; column < columns; column++) {
        const dx = (column + 0.5) * dot - centerX;
        const distance = Math.hypot(dx, dy);
        const above = distance - radius;
        const index = row * columns + column;
        if (above < 0) {
          const out = distance / radius;
          const facing = Math.sqrt(1 - out * out);
          const angle = Math.atan2(dx, dy);
          const u = Math.min(Math.max((angle / TERRAIN_ANGLE + 0.5) * width - 0.5, 0), width - 2);
          const v = Math.min(Math.max(((1 - out) / TERRAIN_DEPTH) * height - 0.5, 0), height - 2);
          const at = ((v | 0) * width + (u | 0)) * 4;
          const fx = u - (u | 0);
          const fy = v - (v | 0);
          const bright = sample(at, 0, fx, fy);
          const across = (sample(at, 1, fx, fy) - 0.5) * RELIEF;
          const along = (sample(at, 2, fx, fy) - 0.5) * RELIEF;
          const sin = Math.sin(angle);
          const cos = Math.cos(angle);
          const x = sin * out - across * sin * facing - along * cos;
          const y = cos * out - across * cos * facing + along * sin;
          const z = facing + across * out;
          const length = Math.hypot(x, y, z);
          normals[index * 3] = x / length;
          normals[index * 3 + 1] = y / length;
          normals[index * 3 + 2] = z / length;
          this.height[index] = bright;
          const sun = (x * SUN[0] + y * SUN[1] + z * SUN[2]) / length;
          const deep = smooth(-300, -20, above);
          base[index] = 0.44 * Math.max(0, sun) * (0.3 + 1.3 * bright) * deep;
          this.shade[index] = Math.max(0, 0.5 * deep - 1.5 * base[index]!);
        }
        const rim = Math.exp((-above * above) / 2.2);
        base[index]! += 0.3 * rim;
        this.shade[index] = Math.max(this.shade[index]!, 0.7 * rim);
      }
    }
  }

  /** The dots fade out around `texts`. The stars keep further away, or one reads like a period. */
  setQuiet(texts: ReadonlyArray<Quiet>) {
    const { hush, dot, columns, rows } = this;
    const room = 14;
    const starless = 48;
    hush.fill(1);
    for (const text of texts) {
      const from = Math.max(0, Math.floor((text.y - room) / dot));
      const to = Math.min(rows, Math.ceil((text.y + text.height + room) / dot));
      const left = Math.max(0, Math.floor((text.x - starless) / dot));
      const right = Math.min(columns, Math.ceil((text.x + text.width + starless) / dot));
      for (let row = from; row < to; row++) {
        const y = (row + 0.5) * dot;
        const outY = Math.max(0, text.y - y, y - text.y - text.height);
        for (let column = left; column < right; column++) {
          const x = (column + 0.5) * dot;
          const outX = Math.max(0, text.x - x, x - text.x - text.width);
          const index = row * columns + column;
          // There is a star only where this is 1.
          hush[index] = Math.min(hush[index]!, 0.99 * smooth(0, room, Math.hypot(outX, outY)));
        }
      }
    }
  }

  /** New lights come up slowly, and those that are gone go down. With `now` they jump there. */
  setLights(lights: ReadonlyArray<HorizonLight>, now = false) {
    const same = (a: HorizonLight, b: HorizonLight) =>
      a.key === b.key &&
      a.angle === b.angle &&
      a.amber === b.amber &&
      a.gap === b.gap &&
      a.aimed === b.aimed;
    for (const glow of this.glows) {
      glow.target = lights.some((light) => same(light, glow.light)) ? 1 : 0;
      if (now) glow.power = glow.target;
    }
    for (const light of lights) {
      if (this.glows.some((glow) => same(glow.light, light))) continue;
      this.glows.push({ light, ...this.shine(light), power: now ? 1 : 0, target: 1 });
    }
    if (now) this.glows = this.glows.filter(({ target }) => target > 0);
    this.findLitDots();
  }

  private shine({ angle, amber, gap, aimed }: HorizonLight) {
    const { dot, columns, rows, normals, height } = this;
    const { radius } = this.shape;
    const centerX = this.shape.width / 2;
    const centerY = this.shape.top + radius;
    const more = aimed ? AIMED : 1;
    const size = Math.min(1, gap / ROOMY) * more;
    const lampX = Math.sin(angle) * (radius + LAMP * size);
    const lampY = Math.cos(angle) * (radius + LAMP * size);
    const foot = standAt(this.shape, angle);
    const power = (amber ? 0.85 : 1) * more;
    const span = Math.max(1, size);
    const dots: number[] = [];
    const reach: number[] = [];
    const top = Math.max(0, Math.floor((foot.y - 190 * span) / dot));
    const bottom = Math.min(rows, Math.ceil((foot.y + 300 * span) / dot));
    const left = Math.max(0, Math.floor((foot.x - 340 * span) / dot));
    const right = Math.min(columns, Math.ceil((foot.x + 340 * span) / dot));
    for (let row = top; row < bottom; row++) {
      const dy = centerY - (row + 0.5) * dot;
      for (let column = left; column < right; column++) {
        const dx = (column + 0.5) * dot - centerX;
        const distance = Math.hypot(dx, dy);
        const above = (distance - radius) / size;
        const index = row * columns + column;
        let light = 0;
        if (above < 0) {
          const toX = lampX - dx;
          const toY = lampY - dy;
          const toZ = -Math.sqrt(radius * radius - distance * distance);
          const away = Math.hypot(toX, toY, toZ);
          const facing =
            (normals[index * 3]! * toX +
              normals[index * 3 + 1]! * toY +
              normals[index * 3 + 2]! * toZ) /
            away;
          if (facing > 0) {
            light = (1.5 * facing * (0.35 + 1.1 * height[index]!)) / (1 + (away / size / 130) ** 2);
          }
        }
        const side = Math.abs(radius * (Math.atan2(dx, dy) - angle)) / size;
        const far = Math.hypot(side * 0.8, above);
        // A ball of light on the ground, a haze around it, and a streak along the rim.
        const thick = 1.1 + 6 * Math.exp(-side / 38);
        const deep = above > 0 ? above / thick : -above / (thick * 1.3);
        light +=
          1.9 * Math.exp(-((side / 30) ** 2) - (above / 9) ** 2) +
          (0.8 / (1 + (far / 24) ** 2)) * Math.exp(-far / 120) +
          Math.exp(-deep * deep) * Math.exp(-side / 90) +
          0.3 * Math.exp(-Math.abs(above) / (10 + side * 0.05)) * Math.exp(-side / 80);
        light *= power;
        if (light > FAINT) {
          dots.push(index);
          reach.push(light);
        }
      }
    }
    return { dots: Uint32Array.from(dots), reach: Float32Array.from(reach) };
  }

  /** Paints everything. The lights breathe with `seconds`. */
  paint(context: CanvasRenderingContext2D, seconds = 0) {
    this.gather(seconds);
    for (let index = 0; index < this.base.length; index++) this.paintDot(index);
    this.sum.fill(0);
    this.amberSum.fill(0);
    context.putImageData(this.image, 0, 0);
  }

  /** Paints only the dots that change with the lights, and sends only their rows to the screen. */
  step(context: CanvasRenderingContext2D, seconds: number) {
    if (this.glows.length === 0) return;
    for (const glow of this.glows) {
      glow.power += (glow.target - glow.power) * 0.22;
      if (glow.target === 0 && glow.power < 0.01) glow.power = 0;
    }
    this.gather(seconds);
    for (const index of this.litDots) this.paintDot(index);
    for (const { dots } of this.glows) {
      for (const index of dots) {
        this.sum[index] = 0;
        this.amberSum[index] = 0;
      }
    }
    const top = (this.litDots[0]! / this.columns) | 0;
    const bottom = ((this.litDots.at(-1)! / this.columns) | 0) + 1;
    context.putImageData(this.image, 0, 0, 0, top, this.columns, bottom - top);
    const count = this.glows.length;
    this.glows = this.glows.filter(({ power, target }) => power > 0 || target > 0);
    if (this.glows.length < count) this.findLitDots();
  }

  private gather(seconds: number) {
    for (const { light, dots, reach, power } of this.glows) {
      const breath = 1 - 0.14 * (1 - Math.cos(seconds * 1.6 + light.angle * 9)) * 0.5;
      const strength = power * breath;
      for (let n = 0; n < dots.length; n++) {
        const index = dots[n]!;
        const arrives = strength * reach[n]!;
        this.sum[index]! += arrives;
        if (light.amber) this.amberSum[index]! += arrives;
      }
    }
  }

  private findLitDots() {
    for (const { dots, reach } of this.glows) {
      for (let n = 0; n < dots.length; n++) this.sum[dots[n]!]! += reach[n]!;
    }
    this.litDots = [];
    for (let index = 0; index < this.sum.length; index++) {
      if (this.sum[index]! > 0 && this.canShow(index)) this.litDots.push(index);
    }
    this.sum.fill(0);
  }

  /** Whether `paintDot` can ever show this dot. Here `sum` is the most light that can arrive. */
  private canShow(index: number) {
    const column = index % this.columns;
    const row = (index / this.columns) | 0;
    const threshold = DITHER[(row & 7) * 8 + (column & 7)]!;
    const most = this.sum[index]!;
    if (this.colors.paper) return Math.max(this.shade[index]!, most * 1.3) > threshold;
    return (this.base[index]! + most - 0.022) * 1.55 > threshold || this.hasStar(column, row);
  }

  private hasStar(column: number, row: number) {
    return noise(column * 7 + 3, row * 13 + 5) > 0.9989;
  }

  private paintDot(index: number) {
    const { ink, amber, paper } = this.colors;
    const column = index % this.columns;
    const row = (index / this.columns) | 0;
    const threshold = DITHER[(row & 7) * 8 + (column & 7)]!;
    const hush = this.hush[index]!;
    const warm = this.amberSum[index]!;
    if (paper) {
      const glow = warm * hush;
      if (glow * 1.3 > threshold && warm * 2 > this.sum[index]!) {
        this.put(index, amber, amber, 0, 0.55 + 0.45 * smooth(0.2, 0.9, glow));
        return;
      }
      const dark = Math.max(this.shade[index]! - warm, this.sum[index]! - warm) * hush;
      this.put(index, ink, ink, 0, dark > threshold ? 0.6 + 0.4 * smooth(0.4, 1, dark) : 0);
      return;
    }
    const light = this.base[index]! + this.sum[index]!;
    const value = (light - 0.022) * hush;
    let alpha = 0;
    if (value * 1.55 > threshold) {
      alpha = 0.46 + 0.54 * smooth(0.25, 1.05, value);
    } else if (light < 0.02 && hush === 1 && this.height[index]! < 0) {
      if (this.hasStar(column, row)) alpha = 0.25 + 0.7 * noise(row, column) ** 3;
    }
    const share = light > 0 ? Math.min(1, warm / light) : 0;
    this.put(index, ink, amber, share, alpha, smooth(1.05, 2.1, value) * (1 - 0.22 * share));
  }

  /** A dot between two colors. `hot` turns it white. */
  private put(index: number, from: Rgb, to: Rgb, share: number, alpha: number, hot = 0) {
    const { data } = this.image;
    for (let channel = 0; channel < 3; channel++) {
      const color = from[channel]! + (to[channel]! - from[channel]!) * share;
      data[index * 4 + channel] = color + (255 - color) * hot;
    }
    data[index * 4 + 3] = 255 * alpha;
  }
}
