// Builds the responsive renditions of one learner-scene background from a
// high-resolution master, into public/scenes/<screen>/ next to its existing
// WebP. Run with Node 24+ (it executes TypeScript directly):
//
//   node scripts/build-scene-backgrounds.ts --screen reading --stem 1790335573389 \
//     --landscape path/to/master-3840x2160.png [--portrait path/to/master-9x16.png]
//
// Without --portrait, the phone art is cut from the landscape master at
// --portrait-focus (0–100, the horizontal centre of the crop, default 50) —
// a real crop at full resolution, never an enlargement. A separately composed
// 9:16 master is still better and is preferred whenever one exists.
//
// It refuses to upscale: a master smaller than a rendition's size stops the
// build instead of quietly producing a soft file. Each file is encoded as
// AVIF and WebP and must land within its budget in renditions.ts; quality is
// stepped down to a floor to fit, and the build fails rather than go below it.
// After a successful build, set the image's pool entry to `{ stem, hd: true }`.
//
// sharp is resolved from node_modules (it is already installed there); if it
// is ever missing, `npm i -D sharp` provides it.

import { mkdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import {
  RENDITION_FORMATS,
  RENDITIONS,
  renditionPath,
  type Rendition,
  type RenditionFormat,
} from "../src/modules/sceneBackground/renditions.ts";

const SCREENS = ["reading", "writing", "math"];
const QUALITY: Record<RenditionFormat, { start: number; floor: number }> = {
  avif: { start: 60, floor: 45 },
  webp: { start: 84, floor: 72 },
};

const { values } = parseArgs({
  options: {
    screen: { type: "string" },
    stem: { type: "string" },
    landscape: { type: "string" },
    portrait: { type: "string" },
    "portrait-focus": { type: "string", default: "50" },
  },
});

function fail(message: string): never {
  console.error(`build-scene-backgrounds: ${message}`);
  process.exit(1);
}

const screen = values.screen ?? fail("--screen is required");
const stem = values.stem ?? fail("--stem is required");
const landscapeMaster = values.landscape ?? fail("--landscape is required");
if (!SCREENS.includes(screen)) fail(`--screen must be one of ${SCREENS.join(", ")}`);
if (!/^[\w-]+$/.test(stem)) fail("--stem may only contain letters, digits, _ and -");
const focus = Number(values["portrait-focus"]);
if (!(focus >= 0 && focus <= 100)) fail("--portrait-focus must be between 0 and 100");

const { default: sharp } = await import("sharp").catch(() =>
  fail("sharp is not installed — run `npm i -D sharp`"),
);

async function sizeOf(path: string) {
  const meta = await sharp(path).metadata();
  if (!meta.width || !meta.height) fail(`cannot read dimensions of ${path}`);
  return { width: meta.width, height: meta.height };
}

/** The region of `master` that becomes `rendition`, at the rendition's aspect,
 *  or a failure if the master can't supply it without enlarging. */
function cropFor(master: { width: number; height: number }, r: Rendition, focusPct: number) {
  const aspect = r.width / r.height;
  const width = Math.min(master.width, Math.round(master.height * aspect));
  const height = Math.round(width / aspect);
  if (width < r.width || height < r.height) {
    fail(
      `master ${master.width}×${master.height} can't supply ${r.width}×${r.height} ` +
        `without upscaling (largest ${aspect > 1 ? "16:9" : "9:16"} region is ${width}×${height})`,
    );
  }
  const left = Math.round((master.width - width) * (focusPct / 100));
  const top = Math.round((master.height - height) / 2);
  return { left, top, width, height };
}

async function encode(input: string, region: ReturnType<typeof cropFor>, r: Rendition) {
  for (const format of RENDITION_FORMATS) {
    const out = join(process.cwd(), "public", renditionPath(screen, stem, r, format));
    mkdirSync(dirname(out), { recursive: true });
    const budget = r.budgetKb[format] * 1024;
    let { start: quality } = QUALITY[format];
    for (;;) {
      const pipeline = sharp(input).extract(region).resize(r.width, r.height, {
        kernel: "lanczos3",
      });
      await (
        format === "avif"
          ? pipeline.avif({ quality, effort: 6, chromaSubsampling: "4:4:4" })
          : pipeline.webp({ quality, effort: 6, smartSubsample: true })
      ).toFile(out);
      const size = statSync(out).size;
      if (size <= budget) {
        console.log(
          `  ${renditionPath(screen, stem, r, format)}  ${r.width}×${r.height}  ` +
            `${Math.round(size / 1024)} KB  (q${quality})`,
        );
        break;
      }
      if (quality <= QUALITY[format].floor) {
        fail(
          `${renditionPath(screen, stem, r, format)} is ${Math.round(size / 1024)} KB at the ` +
            `quality floor (q${quality}); its budget is ${r.budgetKb[format]} KB. Simplify the ` +
            `art's noise/texture or raise the budget deliberately in renditions.ts.`,
        );
      }
      quality -= 3;
    }
  }
}

const landscape = await sizeOf(landscapeMaster);
const portraitMaster = values.portrait;
const portrait = portraitMaster ? await sizeOf(portraitMaster) : null;
console.log(`${screen}/${stem}`);
for (const r of RENDITIONS) {
  if (r.orientation === "portrait" && portraitMaster && portrait) {
    await encode(portraitMaster, cropFor(portrait, r, 50), r);
  } else {
    await encode(
      landscapeMaster,
      cropFor(landscape, r, r.orientation === "portrait" ? focus : 50),
      r,
    );
  }
}
console.log(`Done. Set this image's entry in pools.ts to { stem: "${stem}", hd: true }.`);
