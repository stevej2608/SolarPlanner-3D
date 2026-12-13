// Placing panels on an analysed roof face, without a pointer: the face's outline, the
// layout spec for the next panel and the panels already there in, new panel shapes out.
// The Place Panels mode (`components/solar/panelPlacer.ts` → SolarMode) and the MCP tools
// `solar_fill_face` / `solar_place_panel` both go through here.
//
// Face coordinates: u runs level along the slope's contour, v up the slope (on a flat face
// both are level), origin at the face's centroid; model units here, metres at the MCP edge
// (`faceFrameView` says which compass bearing each axis points along).

import type { WorkplaneShape } from "@/types/sketchforge";
import { fillRegion, panelAt, type FaceFrame, type FaceOutline, type LayoutSpec, type PanelOrientation, type PanelRect, type Region } from "./panelLayout";
import { clampTilt, mountedPanelShape, panelMountOf, panelOrientationOf, remountPanelShape, type MountSpec, type PanelFacing, type RemountContext } from "./panelMount";
import { findPanelType, type PanelType } from "./panelTypes";
import type { Vec3 } from "./planarFaces";

export type PlaceRequest =
  /** As many panels as fit on the whole face, or inside `region` (plane coordinates). */
  | { kind: "fill"; region?: Region }
  /** One panel centred on (a, b). */
  | { kind: "at"; a: number; b: number };

export type PlaceFailure = "outside" | "overlap" | "no-room";

export type PlacePlan = { ok: true; rects: PanelRect[] } | { ok: false; reason: PlaceFailure; rect?: PanelRect };

/** Where the requested panels go on the face, or why none fit. */
export function planPlacement(outline: FaceOutline, spec: LayoutSpec, existing: readonly PanelRect[], request: PlaceRequest): PlacePlan {
  if (request.kind === "at") {
    const result = panelAt(outline, request.a, request.b, spec, existing);
    return result.ok ? { ok: true, rects: [result.rect] } : { ok: false, reason: result.reason, rect: result.rect };
  }
  const rects = fillRegion(outline, spec, existing, request.region);
  return rects.length ? { ok: true, rects } : { ok: false, reason: "no-room" };
}

/** What to tell the user when a placement fails. */
export function placeFailureMessage(reason: PlaceFailure, request: PlaceRequest, names: { face?: string; type?: string } = {}): string {
  if (reason === "overlap") return "Too close to another panel (or inside its row gap).";
  if (reason === "outside") return "Too close to the edge of the roof face (see the edge setback).";
  if (request.kind === "fill" && request.region) return "No panel fits in that area: use a larger area, or lower the edge setback.";
  return `No room for another ${names.type ?? "panel"} on ${names.face ?? "this face"}.`;
}

export type PanelIdentity = { name: string; colour: string; panelTypeId: string; metresPerUnit: number; newId: () => string };

/** Panel shapes (box, or wedge when tilted) for footprints on a face. */
export function panelShapesFor(frame: FaceFrame, rects: readonly PanelRect[], spec: MountSpec, panel: PanelIdentity): WorkplaneShape[] {
  return rects.map((rect) =>
    mountedPanelShape(frame, rect, spec, { id: panel.newId(), name: panel.name, colour: panel.colour, panelTypeId: panel.panelTypeId, metresPerUnit: panel.metresPerUnit }),
  );
}

export type PlaceOnFaceResult = { ok: true; rects: PanelRect[]; shapes: WorkplaneShape[] } | { ok: false; reason: PlaceFailure; message: string };

/** `planPlacement` then `panelShapesFor`: the new shapes, or a message saying why none fit. */
export function placeOnFace(
  outline: FaceOutline,
  spec: MountSpec,
  existing: readonly PanelRect[],
  request: PlaceRequest,
  panel: PanelIdentity & { faceName?: string; typeName?: string },
): PlaceOnFaceResult {
  const plan = planPlacement(outline, spec, existing, request);
  if (!plan.ok) return { ok: false, reason: plan.reason, message: placeFailureMessage(plan.reason, request, { face: panel.faceName, type: panel.typeName }) };
  return { ok: true, rects: plan.rects, shapes: panelShapesFor(outline.frame, plan.rects, spec, panel) };
}

/** Compass bearing of a level scene direction (x = right, z = front), clockwise from true north. */
export function sceneBearing(direction: Vec3, northAngleDeg: number): number {
  const bearing = Math.atan2(direction[0], -direction[2]) / (Math.PI / 180) - northAngleDeg;
  return Math.round((((bearing % 360) + 360) % 360) * 10) / 10;
}

/**
 * A face's plane coordinates in metres, for MCP clients: the extent of u and v and the
 * compass bearing each points along (v's bearing is its level part: "up the slope" points
 * away from the way the face faces).
 */
export function faceFrameView(outline: FaceOutline, metresPerUnit: number, northAngleDeg: number) {
  const { u, v } = outline.frame;
  const level = (d: Vec3): Vec3 => [d[0], 0, d[2]];
  const r = (value: number) => Math.round(value * metresPerUnit * 100) / 100;
  return {
    origin: "the face's centroid",
    u: { bearingDeg: sceneBearing(level(u), northAngleDeg), minM: r(outline.min[0]), maxM: r(outline.max[0]), meaning: "level, along the slope's contour" },
    v: {
      bearingDeg: Math.hypot(v[0], v[2]) > 1e-6 ? sceneBearing(level(v), northAngleDeg) : null,
      minM: r(outline.min[1]),
      maxM: r(outline.max[1]),
      meaning: Math.abs(v[1]) > 1e-6 ? "up the slope (distances measured along the roof)" : "level (flat face)",
    },
  };
}

export type PanelPatch = { panelTypeId?: string; tiltDeg?: number; facing?: PanelFacing; orientation?: PanelOrientation };

/**
 * The panels in `ids` re-mounted with `patch` (another type, tilt, facing or portrait/landscape),
 * each keeping its underside where it is on the roof; every other shape unchanged. Panels whose
 * (new) type isn't in the library are left as they are.
 */
export function remountPanels(
  shapes: readonly WorkplaneShape[],
  ids: ReadonlySet<string>,
  patch: PanelPatch,
  library: readonly PanelType[],
  context: RemountContext,
): WorkplaneShape[] {
  return shapes.map((shape) => {
    if (!ids.has(shape.id) || !shape.solarPanel) return shape;
    const type = findPanelType(library, patch.panelTypeId ?? shape.solarPanel.panelTypeId);
    if (!type) return shape;
    const now = panelMountOf(shape);
    const mount = { tiltDeg: clampTilt(patch.tiltDeg ?? now.tiltDeg), facing: patch.facing ?? now.facing };
    return remountPanelShape(shape, type, mount, patch.orientation ?? panelOrientationOf(shape, context), context);
  });
}
