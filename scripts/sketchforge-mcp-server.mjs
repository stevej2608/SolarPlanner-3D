#!/usr/bin/env node

const DEFAULT_BASE_URL = "http://127.0.0.1:3100";
const MCP_ROUTE = "/api/sketchforge-mcp";
const baseUrl = process.env.SKETCHFORGE_URL || DEFAULT_BASE_URL;

const editorTargetSchema = {
  type: "object",
  properties: {
    editorNumber: { type: "number", description: "The 5-digit SketchForge editor number from sketchforge_list_editors." },
    editorId: { type: "string", description: "Optional internal editor id. Prefer editorNumber for human-directed use." },
    timeoutMs: { type: "number", description: "Command timeout in milliseconds. Defaults to 15000." },
  },
};

const tools = [
  {
    name: "sketchforge_list_editors",
    description: "List SketchForge editor tabs that are currently open and heartbeating, including editorNumber and projectName.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "sketchforge_read_scene",
    description: "Read the current scene, selection, workspace units, and exact object dimensions from an open SketchForge editor.",
    inputSchema: {
      ...editorTargetSchema,
      properties: {
        ...editorTargetSchema.properties,
        includeRawShapes: { type: "boolean", description: "Include raw WorkplaneShape JSON. Can be large for imported meshes." },
      },
    },
  },
  {
    name: "sketchforge_list_objects",
    description: "List all current objects available in the editor with exact dimensions, position, rotation, and object ids.",
    inputSchema: editorTargetSchema,
  },
  {
    name: "sketchforge_select_objects",
    description: "Select objects by id in the SketchForge editor.",
    inputSchema: {
      ...editorTargetSchema,
      required: ["ids"],
      properties: {
        ...editorTargetSchema.properties,
        ids: { type: "array", items: { type: "string" } },
      },
    },
  },
  {
    name: "sketchforge_delete_objects",
    description: "Delete objects by id, or delete the current selection when ids are omitted.",
    inputSchema: {
      ...editorTargetSchema,
      properties: {
        ...editorTargetSchema.properties,
        ids: { type: "array", items: { type: "string" } },
        id: { type: "string" },
      },
    },
  },
  {
    name: "sketchforge_create_shape",
    description: "Create a box/cube, cylinder, or simple extruded sketch in SketchForge.",
    inputSchema: {
      ...editorTargetSchema,
      required: ["kind"],
      properties: {
        ...editorTargetSchema.properties,
        kind: { type: "string", enum: ["box", "cube", "cylinder", "sketch"] },
        name: { type: "string" },
        color: { type: "string" },
        x: { type: "number" },
        z: { type: "number" },
        elevation: { type: "number" },
        width: { type: "number" },
        depth: { type: "number" },
        height: { type: "number" },
        size: { type: "number" },
        rotation: { type: "number" },
        rotationX: { type: "number" },
        rotationZ: { type: "number" },
        sides: { type: "number" },
      },
    },
  },
  {
    name: "sketchforge_import_mesh",
    description: "Import a triangle mesh into SketchForge from raw position and optional normal arrays.",
    inputSchema: {
      ...editorTargetSchema,
      required: ["positions"],
      properties: {
        ...editorTargetSchema.properties,
        name: { type: "string" },
        color: { type: "string" },
        x: { type: "number" },
        z: { type: "number" },
        elevation: { type: "number" },
        width: { type: "number" },
        depth: { type: "number" },
        height: { type: "number" },
        positions: { type: "array", items: { type: "number" } },
        normals: { type: "array", items: { type: "number" } },
      },
    },
  },
  {
    name: "sketchforge_update_object",
    description: "Update one object's exact dimensions, position, color, name, hole state, or rotations.",
    inputSchema: {
      ...editorTargetSchema,
      required: ["id"],
      properties: {
        ...editorTargetSchema.properties,
        id: { type: "string" },
        name: { type: "string" },
        color: { type: "string" },
        hole: { type: "boolean" },
        x: { type: "number" },
        z: { type: "number" },
        elevation: { type: "number" },
        width: { type: "number" },
        depth: { type: "number" },
        height: { type: "number" },
        size: { type: "number" },
        rotation: { type: "number" },
        rotationX: { type: "number" },
        rotationZ: { type: "number" },
      },
    },
  },
  {
    name: "sketchforge_align_objects",
    description: "Align two or more SketchForge objects using the same alignment logic as the editor Alignment button.",
    inputSchema: {
      ...editorTargetSchema,
      required: ["axis", "target"],
      properties: {
        ...editorTargetSchema.properties,
        ids: { type: "array", items: { type: "string" }, description: "Object ids to align. If omitted, uses the current selection." },
        anchorId: { type: "string", description: "Optional object id to keep fixed as the alignment reference." },
        axis: { type: "string", enum: ["x", "y", "z"], description: "x=left/right, z=front/back, y=bottom/top." },
        target: { type: "string", enum: ["min", "center", "max"], description: "Which side/center to align." },
      },
    },
  },
  {
    name: "sketchforge_group_objects",
    description: "Group objects by id using SketchForge's normal grouping/boolean pipeline.",
    inputSchema: {
      ...editorTargetSchema,
      required: ["ids"],
      properties: {
        ...editorTargetSchema.properties,
        ids: { type: "array", items: { type: "string" } },
      },
    },
  },
  {
    name: "sketchforge_ungroup_objects",
    description: "Ungroup one or more grouped objects by id and preserve their edited geometry.",
    inputSchema: {
      ...editorTargetSchema,
      properties: {
        ...editorTargetSchema.properties,
        ids: { type: "array", items: { type: "string" } },
        id: { type: "string" },
      },
    },
  },
  {
    name: "sketchforge_boolean_cut",
    description: "Cut solids with hole objects. Provide solidIds and holeIds; the result replaces the operands.",
    inputSchema: {
      ...editorTargetSchema,
      required: ["solidIds", "holeIds"],
      properties: {
        ...editorTargetSchema.properties,
        solidIds: { type: "array", items: { type: "string" } },
        holeIds: { type: "array", items: { type: "string" } },
      },
    },
  },
  {
    name: "sketchforge_separate_parts",
    description: "Separate one disconnected multi-part object into independent objects.",
    inputSchema: {
      ...editorTargetSchema,
      properties: {
        ...editorTargetSchema.properties,
        id: { type: "string" },
      },
    },
  },
  {
    name: "sketchforge_list_edges",
    description: "List real CAD edge ids for one object so a later chamfer/fillet can target specific edges.",
    inputSchema: {
      ...editorTargetSchema,
      required: ["id"],
      properties: {
        ...editorTargetSchema.properties,
        id: { type: "string" },
        sharpAngle: { type: "number" },
      },
    },
  },
  {
    name: "sketchforge_apply_edge_treatment",
    description: "Apply chamfer or fillet to specific edge ids returned by sketchforge_list_edges.",
    inputSchema: {
      ...editorTargetSchema,
      required: ["id", "kind", "edgeIds", "amount"],
      properties: {
        ...editorTargetSchema.properties,
        id: { type: "string" },
        kind: { type: "string", enum: ["chamfer", "fillet"] },
        edgeIds: {
          anyOf: [
            { type: "array", items: { type: "number" } },
            { type: "string", enum: ["all"] },
          ],
        },
        allEdges: { type: "boolean" },
        amount: { type: "number" },
        chamferAngle: { type: "number" },
        sharpAngle: { type: "number" },
        quality: { type: "string", enum: ["draft", "standard", "fine"] },
        preserveEdgeSize: { type: "boolean" },
      },
    },
  },
  {
    name: "sketchforge_inspect_errors",
    description: "Inspect the editor notice, last MCP error, and active edge modifier error.",
    inputSchema: editorTargetSchema,
  },
  {
    name: "sketchforge_capture_image",
    description: "Capture a PNG image of the editor viewport from current/home/top/bottom/front/back/right/left view.",
    inputSchema: {
      ...editorTargetSchema,
      properties: {
        ...editorTargetSchema.properties,
        face: { type: "string", enum: ["current", "home", "top", "bottom", "front", "back", "right", "left"] },
      },
    },
  },
];

