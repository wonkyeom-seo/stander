import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/auth";
import { getRepository } from "@/server";
import { createUploadUrl } from "@/server/audio-storage";

const schema = z.object({
  projectId: z.string().uuid(),
  assetId: z.string().uuid(),
  filename: z.string().min(1).max(200),
  contentType: z.enum([
    "audio/mpeg",
    "audio/mp3",
    "audio/wav",
    "audio/x-wav",
    "audio/mp4",
    "audio/x-m4a",
    "audio/aac",
  ]),
  size: z.number().int().positive().max(262_144_000),
});

function safeFilename(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(-100);
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "지원하지 않는 파일이거나 파일이 너무 큽니다." },
        { status: 400 },
      );
    }
    const project = await getRepository().getProject(
      user.id,
      parsed.data.projectId,
    );
    if (!project) {
      return NextResponse.json(
        { error: "프로젝트를 찾을 수 없습니다." },
        { status: 404 },
      );
    }
    const objectKey = `${user.id}/${project.id}/${parsed.data.assetId}-${safeFilename(parsed.data.filename)}`;
    if (process.env.STORAGE_MODE !== "postgres") {
      return NextResponse.json({
        mode: "local",
        objectKey,
        uploadUrl: `/api/audio/local?projectId=${project.id}&key=${encodeURIComponent(objectKey)}`,
      });
    }
    return NextResponse.json({
      mode: "s3",
      objectKey,
      uploadUrl: await createUploadUrl(objectKey, parsed.data.contentType),
    });
  } catch {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
}
