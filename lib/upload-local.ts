import type { ProjectRepo } from "@/lib/project-repo";
import type { Project } from "@/lib/project-schema";

/** localStorage key that remembers the upload offer was answered for this account in this browser. */
export const offerKey = (userId: string) => `bolsite:upload-offer:${userId}`;

/** Copy local projects to the account, oldest first (so the most recent one ends up on top). Returns how many succeeded. */
export async function uploadLocalProjects(projects: Project[], cloud: ProjectRepo): Promise<number> {
  let done = 0;
  for (const p of [...projects].sort((a, b) => a.updatedAt - b.updatedAt)) {
    if (await cloud.create(p.site)) done++;
  }
  return done;
}