// Solar planner tools. They speak metres, degrees, compass bearings (clockwise from true
// north: 90 = east, 180 = south) and kWh, and say so in their results. Months are 1–12;
// hours are the site's local clock time (0–24 or "HH:MM"), on the 15th of the month.
const faceRefSchema = {
  anyOf: [{ type: "string" }, { type: "number" }],
  description: "A face id from solar_list_faces (e.g. \"face-2\"), its 0-based index, or its name.",
};
const inputsKeySchema = {
  type: "string",
  description: "Optional inputsKey from the face list you used. If the model, site or climate has changed since, the call is refused instead of acting on the wrong face.",
};
const monthSchema = { anyOf: [{ type: "number" }, { type: "string" }], description: "Month 1–12 (or Jan..Dec)." };
const hourSchema = { anyOf: [{ type: "number" }, { type: "string" }], description: "Local clock time at the site: 0–24 (14.5 = 14:30) or \"HH:MM\"." };
const withEditor = (properties = {}, required) => ({
  ...editorTargetSchema,
  ...(required ? { required } : {}),
  properties: { ...editorTargetSchema.properties, ...properties },
});

const solarTools = [
  {
    name: "solar_get_site",
    description: "Read the project's solar site: name, latitude, longitude, IANA time zone and north angle (clockwise from the model's −Z/back axis to true north), plus the model scale in metres per model unit. Works with solar mode closed.",
    inputSchema: withEditor(),
  },
  {
    name: "solar_set_site",
    description: "Change the project's solar site (saved in the project). Give any of name, latitude (−90..90), longitude (−180..180), timezone (IANA, e.g. Europe/London) and northAngleDeg (clockwise from the model's −Z/back axis to true north). Works with solar mode closed.",
    inputSchema: withEditor({
      name: { type: "string" },
      latitude: { type: "number" },
      longitude: { type: "number" },
      timezone: { type: "string" },
      northAngleDeg: { type: "number" },
    }),
  },
  {
    name: "solar_open",
    description: "Open solar mode in the editor (sun view, roof analysis, panels, yield). Returns its status: site, time, climate source, analysis status and face count. A project with a saved analysis starts re-running it on opening; solar_analyse waits for it.",
    inputSchema: withEditor(),
  },
  {
    name: "solar_close",
    description: "Close solar mode. Everything solar stays saved in the project.",
    inputSchema: withEditor(),
  },
  {
    name: "solar_set_time",
    description: "Set solar mode's month and local clock time, so the viewport's sun and shadows (and sketchforge_capture_image) show that moment. Returns the sun's altitude and azimuth.",
    inputSchema: withEditor({ month: monthSchema, hour: hourSchema }),
  },
  {
    name: "solar_sun_position",
    description: "Sun altitude and azimuth (clockwise from true north) at the site for a month and local clock time on the 15th, with sunrise, sunset and day length. Month and hour default to solar mode's time when it is open. Works with solar mode closed.",
    inputSchema: withEditor({ month: monthSchema, hour: hourSchema, year: { type: "number", description: "Defaults to this year." } }),
  },
  {
    name: "solar_get_climate",
    description: "The climate the solar figures use: source (NASA POWER, CSV or clear sky), monthly mean GHI (kWh/m² per day and per month) and air temperature (°C). With solar mode closed, returns what is saved in the project.",
    inputSchema: withEditor(),
  },
  {
    name: "solar_load_climate",
    description: "Replace the climate: fetch NASA POWER again, or pass csv text with a header row and 12 rows (columns month, ghi_kwh_m2_day or ghi_kwh_m2_month, optional temp_c). Saved in the project. Run solar_analyse afterwards for new face figures. Needs solar mode.",
    inputSchema: withEditor({ csv: { type: "string", description: "Optional monthly climate CSV. Omit to refetch NASA POWER." } }),
  },
  {
    name: "solar_analyse",
    description: "Run the roof shading analysis (sun and sky rays over a year) and wait for it: can take tens of seconds on a big model. Returns the roof faces as solar_list_faces does, with the analysis inputsKey. Reuses this tab's result when nothing changed. Needs solar mode.",
    inputSchema: withEditor(),
  },
  {
    name: "solar_list_faces",
    description: "Roof faces from the current analysis: id, name, enabled (used for panels), tilt, azimuth (clockwise from true north), area m², annual kWh/m² with and without shading, shading loss %, sky view factor, panel count, plus the analysis inputsKey and whether it is stale. Needs solar mode and an analysis.",
    inputSchema: withEditor(),
  },
  {
    name: "solar_update_face",
    description: "Rename a roof face and/or tick (enabled: true) or untick it as a place for panels. Saved in the project. A blank name goes back to the automatic one.",
    inputSchema: withEditor({ face: faceRefSchema, name: { type: "string" }, enabled: { type: "boolean" }, inputsKey: inputsKeySchema }, ["face"]),
  },
  {
    name: "solar_face_monthly",
    description: "Monthly kWh/m² on one roof face (or every face when face is omitted), with and without shading.",
    inputSchema: withEditor({ face: faceRefSchema, inputsKey: inputsKeySchema }),
  },
  {
    name: "solar_get_yield",
    description: "Yield of the placed panels: annual and monthly kWh, kWp, kWh/kWp and shading loss, in total and per group (roof face or panel angle). Each panel's shading is traced from its own surface. Set perPanel for a row per panel. Needs solar mode.",
    inputSchema: withEditor({ perPanel: { type: "boolean", description: "Add a row per panel (can be long)." } }),
  },
  {
    name: "solar_export_csv",
    description: "Return CSV text: kind \"yield\" (monthly kWh of the placed panels, per group; the default) or \"faces\" (monthly kWh/m² per roof face).",
    inputSchema: withEditor({ kind: { type: "string", enum: ["yield", "faces"] }, inputsKey: inputsKeySchema }),
  },
];
tools.push(...solarTools);

