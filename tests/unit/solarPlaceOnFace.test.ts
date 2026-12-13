import { describe, expect, it } from "vitest";
import { faceOutline, fillRegion, type FaceFrame } from "@/lib/solar/panelLayout";
import { mountSpec } from "@/lib/solar/panelMount";
import { faceFrameView, placeFailureMessage, placeOnFace, planPlacement, remountPanels, sceneBearing } from "@/lib/solar/placeOnFace";
import { panelMountOf } from "@/lib/solar/panelMount";
import { BUILT_IN_PANEL_TYPES } from "@/lib/solar/panelTypes";

// A flat 10 m × 6 m roof at 3 m, 1 model unit = 1 m. u points east (+X), v north (−Z).
const frame: FaceFrame = { origin: [0, 3, 0], u: [1, 0, 0], v: [0, 0, -1], normal: [0, 1, 0] };
const quad = [-5, 3, -3, -5, 3, 3, 5, 3, 3, -5, 3, -3, 5, 3, 3, 5, 3, -3];
const outline = faceOutline(frame, quad);
const type = BUILT_IN_PANEL_TYPES[0];
const flatSpec = mountSpec(type, "portrait", { tiltDeg: 0, facing: "downslope" }, { axis: "v", sign: -1 }, 1, 0.3, 0);

let counter = 0;
const identity = { name: type.name, colour: type.colour, panelTypeId: type.id, metresPerUnit: 1, newId: () => `p${++counter}` };

describe("placing panels on a face without a pointer", () => {
  it("fills the face like the Place Panels drag does, as tagged box shapes", () => {
    const result = placeOnFace(outline, flatSpec, [], { kind: "fill" }, identity);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.rects).toEqual(fillRegion(outline, flatSpec));
    expect(result.shapes.length).toBe(result.rects.length);
    expect(result.shapes.length).toBeGreaterThan(10);
    expect(new Set(result.shapes.map((shape) => shape.id)).size).toBe(result.shapes.length);
    for (const shape of result.shapes) {
      expect(shape.kind).toBe("box");
      expect(shape.solarPanel?.panelTypeId).toBe(type.id);
    }
  });

  it("places one panel at a point, and says why when it can't", () => {
    const one = planPlacement(outline, flatSpec, [], { kind: "at", a: 0, b: 0 });
    expect(one.ok).toBe(true);
    if (!one.ok) return;
    expect(one.rects[0]).toMatchObject({ cu: 0, cv: 0 });

    const edge = placeOnFace(outline, flatSpec, [], { kind: "at", a: 4.9, b: 0 }, identity);
    expect(edge).toMatchObject({ ok: false, reason: "outside" });
    if (!edge.ok) expect(edge.message).toMatch(/edge/);

    const clash = placeOnFace(outline, flatSpec, one.rects, { kind: "at", a: 0.3, b: 0 }, identity);
    expect(clash).toMatchObject({ ok: false, reason: "overlap" });
  });

  it("fills only inside a region, and reports a region too small", () => {
    const region = { u0: -5, v0: -3, u1: 0, v1: 3 };
    const half = planPlacement(outline, flatSpec, [], { kind: "fill", region });
    expect(half.ok).toBe(true);
    if (half.ok) for (const rect of half.rects) expect(rect.cu + rect.w / 2).toBeLessThanOrEqual(1e-9);

    const tiny = { kind: "fill", region: { u0: 0, v0: 0, u1: 0.5, v1: 0.5 } } as const;
    const none = placeOnFace(outline, flatSpec, [], tiny, identity);
    expect(none).toMatchObject({ ok: false, reason: "no-room" });
    if (!none.ok) expect(none.message).toMatch(/area/);
    expect(placeFailureMessage("no-room", { kind: "fill" }, { face: "Flat roof 1", type: "X" })).toBe("No room for another X on Flat roof 1.");
  });

  it("builds wedge shapes for a tilted mount", () => {
    const tilted = mountSpec(type, "portrait", { tiltDeg: 30, facing: "downslope" }, { axis: "v", sign: -1 }, 1, 0.3, 1.5);
    const result = placeOnFace(outline, tilted, [], { kind: "fill" }, identity);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.shapes.every((shape) => shape.kind === "wedge" && shape.solarPanel?.tiltDeg === 30)).toBe(true);
      // Row gap: fewer rows than flat panels get.
      expect(result.shapes.length).toBeLessThan(fillRegion(outline, flatSpec).length);
    }
  });

  it("describes the face axes in metres and compass bearings", () => {
    expect(sceneBearing([1, 0, 0], 0)).toBe(90);
    expect(sceneBearing([0, 0, -1], 0)).toBe(0);
    expect(sceneBearing([0, 0, -1], 90)).toBe(270);
    const view = faceFrameView(outline, 0.1, 0);
    expect(view.u).toMatchObject({ bearingDeg: 90, minM: -0.5, maxM: 0.5 });
    expect(view.v).toMatchObject({ bearingDeg: 0, minM: -0.3, maxM: 0.3, meaning: "level (flat face)" });
  });

  it("re-mounts only the chosen panels, keeping them on the roof", () => {
    const result = placeOnFace(outline, flatSpec, [], { kind: "at", a: -2, b: 0 }, identity);
    const other = placeOnFace(outline, flatSpec, [], { kind: "at", a: 2, b: 0 }, identity);
    if (!result.ok || !other.ok) throw new Error("setup");
    const shapes = [...result.shapes, ...other.shapes];
    const context = { latitude: 51.5, northAngleDeg: 0, metresPerUnit: 1 };
    const next = remountPanels(shapes, new Set([shapes[0].id]), { tiltDeg: 20, panelTypeId: BUILT_IN_PANEL_TYPES[1].id }, BUILT_IN_PANEL_TYPES, context);
    expect(next[1]).toBe(shapes[1]);
    expect(next[0].kind).toBe("wedge");
    expect(panelMountOf(next[0]).tiltDeg).toBe(20);
    expect(next[0].solarPanel?.panelTypeId).toBe(BUILT_IN_PANEL_TYPES[1].id);
    // Its underside stays where it was: same centre in plan.
    expect(Math.hypot(next[0].x - shapes[0].x, next[0].z - shapes[0].z)).toBeLessThan(1);
    // An unknown type leaves the panel alone.
    expect(remountPanels(shapes, new Set([shapes[0].id]), { panelTypeId: "nope" }, BUILT_IN_PANEL_TYPES, context)[0]).toBe(shapes[0]);
  });
});
