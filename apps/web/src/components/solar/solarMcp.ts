"use client";

// The solar MCP bridge inside the editor. `SketchForgeEditor` forwards every `solar_*` MCP
// action to `executeSolarMcpCommand` (one `// SOLAR:` hook). Site and sun reads run with
// solar mode closed; everything that needs the analysis, climate or yield goes to the
// handler `SolarMode` registers while it is open (`solarModeMcpHandler`).
//
// The editor runs MCP commands one at a time, so MCP solar jobs never overlap; an analysis
// the user started in the sidebar is waited for, not restarted.

import { useCallback, useEffect, useRef } from "react";
import type { MonthlyClimate } from "@/lib/solar/climate";
import {
  SolarMcpError,
  checkInputsKey,
  climateView,
  bestAngleView,
  faceMonthlyView,
  faceView,
  findFaceIndex,
  mcpBooleanArg,
  mcpChosenMonths,
  mcpHourArg,
  mcpMonthArg,
  mcpNumberArg,
  mcpStringArg,
  parseSitePatch,
  siteView,
  sunPositionView,
  yieldView,
} from "@/lib/solar/mcpTools";
import { climateMatchesSite } from "@/lib/solar/climate";
import { arrayYieldCsv, type ArrayYield } from "@/lib/solar/panelYield";
import type { PanelType } from "@/lib/solar/panelTypes";
import { DEFAULT_SOLAR_SITE, metresPerModelUnit, patchSolarSite, type SolarSite } from "@/lib/solar/site";
import { renameSurface, surfaceIrradiationCsv, type SolarSurface } from "@/lib/solar/surfaces";
import { lengthDisplayUnit } from "@/lib/measurementUnits";
import type { WorkplaneShape, WorkplaneWorkspaceSettings } from "@/types/sketchforge";
import type { AnalysedFace } from "@/lib/solar/panelYield";
import type { PanelRect } from "@/lib/solar/panelLayout";
import type { MountSpec, PanelPlacementSettings, RemountContext } from "@/lib/solar/panelMount";
import { PANEL_ACTIONS } from "./solarMcpPanels";
import type { BestAngleTarget, SolarBestAngleState } from "./useSolarBestAngle";
import { angleReport, mountOptions } from "@/lib/solar/bestAngle";
import { yearSkySamples } from "@/lib/solar/climate";
import { PANEL_MOUNT_LIMITS } from "@/lib/solar/panelMount";
import type { SolarShadingState } from "./useSolarShading";

export type SolarMcpParams = Record<string, unknown>;
export type SolarMcpHandler = (action: string, params: SolarMcpParams) => Promise<unknown>;

/** What the editor lends the bridge. Read fresh on every call. */
export type SolarMcpEditorContext = {
  workspace: WorkplaneWorkspaceSettings;
  solarOpen: boolean;
  /** Opens or closes solar mode for the current project. */
  setSolarOpen: (open: boolean) => void;
  /** Saves a new site into the project's workspace settings. */
  saveSite: (site: SolarSite) => void;
  /** The handler SolarMode registered, or null while it is closed. */
  handler: () => SolarMcpHandler | null;
};

const OPEN_TIMEOUT_MS = 10_000;
/** The MCP server waits 150 s for `solar_analyse`; give up a little before it does. */
const ANALYSIS_TIMEOUT_MS = 140_000;
const CLIMATE_TIMEOUT_MS = 25_000;
/** The MCP server waits 150 s for `solar_best_angle` too. */
const BEST_ANGLE_TIMEOUT_MS = 140_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function closedError(action: string) {
  return new SolarMcpError(`${action} needs solar mode: call solar_open first.`);
}

function scaleOf(workspace: WorkplaneWorkspaceSettings) {
  return { scale: workspace.scale, metresPerModelUnit: metresPerModelUnit(lengthDisplayUnit(workspace)) };
}

async function waitForHandler(context: () => SolarMcpEditorContext) {
  const deadline = Date.now() + OPEN_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const handler = context().handler();
    if (handler) return handler;
    await sleep(50);
  }
  throw new SolarMcpError("Solar mode did not open (it stays hidden while a sketch is being edited).");
}

