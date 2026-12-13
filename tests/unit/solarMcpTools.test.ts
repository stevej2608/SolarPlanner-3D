import { describe, expect, it } from "vitest";
import { clearSkyClimate } from "@/lib/solar/climate";
import {
  SolarMcpError,
  checkInputsKey,
  climateView,
  faceView,
  findFaceIndex,
  mcpHourArg,
  mcpMonthArg,
  parseSitePatch,
  sunPositionView,
  yieldView,
} from "@/lib/solar/mcpTools";
import type { ArrayYield } from "@/lib/solar/panelYield";
import { BUILT_IN_PANEL_TYPES } from "@/lib/solar/panelTypes";
import { DEFAULT_SOLAR_SITE } from "@/lib/solar/site";
import type { SolarSurface } from "@/lib/solar/surfaces";
import { executeSolarMcpCommand, solarModeMcpHandler, type RenderWaiter, type SolarMcpEditorContext, type SolarModeMcpApi } from "@/components/solar/solarMcp";
import type { SolarShadingState } from "@/components/solar/useSolarShading";

const twelve = (value: number) => new Array(12).fill(value);

function surface(index: number, patch: Partial<SolarSurface> = {}): SolarSurface {
  return {
    id: `face-${index}`,
    faceId: index,
    name: `Roof ${index + 1}, S 22°`,
    tiltDeg: 22,
    azimuthDeg: 180,
    areaM2: 30,
    irradiationKwhM2: 1200,
    shadingLossPct: 4.26,
    enabled: true,
    monthlyKwhM2: twelve(100),
    unshadedMonthlyKwhM2: twelve(104.5),
    skyViewFactor: 0.912,
    ...patch,
  };
}

describe("solar MCP arguments", () => {
  it("reads months as 1–12 or names, 0-based out", () => {
    expect(mcpMonthArg({ month: 6 })).toBe(5);
    expect(mcpMonthArg({ month: "dec" })).toBe(11);
    expect(mcpMonthArg({ month: "December" })).toBe(11);
    expect(mcpMonthArg({})).toBeUndefined();
    expect(() => mcpMonthArg({ month: 13 })).toThrow(SolarMcpError);
    expect(() => mcpMonthArg({ month: 2.5 })).toThrow(/whole month/);
  });

  it("reads hours as numbers or HH:MM", () => {
    expect(mcpHourArg({ hour: 14.5 })).toBe(14.5);
    expect(mcpHourArg({ hour: "09:30" })).toBe(9.5);
    expect(mcpHourArg({ hour: "12" })).toBe(12);
    expect(() => mcpHourArg({ hour: 25 })).toThrow(/at most 24/);
    expect(() => mcpHourArg({ hour: "10:75" })).toThrow();
  });

  it("checks a site patch and keeps only what was given", () => {
    expect(parseSitePatch({ latitude: 55.95, timezone: "Europe/London", northAngleDeg: -10 })).toEqual({ latitude: 55.95, timezone: "Europe/London", northAngleDeg: 350 });
    expect(() => parseSitePatch({ latitude: 95 })).toThrow(/at most 90/);
    expect(() => parseSitePatch({ timezone: "Mars/Olympus" })).toThrow(/time zone/);
    expect(() => parseSitePatch({})).toThrow(/at least one/);
  });
});

