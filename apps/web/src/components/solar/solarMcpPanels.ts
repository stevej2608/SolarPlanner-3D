"use client";

// The `solar_*` panel tools: the panel type library and placing, listing, re-mounting and
// removing panels. Called from `solarModeMcpHandler`; every shape edit goes through
// SolarMode's `onShapesEdit`, so it is one undo step.

import {
  SolarMcpError,
  checkInputsKey,
  findFaceIndex,
  mcpFacingArg,
  mcpNumberArg,
  mcpOrientationArg,
  mcpStringArg,
  panelTypeView,
  panelView,
  parsePanelTypePatch,
  parsePlacementPatch,
  placementView,
} from "@/lib/solar/mcpTools";
import { faceFrameView, placeOnFace, remountPanels, type PanelPatch, type PlaceRequest } from "@/lib/solar/placeOnFace";
import { PANEL_MOUNT_LIMITS, normalizePanelPlacement, samePanelPlacement } from "@/lib/solar/panelMount";
import { clonePanelType, deletePanelType, findPanelType, panelTypeUsage, updatePanelType, type PanelType } from "@/lib/solar/panelTypes";
import type { RenderWaiter, SolarMcpParams, SolarModeMcpApi } from "./solarMcp";

const EDIT_TIMEOUT_MS = 10_000;

type Get = () => SolarModeMcpApi;
type PanelAction = (params: SolarMcpParams, get: Get, waitFor: RenderWaiter) => Promise<unknown>;

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

function usage(api: SolarModeMcpApi) {
  return panelTypeUsage(api.panelShapes.map((shape) => ({ panelTypeId: shape.solarPanel!.panelTypeId })));
}

function requireType(library: readonly PanelType[], id: unknown): PanelType {
  const type = typeof id === "string" ? findPanelType(library, id) : undefined;
  if (!type) throw new SolarMcpError(`No panel type ${JSON.stringify(id)}. Types: ${library.map((t) => `${t.id} (${t.name})`).join(", ")}`);
  return type;
}

/** A library's contents, ignoring order (the saved library always lists built-ins first). */
function libraryKey(library: readonly PanelType[]) {
  return library
    .map((type) => [type.id, type.name, type.wattsPeak, type.width, type.height, type.efficiency, type.tempCoefficient, type.colour].join(":"))
    .sort()
    .join("|");
}

/** Saves a new library and waits until SolarMode shows it. */
async function saveLibrary(library: PanelType[], get: Get, waitFor: RenderWaiter) {
  get().setPanelTypes(library);
  const key = libraryKey(library);
  await waitFor(() => libraryKey(get().panelTypes) === key, EDIT_TIMEOUT_MS, "the panel library to save");
}

/** The ids a panel tool acts on: `ids`, every panel on `face`, or `all`. */
function targetIds(params: SolarMcpParams, api: SolarModeMcpApi): string[] {
  const all = api.panelShapes.map((shape) => shape.id);
  if (params.all === true) return all;
  if (params.face !== undefined) {
    checkInputsKey(params.inputsKey, api.surfacesKey);
    const index = findFaceIndex(api.surfaces, params.face);
    return (api.panelsByFace[index] ?? []).map((panel) => panel.id);
  }
  const ids = params.ids;
  if (!Array.isArray(ids) || ids.length === 0 || !ids.every((id) => typeof id === "string")) {
    throw new SolarMcpError("Give ids (panel ids from solar_list_panels), face, or all: true.");
  }
  const known = new Set(all);
  const missing = ids.filter((id) => !known.has(id));
  if (missing.length) throw new SolarMcpError(`Not placed panels: ${missing.join(", ")}`);
  return ids as string[];
}

function listPanels(api: SolarModeMcpApi, ids?: ReadonlySet<string>) {
  const where = new Map<string, { faceIndex: number; cu: number; cv: number }>();
  api.panelsByFace.forEach((list, faceIndex) => list.forEach((panel) => where.set(panel.id, { faceIndex, cu: panel.rect.cu, cv: panel.rect.cv })));
  const mpu = api.scale.metresPerModelUnit;
  return api.panelShapes
    .filter((shape) => !ids || ids.has(shape.id))
    .map((shape) => {
      const on = where.get(shape.id);
      return panelView(shape, {
        library: api.panelTypes,
        faceId: on ? api.surfaces[on.faceIndex]?.id ?? `face-${on.faceIndex}` : null,
        uM: on ? on.cu * mpu : null,
        vM: on ? on.cv * mpu : null,
        northAngleDeg: api.site.northAngleDeg,
        remount: api.remountContext,
      });
    });
}

