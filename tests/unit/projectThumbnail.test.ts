import { describe, expect, it } from "vitest";
import {
  projectThumbnailDimensions,
  projectThumbnailHash,
  projectThumbnailSceneChanged,
  projectThumbnailSceneFingerprint,
} from "@/lib/projectThumbnail";

describe("project thumbnails", () => {
  it("reduces a high-DPI editor canvas to the thumbnail bounds", () => {
    expect(projectThumbnailDimensions(2048, 992)).toEqual({ width: 512, height: 248 });
    expect(projectThumbnailDimensions(800, 1200)).toEqual({ width: 213, height: 320 });
    expect(projectThumbnailDimensions(320, 180)).toEqual({ width: 320, height: 180 });
  });

  it("captures a project when it opens and whenever its scene changes", () => {
    const original = { projectId: "project-1", fingerprint: "scene-a" };
    expect(projectThumbnailSceneChanged(null, original)).toBe(true);
    expect(projectThumbnailSceneChanged(original, original)).toBe(false);
    expect(projectThumbnailSceneChanged(original, { ...original, fingerprint: "scene-b" })).toBe(true);
    expect(projectThumbnailSceneChanged(original, { projectId: "project-2", fingerprint: "scene-a" })).toBe(true);
  });

  it("changes the scene fingerprint for shape, workspace and view changes only", () => {
    const base = { shapes: "shapes-a", workspace: { grid: 10, solar: { latitude: 51.5 } }, view: 0 };
    const fingerprint = projectThumbnailSceneFingerprint(base);
    expect(projectThumbnailSceneFingerprint({ ...base, workspace: { grid: 10, solar: { latitude: 51.5 } } })).toBe(fingerprint);
    expect(projectThumbnailSceneFingerprint({ ...base, shapes: "shapes-b" })).not.toBe(fingerprint);
    expect(projectThumbnailSceneFingerprint({ ...base, workspace: { grid: 10, solar: { latitude: 52 } } })).not.toBe(fingerprint);
    expect(projectThumbnailSceneFingerprint({ ...base, view: 1 })).not.toBe(fingerprint);
  });

  it("hashes text to a short stable key", () => {
    expect(projectThumbnailHash("abc")).toBe(projectThumbnailHash("abc"));
    expect(projectThumbnailHash("abc")).not.toBe(projectThumbnailHash("abd"));
    expect(projectThumbnailHash("x".repeat(100_000)).length).toBeLessThan(10);
  });
});