/** Runs one `solar_*` action. `context` is called again after every wait, so it sees the latest editor state. */
export async function executeSolarMcpCommand(action: string, params: SolarMcpParams, context: () => SolarMcpEditorContext): Promise<unknown> {
  const editor = context();
  const site = editor.workspace.site ?? DEFAULT_SOLAR_SITE;
  const handler = editor.solarOpen ? editor.handler() : null;

  switch (action) {
    case "solar_get_site":
      return siteView(site, scaleOf(editor.workspace), editor.solarOpen);

    case "solar_set_site": {
      const next = patchSolarSite(site, parseSitePatch(params));
      editor.saveSite(next);
      return {
        ...siteView(next, scaleOf(editor.workspace), editor.solarOpen),
        note:
          next.latitude !== site.latitude || next.longitude !== site.longitude || next.northAngleDeg !== site.northAngleDeg
            ? "Site saved. Climate and analysis depend on it: run solar_analyse again for new figures."
            : "Site saved.",
      };
    }

    case "solar_open": {
      if (!editor.solarOpen) editor.setSolarOpen(true);
      const opened = handler ?? (await waitForHandler(context));
      return opened("solar_status", {});
    }

    case "solar_close":
      if (editor.solarOpen) editor.setSolarOpen(false);
      return { solarModeOpen: false, note: "Solar mode closed. The climate, analysis record and placement settings stay saved in the project." };

    case "solar_sun_position":
      if (handler) return handler(action, params);
      return sunPositionFromParams(site, params, null);

    case "solar_get_climate":
      if (handler) return handler(action, params);
      {
        const saved = editor.workspace.solarClimate;
        const usable = saved && climateMatchesSite(saved, site.latitude, site.longitude) ? saved : null;
        return climateView(usable, usable ? "Saved in the project (solar mode is closed)." : "No climate saved for this site: call solar_open or solar_load_climate.");
      }

    default:
      if (!action.startsWith("solar_")) throw new SolarMcpError(`Unknown solar action ${action}`);
      if (!handler) throw closedError(action);
      return handler(action, params);
  }
}

function sunPositionFromParams(site: SolarSite, params: SolarMcpParams, now: { month: number; hour: number } | null) {
  const month = mcpMonthArg(params) ?? now?.month;
  const hour = mcpHourArg(params) ?? now?.hour;
  if (month === undefined || hour === undefined) throw new SolarMcpError("Give month (1–12) and hour (local clock, 0–24 or \"HH:MM\"), or open solar mode to use its time.");
  const year = mcpNumberArg(params, "year", { min: 1900, max: 2200 }) ?? new Date().getFullYear();
  return sunPositionView(site, Math.round(year), month, hour);
}

// ---------------------------------------------------------------- SolarMode's side

/** The live SolarMode state and actions the handler works with. Rebuilt on every render. */
export type SolarModeMcpApi = {
  site: SolarSite;
  scale: { scale: string; metresPerModelUnit: number };
  year: number;
  month: number;
  hour: number;
  setTime: (month: number, hour: number) => void;
  climate: MonthlyClimate | null;
  climateNote: string | null;
  /** Loads the site's climate if it isn't yet. */
  loadClimate: () => Promise<{ climate: MonthlyClimate; note: string | null }>;
  /** Fetches the climate again (dropping the session cache), or uses CSV text; saves it in the project. */
  replaceClimate: (csv?: string) => Promise<{ climate: MonthlyClimate; note: string | null }>;
  shading: SolarShadingState;
  /** Starts an analysis (or reuses this tab's result for the same inputs). */
  analyse: () => Promise<void>;
  /** Fingerprint of the analysis being run or last started (read live, not per render). */
  runKey: () => string | null;
  /** Fingerprint and time of the analysis the face list comes from. */
  surfacesKey: string | null;
  analysedAt: string | null;
  stale: boolean;
  restoreNote: string | null;
  surfaces: SolarSurface[];
  setSurfaces: (surfaces: SolarSurface[]) => void;
  panelCountByFace: number[];
  totalPanels: number;
  // Panels (session 10b)
  setPanelTypes: (library: PanelType[]) => void;
  /** Placed panel shapes, hidden ones included. */
  panelShapes: WorkplaneShape[];
  /** Analysed faces (outlines) and the layout spec for the next panel on each, by face index. */
  faces: AnalysedFace[];
  faceSpecs: MountSpec[];
  /** Panels over each face: ids and footprints in the face plane (model units). */
  panelsByFace: { id: string; rect: PanelRect }[][];
  placement: PanelPlacementSettings;
  placeType: PanelType;
  updatePlacement: (patch: Partial<PanelPlacementSettings>) => void;
  /** One undoable shape edit. */
  editShapes: (edit: (shapes: WorkplaneShape[]) => WorkplaneShape[], message: string) => void;
  removePanels: (ids: string[]) => void;
  retypePanels: (items: { id: string; panelTypeId: string }[]) => void;
  newPanelId: () => string;
  remountContext: RemountContext;
  // Best angle (session 10c)
  /** The best-angle target for some panels, or else a face (by index); null if there's nothing to aim at. */
  angleTargetFor: (choice: { panelIds?: ReadonlySet<string>; faceIndex?: number }) => BestAngleTarget | null;
  runBestAngle: (target: BestAngleTarget) => Promise<void>;
  bestAngle: SolarBestAngleState;
  yieldResult: ArrayYield | null;
  faceNames: string[];
  panelTypes: PanelType[];
};

