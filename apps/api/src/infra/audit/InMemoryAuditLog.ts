import type {
  AuditEvent,
  AuditLog,
} from "../../app/context/DispatchContext.js";

export class InMemoryAuditLog implements AuditLog {
  public readonly events: AuditEvent[] = [];

  public async append(event: AuditEvent): Promise<void> {
    this.events.push(event);
  }
}
