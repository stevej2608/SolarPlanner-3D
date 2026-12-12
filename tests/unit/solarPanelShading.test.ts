import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { importSkfProject } from "@/lib/skfProject";
import { buildShapeWorldGeometry } from "@/lib/shapeGeometry";
import { clearSkyClimate, yearSkySamples, type MonthlyClimate } from "@/lib/solar/climate";
import { panelPose, type FaceFrame } from "@/lib/solar/panelLayout";
import { facingAxis, mountSpec, mountedPanelShape } from "@/lib/solar/panelMount";
import { BUILT_IN_PANEL_TYPES, panelLibrary } from "@/lib/solar/panelTypes";
import { analysedFaces, arrayYield, panelOccluders, panelSamplePoints, panelsThatCouldShade, placedPanels, sceneForPanel, tracedShadingFactors } from "@/lib/solar/panelYield";
import { analyseRoofShading } from "@/lib/solar/shading";
import { buildRayScene } from "@/lib/solar/rayScene";

const LONDON = 51.5072;
const london = yearSkySamples(clearSkyClimate(LONDON, -0.1276), { stepMinutes: 30 });
const PANEL = BUILT_IN_PANEL_TYPES[0];
const flatFrame: FaceFrame = { origin: [0, 0, 0], u: [1, 0, 0], v: [0, 0, -1], normal: [0, 1, 0] };

/** Flat roof 20 × 20 m at y = 0 plus a 4 m wall along x = 3 (east of the origin, north 0). */
function roofWithEastWall(): Float32Array {
  const roof = [-10, 0, -10, -10, 0, 10, 10, 0, 10, -10, 0, -10, 10, 0, 10, 10, 0, -10];
  const wall = [3, 0, -10, 3, 4, -10, 3, 4, 10, 3, 0, -10, 3, 4, 10, 3, 0, 10];
  return Float32Array.from([...roof, ...wall]);
}

function tiltedPanel(facing: "east" | "west", tiltDeg: number) {
  const mount = { tiltDeg, facing };
  const spec = mountSpec(PANEL, "portrait", mount, facingAxis(flatFrame, facing, LONDON, 0), 1, 0.3, 0);
  const shape = mountedPanelShape(flatFrame, { cu: 0, cv: 0, w: spec.w, h: spec.h }, spec, { id: facing, name: "P", colour: "#000", panelTypeId: PANEL.id, metresPerUnit: 1 });
  return { shape, pose: panelPose(shape, 0) };
}

const weighted = (factors: number[]) => factors.reduce((sum, f, m) => sum + f * (m >= 3 && m <= 8 ? 2 : 1), 0);

describe("traced panel shading", () => {
  it("puts sample points on the panel's top, over its footprint", () => {
    const { pose } = tiltedPanel("west", 30);
    const points = panelSamplePoints(pose, 1);
    expect(points).toHaveLength(5);
    for (const p of points) {
      // On the sloped top plane, 5 cm up.
      const d = (p[0] - pose.centre[0]) * pose.normal[0] + (p[1] - pose.centre[1]) * pose.normal[1] + (p[2] - pose.centre[2]) * pose.normal[2];
      expect(d).toBeCloseTo(0.05, 6);
      // Within the footprint.
      expect(Math.abs(p[0] - pose.centre[0])).toBeLessThanOrEqual(pose.width / 2);
      expect(Math.abs(p[2] - pose.centre[2])).toBeLessThanOrEqual(pose.depth / 2);
    }
  });

  it("credits a panel tilted away from a wall more than one tilted into it", () => {
    const scene = buildRayScene(roofWithEastWall());
    const west = tiltedPanel("west", 30);
    const east = tiltedPanel("east", 30);
    expect(west.pose.azimuthDeg).toBeCloseTo(270, 3);
    expect(east.pose.azimuthDeg).toBeCloseTo(90, 3);
    const westFactors = tracedShadingFactors(scene, west.pose, london, 0, 1);
    const eastFactors = tracedShadingFactors(scene, east.pose, london, 0, 1);
    // The wall takes the morning sun: an east-facing panel loses much more of its light.
    expect(weighted(westFactors)).toBeGreaterThan(weighted(eastFactors) * 1.3);
    westFactors.forEach((f) => expect(f).toBeGreaterThan(0.5));

    // The roof analysis can't tell them apart: both get the flat face's ratio under them.
    const analysis = analyseRoofShading(roofWithEastWall(), london, { metresPerUnit: 1, cellSizeM: 0.5 });
    const faces = analysedFaces(analysis.faces);
    const panels = placedPanels([west.shape, east.shape], 0);
    const library = panelLibrary([]);
    const old = arrayYield(panels, library, london, faces, { metresPerUnit: 1 });
    const traced = arrayYield(panels, library, london, faces, { metresPerUnit: 1, panelShading: new Map([["west", westFactors], ["east", eastFactors]]) });
    const loss = (result: typeof old, id: string) => {
      const p = result.panels.find((panel) => panel.id === id)!;
      return 1 - p.monthlyKwh.reduce((a, b) => a + b, 0) / p.unshadedMonthlyKwh.reduce((a, b) => a + b, 0);
    };
    expect(Math.abs(loss(old, "west") - loss(old, "east"))).toBeLessThan(0.02);
    expect(loss(traced, "east")).toBeGreaterThan(loss(traced, "west") + 0.1);
    expect(traced.unshadedCount).toBe(0);
  });

  it("matches the roof analysis for flat panels on Simple Solar", async () => {
    const file = path.resolve(__dirname, "../fixtures/solar/models/simple-solar-with-panels.skf");
    const project = await importSkfProject(new Uint8Array(readFileSync(file)));
    const site = project.workspace.site!;
    const climate = project.workspace.solarClimate as MonthlyClimate;
    const months = yearSkySamples(climate, { stepMinutes: 15 });
    const parts: number[] = [];
    for (const shape of project.shapes.filter((s) => !s.solarPanel)) parts.push(...Array.from(buildShapeWorldGeometry(shape).getAttribute("position").array));
    const positions = Float32Array.from(parts);
    const options = { metresPerUnit: 0.1, northAngleDeg: site.northAngleDeg };
    const faces = analysedFaces(analyseRoofShading(positions, months, { ...options, cellSizeM: 0.25, maxCellsPerFace: 4000 }).faces);
    const panels = placedPanels(project.shapes, site.northAngleDeg).filter((p) => p.tiltDeg < 0.5);
    expect(panels.length).toBeGreaterThan(5);
    const scene = buildRayScene(positions);
    const started = Date.now();
    const panelShading = new Map(panels.map((p) => [p.id, tracedShadingFactors(scene, p, months, site.northAngleDeg, 0.1)]));
    const perPanelMs = (Date.now() - started) / panels.length;
    const library = panelLibrary(project.workspace.panelTypes ?? []);
    const old = arrayYield(panels, library, months, faces, options);
    const traced = arrayYield(panels, library, months, faces, { ...options, panelShading });
    // The whole array within 2 %; each panel within 5 % (points sit a little higher than the analysis cells).
    expect(traced.annualKwh / old.annualKwh).toBeGreaterThan(0.98);
    expect(traced.annualKwh / old.annualKwh).toBeLessThan(1.02);
    for (const panel of traced.panels) {
      const before = old.panels.find((p) => p.id === panel.id)!;
      const a = panel.monthlyKwh.reduce((x, y) => x + y, 0);
      const b = before.monthlyKwh.reduce((x, y) => x + y, 0);
      expect(Math.abs(a / b - 1)).toBeLessThan(0.05);
    }
    // Cheap enough to do on the main thread, a panel at a time.
    expect(perPanelMs).toBeLessThan(100);
  }, 60_000); // Under 1 s locally, but about 18 s on the slower CI runners.
});

