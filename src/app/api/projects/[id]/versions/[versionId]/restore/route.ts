import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { getRepository } from "@/server";

interface Context {
  params: Promise<{ id: string; versionId: string }>;
}

export async function POST(_request: Request, context: Context) {
  try {
    const { id, versionId } = await context.params;
    const user = await requireUser();
    const repository = getRepository();
    const [current, version] = await Promise.all([
      repository.getProject(user.id, id),
      repository.getVersion(user.id, id, versionId),
    ]);
    if (!current || !version?.document) {
      return NextResponse.json(
        { error: "복원할 버전을 찾을 수 없습니다." },
        { status: 404 },
      );
    }
    await repository.createVersion(user.id, id, current, "restore");
    const result = await repository.saveProject(
      user.id,
      id,
      current.revision,
      { ...version.document, id, revision: current.revision },
    );
    return NextResponse.json({ project: result.project });
  } catch {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
}
