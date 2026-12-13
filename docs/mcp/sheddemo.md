# Shed demo: a solar array planned entirely over MCP

This walk-through drives the solar planner from an MCP client, with no clicks in the app. It draws a 6 m × 3 m shed, fills the roof with panels, moves the sun round it to show the shadows, reads the yield and then tests tilt frames. Run on 2026-12-13 against the dev server on port 3100, in a new editor tab (editor 24118). The finished project is [sheddemo/shed.skf](sheddemo/shed.skf).

**Result:** 6 × 400 W panels (2.4 kWp) make **2,105 kWh a year** lying flat, or **2,250 kWh a year** on 15° south-facing frames (+6.9%).

## Setup

- `npm run dev`, then open an editor tab. The tools only work in development builds (see [solar-tools.md](solar-tools.md)).
- The calls below were sent with [sheddemo/mcp-client.mjs](sheddemo/mcp-client.mjs). It's a small stdio client that starts `scripts/sketchforge-mcp-server.mjs` and runs a JSON list of `[tool, args]` pairs, for example:

  ```bash
  node docs/mcp/sheddemo/mcp-client.mjs '[["sketchforge_list_editors",{}]]'
  ```

  Any MCP client that has the server configured will do the same job (see `claude-desktop-config.example.json`).
- Every call takes `editorNumber`, which `sketchforge_list_editors` gives. It's left out below.

## 1. Draw the shed

The project scale is 1:100 (architectural, m), so 1 model unit = 0.1 m. A shed 6 m × 3 m and 2.5 m tall is a box of 60 × 30 × 25 units.

```text
sketchforge_create_shape { kind: "box", name: "Shed 6x3 m", color: "#9c7b5b",
                           x: 0, z: 0, width: 60, depth: 30, height: 25 }
```

The site was left at its default: London (51.507° N, 0.128° W), Europe/London, `northAngleDeg` 0. The model's back (−Z) points north, so the 6 m side faces due south.

## 2. Analyse the roof

```text
solar_open    {}
solar_analyse {}        → inputsKey "v1-36-0c793cca"
```

| Face | Tilt | Area | Annual irradiation | Shading loss | Sky view |
|---|---|---|---|---|---|
| face-0 "Flat roof 1" | 0° (flat) | 18 m² | 1,073 kWh/m² | 0% | 1.00 |

The climate is NASA POWER monthly GHI for the site.

## 3. Fill the roof with panels

```text
solar_face_layout  { face: "face-0" }
solar_set_placement { orientation: "landscape", tiltDeg: 0 }
solar_fill_face    { face: "face-0", inputsKey: "v1-36-0c793cca" }
```

After the default 0.3 m edge gap, the usable area is 5.4 m × 2.4 m. The panel is the built-in "Generic 400 W mono" (1.134 × 1.722 m). Portrait fits only 4 of them (4 across, 1 row). Landscape fits **6** (3 across, 2 rows), so landscape was used.

## 4. Move the sun round the shed

```text
solar_set_time { month: 6, hour: "08:00" }   then  sketchforge_capture_image { face: "home" }
… repeated for 13:00, 18:00, and for 15 December at 12:00
```

| When | Sun altitude | Sunrise / sunset |
|---|---|---|
| 15 Jun 08:00 | 27.1° | 04:43 / 21:20 |
| 15 Jun 13:00 | 61.8° | |
| 15 Jun 18:00 | 27.4° | |
| 15 Dec 12:00 | 15.3° | 08:00 / 15:52 |

| 15 Jun 08:00, shadow falls west | 15 Jun 13:00 |
|---|---|
| ![June 08:00](sheddemo/jun-0800-flat.png) | ![June 13:00](sheddemo/jun-1300-flat.png) |
| **15 Jun 18:00, shadow falls east** | **15 Dec 12:00, long shadow to the north** |
| ![June 18:00](sheddemo/jun-1800-flat.png) | ![December 12:00](sheddemo/dec-1200-flat.png) |

The shed stands on its own, so its shadow never reaches its own roof.

## 5. Yield with the panels flat

```text
solar_get_yield {}
```

**2.4 kWp, 2,105 kWh a year, 877 kWh/kWp, 0% shading loss.** The figures are after 14% system losses and allow for panel temperature.

| Jan | Feb | Mar | Apr | May | Jun | Jul | Aug | Sep | Oct | Nov | Dec |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 49 | 84 | 165 | 242 | 299 | 311 | 306 | 253 | 190 | 112 | 57 | 39 |

## 6. Try a tilt frame

```text
solar_best_angle { face: "face-0", season: "year" }
```

For a single panel on this roof, the best angle is **35°, facing due south**: 1,240 kWh/m² a year, against 1,073 flat. The flat roof gets 86.6% of that best figure. Anything from 20° to 50° tilt, and from 150° to 210° azimuth, stays within 3% of it. The best tilt month by month runs from 10° in June to 70° in December and January.

The panels were then re-mounted in place at a range of tilts, reading the yield after each:

```text
solar_update_panels { face: "face-0", inputsKey: "v1-36-0c793cca", tiltDeg: <t>, facing: "downslope" }
solar_get_yield {}
```

| Frame tilt | Before shading (kWh) | After shading (kWh) | Shading loss |
|---|---|---|---|
| 0° (flat) | 2,105 | 2,105 | 0% |
| 10° | 2,275 | 2,234 | 1.8% |
| **15°** | **2,342** | **2,250** | **3.9%** |
| 20° | 2,397 | 2,229 | 7.0% |
| 25° | 2,438 | 2,234 | 8.4% |
| 30° | 2,466 | 2,218 | 10.1% |
| 35° | 2,481 | 2,212 | 10.8% |

The roof is only 3 m deep, so the two rows sit right next to each other. At steep tilts the front row shades the back row, and that cancels most of the gain. **15° gave the most energy: 2,250 kWh a year (937 kWh/kWp), 6.9% more than flat.** Anything from 10° to 30° comes within about 1.5% of that, and low frames also catch less wind.

![15° frames, 15 March 10:00](sheddemo/mar-1000-tilt15.png)

A 35° array with the rows properly spaced would fit only one row of 3 panels on this roof. That halves the system size for a better output per panel, so it isn't worth it here.

## Takeaways

- With the MCP tools alone, an agent can go from an empty scene to a costed layout: draw, analyse, place panels, read the yield and tune the angle.
- `solar_best_angle` gives the best angle for a single panel. When you re-mount panels in place, check the result with `solar_get_yield`, because rows that are close together shade each other.
- The finished project, with the panels on 15° frames, is saved as [sheddemo/shed.skf](sheddemo/shed.skf). To open it, go to the dashboard and choose **Import** → **Open SketchForge Project**. Run `solar_analyse` again (or open solar mode) to get the figures back.
