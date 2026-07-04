import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { getRepository } from "@/server";

interface Context {
  params: Promise<{ id: string }>;
}

export async function POST(_request: Request, context: Context) {
  try {
    const { id } = await context.params;
    const user = await requireUser();
    const source = await getRepository().getProject(user.id, id);
    if (!source) {
      return NextResponse.json(
        { error: "프로젝트를 찾을 수 없습니다." },
        { status: 404 },
      );
    }
    const project = await getRepository().createProject(
      user.id,
      `${source.title} 복사본`,
      source.people.length,
    );
    const copy = {
      ...structuredClone(source),
      id: project.id,
      title: `${source.title} 복사본`,
      revision: 0,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    };
    const saved = await getRepository().saveProject(
      user.id,
      project.id,
      0,
      copy,
    );
    return NextResponse.json({ project: saved.project }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
}
