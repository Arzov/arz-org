import type { ProjectMemberships } from "../../app/conversation/CreateConversation.js";

export interface ProjectMembership {
  projectId: string;
  userId: string;
}

export class InMemoryProjectMemberships implements ProjectMemberships {
  public constructor(private readonly memberships: readonly ProjectMembership[]) {}

  public async hasMembership(projectId: string, userId: string): Promise<boolean> {
    return this.memberships.some(
      (membership) =>
        membership.projectId === projectId && membership.userId === userId,
    );
  }
}
