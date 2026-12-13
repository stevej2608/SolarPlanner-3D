# Phase 6a summary: solar MCP bridge and read tools (`solar_*`)

Session 10a, committed as `0b46e93` on `stj-dev` (2026-12-13). An MCP client can now work with the solar planner. It can read and set the site, ask where the sun is, read or reload the climate, open and close solar mode, set the viewport's time, run the roof analysis and wait for it, list, rename and tick faces, read monthly figures, read the yield of the placed panels and get either CSV. Every result is in metres, degrees, compass bearings (clockwise from true north) and kWh, and gives its units. Placed panels now show up as `solarPanel` in `sketchforge_list_objects` and `read_scene`.

## Files

| File | What it does |
| --- | --- |
| `apps/web/src/lib/solar/mcpTools.ts` | The tool boundary, pure. Argument readers (`mcpMonthArg` takes 1–12 or a month name, `mcpHourArg` takes 0–24 or "HH:MM", `parseSitePatch`). Result builders: `siteView`, `climateView`, `sunPositionView`, `faceView`, `faceMonthlyView`, `yieldView` (totals and groups, with per-panel rows only on request). Also `findFaceIndex` (by id, index or name), `checkInputsKey` and `SolarMcpError`. |
| `apps/web/src/components/solar/solarMcp.ts` | `executeSolarMcpCommand(action, params, context)` is the editor side: site, sun position, saved climate, open and close. `solarModeMcpHandler(get, waitFor)` is the SolarMode side. `SolarModeMcpApi` is what SolarMode exposes. `useRenderWaiter` lets async code wait for a later render. |
| `apps/web/src/components/solar/SolarMode.tsx` | `mcpHandlerRef` prop. Builds `SolarModeMcpApi` on every render and registers the handler while mounted. New `replaceClimate(csv?)` (refetches without the session cache, or parses CSV, then saves). |
| `apps/web/src/components/SketchForgeEditor.tsx` | `// SOLAR:` lines: the import, the two refs, the context getter after `updateProjectWorkspaceSettings`, the forward in `executeMcpCommand`, the `mcpHandlerRef` prop, and `solarPanel` in `mcpShapeSummary`. |
| `apps/web/src/lib/sketchforgeMcpProtocol.ts`, `sketchforgeMcpStore.ts` | Command names accept `` `solar_${string}` ``. The `solarPanel` summary type. `SKETCHFORGE_MCP_MAX_COMMAND_MS` = 180 s, up from 60 s. |
| `scripts/sketchforge-mcp-server.mjs` | The 14 tool definitions (`solarTools`), with per-tool timeouts (`solarTimeouts`): `solar_analyse` 150 s, climate and yield 30–45 s. |
| `tests/unit/solarMcpTools.test.ts` | 14 tests (below). |

## How it works

