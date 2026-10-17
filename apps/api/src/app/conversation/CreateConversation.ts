export interface ProjectMemberships {
  hasMembership(projectId: string, userId: string): Promise<boolean>;
}

export interface CreateConversationInput {
  projectId: string;
  userId: string;
  title: string;
}

export class ProjectAccessDenied extends Error {
  public constructor() {
    super("Project access is denied");
  }
}

export class CreateConversation {
  public constructor(private readonly memberships: ProjectMemberships) {}

  public async execute(input: CreateConversationInput): Promise<void> {
    const hasMembership = await this.memberships.hasMembership(
      input.projectId,
      input.userId,
    );

    if (!hasMembership) {
      throw new ProjectAccessDenied();
    }
  }
}
