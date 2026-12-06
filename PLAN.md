# PrintCAD (working name): Build Plan

A Figma-like parametric 3D modeler for web devs who 3D print.
Stack: **TypeScript + Vue 3**. Built in small slices, each one ending with **your hands-on check** before the next starts.

---

## 1. How we avoid going in circles

These rules matter more than any technical choice.

1. **Every milestone ends with a live URL and a 5-minute demo script.** You try the real thing, not screenshots or descriptions.
2. **Feedback has a fixed format.** Each item is one of three types:
   - **Blocker**: I can't do the demo task. Fix before moving on.
   - **Annoying**: works but feels wrong. Fix only if it takes under half a day, otherwise it goes to the polish list.
   - **Idea**: new feature. Goes to the Parking Lot (section 7), never into the current milestone.
3. **At most 2 feedback rounds per milestone.** After round 2, remaining "Annoying" items go to the polish list and we move on.
4. **Decisions are logged (section 6).** A logged decision is only reopened with *new evidence* (a failed demo, a real print, a test user struggling), not because it "feels off" again.
5. **One benchmark object guides everything:** a parametric Raspberry Pi 4 case with lid, screw holes and port cutouts. If a feature doesn't help build the benchmark, it waits.
6. **Vertical slices, no polishing.** Ugly but working beats pretty but half-done. Visual polish happens once, at M9.
7. **Timeboxes are real.** If a milestone runs 50% over, we stop and decide together: cut scope, change approach, or continue.

### Feedback checkpoint template (copy for every milestone)

```
Milestone: M_
URL:
Did the demo task succeed?   yes / no
Time it took:
Blockers:
Annoying:
Ideas (→ parking lot):
Go to next milestone?        go / one more round / rethink
```

---

## 2. Tech stack

