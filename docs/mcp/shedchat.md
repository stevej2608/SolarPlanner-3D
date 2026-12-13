# Shed chat: planning a solar array by chatting with Claude over MCP

This is a record of one Claude Code session (desktop app, 2026-12-13), kept so others can see how a chat that drives SketchForge through MCP tends to go. The user's messages are copied word for word. Claude's replies are given as they appeared, and the tool calls between them are shown as `▸` lines with their main arguments and results. Long JSON results are shortened. The tidied write-up of the same demo is [sheddemo.md](sheddemo.md).

Claude reached the editor with [sheddemo/mcp-client.mjs](sheddemo/mcp-client.mjs). This small stdio client starts `scripts/sketchforge-mcp-server.mjs` and sends it a list of tool calls. The MCP server wasn't connected to the chat client itself.

---

## 1. The request

> **User:** The dev server is running on 3100 on port 3100 can you construct a demonstration of using mcp create a create a cube which represents a shed six meters by three meters and fill it with solar panels run the solar shadow round it just to demonstrate and report back what the annual power output of the array is.

**Claude** (task list: find how to drive the solar MCP → create 6×3 m shed cube → set site and run shadow analysis → fill the roof with panels → read annual yield and report)

```text
▸ Read docs/mcp/solar-tools.md and claude/phase6-mcp-bridge-summary.md
▸ Read the sketchforge_create_shape and sketchforge_capture_image schemas in scripts/sketchforge-mcp-server.mjs
▸ Wrote a stdio MCP client (later saved as docs/mcp/sheddemo/mcp-client.mjs)
▸ sketchforge_list_editors
    → 24118 "SketchForge design" (0 shapes), 73869 "Untitled design 2" (15 shapes), 98781 "Simple Solar" (16 shapes)
```

> **Claude:** Found three open editor tabs; I'll use the empty "SketchForge design" tab (24118) so your Simple Solar project isn't touched.

```text
▸ sketchforge_read_scene { editorNumber: 24118 }   → empty scene, scale "1:100 (architectural, m)"
▸ solar_get_site                                   → London (generic), 51.5072, −0.1276, Europe/London, north 0°, 0.1 m per model unit
```

> **Claude:** Building the shed: 1:100 scale means 1 unit = 0.1 m, so the 6 × 3 m shed is 60 × 30 units; I'll make it 2.5 m tall, site London, north = back of the model (so the long side faces south).

```text
▸ sketchforge_create_shape { kind: "box", name: "Shed 6x3 m", width: 60, depth: 30, height: 25 }
▸ solar_open
▸ solar_analyse   → inputsKey v1-36-0c793cca; face-0 "Flat roof 1", flat, 18 m², 1,073 kWh/m², 0% shading
```

> **Claude:** Shed is in and analysed: one flat roof face, 18 m², 1,073 kWh/m²/year, no shading. Now setting the sun and filling the roof.

```text
▸ solar_list_panel_types   → builtin-400 (Generic 400 W mono, 1.134 × 1.722 m), builtin-435, builtin-350
▸ solar_get_placement      → portrait, setback 0.3 m, tilt 0
▸ solar_face_layout { face: "face-0" }   → u −3…3 m (east–west), v −1.5…1.5 m
```

> **Claude:** Usable roof after the 0.3 m setback is 5.4 × 2.4 m: portrait fits only 4 panels, landscape fits 6 (3 × 2), so I'll go landscape, flush mounted.

```text
▸ solar_set_placement { orientation: "landscape", tiltDeg: 0 }
▸ solar_fill_face { face: "face-0", inputsKey: "v1-36-0c793cca" }   → placed 6, 2.4 kWp
▸ solar_get_yield   → 2,105 kWh a year, 877 kWh/kWp, 0% shading loss
```

> **Claude:** 6 panels, 2.4 kWp, 2,105 kWh/year. Now sweeping the sun round the shed and capturing the shadows.

```text
▸ solar_set_time { month: 6, hour: "08:00" }, solar_sun_position, sketchforge_capture_image { face: "home" }   → altitude 27.1°
▸ the same for 13:00 (61.8°), 18:00 (27.4°) and 15 December 12:00 (15.3°, sunrise 08:00, sunset 15:52)
▸ Sent the user the 4 captured views
```

| 15 Jun 08:00 | 15 Jun 13:00 |
|---|---|
| ![June 08:00](sheddemo/jun-0800-flat.png) | ![June 13:00](sheddemo/jun-1300-flat.png) |
| **15 Jun 18:00** | **15 Dec 12:00** |
| ![June 18:00](sheddemo/jun-1800-flat.png) | ![December 12:00](sheddemo/dec-1200-flat.png) |

