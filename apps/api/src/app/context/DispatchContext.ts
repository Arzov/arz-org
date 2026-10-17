export interface ContextGrant {
  id: string;
  projectId: string;
  state: "active" | "revoked";
}

export interface ContextGrants {
  findById(grantId: string): Promise<ContextGrant | undefined>;
}

export interface AuditEvent {
  action: "context.dispatch.denied";
  grantId: string;
  projectId: string;
  reason: "grant-unavailable";
}

export interface AuditLog {
  append(event: AuditEvent): Promise<void>;
}

export interface DispatchContextInput {
  projectId: string;
  grantId: string;
}

export class DispatchContext {
  public constructor(
    private readonly grants: ContextGrants,
    private readonly auditLog: AuditLog,
  ) {}

  public async execute(input: DispatchContextInput): Promise<void> {
    const grant = await this.grants.findById(input.grantId);
    const isAvailable =
      grant?.projectId === input.projectId && grant.state === "active";

    if (!isAvailable) {
      await this.auditLog.append({
        action: "context.dispatch.denied",
        grantId: input.grantId,
        projectId: input.projectId,
        reason: "grant-unavailable",
      });
      throw new Error("Context grant is unavailable");
    }
  }
}
