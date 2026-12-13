// The solar MCP tools' boundary: argument checks and the plain-JSON results the tools
// return. Everything here speaks metres, degrees, compass bearings (clockwise from true
// north) and kWh, and says so in the results. No React, no DOM: the handlers in
// `components/solar/solarMcp.ts` call these.

import type { MonthlyClimate } from "./climate";
import { seasonMonths, type AngleReport, type Season } from "./bestAngle";
import { DAYS_IN_MONTH } from "./climate";
import type { ArrayYield } from "./panelYield";
import { panelPose, type PanelOrientation } from "./panelLayout";
import { PANEL_FACINGS, PANEL_MOUNT_LIMITS, isPanelFacing, panelMountOf, panelOrientationOf, type PanelFacing, type PanelPlacementSettings, type RemountContext } from "./panelMount";
import { PANEL_TYPE_LIMITS, findPanelType, panelArea, panelTypeIssues, type PanelType, type PanelTypeSpec } from "./panelTypes";
import type { WorkplaneShape } from "@/types/sketchforge";
import { isValidTimeZone, MAX_SITE_NAME_LENGTH, normalizeNorthAngle, type SolarSite } from "./site";
import { compassPoint, type SolarSurface } from "./surfaces";
import { MONTH_NAMES, sunAtClock, sunriseSunset } from "./sunView";

/** Units and conventions, repeated in results so a client never has to guess. */
export const SOLAR_MCP_UNITS = {
  length: "m",
  area: "m²",
  angles: "degrees",
  azimuth: "compass bearing, degrees clockwise from true north (90 = east, 180 = south)",
  tilt: "degrees from horizontal (0 = flat)",
  energy: "kWh",
  irradiation: "kWh/m²",
  month: "1–12 (January = 1)",
  hour: "local clock time at the site, 0–24 (14.5 = 14:30)",
} as const;

/** An error whose message is meant for the MCP client as it stands. */
export class SolarMcpError extends Error {}

const round = (value: number, places = 1) => {
  const f = 10 ** places;
  return Math.round(value * f) / f;
};
const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);

// ---------------------------------------------------------------- arguments

export function mcpNumberArg(params: Record<string, unknown>, key: string, range: { min?: number; max?: number } = {}): number | undefined {
  const value = params[key];
  if (value === undefined || value === null) return undefined;
  const number = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (typeof number !== "number" || !Number.isFinite(number)) throw new SolarMcpError(`${key} must be a number`);
  if (range.min !== undefined && number < range.min) throw new SolarMcpError(`${key} must be at least ${range.min}`);
  if (range.max !== undefined && number > range.max) throw new SolarMcpError(`${key} must be at most ${range.max}`);
  return number;
}

/** A 1–12 month (or "Jan".."Dec"), returned 0-based. */
export function mcpMonthArg(params: Record<string, unknown>, key = "month"): number | undefined {
  const value = params[key];
  if (typeof value === "string" && /^[a-z]{3}/i.test(value.trim())) {
    const index = MONTH_NAMES.findIndex((name) => name.toLowerCase() === value.trim().slice(0, 3).toLowerCase());
    if (index < 0) throw new SolarMcpError(`${key} must be 1–12 or a month name`);
    return index;
  }
  const month = mcpNumberArg(params, key, { min: 1, max: 12 });
  if (month === undefined) return undefined;
  if (!Number.isInteger(month)) throw new SolarMcpError(`${key} must be a whole month, 1–12`);
  return month - 1;
}

/** A local clock hour, as a number (0–24) or "HH:MM". */
export function mcpHourArg(params: Record<string, unknown>, key = "hour"): number | undefined {
  const value = params[key];
  if (typeof value === "string") {
    const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
    if (match) {
      const hour = Number(match[1]) + Number(match[2]) / 60;
      if (hour > 24 || Number(match[2]) >= 60) throw new SolarMcpError(`${key} must be 00:00–24:00`);
      return hour;
    }
  }
  return mcpNumberArg(params, key, { min: 0, max: 24 });
}

export function mcpBooleanArg(params: Record<string, unknown>, key: string): boolean | undefined {
  const value = params[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "boolean") throw new SolarMcpError(`${key} must be true or false`);
  return value;
}