> **Claude:**
>
> **The panels on the shed roof would make about 2,105 kWh a year.** That's 6 panels of 400 W each (2.4 kWp), or 877 kWh per kWp, with no loss from shading. I ran it all over MCP against the dev server on port 3100.
>
> **How it was built.** I used the empty "SketchForge design" tab (editor 24118), so your Simple Solar project wasn't touched. Each step below is an MCP call:
>
> 1. **Shed:** `sketchforge_create_shape` made a box 60 × 30 × 25 model units. At the 1:100 scale that is 6 m × 3 m and 2.5 m tall. I chose the height, since you didn't give one. North is the back of the model, so the 6 m side faces due south.
> 2. **Site:** London, using NASA POWER weather data.
> 3. **Roof analysis:** `solar_analyse` found one flat roof of 18 m². It gets 1,073 kWh/m² a year and the sky above it is completely open.
> 4. **Panels:** after the 0.3 m edge gap, the roof has room for an area of 5.4 × 2.4 m. Upright panels fit only 4 across that, so I turned them sideways, which fits 6 (3 × 2). `solar_fill_face` placed them flat on the roof.
> 5. **Sun round the shed:** `solar_set_time` and `sketchforge_capture_image` gave the four views above. On 15 June the sun is 27° up at 08:00 and the shadow falls west, it is 62° up at 13:00, and at 18:00 the shadow falls east. On 15 December at noon the sun is only 15° up and the shadow falls long to the north. Nothing stands near the shed, so the shed's own shadow never reaches the panels.
>
> **Monthly output (kWh)**
>
> | Jan | Feb | Mar | Apr | May | Jun | Jul | Aug | Sep | Oct | Nov | Dec |
> |---|---|---|---|---|---|---|---|---|---|---|---|
> | 49 | 84 | 165 | 242 | 299 | 311 | 306 | 253 | 190 | 112 | 57 | 39 |
>
> These figures already take off 14% for system losses and allow for panel temperature. Panels lying flat lose a fair amount in winter, which is why I'm suggesting the best-angle check: it would show how much a tilt frame would add.

*Next-step box:* "Run the best-angle sweep to see what a tilt frame would add?" with the buttons **Yes, try tilt** and **No, that's all**.

---

## 2. Trying a tilt

> **User:** Yes, try tilt

**Claude** (task list: run best-angle sweep → re-mount panels on suggested tilt frame → compare yield and report)

```text
▸ solar_best_angle { face: "face-0", season: "year" }
    → best 35° S, 1,240 kWh/m²; flat 1,073 (86.6% of best); within 3%: tilt 20–50°, azimuth 150–210°
```

> **Claude:** Best angle is 35° facing due south: 1,240 kWh/m² against 1,073 flat (+15.6%). Re-mounting the panels on 35° frames; the two rows may shade each other, which the yield will show.

```text
▸ solar_update_panels { face: "face-0", tiltDeg: 35, facing: "downslope" }
▸ solar_get_yield   → 2,212 kWh (2,481 before shading), 10.8% shading loss
```

> **Claude:** Tilting to 35° lifts the unshaded figure to 2,481 kWh, but the front row shades the back row, so 10.8% is lost and the real total is 2,212 kWh (+5%). Lower tilts shade less, so I'll sweep a few angles to find the best.

```text
▸ for each tilt in 10, 15, 20, 25, 30: solar_update_panels then solar_get_yield
    10° → 2,234   15° → 2,250   20° → 2,229   25° → 2,234   30° → 2,218
```

> **Claude:** 15° comes out best at 2,250 kWh. Setting the panels to 15° and capturing a view.

```text
▸ solar_update_panels { tiltDeg: 15 }, solar_set_time { month: 3, hour: "10:00" }, sketchforge_capture_image
▸ solar_get_yield   → 2,250 kWh, 3.9% shading loss
```

![15° frames, 15 March 10:00](sheddemo/mar-1000-tilt15.png)