const panelTypeFields = {
  name: { type: "string" },
  wattsPeak: { type: "number", description: "Rated power at STC, W (10–1500)." },
  efficiency: { type: "number", description: "Module efficiency: a fraction (0.21) or a percent (21)." },
  widthM: { type: "number", description: "Module width, metres: the short side in portrait." },
  heightM: { type: "number", description: "Module height, metres: the long side in portrait." },
  tempCoefficientPctPerC: { type: "number", description: "Power temperature coefficient, %/°C (about −0.3 for silicon)." },
  colour: { type: "string", description: "#rrggbb, for drawing placed panels." },
};
const panelTargetFields = {
  ids: { type: "array", items: { type: "string" }, description: "Panel ids from solar_list_panels." },
  face: { ...faceRefSchema, description: "Instead of ids: every panel on this face." },
  all: { type: "boolean", description: "Instead of ids: every placed panel." },
  inputsKey: inputsKeySchema,
};
const requiredInputsKey = { type: "string", description: "Required: the inputsKey from solar_analyse or solar_list_faces. The call is refused if the model, site or climate changed since." };

// Panel library and placing (session 10b).
const panelTools = [
  {
    name: "solar_list_panel_types",
    description: "The panel type library: built-in (read-only) and the project's own types, with power, efficiency, size in metres, temperature coefficient, colour, how many placed panels use each, and any figures that don't add up. Needs solar mode.",
    inputSchema: withEditor(),
  },
  {
    name: "solar_create_panel_type",
    description: "Add a panel type to the project. Fields you leave out are copied from basedOn (default: the first built-in). Saved in the project.",
    inputSchema: withEditor({ ...panelTypeFields, basedOn: { type: "string", description: "Panel type id to start from." } }, ["name"]),
  },
  {
    name: "solar_clone_panel_type",
    description: "Copy a panel type (built-in or not) as a new editable type named \"<name> (copy)\", optionally changing fields at once.",
    inputSchema: withEditor({ id: { type: "string" }, ...panelTypeFields }, ["id"]),
  },
  {
    name: "solar_edit_panel_type",
    description: "Change one of the project's own panel types (built-ins are read-only). Every placed panel of that type is resized and recoloured to match.",
    inputSchema: withEditor({ id: { type: "string" }, ...panelTypeFields }, ["id"]),
  },
  {
    name: "solar_delete_panel_type",
    description: "Delete one of the project's own panel types. If placed panels use it, give replacementId and they are switched to that type.",
    inputSchema: withEditor({ id: { type: "string" }, replacementId: { type: "string" } }, ["id"]),
  },
  {
    name: "solar_get_placement",
    description: "The settings the next placed panels get: panel type, portrait/landscape, edge setback (m), tilt-frame angle (0 = flush), which way a tilted frame faces, and the row gap (m, null = automatic from the winter sun).",
    inputSchema: withEditor(),
  },
  {
    name: "solar_set_placement",
    description: "Change the placement settings (saved in the project): panelTypeId, orientation (portrait/landscape), setbackM (0–2), tiltDeg (0–60, 0 = flush with the roof), facing (downslope/upslope/east/west; on a flat roof downslope means toward the equator), rowGapM (0–20, or null for automatic).",
    inputSchema: withEditor({
      panelTypeId: { type: "string" },
      orientation: { type: "string", enum: ["portrait", "landscape"] },
      setbackM: { type: "number" },
      tiltDeg: { type: "number" },
      facing: { type: "string", enum: ["downslope", "upslope", "east", "west"] },
      rowGapM: { anyOf: [{ type: "number" }, { type: "null" }, { type: "string", enum: ["auto"] }] },
    }),
  },
  {
    name: "solar_face_layout",
    description: "A roof face's own coordinates for placing panels: u (level, along the contour) and v (up the slope), in metres from the face centroid, with each axis's compass bearing and extent, the footprint of the next panel with the current placement settings, and the panels already on it (centre and size in u/v).",
    inputSchema: withEditor({ face: faceRefSchema, inputsKey: inputsKeySchema }, ["face"]),
  },
  {
    name: "solar_fill_face",
    description: "Fill a roof face with as many panels as fit (current placement settings), or only the rectangle region {u0M, v0M, u1M, v1M} in the face's u/v metres (see solar_face_layout). Skips spots already taken. The face must be ticked for panels. One undo step.",
    inputSchema: withEditor({
      face: faceRefSchema,
      inputsKey: requiredInputsKey,
      region: {
        type: "object",
        properties: { u0M: { type: "number" }, v0M: { type: "number" }, u1M: { type: "number" }, v1M: { type: "number" } },
        required: ["u0M", "v0M", "u1M", "v1M"],
      },
    }, ["face", "inputsKey"]),
  },
  {
    name: "solar_place_panel",
    description: "Place one panel (current placement settings) centred at uM, vM: metres from the face centroid along the face's u and v (see solar_face_layout). Refused if it would cross the edge setback or touch another panel. One undo step.",
    inputSchema: withEditor({ face: faceRefSchema, inputsKey: requiredInputsKey, uM: { type: "number" }, vM: { type: "number" } }, ["face", "inputsKey", "uM", "vM"]),
  },
  {
    name: "solar_list_panels",
    description: "Placed panels: id, type, kWp, face and centre (u/v metres on it), tilt-frame angle and facing, portrait/landscape, and the angle of the panel's surface (tilt, azimuth clockwise from true north). Optionally only some ids or one face.",
    inputSchema: withEditor({ ids: panelTargetFields.ids, face: faceRefSchema, inputsKey: inputsKeySchema }),
  },
  {
    name: "solar_update_panels",
    description: "Re-mount placed panels (by ids, face or all): another panelTypeId, tiltDeg (0 = flush), facing, or orientation. Each keeps its place on the roof. One undo step.",
    inputSchema: withEditor({
      ...panelTargetFields,
      panelTypeId: { type: "string" },
      tiltDeg: { type: "number" },
      facing: { type: "string", enum: ["downslope", "upslope", "east", "west"] },
      orientation: { type: "string", enum: ["portrait", "landscape"] },
    }),
  },
  {
    name: "solar_remove_panels",
    description: "Remove placed panels by ids, every panel on a face, or all. One undo step.",
    inputSchema: withEditor(panelTargetFields),
  },
];
// Best angle (session 10c).
panelTools.push({
  name: "solar_best_angle",
  description: "Best panel angle for a roof face or some placed panels, with the house's shading traced from there: sweeps every tilt (0–90°) and azimuth (5° steps) and reports the best, the range within 3 % of it, flat and the present angle for comparison, the best tilt frame you can actually build on that face (facing + frame tilt), the morning/afternoon split and the best per month. Optimise for the year, winter, summer, or a list of months. Takes a few seconds; a repeat call for the same target reuses the run. Needs solar mode (and solar_analyse for a face).",
  inputSchema: withEditor({
    face: faceRefSchema,
    panelIds: { type: "array", items: { type: "string" }, description: "Instead of face: placed panel ids (from solar_list_panels)." },
    season: { type: "string", enum: ["year", "winter", "summer"], description: "Default year. Winter = Nov–Feb in the northern hemisphere." },
    months: { type: "array", items: monthSchema, description: "Instead of season: the months to optimise for." },
    inputsKey: inputsKeySchema,
  }),
});
solarTools.push(...panelTools);
tools.push(...panelTools);

