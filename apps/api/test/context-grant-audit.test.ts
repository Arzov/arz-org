import { describe, expect, it } from "vitest";

import { DispatchContext } from "../src/app/context/DispatchContext.js";
import { InMemoryAuditLog } from "../src/infra/audit/InMemoryAuditLog.js";
import { InMemoryContextGrants } from "../src/infra/context/InMemoryContextGrants.js";

describe("DispatchContext", () => {
  it("blocks a revoked grant and records an auditable denial", async () => {
    const grants = new InMemoryContextGrants([
      { id: "grant-1", projectId: "project-a", state: "revoked" },
    ]);
    const auditLog = new InMemoryAuditLog();
    const useCase = new DispatchContext(grants, auditLog);

    await expect(
      useCase.execute({ projectId: "project-a", grantId: "grant-1" }),
    ).rejects.toThrow("Context grant is unavailable");

    expect(auditLog.events).toEqual([
      {
        action: "context.dispatch.denied",
        grantId: "grant-1",
        projectId: "project-a",
        reason: "grant-unavailable",
      },
    ]);
  });
});
