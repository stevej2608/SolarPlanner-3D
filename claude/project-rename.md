# Project rename: SketchForge → SolarPlanner (side-by-side hosting)

Date 2026-12-12, branch `stj-dev`. The goal is for SolarPlanner and upstream SketchForge to install and run on the same machine without clashing, while changing as little common SketchForge code as possible. The changes rename what the build produces and what the system shares: the Docker project, image, volume and port; the desktop app id, name, port and update feed; and the update and source URLs. Code identifiers, env-var names, UI text and the `.skf` file format stay as they are.

## Findings

### Clashes on one machine (all fixed)

| Area | Before | Problem |
|---|---|---|
| Compose project name | none set, so it took the folder name `docker` | Both repos have `deploy/docker/compose.yaml`, so both were project `docker`. `compose up` in one repo replaced the other's container. |
| Compose service | `sketchforge` | Same container name (`docker-sketchforge-1`) |
| Image tag | `sketchforge:local` | Building one app overwrote the other's image |
| Volume | `sketchforge-shared-projects` | Both apps shared one projects folder |
| Host port default | `3000` | Both apps bound to the same port |
| GHCR image | `ghcr.io/formsmith746/sketchforge-3d` | `compose-ghcr.yaml` pulled upstream SketchForge |
| Electron `appId` / `productName` | `com.sketchforge.desktop` / `SketchForge` | Same install folder and same settings folder. The single-instance lock lives in the settings folder, so the second app quit at launch. |
| Windows AppUserModelId | `com.sketchforge.desktop` | Both apps grouped under one taskbar entry |
| Desktop web-server port | `62158` | Port clash. It is also the page origin, so both apps would have shared localStorage and IndexedDB. |
| electron-builder `publish` | `Formsmith746/SketchForge-3D` | Auto-update would replace SolarPlanner with SketchForge |
| `package.json` `name` / `desktopName` | `sketchforge` | Used as the app name in `desktop:dev` and for the Linux `.desktop` file |
| Update manifest and git-fetch repo | upstream `package.json` and repo | The in-app updater compared against SketchForge and fetched SketchForge's code |

### Clashes only when both apps share one origin (not changed)

Browser storage is kept per origin (scheme, host and port), so these only collide if both apps are served from the same host and port, for example path-routed behind one reverse proxy:

- IndexedDB `sketchForge.projectShapes` (`apps/web/src/app/page.tsx:109`)
- localStorage `sketchForge.*` (projects, clipboard, theme, download mode and folder, workspace defaults, update dismissal, tutorial)
- localStorage `sketchforge:key-tag-tutorial-step`, `sketchforge:nameplate-tutorial-step`
- localStorage `sketchforge.solar.*` (solar-only)

These were left alone because the apps run on different ports. Desktop: 62158 vs 62168. Docker: 3000 vs 3100.

### Left as is on purpose

- **The `.skf` format:** the extension, `SKF_MEDIA_TYPE = application/vnd.sketchforge.project+zip`, and the clipboard tag `SKETCHFORGE3D/1`. Keeping them lets each app open the other's projects and paste between them.
- **Env-var names `SKETCHFORGE_*`:** each process reads its own, so they don't clash, and renaming them would touch common code. Set different values per deployment instead.
- **Internal identifiers:** `SketchForgeEditor.tsx`, the `/api/sketchforge-mcp` route, IPC channels `sketchforge:*`, `window.sketchforgeDesktop`, and the `sketchforge_*` MCP tool names.
- **UI text:** the `<title>`, and the tray, menu and dialog text in `apps/desktop/main.cjs` (still "SketchForge"). See "For later".
- **The icon path** `assets/sketchforge/sketchforge-logo.png`.
- **`author: SketchForge contributors`** in `package.json`, kept for AGPL attribution.

## Changes made

