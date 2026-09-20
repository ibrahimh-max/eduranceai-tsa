# Edurance Vercel deployment

Initial deployment investigation: 2026-09-08, local `main` at `cd01356`.
No commit, push, deployment, or remote project-setting change was performed.

## Merge conflict resolution (2026-09-09)

The checkout is now at `0fe72c7`, up to date with the recorded `origin/main`.
After the user's stash pop, only `package.json` and `package-lock.json` were
unmerged. The manifest was resolved manually to retain upstream Vitest,
React test renderer, all other dependencies/overrides, and the stashed Nitro
and Cloudflare scripts. `npm test` now runs `vitest run && npm run test:audio`;
`test:watch` remains `vitest`. Nitro is pinned exactly to `3.0.260903-beta`.

The lockfile was rebuilt from the inspected upstream snapshot, retaining the
three newer nested `srvx@1.0.4` entries from the stash, then regenerated against
the resolved manifest by `npm install`. No upstream lockfile packages were
removed and no broad dependency upgrade was performed. Vitest resolves to
`3.2.7`. Both conflicted files were staged only to mark the conflicts resolved.
`git diff --name-only --diff-filter=U` is empty, and the source/configuration
scan found no conflict markers. The existing Vite and Vercel configuration
needed no further edits.

Post-resolution checks: npm install, TypeScript, all 36 Vitest tests across
six files (including adaptive and audio lifecycle tests), all 14 Node audio
tests, and the client/SSR/Nitro production build passed. npm reports 11 audit
advisories (6 moderate, 5 high); no audit fix was applied. React test renderer
also emits its upstream deprecation warning.

The same production-mode Vercel CLI build command shown below also passed
after resolution without deploying. The regenerated output has a version 3
manifest, the SSR catch-all, and a streaming `nodejs24.x` function. Direct
local invocation returned HTTP 200 SSR HTML for `/`, `/welcome`, `/login`,
and `/signup`; the diagnostic server-function RPC returned its expected
result. The Spline scene and both landing audio assets were preserved.
The separate `npm run build:cloudflare` verification also passed after resolution.

## Cause of the production 404

The previous Vite configuration compiled the client into `dist/client` and
the fetch-style TanStack Start server into `dist/server/server.js`. Wrangler
knows how to serve that layout, but Vercel needs an adapter to package the
server as a Vercel Function and generate the routes that invoke it. Nitro
was absent from both dependencies and the Vite plugins. There was no
`vercel.json`, and no Vercel Build Output API manifest was generated locally.
There is also no `dist/client/index.html`: this is an SSR application.

The Vercel CLI confirmed that `www.edurance.in` returned HTTP 404. Production
deployment `dpl_DQJwWk8hCr1gPPzTfdSRLwhPh8cc` was marked READY; its build logs
showed the same unadapted `dist/client` / `dist/server` build. Current project
settings already select TanStack Start with no output-directory override.
The missing server adapter is the concrete deployment defect. A successful
Vite build alone did not make the SSR entry executable by Vercel.

## Configuration

- Added the exact dependency `nitro@3.0.260903-beta`, the registry release
  available when verified. Its beta version is pinned for reproducibility.
- Kept TanStack Start `1.168.28` and Vite `8.1.4` as resolved in the lockfile.
- Normal plugin order: `tsconfigPaths()`, `tailwindcss()`, `tanstackStart()`,
  `nitro()`, `viteReact()`.
- Added `vercel.json` with the schema and `"framework": "tanstack-start"`.
  It contains no SPA rewrite or manual output directory.
- Normal builds use Nitro provider detection: Node locally, Vercel in Vercel's
  build environment. `npm run preview` builds and runs Vite/Nitro preview.
- Explicit `npm run build:cloudflare` skips Nitro and retains the original
  Wrangler layout. `preview:cloudflare` and the existing `deploy` script use
  this build. `deploy` remains a Cloudflare deployment command, not Vercel.
  `wrangler.jsonc`, the Worker identity, and `src/server.ts` are unchanged.
- Added `.vercel/` to `.gitignore` for local project metadata, downloaded
  environment files, and generated output.

No direct dependencies were removed. The lockfile also adds Nitro's transitive
dependencies and updates `exsolve` from `1.1.0` to `1.1.1`.