export type RenderWaiter = (ready: () => boolean, timeoutMs: number, what: string) => Promise<void>;

/**
 * Lets async code wait for a later render to show some state: `ready` is checked after
 * every render of the component that owns the hook (and once straight away).
 */
export function useRenderWaiter(): RenderWaiter {
  const waiters = useRef(new Set<() => void>());
  useEffect(() => {
    for (const check of [...waiters.current]) check();
  });
  return useCallback((ready, timeoutMs, what) => {
    if (ready()) return Promise.resolve();
    return new Promise<void>((resolve, reject) => {
      const set = waiters.current;
      const timer = setTimeout(() => {
        set.delete(check);
        reject(new SolarMcpError(`Timed out after ${Math.round(timeoutMs / 1000)} s waiting for ${what}.`));
      }, timeoutMs);
      function check() {
        let done = false;
        try {
          done = ready();
        } catch (error) {
          set.delete(check);
          clearTimeout(timer);
          reject(error);
          return;
        }
        if (!done) return;
        set.delete(check);
        clearTimeout(timer);
        resolve();
      }
      set.add(check);
    });
  }, []);
}

function statusView(api: SolarModeMcpApi) {
  const { shading } = api;
  return {
    solarModeOpen: true,
    site: api.site,
    scale: api.scale.scale,
    metresPerModelUnit: api.scale.metresPerModelUnit,
    time: { month: api.month + 1, hour: Math.round(api.hour * 1000) / 1000 },
    climate: api.climate ? { source: api.climate.source, note: api.climateNote } : { source: null, note: "loading" },
    analysis: {
      status: shading.status,
      ...(shading.status === "running" ? { progress: Math.round(shading.progress * 100) / 100, label: shading.label } : {}),
      ...(shading.status === "error" ? { error: shading.message } : {}),
      faceCount: api.surfaces.length,
      inputsKey: api.surfacesKey,
      analysedAt: api.analysedAt,
      stale: api.stale,
      note: api.restoreNote,
    },
    panelCount: api.totalPanels,
  };
}

function faceListView(api: SolarModeMcpApi) {
  if (api.surfaces.length === 0) {
    throw new SolarMcpError(
      api.shading.status === "running" ? "The analysis is still running: call solar_analyse to wait for it." : "No roof faces yet: call solar_analyse.",
    );
  }
  return {
    inputsKey: api.surfacesKey,
    analysedAt: api.analysedAt,
    stale: api.stale,
    ...(api.stale ? { staleNote: "The building, site or scale changed since this analysis: run solar_analyse for current figures." } : {}),
    climateSource: api.climate?.source ?? null,
    units: { area: "m²", irradiation: "kWh/m² per year on the face", azimuth: "degrees clockwise from true north" },
    faces: api.surfaces.map((surface, index) => faceView(surface, index, api.panelCountByFace[index] ?? 0)),
  };
}

