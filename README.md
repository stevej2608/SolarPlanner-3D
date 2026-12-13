<div align="center">
  <table>
    <tr>
      <td width="145" align="center">
        <img src="apps/web/public/assets/sketchforge/sketchforge-logo-transparent.png" width="120" alt="SketchForge Solar Planner logo">
      </td>
      <td>
        <h1 align="right">SketchForge Solar Planner</h1>
        <h3 align="right">Sun, shade and solar panel yield for your buildings, in the browser.</h3>
        <p align="right">
          Model a house in 3D, see where the sun falls through the day and the year, find the best roof faces, place panels and get monthly kWh, all without an account or a cloud service.
        </p>
      </td>
    </tr>
  </table>

  <p>
    <a href="LICENSE"><img alt="GNU AGPLv3 license" src="https://img.shields.io/badge/license-AGPLv3-663399"></a>
    <a href="https://github.com/stevej2608/SolarPlanner-3D/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/stevej2608/SolarPlanner-3D/actions/workflows/ci.yml/badge.svg?branch=main"></a>
    <a href="https://github.com/stevej2608/SolarPlanner-3D/actions/workflows/cloudflare-deploy.yml"><img alt="Deploy to Cloudflare" src="https://github.com/stevej2608/SolarPlanner-3D/actions/workflows/cloudflare-deploy.yml/badge.svg?branch=main"></a>
    <a href="https://github.com/stevej2608/SolarPlanner-3D/stargazers"><img alt="Star SolarPlanner on GitHub" src="https://img.shields.io/github/stars/stevej2608/SolarPlanner-3D?style=flat&logo=github"></a>
    <a href="https://github.com/Formsmith746/SketchForge-3D"><img alt="Fork of SketchForge" src="https://img.shields.io/badge/fork%20of-SketchForge-6b7280?logo=github"></a>
    <img alt="Local first" src="https://img.shields.io/badge/local--first-no%20account-0ea5e9">
    <img alt="Version v1.0.9+solar.5" src="https://img.shields.io/badge/version-v1.0.9%2Bsolar.5-2563eb">
    <a href="https://solarplanner.jonesst2608.workers.dev"><img alt="Live demo" src="https://img.shields.io/badge/live-solarplanner.jonesst2608.workers.dev-f38020?logo=cloudflare&logoColor=white"></a>
  </p>

  <p><strong><a href="https://solarplanner.jonesst2608.workers.dev">Try it in your browser →</a></strong></p>
</div>

![SketchForge Solar Planner: roof heat map, placed panels, sun path and the Solar planner panel](img/screenshot-1.png)

## Why SketchForge Solar Planner

Before you buy solar panels you want to know three things: which parts of the roof get the sun, what the trees, chimneys and neighbouring buildings take away, and how many kWh a given layout will make each month.

SketchForge Solar Planner answers those questions with a 3D model of your own site. Block out the house and its surroundings, set the location and which way is north, and the planner traces the sun across every roof face for every month of the year. You then place panels where the sun is and read off the yield.

It runs in the browser, keeps projects on your own machine, and needs no login.

## Solar Features

### Site and sun
- **Your location**: latitude, longitude, time zone and the north angle are saved with the project.
- **Live sun and shadows**: a time bar with month buttons, sunrise and sunset marks and play controls moves the sun and casts real shadows across the model.
- **Sun-path chart**: the sun's track for the chosen month, with its altitude and azimuth.
- **Compass on the ground** to check the model is the right way round.
- **1:100 architectural scale** so you can model in metres.

### Roof analysis
- **Analyse roof** finds the flat faces of every shape, imported STL models included, and gives each one its tilt, direction and area.
- **Shading by ray tracing**: sun positions and sky directions are traced against the whole scene in a background worker. Trees, chimneys and other buildings all cast shade.
- **Heat map** over every roof face, for the year or a single month.
- **Monthly kWh/m² chart and table** per face, shaded against unshaded.
- **Your choices are kept**: face names and which faces to use for panels are saved, and the analysis re-runs when you open the project again.