async function place(params: SolarMcpParams, get: Get, waitFor: RenderWaiter, request: (mpu: number) => PlaceRequest) {
  const api = get();
  if (api.surfaces.length === 0) throw new SolarMcpError("No roof faces yet: call solar_analyse.");
  if (typeof params.inputsKey !== "string") throw new SolarMcpError("Give inputsKey from solar_list_faces or solar_analyse, so panels can't land on the wrong face.");
  checkInputsKey(params.inputsKey, api.surfacesKey);
  if (api.stale) throw new SolarMcpError("The building, site or scale changed since the analysis: run solar_analyse first.");
  const index = findFaceIndex(api.surfaces, params.face);
  const surface = api.surfaces[index];
  if (!surface.enabled) throw new SolarMcpError(`${surface.name} is unticked for panels: call solar_update_face with enabled: true first.`);
  const face = api.faces[index];
  const spec = api.faceSpecs[index];
  if (!face || !spec) throw new SolarMcpError(`Can't place panels on ${surface.name}.`);
  const type = api.placeType;
  const placeRequest = request(api.scale.metresPerModelUnit);
  const result = placeOnFace(face.outline, spec, (api.panelsByFace[index] ?? []).map((panel) => panel.rect), placeRequest, {
    name: type.name,
    colour: type.colour,
    panelTypeId: type.id,
    metresPerUnit: api.scale.metresPerModelUnit,
    newId: api.newPanelId,
    faceName: surface.name,
    typeName: type.name,
  });
  if (!result.ok) throw new SolarMcpError(result.message);
  const added = result.shapes;
  api.editShapes((current) => [...current, ...added], `Placed ${plural(added.length, "panel")}`);
  const ids = new Set(added.map((shape) => shape.id));
  await waitFor(() => get().panelShapes.filter((shape) => ids.has(shape.id)).length === ids.size, EDIT_TIMEOUT_MS, "the panels to be added");
  const after = get();
  return {
    face: { id: surface.id, name: surface.name },
    placed: added.length,
    panelType: { id: type.id, name: type.name },
    kWpAdded: Math.round(added.length * type.wattsPeak) / 1000,
    panelsOnFace: after.panelsByFace[index]?.length ?? null,
    totalPanels: after.panelShapes.length,
    panels: listPanels(after, ids),
    next: "solar_get_yield gives the new yield. The edit is one undo step in the editor.",
  };
}