/** Default wait per solar tool, ms. The analysis runs in a worker and can be slow on big models. */
const solarTimeouts = {
  solar_open: 30000,
  solar_get_climate: 30000,
  solar_load_climate: 30000,
  solar_analyse: 150000,
  solar_best_angle: 150000,
  solar_get_yield: 45000,
  solar_export_csv: 45000,
  solar_fill_face: 30000,
  solar_place_panel: 30000,
  solar_update_panels: 30000,
  solar_remove_panels: 30000,
  solar_delete_panel_type: 30000,
  solar_edit_panel_type: 30000,
};

function bridgeUrl() {
  return new URL(MCP_ROUTE, baseUrl);
}

async function bridgeGet() {
  const response = await fetch(bridgeUrl());
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(payload?.error || `SketchForge bridge returned HTTP ${response.status}`);
  }
  return payload;
}

async function bridgeCommand(action, args = {}, defaultTimeoutMs = 15000) {
  const { editorNumber, editorId, timeoutMs, ...params } = args || {};
  let targetNumber = typeof editorNumber === "number" ? editorNumber : undefined;
  let targetId = typeof editorId === "string" ? editorId : undefined;

  if (!targetNumber && !targetId) {
    const { editors = [] } = await bridgeGet();
    if (editors.length === 1) {
      targetNumber = editors[0].editorNumber;
    } else {
      throw new Error(editors.length === 0 ? "No open SketchForge editors found" : "Provide editorNumber because multiple SketchForge editors are open");
    }
  }

  const response = await fetch(bridgeUrl(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: "command",
      editorNumber: targetNumber,
      editorId: targetId,
      action,
      params,
      timeoutMs: typeof timeoutMs === "number" ? timeoutMs : defaultTimeoutMs,
    }),
  });
  const payload = await response.json().catch(() => null);
  if (!payload?.ok) {
    throw new Error(payload?.error || `SketchForge command failed with HTTP ${response.status}`);
  }
  return payload.data;
}

