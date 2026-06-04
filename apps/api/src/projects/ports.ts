import { and, eq, gte, lt } from "drizzle-orm";
import { db } from "../db/client";
import { portAllocations } from "../db/schema";

// Port of PortAllocation (apps/projects/models.py): atomic, race-free port
// allocation backed by the unique(port, port_type) constraint.
const BACKEND_PORT_START = 8100;
const BACKEND_PORT_MAX = 8999;
const FRONTEND_PORT_START = 3100;
const FRONTEND_PORT_MAX = 3999;

type PortType = "backend" | "frontend";

const RANGES: Record<PortType, [number, number]> = {
  backend: [BACKEND_PORT_START, BACKEND_PORT_MAX],
  frontend: [FRONTEND_PORT_START, FRONTEND_PORT_MAX],
};

/**
 * Atomically allocate a port for a project. Two concurrent callers can't get
 * the same port: the unique constraint rejects the loser, which retries.
 */
export async function allocatePort(
  projectId: string,
  portType: PortType,
): Promise<number> {
  const [minPort, maxPort] = RANGES[portType];

  const used = new Set(
    (
      await db
        .select({ port: portAllocations.port })
        .from(portAllocations)
        .where(
          and(
            eq(portAllocations.port_type, portType),
            gte(portAllocations.port, minPort),
            lt(portAllocations.port, maxPort),
          ),
        )
    ).map((r) => r.port),
  );

  for (let port = minPort; port < maxPort; port++) {
    if (used.has(port)) continue;
    try {
      await db
        .insert(portAllocations)
        .values({ port, port_type: portType, project_id: projectId });
      return port;
    } catch {
      // Unique constraint — another request took it; try the next port.
      continue;
    }
  }
  throw new Error(
    `No available ${portType} ports in range ${minPort}-${maxPort}`,
  );
}

/** Release a project's ports (called before the project row is deleted). */
export async function releasePorts(projectId: string): Promise<void> {
  await db
    .delete(portAllocations)
    .where(eq(portAllocations.project_id, projectId));
}
