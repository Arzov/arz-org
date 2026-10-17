import { describe, expect, it } from "vitest";

import {
  CreateConversation,
  ProjectAccessDenied,
} from "../src/app/conversation/CreateConversation.js";
import { InMemoryProjectMemberships } from "../src/infra/project/InMemoryProjectMemberships.js";

describe("CreateConversation", () => {
  it("allows a project member to create a conversation", async () => {
    const memberships = new InMemoryProjectMemberships([
      { projectId: "project-b", userId: "user-a" },
      { projectId: "project-a", userId: "user-a" },
    ]);
    const useCase = new CreateConversation(memberships);

    await expect(
      useCase.execute({
        projectId: "project-a",
        userId: "user-a",
        title: "Authorized conversation",
      }),
    ).resolves.toBeUndefined();
  });

  it("denies a member from creating a conversation in another project", async () => {
    const memberships = new InMemoryProjectMemberships([
      { projectId: "project-a", userId: "user-a" },
    ]);
    const useCase = new CreateConversation(memberships);

    await expect(
      useCase.execute({
        projectId: "project-b",
        userId: "user-a",
        title: "Unauthorized conversation",
      }),
    ).rejects.toBeInstanceOf(ProjectAccessDenied);
  });
});