async function callTool(name, args) {
  switch (name) {
    case "sketchforge_list_editors":
      return bridgeGet();
    case "sketchforge_read_scene":
      return bridgeCommand("get_scene", args);
    case "sketchforge_list_objects":
      return bridgeCommand("list_objects", args);
    case "sketchforge_select_objects":
      return bridgeCommand("select_objects", args);
    case "sketchforge_delete_objects":
      return bridgeCommand("delete_objects", args);
    case "sketchforge_create_shape":
      return bridgeCommand("create_shape", args);
    case "sketchforge_import_mesh":
      return bridgeCommand("import_mesh", args, 60000);
    case "sketchforge_update_object":
      return bridgeCommand("update_object", args);
    case "sketchforge_align_objects":
      return bridgeCommand("align_objects", args);
    case "sketchforge_group_objects":
      return bridgeCommand("group_objects", args, 30000);
    case "sketchforge_ungroup_objects":
      return bridgeCommand("ungroup_objects", args);
    case "sketchforge_boolean_cut":
      return bridgeCommand("boolean_cut", args, 45000);
    case "sketchforge_separate_parts":
      return bridgeCommand("separate_parts", args);
    case "sketchforge_list_edges":
      return bridgeCommand("list_edges", args, 30000);
    case "sketchforge_apply_edge_treatment":
      return bridgeCommand("apply_edge_treatment", args, 60000);
    case "sketchforge_inspect_errors":
      return bridgeCommand("inspect_errors", args);
    case "sketchforge_capture_image":
      return bridgeCommand("capture_image", args, 30000);
    default:
      if (solarTools.some((tool) => tool.name === name)) {
        return bridgeCommand(name, args, solarTimeouts[name] ?? 15000);
      }
      throw new Error(`Unknown tool: ${name}`);
  }
}

