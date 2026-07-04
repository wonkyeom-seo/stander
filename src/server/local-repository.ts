import fs from "node:fs/promises";
import path from "node:path";
import type { ProjectDocument, ProjectVersion } from "@/lib/types";
import {
  makeProject,
  toSummary,
  type Repository,
  type SaveProjectResult,
  type UserRecord,
} from "./repository";

interface LocalProject {
  ownerId: string;
  document: ProjectDocument;
}

interface LocalStore {
  users: UserRecord[];
  projects: LocalProject[];
  versions: Array<ProjectVersion & { ownerId: string; document: ProjectDocument }>;
}

const DATA_DIR = path.join(process.cwd(), "data");
const STORE_PATH = path.join(DATA_DIR, "dev-store.json");
let operationQueue: Promise<unknown> = Promise.resolve();

async function readStore(): Promise<LocalStore> {
  try {
    return JSON.parse(await fs.readFile(STORE_PATH, "utf8")) as LocalStore;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return { users: [], projects: [], versions: [] };
  }
}

async function writeStore(store: LocalStore): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tempPath = `${STORE_PATH}.${process.pid}.tmp`;
  await fs.writeFile(tempPath, JSON.stringify(store, null, 2), "utf8");
  await fs.rename(tempPath, STORE_PATH);
}

function mutate<T>(fn: (store: LocalStore) => Promise<T> | T): Promise<T> {
  const next = operationQueue.then(async () => {
    const store = await readStore();
    const result = await fn(store);
    await writeStore(store);
    return result;
  });
  operationQueue = next.catch(() => undefined);
  return next;
}

export class LocalRepository implements Repository {
  async createUser(input: {
    username: string;
    passwordHash: string;
    recoveryEmail?: string;
  }): Promise<UserRecord> {
    return mutate((store) => {
      if (store.users.some((user) => user.username === input.username)) {
        throw new Error("USERNAME_EXISTS");
      }
      const user: UserRecord = {
        id: crypto.randomUUID(),
        username: input.username,
        passwordHash: input.passwordHash,
        recoveryEmail: input.recoveryEmail,
        createdAt: new Date().toISOString(),
      };
      store.users.push(user);
      return user;
    });
  }

  async findUserByUsername(username: string): Promise<UserRecord | null> {
    const store = await readStore();
    return store.users.find((user) => user.username === username) ?? null;
  }

  async createProject(
    ownerId: string,
    title: string,
    peopleCount: number,
  ): Promise<ProjectDocument> {
    return mutate((store) => {
      const document = makeProject(title, peopleCount);
      store.projects.push({ ownerId, document });
      return document;
    });
  }

  async listProjects(ownerId: string) {
    const store = await readStore();
    return store.projects
      .filter((project) => project.ownerId === ownerId)
      .map((project) => toSummary(project.document))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getProject(ownerId: string, projectId: string) {
    const store = await readStore();
    return (
      store.projects.find(
        (project) =>
          project.ownerId === ownerId && project.document.id === projectId,
      )?.document ?? null
    );
  }

  async saveProject(
    ownerId: string,
    projectId: string,
    expectedRevision: number,
    document: ProjectDocument,
  ): Promise<SaveProjectResult> {
    return mutate((store) => {
      const project = store.projects.find(
        (item) => item.ownerId === ownerId && item.document.id === projectId,
      );
      if (!project) return { status: "missing" };
      if (project.document.revision !== expectedRevision) {
        return {
          status: "conflict",
          currentRevision: project.document.revision,
        };
      }
      const saved: ProjectDocument = {
        ...document,
        id: projectId,
        revision: expectedRevision + 1,
        createdAt: project.document.createdAt,
        updatedAt: new Date().toISOString(),
      };
      project.document = saved;
      return { status: "saved", project: saved };
    });
  }

  async deleteProject(ownerId: string, projectId: string): Promise<boolean> {
    return mutate((store) => {
      const before = store.projects.length;
      store.projects = store.projects.filter(
        (project) =>
          !(
            project.ownerId === ownerId && project.document.id === projectId
          ),
      );
      store.versions = store.versions.filter(
        (version) =>
          !(version.ownerId === ownerId && version.projectId === projectId),
      );
      return store.projects.length !== before;
    });
  }

  async createVersion(
    ownerId: string,
    projectId: string,
    document: ProjectDocument,
    reason: ProjectVersion["reason"],
  ): Promise<ProjectVersion | null> {
    return mutate((store) => {
      if (
        !store.projects.some(
          (project) =>
            project.ownerId === ownerId && project.document.id === projectId,
        )
      ) {
        return null;
      }
      const version = {
        id: crypto.randomUUID(),
        ownerId,
        projectId,
        revision: document.revision,
        createdAt: new Date().toISOString(),
        reason,
        document: structuredClone(document),
      } satisfies ProjectVersion & {
        ownerId: string;
        document: ProjectDocument;
      };
      store.versions.push(version);
      const projectVersions = store.versions
        .filter(
          (item) =>
            item.ownerId === ownerId && item.projectId === projectId,
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const keep = new Set(projectVersions.slice(0, 50).map((item) => item.id));
      store.versions = store.versions.filter(
        (item) =>
          item.ownerId !== ownerId ||
          item.projectId !== projectId ||
          keep.has(item.id),
      );
      return version;
    });
  }

  async listVersions(ownerId: string, projectId: string) {
    const store = await readStore();
    return store.versions
      .filter(
        (version) =>
          version.ownerId === ownerId && version.projectId === projectId,
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((version) => ({
        id: version.id,
        projectId: version.projectId,
        revision: version.revision,
        createdAt: version.createdAt,
        reason: version.reason,
      }));
  }

  async getVersion(
    ownerId: string,
    projectId: string,
    versionId: string,
  ) {
    const store = await readStore();
    const version = store.versions.find(
      (item) =>
        item.ownerId === ownerId &&
        item.projectId === projectId &&
        item.id === versionId,
    );
    if (!version) return null;
    return {
      id: version.id,
      projectId: version.projectId,
      revision: version.revision,
      createdAt: version.createdAt,
      reason: version.reason,
      document: version.document,
    };
  }
}