| File | Change |
|---|---|
| `deploy/docker/compose.yaml` | Added `name: solarplanner`. Service `solarplanner`, image `solarplanner:local`, port default `3100`, volume `solarplanner-shared-projects` |
| `deploy/docker/compose-ghcr.yaml` | Same, plus image `ghcr.io/stevej2608/solarplanner-3d:latest` |
| `package.json` | `name`/`desktopName` → `solarplanner`. `homepage` → this repo. `description` notes the fork. `docker:build`/`docker:run` use `solarplanner:local`, port 3100 and the new volume |
| `package-lock.json` | Root `name` → `solarplanner` (2 places) |
| `apps/desktop/electron-builder.yml` | `appId: com.solarplanner.desktop`, `productName: SolarPlanner`, publish → `stevej2608/SolarPlanner-3D`. Installers are now named `SolarPlanner-*`. |
| `apps/desktop/main.cjs` | Default desktop port `62158` → `62168`. `setAppUserModelId("com.solarplanner.desktop")` |
| `apps/web/src/app/api/app-update/route.ts` | Update manifest and git-fetch URL → `stevej2608/SolarPlanner-3D` |
| `apps/web/src/lib/appUpdates.ts` | Update guide URL → this repo |
| `apps/web/src/app/page.tsx` | Default "source code" link → this repo |
| `.github/actions/build-{linux,mac,win32}/action.yml`, `.github/workflows/desktop-release.yml` | Artifact names `SketchForge-*` → `SolarPlanner-*` (must match `productName`), notary key file name, release title and notes |
| `.github/workflows/docker.yml` | GHA cache scope `solarplanner-docker` |
| `scripts/sketchforge-mcp-server.mjs` | Default URL `127.0.0.1:3100`; MCP `serverInfo.name` `solarplanner-mcp` |
| `.claude/launch.json` | Dev server on port 3100, to match the MCP default |

What it means on disk:

- Docker now uses project `solarplanner`, container `solarplanner-solarplanner-1`, volume `solarplanner_solarplanner-shared-projects`, and host port 3100.
- The desktop app installs as "SolarPlanner" with settings in `~/Library/Application Support/SolarPlanner` (`%APPDATA%\SolarPlanner` on Windows, `~/.config/SolarPlanner` on Linux). In `desktop:dev` the folder is `solarplanner`.

## Moving an existing deployment over (debian-server)

The running container was started under the old project `docker`. Its projects are in the volume `docker_sketchforge-shared-projects`, and it still holds port 3100. Before the first `up` with the new compose file:

```bash
docker --context debian compose -p docker -f deploy/docker/compose.yaml down
docker --context debian volume create solarplanner_solarplanner-shared-projects
docker --context debian run --rm -v docker_sketchforge-shared-projects:/from -v solarplanner_solarplanner-shared-projects:/to alpine cp -a /from/. /to/
docker --context debian compose -f deploy/docker/compose.yaml up --build -d
```

Only remove the old volume once the projects show up in the new deployment. `SKETCHFORGE_PORT=3100` in `README-STJ.md` is now the default, but it still works.

Desktop users: SolarPlanner installs as a new app with an empty settings folder. Projects saved in the old "SketchForge"-named install stay there. Export them as `.skf` and import them.

## Checked

- `npm run typecheck`: clean. `npm test`: 66 files, 512 tests passed.
- `docker compose config` on both compose files shows project `solarplanner`, service `solarplanner`, port 3100 and the new volume and image.
- All changed YAML parses. `main.cjs` and the MCP script pass `node --check`. Both JSON files parse.
- **Not checked:**
  - No desktop installer build was run (`desktop:dist`).
  - No real `compose up` was run.
  - The app was not opened in a browser.
  - The GHCR image `stevej2608/solarplanner-3d` exists only once `docker.yml` has run on this repo.

## For later

- **The update checker reads `main`.** It reads `package.json` on `main`, and `git fetch` pulls `main`. In this repo `main` still mirrors upstream (1.0.9), and the solar work is on `stj-dev`. Either release from `main` or change both places to `stj-dev`.
- **The tray and dialog text in `apps/desktop/main.cjs` still says "SketchForge".** With both apps running there are two "SketchForge" tray icons. The smallest fix is to build those strings from `app.getName()`.
- **The `<title>` in `apps/web/src/app/layout.tsx`** is still "SketchForge 3D editor".
- **MCP tool names `sketchforge_*` are unchanged.** If both MCP servers are registered in one client, give them different client-side server names.
- **`.github/workflows/sanity-content-deploy.yml`** is upstream's website deploy. It is harmless, but it can be deleted from the fork.