function textContent(value) {
  return {
    type: "text",
    text: typeof value === "string" ? value : JSON.stringify(value, null, 2),
  };
}

function toolResult(value) {
  if (value?.dataUrl?.startsWith?.("data:image/png;base64,")) {
    return {
      content: [
        textContent({ face: value.face, bytesApprox: value.bytesApprox }),
        {
          type: "image",
          data: value.dataUrl.slice("data:image/png;base64,".length),
          mimeType: "image/png",
        },
      ],
    };
  }
  return { content: [textContent(value)] };
}

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function sendResult(id, result) {
  send({ jsonrpc: "2.0", id, result });
}

function sendError(id, code, message) {
  send({ jsonrpc: "2.0", id, error: { code, message } });
}

async function handleMessage(message) {
  if (!message || typeof message !== "object") return;
  const { id, method, params } = message;
  try {
    if (method === "initialize") {
      sendResult(id, {
        protocolVersion: params?.protocolVersion || "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "solarplanner-mcp", version: "0.1.0" },
      });
      return;
    }
    if (method === "notifications/initialized") {
      return;
    }
    if (method === "ping") {
      sendResult(id, {});
      return;
    }
    if (method === "tools/list") {
      sendResult(id, { tools });
      return;
    }
    if (method === "tools/call") {
      const name = params?.name;
      if (typeof name !== "string") {
        sendError(id, -32602, "Expected tool name");
        return;
      }
      const result = await callTool(name, params?.arguments || {});
      sendResult(id, toolResult(result));
      return;
    }
    if (method === "resources/list") {
      sendResult(id, { resources: [] });
      return;
    }
    sendError(id, -32601, `Unknown method: ${method}`);
  } catch (error) {
    if (method === "tools/call") {
      sendResult(id, { isError: true, content: [textContent(error instanceof Error ? error.message : String(error))] });
      return;
    }
    sendError(id, -32000, error instanceof Error ? error.message : String(error));
  }
}

let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  const lines = buffer.split(/\r?\n/);
  buffer = lines.pop() || "";
  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      void handleMessage(JSON.parse(trimmed));
    } catch (error) {
      sendError(null, -32700, error instanceof Error ? error.message : String(error));
    }
  });
});