### Panels
- **Panel library**: built-in starter types, plus your own types you can clone, rename and edit (watts, efficiency, size).
- **Place panels**: click a face to add a panel, drag to fill an area, or fill a whole face. Panels keep a set distance from the edges of the face.
- **Inclined panels** on tilt frames, 0 to 60° from the roof, leaning down, up, east or west. Fill leaves a row gap so one row doesn't shade the next on the shortest day.
- **Shading per panel**, traced from each panel's own surface and angle.

### Yield and best angle
- **Annual and monthly yield**: kWh, kWp, kWh/kWp and shading loss, with a chart and a table per roof face.
- **Best angle with shading**: tries every tilt and direction in 5° steps for the selected panels or face, for the year, winter, summer or months you pick. It shows whether the morning or afternoon sun is stronger, the best angle month by month, and what a seasonal angle would add.
- **CSV export** of the monthly figures.

## A Typical Session

1. Create a project and set the scale to **1:100 (architectural, m)**.
2. Block out the house, roof, neighbouring buildings and trees with boxes, wedges, roofs and cones, or import an STL.
3. Open the solar planner with the sun button in the toolbar's **Manage** group, then set the site's location and north angle.
4. Scrub the time bar to watch the shadows, then press **Analyse roof** to get the heat map and monthly kWh/m² for each face.
5. Choose a panel type and place panels on the best faces. Use **Best angle** to decide on tilt frames.
6. Read the yield, and export it to CSV.