describe("solar MCP results", () => {
  it("gives the sun as the solar view shows it, with sunrise and sunset", () => {
    const view = sunPositionView(DEFAULT_SOLAR_SITE, 2026, 5, 13);
    expect(view.month).toBe(6);
    expect(view.clock).toBe("13:00");
    // London, 15 June, 13:00 BST is about solar noon: sun due south, ~62° up.
    expect(view.azimuthDeg).toBeGreaterThan(170);
    expect(view.azimuthDeg).toBeLessThan(190);
    expect(view.altitudeDeg).toBeGreaterThan(60);
    expect(view.sunrise).toMatch(/^04:4\d$/);
    expect(view.sunset).toMatch(/^21:2\d$/);
    expect(view.dayKind).toBe("normal");
  });

  it("describes a climate per month, or says none is loaded", () => {
    expect(climateView(null).loaded).toBe(false);
    const view = climateView({ ...clearSkyClimate(51.5, -0.13), source: "csv", ghiKwhM2Day: twelve(2) });
    expect(view.loaded).toBe(true);
    expect(view.months).toHaveLength(12);
    expect(view.months?.[1]).toMatchObject({ month: "Feb", ghiKwhM2Day: 2, ghiKwhM2Month: 56 });
    expect(view.annualGhiKwhM2).toBe(730);
  });

  it("finds faces by id, index or name and refuses a stale key", () => {
    const faces = [surface(0), surface(1, { name: "Main south roof" })];
    expect(findFaceIndex(faces, "face-1")).toBe(1);
    expect(findFaceIndex(faces, 0)).toBe(0);
    expect(findFaceIndex(faces, "main SOUTH roof")).toBe(1);
    expect(() => findFaceIndex(faces, "face-9")).toThrow(/Faces: face-0/);
    expect(() => checkInputsKey("old", "new")).toThrow(/solar_analyse/);
    expect(() => checkInputsKey(undefined, "new")).not.toThrow();
    expect(() => checkInputsKey("new", "new")).not.toThrow();
  });

  it("rounds a face and labels flat ones", () => {
    const view = faceView(surface(0), 0, 6);
    expect(view).toMatchObject({ annualKwhM2: 1200, unshadedAnnualKwhM2: 1254, shadingLossPct: 4.3, skyViewFactor: 0.91, compass: "S", panelCount: 6 });
    expect(faceView(surface(1, { tiltDeg: 0 }), 1).compass).toBe("flat");
  });

  it("summarises a yield by group, with panels only on request", () => {
    const type = BUILT_IN_PANEL_TYPES[0];
    const result: ArrayYield = {
      panelCount: 2,
      kWp: 0.8,
      monthlyKwh: twelve(60),
      unshadedMonthlyKwh: twelve(65),
      annualKwh: 720,
      unshadedAnnualKwh: 780,
      specificYield: 900,
      shadingLossPct: 7.69,
      unmatchedCount: 0,
      unshadedCount: 1,
      unknownTypeCount: 0,
      groups: [
        {
          key: "face-0",
          faceIndex: 0,
          tiltDeg: 22,
          azimuthDeg: 180,
          panelCount: 2,
          kWp: 0.8,
          types: new Map([[type.id, 2]]),
          monthlyKwh: twelve(60),
          unshadedMonthlyKwh: twelve(65),
          annualKwh: 720,
          specificYield: 900,
          shadingLossPct: 7.69,
        },
      ],
      panels: [{ id: "p1", panelTypeId: type.id, faceIndex: 0, tiltDeg: 22, azimuthDeg: 180, kWp: 0.4, monthlyKwh: twelve(30), unshadedMonthlyKwh: twelve(32) }],
    };
    const summary = yieldView(result, ["Main roof"], BUILT_IN_PANEL_TYPES, { climateSource: "nasa-power", analysed: true });
    expect(summary).toMatchObject({ annualKwh: 720, shadingLossPct: 7.7, kWp: 0.8 });
    expect(summary.groups[0]).toMatchObject({ face: { id: "face-0", name: "Main roof" }, types: [{ panelTypeId: type.id, name: type.name, count: 2 }] });
    expect(summary.notes).toEqual([expect.stringMatching(/1 panel\(s\) have no shading/)]);
    expect("panels" in summary).toBe(false);
    const detailed = yieldView(result, ["Main roof"], BUILT_IN_PANEL_TYPES, { perPanel: true, climateSource: "nasa-power", analysed: true });
    expect(detailed.panels?.[0]).toMatchObject({ id: "p1", faceId: "face-0", annualKwh: 360 });
  });
});

