# Learner-scene background replacement manifest

Scope: the 28 active Reading / Writing / Math backgrounds listed in `src/modules/sceneBackground/pools.ts`, plus the two fallback plates in `src/modules/learnerScene/scenes.ts`. Nothing else.

## Verdict

The artwork is good; the **resolution is the limit**. Every active file is a 1408×768 or 1376×768 WebP (q80) — the native size of the supplied art, never upscaled in the repo. The original PNGs are not in the repository, so there is no higher-resolution source to re-export from. A softness that _software_ caused (a `blur(1.5px)` + `scale(1.04)` on the background layer) has been removed; what remains is browser enlargement of a ~1.1 MP image on high-density screens.

## How much each screen enlarges the art

`object-fit: cover` scales the image by `max(viewportW / 1408, viewportH / 768)` CSS px per source px; multiply by device pixel ratio for real device pixels per source pixel (1.0 = pixel-exact).

| Screen                    | DPR | CSS px per source px | Device px per source px | Share of image width visible |
| ------------------------- | --- | -------------------- | ----------------------- | ---------------------------- |
| 1440×900                  | 1×  | 1.17                 | **1.17**                | 87%                          |
| 1440×900 (Retina)         | 2×  | 1.17                 | **2.34**                | 87%                          |
| 1024×768 (iPad)           | 2×  | 1.00                 | **2.00**                | 73%                          |
| 390×844 (phone)           | 3×  | 1.10                 | **3.30**                | 25%                          |
| 360×640 (phone)           | 3×  | 0.83                 | **2.50**                | 31%                          |
| 844×390 (phone landscape) | 3×  | 0.60                 | **1.80**                | 100%                         |

Anything above ~1.5 device px per source px reads as soft on a detailed painting. Phones are the worst case (≈3.3×) and also crop away ~75% of the image width.

## Recommended replacement spec (all 28 files)

|            | Master                        | Desktop / laptop                             | Tablet / small laptop | Phone (portrait)                            |
| ---------- | ----------------------------- | -------------------------------------------- | --------------------- | ------------------------------------------- |
| Dimensions | **3840 × 2160** (16:9)        | **2560 × 1440** (16:9)                       | **1600 × 900** (16:9) | **1080 × 1920** (9:16, separately composed) |
| Format     | PNG/TIFF master (not shipped) | AVIF + WebP fallback                         | AVIF + WebP fallback  | AVIF + WebP fallback                        |
| Budget     | n/a                           | ≤ 350 KB AVIF / ≤ 450 KB WebP                | ≤ 200 KB / ≤ 260 KB   | ≤ 220 KB / ≤ 280 KB                         |
| Used when  | derivation source             | viewport ≥ 1280 CSS px or DPR ≥ 2 on desktop | 700–1279 CSS px       | portrait, < 700 CSS px wide                 |

Why a separate portrait frame: a centre crop of the 16:9 art leaves only a 1215×2160 sliver (25% of the width). Compose the phone version on purpose rather than cropping.

Composition requirements, all subjects:

- **Calm centre.** The middle 50% × 55% of the frame (where the board sits) is low-contrast, low-detail, no focal subject. Detail and colour live at the edges.
- **Beautiful edges.** Crisp foreground detail, readable material texture, subtle atmospheric perspective toward the centre.
- **Keep the bottom-right 20% × 25% quiet and mid-tone** — Edu and his speech bubble sit there; avoid bright highlights or busy foliage behind it.
- **Keep the bottom-left/centre band calm** — the Listen / microphone controls sit there.
- Cinematic, directional lighting; warm key light; consistent Edurance palette across the three subjects.
- No baked-in text, numerals or letters; no people or faces; no animals that compete with Edu.

Art direction per subject (keep the existing identity, raise the quality):

- **Reading** — storybook / library / forest / magical learning environment.
- **Writing** — creative studio: desk, paper, warm lamplight, storybook feel.
- **Math** — exploration: workshop, observatory, adventure.

