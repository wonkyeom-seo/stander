import { NextResponse } from "next/server";
import { verify } from "@node-rs/argon2";
import { z } from "zod";
import {
  checkRateLimit,
  createSessionToken,
  sessionCookie,
} from "@/server/auth";
import { getRepository } from "@/server";

export const runtime = "nodejs";

const loginSchema = z.object({
  username: z.string().trim().toLowerCase().min(1).max(32),
  password: z.string().min(1).max(128),
});

export async function POST(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for") ?? "local";
  if (!checkRateLimit(`login:${forwarded}`, 10)) {
    return NextResponse.json(
      { error: "로그인 시도가 너무 많습니다. 1분 후 다시 시도해주세요." },
      { status: 429 },
    );
  }
  const parsed = loginSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: "아이디와 비밀번호를 확인해주세요." },
      { status: 400 },
    );
  }
  const user = await getRepository().findUserByUsername(parsed.data.username);
  if (!user || !(await verify(user.passwordHash, parsed.data.password))) {
    return NextResponse.json(
      { error: "아이디 또는 비밀번호가 올바르지 않습니다." },
      { status: 401 },
    );
  }
  const response = NextResponse.json({
    user: {
      id: user.id,
      username: user.username,
      recoveryEmail: user.recoveryEmail,
    },
  });
  response.cookies.set(sessionCookie(await createSessionToken(user)));
  return response;
}
