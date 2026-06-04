import { createServer } from "node:net";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  readManifest,
  writeManifest,
  isPortFree,
  allocatePort,
  portStartFor,
} from "./workspace";
import { NAME_RE } from "./config";

// Fast, no-network checks for the pure sandbox helpers (manifest I/O, port
// allocation, name validation). The full clone→serve flow is scaffold:check.

let passed = 0;
const ok = (c: boolean, l: string) => {
  if (!c) throw new Error(`FAILED: ${l}`);
  passed++;
  console.log(`✓ ${l}`);
};

const dir = mkdtempSync(path.join(tmpdir(), "deverse-sandbox-"));

try {
  // manifest round-trip
  const def = await readManifest(dir);
  ok(def.version === "1" && def.artifacts.length === 0, "readManifest defaults when absent");
  await writeManifest(dir, {
    version: "1",
    routerPort: 3000,
    artifacts: [
      {
        id: "main-app",
        type: "webapp",
        path: "/artifacts/main-app/",
        localPort: 5173,
        startCmd: "bun run dev",
        entryDir: "artifacts/main-app",
        publicDir: "dist",
      },
    ],
  });
  const round = await readManifest(dir);
  ok(round.artifacts[0]?.localPort === 5173 && round.routerPort === 3000, "writeManifest → readManifest round-trip");

  // port allocation: bind a port, ensure allocatePort skips it
  const srv = createServer();
  const boundPort: number = await new Promise((resolve) => {
    srv.listen(0, "127.0.0.1", () => resolve((srv.address() as { port: number }).port));
  });
  ok((await isPortFree(boundPort)) === false, "isPortFree false for a bound port");
  const allocated = await allocatePort(boundPort);
  ok(allocated > boundPort, `allocatePort skips the bound port (${boundPort} → ${allocated})`);
  const allocated2 = await allocatePort(boundPort + 1, new Set([boundPort + 1]));
  ok(allocated2 > boundPort + 1, "allocatePort respects extraUsed");
  srv.close();

  // name validation (kebab-case, no leading digit)
  ok(NAME_RE.test("main-app") && NAME_RE.test("a1"), "NAME_RE accepts valid kebab names");
  ok(!NAME_RE.test("1app") && !NAME_RE.test("Main") && !NAME_RE.test("a_b"), "NAME_RE rejects invalid names");

  // port bases by type
  ok(portStartFor("webapp") === 5173 && portStartFor("dashboard") === 5173, "Vite types start at 5173");
  ok(portStartFor("api") === 3001, "api starts at 3001");

  console.log(`\n✓ all ${passed} sandbox unit checks passed`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