> **Claude:**
>
> **A tilt helps, but only a little.** On 15° south-facing frames the 6 panels make about **2,250 kWh a year**, against 2,105 kWh lying flat. That's 6.9% more.
>
> **What the best-angle tool suggested.** `solar_best_angle` said one panel on its own would do best at 35°, facing due south. It would catch 1,240 kWh/m² a year, against 1,073 flat (16% more). Anything from 20° to 50° tilt, and from south-east to south-west, gets within 3% of that best figure.
>
> **Why 35° doesn't work here.** The roof is only 3 m deep, so the two rows of panels sit right up against each other. At 35° the front row shades the back row and 10.8% is lost, so the total is 2,212 kWh. I re-mounted the panels at several tilts with `solar_update_panels` and read the yield each time. The shading loss covers the rows shading each other:
>
> | Frame tilt | Before shading (kWh) | After shading (kWh) | Shading loss |
> |---|---|---|---|
> | 0° (flat) | 2,105 | 2,105 | 0% |
> | 10° | 2,275 | 2,234 | 1.8% |
> | **15°** | **2,342** | **2,250** | **3.9%** |
> | 20° | 2,397 | 2,229 | 7.0% |
> | 25° | 2,438 | 2,234 | 8.4% |
> | 30° | 2,466 | 2,218 | 10.1% |
> | 35° | 2,481 | 2,212 | 10.8% |
>
> Anything from 10° to 30° comes out within about 1.5% of the best, so the exact angle hardly matters. 15° also keeps the frames low, so they catch less wind.
>
> **Gaining more would mean fewer panels.** The tool can space the rows to suit the winter sun when it fills a roof, but at 35° only one row of 3 panels would fit on this roof. That would roughly halve the system size for a better output per panel, so it isn't worth it here.
>
> The shed and its panels are still open in editor 24118, which is an unsaved "SketchForge design" tab. Your Simple Solar project wasn't touched.

---

## 3. Writing it up

> **User:** Yeah, can you save the project as sheddemo.md in docs slash mcp?

**Claude** (task list: copy captures into docs/mcp/sheddemo/ → write docs/mcp/sheddemo.md)

```text
▸ Copied the 5 captures into docs/mcp/sheddemo/ and shrank them to 1400 px wide (~600 KB each)
▸ Copied the stdio client as docs/mcp/sheddemo/mcp-client.mjs
```

> **Claude:** The copied client script still has absolute paths from my machine in it; I'll make them relative to the repo.

```text
▸ Made the client's paths relative to the repo; checked it with solar_get_site
▸ Wrote docs/mcp/sheddemo.md
```

> **Claude:**
>
> I've written the shed demo up as `docs/mcp/sheddemo.md`. The shed itself isn't saved as a SketchForge project: you asked for an `.md` file, so I made a write-up rather than saving the editor tab.
>
> The write-up covers:
> - **The calls:** every MCP call in order, with its arguments, so anyone can rebuild the shed by running them again.
> - **The roof:** the analysis results, and why sideways panels fit 6 where upright ones fit only 4.
> - **The sun:** its height at each time, with the four shadow views from June and December.
> - **The yield:** 2,105 kWh a year with the panels flat, plus the month-by-month figures.
> - **The tilt check:** the best-angle result and the table of tilts. 15° gives the most, 2,250 kWh a year.
>
> The pictures and the small MCP client I used to send the calls (`mcp-client.mjs`) are in `docs/mcp/sheddemo/`. I shrank the pictures to about 600 KB each. I changed the client so it no longer contains paths from this machine, and checked that it still runs from the repo root.
>
> The shed is still in editor tab 24118. If you'd like it kept as a project too, save that tab from the app.

*Next-step box:* "Commit the shed demo docs?" with a **Commit** button.

---

## 4. Recording the session

> **User:** Can you record or save this entire session as it appears on the screen so others will know how chatting with Claude via the MC and using the MCP might progress again stick this in docs slash MCP and shed chat dot md

**Claude** wrote this file.

---

## What this session shows

- **One plain sentence was enough to start.** Claude read the repo's MCP docs, found the open editor tabs and chose the empty one so it wouldn't change the user's own projects.
- **Claude worked out what wasn't given.** It converted metres to model units from the project scale, chose a 2.5 m height, and picked sideways panels because 6 fit where only 4 fit upright. It said in the chat what it had chosen.
- **Short progress notes came between the tool calls.** Each one gave the latest figures, so the user could follow along without reading JSON.
- **The follow-up was a single button.** "Yes, try tilt" led to the best-angle sweep. Claude didn't just take the 35° the tool suggested: it tested the yield at several tilts and found that rows shading each other made 15° the better choice on this roof.
- **The results went into the repo as files** (sheddemo.md, the pictures, the client). The user later exported the project from the app, and it's in the repo as [sheddemo/shed.skf](sheddemo/shed.skf). MCP has no tool to save a project, and the editor tab had no project behind it, so this was the one step done by hand.
