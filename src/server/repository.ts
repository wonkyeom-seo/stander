import type {
  AuthUser,
  ProjectDocument,
  ProjectSummary,
  ProjectVersion,
} from "@/lib/types";
import { createDefaultProject } from "@/lib/default-project";
import { getTimelineDuration } from "@/lib/timeline";

export interface UserRecord extends AuthUser {
  passwordHash: string;
  createdAt: string;
}

export interface SaveProjectResult {
  status: "saved" | "conflict" | "missing";
  project?: ProjectDocument;
  currentRevision?: number;
}

export interface Repository {
  createUser(input: {
    username: string;
    passwordHash: string;
    recoveryEmail?: string;
  }): Promise<UserRecord>;
  findUserByUsername(username: string): Promise<UserRecord | null>;
  createProject(
    ownerId: string,
    title: string,
    peopleCount: number,
  ): Promise<ProjectDocument>;
  listProjects(ownerId: string): Promise<ProjectSummary[]>;
  getProject(
    ownerId: string,
    projectId: string,
  ): Promise<ProjectDocument | null>;
  saveProject(
    ownerId: string,
    projectId: string,
    expectedRevision: number,
    document: ProjectDocument,
  ): Promise<SaveProjectResult>;
  deleteProject(ownerId: string, projectId: string): Promise<boolean>;
  createVersion(
    ownerId: string,
    projectId: string,
    document: ProjectDocument,
    reason: ProjectVersion["reason"],
  ): Promise<ProjectVersion | null>;
  listVersions(
    ownerId: string,
    projectId: string,
  ): Promise<ProjectVersion[]>;
  getVersion(
    ownerId: string,
    projectId: string,
    versionId: string,
  ): Promise<ProjectVersion | null>;
}

export function toSummary(project: ProjectDocument): ProjectSummary {
  return {
    id: project.id,
    title: project.title,
    peopleCount: project.people.length,
    sceneCount: project.scenes.length,
    durationMs: getTimelineDuration(project),
    updatedAt: project.updatedAt,
  };
}

export function makeProject(
  title: string,
  peopleCount: number,
): ProjectDocument {
  return createDefaultProject(crypto.randomUUID(), title, peopleCount);
}