The modelling tools are basic, so a more complex building is often quicker to make in a dedicated 3D design tool such as [Tinkercad](https://www.tinkercad.com) or Layerling. Export it from there as an `.stl` file and import it into the solar planner. Roof analysis finds the faces of an imported model in the same way as those of shapes drawn here.

Everything is saved in the project, including the climate data, so you can reopen it offline.

## How the Numbers Are Worked Out

- **Climate**: monthly averages from [NASA POWER](https://power.larc.nasa.gov/), fetched once for the site and then saved in the project. A clear-sky model or your own CSV can be used instead.
- **Sun position and light on a tilted surface**: the NOAA solar-position equations, a clear-sky profile scaled to each month's measured sunshine, and beam, sky and ground-reflected light on each face.
- **Losses**: panel temperature, reflection off the glass, and 14% system losses by default.
- **Checked against PVGIS**: the test suite compares results with the EU's PVGIS service for reference sites.

The figures are estimates for comparing roof faces and layouts. They are not a substitute for an installer's survey.

## Demo

![Solar planner views: site and compass, per-roof monthly yield, and placed panels with the yield summary](img/solar.png)

## Built on SketchForge

SketchForge Solar Planner is a fork of **[SketchForge](https://github.com/Formsmith746/SketchForge-3D)**, a local-first 3D design editor by the SketchForge contributors. The solar planner is added to it as a mode. All of SketchForge's modelling tools are still here, and they are what you use to build the site:

- primitive shapes (boxes, wedges, roofs, cylinders, cones and more), sketch-to-3D, and solid/hole booleans
- transform handles, snapping, grouping, alignment, and chamfer and fillet on edges
- STL and OBJ import and export, exact STEP round-trips, and `.skf` project files that open in either app
- projects kept in browser storage, plus an optional shared project library when hosted with Docker

SketchForge and SketchForge Solar Planner can be installed side by side on the same machine. For the full modelling guide, and to support the original project, see the [SketchForge repository](https://github.com/Formsmith746/SketchForge-3D).

## Getting Started

There are two common ways to run SketchForge Solar Planner. If you are not sure which one to choose, use Docker.

| Path | Best for | Difficulty |
| --- | --- | --- |
| Docker server | A home server, a shared computer, or hosting on your local network | Recommended |
| Local development | Developers who want to edit the code | Medium |

The planner is local-first in both modes. The app files may be served from a computer or server, but projects stay in each user's browser storage, and CSV, STL and OBJ exports download through the browser. The only outside request is the one-off fetch of climate data from NASA POWER for a new site, which is then saved in the project.

> **Running it next to SketchForge?** The two apps don't clash. SketchForge Solar Planner uses its own Docker project, image, volume and port (3100 rather than SketchForge's 3000), and its desktop app has its own name, settings folder and port.

### Download the Project

If you already know Git:

```bash
git clone https://github.com/stevej2608/SolarPlanner-3D.git
cd SolarPlanner-3D
```

If you do not know Git yet:

1. Open the [GitHub page for this repository](https://github.com/stevej2608/SolarPlanner-3D).
2. Press the green **Code** button, then **Download ZIP**.
3. Extract the ZIP somewhere easy to find, such as your Desktop.
4. Open a terminal in the extracted folder.

On Windows, you can open PowerShell in the folder by opening the folder, clicking the address bar, typing `powershell`, and pressing Enter.

## Desktop App (macOS, Windows, Linux)

The desktop app is built by the **Desktop Release** workflow and published on this repository's [Releases page](https://github.com/stevej2608/SolarPlanner-3D/releases). Download the [latest release](https://github.com/stevej2608/SolarPlanner-3D/releases/latest) for your system.

Releases have macOS DMG files for Intel (`x64`) and Apple Silicon (`arm64`) Macs, a Windows installer (`SolarPlanner-Setup-<version>-x64.exe`) and a Linux AppImage. On a Mac, choose the file that matches your Mac, then:

1. Open the downloaded DMG file.
2. Drag `SolarPlanner.app` to the `Applications` folder.
3. Eject the DMG file.
4. Control-click `SolarPlanner.app` in `Applications`.
5. Select **Open**, then select **Open** again.

Unsigned releases have `-unsigned` in the file name. macOS shows a Gatekeeper warning for these releases. If macOS does not show the **Open** option, run this command in Terminal:

```bash
xattr -dr com.apple.quarantine /Applications/SolarPlanner.app
open /Applications/SolarPlanner.app
```

Do not open the app from Safari's Downloads folder or directly from the mounted DMG. Copy it to `Applications` first.

### macOS Virtual Machines

Some macOS virtual machines do not provide hardware WebGL. Launch the app with software WebGL in that case:

```bash
/Applications/SolarPlanner.app/Contents/MacOS/SolarPlanner \
  --use-angle=swiftshader \
  --enable-unsafe-swiftshader
```

## Docker Server (Recommended)

Docker is the easiest way to run SketchForge Solar Planner on a home server or a shared computer. It packages the build tools, Next.js server, health check, persistent shared-project storage, and restart behaviour together.

### What You Need

- Docker Desktop on Windows or macOS, or Docker Engine on Linux
- Docker Compose, which is included with modern Docker Desktop
- This repository downloaded on the server computer (see [Download the Project](#download-the-project))

If `docker` is not recognized, install Docker Desktop and open it once before running the commands.

### Start SketchForge Solar Planner

#### Compose (build the image locally)

From the project folder, run:

```bash
docker compose -f deploy/docker/compose.yaml up --build -d
```

The first start can take a few minutes because Docker builds the app. This creates the Compose project `solarplanner`, with an image called `solarplanner:local`.

#### Compose (prebuilt image)

The **Build and Push Docker Images** workflow publishes `ghcr.io/stevej2608/solarplanner-3d:latest` when it runs on `main`. It hasn't been published yet, so use the local build above until it is. Once it exists, run this from the project folder, or with a downloaded copy of `deploy/docker/compose-ghcr.yaml`:

```bash
docker compose -f deploy/docker/compose-ghcr.yaml up -d
```

#### Standalone (prebuilt image)

```bash
docker run -d --name solarplanner --restart unless-stopped \
  -p 3100:3000 \
  -e SKETCHFORGE_SHARED_PROJECTS_DIR=/data/projects \
  -v solarplanner-shared-projects:/data/projects \
  ghcr.io/stevej2608/solarplanner-3d:latest
```

After starting it, open this on the same computer:

```text
http://127.0.0.1:3100/
```

If that works, the planner is running.

Inside the container the app listens on port `3000`. Compose publishes it on host port `3100` so it doesn't collide with SketchForge on `3000`. The container also accepts connections on port `80` for older UnRAID templates and forwards them to the app; new configurations should map container port `3000`.

> The environment variables keep their SketchForge names (`SKETCHFORGE_PORT`, `SKETCHFORGE_SHARED_PROJECTS_DIR`, and so on). Each container reads only its own, so they don't clash with a SketchForge install on the same machine.

### Shared Docker Projects

Docker deployments include a shared `.skf` project library. Private projects still autosave in each user's browser. The **Shared** dashboard section lists files stored in `/data/projects`, and **Export → SKF → Save to shared** writes the current project there. Revision-matched PNG previews are stored beside the library in `/data/projects/.thumbnails` and appear on shared project cards. Solar settings, panel types, placed panels and the saved climate are all part of the `.skf` file.

Compose uses the persistent `solarplanner-shared-projects` volume by default (Docker lists it as `solarplanner_solarplanner-shared-projects`). To use a directory on the Docker host instead, set `SKETCHFORGE_SHARED_PROJECTS_VOLUME` before starting Compose:

Windows PowerShell:

```powershell
$env:SKETCHFORGE_SHARED_PROJECTS_VOLUME = "C:/SolarPlanner/shared-projects"
docker compose -f deploy/docker/compose.yaml up --build -d
```

Linux or macOS:

```bash
SKETCHFORGE_SHARED_PROJECTS_VOLUME=/srv/solarplanner-projects docker compose -f deploy/docker/compose.yaml up --build -d
```

Opening a shared file creates a private local working copy. Saving back checks the server revision first; if another user has changed the file, the app refuses to overwrite it and asks the user to reload or save with another name. This is shared file storage, not simultaneous live editing.

### Let Other Computers Join

Other computers on the same Wi-Fi or LAN need the server computer's local IP address.

On Windows PowerShell, run:

```powershell
ipconfig
```

On Linux or macOS, run `ip addr` or `ifconfig`.

Look for the IPv4 address, for example:

```text
192.168.1.25
```

Then other computers can open:

```text
http://192.168.1.25:3100/
```

Use your own IP address, not the example one.

### Use a Different Port

If port `3100` is already being used, choose another port such as `8080`.

Windows PowerShell:

```powershell
$env:SKETCHFORGE_PORT = "8080"
docker compose -f deploy/docker/compose.yaml up --build -d
```

Linux or macOS:

```bash
SKETCHFORGE_PORT=8080 docker compose -f deploy/docker/compose.yaml up --build -d
```

Then open:

```text
http://127.0.0.1:8080/
```

### Run on a Remote Docker Host

You can build and run on another machine over SSH with a Docker context:

```bash
docker context create myserver --docker "host=ssh://user@myserver"
docker --context myserver compose -f deploy/docker/compose.yaml up --build -d
```

Then open `http://myserver:3100/`.

### Stop SketchForge Solar Planner

```bash
docker compose -f deploy/docker/compose.yaml down
```

### Update SketchForge Solar Planner Later

The home dashboard's **Settings** panel checks the version in this repository and shows an update prompt when a newer one is available. It never installs an update automatically. Choosing **Not now** dismisses only that version, so a later release will be offered again.

If you used Git, update the existing checkout in place. You do not need to remove or download the repository again:

```bash
git pull
docker compose -f deploy/docker/compose.yaml up --build -d
```

If you use the prebuilt GHCR Compose file:

```bash
docker compose -f deploy/docker/compose-ghcr.yaml pull solarplanner
docker compose -f deploy/docker/compose-ghcr.yaml up -d --no-deps solarplanner
```

If you downloaded the ZIP, download the newest ZIP, extract it, and run:

```bash
docker compose -f deploy/docker/compose.yaml up --build -d
```

Application updates do not clear private projects stored in the browser. Docker shared projects remain in the existing `solarplanner-shared-projects` volume or the host directory configured with `SKETCHFORGE_SHARED_PROJECTS_VOLUME`. Never add `--volumes` or `-v` to an update command.

For an administrator-managed one-click installation, configure all of the following server variables:

- `SKETCHFORGE_UPDATE_TRIGGER_URL`: an internal HTTPS endpoint that pulls and recreates only the application container, keeping its existing project volume.
- `SKETCHFORGE_UPDATE_ADMIN_KEY`: the key the administrator must enter in the confirmation dialog.
- `SKETCHFORGE_UPDATE_TRIGGER_TOKEN` (optional): a bearer token the app sends only to the internal update service.

Without an administrator-managed trigger, the confirmation opens these update instructions instead of giving the web container access to the Docker socket.

### Moving from an Older Install

Builds before the rename ran as the Compose project `docker`, with the volume `docker_sketchforge-shared-projects`. To move the shared projects across, stop the old container, copy the volume, then start the new one:

```bash
docker compose -p docker -f deploy/docker/compose.yaml down
docker volume create solarplanner_solarplanner-shared-projects
docker run --rm -v docker_sketchforge-shared-projects:/from -v solarplanner_solarplanner-shared-projects:/to alpine cp -a /from/. /to/
docker compose -f deploy/docker/compose.yaml up --build -d
```

Delete the old volume only after the projects show up in the new install.

### Docker Troubleshooting

- **`docker` is not recognized**: install Docker Desktop, open it, and try again.
- **Docker says the daemon is not running**: Docker Desktop is closed or still starting.
- **Port already in use**: use another port, for example `8080`. If you are moving from an older install, stop its container first (see above).
- **Other computers cannot connect**: check that they are on the same network and that the server firewall allows the chosen port.
- **The page opens but old files appear**: stop and rebuild with `docker compose -f deploy/docker/compose.yaml down`, then `docker compose -f deploy/docker/compose.yaml up --build -d`.

If you already have Node.js installed, the repository also includes shortcuts:

```bash
npm run docker:up
npm run docker:down
```

## Local Development

Use this path if you want to edit the code.

### What You Need

- Node.js 20 or newer
- npm, included with Node.js

Check your versions:

```bash
node -v
npm -v
```

If those commands do not work, install Node.js from the official Node.js website and reopen your terminal.

### Install and Run

From the project folder (see [Download the Project](#download-the-project)):

```bash
npm install
npm run dev
```

Open:

```text
http://127.0.0.1:3100/
```

The development server uses port `3100`, like the Docker install, so it doesn't collide with a SketchForge checkout running on `3000`. Leave the terminal open while you use the app. To stop the development server, press `Ctrl+C` in the terminal.

### Useful Developer Commands

Run TypeScript checks:

```bash
npm run typecheck
```

Run the unit tests, including the solar engine tests that compare against PVGIS reference data:

```bash
npm run test
```

Run the end-to-end and performance tests:

```bash
npm run test:e2e
npm run perf
```

Start the local MCP bridge for editor automation (see [MCP Server](#mcp-server)):

```bash
npm run mcp:sketchforge
```

Create a production build:

```bash
npm run build
```

Build a static export:

```bash
npm run export
```

Run the desktop app in development, or build installers:

```bash
npm run desktop:dev
npm run desktop:dist
```

### Where the Solar Code Lives

- `apps/web/src/lib/solar/`: the solar engine, written as pure, unit-tested TypeScript. It covers sun position, irradiance, climate, yield, roof faces, shading, panels and best angle.
- `apps/web/src/components/solar/`: the solar planner UI.
- `tests/unit/solar*.test.ts`: the engine's tests. Test models and PVGIS and NASA POWER reference data are in `tests/fixtures/solar/`.
- `claude/solar-plan.md`: the plan, phase by phase. `claude/phase*-summary.md` describes how each finished phase works.

The SketchForge editor files are changed only at small hook points marked `// SOLAR:`. This keeps merges from upstream simple.

## Contributing

Contributions are welcome. Good places to help:

- solar accuracy: comparisons with PVGIS, installer quotes or real generation data
- site objects such as trees, fences and chimneys
- inverters and strings, and seasonal trees (see the plan's later phases)
- UI polish, screenshots and short videos
- accessibility and performance improvements

For fixes to the modelling tools themselves (shapes, booleans, STL and STEP, the editor), consider contributing to [SketchForge](https://github.com/Formsmith746/SketchForge-3D) so that both projects benefit.

Read [.github/CONTRIBUTING.md](.github/CONTRIBUTING.md) before opening a pull request.

## Security

Please do not open public issues for security-sensitive reports. Read [.github/SECURITY.md](.github/SECURITY.md) for the reporting process.

## License

Copyright © 2026 SketchForge contributors and SketchForge Solar Planner contributors.

SketchForge Solar Planner is a modified version of SketchForge. Like SketchForge, it is licensed under the **GNU Affero General Public License v3.0 only** (`AGPL-3.0-only`). If you modify it and let users interact with the modified version over a network, you must offer those users the corresponding source code under the same license. See [LICENSE](LICENSE).

The application exposes a **Source** link in the dashboard, which points to this repository by default. Operators distributing or hosting a modified build should set `NEXT_PUBLIC_SOURCE_CODE_URL` at build time to the public URL containing that build's complete corresponding source code.

## MCP Server

The app includes SketchForge's local MCP server for AI clients that support MCP tools. It lets an agent inspect and control a live local editor tab: list open editors, read the scene, create, update and select objects, group, cut and separate parts, list CAD edge ids, apply chamfer or fillet, inspect errors, and capture viewport images.

It also has 28 `solar_*` tools for the solar planner: site and north angle, sun position, climate, roof shading analysis, panel types, placing and re-mounting panels, yield, CSV export and the best panel angle. They use metres, compass bearings and kWh. See [`docs/mcp/solar-tools.md`](docs/mcp/solar-tools.md).

This is for local development only. The MCP route is disabled in production builds and in Docker or static hosting.

### Start the App for MCP

From the project folder:

```bash
npm install
npm run dev
```

Open an editor tab:

```text
http://127.0.0.1:3100/?editor=1
```

The AI client starts the MCP server with:

```bash
node scripts/sketchforge-mcp-server.mjs
```

The server connects to `http://127.0.0.1:3100` by default. Set `SKETCHFORGE_URL` to use another address. Its tools keep their SketchForge names (`sketchforge_list_editors` and so on). If you also run SketchForge's own MCP server, register the two under different names in your client, as the example configs below do.

### Codex

The Codex skill is included at:

```text
docs/skills/sketchforge-mcp-skill
```

Install it into your Codex skills folder.

Windows PowerShell:

```powershell
New-Item -ItemType Directory -Force "$env:USERPROFILE\.codex\skills" | Out-Null
Copy-Item -Recurse -Force "docs\skills\sketchforge-mcp-skill" "$env:USERPROFILE\.codex\skills\sketchforge-mcp-skill"
```

macOS or Linux:

```bash
mkdir -p ~/.codex/skills
cp -R docs/skills/sketchforge-mcp-skill ~/.codex/skills/
```

Then add an MCP server entry to your Codex config. Use [`docs/mcp/codex-config.example.toml`](docs/mcp/codex-config.example.toml) as the template and replace the script path with the absolute path on your machine. Restart Codex after changing the config.

Once installed, ask Codex:

```text
Use $sketchforge-mcp-skill to list my open editors and inspect the current scene.
```

### Claude

Claude does not use Codex `SKILL.md` files, but it can use the same MCP server. Add the server to Claude Desktop's MCP config using [`docs/mcp/claude-desktop-config.example.json`](docs/mcp/claude-desktop-config.example.json) as the template, replacing the script path with the absolute path on your machine.

After restarting Claude Desktop, ask:

```text
Use the solarplanner MCP tools to list open editors, inspect the scene, and modify the selected object.
```

or, for the solar planner:

```text
Use the solarplanner MCP tools to analyse the roof in my open project, fill the best south-facing face with panels, and tell me the yearly yield.
```

The main tool names are `sketchforge_list_editors`, `sketchforge_read_scene`, `sketchforge_list_objects`, `sketchforge_create_shape`, `sketchforge_update_object`, `sketchforge_list_edges`, `sketchforge_apply_edge_treatment`, and `sketchforge_capture_image`. The solar tools start with `solar_open`, `solar_analyse`, `solar_fill_face`, `solar_get_yield` and `solar_best_angle`.