/** The `solar_*` handler SolarMode registers. `get` returns the latest render's API. */
export function solarModeMcpHandler(get: () => SolarModeMcpApi, waitFor: RenderWaiter): SolarMcpHandler {
  const facesOf = async (params: SolarMcpParams) => {
    const api = get();
    checkInputsKey(params.inputsKey, api.surfacesKey);
    if (api.surfaces.length === 0) throw new SolarMcpError("No roof faces yet: call solar_analyse.");
    return api;
  };

  const waitForClimate = async () => {
    await get().loadClimate();
    await waitFor(() => get().climate !== null, CLIMATE_TIMEOUT_MS, "the climate data");
    return get();
  };

  return async (action, params) => {
    switch (action) {
      case "solar_status":
        return statusView(get());

      case "solar_set_time": {
        const api = get();
        const month = mcpMonthArg(params) ?? api.month;
        const hour = mcpHourArg(params) ?? api.hour;
        api.setTime(month, hour);
        return { ...sunPositionView(api.site, api.year, month, hour), note: "The viewport's sun and shadows now show this time." };
      }

      case "solar_sun_position": {
        const api = get();
        return sunPositionFromParams(api.site, params, { month: api.month, hour: api.hour });
      }

      case "solar_get_climate": {
        const api = await waitForClimate();
        return climateView(api.climate, api.climateNote);
      }

      case "solar_load_climate": {
        const csv = mcpStringArg(params, "csv");
        const { climate, note } = await get().replaceClimate(csv?.trim() ? csv : undefined);
        await waitFor(() => get().climate === climate, CLIMATE_TIMEOUT_MS, "the new climate");
        return {
          ...climateView(climate, note),
          next: get().surfaces.length ? "The face figures still use the old climate: run solar_analyse again." : undefined,
        };
      }

      case "solar_analyse": {
        // Wait out a run the sidebar (or reopening) started, then run or reuse.
        await waitFor(() => get().shading.status !== "running", ANALYSIS_TIMEOUT_MS, "the analysis already running");
        const before = get().shading;
        await get().analyse();
        await waitFor(
          () => {
            const api = get();
            // Until a render shows the new run, the state is the previous run's.
            if (api.shading === before) return false;
            if (api.shading.status === "error") throw new SolarMcpError(api.shading.message);
            const key = api.runKey();
            return api.shading.status === "done" && key !== null && api.surfacesKey === key;
          },
          ANALYSIS_TIMEOUT_MS,
          "the shading analysis",
        );
        return { ...faceListView(get()), note: get().restoreNote ?? undefined };
      }

      case "solar_list_faces":
        return faceListView(get());

      case "solar_update_face": {
        const api = await facesOf(params);
        const index = findFaceIndex(api.surfaces, params.face);
        const name = mcpStringArg(params, "name");
        const enabled = mcpBooleanArg(params, "enabled");
        if (name === undefined && enabled === undefined) throw new SolarMcpError("Give name and/or enabled.");
        let next = api.surfaces;
        const id = next[index].id;
        if (name !== undefined) next = renameSurface(next, id, name);
        if (enabled !== undefined) next = next.map((surface) => (surface.id === id ? { ...surface, enabled } : surface));
        api.setSurfaces(next);
        await waitFor(() => get().surfaces === next, 5_000, "the face list to update");
        return { inputsKey: api.surfacesKey, face: faceView(next[index], index, api.panelCountByFace[index] ?? 0), note: "Saved in the project." };
      }

      case "solar_face_monthly": {
        const api = await facesOf(params);
        const indices = params.face === undefined ? api.surfaces.map((_, i) => i) : [findFaceIndex(api.surfaces, params.face)];
        return {
          inputsKey: api.surfacesKey,
          units: { irradiation: "kWh/m² per month on the face (face average)" },
          climateSource: api.climate?.source ?? null,
          faces: indices.map((i) => faceMonthlyView(api.surfaces[i], i)),
        };
      }

      case "solar_get_yield": {
        await waitForClimate();
        await waitFor(() => get().yieldResult !== null, CLIMATE_TIMEOUT_MS, "the yield");
        const api = get();
        if (api.totalPanels === 0) {
          return { panelCount: 0, note: "No panels placed yet." };
        }
        return yieldView(api.yieldResult!, api.faceNames, api.panelTypes, {
          perPanel: mcpBooleanArg(params, "perPanel") ?? false,
          climateSource: api.climate?.source ?? null,
          analysed: api.surfaces.length > 0,
        });
      }

      case "solar_export_csv": {
        const kind = mcpStringArg(params, "kind") ?? "yield";
        if (kind === "faces") {
          const api = await facesOf(params);
          return { kind, fileName: "solar-roof-irradiation.csv", csv: surfaceIrradiationCsv(api.surfaces) };
        }
        if (kind !== "yield") throw new SolarMcpError('kind must be "yield" or "faces"');
        await waitForClimate();
        await waitFor(() => get().yieldResult !== null, CLIMATE_TIMEOUT_MS, "the yield");
        const api = get();
        if (api.totalPanels === 0) throw new SolarMcpError("No panels placed yet, so there is no yield to export.");
        return { kind, fileName: "solar-yield.csv", csv: arrayYieldCsv(api.yieldResult!, api.faceNames, api.panelTypes) };
      }

      case "solar_best_angle": {
        const api = get();
        const { months, season } = mcpChosenMonths(params, api.site.latitude);
        let target: BestAngleTarget | null;
        if (params.panelIds !== undefined) {
          const ids = params.panelIds;
          if (!Array.isArray(ids) || ids.length === 0 || !ids.every((id) => typeof id === "string")) throw new SolarMcpError("panelIds must be a list of panel ids");
          const known = new Set(api.panelShapes.filter((shape) => !shape.hidden).map((shape) => shape.id));
          const missing = (ids as string[]).filter((id) => !known.has(id));
          if (missing.length) throw new SolarMcpError(`Not visible placed panels: ${missing.join(", ")}`);
          target = api.angleTargetFor({ panelIds: new Set(ids as string[]) });
        } else if (params.face !== undefined) {
          checkInputsKey(params.inputsKey, api.surfacesKey);
          if (api.surfaces.length === 0) throw new SolarMcpError("No roof faces yet: call solar_analyse.");
          target = api.angleTargetFor({ faceIndex: findFaceIndex(api.surfaces, params.face) });
        } else {
          throw new SolarMcpError("Give face (a roof face) or panelIds (placed panels).");
        }
        if (!target) throw new SolarMcpError("Nothing to aim at there: run solar_analyse first.");
        const key = target.key;
        const finished = (state: SolarBestAngleState) => state.status === "done" && state.run.target.key === key;
        // Reuse a finished run for the same target and model; otherwise wait out any run, then start one.
        if (!finished(api.bestAngle)) {
          await waitFor(() => get().bestAngle.status !== "running", BEST_ANGLE_TIMEOUT_MS, "the best-angle run already going");
          const before = get().bestAngle;
          await get().runBestAngle(target);
          await waitFor(
            () => {
              const state = get().bestAngle;
              if (state === before) return false;
              if (state.status === "error") throw new SolarMcpError(state.message);
              return finished(state);
            },
            BEST_ANGLE_TIMEOUT_MS,
            "the best-angle sweep",
          );
        }
        const now = get();
        const state = now.bestAngle;
        if (state.status !== "done") throw new SolarMcpError("The best-angle run was cancelled.");
        const { run } = state;
        const face = run.target.faceIndex >= 0 ? now.faces[run.target.faceIndex] : undefined;
        const report = angleReport({
          exposure: run.exposure,
          months: yearSkySamples(run.climate, { stepMinutes: run.stepMinutes }),
          grid: run.grid,
          chosen: months,
          current: run.target.current,
          mounts: face ? mountOptions(face.outline.frame, now.site.latitude, now.site.northAngleDeg, PANEL_MOUNT_LIMITS.tiltDeg.max, 5) : undefined,
        });
        return {
          ...bestAngleView(report, {
            kind: run.target.kind,
            label: run.target.label,
            faceId: run.target.faceIndex >= 0 ? now.surfaces[run.target.faceIndex]?.id ?? null : null,
            season,
          }),
          climateSource: run.climate.source,
          inputsKey: now.surfacesKey,
        };
      }

      default: {
        const panelAction = PANEL_ACTIONS[action];
        if (panelAction) return panelAction(params, get, waitFor);
        throw new SolarMcpError(`Unknown solar action ${action}`);
      }
    }
  };
}
