# Solar MCP tools

The MCP server (`scripts/sketchforge-mcp-server.mjs`) has 28 `solar_*` tools next to the `sketchforge_*` CAD tools. With them an agent can drive the solar planner in a live editor tab. It can set the site, see where the sun is, analyse the roof, lay out panels, read the yield and find the best panel angle. They need the app running in development mode (`npm run dev`), like the rest of the bridge.

## Conventions

- **Units.** Results use metres, m², degrees, kWh and kWh/m², and each result says which. Model units never appear in a solar result: the conversion uses the project scale (`metresPerModelUnit`, 0.1 at 1:100).
- **Directions.** An azimuth is a compass bearing, clockwise from true north: 90 = east, 180 = south. Tilt is measured from horizontal (0 = flat). The site's `northAngleDeg` is the clockwise angle from the model's −Z axis (its back) to true north, and +Z is the model's front.
- **Time.** Months are 1–12 (or `"Jan"`…`"Dec"`). Hours are the site's local clock time, 0–24 or `"HH:MM"`, with daylight saving applied. The sun is always shown for the 15th of the month.
- **Faces** come from the roof analysis. Their ids look like `face-2`; tools also accept the index or the face's name. Every face list carries the analysis `inputsKey`. Tools that add panels require it and refuse a stale one ("run solar_analyse"). Other face tools check it when you pass it.
- **Positions on a face** use the face's own plane: u runs level along the slope's contour, v runs up the slope, in metres from the face's centroid. `solar_face_layout` gives the compass bearing and extent of each axis.
- **Edits** (placing, re-mounting, removing panels) are one undo step each in the editor. Site, climate, face names and ticks, panel types and placement settings are saved in the project, as they are from the sidebar.
- **Solar mode.** Most tools need solar mode open: call `solar_open` first. These work with it closed: `solar_get_site`, `solar_set_site`, `solar_sun_position` (give month and hour) and `solar_get_climate` (the saved climate).
- **Long jobs.** `solar_analyse` and `solar_best_angle` wait for their worker, up to 150 s. A repeat call with unchanged inputs reuses the last result. The editor runs MCP commands one at a time, so jobs never overlap. A run already started from the sidebar is waited for.
- **Errors** come back as plain sentences that say what to do next. They also show as the editor's notice.

## Tools

### Site, sun and climate

