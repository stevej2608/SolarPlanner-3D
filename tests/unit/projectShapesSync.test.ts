import { describe, expect, it } from "vitest";
import { projectShapesSyncAction } from "@/lib/projectShapesSync";

const base = { projectChanged: false, lastEcho: null as string | null };

describe("projectShapesSyncAction", () => {
  it("keeps newer local edits when the same snapshot comes back with another prop change", () => {
    // 15 panels synced, 0 left locally (autosave pending), then a workspace save re-runs the effect.
    expect(projectShapesSyncAction({ ...base, incoming: "15 panels", lastSynced: "15 panels", current: "0 panels" })).toBe("keep");
  });

  it("loads shapes the parent really changed", () => {
    expect(projectShapesSyncAction({ ...base, incoming: "restored", lastSynced: "old", current: "local" })).toBe("hydrate");
  });

  it("notes an echo of the editor's own save", () => {
    expect(projectShapesSyncAction({ ...base, incoming: "saved", lastSynced: "older", lastEcho: "saved", current: "newer" })).toBe("echo");
  });

  it("skips loading shapes the editor already shows", () => {
    expect(projectShapesSyncAction({ ...base, incoming: "same", lastSynced: "old", current: "same" })).toBe("same");
  });

  it("always loads on a project switch", () => {
    expect(projectShapesSyncAction({ projectChanged: true, incoming: "a", lastSynced: "a", lastEcho: "a", current: "a" })).toBe("hydrate");
  });
});
