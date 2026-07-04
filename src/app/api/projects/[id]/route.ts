import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { getRepository } from "@/server";
import { projectDocumentSchema } from "@/server/validation";

interface Context {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: Context) {
  try {
    const { id } = await context.params;
    const user = await requireUser();
    const project = await getRepository().getProject(user.id, id);
    return project
      ? NextResponse.json({ project })
      : NextResponse.json(
          { error: "프로젝트를 찾을 수 없습니다." },
          { status: 404 },
        );
  } catch {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
}

export async function PATCH(request: Request, context: Context) {
  try {
    const { id } = await context.params;
    const user = await requireUser();
    const body = await request.json();
    const parsed = projectDocumentSchema.safeParse(body.document);
    if (!parsed.success || parsed.data.id !== id) {
      if (!parsed.success && process.env.NODE_ENV !== "production") {
        console.warn(
          "Rejected project save:",
          parsed.error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        );
      }
      return NextResponse.json(
        { error: "저장할 프로젝트 데이터가 올바르지 않습니다." },
        { status: 400 },
      );
    }
    const result = await getRepository().saveProject(
      user.id,
      id,
      body.expectedRevision,
      parsed.data,
    );
    if (result.status === "conflict") {
      return NextResponse.json(
        {
          error: "다른 탭에서 프로젝트가 변경되었습니다.",
          code: "REVISION_CONFLICT",
          currentRevision: result.currentRevision,
        },
        { status: 409 },
      );
    }
    if (result.status === "missing") {
      return NextResponse.json(
        { error: "프로젝트를 찾을 수 없습니다." },
        { status: 404 },
      );
    }
    return NextResponse.json({ project: result.project });
  } catch {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    const { id } = await context.params;
    const user = await requireUser();
    const deleted = await getRepository().deleteProject(user.id, id);
    return deleted
      ? NextResponse.json({ ok: true })
      : NextResponse.json(
          { error: "프로젝트를 찾을 수 없습니다." },
          { status: 404 },
        );
  } catch {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
}
