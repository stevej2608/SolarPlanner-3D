# Phase 6a summary: MCP panel library and placement tools

Session 10b, committed as `a310464` on `stj-dev` (2026-12-13). An MCP client can now manage the panel library and lay out panels. It can list, create, clone, edit and delete panel types, and read or change the placement settings. It can get a face's own coordinates in metres with compass bearings, fill a face or a rectangle on it, and place one panel at a point. It can list, re-mount and remove placed panels by id, by face or all. That makes 27 `solar_*` tools. Placing no longer depends on the pointer: it's a pure function, `lib/solar/placeOnFace.ts`, that the Place Panels mode, the sidebar's Fill button and the MCP tools all call.

## Files

| File | What it does |
| --- | --- |
| `apps/web/src/lib/solar/placeOnFace.ts` | `planPlacement(outline, spec, existing, {kind: "fill", region?} \| {kind: "at", a, b})` gives the footprints or a reason (`outside`, `overlap`, `no-room`). `placeFailureMessage` turns the reason into the user's wording. `panelShapesFor` makes footprints into shapes. `placeOnFace` does both. `remountPanels(shapes, ids, patch, library, context)` handles type, tilt, facing and orientation. `faceFrameView` gives the u/v extent in metres and each axis's bearing. `sceneBearing` gives the bearing of a scene direction. |
| `apps/web/src/lib/solar/mcpTools.ts` | `panelTypeView`, `parsePanelTypePatch` (efficiency as a fraction or a percent, ranges from `PANEL_TYPE_LIMITS`), `mcpFacingArg`, `mcpOrientationArg`, `parsePlacementPatch` (`rowGapM: null`/`"auto"`), `placementView`, `panelView`. |
| `apps/web/src/components/solar/solarMcpPanels.ts` | `PANEL_ACTIONS`: the 13 handlers. `solarModeMcpHandler` falls through to them. |
| `apps/web/src/components/solar/solarMcp.ts` | `SolarModeMcpApi` gains the panel and placement fields: `panelShapes`, `faces`, `faceSpecs`, `panelsByFace`, `placement`, `placeType`, `editShapes`, `removePanels`, `retypePanels`, `newPanelId`, `remountContext`, `setPanelTypes`, `updatePlacement`. |
| `apps/web/src/components/solar/SolarMode.tsx` | Fills those fields in. `addPanels`, `fillFace` and `remountSelected` now call `placeOnFace.ts`. |
| `apps/web/src/components/solar/panelPlacer.ts` | A click or a drag on pointer-up is now one `PlaceRequest` through `planPlacement`. Hover previews are unchanged. |
| `scripts/sketchforge-mcp-server.mjs` | `panelTools` (13 definitions). Editing tools wait up to 30 s. |
| `tests/unit/solarPlaceOnFace.test.ts` | 6 tests. |
| `tests/unit/solarMcpTools.test.ts` | +4 tests (18 in all). |

## How it works