| Tool | What it does |
| --- | --- |
| `solar_get_site` | Name, latitude, longitude, IANA time zone, north angle, scale and metres per model unit. |
| `solar_set_site` | Change any of `name`, `latitude`, `longitude`, `timezone`, `northAngleDeg`. Run `solar_analyse` again afterwards. |
| `solar_sun_position` | Altitude, azimuth, sunrise, sunset and day length for `month` and `hour` (default: solar mode's time). |
| `solar_set_time` | Set solar mode's month and time, so the viewport's sun and shadows (and `sketchforge_capture_image`) show it. |
| `solar_get_climate` | Source (NASA POWER, CSV or clear sky), monthly GHI (kWh/m² per day and per month) and air temperature. |
| `solar_load_climate` | Fetch NASA POWER again, or pass `csv` (header row; `month`, `ghi_kwh_m2_day` or `ghi_kwh_m2_month`, optional `temp_c`). |
| `solar_open` / `solar_close` | Open or close solar mode. `solar_open` returns the status: site, time, climate, analysis, panel count. |

### Roof analysis

| Tool | What it does |
| --- | --- |
| `solar_analyse` | Run the shading analysis (sun and sky rays over a year) and return the faces. |
| `solar_list_faces` | Each face's id, name, ticked for panels, tilt, azimuth, m², annual kWh/m² with and without shading, shading loss %, sky view factor, panel count, `inputsKey` and `stale`. |
| `solar_update_face` | Rename a face and/or tick (`enabled: true`) or untick it for panels. |
| `solar_face_monthly` | Monthly kWh/m² for one face, or for every face. |

### Panel library

| Tool | What it does |
| --- | --- |
| `solar_list_panel_types` | Built-in (read-only) and project types: W, efficiency %, size in m, temperature coefficient, colour, panels using each, and figures that don't add up. |
| `solar_create_panel_type` | A new type. Fields you leave out come from `basedOn` (default: the first built-in). |
| `solar_clone_panel_type` | Copy any type as "<name> (copy)", optionally changing fields. |
| `solar_edit_panel_type` | Change a project type. Placed panels of that type are resized and recoloured. |
| `solar_delete_panel_type` | Delete a project type. Give `replacementId` if panels use it. |

Panel type fields: `name`, `wattsPeak`, `efficiency` (0.21 or 21), `widthM` (the short side in portrait), `heightM`, `tempCoefficientPctPerC`, `colour` (`#rrggbb`).

### Placing panels

| Tool | What it does |
| --- | --- |
| `solar_get_placement` / `solar_set_placement` | What the next panels get: `panelTypeId`, `orientation` (portrait/landscape), `setbackM`, `tiltDeg` (0 = flush; above 0 the panel sits on a tilt frame), `facing` (downslope/upslope/east/west; on a flat roof downslope means toward the equator), `rowGapM` (null = worked out from the winter sun). |
| `solar_face_layout` | A face's u/v axes (bearing and extent in metres), the next panel's footprint and spacing, and the panels already there. |
| `solar_fill_face` | As many panels as fit on the face, or inside `region: {u0M, v0M, u1M, v1M}`. Needs `inputsKey` and a ticked face. |
| `solar_place_panel` | One panel centred at `uM`, `vM`. Refused near the edge or another panel. Needs `inputsKey`. |
| `solar_list_panels` | Placed panels: type, kWp, face and u/v position, frame tilt and facing, orientation, and the angle of the panel's surface. |
| `solar_update_panels` | Re-mount panels (`ids`, `face` or `all`) with another `panelTypeId`, `tiltDeg`, `facing` or `orientation`. Each panel stays where it is on the roof. |
| `solar_remove_panels` | Remove panels by `ids`, by `face` or `all`. |

### Yield and best angle

| Tool | What it does |
| --- | --- |
| `solar_get_yield` | Annual and monthly kWh, kWp, kWh/kWp and shading loss, in total and per group (a face, or a panel angle). `perPanel: true` adds a row per panel. Each panel's shading is traced from its own surface, and panels shade each other. |
| `solar_export_csv` | CSV text: `kind: "yield"` (monthly kWh per group) or `"faces"` (monthly kWh/m² per face). |
| `solar_best_angle` | For a `face` or for `panelIds`: sweeps every tilt and azimuth with the house's shading traced. Reports the best, the range within 3 % of it, flat and the present angle, the best tilt frame you can build on that face (`facing` + `frameTiltDeg`, ready for `solar_update_panels`), the morning/afternoon split and the best per month. Optimise for `season` (year, winter, summer) or for `months`. |

## A typical session

```text
sketchforge_list_editors                        → pick the editorNumber
solar_open({ editorNumber })
solar_get_site / solar_set_site                 → check the location and north angle
solar_analyse                                   → faces + inputsKey
solar_update_face({ face, enabled: false })     → untick faces that can't take panels
solar_set_placement({ panelTypeId, orientation })
solar_face_layout({ face })                     → room and axes
solar_fill_face({ face, inputsKey })
solar_get_yield
solar_best_angle({ panelIds, season: "year" })  → is a tilt frame worth it?
solar_update_panels({ face, inputsKey, tiltDeg, facing })
solar_get_yield
sketchforge_capture_image({ face: "home" })     → check visually
```

## Limits

- **Development only.** The relay and the editor's poll loop are off in production builds, so the desktop app and the hosted site can't be driven.
- **Panels only.** The tools place panels; there are no obstacle presets (trees, fences, chimneys) yet. Draw those with the `sketchforge_*` tools and run `solar_analyse` again.
- **Best-angle targets** are roof faces and placed panels. There's no free point on the ground: to try a ground-mounted array, place a panel on a flat face or draw a flat slab and analyse it.
- **Irradiation figures** (kWh/m², best angle) are on the panel plane, before panel efficiency. Yield figures are energy after 14 % system losses, with temperature.
- **Concurrent edits.** Placing reads the panels already on the face and adds the new ones in the same step. Re-run `solar_face_layout` if someone is also editing in the app.
