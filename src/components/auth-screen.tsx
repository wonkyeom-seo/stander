"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Logo } from "./logo";

const dots = [
  [18, 28],
  [31, 22],
  [44, 30],
  [57, 22],
  [70, 28],
  [26, 43],
  [39, 48],
  [52, 48],
  [65, 43],
  [32, 64],
  [45, 69],
  [58, 64],
];

export function AuthScreen() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password, recoveryEmail }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? "요청을 처리하지 못했습니다.");
        return;
      }
      router.push("/projects");
      router.refresh();
    } catch {
      setError("서버에 연결할 수 없습니다.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-visual">
        <div className="formation-art" aria-hidden="true">
          {dots.map(([left, top], index) => (
            <span
              key={index}
              style={{
                left: `${left}%`,
                top: `${top}%`,
                animationDelay: `${index * -0.3}s`,
              }}
            >
              {index + 1}
            </span>
          ))}
        </div>
        <div className="auth-copy">
          <Logo />
          <h1>
            무대 위,
            <br />
            모두의 자리를 한눈에.
          </h1>
          <p>
            음악을 들으며 대형을 만들고, 장면 사이의 이동을 바로
            확인하세요. 복잡한 공연 동선을 더 빠르고 정확하게 정리합니다.
          </p>
        </div>
      </section>
      <section className="auth-panel">
        <div className="auth-card">
          <h2>{mode === "login" ? "다시 만나 반가워요" : "처음 시작하기"}</h2>
          <p className="muted">
            {mode === "login"
              ? "내 프로젝트를 이어서 편집하세요."
              : "공연 대형을 저장할 계정을 만드세요."}
          </p>
          <form className="auth-form" onSubmit={submit}>
            <div className="field">
              <label htmlFor="username">아이디</label>
              <input
                className="input"
                id="username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="영문 소문자, 숫자, 밑줄"
                autoComplete="username"
                required
              />
            </div>
            <div className="field">
              <label htmlFor="password">비밀번호</label>
              <input
                className="input"
                id="password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="8자 이상"
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
                required
              />
            </div>
            {mode === "register" && (
              <div className="field">
                <label htmlFor="recovery">
                  복구 이메일 <span className="muted">(선택)</span>
                </label>
                <input
                  className="input"
                  id="recovery"
                  type="email"
                  value={recoveryEmail}
                  onChange={(event) => setRecoveryEmail(event.target.value)}
                  placeholder="name@example.com"
                  autoComplete="email"
                />
              </div>
            )}
            {error && <p className="error-text">{error}</p>}
            <button className="button primary" disabled={loading} type="submit">
              {loading
                ? "처리 중…"
                : mode === "login"
                  ? "로그인"
                  : "계정 만들기"}
            </button>
          </form>
          <div className="auth-switch">
            {mode === "login" ? "계정이 없나요? " : "이미 계정이 있나요? "}
            <button
              className="link-button"
              type="button"
              onClick={() => {
                setError("");
                setMode(mode === "login" ? "register" : "login");
              }}
            >
              {mode === "login" ? "회원가입" : "로그인"}
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
