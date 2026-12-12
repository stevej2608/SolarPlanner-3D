export const PROJECT_THUMBNAIL_IDLE_MS = 2_500;
export const PROJECT_THUMBNAIL_MAX_WIDTH = 512;
export const PROJECT_THUMBNAIL_MAX_HEIGHT = 320;

export type ProjectThumbnailSceneKey = {
  projectId: string;
  fingerprint: string;
};

export function projectThumbnailDimensions(
  sourceWidth: number,
  sourceHeight: number,
  maxWidth = PROJECT_THUMBNAIL_MAX_WIDTH,
  maxHeight = PROJECT_THUMBNAIL_MAX_HEIGHT,
) {
  const width = Math.max(1, Math.round(Number.isFinite(sourceWidth) ? sourceWidth : 1));
  const height = Math.max(1, Math.round(Number.isFinite(sourceHeight) ? sourceHeight : 1));
  const scale = Math.min(1, maxWidth / width, maxHeight / height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** Short, stable hash of a string (FNV-1a), so a large settings object makes a small key. */
export function projectThumbnailHash(text: string) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/**
 * What the dashboard snapshot shows: the shapes, the workspace settings (grid, theme, solar site
 * and analysis) and a counter for view changes (camera moves, solar overlays).
 */
export function projectThumbnailSceneFingerprint(parts: { shapes: string; workspace: unknown; view: number }) {
  let workspace = "";
  try {
    workspace = projectThumbnailHash(JSON.stringify(parts.workspace) ?? "");
  } catch {
    workspace = "";
  }
  return `${parts.shapes}|${workspace}|${parts.view}`;
}

/**
 * A snapshot is due when the scene differs from the last one saved, and also when a project has
 * just been opened (nothing saved for it yet in this editor), so an untouched project still gets
 * an up-to-date card.
 */
export function projectThumbnailSceneChanged(
  previous: ProjectThumbnailSceneKey | null,
  current: ProjectThumbnailSceneKey,
) {
  return previous?.projectId !== current.projectId || previous.fingerprint !== current.fingerprint;
}