export const PANEL_ACTIONS: Record<string, PanelAction> = {
  async solar_list_panel_types(_params, get) {
    const api = get();
    const counts = usage(api);
    return {
      units: { size: "metres (width = short side in portrait)", efficiency: "%", tempCoefficient: "%/°C" },
      placementTypeId: api.placeType.id,
      types: api.panelTypes.map((type) => panelTypeView(type, counts.get(type.id) ?? 0)),
      note: "Built-in types are read-only: clone one to change it.",
    };
  },

  async solar_create_panel_type(params, get, waitFor) {
    const name = mcpStringArg(params, "name");
    if (!name?.trim()) throw new SolarMcpError("Give the new type a name.");
    const patch = parsePanelTypePatch(params);
    const api = get();
    const base = requireType(api.panelTypes, mcpStringArg(params, "basedOn") ?? api.panelTypes[0].id);
    const cloned = clonePanelType(api.panelTypes, base.id)!;
    const library = updatePanelType(cloned.library, cloned.clone.id, patch);
    await saveLibrary(library, get, waitFor);
    const created = findPanelType(get().panelTypes, cloned.clone.id)!;
    return { created: panelTypeView(created), basedOn: base.id, note: "Fields you didn't give were copied from basedOn." };
  },

  async solar_clone_panel_type(params, get, waitFor) {
    const api = get();
    const source = requireType(api.panelTypes, params.id);
    const cloned = clonePanelType(api.panelTypes, source.id)!;
    const patch = parsePanelTypePatch(params);
    const library = Object.keys(patch).length ? updatePanelType(cloned.library, cloned.clone.id, patch) : cloned.library;
    await saveLibrary(library, get, waitFor);
    return { created: panelTypeView(findPanelType(get().panelTypes, cloned.clone.id)!) };
  },

  async solar_edit_panel_type(params, get, waitFor) {
    const api = get();
    const type = requireType(api.panelTypes, params.id);
    if (type.builtIn) throw new SolarMcpError(`${type.name} is built in and read-only: use solar_clone_panel_type, then edit the copy.`);
    const patch = parsePanelTypePatch(params);
    if (Object.keys(patch).length === 0) throw new SolarMcpError("Give at least one of name, wattsPeak, efficiency, widthM, heightM, tempCoefficientPctPerC, colour.");
    await saveLibrary(updatePanelType(api.panelTypes, type.id, patch), get, waitFor);
    const after = get();
    const using = usage(after).get(type.id) ?? 0;
    return {
      updated: panelTypeView(findPanelType(after.panelTypes, type.id)!, using),
      note: using ? `${plural(using, "placed panel")} of this type ${using === 1 ? "is" : "are"} resized and recoloured to match.` : undefined,
    };
  },

  async solar_delete_panel_type(params, get, waitFor) {
    const api = get();
    const type = requireType(api.panelTypes, params.id);
    const replacementId = mcpStringArg(params, "replacementId");
    const items = api.panelShapes.map((shape) => ({ id: shape.id, panelTypeId: shape.solarPanel!.panelTypeId }));
    const result = deletePanelType(api.panelTypes, items, type.id, replacementId);
    if (!result.ok) {
      const using = usage(api).get(type.id) ?? 0;
      throw new SolarMcpError(
        result.reason === "built-in"
          ? `${type.name} is built in and can't be deleted.`
          : result.reason === "in-use"
            ? `${plural(using, "placed panel")} ${using === 1 ? "uses" : "use"} ${type.name}: give replacementId (another type) to switch them to it.`
            : `replacementId ${replacementId} isn't another type in the library.`,
      );
    }
    const moved = result.items.filter((item, i) => item.panelTypeId !== items[i].panelTypeId);
    if (moved.length) api.retypePanels(moved);
    if (get().placement.panelTypeId === type.id) api.updatePlacement({ panelTypeId: replacementId ?? result.library[0].id });
    await saveLibrary(result.library, get, waitFor);
    return { deleted: type.id, panelsSwitched: moved.length, switchedTo: moved.length ? replacementId : undefined };
  },

  async solar_get_placement(_params, get) {
    const api = get();
    return placementView(api.placement, api.placeType);
  },

  async solar_set_placement(params, get, waitFor) {
    const api = get();
    const patch = parsePlacementPatch(params, api.panelTypes);
    // What SolarMode will save (tilt rounded to 0.1°); nothing to wait for if it's what's there.
    const expected = normalizePanelPlacement({ ...api.placement, ...patch })!;
    api.updatePlacement(patch);
    await waitFor(() => samePanelPlacement(get().placement, expected), EDIT_TIMEOUT_MS, "the placement settings to save");
    const after = get();
    return {
      ...placementView(after.placement, after.placeType),
      next: "solar_fill_face or solar_place_panel use these. Placed panels keep their own settings: solar_update_panels changes them.",
    };
  },

  async solar_face_layout(params, get) {
    const api = get();
    checkInputsKey(params.inputsKey, api.surfacesKey);
    if (api.surfaces.length === 0) throw new SolarMcpError("No roof faces yet: call solar_analyse.");
    const index = findFaceIndex(api.surfaces, params.face);
    const face = api.faces[index];
    const spec = api.faceSpecs[index];
    const mpu = api.scale.metresPerModelUnit;
    const r = (value: number) => Math.round(value * mpu * 100) / 100;
    return {
      inputsKey: api.surfacesKey,
      face: { id: api.surfaces[index].id, name: api.surfaces[index].name, enabled: api.surfaces[index].enabled },
      axes: faceFrameView(face.outline, mpu, api.site.northAngleDeg),
      nextPanel: spec
        ? { panelType: api.placeType.name, footprintUM: r(spec.w), footprintVM: r(spec.h), setbackM: r(spec.setback), gapM: r(spec.gap), rowGapUM: r(spec.rowGapU ?? 0), rowGapVM: r(spec.rowGapV ?? 0) }
        : null,
      panels: (api.panelsByFace[index] ?? []).map((panel) => ({ id: panel.id, uM: r(panel.rect.cu), vM: r(panel.rect.cv), sizeUM: r(panel.rect.w), sizeVM: r(panel.rect.h) })),
      note: "Positions are the panel centre in metres from the face centroid along u and v. Use them with solar_place_panel and solar_fill_face's region.",
    };
  },

  async solar_fill_face(params, get, waitFor) {
    const region = params.region;
    let bounds: { u0: number; v0: number; u1: number; v1: number } | undefined;
    if (region !== undefined) {
      if (!region || typeof region !== "object") throw new SolarMcpError("region must be { u0M, v0M, u1M, v1M } in metres on the face");
      const r = region as Record<string, unknown>;
      const read = (key: string) => {
        const value = mcpNumberArg(r, key);
        if (value === undefined) throw new SolarMcpError(`region needs ${key}`);
        return value;
      };
      bounds = { u0: read("u0M"), v0: read("v0M"), u1: read("u1M"), v1: read("v1M") };
    }
    return place(params, get, waitFor, (mpu) =>
      bounds ? { kind: "fill", region: { u0: bounds.u0 / mpu, v0: bounds.v0 / mpu, u1: bounds.u1 / mpu, v1: bounds.v1 / mpu } } : { kind: "fill" },
    );
  },

  async solar_place_panel(params, get, waitFor) {
    const u = mcpNumberArg(params, "uM");
    const v = mcpNumberArg(params, "vM");
    if (u === undefined || v === undefined) throw new SolarMcpError("Give uM and vM: the panel centre in metres from the face centroid (see solar_face_layout).");
    return place(params, get, waitFor, (mpu) => ({ kind: "at", a: u / mpu, b: v / mpu }));
  },

  async solar_list_panels(params, get) {
    const api = get();
    const ids = params.face !== undefined || params.ids !== undefined ? new Set(targetIds(params, api)) : undefined;
    const panels = listPanels(api, ids);
    return {
      units: { position: "metres from the face centroid along the face's u and v (see solar_face_layout)", angles: "degrees; azimuth clockwise from true north" },
      inputsKey: api.surfacesKey,
      count: panels.length,
      panels,
    };
  },

  async solar_update_panels(params, get, waitFor) {
    const api = get();
    const ids = targetIds(params, api);
    if (ids.length === 0) throw new SolarMcpError("No panels to update.");
    const patch: PanelPatch = {};
    const typeId = mcpStringArg(params, "panelTypeId");
    if (typeId !== undefined) patch.panelTypeId = requireType(api.panelTypes, typeId).id;
    const tilt = mcpNumberArg(params, "tiltDeg", PANEL_MOUNT_LIMITS.tiltDeg);
    if (tilt !== undefined) patch.tiltDeg = tilt;
    const facing = mcpFacingArg(params);
    if (facing) patch.facing = facing;
    const orientation = mcpOrientationArg(params);
    if (orientation) patch.orientation = orientation;
    if (Object.keys(patch).length === 0) throw new SolarMcpError("Give at least one of panelTypeId, tiltDeg, facing, orientation.");
    const set = new Set(ids);
    const before = new Map(api.panelShapes.filter((shape) => set.has(shape.id)).map((shape) => [shape.id, shape]));
    api.editShapes((current) => remountPanels(current, set, patch, get().panelTypes, get().remountContext), `Re-mounted ${plural(ids.length, "panel")}`);
    await waitFor(() => get().panelShapes.some((shape) => set.has(shape.id) && shape !== before.get(shape.id)), EDIT_TIMEOUT_MS, "the panels to update");
    return {
      updated: ids.length,
      panels: listPanels(get(), set),
      note: "Each panel keeps its place on the roof. Check overlaps with solar_face_layout: a taller frame or another type can need more room.",
    };
  },

  async solar_remove_panels(params, get, waitFor) {
    const api = get();
    const ids = targetIds(params, api);
    if (ids.length === 0) return { removed: 0, note: "No panels matched." };
    api.removePanels(ids);
    const gone = new Set(ids);
    await waitFor(() => !get().panelShapes.some((shape) => gone.has(shape.id)), EDIT_TIMEOUT_MS, "the panels to be removed");
    return { removed: ids.length, totalPanels: get().panelShapes.length, note: "One undo step in the editor." };
  },
};