describe("solar MCP bridge", () => {
  function editor(patch: Partial<SolarMcpEditorContext> = {}) {
    const saved: unknown[] = [];
    const state: SolarMcpEditorContext = {
      workspace: { scale: "1:100 (architectural, m)", units: "metric" } as SolarMcpEditorContext["workspace"],
      solarOpen: false,
      setSolarOpen: () => undefined,
      saveSite: (site) => saved.push(site),
      handler: () => null,
      ...patch,
    };
    return { context: () => state, saved };
  }

  it("answers site and sun reads with solar mode closed, and refuses the rest", async () => {
    const { context, saved } = editor();
    const site = (await executeSolarMcpCommand("solar_get_site", {}, context)) as { site: { latitude: number }; solarModeOpen: boolean };
    expect(site.site.latitude).toBeCloseTo(51.5072);
    expect(site.solarModeOpen).toBe(false);
    await executeSolarMcpCommand("solar_set_site", { northAngleDeg: 20 }, context);
    expect(saved).toEqual([expect.objectContaining({ northAngleDeg: 20, latitude: DEFAULT_SOLAR_SITE.latitude })]);
    const sun = (await executeSolarMcpCommand("solar_sun_position", { month: 12, hour: "12:00" }, context)) as { altitudeDeg: number };
    expect(sun.altitudeDeg).toBeGreaterThan(10);
    expect(sun.altitudeDeg).toBeLessThan(20);
    await expect(executeSolarMcpCommand("solar_sun_position", {}, context)).rejects.toThrow(/month/);
    await expect(executeSolarMcpCommand("solar_list_faces", {}, context)).rejects.toThrow(/solar_open/);
    expect(((await executeSolarMcpCommand("solar_get_climate", {}, context)) as { loaded: boolean }).loaded).toBe(false);
  });

  it("opens solar mode and waits for its handler", async () => {
    let registered: ((action: string) => Promise<unknown>) | null = null;
    const state = { open: false };
    const { context } = editor();
    const live = () => ({
      ...context(),
      solarOpen: state.open,
      setSolarOpen: (open: boolean) => {
        state.open = open;
        setTimeout(() => (registered = async (action) => ({ handled: action })), 20);
      },
      handler: () => registered,
    });
    await expect(executeSolarMcpCommand("solar_open", {}, live)).resolves.toEqual({ handled: "solar_status" });
    expect(state.open).toBe(true);
  });

  // A stand-in for SolarMode: `render()` stands for React re-rendering with new state.
  function fakeSolarMode(initial: Partial<SolarModeMcpApi> = {}) {
    const checks = new Set<() => void>();
    const waitFor: RenderWaiter = (ready, timeoutMs, what) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`timeout: ${what}`)), timeoutMs > 1000 ? 1000 : timeoutMs);
        const check = () => {
          try {
            if (!ready()) return;
          } catch (error) {
            checks.delete(check);
            clearTimeout(timer);
            reject(error);
            return;
          }
          checks.delete(check);
          clearTimeout(timer);
          resolve();
        };
        checks.add(check);
        check();
      });
    let runKey: string | null = null;
    let api: SolarModeMcpApi;
    const render = (patch: Partial<SolarModeMcpApi>) => {
      api = { ...api, ...patch };
      for (const check of [...checks]) check();
    };
    api = {
      site: DEFAULT_SOLAR_SITE,
      scale: { scale: "1:100", metresPerModelUnit: 0.1 },
      year: 2026,
      month: 5,
      hour: 14,
      setTime: (month, hour) => setTimeout(() => render({ month, hour })),
      climate: clearSkyClimate(51.5, -0.13),
      climateNote: null,
      loadClimate: async () => ({ climate: api.climate!, note: null }),
      replaceClimate: async () => ({ climate: api.climate!, note: null }),
      shading: { status: "error", message: "an old failure" } as SolarShadingState,
      analyse: async () => {
        runKey = "key-2";
        setTimeout(() => render({ shading: { status: "running", progress: 0.5, label: "Tracing" } }), 5);
        setTimeout(() => render({ shading: { status: "done", result: {} } as SolarShadingState }), 15);
        setTimeout(() => render({ surfaces: [surface(0), surface(1)], surfacesKey: "key-2", analysedAt: "2026-12-13T10:00:00Z" }), 25);
      },
      runKey: () => runKey,
      surfacesKey: null,
      analysedAt: null,
      stale: false,
      restoreNote: null,
      surfaces: [],
      setSurfaces: (surfaces) => setTimeout(() => render({ surfaces })),
      panelCountByFace: [3, 0],
      totalPanels: 3,
      yieldResult: null,
      faceNames: [],
      panelTypes: [...BUILT_IN_PANEL_TYPES],
      ...initial,
    };
    return { handler: solarModeMcpHandler(() => api, waitFor), get: () => api, render };
  }

  it("runs an analysis and waits for its faces, ignoring the previous run's state", async () => {
    const { handler } = fakeSolarMode();
    await expect(handler("solar_list_faces", {})).rejects.toThrow(/solar_analyse/);
    const faces = (await handler("solar_analyse", {})) as { inputsKey: string; faces: { id: string; panelCount: number }[] };
    expect(faces.inputsKey).toBe("key-2");
    expect(faces.faces.map((face) => face.id)).toEqual(["face-0", "face-1"]);
    expect(faces.faces[0].panelCount).toBe(3);
  });

  it("reports an analysis that fails", async () => {
    const fake = fakeSolarMode({ shading: { status: "idle" } });
    fake.get().analyse = async () => {
      setTimeout(() => fake.render({ shading: { status: "error", message: "Nothing to analyse: add or show a model first." } }), 5);
    };
    await expect(fake.handler("solar_analyse", {})).rejects.toThrow(/Nothing to analyse/);
  });

  it("renames and unticks a face, refusing a stale inputsKey", async () => {
    const { handler, get } = fakeSolarMode({ surfaces: [surface(0), surface(1)], surfacesKey: "key-1" });
    await expect(handler("solar_update_face", { face: "face-1", enabled: false, inputsKey: "key-0" })).rejects.toThrow(/inputsKey/);
    const updated = (await handler("solar_update_face", { face: 1, name: "Garage", enabled: false, inputsKey: "key-1" })) as { face: { name: string; enabled: boolean } };
    expect(updated.face).toMatchObject({ name: "Garage", enabled: false });
    expect(get().surfaces[1]).toMatchObject({ name: "Garage", customName: true, enabled: false });
    const monthly = (await handler("solar_face_monthly", { face: "Garage" })) as { faces: { months: { kwhM2: number }[] }[] };
    expect(monthly.faces).toHaveLength(1);
    expect(monthly.faces[0].months[0].kwhM2).toBe(100);
  });

  it("sets the time and returns the sun", async () => {
    const { handler, get } = fakeSolarMode();
    const sun = (await handler("solar_set_time", { month: 12, hour: 9 })) as { month: number; clock: string };
    expect(sun).toMatchObject({ month: 12, clock: "09:00" });
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(get()).toMatchObject({ month: 11, hour: 9 });
  });
});
