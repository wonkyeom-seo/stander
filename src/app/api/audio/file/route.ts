import { NextResponse } from "next/server";
import { requireUser } from "@/server/auth";
import { getRepository } from "@/server";
import {
  createDownloadUrl,
  readLocalAudio,
} from "@/server/audio-storage";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const url = new URL(request.url);
    const projectId = url.searchParams.get("projectId") ?? "";
    const key = url.searchParams.get("key") ?? "";
    const project = await getRepository().getProject(user.id, projectId);
    if (!project || !key.startsWith(`${user.id}/${projectId}/`)) {
      return NextResponse.json({ error: "권한이 없습니다." }, { status: 403 });
    }
    const asset = project.audioAssets.find((item) => item.objectKey === key);
    if (!asset) {
      return NextResponse.json(
        { error: "오디오 파일을 찾을 수 없습니다." },
        { status: 404 },
      );
    }
    if (process.env.STORAGE_MODE === "postgres") {
      return NextResponse.redirect(await createDownloadUrl(key));
    }
    const buffer = await readLocalAudio(key);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": asset.mimeType,
        "Cache-Control": "private, max-age=900",
      },
    });
  } catch {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
}
