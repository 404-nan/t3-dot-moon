// 会話の後ろの地平線を、コックピットと同じ描き方（app/captains/horizon.ts）で焼く。sheet.py が呼ぶ
// 使い方: node horizon.mjs 幅 高さ < ground.png の生の点 > できた絵の生の点（どちらも RGBA）
//   上の帯: 暗い時と明るい時の地面。下の帯: 暗い時の白・琥珀、明るい時の白・琥珀の光
import { readFileSync, writeSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";

const GROUND = { width: 1360, height: 200, top: 95 };
const LIGHT = { width: 340, height: 245 };
const GAP = 8;
const THEMES = [
  { sky: [11, 11, 12], ink: [238, 236, 229], amber: [255, 176, 66], paper: false },
  { sky: [245, 244, 240], ink: [25, 25, 23], amber: [240, 164, 41], paper: true },
];
// コックピットと違う所。入力欄の後ろなので、地面は浅く、光は端で消え、星は空の絵の方にある。
// 地平線は、真ん中から1314離れると絵の下の端に着く。そこが平らに切れて見えないよう、手前から薄く、暗くする
const THICK = "(1 - smooth(600, 1310, Math.abs(dx)))";
const BRIGHT = "(1 - smooth(1000, 1310, Math.abs(dx)))";
const EDITS = [
  ["smooth(-300, -20, above)", `smooth(-150 * ${THICK}, -16 * ${THICK}, above) * ${BRIGHT}`],
  ["Math.exp((-above * above) / 2.2)", `Math.exp((-above * above) / 2.2) * ${BRIGHT}`],
  ["light *= power;", "light *= power * (above > 0 ? 1 - smooth(8.8, 44, above) : smooth(-190, -40, above));"],
  ["noise(column * 7 + 3, row * 13 + 5) > 0.9989", "false"],
];

let source = readFileSync(new URL("../app/captains/horizon.ts", import.meta.url), "utf8");
for (const [from, to] of EDITS) {
  if (source.split(from).length !== 2) throw new Error(`horizon.ts no longer has: ${from}`);
  source = source.replace(from, to);
}
globalThis.ImageData = class {
  constructor(width, height) {
    Object.assign(this, { width, height, data: new Uint8ClampedArray(width * height * 4) });
  }
};
const { Horizon } = await import(
  `data:text/javascript,${encodeURIComponent(stripTypeScriptTypes(source))}`
);

const [width, height] = process.argv.slice(2).map(Number);
const terrain = { width: 800, height: 160, data: readFileSync(0) };
const sheet = new Uint8ClampedArray(width * height * 4);
const put = (x, y, color, alpha) => sheet.set([...color, alpha], (y * width + x) * 4);

THEMES.forEach(({ sky, ...colors }, theme) => {
  const horizon = new Horizon(
    { width: GROUND.width * 2, height: (GROUND.top + GROUND.height) * 2, top: GROUND.top * 2, radius: 2400 },
    2,
    terrain,
    colors,
  );
  const { data } = horizon.image;
  const paint = () => horizon.paint({ putImageData() {} });
  const at = (index) => [data.subarray(index * 4, index * 4 + 3), data[index * 4 + 3]];

  paint();
  for (let y = 0; y < GROUND.height; y++) {
    for (let x = 0; x < GROUND.width; x++) {
      const [color, alpha] = at((GROUND.top - 4 + y) * GROUND.width + x);
      put(theme * (GROUND.width + GAP) + x, y, color, alpha);
    }
  }
  [false, true].forEach((amber, warm) => {
    horizon.glows = [];
    horizon.setLights([{ key: "light", angle: 0, amber, gap: 144 }], true);
    paint();
    const left = (GROUND.width - LIGHT.width) / 2;
    for (const index of horizon.glows[0].dots) {
      const x = (index % GROUND.width) - left;
      const y = Math.floor(index / GROUND.width);
      if (x < 0 || x >= LIGHT.width || y >= LIGHT.height) continue;
      let [color, alpha] = at(index);
      if (horizon.height[index] >= 0) {
        // 地面の上では、下に敷いた地面の点を隠す
        color = sky.map((from, channel) => from + ((color[channel] - from) * alpha) / 255);
        alpha = 255;
      }
      put((theme * 2 + warm) * (LIGHT.width + GAP) + x, GROUND.height + GAP + y, color, alpha);
    }
  });
});
for (let sent = 0; sent < sheet.length; ) sent += writeSync(1, sheet, sent);
