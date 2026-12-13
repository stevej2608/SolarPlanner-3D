# Phase 6a summary: MCP best angle tool and solar MCP docs

Session 10c, committed as `2031dbd` on `stj-dev` (2026-12-13). An MCP client can now ask for the best panel angle for a roof face or for some placed panels, with the house's shading traced. It can optimise for the year, winter, summer or chosen months. The answer comes with the range within 3 % of the best, flat and the present angle for comparison, the best tilt frame that can be built on that face (ready to pass to `solar_update_panels`), the morning/afternoon split and the best per month. With this, phase 6a has 28 `solar_*` tools. They are documented in `docs/mcp/solar-tools.md`, in a Solar Planner section of the MCP skill, in the README and in the CHANGELOG.

## Files

| File | What it does |
| --- | --- |
| `apps/web/src/lib/solar/mcpTools.ts` | `mcpChosenMonths(params, latitude)`: `months` (1–12 or names) or `season`, with winter and summer swapped south of the equator. `bestAngleView(report, target)` turns an `AngleReport` into the tool result. |
| `apps/web/src/components/solar/solarMcp.ts` | The `solar_best_angle` case. `SolarModeMcpApi` gains `angleTargetFor`, `runBestAngle` and `bestAngle`. |
| `apps/web/src/components/solar/SolarMode.tsx` | The `angleTarget` memo became `angleTargetFor({ panelIds?, faceIndex?, selected? })`; the sidebar's target is now one call of it. `runBestAngle(target = angleTarget)`. |
| `scripts/sketchforge-mcp-server.mjs` | The `solar_best_angle` definition, with a 150 s wait. |
| `docs/mcp/solar-tools.md` | New: conventions, every tool, a typical session, and the limits. |
| `docs/skills/sketchforge-mcp-skill/SKILL.md`, `agents/openai.yaml` | Description and a Solar Planner section: conventions and workflow inline, since an installed skill has no repo docs. |
| `README.md`, `docs/CHANGELOG.md`, `claude/code-layout.md` | The solar tools mentioned and linked. CHANGELOG has a new "Unreleased (solar fork)" entry covering 10a–10c. |
| `tests/unit/solarMcpTools.test.ts` | +2 tests (20 in all). |

## How it works

- **Target.** The tool takes `face` (with an optional `inputsKey`) or `panelIds`, and builds the target with SolarMode's own `angleTargetFor`:
  - for a face: up to 64 grid cells, 10 cm up
  - for panels: each panel's underside centre, 10 cm up
  
  So MCP and the sidebar trace from the same points, and a matching target has the same `key`.
- **Run.** If the last finished run has the same target key (which includes the building version, site and scale), it's reused. That's why asking for winter right after the year is instant. Otherwise the tool waits out any run in progress, calls `runBestAngle(target)` and waits until a render shows `done` for that key, or an error. As with `solar_analyse`, a state left over from before its own run is ignored.
- **Report.** The tool calls `angleReport` itself, with the run's exposure and grid, `yearSkySamples` for the run's climate and step, the chosen months, the target's present plane, and `mountOptions` for the target's face (frame tilt up to 60° in 5° steps). The sweep runs once; any season or set of months is cheap afterwards.
- **Shared state.** The run lives in SolarMode's `useSolarBestAngle`, so the sidebar's Best angle section shows the MCP run, as "out of date" when it isn't the current selection's.

## Simple Solar result

The user's project in the dev server (editor 98781, north 233°, NASA POWER climate):

- **Back Roof (face-3, 22° NW), year.** Run in 98 ms.
  - Best: 35° S (195°), 1,028 kWh/m², and anything at 20–50° tilt from 160–225° stays within 3 %. Flat gets 918 kWh/m².
  - Present: 807 kWh/m², 78.5 % of the best.
  - Best buildable mount: a 40° frame facing up the slope, giving a 17.8° SE surface and 91.5 % of the best.
  - Split: morning 46 %, afternoon 54 %. Shading loss 16.6 %.
- **Back Roof, winter.** Reused the run (10 ms).
  - Best: 65° S, 166 kWh/m² over Nov–Feb (+11 % on the year's best angle in those months, costing 9.9 % over the year).
  - Present: 42.6 % of the best. The 60° frame up the slope gets 68.6 %.
- **The 5 flat panels on the Extension Roof.**
  - Best: 30° SW (225°). Flat gets 91.5 % of that.
  - The best mount is a 30° frame facing down the slope (217°), at 99.9 % of the best.
  - The afternoon takes 62 %, because the house shades the morning (25 % loss against 16 % in the afternoon).
- These match the 9d sidebar: south is best, a NW roof gains most from a frame facing back up the slope, and winter wants a steep tilt.

## Decisions

- **Faces and panels only, no ground point.** The plan said "face or flat ground". A free ground point would need world coordinates, which no other solar tool uses, and a flat face or a slab drawn with `sketchforge_create_shape` does the same job. The limit is noted in the docs.
- **The tool returns `bestMount` but doesn't apply it.** Applying it is one `solar_update_panels` call. Keeping them separate means the agent (and the user) see the trade-off first.
- **One sweep, any months.** Season and months are applied when the report is built, not by the sweep, so changing them never re-runs the worker.
- **Docs inline in the skill.** The skill gets copied into `~/.codex/skills`, away from the repo, so the conventions and workflow are in `SKILL.md` itself. The full reference stays in `docs/mcp/solar-tools.md`.

## Checked

- `npm run typecheck` passes. `npm test`: 68 files, 546 tests, all pass.
- New tests:
  - Months and seasons, including the southern hemisphere, duplicates and names.
  - A fake SolarMode running a real clear-sky London sweep, which checks that:
    - the tool refuses without a target
    - the year's best is south at 25–50°
    - the present angle is above 90 % of the best
    - a mount is suggested and there are 12 months
    - winter's months, a steeper tilt and a positive season gain
    - the worker runs only once for both calls
- **In the app:** the three runs above, with no console errors.
- **Not checked:**
  - the sidebar's Best angle section showing the MCP run (it was collapsed, and I didn't change the user's layout)
  - a model slow enough to near the 150 s limit
  - the README's client setup steps
- **Desktop MCP switch:** the user decided to keep MCP dev only (2026-12-13), so none was built.

## For later phases

- **Desktop app.** The desktop app runs the Next standalone server on 127.0.0.1 (`apps/desktop/main.cjs`), so the relay route is already there. Only the `NODE_ENV === "production"` checks in the route and in the editor's poll loop switch it off. Exposing MCP would need a local-only, opt-in setting (off by default) that the main process passes to the server (for example an env var) and the editor can read. The user decided against it for now (2026-12-13): MCP stays dev only. This note is kept in case that changes.
- **Session 9** (site presets): when obstacles exist, a `solar_add_obstacle` tool is the next MCP addition (see the plan's table).
- **6b:** strings and inverters can build on `solar_get_yield`'s groups.