## Current files (replace in this order: Reading, Math, Writing — Reading is seen most)

### Reading — 9 files

| File                                       | Native   | Aspect | Size   | Replace with                                                          |
| ------------------------------------------ | -------- | ------ | ------ | --------------------------------------------------------------------- |
| `public/scenes/reading/1790335573389.webp` | 1408×768 | 1.833  | 154 KB | same scene at 3840×2160 + the three derivatives above, same stem name |
| `public/scenes/reading/1790336051772.webp` | 1376×768 | 1.792  | 180 KB | same scene at 3840×2160 + the three derivatives above, same stem name |
| `public/scenes/reading/1790336227685.webp` | 1408×768 | 1.833  | 140 KB | same scene at 3840×2160 + the three derivatives above, same stem name |
| `public/scenes/reading/1790336639416.webp` | 1408×768 | 1.833  | 156 KB | same scene at 3840×2160 + the three derivatives above, same stem name |
| `public/scenes/reading/1790336824739.webp` | 1408×768 | 1.833  | 146 KB | same scene at 3840×2160 + the three derivatives above, same stem name |
| `public/scenes/reading/1790336868682.webp` | 1408×768 | 1.833  | 165 KB | same scene at 3840×2160 + the three derivatives above, same stem name |
| `public/scenes/reading/1790433312927.webp` | 1408×768 | 1.833  | 121 KB | same scene at 3840×2160 + the three derivatives above, same stem name |
| `public/scenes/reading/1790433509668.webp` | 1408×768 | 1.833  | 125 KB | same scene at 3840×2160 + the three derivatives above, same stem name |
| `public/scenes/reading/1790434038984.webp` | 1408×768 | 1.833  | 128 KB | same scene at 3840×2160 + the three derivatives above, same stem name |

### Writing — 10 files

| File                                       | Native   | Aspect | Size   | Replace with                                                          |
| ------------------------------------------ | -------- | ------ | ------ | --------------------------------------------------------------------- |
| `public/scenes/writing/1790424594236.webp` | 1408×768 | 1.833  | 122 KB | same scene at 3840×2160 + the three derivatives above, same stem name |
| `public/scenes/writing/1790424654192.webp` | 1376×768 | 1.792  | 112 KB | same scene at 3840×2160 + the three derivatives above, same stem name |
| `public/scenes/writing/1790424725391.webp` | 1408×768 | 1.833  | 127 KB | same scene at 3840×2160 + the three derivatives above, same stem name |
| `public/scenes/writing/1790424833079.webp` | 1376×768 | 1.792  | 157 KB | same scene at 3840×2160 + the three derivatives above, same stem name |
| `public/scenes/writing/1790424977441.webp` | 1408×768 | 1.833  | 193 KB | same scene at 3840×2160 + the three derivatives above, same stem name |
| `public/scenes/writing/1790425137415.webp` | 1376×768 | 1.792  | 151 KB | same scene at 3840×2160 + the three derivatives above, same stem name |
| `public/scenes/writing/1790425212962.webp` | 1408×768 | 1.833  | 141 KB | same scene at 3840×2160 + the three derivatives above, same stem name |
| `public/scenes/writing/1790425288578.webp` | 1408×768 | 1.833  | 100 KB | same scene at 3840×2160 + the three derivatives above, same stem name |
| `public/scenes/writing/1790425439113.webp` | 1408×768 | 1.833  | 163 KB | same scene at 3840×2160 + the three derivatives above, same stem name |
| `public/scenes/writing/1790425507903.webp` | 1408×768 | 1.833  | 131 KB | same scene at 3840×2160 + the three derivatives above, same stem name |

### Math — 9 files