This follows the official [TanStack hosting guide](https://tanstack.com/start/latest/docs/framework/react/guide/hosting)
and [Vercel TanStack Start guide](https://vercel.com/docs/frameworks/full-stack/tanstack-start).

## Original verification (2026-09-08)

| Check | Result |
| --- | --- |
| `npm install` | PASS |
| `npx tsc --noEmit` | PASS |
| `npm test` | PASS: 14 audio tests |
| `npm run build` | PASS: client, SSR, Nitro Node server |
| `vercel build --prod --project eduranceai --scope ibrahimh-maxs-projects --yes` | PASS: local build only |
| `npm run build:cloudflare` | PASS: original client and fetch-style server output |
| Vite development HTTP checks | `/`, `/welcome`, `/login`, `/signup`: 200 |
| Built Node preview HTTP checks | Same four routes: 200 SSR HTML; Tailwind CSS, Spline scene, and audio assets: 200 |
| Generated Vercel function invocation | Same four routes: 200 SSR HTML |
| Generated Vercel server-function RPC | Diagnostic validation: 200 with expected result |
| Browser check | Root hydrated and navigated to welcome; entry interaction, styled landing, Spline robot, login and signup navigation worked; no captured console errors |

The server-function probe used TanStack's Seroval wire format. It called only
the pure diagnostic validator; it did not write student data or call paid APIs.
Login/signup forms were checked without creating an account or submitting
credentials. External AI features require the environment variables below.

The verified Vercel output contains:

- `.vercel/output/config.json`: Build Output API version 3; filesystem serving
  and a catch-all route to `/__server`.
- `.vercel/output/functions/__server.func/index.mjs`: generated SSR handler.
- `.vercel/output/functions/__server.func/.vc-config.json`: `nodejs24.x`,
  response streaming enabled.
- `.vercel/output/static/`: client assets, Spline scene, and audio files.

Ordinary local Nitro output is `.output/public` plus `.output/server/index.mjs`.
The Vercel CLI downloaded settings and environment metadata only into ignored
`.vercel/` files. Build logs are in ignored `.nitro/`.

Non-blocking warnings: large Spline-related chunks, Vite's suggestion to use
native tsconfig path resolution, and npm's 8 audit advisories (3 moderate,
5 high). No broad dependency upgrade or audit fix was attempted.

## Vercel dashboard checklist

Project: **eduranceai**, scope **ibrahimh-maxs-projects**.

| Setting | Required / verified value |
| --- | --- |
| Git repository | `ibrahimh-max/eduranceai-tsa` |
| Root Directory | Repository root; currently unset/null, which is correct |
| Framework Preset | TanStack Start; already correct and now explicit in the repo |
| Build Command | Default, using `npm run build`; override currently unset |
| Install Command | Default npm detection; override currently unset |
| Output Directory | Override OFF; currently unset. Do not enter `dist`, `dist/client`, or `.output` |
| Node.js Version | `24.x`; already correct and tested locally |
| Production Branch | `main`; already correct |
| Production deployment source | Must contain this fix after it is committed and pushed by the user |

No current build-setting correction is needed. Repository `framework` takes
precedence for that deployment, but independently configured dashboard build
or output overrides should still be cleared if introduced later. See
[Vercel build settings](https://vercel.com/docs/builds/configure-a-build).
After the user publishes the fix, inspect that deployment's commit SHA,
generated function, root/welcome responses, and production-domain assignment.

## Production environment variables

The project environment API returned zero configured variables and zero
hidden production variables during inspection. Set the following names under
Settings > Environment Variables, with **Production** selected:

| Name | Purpose / requirement |
| --- | --- |
| `LOVABLE_API_KEY` | Server secret for AI doubt answers and generated lessons. Doubt answers require it; lessons have a fallback. |
| `GROQ_API_KEY` | Server secret for Reading/Math speech transcription (Groq Whisper, replaced Sarvam 2026-09-21). Without it the app intentionally skips transcription. |
| `VITE_SUPABASE_URL` | Public, build-time Supabase project URL. Set explicitly for production; code currently has a public fallback. |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Public, build-time Supabase publishable key. Set explicitly for production; code currently has a public fallback. |

No secret is required just to render the landing page. Never prefix the two
server secrets with `VITE_`, and never put a Supabase service-role key in the
publishable-key variable. Environment changes require a new deployment/build
to affect production, especially the build-time `VITE_` values.

`ELEVENLABS_API_KEY` and optional `ELEVENLABS_VOICE_ID` are only consumed by
the offline `scripts/generate-audio.ts` utility. They are not required by the
deployed application; generated audio is already in `public/`.

## Commit and push status

Local `main` is now at `0fe72c7`, up to date with the recorded `origin/main`;
the earlier five-commit gap was resolved before this conflict-repair task.
The combined deployment fix remains uncommitted. No branch was switched,
commit created, push performed, or deployment performed during the repair.
The Adaptive Engine branch was untouched; its changes already present in
`main` were preserved. Review the staged conflict resolutions and remember
that `vercel.json` and this document remain untracked until explicitly added.