- **Face coordinates.** Agents place panels in the face's own plane: u runs level along the contour and v up the slope, in metres from the face centroid. `solar_face_layout` gives each axis's compass bearing and extent, the next panel's footprint with the current settings, and the panels already there. `solar_list_panels` reports each panel's `uM`/`vM` on its face. The values come from `panelsByFace`, the same data the placer uses.
- **Placing** (`solar_fill_face`, `solar_place_panel`) uses the current placement settings, like the UI does. It is refused when:
  - `inputsKey` is missing or stale (it's required here, but optional on the read tools), or
  - the analysis is stale, or
  - the face is unticked.
  
  It calls `placeOnFace` with SolarMode's `faceSpecs[i]` and the footprints already on the face, then makes one `editShapes` call, which is one undo step. It waits until the new ids show up in `panelShapes`, then returns them through `panelView`.
- **Re-mounting** (`solar_update_panels`) is `remountPanels` inside one `editShapes`. Each panel keeps its underside where it is. It works by ids, by face or for all panels.
- **Library.** Changes go through `setPanelTypes` (saved as `workspace.panelTypes`). Each tool then waits until the library SolarMode shows has the same contents, compared without regard to order. `solar_create_panel_type` is a clone of `basedOn` (default: the first built-in) with the given fields. Built-in types are refused with "clone it". Deleting a type in use needs `replacementId`. The panels are retyped first, and the placement type moves too if it pointed at the deleted type. Editing a type resizes its panels through SolarMode's existing sync effect.
- **Placement settings** are saved through SolarMode's `updateSettings`. The tool waits for the normalized value, because tilt is rounded to 0.1°.

## Simple Solar result

The user's project in the dev server (editor 98781, 1:100, north 233°, 15 panels, 4,383 kWh):

- **Back Roof (face-3).** `solar_face_layout` gave u at 217° and v ("up the slope") at 127°, which is right for a 307° (NW) face. The extent was u −5.54…5.55 m and v −1.88…2.28 m.
- **Placing.** Filling the region u −5.5…0 placed 5 panels in one row. Placing at (−1, 0) was refused as "too close to another panel". (2, 0.2) placed one. A call without `inputsKey` was refused.
- **Re-mounting.** `solar_update_panels` on face-3 with a 15° frame facing up the slope gave a 7.2° surface tilt (22.2 − 15). Back Roof's yield went from 1,553 to 1,834 kWh (shading loss 14.1 → 9.1 %). The whole array went from 5,936 to 6,213 kWh.
- **Library.** I created "MCP test 440", then:
  - Editing a built-in was refused.
  - I renamed the test type and set it to 445 W, then cloned it with a new colour.
  - With the placement set to that type, landscape, `solar_place_panel` placed a 0.445 kWp panel.
  - Deleting the type was refused while a panel used it, then worked with `replacementId` (1 panel switched).
- **Cleanup.** Everything I added was removed: the library is back to the 3 built-ins, there are 15 panels, the yield is 4,383 kWh and the placement is the 400 W built-in in portrait. No console errors.

## Decisions

- **One pure function, three callers.** The placer already called `panelAt`/`fillRegion`. What was left in the UI was choosing between them, the failure wording, and making shapes from footprints. Those moved to `placeOnFace.ts`.
- **u/v metres, not world coordinates**, for positions on a face. They match what the placer works in, they survive the north angle, and `solar_face_layout` tells the agent which way each axis points.
- **Placing uses the saved placement settings** (no overrides per call), so the MCP and the sidebar behave the same and settings stick as they do in the UI.
- **A required `inputsKey` only for the tools that add panels.** Reads and face edits accept it but don't require it. Removing or updating "by face" checks it when given.
- **Unticked faces refuse panels**, as the placer does.

## Checked

- `npm run typecheck` passes. `npm test`: 68 files, 544 tests, all pass.
- `solarPlaceOnFace.test.ts` covers:
  - a fill that matches `fillRegion`, with tagged boxes and unique ids
  - one panel at a point, with the `outside` and `overlap` failures
  - a fill limited to a region, and a region too small
  - wedges and a row gap for a tilted mount
  - bearings and extents in `faceFrameView`
  - `remountPanels`, changing only the panels named
- `solarMcpTools.test.ts` (new tests):
  - argument parsing
  - fill and place, refusing a missing or stale key and an unticked face
  - update and remove by id and all
  - create, edit, list and delete a type, and placement rounding
  - the fake library now lists built-ins first, like the real save does
- **Bug found live and fixed.** `clonePanelType` puts the copy right after its original, but the saved library lists built-ins first. The wait compared the order and timed out after the type had already been saved.
- **Not checked in the app:**
  - clicking and dragging in Place Panels mode after the refactor (the same `planPlacement` call, unit-tested)
  - the sidebar Fill button
  - a stale analysis refusing placement live
- **Side effect on the project.** `workspace.solarPlacement` now holds `panelTypeId: "builtin-400"` explicitly, where before it was unset and fell back to the default. It's the same type, but once the project has its own types, the default won't follow the first of them any more.

## For later phases

- **10c:** add `solar_best_angle` to `PANEL_ACTIONS` or the main handler, with `bestAngle.state` and a run function in `SolarModeMcpApi`, and wait for it the way `solar_analyse` does. `solar_update_panels` with `tiltDeg`/`facing` already applies a best-angle result.
- **Overlaps after re-mounting.** A bigger type or a taller frame can make panels overlap. `solar_face_layout` shows the footprints, but nothing moves panels apart. The sidebar warns about overlapping faces; an MCP equivalent could add `overlapping: true` to `solar_face_layout`.
- **Docs:** `docs/skills/sketchforge-mcp-skill/SKILL.md` and `docs/mcp/` still need the solar tools (planned for 10c).