| File                                    | Native   | Aspect | Size   | Replace with                                                          |
| --------------------------------------- | -------- | ------ | ------ | --------------------------------------------------------------------- |
| `public/scenes/math/1790335647240.webp` | 1408×768 | 1.833  | 179 KB | same scene at 3840×2160 + the three derivatives above, same stem name |
| `public/scenes/math/1790335769067.webp` | 1408×768 | 1.833  | 229 KB | same scene at 3840×2160 + the three derivatives above, same stem name |
| `public/scenes/math/1790335839560.webp` | 1408×768 | 1.833  | 157 KB | same scene at 3840×2160 + the three derivatives above, same stem name |
| `public/scenes/math/1790336142996.webp` | 1408×768 | 1.833  | 150 KB | same scene at 3840×2160 + the three derivatives above, same stem name |
| `public/scenes/math/1790336312311.webp` | 1376×768 | 1.792  | 142 KB | same scene at 3840×2160 + the three derivatives above, same stem name |
| `public/scenes/math/1790336717300.webp` | 1408×768 | 1.833  | 135 KB | same scene at 3840×2160 + the three derivatives above, same stem name |
| `public/scenes/math/1790336768673.webp` | 1408×768 | 1.833  | 137 KB | same scene at 3840×2160 + the three derivatives above, same stem name |
| `public/scenes/math/1790433820426.webp` | 1408×768 | 1.833  | 261 KB | same scene at 3840×2160 + the three derivatives above, same stem name |
| `public/scenes/math/1790433882613.webp` | 1408×768 | 1.833  | 163 KB | same scene at 3840×2160 + the three derivatives above, same stem name |

### Fallback plates (only shown if a pool is empty or its file fails)

| File                     | Native   | Size    | Note                                                                               |
| ------------------------ | -------- | ------- | ---------------------------------------------------------------------------------- |
| `public/reading-bg.webp` | 1672×941 | 80 KB   | Heavily compressed (≈0.4 bits/px); acceptable for a fallback.                      |
| `public/reading-bg.png`  | 1672×941 | 1731 KB | Last-resort PNG; 1.7 MB is large for a fallback — convert to WebP when convenient. |

## When the new files arrive

The responsive pipeline is built; only the art is missing.

1. Get a **3840×2160 master** per image (PNG/TIFF), keeping the composition rules above, plus ideally a
   separately composed **9:16 phone master**.
2. Build the renditions next to the existing WebP, keeping the same stem:

   ```bash
   node scripts/build-scene-backgrounds.ts --screen reading --stem 1790335573389 --landscape master.png --portrait master-9x16.png
   ```

   Without `--portrait`, the phone file is cut from the landscape master at `--portrait-focus` (0–100,
   default 50) — a real crop at full resolution. The script **refuses to upscale** (a master too small for a
   rendition stops the build) and steps quality down only to a floor to fit each budget in
   `src/modules/sceneBackground/renditions.ts`, failing rather than going lower. It writes
   `<stem>-2560`, `<stem>-1600` and `<stem>-portrait-1080`, each as `.avif` and `.webp`.

3. In `src/modules/sceneBackground/pools.ts`, change that image's entry from `"<stem>"` to
   `{ stem: "<stem>", hd: true }`. `pools.test.ts` then requires all six files to exist, match their type
   and fit their budget.

How the scene picks a file (`SceneBackground.tsx`): an `hd` image renders as a `<picture>`. Portrait
screens get the phone art; everything else gets the 16:9 art at 1600 or 2560 wide, chosen by the browser
from `sizes` that reflect the real `object-fit: cover` width (`100vw` on screens wider than 16:9, `177.78vh`
on taller ones). AVIF is offered first, WebP second, and the original 1408-wide WebP stays on the `<img>` as
the universal fallback. Exactly one file is downloaded, only for the chosen background, at high fetch
priority — nothing else is preloaded.

Until then every image is served as its original ~1408×768 WebP, unblurred and unscaled. On portrait
screens an image can name which slice of the landscape art to keep with `portraitPosition`; the current
art's centre band was checked for all 28 images and none needs it.
