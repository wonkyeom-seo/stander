import { NextResponse } from "next/server";
import { hash } from "@node-rs/argon2";
import { credentialsSchema } from "@/server/validation";
import {
  checkRateLimit,
  createSessionToken,
  sessionCookie,
} from "@/server/auth";
import { getRepository } from "@/server";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!checkRateLimit(`register:${request.headers.get("x-forwarded-for")}`)) {
    return NextResponse.json(
      { error: "잠시 후 다시 시도해주세요." },
      { status: 429 },
    );
  }
  const parsed = credentialsSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          "아이디는 영문 소문자·숫자·밑줄 4~32자, 비밀번호는 8자 이상이어야 합니다.",
      },
      { status: 400 },
    );
  }
  try {
    const user = await getRepository().createUser({
      username: parsed.data.username,
      passwordHash: await hash(parsed.data.password),
      recoveryEmail: parsed.data.recoveryEmail || undefined,
    });
    const response = NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        recoveryEmail: user.recoveryEmail,
      },
    });
    response.cookies.set(sessionCookie(await createSessionToken(user)));
    return response;
  } catch (error) {
    if (
      (error as Error).message === "USERNAME_EXISTS" ||
      (error as { code?: string }).code === "23505"
    ) {
      return NextResponse.json(
        { error: "이미 사용 중인 아이디입니다." },
        { status: 409 },
      );
    }
    throw error;
  }
}
