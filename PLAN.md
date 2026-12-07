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
6. **Vertical slices, no polishing.** Ugly but working beats pretty but half-done. Visual polish happens once, at the last milestone (M6).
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
| Geometry kernel | `manifold-3d` (WASM, 0.5 MB); D18 | Fast, always-closed mesh booleans; rounded edges built exactly per shape. OpenCascade only on demand for exact rounding, hollowing or STEP (parking lot) |
| Kernel threading | Web Worker + `comlink` | UI never freezes while the kernel computes |
| Export | 3MF (own small writer, it's zipped XML via `fflate`), STL and GLB (own writers) | 3MF is what modern slicers want |
| Tests | Vitest (document model, ops), Playwright (smoke test of demo scripts) | Demo scripts double as end-to-end tests |
| Icons | Iconify sets (lucide, gis) through `unplugin-icons`; D22 | Any Iconify icon by name, compiled into the bundle, nothing fetched at runtime |
| Hosting | Cloudflare Pages / Netlify preview per branch | Every milestone gets a URL |
| Package manager | pnpm | |

### Architecture rules
- **Core logic is plain TS, Vue is only the shell.** The `viewport/`, `document/`, `kernel/` and `print/` folders do not import Vue. This keeps them testable and fast.
- three.js objects are wrapped with `markRaw` / `shallowRef` and never made deeply reactive.
- **One document model, many views.** The canvas, layers panel, property pane and (later) code view all read from and write to the same document.
- Every change is a command (`{ type, payload }`), so undo/redo and the history panel come for free.

```
src/
  app/          Vue components: AppShell, ModeSwitch, LayersPanel, PropertyPane, Toolbar
  stores/       Pinia: document, selection, settings
  viewport/     three.js scene, camera, view cube, picking, move tool (no Vue)
  document/     doc types, commands, undo/redo (no Vue)
  kernel/       worker.ts, Manifold solids, cut planner, comlink API (no Vue)
  print/        printer profiles, bed check, 3MF/STL export (no Vue)
```

### Document model (`src/document/types.ts`; M2 has shapes without rotation, edge radius and role)

No faces, edges or sketches: a model is shapes in a layer tree. A shape is solid, a hole or an intersect. A
hole cuts away what of its group's solids is inside it, an intersect (itself not printed, like a Figma mask) what is
outside it; both reach nested groups, and at the top level they act on everything.

```ts
type Id = string
type Vec3 = [number, number, number]

interface Doc {
  nodes: Record<Id, Layer>
  root: Id[]                     // top-level layers, in the order the tree shows them
  variables: { name: string; formula: string; value: number }[]   // M5.1, in the order the pane lists them
}

type Layer =
  | {
      id: Id; kind: 'shape'; name: string; hidden: boolean
      primitive: 'box' | 'cylinder' | 'sphere' | 'ellipsoid' | 'dome' | 'wedge' | 'pyramid' | 'cone' | 'prism' | 'tube' | 'torus' | 'capsule' | 'slot' | 'fillet'   // M5.2 adds all but the first three
      size: Vec3                 // mm, the box around the unturned shape; a round shape's x is its diameter, a cone's x its bottom
      detail: number             // M5.2: a cone's top diameter, a prism's sides, a tube's wall; 0 otherwise
      anchor: Vec3               // mm, the middle of the bottom of the box around the shape as turned: x0 y0 z0 stands it in the plate centre
      rotation: Vec3             // degrees around X, Y, Z
      edgeRadius: number         // mm, rounds every edge of the shape
      role: 'solid' | 'hole' | 'intersect'
      formulas: Partial<Record<'x' | 'y' | 'z' | 'width' | 'depth' | 'height' | 'radius' | 'sides' | 'topRadius' | 'wall' | 'turnX' | 'turnY' | 'turnZ' | 'edgeRadius', string>>   // M5.1, what was typed per pane field; the numbers above hold the results
    }
  | { id: Id; kind: 'group'; name: string; hidden: boolean; children: Id[] }
```

The kernel (Manifold, D18) builds each shape (primitive, detail, edge radius) centred on the box around it, unturned, and
the viewport places it; from M4 it cuts each solid by the holes of its group, and of the groups around it, that
reach into it, and from M4.1 trims it to their intersects, so every shape keeps its own mesh (D15, D16). Moving a
group moves its children; groups carry no transform of their own.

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
- Mouse: left- or middle-drag orbit, scroll zoom. Keyboard: arrows orbit, `+`/`-` zoom.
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
**Not included:** saving moves (lost on reload until the document model in M2), rotate, typed distances.

### M2: Document, layers, undo (3–4 days)
**Goal:** every shape is a layer you can see in a tree, and nothing is lost on reload.
**Build:**
- The document model (section 2) in `document/`, changed only through commands; the kernel builds every shape from it. The test scene becomes the first document.
- Layers panel on the left, a tree like Figma's: clicking a layer focuses it, the same as clicking the shape in the 3D view, and the other way round. Double-click renames, the eye hides, `Delete` deletes, drag reorders or moves a layer into or out of a group. `Cmd+G` groups the layers selected in the tree (Shift-click selects several there), `Cmd+Shift+G` ungroups.
- `Cmd+C` copies the selected layers as they are now; `Cmd+V` pastes a copy at the same position, the outermost layers numbered on from their name ("X" becomes "X 1", "X 1" becomes "X 2", skipping names in use), at the end of the selected layer's group, or at the end of the selected group itself (unless that group is what was copied, or a paste of it, so repeated pastes land beside it); with nothing selected, at the end of the top level. Right-clicking the tree opens a menu with Group, Ungroup, Copy, Paste and Delete; view mode only allows Copy.
- `Shift+2` frames the focused layer. Moving a shape or a group is a command: `Cmd+Z` / `Cmd+Shift+Z` undo and redo it.
- The document saves itself in the browser and comes back after a reload.

**Your check:**
1. Move two boxes, undo one move, reload: the other box is still moved.
2. Group the small box and the peg, move the group, rename it "Base".
3. Hide the tall box, delete it, then undo the delete.

**Exit criteria:** nothing is lost on reload; the tree always matches the 3D view.
**Not included:** adding shapes, properties, holes.

### M3: Add shapes, property pane (3–4 days)
**Goal:** build something from nothing, with exact numbers.
**Build:**
- Shape buttons in the top bar (edit mode): Box, Cylinder, Sphere. A new 20 mm shape always lands at X 0 Y 0 Z 0, standing in the plate centre, and is selected; the camera slides to it, keeping its angle and zoom.
- Property pane on the right for the selection: position (the middle of the bottom, for groups and several layers too, so X 0 Y 0 Z 0 stands a shape in the centre of the plate), and for one shape its size (box W/D/H, cylinder R/H, sphere R, a radius), rotation (degrees around X, Y, Z, about the shape's centre) and edge radius, capped below half the thinnest side. Fields work like Figma's: drag sideways anywhere on a field to change it (one undo step), click to type; typing takes arithmetic (`85/2+5`), and starting with `+`, `*` or `/` works on the current value; `%` is a share of the field's own size: in a position field the selection's size along that axis as seen, so `70-50%` lowers by half its height; in a size field that size, so `200%` doubles. Arrow keys step by 1 (Shift 10, Alt 0.1). Hovering a field for an axis draws that axis through the selection (the shape's own axis for its size). View mode shows the pane read-only. Renaming stays in the layers panel.
- A size change or a turn keeps the middle of the bottom in place: width and depth grow about the middle, height grows upward, and a turned shape stays standing where it stood. The position always describes the box around the shape as you see it, turned or not (D14). A selected shape shows dashed loops round its middle across each of its three axes, so its centre is visible.
- The move tool keeps working, and the pane shows the position while moving. A move lines the moving layers' sides and centre up with other shapes' sides and centres when within 8 px, ahead of the grid; a line in the axis colour joins the two while they are lined up.
- Holding `Alt` (`Option` on a Mac) over a shape, in any mode, shows a box above and right of the cursor with its name, position, size (as in the pane: W/D/H, or R/H for a cylinder, R for a sphere) and rotation, and draws its dashed centre loops and a red dot, drawn over everything, at its position point: the middle of the bottom of the box around it as turned, which X 0 Y 0 Z 0 puts in the plate centre.

**Your check:**
1. Add an 85×56×20 mm box with a 3 mm edge radius.
2. Add a cylinder 6 mm wide and 10 mm tall, and put it on a top corner of the box by typing its position.
3. Rotate the cylinder 90° around X, then undo it.
4. Did any field do something you didn't expect?

**Exit criteria:** done without asking how; the shape updates within about half a second of typing.
**Not included:** holes.

### M4: Holes (3–4 days)
**Goal:** cut shapes out of each other, and keep moving the cutter later.
**Build:**
- The Solid/Hole switch sits at the top of the property pane; with a group selected it sets every shape inside. A hole cuts the solids of its group, nested groups included, and at the top level everything it reaches (section 2). A group of only holes is a hole of its parent's group; a hidden hole cuts nothing (D15).
- In edit mode holes show as a faint see-through copy, so they can be found, clicked and moved; in view mode only the cut shows. The layers panel draws a hole's icon dashed.
- Moving, resizing, turning, hiding or regrouping a hole re-cuts; holes grow 0.01 mm every way so a face flush with a solid's leaves no skin. Moving a solid together with its holes reuses the cut.

**Your check:**
1. Hollow out a box: add a smaller box inside it, make it a hole, group both.
2. Cut a USB-C opening in one side, then move it 5 mm along that side.
3. Group the USB-C hole with something else (or drag it into another group): the opening closes; undo brings it back. Dragged to the top level it keeps cutting, since top-level holes cut everything.

**Exit criteria:** done first try; the cut always matches what the tree shows.
**Decision point:** if re-cutting while dragging is too slow, the faint copy previews the move and the cut happens on release (how Move already works).

### M4.1: Intersect
**Goal:** keep only what lies inside a shape, such as a dome.
**Build:**
- The switch becomes Solid / Hole / Intersect (D21). An intersect is a mask (D20): not printed, and the other solids of its group, nested groups included, keep only what is inside it; a solid entirely outside disappears. Intersects of one group keep what is inside any of them; an intersect in an outer group trims on top of an inner one. A group of only intersects is an intersect of its parent's group, so setting a group to Intersect masks with every shape in it; a hidden intersect trims nothing (D16).
- Holes still cut every solid they reach. In edit mode intersects show as the same faint see-through copy as holes; in view mode only the trim shows. The layers panel draws an intersect's icon dashed and marks holes and intersects with their role's icon (D22).

**Your check:**
1. In your dome model, put a copy of the big sphere in the same group as the parts that stick out, and make it Intersect: everything outside the sphere is gone, the copy is not drawn in view mode, the original sphere stays.
2. Move a part that sticks out: the trim follows; undo brings back the old position.
3. Hide the intersect: the parts come back whole.

### M5: Print: bed, export, a real print (3–4 days)
**Status:** built; **the print check is untested**: no printer yet. Run it when you get one or order a print.
**Goal:** it goes from screen to printer.
**Build:**
- Printer picker bottom right, kept in the browser: Bambu Lab A1/P1S/X1C (default), A1 mini, Prusa MK4, Core One, MINI, Creality Ender-3/K1, Voron 2.4 350, or a custom bed width, depth and print height. No nozzle setting yet: nothing would use it before printability checks (parking lot).
- The bed outline on the plate, centred. A printed shape reaching past the bed or below the plate turns red, measured on its cut and intersected shape, and a line bottom left says how many.
- Export the plate as STL or 3MF (D17): one object per top-level layer, its solids cut, intersected and fused into one closed mesh; hidden layers, holes and intersects stay out. The 3MF puts the plate centre on the bed centre. GLB (glTF) for Blender and other 3D apps: one named object per top-level layer, in metres with Z up once imported, so it arrives at its real size.
- Templates menu (edit mode) with the Raspberry Pi 4 case bottom: 2 mm walls and floor, 1 mm clearance round the 85 × 56 mm board, 3 mm standoffs with 2.2 mm holes for M2.5 screws cut into the plastic, and openings for every port and the microSD card. It is inserted as a group, selected, and the camera goes to it.
- A group's position and size count only what it prints; holes and intersects count when nothing else is there.

**Your check without a printer:**
1. Templates → Raspberry Pi 4 case bottom.
2. Export 3MF and open it in a free slicer (OrcaSlicer, PrusaSlicer or Bambu Studio work without a printer): one object, in the middle of the bed, no repair warnings; slice it and scroll the layer preview.
3. Export GLB, import it in Blender (File → Import → glTF 2.0) next to a Raspberry Pi 4 model (the official STEP model, converted, or a community STL): the board sits on the standoffs and the ports line up with the openings.

**Your check with a printer (open):**
1. Pick your printer, export 3MF, **print it.** Do the Pi's holes line up with the standoffs? Do four M2.5 nuts press into the traps under the floor, and do M2.5 × 6 mm screws through the board reach them (M5.2)? Do the ports line up?

**Exit criteria:** a real print that fits (one reprint for tolerance tuning is fine).
**This is the first big go/no-go for the whole project.**

### M5.1: Variables and formulas (3–4 days)
**Goal:** change one number and the whole model follows.
**Build:**
- Variables section at the bottom of the property pane, always there, folds open and shut (kept in the browser). Add, rename and delete variables; a name is letters, digits and `_`, starting with a letter (`model_width`). A variable's value is a formula too (`inner = $model_width - 2*$wall`); a loop between variables turns the field red and changes nothing.
- Formulas use a variable as `$name`. Typing `$` in any field lists matching variables under it; arrows pick, Tab or Enter fills in the name.
- A shape field keeps what you typed unless it is a plain number: `$model_width/2 + 5` stays in the field, its result shows at the right of the field (`= 45`). The pane grows from 288 to 320 px for it. `+10`, `*2` and `50%` work on the current value, so they are applied once and the field shows the number. A formula with an unknown name or a typo turns the field red with the reason and changes nothing; Esc goes back.
- Changing a variable recomputes every formula that uses it, in one undo step. Sizes, turns and edge radius are set before positions, so a position formula holds after a size change (D14).
- The Move tool, dragging a field sideways and arrow keys set a plain number: the formula of that field is replaced, and undo brings it back. Renaming a variable rewrites the formulas that use it; deleting one turns each of those formulas into its current number (D19).
- Position fields of a group or of several layers take formulas and variables, applied once: groups store no position of their own.
- Copy and paste keep formulas. Older saves load with no variables and no formulas.
- The Raspberry Pi 4 case template is built on `$wall`, `$clearance`, `$board_width` and `$board_depth`: a thicker wall or a larger clearance resizes the walls and moves the openings with them.

**Your check:**
1. Variables → add `model_width` = 80 and `wall` = 2.
2. Add a box; set Width to `$model_width` and Depth to `$model_width / 2`: both fields keep the formula and show `= 80` and `= 40`.
3. Add a cylinder, make it a hole, set its Position X to `$model_width/2 - $wall - 5`.
4. Change `model_width` to 100: the box grows and the hole follows. Ctrl+Z: both go back in one step.
5. Drag the hole's Position X field sideways: it becomes a plain number. Ctrl+Z: the formula is back.
6. Templates → Raspberry Pi 4 case bottom; set `wall` to 3: the walls thicken outward, the board space stays 87 × 58 mm.

**Exit criteria:** one variable change reshapes the model in one undo step, and no field loses what you typed.
**Not included:** formulas reading another shape's size (`$Lid.width`), functions (`min`, `round`), unit conversion.

### M5.2: More shapes
**Goal:** build round, pointed and angled parts without stacking boxes, cylinders and spheres.
**Build:**
- Box, Cylinder and Sphere stay as buttons; a More shapes menu next to them adds a Cone, Pyramid, Wedge, Prism, Tube, Slot, Dome, Ellipsoid, Capsule, Torus or inside Fillet (D24). Each is solid, hole or intersect, turns and takes formulas like the first three.
- The pane shows each shape's own sizes: W/D/H for the angled ones, R/H for the round ones; a cone also has its top radius (0 is a point, wider than the bottom turns it over), a prism and a pyramid their number of sides (3 to 24; a pyramid starts square), a tube its wall. Prisms and pyramids stay regular: width and depth change together, so a hexagon's depth is the width across its flats.
- Box, cylinder, wedge, pyramid, cone, prism, tube and slot round their edges; the curved shapes and the fillet have no edges to round.
- The position is the middle of the bottom of the box around the shape as turned for every shape, a wedge turned onto its slope included (D14).
- The Raspberry Pi 4 case standoffs are tubes whose bore follows `$screw` (2.7 mm, clearance for M2.5), the screw holes go through the floor, and hexagonal nut traps sized by `$nut` (5.4 mm across the flats) take M2.5 nuts from below, for M2.5 × 6 mm screws through the board.

**Your check:**
1. More shapes → Prism; set D to 5.4: W becomes 6.235 and the prism stays a regular hexagon.
2. More shapes → Cone; set its top radius to 15: it turns into a funnel, still standing on the plate.
3. More shapes → Wedge; set Rotation Y to 45: it rests on the plate, nothing below it.
4. Templates → Raspberry Pi 4 case bottom; set `screw` to 3: the standoff bores and floor holes widen together.

**Exit criteria:** every shape stands on the plate at X 0 Y 0 Z 0 however it is turned, and exports without repair warnings.

### M6: Polish + first outside users (3–5 days)
**Build:** work through the polish list, add 3 templates (case, Gridfinity bin, bracket), and a 60-second onboarding.
**Check:** 3 web-dev friends try it with no instructions and you watch silently. Note where they get stuck.

### After M6: decide together
Pick from the parking lot (section 7) based on M6 feedback, not before.

**Total to M5 (first real print): about 2.5–3 weeks of focused work.**

---

## 4. Your role per milestone (≈30 min each)

| When | You do | Takes |
|---|---|---|
| Milestone start | Read the goal + check, say "go" or adjust | 5 min |
| Mid-milestone (optional) | Quick look at a work-in-progress URL, only for M2, M3, M4 | 5 min |
| Milestone end | Run the demo script, fill the checkpoint template | 15–20 min |
| Milestone end | Go / one more round / rethink | 2 min |

---

## 5. Known risks (with when we find out)

| Risk | Found at | Fallback |
|---|---|---|
| OCCT WASM too slow or heavy | M0, M5 | Happened: 1.9 s to cut one dome on a 9-shape model. Switched to Manifold (D18): 18 ms, 0.5 MB instead of 23 MB |
| Rebuilding with the kernel too slow while typing or dragging | M3, M4 | Done: screen meshes at 0.1% of a shape's size; the old mesh stretches to a new size until its rebuild arrives; Manifold cuts in milliseconds (D18) |
| Edge radius fails on small or thin shapes | M3 | Cap the radius below half the smallest side; with Manifold a rounded shape is built directly and cannot fail |
| Holes flush with a face leave thin skins (coplanar booleans) | M4 | Let holes overshoot faces they touch by a hair, automatically |
| Tree drag and drop gets fiddly | M2 | Group and ungroup by shortcut first, drag later |
| Tolerances wrong in real prints | M5 | Calibration print + per-printer tolerance setting |

---

## 6. Decision log

Only reopened with new evidence (see rule 4).

| # | Decision | Reason | Date |
|---|---|---|---|
| D1 | TypeScript + Vue 3 + Vite | Your stack | 2026-12-06 |
| D2 | three.js directly, no TresJS | Low-level control for picking/gizmos; keep three out of reactivity | 2026-12-06 |
| D3 | ~~replicad / OpenCascade kernel in a worker (re-check at M0)~~ Superseded by D18 | Fillets, shell, STEP; needed for printable parts | 2026-12-06 |
| D4 | Turntable camera, Figma-style controls, trackpad first | Blender's controls are the problem we're solving | 2026-12-06 |
| D5 | ~~No modes; push/pull + type-while-dragging as the core interaction~~ Superseded by D11 and D12 | Discoverable, no hidden state | 2026-12-06 |
| D6 | Benchmark object = RPi 4 case | Concrete, printable, covers most features | 2026-12-06 |
| D7 | No code view, AI, or collaboration before M6 | Focus | 2026-12-06 |
| D8 | Tailwind 4 for styling, VueUse for browser composables | Your call; no hand-written CSS or event plumbing | 2026-12-06 |
| D9 | Vue rules and skills adopted from desktop-app-template (`AGENTS.md`), enforced by oxlint, knip and `just check` | Same conventions as your other projects; checks instead of prose | 2026-12-06 |
| D10 | Camera orbits and zooms around the focused shape; click focuses. Mouse and keyboard only for now; trackpad later (replaces "trackpad first" in D4) | M1 round 1: orbit around the cursor point and zoom to cursor felt unpredictable and drifted; a fixed target cannot be escaped | 2026-12-06 |
| D11 | View and edit modes; edit tools (move, add shapes, holes) are buttons on top | M1.1: looking and changing must not be confused | 2026-12-06 |
| D12 | No face or edge selection, no push/pull, no sketching: models are boxes, cylinders and spheres in a Figma-like layer tree; a shape is solid or a hole, holes cut their group; size, rotation and edge radius live in a property pane | Picking faces, edges and corners is too much for the target user; every operation stays one click or one field | 2026-12-06 |
| D13 | Document model, undo and browser save come first (M2) | Edits made before the document exists are lost on reload | 2026-12-06 |
| D14 | A shape's position is the middle of the bottom of the box around it as turned (Tinkercad-style); sizes and turns keep that point | X 0 Y 0 always centres a shape and nothing goes below the plate; a position set before turning put a disc's middle 0.5 mm off where it was typed | 2026-12-06 |
| D15 | Each solid is cut on its own by the holes that reach it, not fused with its group first; a group of only holes acts as one hole; hidden holes do not cut | Same look as fuse-then-cut while every shape stays its own mesh to click, hover and move, and a moved solid rebuilds alone; grouping holes to tidy the tree must not stop them cutting; the cut always matches what is drawn | 2026-12-06 |
| D16 | A third role, Clip (renamed Intersect by D21): ~~printed like a solid~~ (superseded by D20), and trims the other solids of its group to its inside; clips of one group join, outer groups' clips add up | You asked to keep only what is on a dome; the dome must stay part of the print. ~~Figma's mask hides its own shape, so the name is Clip~~ (superseded by D21) | 2026-12-06 |
| D17 | Export one object per top-level layer, its solids fused in the kernel and meshed finer than on screen, vertices shared; 3MF centred on the bed; no nozzle setting until something uses it | Slicers treat overlapping shells in one file unpredictably and flag unshared corners as errors; one object per part is how slicers arrange plates | 2026-12-06 |
| D18 | Manifold (mesh booleans) is the kernel instead of OpenCascade. A rounded box is the hull of a ball in each corner, a rounded cylinder a rounded rectangle spun round its axis; curves are straight segments within 0.1% of a shape's size on screen and 0.01 mm in export. OpenCascade comes back only on demand, in its own worker, for exact rounding or hollowing of a group and STEP import (parking lot) | Your 9-shape dome model took 1.9 s per cut with OpenCascade and 18 ms with Manifold; a 23 MB download becomes 0.5 MB. Lost: STEP export, rounding edges made by a cut, exact circles (below what a printer resolves) | 2026-12-06 |
| D19 | Variables live in the document and are written `$name` in formulas. A shape field stores the formula it was given next to its number; plain numbers and `+10`, `*2`, `50%` store none. Direct edits (Move tool, dragging a field, arrow keys) replace a field's formula; deleting a variable turns its uses into numbers | You asked to change one variable and have the model follow. Keeping the numbers means the kernel, viewport and export stay as they are; `$` starts suggestions and can't clash with units like `mm`; Figma also drops a field's variable when you edit the field directly | 2026-12-06 |
| D20 | A clip is a mask: not drawn in view mode, not printed, not checked against the bed; a group of only clips is one clip of its parent's group | Using it, a clip that stays printed and a group set to Clip that masked nothing outside itself felt wrong; Figma's mask hides itself. To keep the masking shape, keep a solid copy next to the clip | 2026-12-06 |
| D21 | Clip is renamed Intersect, in the switch, the layers panel and the saved document; documents saved with Clip read as Intersect | Your call: the name says the boolean it does. Documents saved in the browser keep their shapes' role | 2026-12-07 |
| D22 | Icons come from Iconify sets through `unplugin-icons`: lucide for the interface, gis for the roles (Hole `gis:sym-difference`, Intersect `gis:intersection`), shown left of the switch labels and beside the layer name | Your call: the boolean diagrams say what each role does at a glance | 2026-12-07 |
| D23 | A first visit opens one 20 mm cube named Cube in the plate centre, like Blender's default scene; the three boxes and peg of M1 stay as the scene tests start from | Your call: a new model starts from one shape to change, not a test scene to clear away | 2026-12-07 |
| D24 | Eleven more primitives (cone, pyramid, wedge, prism, tube, slot, dome, ellipsoid, capsule, torus, fillet) extend D12's three, each still one shape with size fields, no sketching. A shape's size is the box around it unturned (a cone's width is its bottom); one `detail` number holds a cone's top diameter, a prism's or pyramid's sides or a tube's wall. Position stays D14's, measured exactly for shapes that are not symmetric about their middle. The three first shapes keep their buttons, the rest sit in a More shapes menu | Your call, ahead of M6: the parking lot's wedge, cone and tube, plus what the Pi case needs (tube standoffs, hex nut traps). One number beside the size keeps the document flat; the toolbar keeps one row | 2026-12-07 |
| D25 | Shapes lucide draws badly (dome, slot, fillet) get their own icons in lucide's style, SVG files in `src/app/icons` loaded by `unplugin-icons` as `~icons/cadr/<name>`; everything else stays Iconify (D22) | Your call: lucide's dome is a building, its slot a plain rectangle and its radius icon says nothing about a fillet | 2026-12-07 |

---

## 7. Parking lot

New ideas go here and stay here until "After M6".

- Two-way code view (TS/JSX)
- Send to slicer (Bambu Studio / OrcaSlicer / PrusaSlicer)
- Thread presets (screw threads, bottle caps)
- Snap-fit joint generator
- Text / embossed labels
- AI: "make a case for this board"
- Share model via URL
- Gridfinity generator
- ~~Variables and expressions in fields~~ → M5.1
- Components with props (Figma-style reusable parts)
- Hole presets (M2.5 / M3 clearance, heat-set inserts, press-fit)
- Printability checks (overhangs, thin walls)
- ~~More primitives (wedge, cone, tube)~~ → M5.2
- Trackpad controls
- Rounded and hollow groups: a group option to round all edges by R or hollow it to a wall thickness, built exactly by OpenCascade loaded on demand in its own worker; slow, marked as such (D18)
- STEP import, meshed once by OpenCascade loaded on demand (D18)
