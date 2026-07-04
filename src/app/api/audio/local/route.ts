import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { getRepository } from "@/server";
import { writeLocalAudio } from "@/server/audio-storage";

export const runtime = "nodejs";

export async function PUT(request: Request) {
  try {
    const user = await requireUser();
    const url = new URL(request.url);
    const projectId = url.searchParams.get("projectId") ?? "";
    const key = url.searchParams.get("key") ?? "";
    const project = await getRepository().getProject(user.id, projectId);
    if (!project || !key.startsWith(`${user.id}/${projectId}/`)) {
      return NextResponse.json({ error: "권한이 없습니다." }, { status: 403 });
    }
    const body = await request.arrayBuffer();
    if (body.byteLength > 262_144_000) {
      return NextResponse.json(
        { error: "파일은 250MB 이하여야 합니다." },
        { status: 413 },
      );
    }
    await writeLocalAudio(key, body);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
}