describe("panel-on-panel shading", () => {
  const roofOnly = () => buildRayScene(Float32Array.from([-10, 0, -10, -10, 0, 10, 10, 0, 10, -10, 0, -10, 10, 0, 10, 10, 0, -10]));
  const flatPanel = (id: string, cu: number, cv: number) => {
    const spec = mountSpec(PANEL, "portrait", { tiltDeg: 0, facing: "downslope" }, facingAxis(flatFrame, "downslope", LONDON, 0), 1, 0.3, 0);
    return mountedPanelShape(flatFrame, { cu, cv, w: spec.w, h: spec.h }, spec, { id, name: id, colour: "#000", panelTypeId: PANEL.id, metresPerUnit: 1 });
  };
  const positionsOf = (shape: ReturnType<typeof flatPanel>) => buildShapeWorldGeometry(shape).getAttribute("position").array;
  const total = (factors: number[]) => factors.reduce((sum, f) => sum + f, 0);

  it("doesn't shade a panel with its own frame", () => {
    const scene = roofOnly();
    const shape = flatPanel("a", 0, 0);
    const pose = panelPose(shape, 0);
    const occluders = panelOccluders([positionsOf(shape)]);
    expect(tracedShadingFactors(sceneForPanel(scene, occluders, 0), pose, london, 0, 1)).toEqual(tracedShadingFactors(scene, pose, london, 0, 1));
  });

  it("shades a panel under another one, and not the one on top", () => {
    const scene = roofOnly();
    const low = flatPanel("low", 0, 0);
    const high = { ...flatPanel("high", 0, 0), elevation: 0.5 };
    const poses = [panelPose(low, 0), panelPose(high, 0)];
    const occluders = panelOccluders([positionsOf(low), positionsOf(high)]);
    const lowAlone = tracedShadingFactors(scene, poses[0], london, 0, 1);
    const lowShaded = tracedShadingFactors(sceneForPanel(scene, occluders, 0), poses[0], london, 0, 1);
    const highShaded = tracedShadingFactors(sceneForPanel(scene, occluders, 1), poses[1], london, 0, 1);
    expect(total(lowAlone)).toBeCloseTo(12, 3);
    // 0.5 m under another panel: the sky and the high sun are mostly gone.
    expect(total(lowShaded)).toBeLessThan(total(lowAlone) * 0.85);
    expect(total(highShaded)).toBeCloseTo(12, 3);
    expect(panelsThatCouldShade(poses, occluders, 0, 1)).toEqual([1]);
    expect(panelsThatCouldShade(poses, occluders, 1, 1)).toEqual([]);
  });

  it("knows flat panels side by side can't shade each other", () => {
    const a = flatPanel("a", 0, 0);
    const b = flatPanel("b", 3, 0);
    const occluders = panelOccluders([positionsOf(a), positionsOf(b)]);
    expect(panelsThatCouldShade([panelPose(a, 0), panelPose(b, 0)], occluders, 0, 1)).toEqual([]);
  });
});
