import postgres, { type Sql } from "postgres";
import type { ProjectDocument, ProjectVersion } from "@/lib/types";
import {
  makeProject,
  toSummary,
  type Repository,
  type SaveProjectResult,
  type UserRecord,
} from "./repository";

let client: Sql | undefined;
type JsonValue = Parameters<Sql["json"]>[0];

function jsonDocument(document: ProjectDocument): JsonValue {
  return JSON.parse(JSON.stringify(document)) as JsonValue;
}

function sql(): Sql {
  if (!client) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is required in postgres mode.");
    client = postgres(url, { max: 10 });
  }
  return client;
}

export class PostgresRepository implements Repository {
  async createUser(input: {
    username: string;
    passwordHash: string;
    recoveryEmail?: string;
  }): Promise<UserRecord> {
    const id = crypto.randomUUID();
    const rows = await sql()<UserRecord[]>`
      insert into users (id, username, password_hash, recovery_email)
      values (${id}, ${input.username}, ${input.passwordHash}, ${input.recoveryEmail ?? null})
      returning id, username, password_hash as "passwordHash",
        recovery_email as "recoveryEmail", created_at as "createdAt"
    `;
    return rows[0];
  }

  async findUserByUsername(username: string): Promise<UserRecord | null> {
    const rows = await sql()<UserRecord[]>`
      select id, username, password_hash as "passwordHash",
        recovery_email as "recoveryEmail", created_at as "createdAt"
      from users where username = ${username} limit 1
    `;
    return rows[0] ?? null;
  }

  async createProject(ownerId: string, title: string, peopleCount: number) {
    const document = makeProject(title, peopleCount);
    await sql()`
      insert into projects (id, owner_id, title, current_revision, document)
      values (${document.id}, ${ownerId}, ${title}, 0, ${sql().json(jsonDocument(document))})
    `;
    return document;
  }

  async listProjects(ownerId: string) {
    const rows = await sql()<Array<{ document: ProjectDocument }>>`
      select document from projects
      where owner_id = ${ownerId}
      order by updated_at desc
    `;
    return rows.map((row) => toSummary(row.document));
  }

  async getProject(ownerId: string, projectId: string) {
    const rows = await sql()<Array<{ document: ProjectDocument }>>`
      select document from projects
      where id = ${projectId} and owner_id = ${ownerId}
      limit 1
    `;
    return rows[0]?.document ?? null;
  }

  async saveProject(
    ownerId: string,
    projectId: string,
    expectedRevision: number,
    document: ProjectDocument,
  ): Promise<SaveProjectResult> {
    const saved = {
      ...document,
      id: projectId,
      revision: expectedRevision + 1,
      updatedAt: new Date().toISOString(),
    };
    const rows = await sql()<Array<{ document: ProjectDocument }>>`
      update projects
      set title = ${saved.title},
        current_revision = ${saved.revision},
        document = ${sql().json(jsonDocument(saved))},
        updated_at = now()
      where id = ${projectId}
        and owner_id = ${ownerId}
        and current_revision = ${expectedRevision}
      returning document
    `;
    if (rows[0]) return { status: "saved", project: rows[0].document };
    const current = await sql()<Array<{ currentRevision: number }>>`
      select current_revision as "currentRevision"
      from projects where id = ${projectId} and owner_id = ${ownerId}
    `;
    return current[0]
      ? { status: "conflict", currentRevision: current[0].currentRevision }
      : { status: "missing" };
  }

  async deleteProject(ownerId: string, projectId: string) {
    const rows = await sql()<Array<{ id: string }>>`
      delete from projects
      where id = ${projectId} and owner_id = ${ownerId}
      returning id
    `;
    return rows.length > 0;
  }

  async createVersion(
    ownerId: string,
    projectId: string,
    document: ProjectDocument,
    reason: ProjectVersion["reason"],
  ) {
    const id = crypto.randomUUID();
    const rows = await sql()<ProjectVersion[]>`
      insert into project_versions
        (id, project_id, owner_id, revision, reason, document)
      select ${id}, id, owner_id, ${document.revision}, ${reason},
        ${sql().json(jsonDocument(document))}
      from projects where id = ${projectId} and owner_id = ${ownerId}
      returning id, project_id as "projectId", revision, created_at as "createdAt", reason
    `;
    if (!rows[0]) return null;
    await sql()`
      delete from project_versions
      where id in (
        select id from project_versions
        where project_id = ${projectId} and owner_id = ${ownerId}
        order by created_at desc
        offset 50
      )
    `;
    return rows[0];
  }

  async listVersions(ownerId: string, projectId: string) {
    return sql()<ProjectVersion[]>`
      select id, project_id as "projectId", revision,
        created_at as "createdAt", reason
      from project_versions
      where project_id = ${projectId} and owner_id = ${ownerId}
      order by created_at desc
      limit 50
    `;
  }

  async getVersion(
    ownerId: string,
    projectId: string,
    versionId: string,
  ) {
    const rows = await sql()<ProjectVersion[]>`
      select id, project_id as "projectId", revision,
        created_at as "createdAt", reason, document
      from project_versions
      where id = ${versionId}
        and project_id = ${projectId}
        and owner_id = ${ownerId}
      limit 1
    `;
    return rows[0] ?? null;
  }
}
