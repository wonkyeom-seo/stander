import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/auth";
import { getRepository } from "@/server";

const createSchema = z.object({
  title: z.string().trim().min(1).max(120),
  peopleCount: z.number().int().min(1).max(60),
});

export async function GET() {
  try {
    const user = await requireUser();
    return NextResponse.json({
      projects: await getRepository().listProjects(user.id),
    });
  } catch {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const parsed = createSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "프로젝트 이름과 1~60명의 인원을 입력해주세요." },
        { status: 400 },
      );
    }
    const project = await getRepository().createProject(
      user.id,
      parsed.data.title,
      parsed.data.peopleCount,
    );
    return NextResponse.json({ project }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
}
