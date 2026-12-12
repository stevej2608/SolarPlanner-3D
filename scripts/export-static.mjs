// Cross-platform static export (Cloudflare / any static host):
// stage the OCCT wasm, build with STATIC_EXPORT=true into apps/web/.next-export,
// then verify the worker asset paths.
//
// Route handlers in app/api can't be part of `output: "export"`, so they are
// moved out of the app folder for the build and always put back afterwards.
// The static build already skips every /api call (NEXT_PUBLIC_STATIC_EXPORT).
import { spawnSync } from "node:child_process";
import { existsSync, renameSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nextBin = path.join(repoRoot, "node_modules", "next", "dist", "bin", "next");
const apiDir = path.join(repoRoot, "apps", "web", "src", "app", "api");
const parkedApiDir = path.join(repoRoot, "apps", "web", ".export-parked-api");

function runNode(args, extraEnv = {}) {
  const result = spawnSync(process.execPath, args, {
    cwd: repoRoot,
    stdio: "inherit",
    env: { ...process.env, ...extraEnv },
  });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

if (existsSync(parkedApiDir)) {
  console.error(`[export] ${parkedApiDir} exists from an interrupted export. Move it back to ${apiDir} first.`);
  process.exit(1);
}

let status = runNode([path.join(repoRoot, "scripts", "copy-occt-wasm.mjs")]);
if (status !== 0) process.exit(status);

renameSync(apiDir, parkedApiDir);
try {
  status = runNode([nextBin, "build", "apps/web"], { STATIC_EXPORT: "true", NEXT_TELEMETRY_DISABLED: "1" });
} finally {
  renameSync(parkedApiDir, apiDir);
}
if (status !== 0) process.exit(status);

process.exit(runNode([path.join(repoRoot, "scripts", "verify-static-worker-assets.mjs")]));
