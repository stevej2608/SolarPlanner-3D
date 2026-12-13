/**
 * What the editor does when the dashboard hands it project shapes (`initialShapes`).
 *
 * The editor's sync effect also re-runs when other project props change (the workspace, the
 * placement workplane, ...). Those re-runs must not reload the same old snapshot over newer local
 * edits whose autosave is still pending, or the edits are lost (e.g. panels removed over MCP came
 * back after a face rename saved the workspace).
 *
 * All shape arguments are `projectShapesFingerprint` strings.
 */
export type ProjectShapesSyncAction =
  /** Nothing new from the parent: keep local state and any pending autosave. */
  | "keep"
  /** The parent echoed the editor's own last save: note it, change nothing. */
  | "echo"
  /** New shapes, but the same as the editor already shows. */
  | "same"
  /** Load the incoming shapes. */
  | "hydrate";

export function projectShapesSyncAction(input: {
  projectChanged: boolean;
  incoming: string;
  lastSynced: string;
  lastEcho: string | null;
  current: string;
}): ProjectShapesSyncAction {
  if (input.projectChanged) return "hydrate";
  if (input.incoming === input.lastSynced) return "keep";
  if (input.lastEcho !== null && input.incoming === input.lastEcho) return "echo";
  if (input.incoming === input.current) return "same";
  return "hydrate";
}
