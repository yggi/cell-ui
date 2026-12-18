# Agents

cell-ui is the family's shared views and components, Svelte 5, complementing [webmidi](https://github.com/yggi/webmidi): audio views first, then keys, rolls, the tuner and Cell studio's wheels. **Start with [docs/MEMORY.md](docs/MEMORY.md)**; [docs/INDEX.md](docs/INDEX.md) lists every page. **What to do next:** the roadmap, [#15](https://github.com/yggi/cell-ui/issues/15). The family of music projects and its rules: [yggi/music-commons](https://github.com/yggi/music-commons).

## Tools

- `npm run verify`: everything a push needs: `check` (the purity typecheck of `src/dsp/`, the full typecheck, svelte-check), `format:check`, the tests. Its first run in a clone points git at `.githooks/` (`tools/hooks.mjs`), whose pre-push hook runs it and blocks a push that fails; never bypass it with `--no-verify`.
- `npm run demo`: every widget on test signals, the page contact sheets are shot from; `npx vitest run tools/docs.test.ts`: one file while iterating.

## Layers

- **`src/dsp/`** (`@yggi/cell-ui/dsp`): pure, no DOM, no Node, no timers (`tsconfig.pure.json` typechecks it with no host types; `tools/purity.test.ts` shows the gate fires).
- **`src/web/`** (`@yggi/cell-ui/web`): what the browser hands the views (taps, the one frame loop, canvas and tokens, the analysis worker); no Svelte.
- **`src/widgets/`** (`@yggi/cell-ui/widgets`): the Svelte 5 views; may import dsp, web and ui, never the other way.
- **`src/ui/`** (`@yggi/cell-ui/ui`, decision 009): the controls, marks and layout set, no audio; imports nothing but itself and Svelte, styled by `UI_TOKENS` with defaults in `controls.css` (`tools/ui.test.ts`); lifted from cell-universe's staged `src/ui/` (decisions 012 to 014), its sampler's rails left there.
- **`demo/`**: the dev page; never exported.

## Rules

Enforced: the purity of `src/dsp/`; the source typechecking with `exactOptionalPropertyTypes`, as a consumer compiling it may (Jambot does), so an optional prop takes `undefined` too; the ui layer's imports and tokens (`tools/ui.test.ts`); every export pointing at a file (`tools/exports.test.ts`); Prettier owns whitespace; `tools/docs.test.ts` holds every docs page in `docs/INDEX.md`, every relative link resolving, every decision in `docs/MEMORY.md`.

Judgment (nothing checks these; you do):

- **A view never blocks audio**, and a slow frame degrades a picture, never the page (decision 004 when it lands).
- **No runtime dependencies**; Svelte 5 is a peer. A dependency for the demo or the tools names its reason in a decision.
- **A view knows no app**: it takes taps, buffers, events and plain props, never an app's context, store or theory; colours come from `--cell-ui-*` tokens an app maps.
- **A release is a tag** (`vX.Y.Z`, the owner's); consumers pin it, never a branch; `package.json`'s version is set to it before it is cut, since a consumer's lockfile records that version and Cell studio's checks it against the tag.
- **A word another project uses differently is written in the hub's glossary** before a file here carries it (the charter's rule 11).
- A decision with a rationale gets `docs/decisions/NNN-slug.md` and a line in `docs/MEMORY.md`.
- Code lifted from a sibling says where from in its first comment (`Lifted from yggi/<repo> <path> @ <commit>`).
- Docs say what is true now and why, one sentence to a line.

## Working

- Work on the branch the session gives you; never push to `main`; **agents don't merge**. Open a pull request with what and why, the commit verified, and follow-ups; keep it a draft while it moves.
- **Just do, no comment:** typos, nits, an added test, fixing a check you broke. **File an issue instead of widening it:** anything out of scope you notice. **Stop, push back, recommend:** a change to a tagged API a consumer pins, to the layering or to purity, anything irreversible or outward-facing (a tag).
- An issue meant for an agent states each bound as a number (a size, a count, a time), or says "choose it and name it".

Lifted from yggi/cell-universe AGENTS.md @ 79dc46d, cut to a package with no views yet.
