import type {
  ContextGrant,
  ContextGrants,
} from "../../app/context/DispatchContext.js";

export class InMemoryContextGrants implements ContextGrants {
  public constructor(private readonly grants: readonly ContextGrant[]) {}

  public async findById(grantId: string): Promise<ContextGrant | undefined> {
    return this.grants.find((grant) => grant.id === grantId);
  }
}