export function mcpStringArg(params: Record<string, unknown>, key: string): string | undefined {
  const value = params[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") throw new SolarMcpError(`${key} must be a string`);
  return value;
}

/** The site fields a `solar_set_site` call changes, checked. At least one is needed. */
export function parseSitePatch(params: Record<string, unknown>): Partial<SolarSite> {
  const patch: Partial<SolarSite> = {};
  const name = mcpStringArg(params, "name");
  if (name !== undefined) patch.name = name.replace(/\s+/g, " ").trim().slice(0, MAX_SITE_NAME_LENGTH);
  const latitude = mcpNumberArg(params, "latitude", { min: -90, max: 90 });
  if (latitude !== undefined) patch.latitude = latitude;
  const longitude = mcpNumberArg(params, "longitude", { min: -180, max: 180 });
  if (longitude !== undefined) patch.longitude = longitude;
  const timezone = mcpStringArg(params, "timezone");
  if (timezone !== undefined) {
    if (!isValidTimeZone(timezone)) throw new SolarMcpError(`Unknown time zone "${timezone}": use an IANA name such as Europe/London`);
    patch.timezone = timezone;
  }
  const north = mcpNumberArg(params, "northAngleDeg");
  if (north !== undefined) patch.northAngleDeg = normalizeNorthAngle(north);
  if (Object.keys(patch).length === 0) throw new SolarMcpError("Give at least one of name, latitude, longitude, timezone, northAngleDeg");
  return patch;
}

// ---------------------------------------------------------------- results

export function siteView(site: SolarSite, scale: { scale: string; metresPerModelUnit: number }, solarModeOpen: boolean) {
  return {
    site: { ...site },
    scale: scale.scale,
    metresPerModelUnit: scale.metresPerModelUnit,
    solarModeOpen,
    conventions: {
      northAngleDeg: "clockwise angle from the model's −Z axis (its back) to true north; +Z is the model's front",
      azimuth: SOLAR_MCP_UNITS.azimuth,
      modelUnits: `1 model unit = ${scale.metresPerModelUnit} m at this scale`,
    },
  };
}

export function climateView(climate: MonthlyClimate | null, note: string | null = null) {
  if (!climate) return { loaded: false, source: null, note: note ?? "No climate loaded yet: call solar_open or solar_load_climate." };
  const ghi = climate.ghiKwhM2Day;
  return {
    loaded: true,
    source: climate.source,
    sourceLabel: climate.source === "nasa-power" ? "NASA POWER climatology" : climate.source === "csv" ? "CSV import" : "clear sky (no weather: figures read high)",
    latitude: climate.latitude,
    longitude: climate.longitude,
    retrievedAt: climate.retrievedAt ?? null,
    note,
    units: { ghi: "kWh/m² per day (monthly mean) and per month", airTemp: "°C" },
    months: MONTH_NAMES.map((month, m) => ({
      month,
      ghiKwhM2Day: ghi ? round(ghi[m], 2) : null,
      ghiKwhM2Month: ghi ? round(ghi[m] * DAYS_IN_MONTH[m]) : null,
      airTempC: round(climate.airTempC[m]),
    })),
    annualGhiKwhM2: ghi ? round(sum(ghi.map((v, m) => v * DAYS_IN_MONTH[m])), 0) : null,
  };
}

export function formatHour(hour: number) {
  const minutes = Math.round(hour * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** Sun position on the 15th of `month` (0-based) at local clock `hour`, as the solar view shows it. */
export function sunPositionView(site: SolarSite, year: number, month: number, hour: number) {
  const sun = sunAtClock(site, year, month, hour);
  const day = sunriseSunset(site, year, month);
  return {
    date: `${year}-${String(month + 1).padStart(2, "0")}-15`,
    month: month + 1,
    hour: round(hour, 3),
    clock: formatHour(hour),
    timezone: site.timezone,
    altitudeDeg: round(sun.altitudeDeg),
    azimuthDeg: round(sun.azimuthDeg),
    compass: compassPoint(sun.azimuthDeg),
    aboveHorizon: sun.altitudeDeg > 0,
    sunrise: day.kind === "normal" ? formatHour(day.sunrise) : null,
    sunset: day.kind === "normal" ? formatHour(day.sunset) : null,
    daylightHours: round(day.sunset - day.sunrise),
    dayKind: day.kind,
    note: "Sun on the 15th of the month, local clock time (daylight saving applied). Azimuth clockwise from true north.",
  };
}

export function faceView(surface: SolarSurface, index: number, panelCount = 0) {
  return {
    id: surface.id,
    index,
    name: surface.name,
    customName: Boolean(surface.customName),
    enabled: surface.enabled,
    tiltDeg: surface.tiltDeg,
    azimuthDeg: surface.azimuthDeg,
    compass: surface.tiltDeg < 3 ? "flat" : compassPoint(surface.azimuthDeg),
    areaM2: surface.areaM2,
    annualKwhM2: round(sum(surface.monthlyKwhM2), 0),
    unshadedAnnualKwhM2: round(sum(surface.unshadedMonthlyKwhM2), 0),
    shadingLossPct: round(surface.shadingLossPct),
    skyViewFactor: round(surface.skyViewFactor, 2),
    panelCount,
  };
}

export function faceMonthlyView(surface: SolarSurface, index: number) {
  return {
    id: surface.id,
    index,
    name: surface.name,
    months: MONTH_NAMES.map((month, m) => ({
      month,
      kwhM2: round(surface.monthlyKwhM2[m]),
      unshadedKwhM2: round(surface.unshadedMonthlyKwhM2[m]),
    })),
    annualKwhM2: round(sum(surface.monthlyKwhM2), 0),
    unshadedAnnualKwhM2: round(sum(surface.unshadedMonthlyKwhM2), 0),
  };
}

/** A face by its id ("face-2"), 0-based index, or name (case ignored). */
export function findFaceIndex(surfaces: readonly SolarSurface[], ref: unknown): number {
  if (typeof ref === "number" && Number.isInteger(ref) && ref >= 0 && ref < surfaces.length) return ref;
  if (typeof ref === "string") {
    const text = ref.trim();
    const byId = surfaces.findIndex((surface) => surface.id === text);
    if (byId >= 0) return byId;
    const byName = surfaces.findIndex((surface) => surface.name.toLowerCase() === text.toLowerCase());
    if (byName >= 0) return byName;
  }
  const known = surfaces.map((surface) => `${surface.id} (${surface.name})`).join(", ");
  throw new SolarMcpError(`No face ${JSON.stringify(ref)}. Faces: ${known || "none: run solar_analyse"}`);
}

/** Refuses a face reference taken from an older analysis. */
export function checkInputsKey(given: unknown, current: string | null) {
  if (given === undefined || given === null) return;
  if (typeof given !== "string") throw new SolarMcpError("inputsKey must be a string");
  if (given !== current) {
    throw new SolarMcpError("The model, site or climate changed since that face list (inputsKey differs): run solar_analyse and use the new face ids.");
  }
}

function monthlyRows(values: readonly number[]) {
  return MONTH_NAMES.map((month, m) => ({ month, kwh: round(values[m]) }));
}

export function yieldView(
  result: ArrayYield,
  faceNames: readonly string[],
  library: readonly PanelType[],
  options: { perPanel?: boolean; climateSource: string | null; analysed: boolean },
) {
  const typeCounts = (types: Map<string, number>) =>
    [...types.entries()].map(([id, count]) => ({ panelTypeId: id, name: findPanelType(library, id)?.name ?? id, count }));
  return {
    units: { energy: "kWh after 14 % system losses (PVGIS-style)", power: "kWp", specificYield: "kWh per kWp per year", azimuth: SOLAR_MCP_UNITS.azimuth },
    climateSource: options.climateSource,
    analysed: options.analysed,
    panelCount: result.panelCount,
    kWp: round(result.kWp, 2),
    annualKwh: round(result.annualKwh, 0),
    unshadedAnnualKwh: round(result.unshadedAnnualKwh, 0),
    specificYield: round(result.specificYield, 0),
    shadingLossPct: round(result.shadingLossPct),
    monthly: MONTH_NAMES.map((month, m) => ({ month, kwh: round(result.monthlyKwh[m]), unshadedKwh: round(result.unshadedMonthlyKwh[m]) })),
    groups: result.groups.map((group) => ({
      key: group.key,
      face: group.faceIndex >= 0 ? { id: `face-${group.faceIndex}`, name: faceNames[group.faceIndex] ?? `Face ${group.faceIndex + 1}` } : null,
      tiltDeg: round(group.tiltDeg),
      azimuthDeg: round(group.azimuthDeg, 0),
      panelCount: group.panelCount,
      types: typeCounts(group.types),
      kWp: round(group.kWp, 2),
      annualKwh: round(group.annualKwh, 0),
      specificYield: round(group.specificYield, 0),
      shadingLossPct: round(group.shadingLossPct),
      monthly: monthlyRows(group.monthlyKwh),
    })),
    notes: [
      result.unmatchedCount ? `${result.unmatchedCount} panel(s) are not over an analysed face and are grouped by their own angle.` : null,
      result.unshadedCount ? `${result.unshadedCount} panel(s) have no shading worked out and count as unshaded.` : null,
      result.unknownTypeCount ? `${result.unknownTypeCount} panel(s) have a panel type missing from the library and are left out.` : null,
      options.climateSource === "clear-sky" ? "Clear-sky climate (no weather data): figures read high." : null,
    ].filter((note): note is string => Boolean(note)),
    ...(options.perPanel
      ? {
          panels: result.panels.map((panel) => ({
            id: panel.id,
            panelTypeId: panel.panelTypeId,
            faceId: panel.faceIndex >= 0 ? `face-${panel.faceIndex}` : null,
            tiltDeg: round(panel.tiltDeg),
            azimuthDeg: round(panel.azimuthDeg, 0),
            kWp: round(panel.kWp, 3),
            annualKwh: round(sum(panel.monthlyKwh)),
            unshadedAnnualKwh: round(sum(panel.unshadedMonthlyKwh)),
            monthlyKwh: panel.monthlyKwh.map((v) => round(v, 2)),
          })),
        }
      : {}),
  };
}

// ---------------------------------------------------------------- panel library and placing

export function panelTypeView(type: PanelType, inUse = 0) {
  return {
    id: type.id,
    name: type.name,
    builtIn: type.builtIn,
    wattsPeak: type.wattsPeak,
    efficiencyPct: round(type.efficiency * 100),
    widthM: type.width,
    heightM: type.height,
    areaM2: round(panelArea(type), 2),
    tempCoefficientPctPerC: type.tempCoefficient,
    colour: type.colour,
    panelsUsingIt: inUse,
    issues: panelTypeIssues(type).map((issue) => issue.message),
  };
}

/** Panel type fields from MCP arguments: sizes in metres, efficiency as a fraction or a percent. */
export function parsePanelTypePatch(params: Record<string, unknown>): Partial<PanelTypeSpec> {
  const patch: Partial<PanelTypeSpec> = {};
  const name = mcpStringArg(params, "name");
  if (name !== undefined) {
    if (!name.trim()) throw new SolarMcpError("name can't be blank");
    patch.name = name;
  }
  const limits = PANEL_TYPE_LIMITS;
  const watts = mcpNumberArg(params, "wattsPeak", limits.wattsPeak);
  if (watts !== undefined) patch.wattsPeak = watts;
  const efficiency = mcpNumberArg(params, "efficiency", { min: 0.01, max: 50 });
  if (efficiency !== undefined) {
    const fraction = efficiency > 1 ? efficiency / 100 : efficiency;
    if (fraction < limits.efficiency.min || fraction > limits.efficiency.max) throw new SolarMcpError("efficiency must be 1–50 % (0.01–0.5)");
    patch.efficiency = fraction;
  }
  const width = mcpNumberArg(params, "widthM", limits.width);
  if (width !== undefined) patch.width = width;
  const height = mcpNumberArg(params, "heightM", limits.height);
  if (height !== undefined) patch.height = height;
  const coefficient = mcpNumberArg(params, "tempCoefficientPctPerC", limits.tempCoefficient);
  if (coefficient !== undefined) patch.tempCoefficient = coefficient;
  const colour = mcpStringArg(params, "colour");
  if (colour !== undefined) {
    if (!/^#[0-9a-f]{6}$/i.test(colour)) throw new SolarMcpError("colour must be #rrggbb");
    patch.colour = colour;
  }
  return patch;
}

export function mcpFacingArg(params: Record<string, unknown>, key = "facing"): PanelFacing | undefined {
  const value = mcpStringArg(params, key);
  if (value === undefined) return undefined;
  if (!isPanelFacing(value)) throw new SolarMcpError(`${key} must be one of ${PANEL_FACINGS.join(", ")}`);
  return value;
}

export function mcpOrientationArg(params: Record<string, unknown>, key = "orientation"): PanelOrientation | undefined {
  const value = mcpStringArg(params, key);
  if (value === undefined) return undefined;
  if (value !== "portrait" && value !== "landscape") throw new SolarMcpError(`${key} must be portrait or landscape`);
  return value;
}

/** A `solar_set_placement` patch. `rowGapM: null` (or "auto") goes back to the automatic gap. */
export function parsePlacementPatch(params: Record<string, unknown>, library: readonly PanelType[]): Partial<PanelPlacementSettings> {
  const patch: Partial<PanelPlacementSettings> = {};
  const typeId = mcpStringArg(params, "panelTypeId");
  if (typeId !== undefined) {
    if (!findPanelType(library, typeId)) throw new SolarMcpError(`No panel type ${typeId}: see solar_list_panel_types`);
    patch.panelTypeId = typeId;
  }
  const orientation = mcpOrientationArg(params);
  if (orientation) patch.orientation = orientation;
  const setback = mcpNumberArg(params, "setbackM", PANEL_MOUNT_LIMITS.setbackM);
  if (setback !== undefined) patch.setbackM = setback;
  const tilt = mcpNumberArg(params, "tiltDeg", PANEL_MOUNT_LIMITS.tiltDeg);
  if (tilt !== undefined) patch.tiltDeg = tilt;
  const facing = mcpFacingArg(params);
  if (facing) patch.facing = facing;
  if ("rowGapM" in params) {
    const raw = params.rowGapM;
    patch.rowGapM = raw === null || raw === "auto" ? null : mcpNumberArg(params, "rowGapM", PANEL_MOUNT_LIMITS.rowGapM)!;
  }
  if (Object.keys(patch).length === 0) throw new SolarMcpError("Give at least one of panelTypeId, orientation, setbackM, tiltDeg, facing, rowGapM");
  return patch;
}

export function placementView(settings: PanelPlacementSettings, type: PanelType) {
  return {
    panelTypeId: type.id,
    panelTypeName: type.name,
    orientation: settings.orientation,
    setbackM: settings.setbackM,
    tiltDeg: settings.tiltDeg,
    facing: settings.facing,
    rowGapM: settings.rowGapM,
    notes: {
      tiltDeg: "0 = flush with the roof; above 0 the panel sits on a tilt frame (a wedge)",
      facing: "which way a tilted frame faces: downslope, upslope, east or west (on a flat roof downslope means toward the equator)",
      rowGapM: "space between rows of tilted panels; null = worked out from the winter sun",
      orientation: "portrait = long side up the panel",
    },
  };
}

/** A placed panel for MCP: where it is on its face (metres in the face's u/v), its type and mount. */
export function panelView(
  shape: WorkplaneShape,
  options: { library: readonly PanelType[]; faceId: string | null; uM: number | null; vM: number | null; northAngleDeg: number; remount: RemountContext },
) {
  const pose = panelPose(shape, options.northAngleDeg);
  const mount = panelMountOf(shape);
  const type = findPanelType(options.library, shape.solarPanel?.panelTypeId);
  return {
    id: shape.id,
    panelTypeId: shape.solarPanel?.panelTypeId ?? null,
    panelTypeName: type?.name ?? null,
    kWp: type ? type.wattsPeak / 1000 : null,
    faceId: options.faceId,
    uM: options.uM === null ? null : round(options.uM, 2),
    vM: options.vM === null ? null : round(options.vM, 2),
    mountTiltDeg: mount.tiltDeg,
    facing: mount.tiltDeg > 0 ? mount.facing : null,
    orientation: panelOrientationOf(shape, options.remount),
    surfaceTiltDeg: round(pose.tiltDeg),
    surfaceAzimuthDeg: round(pose.azimuthDeg, 0),
    hidden: Boolean(shape.hidden),
  };
}

// ---------------------------------------------------------------- best angle

/** Months to optimise for: `months` (1–12 or names) or `season` (year, winter, summer). 0-based out. */
export function mcpChosenMonths(params: Record<string, unknown>, latitude: number): { months: number[]; season: Season } {
  if (params.months !== undefined) {
    if (!Array.isArray(params.months) || params.months.length === 0) throw new SolarMcpError("months must be a list of months, 1–12 or names");
    const months = params.months.map((value) => mcpMonthArg({ month: value })!);
    return { months: [...new Set(months)].sort((a, b) => a - b), season: "custom" };
  }
  const season = mcpStringArg(params, "season") ?? "year";
  if (season !== "year" && season !== "winter" && season !== "summer") throw new SolarMcpError("season must be year, winter or summer (or give months)");
  return { months: seasonMonths(season, latitude), season };
}

export function bestAngleView(
  report: AngleReport,
  target: { kind: "face" | "panels"; label: string; faceId: string | null; season: Season },
) {
  const plane = (value: { tiltDeg: number; azimuthDeg: number }) => ({
    tiltDeg: round(value.tiltDeg),
    azimuthDeg: round(value.azimuthDeg, 0),
    compass: value.tiltDeg < 3 ? "flat" : compassPoint(value.azimuthDeg),
  });
  const pct = (part: number, whole: number) => (whole > 0 ? round((part / whole) * 100) : 0);
  const { split } = report;
  return {
    units: {
      irradiation: "kWh/m² reaching the panel plane (before panel efficiency), with shading traced from the target",
      angles: "tilt from horizontal; azimuth clockwise from true north",
    },
    target: { kind: target.kind, label: target.label, faceId: target.faceId },
    season: target.season,
    months: report.months.map((m) => MONTH_NAMES[m]),
    best: { ...plane(report.best), kwhM2: round(report.best.kwhM2, 0), annualKwhM2: round(report.best.annualKwhM2, 0) },
    bestForYear: { ...plane(report.bestYear), kwhM2: round(report.bestYear.kwhM2, 0) },
    within3Pct: {
      tiltDeg: [report.near.tiltMin, report.near.tiltMax],
      azimuthDeg: report.near.anyAzimuth ? "any" : [report.near.azimuthFrom, report.near.azimuthTo],
      note: "Every angle in this range gives at least 97 % of the best over the chosen months.",
    },
    flat: { kwhM2: round(report.flat.kwhM2, 0), annualKwhM2: round(report.flat.annualKwhM2, 0) },
    current: report.current
      ? { ...plane(report.current), kwhM2: round(report.current.kwhM2, 0), annualKwhM2: round(report.current.annualKwhM2, 0), ofBestPct: pct(report.current.kwhM2, report.best.kwhM2) }
      : null,
    bestMount: report.mount
      ? {
          facing: report.mount.facing,
          frameTiltDeg: report.mount.frameTiltDeg,
          surface: plane(report.mount),
          kwhM2: round(report.mount.kwhM2, 0),
          annualKwhM2: round(report.mount.annualKwhM2, 0),
          ofBestPct: pct(report.mount.kwhM2, report.best.kwhM2),
          apply: "solar_update_panels with tiltDeg = frameTiltDeg and this facing, or solar_set_placement for new panels",
        }
      : null,
    morningAfternoon: {
      morningPct: pct(split.morning, split.morning + split.afternoon),
      afternoonPct: pct(split.afternoon, split.morning + split.afternoon),
      morningShadingLossPct: split.unshadedMorning > 0 ? round((1 - split.morning / split.unshadedMorning) * 100) : 0,
      afternoonShadingLossPct: split.unshadedAfternoon > 0 ? round((1 - split.afternoon / split.unshadedAfternoon) * 100) : 0,
      note: "Sun before and after solar noon, at the best angle over the chosen months.",
    },
    shadingLossPct: round((1 - report.openShare) * 100),
    ...(target.season !== "year" ? { seasonGainPct: round(report.seasonGainPct), annualCostPct: round(report.annualCostPct) } : {}),
    byMonth: report.byMonth.map((m) => ({
      month: MONTH_NAMES[m.month],
      best: plane(m),
      bestKwhM2: round(m.kwhM2),
      atChosenBestKwhM2: round(m.atChosenKwhM2),
      flatKwhM2: round(m.flatKwhM2),
    })),
  };
}
