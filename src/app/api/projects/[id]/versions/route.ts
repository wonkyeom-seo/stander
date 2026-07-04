import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/auth";
import { getRepository } from "@/server";

interface Context {
  params: Promise<{ id: string }>;
}

const reasonSchema = z.object({
  reason: z.enum(["auto", "session", "restore"]).default("session"),
});

export async function GET(_request: Request, context: Context) {
  try {
    const { id } = await context.params;
    const user = await requireUser();
    return NextResponse.json({
      versions: await getRepository().listVersions(user.id, id),
    });
  } catch {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
}

export async function POST(request: Request, context: Context) {
  try {
    const { id } = await context.params;
    const user = await requireUser();
    const parsed = reasonSchema.safeParse(await request.json());
    const document = await getRepository().getProject(user.id, id);
    if (!document) {
      return NextResponse.json(
        { error: "프로젝트를 찾을 수 없습니다." },
        { status: 404 },
      );
    }
    const version = await getRepository().createVersion(
      user.id,
      id,
      document,
      parsed.success ? parsed.data.reason : "session",
    );
    return NextResponse.json({ version }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
}
