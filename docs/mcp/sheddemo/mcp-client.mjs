// Minimal stdio MCP client used for the shed demo (docs/mcp/sheddemo.md).
// Usage, from the repo root with `npm run dev` running:
//   node docs/mcp/sheddemo/mcp-client.mjs '[["tool",{args}],...]'
// Images from sketchforge_capture_image are saved in the current folder.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
const serverPath = fileURLToPath(new URL("../../../scripts/sketchforge-mcp-server.mjs", import.meta.url));
const calls = JSON.parse(process.argv[2]);
const srv = spawn("node", [serverPath], { stdio: ["pipe", "pipe", "inherit"] });
let buf = ""; const pending = new Map(); let id = 0;
srv.stdout.on("data", (d) => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); if (!line.trim()) continue; const m = JSON.parse(line); pending.get(m.id)?.(m); } });
const rpc = (method, params) => new Promise((res) => { const myId = ++id; pending.set(myId, res); srv.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: myId, method, params }) + "\n"); });
await rpc("initialize", { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "demo", version: "1" } });
srv.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
for (const [name, args] of calls) {
  const t = Date.now();
  const r = await rpc("tools/call", { name, arguments: args });
  console.log(`\n### ${name} ${JSON.stringify(args).slice(0, 200)} (${Date.now() - t} ms)`);
  if (r.error) { console.log("ERROR", JSON.stringify(r.error)); continue; }
  for (const c of r.result.content) {
    if (c.type === "text") console.log(c.text.length > 6000 ? c.text.slice(0, 6000) + "…" : c.text);
    else if (c.type === "image") { const f = `capture-${Date.now()}.png`; (await import("node:fs")).writeFileSync(f, Buffer.from(c.data, "base64")); console.log("image saved", f); }
  }
}
srv.kill();