- **Routing.** `executeMcpCommand` sends any `solar_*` action to `executeSolarMcpCommand` with a context getter. The getter is rebuilt on every editor render, so a command that waits sees the latest state.
- **Without solar mode.** These tools work with solar mode closed: `solar_get_site`, `solar_set_site` (saved through `updateProjectWorkspaceSettings`, like the sidebar's site edit), `solar_sun_position` (month and hour needed) and `solar_get_climate` (the climate saved in the project, if it matches the site). All other tools say "call solar_open first".
- **Opening.** `solar_open` sets `solarModeFor` and waits up to 10 s for SolarMode to register its handler, then returns its status. It fails clearly while a sketch is being edited, because SolarMode is hidden then.
- **Waiting.** The handler reads `SolarModeMcpApi` through a getter. `solar_analyse` first waits for any run already going (from the sidebar or the re-run on opening). It then calls `analyse("user")` and waits until a render shows `done` with `surfacesKey === runKey`, or shows an error. It ignores state from before its own run, so an old error or an old result can't end the wait early. A run with the same inputs reuses this tab's result.
- **One job at a time.** The editor's poll loop runs MCP commands one after another, so MCP solar jobs never overlap. A second command waits in the relay queue instead of getting a "busy" reply.
- **Faces** are `face-N` with the analysis `inputsKey`. `solar_update_face`, `solar_face_monthly` and `solar_export_csv` accept an optional `inputsKey` and refuse a stale one. `solar_list_faces` reports `stale` when the building, site or scale changed after the analysis.

## Simple Solar result

Live over stdio (scratch client spawning `scripts/sketchforge-mcp-server.mjs`) against the user's Simple Solar project in the dev server on port 3100 (editor 98781, 1:100, north 233°, 15 panels):

- `solar_open` returned 9 faces, NASA POWER climate, and key `v1-17424-a7d09ec2` in 21 ms. `solar_analyse` reused the tab's result in 28 ms.
- `solar_sun_position` for 15 Dec, 12:00: altitude 15.3°, azimuth 181°, sunrise 08:00, sunset 15:52.
- `solar_get_yield`: 15 panels, 6 kWp, 4,383 kWh a year, 731 kWh/kWp, 11.8 % shading loss. That matches the 9e fixture figure of 4,383 kWh. The yield CSV had one column per face group.
- **North 233° → 234° → 233°:** `solar_list_faces` showed `stale: true` after the turn. Each `solar_analyse` ran the worker (~0.7 s) and was waited for. All names and ticks were kept, and the second run came back to the original key.
- `solar_update_face` renamed and ticked face-1, then put it back. `solar_set_time` Dec 10:30 moved the time bar to 15 Dec. `solar_load_climate` refetched NASA POWER (0.5 s). After `solar_close`, `solar_list_faces` refused and `solar_get_climate` read the saved climate. `solar_open` restored everything.
- Errors read well: a stale `inputsKey`, an unknown face (the reply lists the faces), and a missing month or hour.

## Decisions

- **The handler lives in SolarMode and reads a per-render snapshot.** The analysis, surfaces and yield exist only there. The alternative, lifting them into the editor, would have broken the "small `// SOLAR:` hooks" rule.
- **Waiting on renders, not on the worker.** `useSolarShading` and the surfaces effect stay as they are. MCP watches the same state the sidebar shows, so the two can't disagree.
- **No start + status split** for the analysis. A long await works: about 0.7 s here, and the relay now allows 180 s. Revisit this if big imported models get near that.
- **No separate busy lock.** Commands run in order per editor, and a sidebar run is waited for rather than restarted.
- **Optional `inputsKey` now.** It cost one line per tool. 10b can require it for the placing tools.
- **The CSV climate path wasn't run live**, so the user's saved NASA POWER data wasn't replaced. Its parsing is covered by `solarClimate.test.ts`.

## Checked

- `npm run typecheck` passes. `npm test`: 67 files, 534 tests, all pass.
- `solarMcpTools.test.ts` covers:
  - month and hour parsing
  - site patch checks (range, time zone, nothing given)
  - London sun position, sunrise and sunset
  - climate per month
  - finding faces and refusing a stale key
  - face rounding
  - yield groups and optional per-panel rows
  - closed-mode site, sun and climate reads, and the refusal message
  - `solar_open` waiting for a late handler
  - an analysis wait that skips the previous run's error
  - a failing analysis
  - face rename and untick
  - `solar_set_time`
- **In the app:** everything under "Simple Solar result", with no console errors.
- **Side effects on the user's project:** the saved analysis has a new `analysedAt` (from the north round-trip). The saved climate has a new `retrievedAt` (same figures). Face names, ticks and north are back as they were.
- **Not checked:** CSV climate live, a project with no analysis (it should say "No roof faces yet"), opening while sketching, a model slow enough to near the timeouts, and the desktop build (MCP is still dev-only).

## For later phases

- **10b:** add each tool to `solarTools` and `solarTimeouts` in the server, add a case in `solarModeMcpHandler` and the fields it needs in `SolarModeMcpApi`. Placing should call SolarMode's `addPanels`/`removePanels` through the API, so each edit is one undo step via `onShapesEdit`.
- **10c:** `solar_best_angle` can use the same wait as the analysis (`bestAngle.state` in the API).
- **Errors show as an editor notice** (the bridge's existing `setNotice` on failure). A closed-mode "give month and hour" error shows up in the user's editor too. If that gets noisy, the solar tools could skip the notice.
- **Several open tabs** register as separate editors. Clients must pass `editorNumber` when more than one is open (here three were).
