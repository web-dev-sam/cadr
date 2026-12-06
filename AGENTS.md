# cadr

A Figma-like parametric 3D modeler for web devs who 3D print. Vue 3 shell, three.js viewport, replicad
(OpenCascade WASM) kernel in a worker. What gets built and when: `PLAN.md`; read the current
milestone and the decision log before deciding anything a user sees.

## Layout

```
src/
  main.ts  styles.css     the root; styles.css holds the theme tokens
  app/                    Vue components; composables/ for their stateful workflows
  stores/                 Pinia, once state crosses components (PLAN.md tech stack)
  viewport/               three.js scene, camera, picking, gizmos          no Vue
  document/               doc types, commands, undo/redo, parameters       no Vue
  kernel/                 worker, replicad calls, comlink API              no Vue
  print/                  printer profiles, checks, 3MF/STL export         no Vue
  **/tests/               the tests of the folder they sit in
```

## Commands

- `just check` is the gate. Run it once, after the last edit; its messages say what to fix. Narrower:
  `just typecheck`, `just lint`, `just test`, `just readability`, `just dead-code`.
- `just dev` for the dev server, `just preview` for the production build a milestone demo runs.
- `just skills` refreshes the vendored Vue skills.

## Rules `just check` enforces

- Core folders: `viewport/`, `document/`, `kernel/` and `print/` import no `vue`, `pinia`,
  `@vueuse/*`, `.vue` file, `app/` or `stores/` [oxlint `no-restricted-imports`].
- Size: 300 lines per file [`max-lines`]; 7 files per folder under `src`, tests in a `tests/`
  folder beside their code [`folders`].
- `<script setup>` order: imports; types and constants; macros; composables; refs; `computed`;
  watches; lifecycle hooks; `function` declarations [oxlint `cadr/script-setup-order`].
- No provide/inject in any form [oxlint `cadr/no-provide-inject`].
- Out-of-order kernel answers (previews, rebuilds) carry a number from `src/kernel/latestRequest.ts`
  (`createRequestNumber`, `isLatest`) [oxlint `cadr/no-hand-rolled-request-counter`].
- Typed props, emits and refs; no `any`, no `as` assertions [oxlint].
- Readable code: at most 5 comment lines per 100 lines of code per file; names from words a person
  says (`lint/words.json`), functions starting with a verb, 3 characters or more; template refs end
  in `Ref` [`readability`, oxlint].
- Nothing unused and nothing silenced: no `_` prefixes or knip tags to quiet a finding [`dead-code`].

## Rules only review enforces

1. three.js objects, kernel results and other large buffers never become deeply reactive: plain
   variables inside a composable, or `shallowRef`/`markRaw`.
2. Every document change is a command (`{ type, payload }`, `src/document/commands.ts`) run through
   the history, so it can be undone.
3. Props down, events up, typed (`defineProps<…>()`, `defineEmits<…>()`); `v-model` only for a real
   two-way contract. A prop relayed through more than one component means the state sits at the wrong
   owner.
4. A composable with inputs takes `MaybeRefOrGetter` and reads them with `toValue()`. VueUse first
   where it has the piece (sizes, events, storage, keys).
5. Tailwind for all styling. Colours from tokens in `styles.css` (`bg-background`,
   `text-muted-foreground`), never Tailwind's palette; add a token when a colour is needed, delete it
   when nothing uses it. Quiet fills, hairline borders, `rounded-md`, nothing that moves.
6. Dev-only code behind `import.meta.env.DEV`.
7. A change deletes what it leaves unused, including what no tool sees: a CSS token, a doc paragraph.
8. A comment says why, never what. A rule worth keeping becomes a check, not more prose here.

## Vue skills

Load `.omp/skills/vue-best-practices/SKILL.md` before planning Vue work and open one of its references
only when the work needs that topic; `vue-testing-best-practices` and `create-adaptable-composable`
likewise, when writing tests or a composable with inputs. Where a skill and these rules disagree,
these win: no provide/inject, the size limits, the reading order, no Options API, JSX or SSR.

## Tests

Vitest; `@testing-library/vue` with happy-dom arrives with the first component test, by role and
accessible name as a person meets the page. Core folders test as plain TypeScript. One test per
behaviour, at the layer that owns it. Playwright runs the milestone demo scripts once a milestone
needs it (PLAN.md tech stack).