| Concern | Choice | Why |
|---|---|---|
| App | Vue 3 (`<script setup>`), Vite, TypeScript strict | Your stack |
| State | Pinia | Standard for Vue; only for UI and document state |
| Styling, browser APIs | Tailwind 4, VueUse | Utility classes; ready-made composables for sizes, keys, storage |
| 3D rendering | **three.js directly** (no TresJS) | Picking, gizmos and the render loop need low-level control; keeps three.js objects out of Vue reactivity |
| Camera | `camera-controls` (yomotsu) | Orbit and zoom around a target, distance limits, smooth transitions |
| Geometry kernel | `replicad` + `replicad-opencascadejs` (WASM) | Real solid modeling: fillet, chamfer, shell, booleans, STEP |
| Kernel threading | Web Worker + `comlink` | UI never freezes while the kernel computes |
| Export | 3MF (own small writer, it's zipped XML via `fflate`), STL from replicad | 3MF is what modern slicers want |
| Tests | Vitest (document model, ops), Playwright (smoke test of demo scripts) | Demo scripts double as end-to-end tests |
| Hosting | Cloudflare Pages / Netlify preview per branch | Every milestone gets a URL |
| Package manager | pnpm | |

### Architecture rules
- **Core logic is plain TS, Vue is only the shell.** The `viewport/`, `document/`, `kernel/` and `print/` folders do not import Vue. This keeps them testable and fast.
- three.js objects are wrapped with `markRaw` / `shallowRef` and never made deeply reactive.
- **One document model, many views.** The canvas, layers panel, inspector and (later) code view all read from and write to the same document.
- Every change is a command (`{ type, payload }`), so undo/redo and the history panel come for free.

```
src/
  app/          Vue components: AppShell, LayersPanel, Inspector, Toolbar, ViewCube
  stores/       Pinia: selection, tool, document, settings
  viewport/     three.js scene, camera controls, picking, hover, gizmos (no Vue)
  document/     doc types, commands, undo/redo, parameters/expressions (no Vue)
  kernel/       worker.ts, replicad wrapper, comlink API, mesh conversion (no Vue)
  print/        printer profiles, overhang/wall/bed checks, 3MF/STL export (no Vue)
```

### Document model (first draft, gets refined at M5)

```ts
type Id = string
type Expr = string // "40", "width + 2*wall"

interface Doc {
  params: Record<string, Expr>   // global variables: wall, tolerance...
  nodes: Record<Id, Node>
  rootOrder: Id[]                // history / layers order
}

type Node =
  | { id: Id; kind: 'sketch'; name: string; plane: PlaneRef; shapes: SketchShape[] }
  | { id: Id; kind: 'extrude'; name: string; sketch: Id; distance: Expr; mode: 'add' | 'cut' }
  | { id: Id; kind: 'fillet'; name: string; edges: EdgeQuery; radius: Expr }
  | { id: Id; kind: 'shell'; name: string; faces: FaceQuery; thickness: Expr }
  | { id: Id; kind: 'hole'; name: string; face: FaceQuery; preset: HolePreset; at: Vec2Expr[] }

// Geometry is referenced by intent, not by index (to limit the topological naming problem):
type FaceQuery = { node: Id; select: 'top' | 'bottom' | 'side' | { normal: Vec3; nearest: Vec3 } }
type EdgeQuery = { node: Id; select: 'all' | 'outer-top' | 'vertical' | { nearest: Vec3 } }
```

---

## 3. Milestones

Day estimates assume focused work. Each milestone: **Goal → Build → Your check → Exit criteria → Not included**.

### M0: Kernel + Vue spike (1–2 days)
**Goal:** prove the risky foundation before anything else.
**Build:** Vite + Vue app. replicad runs in a worker, builds a box, the mesh is shown in a three.js canvas. Basic orbit only.
**Your check (5 min):**
- Open the URL. How long until the box appears (first load and reload)?
- Does the page feel responsive while the WASM loads?

**Exit criteria:** box visible; cold load under ~5s, cached load under ~2s.
**Decision point:** if OCCT load or performance is unacceptable, switch to Manifold (mesh-based, no fillets) **now**, not later.
**Not included:** any UI panels, controls polish.

### M1: Camera feel (3–4 days) ⭐ most important checkpoint
**Goal:** navigating the 3D view feels obvious to a Figma user.
**Build:**
- Turntable camera that orbits and zooms around the focused shape, no roll. Click a shape to focus it: the camera slides over to it, keeping its angle and zoom. Click empty space, `Esc` or `Shift+1` to frame everything. The camera never enters the focused shape nor drifts so far that the scene is lost.
- Mouse: left-drag orbit, scroll zoom. Keyboard: arrows orbit, `+`/`-` zoom.
- Trackpad: later (D10).
- View cube (click to snap, drag to orbit), floor grid, soft shadow.
- `Shift+1` fit all. `Shift+2` fit selection moves to M2, where selection exists.
- No hint bar: the controls should explain themselves; modes and tools live in buttons on top.
- A test scene: 3 boxes of different sizes, one small detail (a 2mm peg).

**Your check (5 min), mouse and keyboard:**
1. Zoom in on the 2mm peg until it fills the screen.
2. Look at it from below, then return to the top view.
3. Put the largest box in the middle of the screen.
4. Did you ever lose the model or get disoriented? When?

**Exit criteria:** all 4 tasks done without thinking about the controls.
**Not included:** selection, editing.

### M1.1: View and edit modes, move a shape
**Goal:** move a whole shape precisely without leaving the camera behind.
**Build:**
- View mode works like M1. Edit mode (`E` or the toolbar) lets the focused shape be moved.
- `M` or the Move button: a faint copy slides on the horizontal plane; its corner facing the camera follows the cursor, so the copy stays visible, and snaps to the 10 mm grid. A hint at the bottom left says to hold `Shift`.
- Holding `Shift` shows all 3 axes, including the vertical one, and the copy slides along the axis whose screen line is closest to the cursor, its camera-facing end on the grid.
- Click places the shape and returns to edit mode; the camera slides along with it, keeping its angle and zoom. `Esc` steps back: moving → edit → view.

**Your check:**
1. Move the tall box 30 mm along X so its edge sits on a grid line.
2. Lift the small box 20 mm, then cancel a move with `Esc`.
3. Did the copy ever jump to an axis you did not mean?

**Exit criteria:** both moves done first try, no surprise axis.
**Not included:** saving moves (lost on reload until the document model in M3), rotate, typed distances.

### M2: Hover + selection (2–3 days)
**Goal:** you always know what a click will select.
**Build:** face and edge IDs carried from replicad meshes (`faceGroups` / edge groups) into three.js; hover highlight; click / shift-click / box select; `Tab` cycles overlapping items; `Esc` clears; a small "1 face selected" label in the inspector.
**Your check:**
1. Select the top face of a box, then one of its edges, then the whole box.
2. Select 3 faces on different boxes.
3. Were you ever surprised by what got selected?

**Exit criteria:** zero "surprise selections" in the test.
**Not included:** editing.

### M3: Push/pull + undo (3–4 days)
**Goal:** the core interaction: drag a face to change the shape, with exact numbers.
**Build:** arrow gizmo on the hovered or selected face; drag to extrude or cut (real kernel ops); typing a number while dragging sets the distance, `Enter` confirms, `Esc` cancels; live preview while dragging; `Cmd+Z` / `Cmd+Shift+Z`. Command system introduced here.
**Your check:**
1. Make a box 20mm taller by dragging and typing `20`.
2. Push a face inward 5mm to make a cut.
3. Undo both, redo one.
4. Did the preview feel laggy? Where?

**Exit criteria:** tasks done; drag preview stays smooth (target ≥30fps on simple parts).
**Decision point:** if the kernel is too slow for live preview, preview with a cheap three.js approximation and run the kernel on release.

### M4: Sketch on a face (5–7 days)
**Goal:** "Figma on any flat face".
**Build:** double-click a face → camera turns to face it and locks into 2D; Figma-style tools: `R` rectangle, `O` circle, rounded rectangle, line/polyline; snapping to edges, centers and grid; inspector fields for x, y, w, h; Alt + hover shows distances; then extrude or cut the sketch with push/pull; `Esc` leaves sketch mode.
**Your check:**
1. On the top face of a box, draw a 30×20 rectangle centered on the face.
2. Cut it 10mm deep.
3. Draw a 3mm circle 5mm from a corner, cut it through.
4. How did this compare to doing it in Figma? What felt different?

**Exit criteria:** tasks done; it feels like Figma, not like CAD.
**Not included:** constraints solver, splines, text.

### M5: Layers panel, history, parameters (4–6 days)
**Goal:** the model is parametric: change a number and everything updates.
**Build:** layers/history panel (rename, hide, delete, reorder where valid); select a layer → edit its values in the inspector; global variables (`wall = 2`); expressions in any number field (`width + 2*wall`); rebuild only from the changed node downward; faces referenced by intent (see `FaceQuery`).
**Your check:**
1. Build a box with a pocket. Change the box width. Does the pocket stay where you expect?
2. Create `wall = 2`, use it in 2 places, change it to 3.
3. Rename layers, hide one, then delete one.
4. Did any change break the model or move things unexpectedly?

**Exit criteria:** changing an earlier value never silently breaks later steps; if it does break, the layer is marked red with a readable reason.
**Risk to watch:** this is where the topological naming problem appears. Watch it closely and log whatever we decide.

### M6: Print features: fillet, chamfer, shell, holes (4–5 days)
**Goal:** everything the benchmark case needs.
**Build:** fillet / chamfer on selected edges with smart presets ("all top edges", "all vertical edges"); shell (hollow out, open one face); hole presets: M2.5 / M3 clearance, heat-set insert, press-fit, plus a global `tolerance` value.
**Your check:** build the **bottom half of the RPi 4 case** (outer shell, 4 standoffs with heat-set holes, USB-C and HDMI cutouts). Log your time and every moment you got stuck.
**Exit criteria:** done in under 30 minutes, with no need to ask how.

### M7: Printer awareness + export, plus a real print (3–4 days)
**Goal:** it goes from screen to printer.
**Build:** printer profiles (bed size, nozzle); bed outline in the scene; checks for overhangs over 45°, walls thinner than 2× nozzle, and parts that don't fit the bed, shown as highlighted faces and a list in a side panel; 3MF + STL export.
**Your check:** **print the case bottom.** Do the RPi holes line up? Do the heat-set inserts fit? Do the ports line up?
**Exit criteria:** a real print that fits (one reprint for tolerance tuning is fine).
**This is the first big go/no-go for the whole project.**

### M8: Components with props (4–5 days)
**Goal:** reusable parametric parts, like Figma components.
**Build:** turn a selection into a component; expose parameters as props (number, boolean, enum); instances in the layers panel; variants (`Case / RPi4`, `Case / RPi5`).
**Your check:** turn the case into a component with `width`, `depth`, `lid: boolean`, then create a second instance with different sizes.
**Exit criteria:** you'd actually use this for your next project.

### M9: Polish + first outside users (3–5 days)
**Build:** work through the polish list, add 3 templates (case, Gridfinity bin, bracket), and a 60-second onboarding.
**Check:** 3 web-dev friends try it with no instructions and you watch silently. Note where they get stuck.

### After M9: decide together
Candidates (pick based on M9 feedback, not before): two-way code view (TS/JSX), file save/sync, sharing via URL, assemblies, STEP import.

**Total to M7 (first real print): ~5–6 weeks of focused work.**

---

## 4. Your role per milestone (≈30 min each)

| When | You do | Takes |
|---|---|---|
| Milestone start | Read the goal + check, say "go" or adjust | 5 min |
| Mid-milestone (optional) | Quick look at a work-in-progress URL, only for M1, M4, M5 | 5 min |
| Milestone end | Run the demo script, fill the checkpoint template | 15–20 min |
| Milestone end | Go / one more round / rethink | 2 min |

---

## 5. Known risks (with when we find out)

| Risk | Found at | Fallback |
|---|---|---|
| OCCT WASM too slow or heavy | M0 | Manifold kernel (lose fillets) or hybrid |
| Trackpad gesture detection unreliable across browsers | M1 | Explicit mouse/trackpad setting, no auto-detect |
| Mapping picks to faces/edges from replicad meshes | M2 | Own face/edge ID pass on the B-rep |
| Live preview too slow | M3 | Approximate preview, compute on release |
| Topological naming breaks models | M5 | Restrict references to intent queries; flag broken steps clearly |
| Tolerances wrong in real prints | M7 | Calibration print + per-printer tolerance setting |

---

## 6. Decision log

Only reopened with new evidence (see rule 4).

| # | Decision | Reason | Date |
|---|---|---|---|
| D1 | TypeScript + Vue 3 + Vite | Your stack | 2026-12-06 |
| D2 | three.js directly, no TresJS | Low-level control for picking/gizmos; keep three out of reactivity | 2026-12-06 |
| D3 | replicad / OpenCascade kernel in a worker (re-check at M0) | Fillets, shell, STEP; needed for printable parts | 2026-12-06 |
| D4 | Turntable camera, Figma-style controls, trackpad first | Blender's controls are the problem we're solving | 2026-12-06 |
| D5 | No modes; push/pull + type-while-dragging as the core interaction | Discoverable, no hidden state | 2026-12-06 |
| D6 | Benchmark object = RPi 4 case | Concrete, printable, covers most features | 2026-12-06 |
| D7 | No code view, AI, or collaboration before M9 | Focus | 2026-12-06 |
| D8 | Tailwind 4 for styling, VueUse for browser composables | Your call; no hand-written CSS or event plumbing | 2026-12-06 |
| D9 | Vue rules and skills adopted from desktop-app-template (`AGENTS.md`), enforced by oxlint, knip and `just check` | Same conventions as your other projects; checks instead of prose | 2026-12-06 |
| D10 | Camera orbits and zooms around the focused shape; click focuses. Mouse and keyboard only for now; trackpad later (replaces "trackpad first" in D4) | M1 round 1: orbit around the cursor point and zoom to cursor felt unpredictable and drifted; a fixed target cannot be escaped | 2026-12-06 |

---

## 7. Parking lot

New ideas go here and stay here until "After M9".

- Two-way code view (TS/JSX)
- Send to slicer (Bambu Studio / OrcaSlicer / PrusaSlicer)
- Thread presets (screw threads, bottle caps)
- Snap-fit joint generator
- Text / embossed labels
- AI: "make a case for this board"
- Share model via URL
- Gridfinity generator
